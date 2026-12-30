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

const VALID_MANOR_MINIGAME_IDS: ReadonlySet<string> = new Set([
  'manor_radio_tuner',
  'manor_clock_deduction',
  'manor_rhyme_cipher',
]);

function sanitizeManorClues(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v === 'string' && VALID_MANOR_CLUE_IDS.has(v)) {
      seen.add(v);
    }
  }
  return Array.from(seen);
}

function sanitizeManorTestimonies(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v === 'string' && VALID_MANOR_TESTIMONY_IDS.has(v)) {
      seen.add(v);
    }
  }
  return Array.from(seen);
}

function sanitizeManorMinigames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v === 'string' && VALID_MANOR_MINIGAME_IDS.has(v)) {
      seen.add(v);
    }
  }
  return Array.from(seen);
}

function sanitizeManorClearCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

const hasOwnTrue = (obj: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key) &&
  (obj as Record<string, unknown>)[key] === true;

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
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ...DEFAULT_SNOWSTORM_MANOR_SAVE,
        discoveredClues: [],
        collectedTestimonies: [],
        completedMinigames: [],
      };
    }
    return {
      cleared: hasOwnTrue(parsed, 'cleared'),
      rewardClaimed: hasOwnTrue(parsed, 'rewardClaimed'),
      discoveredClues: sanitizeManorClues(parsed.discoveredClues),
      collectedTestimonies: sanitizeManorTestimonies(parsed.collectedTestimonies),
      completedMinigames: sanitizeManorMinigames(parsed.completedMinigames),
      clearCount: sanitizeManorClearCount(parsed.clearCount),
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

export function trySaveSnowstormManorSave(next: SnowstormManorSave): {
  save: SnowstormManorSave;
  persisted: boolean;
} {
  const src =
    next && typeof next === 'object' && !Array.isArray(next)
      ? next
      : DEFAULT_SNOWSTORM_MANOR_SAVE;
  const sanitized: SnowstormManorSave = {
    cleared: hasOwnTrue(src, 'cleared'),
    rewardClaimed: hasOwnTrue(src, 'rewardClaimed'),
    discoveredClues: sanitizeManorClues(src.discoveredClues),
    collectedTestimonies: sanitizeManorTestimonies(src.collectedTestimonies),
    completedMinigames: sanitizeManorMinigames(src.completedMinigames),
    clearCount: sanitizeManorClearCount(src.clearCount),
  };
  try {
    localStorage.setItem(SNOWSTORM_MANOR_SAVE_KEY, JSON.stringify(sanitized));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:snowstorm-manor-changed'));
      } catch {
        // Ignore post-write event dispatch errors
      }
    }
    return { save: sanitized, persisted: true };
  } catch {
    return { save: sanitized, persisted: false };
  }
}

export function saveSnowstormManorSave(next: SnowstormManorSave): SnowstormManorSave {
  return trySaveSnowstormManorSave(next).save;
}

export function isSnowstormManorCleared(): boolean {
  return loadSnowstormManorSave().cleared;
}

export function recordSnowstormManorClue(clueId: string): SnowstormManorSave {
  const cur = loadSnowstormManorSave();
  if (typeof clueId !== 'string' || !VALID_MANOR_CLUE_IDS.has(clueId)) return cur;
  if (cur.discoveredClues.includes(clueId)) return cur;
  return saveSnowstormManorSave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
}

export function recordSnowstormManorTestimony(testimonyId: string): SnowstormManorSave {
  const cur = loadSnowstormManorSave();
  if (typeof testimonyId !== 'string' || !VALID_MANOR_TESTIMONY_IDS.has(testimonyId)) return cur;
  if (cur.collectedTestimonies.includes(testimonyId)) return cur;
  return saveSnowstormManorSave({
    ...cur,
    collectedTestimonies: [...cur.collectedTestimonies, testimonyId],
  });
}

export function tryRecordSnowstormManorMinigame(gameId: string): {
  save: SnowstormManorSave;
  persisted: boolean;
} {
  const cur = loadSnowstormManorSave();
  if (typeof gameId !== 'string' || !VALID_MANOR_MINIGAME_IDS.has(gameId)) {
    return { save: cur, persisted: false };
  }
  if (cur.completedMinigames.includes(gameId)) {
    return { save: cur, persisted: true };
  }
  const { save: saved, persisted } = trySaveSnowstormManorSave({
    ...cur,
    completedMinigames: [...cur.completedMinigames, gameId],
  });
  return {
    save: persisted ? saved : cur,
    persisted,
  };
}

export function recordSnowstormManorMinigame(gameId: string): SnowstormManorSave {
  return tryRecordSnowstormManorMinigame(gameId).save;
}

export function recordSnowstormManorClear(): {
  save: SnowstormManorSave;
  isFirstClear: boolean;
  persisted: boolean;
} {
  const cur = loadSnowstormManorSave();
  const wouldBeFirstClear = !cur.rewardClaimed;
  const { save: saved, persisted } = trySaveSnowstormManorSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredClues: Array.from(
      new Set([...cur.discoveredClues, ...MANOR_CLUES.map((c) => c.id)])
    ),
    completedMinigames: Array.from(
      new Set([...cur.completedMinigames, 'manor_radio_tuner', 'manor_clock_deduction'])
    ),
    clearCount: cur.clearCount + 1,
  });
  return {
    save: persisted ? saved : cur,
    isFirstClear: persisted && wouldBeFirstClear,
    persisted,
  };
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
    cue:'勘查「壁炉暖厅」烟道刮痕与「烛光宴会厅」黑莓酒渍，摸清五位宾客的动机！',
  },
  2: {
    act: 2,
    badge: '第 2/5 幕 · 怀表与冷风暗道',
    shortTitle: '怀表与冷风暗道',
    targetRoom: 'study',
    cue:'速往「二楼 · 典藏密室书房」勘查碎裂怀表、酒渍痕迹与壁炉冷风！',
  },
  3: {
    act: 3,
    badge: '第 3/5 幕 · 截获104.2MHz密电',
    shortTitle: '截获104.2MHz密电',
    targetRoom: 'attic',
    cue:'登上「三楼 · 电报观星阁楼」接线修复短波电台，调频 104.2 MHz 截获山下密电！',
  },
  4: {
    act: 4,
    badge: '第 4/5 幕 · 拨针拼证指认真凶',
    shortTitle: '拨针拼证指认真凶',
    targetRoom: 'corridor',
    cue:'速返「二楼 · 钟塔回廊」彻查停摆在 23:17 的落地钟并拼合真相时间线，揭开密室之谜！',
  },
  5: {
    act: 5,
    badge: '第 5/5 幕 · 地下酒窖终局对决',
    shortTitle: '地下酒窖终局对决',
    targetRoom: 'cellar',
    cue:'地下暗门已悄然开启！前往「地下 · 橡木酒窖密道」查明古堡最终真相！',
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
  tags: ['五幕本格密室悬疑','短波调频 + 拨针拼证','三重惊天反转','首通 +200 蜜罐币'],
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
    emoji:'◆',
    title: '烟道配重刮痕与酒窖冷风',
    summary: '暖厅壁炉烟道内壁留有崭新的细铜丝摩擦刮痕，风门半开，正从地底倒灌出浓重的橡木酒窖阴风。',
    deductionNote: '暖厅、二楼书房与地下酒窖共用百年竖井石道——不仅能通行，还能借烟道垂落配重线遥控机关！',
  },
  {
    id: 'clue_warm_teacup',
    index: 2,
    roomId: 'dining',
    roomLabel: '一楼 · 烛光宴会厅',
    emoji:'◆',
    title: '黑莓毒酒、铜屑与未动清茶',
    summary: '倾倒的黑莓酒渍混着重型黄铜剪碎屑与微苦药粉；主位银杯里的阿尔卑斯山茶却余温尚存、滴水未减。',
    deductionNote: '有人曾在黑莓酒中混入安神镇静剂，并带着沾染酒渍的重型黄铜剪潜往楼上作案！',
  },
  {
    id: 'clue_study_draft',
    index: 3,
    roomId: 'study',
    roomLabel: '二楼 · 典藏密室书房',
    emoji:'◆',
    title: '内碎星晶怀表与壁炉冥风暗道',
    summary: '怀表玻璃全朝内侧崩碎，裂纹竟映出多出来的一道狞笑背影；桌角残酒含镇静剂，壁炉石板后更涌出令雪花倒卷的阴寒暗流！',
    deductionNote: '绝非普通外贼破窗！凶手不仅借书房壁炉暗道转运老爷，还似乎在撬开暗道时惊动了窗外某种诡异的镜影异象！',
  },
  {
    id: 'clue_snipped_wire',
    index: 4,
    roomId: 'attic',
    roomLabel: '三楼 · 电报观星阁楼',
    emoji:'◆',
    title: '104.2MHz 截获密电与镜域回声',
    summary: '接通被黑莓酒浸染的断线电报机并调谐至 104.2 MHz，先截获山下同伙索要 1896 契约的密电，紧接着电波竟提前三秒复读了我们的原话！',
    deductionNote: '23:17 停钟是嫁祸墨菲的时间诡计，而暴风雪本身似乎正借 104.2 MHz 频段监听整座古堡里的倒影！',
  },
  {
    id: 'clue_frozen_clock',
    index: 5,
    roomId: 'corridor',
    roomLabel: '二楼 · 钟塔回廊',
    emoji:'◆',
    title: '23:17 金簪诡计与《雪山六兽童谣》真相',
    summary: '拔出墨菲鎏金发簪并拨针至 00:00 后，琥珀与白羽当场崩溃供出惊悚反常：老爷 22:50 便已断气，23:17 的反锁铜铃竟与童谣逐句应验！',
    deductionNote: '琥珀与白羽下药谋财撬开壁炉暗道，意外破损古堡封印，令盘踞雪谷的活体镜魅风暴循着《雪山六兽童谣》逐个索影！',
  },
  {
    id: 'clue_hollow_cask',
    index: 6,
    roomId: 'cellar',
    roomLabel: '地下 · 橡木酒窖密道',
    emoji:'◆',
    title: '1896 银镜酒窖与伯爵幽魂反杀',
    summary: '1896 空心橡木桶自行敞开，已故雪松老爷的幽魂端着威士忌现身毒舌痛斥凶手打翻三十年陈酿，更指破高窗外贴着玻璃的第八道恐怖倒影！',
    deductionNote: '借 104.2MHz 银弦共鸣、00:00 归零钟声与 1896 银镜镇印，众人联手击碎镜魅风暴，终结童谣诅咒、晨曦破晓！',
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

const VALID_MANOR_CLUE_IDS: ReadonlySet<string> = new Set(
  MANOR_CLUES.map((c) => c.id)
);
const VALID_MANOR_TESTIMONY_IDS: ReadonlySet<string> = new Set(
  MANOR_TESTIMONIES.map((t) => t.id)
);

// ============================================================================
// ACT 1 OPENING — Snapped Bridge, Venomous Motives & 23:17 Locked-Room Bell (10 Beats!)
// ============================================================================

export const MANOR_INTRO_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '壁炉炭火正暖，铜匾上刻着古堡流传百年的《雪山六兽童谣》——可暴雪刚折断吊桥，今夜正是雪松老爷签遗嘱的最后期限。',
    actions: [
      { actorId: 'graylord', show: true, moveToX: 416, facing: 'left' },
      { actorId: 'mofei', show: true, moveToX: 256, facing: 'right', emote: 'anger' },
      { actorId: 'hupo', show: true, moveToX: 332, facing: 'left', emote: 'none' },
      { actorId: 'baiyu', show: true, moveToX: 486, facing: 'left', emote: 'none' },
      { actorId: 'xueyin', show: true, moveToX: 548, facing: 'left', emote: 'sweat' },
      { actorId: 'player', moveToX: 162, facing: 'right' },
    ],
    stageCue: 'hearth_warm',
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
    speakerName:'104.2MHz 短波电台',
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
    speakerName:'104.2MHz 山下同伙',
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
    speakerName:'104.2MHz 山下同伙',
    text: '「听清楚：23:17 落地钟的时间诡计，已经把罪名稳稳栽到那只黑猫继承人墨菲头上了吧？」',
    stageCue: 'clock_chime',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName:'104.2MHz 山下同伙',
    text: '「趁老柴犬药效未退，逼他在 1896 桶室按完指印就立刻放信号弹——滋滋……等等，窗外雪里怎么站着另一个我？！」',
    stageCue: 'snow_gust',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName:'104.2MHz 镜域回声',
    text: '滋——咔哒！电流骤冷，听筒飘出阴森童谣低吟：「三只雪兽登星阁，断线短波传鬼谣——暴风雪正在数窗里的倒影。」',
    stageCue: 'secret_draft',
    sfxCue: 'chime',
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '天哪……！前半段是琥珀的山下同伙想抢 1896 契约，可后半段那声音……竟比我开口早三秒复读了我的呼吸声！',
    actions: [{ actorId: 'xueyin', emote: 'shock', hop: true }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '有人谋财劫持、嫁祸墨菲，可这暴风雪里还藏着更诡异的真凶！不管人祸还是异象，破口都在「23:17 落地钟」！',
    actions: [{ actorId: 'player', pose: 'hold_tablet', emote: 'idea' }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '我想起来了！23:20 我上阁楼调琴时，撞见一个满身黑莓酒味的宽厚身影冲下楼——可我回头看窗，他的倒影却还贴在玻璃上没走！',
    actions: [{ actorId: 'xueyin', moveToX: 382, facing: 'left', emote: 'shock' }],
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '对了侦探！我傍晚在阁楼立式钢琴后布了 104.2MHz 银弦共鸣铜线，直通一楼与酒窖通风口……待会儿准能派上大用场！',
    actions: [{ actorId: 'xueyin', emote: 'music' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '太关键了！我们立刻赶回「二楼 · 钟塔回廊」拆解 23:17 落地钟，当众撕穿这场暴风雪密室的双重真相！',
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
    text: '一楼烟道的崭新铜丝刮痕出卖了你们！你本打算借烟道配重活扣拉落门闩与铜铃，再在 23:17 卡死座钟、23:20 上阁楼剪断电报线！',
    actions: [
      { actorId: 'player', emote: 'idea' },
      { actorId: 'graylord', emote: 'sparkle' },
    ],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '不、不对！！你们别拿我当疯子——22:50 我们把老头拖进壁炉暗道时，他半路就心脏骤停彻底断气了！',
    actions: [
      { actorId: 'hupo', pose: 'kneel_defeat', emote: 'shock', hop: true },
      { actorId: 'mofei', emote: 'shock' },
    ],
    stageCue: 'snow_gust',
    sfxCue: 'chime',
  },
  {
    speakerId: 'baiyu',
    speakerName: '白羽',
    text: '我亲手探过他的颈动脉，绝不会错！而且我们的铜丝根本没拉成——它是被一股极寒怨气凭空绞断的！',
    actions: [{ actorId: 'baiyu', pose: 'shock_jump', emote: 'shock', hop: true }],
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '那 23:17 在反锁书房里狂摇铜铃、现在还在地下酒窖里敲酒杯的，到底是谁？！窗外那场暴风雪根本在模仿咱们的影子！',
    actions: [
      { actorId: 'hupo', pose: 'idle', moveToX: 520, facing: 'right', emote: 'anger', hop: true },
      { actorId: 'baiyu', moveToX: 468, facing: 'right', emote: 'sweat' },
    ],
    stageCue: 'lantern_sway',
    sfxCue: 'door',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '狂雪骤暗，窗外冰风竟化作低吟《雪山六兽童谣》的呜咽！一楼暖厅的地窖石闸轰然自行弹开，幽冷酒香自地底涌出！',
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
        emoji:'◆',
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
            text: '烟道下方倒灌出阴冷酒香——而且壁炉铜匾正刻着第一句童谣：「六只雪兽围暖炉，老犬听钟烟囱无！」',
            actions: [{ actorId: 'player', emote: 'shock' }],
          },
          {
            speakerId: 'graylord',
            speakerName: '灰爵',
            text: '好眼力。百年竖井贯通暖厅、书房与酒窖，不仅能垂铜丝拉门闩——风雪大了，烟道回声总像有人在底下数数。',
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
        emoji:'◆',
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
    subtitle: '23:20 · 倾倒的黑莓酒与摇曳烛影',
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
        emoji:'◆',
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
            text: '等等……杯底残留着苦杏仁药味，白餐巾上的黑莓酒渍正越渗越深！就像童谣第二句：「五只雪兽赴烛宴，苦酒封喉红渍漫！」',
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
        emoji:'◆',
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
        emoji:'◆',
        label: '23:17 落地钟机关',
        shortHint: '查验停摆在 23:17 的落地钟内部机关，拨正时间并拼合真相',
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
        emoji:'◆',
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
    subtitle: '23:21 · 反锁书房、碎裂怀表与凛冽寒风',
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
        emoji:'◆',
        label: '内碎怀表与冷风壁炉',
        shortHint: '勘查内碎怀表、黑莓毒酒残渍与书房壁炉冷风暗道',
        clueId: 'clue_study_draft',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '看地毯上的怀表碎片——表蒙玻璃全朝内侧塌落，而且表盘裂镜里，竟映出我身后多站着一道狞笑的黑影！',
            actions: [{ actorId: 'player', moveToX: 256, facing: 'right', emote: 'shock', hop: true }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '桌角打翻的不只有混着镇静剂的黑莓酒，壁炉灰烬里还泼了一整瓶三十年陈酿威士忌！白羽医生，麻烦验一下！',
            actions: [
              { actorId: 'baiyu', show: true, moveToX: 516, facing: 'left', emote: 'shock' },
            ],
            sfxCue: 'chime',
          },
          {
            speakerId: 'baiyu',
            speakerName: '白羽',
            text: '这、这气味……确实是水合氯醛镇静剂！至于那瓶威士忌，大概是有人推壁炉石板时手忙脚乱撞翻的……',
            actions: [{ actorId: 'baiyu', moveToX: 494, facing: 'left', emote: 'sweat', hop: true }],
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '话音未落，壁炉石板缝隙骤然卷出刺骨寒风，吹灭半排烛火！窗外狂雪嘶鸣宛如童谣第三句——玻璃上竟隐约映出六道人影！',
            stageCue: 'secret_draft',
            sfxCue: 'door',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '壁炉石板后藏着通往地下的暗道，而且窗玻璃里怎么多了一道倒影？！这里绝不只是普通密室绑架！',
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
        emoji:'◆',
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
        emoji:'◆',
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
        emoji:'◆',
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
    subtitle: '00:15 · 尘封百年橡木酒窖的终极对决',
    ambientHint:
      '幽暗暖灯映照着一排百年橡木酒桶，古堡最深处的秘密正静候揭晓——仔细查验酒窖中央的异响吧！',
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
        emoji:'◆',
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
            text: '闭嘴！老头就算真成了鬼，1896 矿脉契约也还在桶室里——先抢到契约再管窗外那团发疯的雪暴！',
            actions: [{ actorId: 'hupo', moveToX: 442, facing: 'left', emote: 'anger', hop: true }],
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '咔哒——幽蓝冥火轻晃，厚重的 1896 空心橡木桶竟从「内部」优雅推开！一道半透明的威严幽影晃着水晶酒杯缓步浮现！',
            stageCue: 'lantern_sway',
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
// ACT 5 CLIMAX — TWIST #3: SUPERNATURAL MIRROR-ENTITY & EARL'S GHOST BLACK HUMOR! (16 Beats!)
// ============================================================================

export const DAWN_DEDUCTION_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷（伯爵幽魂）',
    text: '咳咳，别嚎了棕熊。老头子 22:50 确实顺势咽了气——可你们真以为死了，就能赖掉老夫那瓶威士忌的账？',
    actions: [
      { actorId: 'lord_cedar', show: true, moveToX: 368, facing: 'right', pose: 'hold_envelope', emote: 'sparkle', hop: true },
      { actorId: 'graylord', show: true, moveToX: 232, facing: 'right', pose: 'hold_tablet', emote: 'sparkle' },
      { actorId: 'hupo', show: true, moveToX: 468, facing: 'left', pose: 'shock_jump', emote: 'shock', hop: true },
      { actorId: 'baiyu', show: true, moveToX: 168, facing: 'right', pose: 'shock_jump', emote: 'shock', hop: true },
      { actorId: 'mofei', show: true, moveToX: 530, facing: 'left', emote: 'shock' },
      { actorId: 'xueyin', show: true, moveToX: 576, facing: 'left', emote: 'shock' },
      { actorId: 'player', moveToX: 296, facing: 'right', emote: 'shock' },
    ],
    stageCue: 'lantern_sway',
    sfxCue: 'chime',
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '鬼、鬼啊！！脚都没沾地！！白羽你不是说他心脏骤停没救了吗，怎么还端着空酒杯从桶里飘出来了？！',
    actions: [{ actorId: 'hupo', emote: 'shock', hop: true }],
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷（伯爵幽魂）',
    text: '谋财害命我可以留给巡山警署慢慢判，但我最气的是——你们俩刚才吭哧吭哧推书房壁炉暗道时，居然手滑打翻了我珍藏三十年的威士忌！',
    actions: [{ actorId: 'lord_cedar', moveToX: 390, facing: 'right', emote: 'anger', hop: true }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷（伯爵幽魂）',
    text: '三十年单一麦芽全泼进煤灰里！连酒瓶都扶不稳还敢搞密室杀人？老头子只好灵魂出窍，23:17 自己反锁书房摇铜铃叫侦探给你们收场！',
    actions: [{ actorId: 'lord_cedar', facing: 'right', emote: 'sparkle' }],
  },
  {
    speakerId: 'graylord',
    speakerName: '灰爵',
    text: '老爷生前便立过家规：哪怕已化幽魂，也绝不容劣质黑莓毒酒与翻倒的三十年威士忌，玷污雪松伯爵的体面。',
    actions: [{ actorId: 'graylord', moveToX: 244, facing: 'right', emote: 'idea' }],
    sfxCue: 'click',
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷（伯爵幽魂）',
    text: '好了，冷笑话到此为止——全员立刻闭气，抬头盯紧酒窖高窗的玻璃外面，千万别和它对视！',
    actions: [{ actorId: 'lord_cedar', facing: 'left', emote: 'shock', hop: true }],
    stageCue: 'snow_gust',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '寒意骤裂！高窗外倒卷的暴风雪凝成一面漆黑冰镜——屋里分明站着七个人，玻璃外却紧贴着第八道惨白倒影，正朝众人缓缓咧嘴！',
    stageCue: 'secret_draft',
    sfxCue: 'chime',
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷（伯爵幽魂）',
    text: '这暴风雪从来不是天灾，而是盘踞雪谷百年的活体「镜魅风暴」！它专学宾客的倒影，只等有人破开 1896 镇印，便替身入屋！',
    actions: [{ actorId: 'lord_cedar', pose: 'hold_envelope', emote: 'idea' }],
  },
  {
    speakerId: 'mofei',
    speakerName: '墨菲',
    text: '天哪！！窗玻璃里琥珀和白羽的第二重倒影自己转过头来了——它们嘴角裂到耳根，正伸手往窗缝里抠！！',
    actions: [{ actorId: 'mofei', moveToX: 514, facing: 'left', emote: 'shock', hop: true }],
    stageCue: 'snow_gust',
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '救、救命！！我的倒影在窗外冲我招手！！我全招了、毒酒假印鉴全交出来，求巡山警察赶紧把我铐进牢房吧！！',
    actions: [
      { actorId: 'hupo', pose: 'kneel_defeat', emote: 'heartbreak' },
      { actorId: 'baiyu', pose: 'kneel_defeat', emote: 'heartbreak' },
    ],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '原来 1896 矿脉契约本就是镇压镜魅的银镜镇印！琥珀卡停 23:17 座钟、撬开壁炉暗道，才让《雪山六兽童谣》化作真诅咒！',
    actions: [{ actorId: 'player', emote: 'idea', hop: true }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '侦探、老爷！我已拨响 104.2MHz 银弦共鸣铜线，23:17 落地钟也已归零 00:00——请立刻举起 1896 银镜契约破魅！',
    actions: [{ actorId: 'xueyin', moveToX: 556, facing: 'left', emote: 'music', hop: true }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '锵——！！银弦清音震碎漫天暴雪，高窗外那张扭曲的第二重倒影发出一声尖啸寸寸崩解，第一缕金色朝霞轰然穿透雪谷！',
    stageCue: 'dawn_burst',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'baiyu',
    speakerName: '白羽',
    text: '消失了……窗玻璃里终于只剩我们自己的影子……我认罪自首，这辈子我再也不敢半夜照镜子了……',
    actions: [{ actorId: 'baiyu', emote: 'sweat' }],
    stageCue: 'dawn_burst',
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷（伯爵幽魂）',
    text: '干得漂亮，小侦探！家产与银镜印鉴归墨菲——替我盯着点她，别拿剩下那半箱三十年威士忌冲奶茶。天亮了，老头子先去云端小酌咯！',
    actions: [
      { actorId: 'lord_cedar', pose: 'wave', emote: 'sparkle', hop: true },
      { actorId: 'graylord', pose: 'wave', emote: 'sparkle' },
      { actorId: 'mofei', emote: 'sparkle', hop: true },
      { actorId: 'xueyin', emote: 'music', hop: true },
    ],
    stageCue: 'dawn_burst',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '内碎怀表、104.2MHz 镜域回声、23:17 拨针破局、1896 银镜镇魅——雪松古堡永冬秘录，完美破案！',
    actions: [{ actorId: 'player', pose: 'wave', emote: 'sparkle', hop: true }],
    stageCue: 'dawn_burst',
  },
];

// ============================================================================
// Ending Summary Copy
// ============================================================================

export const MANOR_ENDING_META = {
  emoji:'◆',
  badge: '雪谷破谣名侦探',
  title: '雪松古堡密室录 · 完美破案！',
  subtitle: '《雪山六兽童谣》镜魅彻底封印 · 23:17 密室杀局与三十年威士忌奇冤昭雪',
  epilogue: [
    '随着 104.2 MHz 银弦共鸣与 00:00 钟声齐鸣，盘踞雪谷百年的活体「镜魅风暴」在金色朝霞中寸寸崩碎。笼罩古堡的漫天暴雪与血色阴霾彻底消散，巡山警署沿着抢修通畅的索道抵达——被窗外第二重倒影吓破胆的琥珀与白羽连滚带爬主动伸手戴上了手铐。',
    '壁炉暖厅重新燃起炽烈橡木火光。雪松老爷的幽魂在晨光中潇洒敬了最后一杯空气威士忌，将正式签署的家族遗嘱与 1896 银镜镇印交到红着眼眶的墨菲手中，临走还不忘叮嘱老银狼管家灰爵一定要从琥珀的罚金里扣出那瓶被泼进煤灰的三十年陈酿。',
    '雪音在晨曦下奏响轻快的冬日凯旋圆舞曲——这场从温馨暖厅层层递进至童谣惊魂、真灵异反转与冷面黑色幽默的阿尔卑斯奇案，就此成为整座雪谷最令人津津乐道的推理传奇。',
  ],
};
