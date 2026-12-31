/**
 * 《停摆的云钟天文馆》 (`cloud_observatory`)
 * High-Altitude Steam-Clockwork Celestial Observatory Mystery with Live Day/Starlight Dial
 *
 * Architecture:
 * - 5 interconnected walkable rooms (`sky_bridge`, `clock_hall`, `weather_archive`, `dome_chamber`, `star_terrace`)
 * - Live Day / Starlight celestial dial (`day` ↔ `starlight`) revealing dual-layer clues & room atmospheres
 * - 6 core clues + 4 suspect testimonies + 2 embedded tactile minigames + 2 dramatic Dead-End sequences
 * - Strict persist-before-reward save layer (`dongdong_cloud_observatory_v1`) with full JSON/prototype sanitization
 */

import type { CharacterSpecies } from './character';
import type { MysteryCastSpriteId } from './mysteryCastSprites';
import type {
  StoryActorPose,
  StoryActorSpecies,
  StoryEmoteId,
} from './storyTheaterTypes';

export type ObservatoryRoomId =
  | 'sky_bridge'
  | 'clock_hall'
  | 'weather_archive'
  | 'dome_chamber'
  | 'star_terrace';

export type ObservatorySkyMode = 'day' | 'starlight';

export type ObservatoryStageCue =
  | 'none'
  | 'cloud_breeze'
  | 'clock_tick'
  | 'star_glimmer'
  | 'prism_beam'
  | 'airlock_pulse'
  | 'dawn_burst';

export type ObservatorySfxCue =
  | 'click'
  | 'paper'
  | 'chime'
  | 'metal'
  | 'door'
  | 'lock'
  | 'clock'
  | 'sparkle'
  | 'dawn';

export type ObservatoryMinigameId = 'clock_gear_sync' | 'star_prism_align';

export type ObservatoryDeathId = 'cloud_pendulum_abyss' | 'cloud_eclipse_gaze';

export interface ObservatoryCastDef {
  id: string;
  name: string;
  roleTitle: string;
  storySpecies: StoryActorSpecies;
  renderSpecies: CharacterSpecies;
  mysterySpriteId?: MysteryCastSpriteId;
  portraitId: string;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  outfitColor?: string;
  furColor?: string;
  skinColor?: string;
  hiddenInitially?: boolean;
}

export interface ObservatoryBeatAction {
  actorId: string; // 'player' or a cast id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface ObservatoryStoryBeat {
  speakerId: string; // 'player' | cast id | 'narrator'
  speakerName: string; // UI replaces 'player' with character nickname
  portraitId?: string;
  text: string; // Crisp 18..52 Chinese chars for clean speech bubbles
  actions?: ObservatoryBeatAction[];
  stageCue?: ObservatoryStageCue;
  sfxCue?: ObservatorySfxCue;
  /** Optional automatic sky-dial shift during cinematic moments */
  forceSkyMode?: ObservatorySkyMode;
}

export interface ObservatoryHotspotDef {
  id: string;
  kind: 'clue' | 'suspect' | 'mechanism';
  x: number; // Center X in 640x360 logical coords
  y: number; // Center Y
  w: number;
  h: number;
  label: string;
  shortHint: string;
  clueId?: string;
  testimonyId?: string;
  minigameId?: ObservatoryMinigameId;
  /** When set, full clue unlock requires this skyMode (other mode shows helpful hint beats) */
  requiresSkyMode?: ObservatorySkyMode;
  wrongSkyBeats?: ObservatoryStoryBeat[];
  beats: ObservatoryStoryBeat[];
  /** Optional alternate beats shown when inspecting in starlight mode after day (or vice versa) */
  starlightBonusBeats?: ObservatoryStoryBeat[];
}

export interface ObservatoryDoorExit {
  side: 'left' | 'right';
  targetRoom: ObservatoryRoomId;
  label: string;
}

export interface ObservatoryRoomDef {
  id: ObservatoryRoomId;
  floorTag: string;
  name: string;
  fullTitle: string;
  subtitle: string;
  ambientHint: string;
  defaultSpawnX: number;
  cast: ObservatoryCastDef[];
  hotspots: ObservatoryHotspotDef[];
  exits: ObservatoryDoorExit[];
}

export interface ObservatoryClueRecord {
  id: string;
  index: number; // 1..6
  roomId: ObservatoryRoomId;
  roomLabel: string;
  skyHint: 'day' | 'starlight' | 'both';
  title: string;
  summary: string;
  deductionNote: string;
}

export interface ObservatoryTestimonyRecord {
  id: string;
  actorId: string;
  name: string;
  role: string;
  roomId: ObservatoryRoomId;
  roomLabel: string;
  portraitId: string;
  bio: string;
  testimony: string;
}

export interface ObservatoryActMeta {
  act: 1 | 2 | 3 | 4;
  badge: string;
  shortTitle: string;
  targetRoom: ObservatoryRoomId;
  cue: string;
}

export interface ObservatoryDeathDef {
  id: ObservatoryDeathId;
  code: string;
  title: string;
  subtitle: string;
  epitaph: string;
  hint: string;
  accentHex: string;
  bgHex: string;
}

export interface CloudObservatorySave {
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredClues: string[];
  collectedTestimonies: string[];
  completedMinigames: string[];
  discoveredDeaths: ObservatoryDeathId[];
  clearCount: number;
}

// ============================================================================
// Save Persistence (localStorage: dongdong_cloud_observatory_v1)
// ============================================================================

export const STORAGE_KEY = 'dongdong_cloud_observatory_v1';
export const CLOUD_OBSERVATORY_CHANGED_EVENT = 'dongdong:cloud-observatory-changed';
export const OBSERVATORY_FIRST_CLEAR_REWARD = 160;

export const DEFAULT_CLOUD_OBSERVATORY_SAVE: CloudObservatorySave = {
  cleared: false,
  rewardClaimed: false,
  discoveredClues: [],
  collectedTestimonies: [],
  completedMinigames: [],
  discoveredDeaths: [],
  clearCount: 0,
};

const VALID_MINIGAME_IDS: ReadonlySet<string> = new Set<ObservatoryMinigameId>([
  'clock_gear_sync',
  'star_prism_align',
]);

const VALID_DEATH_IDS: ReadonlySet<string> = new Set<ObservatoryDeathId>([
  'cloud_pendulum_abyss',
  'cloud_eclipse_gaze',
]);

function cloneDefaultSave(): CloudObservatorySave {
  return {
    cleared: false,
    rewardClaimed: false,
    discoveredClues: [],
    collectedTestimonies: [],
    completedMinigames: [],
    discoveredDeaths: [],
    clearCount: 0,
  };
}

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const proto = Object.getPrototypeOf(raw);
  return proto === Object.prototype || proto === null;
}

function sanitizeIdList(raw: unknown, allowed: ReadonlySet<string>): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && allowed.has(item)) {
      seen.add(item);
    }
  }
  return Array.from(seen);
}

function sanitizeDeathList(raw: unknown): ObservatoryDeathId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<ObservatoryDeathId>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_DEATH_IDS.has(item)) {
      seen.add(item as ObservatoryDeathId);
    }
  }
  return Array.from(seen);
}

function sanitizeClearCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.max(0, Math.floor(raw))
    : 0;
}

export function loadCloudObservatorySave(): CloudObservatorySave {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return cloneDefaultSave();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return cloneDefaultSave();
    const own = (key: string): unknown =>
      Object.prototype.hasOwnProperty.call(parsed, key) ? parsed[key] : undefined;
    return {
      cleared: own('cleared') === true,
      rewardClaimed: own('rewardClaimed') === true,
      discoveredClues: sanitizeIdList(own('discoveredClues'), VALID_CLUE_IDS),
      collectedTestimonies: sanitizeIdList(own('collectedTestimonies'), VALID_TESTIMONY_IDS),
      completedMinigames: sanitizeIdList(own('completedMinigames'), VALID_MINIGAME_IDS),
      discoveredDeaths: sanitizeDeathList(own('discoveredDeaths')),
      clearCount: sanitizeClearCount(own('clearCount')),
    };
  } catch {
    return cloneDefaultSave();
  }
}

export function trySaveCloudObservatorySave(next: CloudObservatorySave): {
  save: CloudObservatorySave;
  persisted: boolean;
} {
  const sanitized: CloudObservatorySave = {
    cleared: next.cleared === true,
    rewardClaimed: next.rewardClaimed === true,
    discoveredClues: sanitizeIdList(next.discoveredClues, VALID_CLUE_IDS),
    collectedTestimonies: sanitizeIdList(next.collectedTestimonies, VALID_TESTIMONY_IDS),
    completedMinigames: sanitizeIdList(next.completedMinigames, VALID_MINIGAME_IDS),
    discoveredDeaths: sanitizeDeathList(next.discoveredDeaths),
    clearCount: sanitizeClearCount(next.clearCount),
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { save: sanitized, persisted: false };
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    try {
      window.dispatchEvent(new Event(CLOUD_OBSERVATORY_CHANGED_EVENT));
    } catch {
      // Ignore post-write event dispatch errors
    }
    return { save: sanitized, persisted: true };
  } catch {
    return { save: sanitized, persisted: false };
  }
}

export function saveCloudObservatorySave(next: CloudObservatorySave): CloudObservatorySave {
  return trySaveCloudObservatorySave(next).save;
}

export function isCloudObservatoryCleared(): boolean {
  return loadCloudObservatorySave().cleared;
}

export function recordCloudObservatoryClue(clueId: string): CloudObservatorySave {
  const cur = loadCloudObservatorySave();
  if (typeof clueId !== 'string' || !VALID_CLUE_IDS.has(clueId)) return cur;
  if (cur.discoveredClues.includes(clueId)) return cur;
  return saveCloudObservatorySave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
}

export function recordCloudObservatoryTestimony(testimonyId: string): CloudObservatorySave {
  const cur = loadCloudObservatorySave();
  if (typeof testimonyId !== 'string' || !VALID_TESTIMONY_IDS.has(testimonyId)) return cur;
  if (cur.collectedTestimonies.includes(testimonyId)) return cur;
  return saveCloudObservatorySave({
    ...cur,
    collectedTestimonies: [...cur.collectedTestimonies, testimonyId],
  });
}

export function recordCloudObservatoryMinigame(gameId: ObservatoryMinigameId): CloudObservatorySave {
  const cur = loadCloudObservatorySave();
  if (typeof gameId !== 'string' || !VALID_MINIGAME_IDS.has(gameId)) return cur;
  if (cur.completedMinigames.includes(gameId)) return cur;
  return saveCloudObservatorySave({
    ...cur,
    completedMinigames: [...cur.completedMinigames, gameId],
  });
}

export function recordCloudObservatoryDeath(deathId: ObservatoryDeathId): CloudObservatorySave {
  const cur = loadCloudObservatorySave();
  if (typeof deathId !== 'string' || !VALID_DEATH_IDS.has(deathId)) return cur;
  if (cur.discoveredDeaths.includes(deathId)) return cur;
  return saveCloudObservatorySave({
    ...cur,
    discoveredDeaths: [...cur.discoveredDeaths, deathId],
  });
}

export function recordCloudObservatoryClear(): {
  save: CloudObservatorySave;
  persisted: boolean;
  isFirstClear: boolean;
} {
  const cur = loadCloudObservatorySave();
  const wouldBeFirstClear = !cur.rewardClaimed;
  const { save: saved, persisted } = trySaveCloudObservatorySave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredClues: Array.from(
      new Set([...cur.discoveredClues, ...OBSERVATORY_CLUES.map((c) => c.id)])
    ),
    completedMinigames: Array.from(
      new Set([...cur.completedMinigames, 'clock_gear_sync', 'star_prism_align'])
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
// Lobby, Ending, Acts & Taboo Dead-End Metadata
// ============================================================================

export const OBSERVATORY_LOBBY_META = {
  title: '停摆的云钟天文馆',
  subtitle: '高空蒸汽钟表天文悬疑 · 实时昼夜天球仪双视野解谜',
  premise:
    '浮于绒溪谷万米云海之上的「云钟天文馆」突发异象——三层楼高的黄铜主钟摆骤然停死在 04:04，天穹被冻结在落日与星夜的夹缝之间，首席天文学家白羽长老凭空失踪。拨动「白昼云海 ☀ / 星夜观测 ✦」昼夜天球仪，揭开星图暗语并在风暴撕裂云桥前重启云钟！',
  tags: [
    '昼夜天球仪双视野',
    '铜钟齿轮 + 星轨折射',
    '5大高空全景舱室',
    `首通 +${OBSERVATORY_FIRST_CLEAR_REWARD} 蜜罐币`,
  ],
  firstClearReward: OBSERVATORY_FIRST_CLEAR_REWARD,
};

export const OBSERVATORY_ENDING_META = {
  title: '云钟复鸣 · 06:00 破晓云海',
  badge: '星穹护钟者',
  subtitle: '《停摆的云钟天文馆》真结局达成 · 逆蚀风暴消散',
  epilogue: [
    '随着四面黄铜星镜将星夜光束精准汇入穹顶晶核，星台气闸在清脆泄压声中弹开，困守阻尼阀一整夜的首席天文学家白羽长老安然脱险。',
    '停摆在 04:04 的三层楼高巨型摆锤重新荡起雄浑弧线，六声悠扬的破晓钟鸣穿透云层，停滞半空的云鲸群摆尾长吟，跃入暖金晨光。',
    '凌巽、老木、云朵与白枭艾伦围在观星台栏杆边向你致敬——这场几乎震碎浮空天文馆的逆蚀危机，终于在你的齿轮校准与星轨偏折下化险为夷。',
  ],
};

export const OBSERVATORY_ACTS: Record<1 | 2 | 3 | 4, ObservatoryActMeta> = {
  1: {
    act: 1,
    badge: '第 1/4 幕 · 04:04 停摆云桥',
    shortTitle: '04:04 停摆云桥',
    targetRoom: 'sky_bridge',
    cue: '在「云桥悬廊」与「巨钟齿轮厅」查验浮标铭牌与停摆摆锤，试试切换昼夜天球仪！',
  },
  2: {
    act: 2,
    badge: '第 2/4 幕 · 铜钟三环调频',
    shortTitle: '铜钟三环调频',
    targetRoom: 'clock_hall',
    cue: '在「巨钟齿轮厅」校准黄铜三环齿轮锁（04:04 → 06:00），并前往气象档案馆翻查荧光密档！',
  },
  3: {
    act: 3,
    badge: '第 3/4 幕 · 星夜荧光与四镜折射',
    shortTitle: '星夜荧光与四镜折射',
    targetRoom: 'dome_chamber',
    cue: '切至「星夜观测 ✦」读懂气象密档，再去「星穹圆顶大厅」完成四镜星轨折射调校！',
  },
  4: {
    act: 4,
    badge: '第 4/4 幕 · 星台破晓重启',
    shortTitle: '星台破晓重启',
    targetRoom: 'star_terrace',
    cue: '齿轮共振与星穹折射均已就绪！前往「星台云巅」开启气闸暗舱，营救首席并重启云钟！',
  },
};

export const OBSERVATORY_DEATH_DEFS: Record<ObservatoryDeathId, ObservatoryDeathDef> = {
  cloud_pendulum_abyss: {
    id: 'cloud_pendulum_abyss',
    code: 'DEAD END · C-01',
    title: '停摆钟摆坠云渊',
    subtitle: '你在未锁定三环齿轮调频锁前，探身跨进了悬空配重深井',
    epitaph:
      '卡死在 04:04 的千斤铜锤骤然脱齿坠落，狂暴气流瞬间掀翻铁栅栏——你在失重与齿轮尖啸中坠入了万米云渊……',
    hint: '切勿在齿轮调频锁未稳固前攀爬右侧悬空配重井！请先完成「铜钟星盘齿轮调频锁」校准。',
    accentHex: '#f59e0b',
    bgHex: '#120a04',
  },
  cloud_eclipse_gaze: {
    id: 'cloud_eclipse_gaze',
    code: 'DEAD END · C-02',
    title: '逆蚀星镜直视症',
    subtitle: '你在穹顶星轨尚未偏折前，用裸眼直视了未装滤片的逆蚀副镜',
    epitaph:
      '一道冰蓝逆蚀日冕顺着黄铜镜筒刺穿瞳孔，星图与时间在你意识里同时倒转——你如同摆锤般永远定格在了 04:04……',
    hint: '切勿直接凑近左侧无滤片的「逆蚀警告副镜」！请先操作中央折射仪完成四镜星轨偏折。',
    accentHex: '#38bdf8',
    bgHex: '#050918',
  },
};

export const OBSERVATORY_DEATH_IDS: readonly ObservatoryDeathId[] = [
  'cloud_pendulum_abyss',
  'cloud_eclipse_gaze',
];

// ============================================================================
// 6 Core Clues & 4 Cast Testimonies
// ============================================================================

export const OBSERVATORY_CLUES: ObservatoryClueRecord[] = [
  {
    id: 'clue_cloud_whale_log',
    index: 1,
    roomId: 'sky_bridge',
    roomLabel: '云桥悬廊',
    skyHint: 'both',
    title: '云桥浮标铜铭与荧光航标',
    summary:
      '白昼阳光照出黄铜锚柱刻字「04:04 非故障，乃避蚀位」；切至星夜模式后，锚柱底面浮现荧光齿比「3-0-3」（外 3 · 中 0 · 内 3）。',
    deductionNote: '云钟并非意外故障，而是有人在 04:04 主动实施了紧急避蚀制动！',
  },
  {
    id: 'clue_pendulum_notch',
    index: 2,
    roomId: 'clock_hall',
    roomLabel: '巨钟齿轮厅',
    skyHint: 'day',
    title: '04:04 摆锤银表卡榫',
    summary:
      '卡死主摆擒纵叉的并非生锈碎片，而是白羽长老随身佩戴的银壳星盘怀表，表盖内侧留有紧急减震划痕。',
    deductionNote: '白羽长老用自己的怀表楔住主摆，只为替天文馆争取加固时间。',
  },
  {
    id: 'clue_gear_resonance',
    index: 3,
    roomId: 'clock_hall',
    roomLabel: '巨钟齿轮厅',
    skyHint: 'both',
    title: '三环齿轮调频共振解锁',
    summary:
      '将外、中、内三层黄铜星盘齿轮校准至 06:00 破晓谐振位后，主发条的过载压力已平稳卸除。',
    deductionNote: '主钟机械传动力矩已恢复安全，只待穹顶星光触发释放信号。',
  },
  {
    id: 'clue_barometer_spike',
    index: 4,
    roomId: 'weather_archive',
    roomLabel: '气象档案馆',
    skyHint: 'both',
    title: '逆蚀骤降气压墨线',
    summary:
      '气压自记仪在 04:00 画出断崖式低谷，切至星夜模式可见羊皮纸夹层的磷光批注：「四镜偏折，可化日冕」。',
    deductionNote: '一场罕见的逆蚀日冕风暴正悬于穹顶正上方，必须用星镜把能量导离。',
  },
  {
    id: 'clue_star_key_note',
    index: 5,
    roomId: 'weather_archive',
    roomLabel: '气象档案馆',
    skyHint: 'starlight',
    title: '星夜荧光密档 · 暗舱定位',
    summary:
      '仅在星夜观测模式下显形的星磷密信写明：白羽长老独自爬上星台手扶减压阀，却因外侧气闸老化反锁受困！',
    deductionNote: '首席并未失踪——他就在星台气闸暗舱内，需要穹顶光脉冲解除外锁！',
  },
  {
    id: 'clue_starlight_beam',
    index: 6,
    roomId: 'dome_chamber',
    roomLabel: '星穹圆顶大厅',
    skyHint: 'starlight',
    title: '星穹四镜折射光束合拢',
    summary:
      '四面黄铜反射镜校准后，星夜光束精准贯通中央水晶棱镜，逆蚀风压骤降并向星台气闸发出了开锁脉冲！',
    deductionNote: '通往星台暗舱的气闸已解除压力封锁，即刻前往星台重启云钟！',
  },
];

export const OBSERVATORY_TESTIMONIES: ObservatoryTestimonyRecord[] = [
  {
    id: 'test_lingxun',
    actorId: 'lingxun',
    name: '凌巽',
    role: '见习云钟技师 · 风系龙',
    roomId: 'sky_bridge',
    roomLabel: '云桥悬廊',
    portraitId: 'lingxun',
    bio: '借调来维护高空气流翼片的风系龙少年，熟悉风压表与浮桥索具。',
    testimony:
      '「04:04 整我听见钟厅传来清脆的金属楔入声，随后天色就像按了暂停键，连云鲸都悬在桥边一动不动！」',
  },
  {
    id: 'test_laomu',
    actorId: 'beaver_laomu',
    name: '老木',
    role: '退休海狸技师',
    roomId: 'clock_hall',
    roomLabel: '巨钟齿轮厅',
    portraitId: 'laomu',
    bio: '亲手浇筑云钟主齿环三十年的海狸老师傅，听齿轮声就能辨别松紧。',
    testimony:
      '「主发条压根没断！是长老故意停在 04:04 避开共振峰，想重启必须先把三层黄铜星盘调到 06:00 谐振位！」',
  },
  {
    id: 'test_cloud',
    actorId: 'bunny_cloud',
    name: '云朵',
    role: '气象兔档案员',
    roomId: 'weather_archive',
    roomLabel: '气象档案馆',
    portraitId: 'yunduo_obs',
    bio: '抱着气压卷轴四处奔走的垂耳白兔，熟知云海气流与星磷墨水配方。',
    testimony:
      '「白羽长老昨晚急匆匆借走了一瓶星磷隐形墨水，说白昼下会被人误读，只有切到星夜模式才能看见密信！」',
  },
  {
    id: 'test_allen',
    actorId: 'allen_owl',
    name: '艾伦',
    role: '白枭观测员',
    roomId: 'dome_chamber',
    roomLabel: '星穹圆顶大厅',
    portraitId: 'allen_obs',
    bio: '彻夜守在圆顶折射仪旁的雪白猫头鹰观测员，对星镜角度格外敏感。',
    testimony:
      '「04:04 的风暴冲击震偏了四面星镜，千万别碰左边没装滤片的逆蚀副镜——快用中央星轨仪把光束引回晶核！」',
  },
];

const VALID_CLUE_IDS: ReadonlySet<string> = new Set(OBSERVATORY_CLUES.map((c) => c.id));
const VALID_TESTIMONY_IDS: ReadonlySet<string> = new Set(OBSERVATORY_TESTIMONIES.map((t) => t.id));

// ============================================================================
// Room Order, Cast & Full Multi-Act Story Beats (~65+ Crisp Beats)
// ============================================================================

export const OBSERVATORY_ROOM_ORDER: readonly ObservatoryRoomId[] = [
  'sky_bridge',
  'clock_hall',
  'weather_archive',
  'dome_chamber',
  'star_terrace',
];

export const OBSERVATORY_INTRO_BEATS: ObservatoryStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '高空观星旁白',
    text: '万米云海之上，黄铜与彩绘玻璃筑成的云钟天文馆正悬浮在冻结的暮光中。',
    stageCue: 'cloud_breeze',
    sfxCue: 'chime',
  },
  {
    speakerId: 'lingxun',
    speakerName: '凌巽',
    portraitId: 'lingxun',
    text: '你终于赶上浮空缆车了！快看主钟塔，巨型摆锤已经死死停在 04:04 整整三小时！',
    actions: [
      { actorId: 'lingxun', facing: 'left', emote: 'shock', hop: true },
      { actorId: 'player', moveToX: 168, facing: 'right' },
    ],
    sfxCue: 'clock',
  },
  {
    speakerId: 'player',
    speakerName: '调查员',
    text: '天色卡在黄昏与星夜之间，连远处的云鲸群都静止不动……白羽长老去哪儿了？',
    actions: [{ actorId: 'player', facing: 'right' }],
  },
  {
    speakerId: 'lingxun',
    speakerName: '凌巽',
    portraitId: 'lingxun',
    text: '昨晚风暴响起后就没人见过长老。先别慌，你手里那枚便携昼夜天球仪派上大用场了！',
    actions: [{ actorId: 'lingxun', emote: 'idea', facing: 'left' }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'lingxun',
    speakerName: '凌巽',
    portraitId: 'lingxun',
    text: '点右上角切换「白昼云海 ☀」与「星夜观测 ✦」，白昼看铜铭，星夜显荧光密文！',
    actions: [{ actorId: 'lingxun', emote: 'sparkle', hop: true }],
    stageCue: 'star_glimmer',
  },
];

export const GEAR_SYNC_LEADIN_BEATS: ObservatoryStoryBeat[] = [
  {
    speakerId: 'beaver_laomu',
    speakerName: '老木',
    portraitId: 'laomu',
    text: '小家伙眼力真毒！这套三环铜钟星盘锁正卡在 04:04 死点，强扳会把齿牙崩断！',
    actions: [{ actorId: 'beaver_laomu', facing: 'left', emote: 'idea' }],
    sfxCue: 'metal',
  },
  {
    speakerId: 'beaver_laomu',
    speakerName: '老木',
    portraitId: 'laomu',
    text: '按浮标提示的 06:00 破晓谐振位，把外、中、内三环依次拨正，咱们就能稳住发条！',
    actions: [{ actorId: 'beaver_laomu', hop: true }],
    stageCue: 'clock_tick',
  },
];

export const GEAR_SYNC_SUCCESS_BEATS: ObservatoryStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '机械共鸣',
    text: '咔哒——轰隆！三层黄铜齿环严丝合缝咬合，沉寂的蒸汽管路发出一声舒缓的长鸣！',
    stageCue: 'clock_tick',
    sfxCue: 'lock',
  },
  {
    speakerId: 'beaver_laomu',
    speakerName: '老木',
    portraitId: 'laomu',
    text: '漂亮！主钟发条的过载压力卸下来了！不过摆锤还在等穹顶传来的星光释放脉冲。',
    actions: [{ actorId: 'beaver_laomu', emote: 'sparkle', hop: true }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'player',
    speakerName: '调查员',
    text: '明白！接下来去右侧「气象档案馆」和「星穹圆顶大厅」，查清长老留下的星夜密档！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
  },
];

export const PRISM_LEADIN_BEATS: ObservatoryStoryBeat[] = [
  {
    speakerId: 'allen_owl',
    speakerName: '艾伦',
    portraitId: 'allen_obs',
    text: '太好了，你已经读懂了长老的星磷密信！四面黄铜星镜的轨道全都在这里！',
    actions: [{ actorId: 'allen_owl', facing: 'left', emote: 'sparkle' }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'allen_owl',
    speakerName: '艾伦',
    portraitId: 'allen_obs',
    text: '转动四面反射镜，让星夜光束接力射入中央水晶棱镜，就能中和逆蚀并解锁星台气闸！',
    actions: [{ actorId: 'allen_owl', hop: true }],
    stageCue: 'prism_beam',
    forceSkyMode: 'starlight',
  },
];

export const PRISM_SUCCESS_BEATS: ObservatoryStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '星穹共振',
    text: '湛蓝与鎏金交织的星光贯穿四镜，中央棱镜绽放出耀眼星芒，穹顶风压骤然平息！',
    stageCue: 'prism_beam',
    sfxCue: 'sparkle',
    forceSkyMode: 'starlight',
  },
  {
    speakerId: 'allen_owl',
    speakerName: '艾伦',
    portraitId: 'allen_obs',
    text: '成功了！星台暗舱的气闸解锁灯变绿了！快去最右侧「星台云巅」救出白羽长老！',
    actions: [{ actorId: 'allen_owl', emote: 'sparkle', hop: true }],
    sfxCue: 'lock',
  },
  {
    speakerId: 'player',
    speakerName: '调查员',
    text: '走，去星台云巅打开气闸，让停摆的云钟重新指向破晓！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
  },
];

export const OBSERVATORY_TERRACE_LOCKED_BEATS: ObservatoryStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '星台暗舱',
    text: '厚重的黄铜气闸舷窗内，一束微弱的暖金手电正有节奏地闪烁着摩斯信号……',
    stageCue: 'airlock_pulse',
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '调查员',
    text: '里面有人！短光长光拼出来的是「06:00」——白羽长老真的被反锁在减压暗舱里！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
  },
  {
    speakerId: 'narrator',
    speakerName: '气闸仪表盘',
    text: '气压阀仍处于高压锁定状态：需同时完成「铜钟齿轮调频锁」与「星穹四镜折射调校」方可开舱。',
    sfxCue: 'metal',
  },
];

export const OBSERVATORY_FINALE_BEATS: ObservatoryStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '气闸解封',
    text: '嗤——！伴随柔和的蒸汽泄压声，黄铜气闸门缓缓旋开，一道银白羽影踏出暗舱！',
    stageCue: 'airlock_pulse',
    sfxCue: 'lock',
    actions: [
      { actorId: 'chief_baiyu', show: true, moveToX: 432, facing: 'left', emote: 'sparkle', hop: true },
      { actorId: 'player', moveToX: 280, facing: 'right' },
    ],
  },
  {
    speakerId: 'chief_baiyu',
    speakerName: '白羽长老',
    portraitId: 'baiyu_obs',
    text: '咳咳……真没想到这么快就有人读懂我的星磷密档，还稳稳偏折了逆蚀星轨！',
    actions: [{ actorId: 'chief_baiyu', facing: 'left', emote: 'sparkle' }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '调查员',
    text: '长老您没事太好了！您用银怀表卡住 04:04 主摆，就是为了拖延共振保护整座云钟吧？',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
  },
  {
    speakerId: 'chief_baiyu',
    speakerName: '白羽长老',
    portraitId: 'baiyu_obs',
    text: '正是如此。昨晚逆蚀骤临，我只来得及楔住擒纵叉再爬上星台拉紧风压阀，却被老门锁困住。',
    actions: [{ actorId: 'chief_baiyu', moveToX: 396, facing: 'left' }],
  },
  {
    speakerId: 'chief_baiyu',
    speakerName: '白羽长老',
    portraitId: 'baiyu_obs',
    text: '现在齿轮谐振与四镜星轨均已就位——请与我一同按下主钟释放杆，迎接 06:00 的破晓吧！',
    actions: [{ actorId: 'chief_baiyu', emote: 'idea', hop: true }],
    sfxCue: 'metal',
  },
  {
    speakerId: 'narrator',
    speakerName: '云钟复鸣',
    text: '铛——铛——铛！停摆的巨钟重新轰鸣，指针越过 04:04 划向 06:00，万丈晨曦瞬间铺满云海！',
    stageCue: 'dawn_burst',
    sfxCue: 'dawn',
    forceSkyMode: 'day',
  },
  {
    speakerId: 'chief_baiyu',
    speakerName: '白羽长老',
    portraitId: 'baiyu_obs',
    text: '听啊，停滞了一夜的云鲸群再次唱起晨歌。这份「星穹护钟者」谢礼，请务必收下！',
    actions: [
      { actorId: 'chief_baiyu', emote: 'sparkle', hop: true },
      { actorId: 'player', hop: true },
    ],
    stageCue: 'dawn_burst',
    sfxCue: 'sparkle',
  },
];

export const OBSERVATORY_ROOMS: Record<ObservatoryRoomId, ObservatoryRoomDef> = {
  sky_bridge: {
    id: 'sky_bridge',
    floorTag: '入口浮桥',
    name: '云桥悬廊',
    fullTitle: '入口浮桥 · 云桥悬廊',
    subtitle: '万米云海上的黄铜悬索桥，云鲸静悬雾间',
    ambientHint: '高空云风轻拂铜索，切换「白昼云海 / 星夜观测」可查验双层浮标。',
    defaultSpawnX: 168,
    cast: [
      {
        id: 'lingxun',
        name: '凌巽',
        roleTitle: '见习技师·风系龙',
        storySpecies: 'snow_fox',
        renderSpecies: 'lingxun',
        portraitId: 'lingxun',
        x: 310,
        y: 282,
        facing: 'left',
        outfitColor: '#2563eb',
      },
    ],
    hotspots: [
      {
        id: 'hs_cloud_whale_log',
        kind: 'clue',
        x: 472,
        y: 204,
        w: 64,
        h: 62,
        label: '云桥黄铜浮标铭牌',
        shortHint: '查验白昼铜刻与星夜荧光航标',
        clueId: 'clue_cloud_whale_log',
        beats: [
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '黄铜浮标在暖阳下显出一行新刻的字：「04:04 非故障，乃避蚀缓冲位」！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'cloud_breeze',
            sfxCue: 'metal',
          },
          {
            speakerId: 'lingxun',
            speakerName: '凌巽',
            portraitId: 'lingxun',
            text: '果然是人为紧急制动！试试切到「星夜观测 ✦」，浮标下面好像还有磷光数字！',
            actions: [{ actorId: 'lingxun', facing: 'right', emote: 'idea' }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'narrator',
            speakerName: '卷宗收录',
            text: '【线索 1/6】已记录「云桥浮标铜铭与荧光航标」——齿比密码「外 3 · 中 0 · 内 3」（3-0-3）指向巨钟齿轮厅。',
            sfxCue: 'paper',
          },
        ],
        starlightBonusBeats: [
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '星夜观测下，浮标底座发出幽蓝荧光：「齿比 3-0-3（外 3 · 中 0 · 内 3）/ 目标破晓 06:00」！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'star_glimmer',
            sfxCue: 'chime',
          },
          {
            speakerId: 'lingxun',
            speakerName: '凌巽',
            portraitId: 'lingxun',
            text: '太清楚了！白昼铭文配星夜齿比，难怪普通人怎么查都找不到故障点！',
            actions: [{ actorId: 'lingxun', facing: 'right', emote: 'sparkle' }],
          },
          {
            speakerId: 'narrator',
            speakerName: '卷宗收录',
            text: '【线索 1/6】已完整核实白昼铜铭与星夜齿比密码，快向右进入「巨钟齿轮厅」！',
            sfxCue: 'paper',
          },
        ],
      },
      {
        id: 'hs_talk_lingxun',
        kind: 'suspect',
        x: 310,
        y: 249,
        w: 38,
        h: 66,
        label: '见习技师·凌巽',
        shortHint: '询问停摆瞬间的风压与云鲸异象',
        testimonyId: 'test_lingxun',
        beats: [
          {
            speakerId: 'lingxun',
            speakerName: '凌巽',
            portraitId: 'lingxun',
            text: '我本来在调校浮桥的迎风翼片，04:04 整突然听见钟厅里“铛”的一声脆响！',
            actions: [{ actorId: 'lingxun', facing: 'left', emote: 'sweat' }],
            sfxCue: 'clock',
          },
          {
            speakerId: 'lingxun',
            speakerName: '凌巽',
            portraitId: 'lingxun',
            text: '紧接着整片云海就像被琥珀封住，连正在迁徙的云鲸都悬在栏杆外一动不动。',
            actions: [{ actorId: 'lingxun', facing: 'left' }],
            stageCue: 'cloud_breeze',
          },
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '金属楔入声加上骤然静止的气流……我去右侧巨钟齿轮厅找老木师傅看看！',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
        ],
      },
    ],
    exits: [{ side: 'right', targetRoom: 'clock_hall', label: '巨钟齿轮厅' }],
  },

  clock_hall: {
    id: 'clock_hall',
    floorTag: '核心机械殿',
    name: '巨钟齿轮厅',
    fullTitle: '核心机械殿 · 巨钟齿轮厅',
    subtitle: '三层楼高巨型黄铜钟摆停死在 04:04',
    ambientHint: '右侧深井处于未制动高压区，切勿在齿轮调频完成前贸然探身。',
    defaultSpawnX: 120,
    cast: [
      {
        id: 'beaver_laomu',
        name: '老木',
        roleTitle: '退休海狸技师',
        storySpecies: 'elder_shiba',
        renderSpecies: 'otter',
        portraitId: 'laomu',
        x: 224,
        y: 282,
        facing: 'right',
        furColor: '#8b5a2b',
        skinColor: '#e6c29f',
        outfitColor: '#92400e',
      },
    ],
    hotspots: [
      {
        id: 'hs_pendulum_notch',
        kind: 'clue',
        x: 320,
        y: 226,
        w: 64,
        h: 80,
        label: '04:04 巨型钟摆擒纵叉',
        shortHint: '检查卡死主摆的银壳星盘怀表',
        clueId: 'clue_pendulum_notch',
        beats: [
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '等等——卡在主摆擒纵叉齿缝里的不是断齿，是一枚银壳星盘怀表！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'clock_tick',
            sfxCue: 'metal',
          },
          {
            speakerId: 'beaver_laomu',
            speakerName: '老木',
            portraitId: 'laomu',
            text: '天哪，那是白羽长老戴了四十年的宝贝怀表！他宁愿垫坏怀表也要卡死 04:04？',
            actions: [{ actorId: 'beaver_laomu', facing: 'right', emote: 'shock', hop: true }],
            sfxCue: 'clock',
          },
          {
            speakerId: 'narrator',
            speakerName: '卷宗收录',
            text: '【线索 2/6】已记录「04:04 摆锤银表卡榫」——证明停摆是首席亲手触发的紧急避蚀！',
            sfxCue: 'paper',
          },
        ],
      },
      {
        id: 'hs_clock_gear_sync',
        kind: 'mechanism',
        x: 388,
        y: 240,
        w: 56,
        h: 56,
        label: '铜钟星盘齿轮调频锁',
        shortHint: '调校三环黄铜齿轮至 06:00 共振位',
        clueId: 'clue_gear_resonance',
        minigameId: 'clock_gear_sync',
        beats: [
          {
            speakerId: 'beaver_laomu',
            speakerName: '老木',
            portraitId: 'laomu',
            text: '三环黄铜齿轮早已稳稳咬合在 06:00 破晓谐振位，主钟随时可以迎接重启！',
            actions: [{ actorId: 'beaver_laomu', emote: 'sparkle' }],
            sfxCue: 'lock',
          },
        ],
      },
      {
        id: 'hs_talk_laomu',
        kind: 'suspect',
        x: 224,
        y: 249,
        w: 38,
        h: 66,
        label: '退休海狸技师·老木',
        shortHint: '请教三环黄铜齿轮的共振校准法则',
        testimonyId: 'test_laomu',
        beats: [
          {
            speakerId: 'beaver_laomu',
            speakerName: '老木',
            portraitId: 'laomu',
            text: '别听外面瞎传什么“老机器报废”！我浇筑的青铜齿环再转一百年都不会裂！',
            actions: [{ actorId: 'beaver_laomu', facing: 'left', emote: 'anger' }],
            sfxCue: 'metal',
          },
          {
            speakerId: 'beaver_laomu',
            speakerName: '老木',
            portraitId: 'laomu',
            text: '长老故意把主摆停在 04:04 避开共振峰，你把右边的三环调频锁拨到 06:00 谐振就行。',
            actions: [{ actorId: 'beaver_laomu', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'beaver_laomu',
            speakerName: '老木',
            portraitId: 'laomu',
            text: '记住咯！锁没调好之前千万别靠近最右边那口悬空配重深井，坠锤脱齿可不是闹着玩的！',
            actions: [{ actorId: 'beaver_laomu', emote: 'sweat' }],
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'sky_bridge', label: '云桥悬廊' },
      { side: 'right', targetRoom: 'weather_archive', label: '气象档案馆' },
    ],
  },

  weather_archive: {
    id: 'weather_archive',
    floorTag: '晴雨星图库',
    name: '气象档案馆',
    fullTitle: '晴雨星图库 · 气象档案馆',
    subtitle: '气压自记仪、云鲸迁徙志与星磷密档陈列室',
    ambientHint: '切换至「星夜观测 ✦」可让馆内隐藏的星磷荧光批注与密信显形！',
    defaultSpawnX: 118,
    cast: [
      {
        id: 'bunny_cloud',
        name: '云朵',
        roleTitle: '气象兔档案员',
        storySpecies: 'angora_bunny',
        renderSpecies: 'bunny',
        mysterySpriteId: 'yunduo_obs',
        portraitId: 'yunduo_obs',
        x: 196,
        y: 282,
        facing: 'right',
        furColor: '#f8fafc',
        skinColor: '#fecdd3',
        outfitColor: '#38bdf8',
      },
    ],
    hotspots: [
      {
        id: 'hs_barometer_spike',
        kind: 'clue',
        x: 316,
        y: 214,
        w: 68,
        h: 54,
        label: '气压自记仪与羊皮图谱',
        shortHint: '查验 04:00 骤降墨线与星夜荧光批注',
        clueId: 'clue_barometer_spike',
        beats: [
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '气压自记仪的红墨线在 04:00 整断崖式暴跌，比百年云海飓风还陡峭！',
            actions: [{ actorId: 'player', facing: 'right' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'bunny_cloud',
            speakerName: '云朵',
            portraitId: 'yunduo_obs',
            text: '那是极罕见的「逆蚀日冕压」！快切到星夜模式，羊皮纸夹层里还有长老的荧光字！',
            actions: [{ actorId: 'bunny_cloud', facing: 'right', emote: 'idea', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'narrator',
            speakerName: '卷宗收录',
            text: '【线索 4/6】已记录「逆蚀骤降气压墨线」——揭示必须用穹顶四镜偏折星轨护顶！',
            sfxCue: 'paper',
          },
        ],
        starlightBonusBeats: [
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '星夜光下，气压图背面浮现清晰磷光：「逆蚀将临，唯以四镜偏折星轨方可护顶」！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'star_glimmer',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'bunny_cloud',
            speakerName: '云朵',
            portraitId: 'yunduo_obs',
            text: '太神了！那旁边展柜里那张空白星图，在星夜模式下肯定也藏着长老的行踪！',
            actions: [{ actorId: 'bunny_cloud', facing: 'right', emote: 'sparkle', hop: true }],
          },
          {
            speakerId: 'narrator',
            speakerName: '卷宗收录',
            text: '【线索 4/6】已完整核实逆蚀气压与星磷批注，快在星夜下查验右侧「荧光星图台」！',
            sfxCue: 'paper',
          },
        ],
      },
      {
        id: 'hs_star_key_note',
        kind: 'clue',
        x: 458,
        y: 210,
        w: 68,
        h: 56,
        label: '星夜荧光密档台',
        shortHint: '需切换至「星夜观测 ✦」读取隐形星磷密信',
        clueId: 'clue_star_key_note',
        requiresSkyMode: 'starlight',
        wrongSkyBeats: [
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '白昼阳光太亮了，这张深蓝星图羊皮纸表面看起来空空如也，只闻到淡淡星磷味……',
            actions: [{ actorId: 'player', facing: 'right' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'bunny_cloud',
            speakerName: '云朵',
            portraitId: 'yunduo_obs',
            text: '快拨动右上角昼夜天球仪（或按 T 键）切到「星夜观测 ✦」，星磷密信就会立刻发光！',
            actions: [{ actorId: 'bunny_cloud', facing: 'right', emote: 'idea', hop: true }],
            sfxCue: 'chime',
          },
        ],
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '星磷显影',
            text: '深靛星光洒落桌面，整张空白星图骤然亮起青金密文与星台气闸剖面图！',
            stageCue: 'star_glimmer',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '找到了！「我登星台手扶减压阀，外侧气闸老化反锁。请校准四镜星轨发射开锁光脉冲！」',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'bunny_cloud',
            speakerName: '云朵',
            portraitId: 'yunduo_obs',
            text: '长老没有失踪，他被困在星台暗舱里了！快去右侧「星穹圆顶大厅」找艾伦调校四镜！',
            actions: [{ actorId: 'bunny_cloud', facing: 'right', emote: 'shock', hop: true }],
          },
          {
            speakerId: 'narrator',
            speakerName: '卷宗收录',
            text: '【线索 5/6】已破译「星夜荧光密档 · 暗舱定位」——白羽长老正等待穹顶解锁脉冲！',
            sfxCue: 'lock',
          },
        ],
      },
      {
        id: 'hs_talk_cloud',
        kind: 'suspect',
        x: 196,
        y: 249,
        w: 38,
        h: 66,
        label: '气象兔·云朵',
        shortHint: '询问白羽长老借走星磷墨水的细节',
        testimonyId: 'test_cloud',
        beats: [
          {
            speakerId: 'bunny_cloud',
            speakerName: '云朵',
            portraitId: 'yunduo_obs',
            text: '昨晚三点半，长老抱着怀表冲进档案馆，匆匆借走了一瓶特制星磷隐形墨水。',
            actions: [{ actorId: 'bunny_cloud', facing: 'left', emote: 'sweat' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'bunny_cloud',
            speakerName: '云朵',
            portraitId: 'yunduo_obs',
            text: '那种墨水在白昼下完全透明，只有切到「星夜观测 ✦」才会泛起幽蓝星光哦！',
            actions: [{ actorId: 'bunny_cloud', facing: 'right', emote: 'idea', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '多谢提醒！我这就用昼夜天球仪在星夜光下把展台上的密档查个水落石出。',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'clock_hall', label: '巨钟齿轮厅' },
      { side: 'right', targetRoom: 'dome_chamber', label: '星穹圆顶大厅' },
    ],
  },

  dome_chamber: {
    id: 'dome_chamber',
    floorTag: '折射仪穹顶',
    name: '星穹圆顶大厅',
    fullTitle: '折射仪穹顶 · 星穹圆顶大厅',
    subtitle: '彩绘玻璃天穹、黄铜折射仪与中央晶核棱镜',
    ambientHint: '左侧逆蚀副镜未装滤片切勿直视；操作中央四镜折射台引导星光！',
    defaultSpawnX: 118,
    cast: [
      {
        id: 'allen_owl',
        name: '艾伦',
        roleTitle: '观测员白枭',
        storySpecies: 'courier_owl',
        renderSpecies: 'owl',
        mysterySpriteId: 'allen_obs',
        portraitId: 'allen_obs',
        x: 476,
        y: 282,
        facing: 'left',
      },
    ],
    hotspots: [
      {
        id: 'hs_star_prism_align',
        kind: 'mechanism',
        x: 324,
        y: 218,
        w: 80,
        h: 80,
        label: '中央星穹四镜折射台',
        shortHint: '转动四面黄铜星镜将星光汇入中央晶核',
        clueId: 'clue_starlight_beam',
        minigameId: 'star_prism_align',
        beats: [
          {
            speakerId: 'allen_owl',
            speakerName: '艾伦',
            portraitId: 'allen_obs',
            text: '四面黄铜星镜光束正稳定汇聚在晶核中心，通往星台暗舱的气闸解锁信号已经发出！',
            actions: [{ actorId: 'allen_owl', emote: 'sparkle' }],
            stageCue: 'prism_beam',
            sfxCue: 'chime',
          },
        ],
      },
      {
        id: 'hs_talk_allen',
        kind: 'suspect',
        x: 476,
        y: 249,
        w: 38,
        h: 66,
        label: '观测员白枭·艾伦',
        shortHint: '询问穹顶四镜偏折与逆蚀副镜警示',
        testimonyId: 'test_allen',
        beats: [
          {
            speakerId: 'allen_owl',
            speakerName: '艾伦',
            portraitId: 'allen_obs',
            text: '04:04 那阵高空震波把穹顶四面反射镜全都震歪了，星光根本照不到中央水晶！',
            actions: [{ actorId: 'allen_owl', facing: 'left', emote: 'sweat' }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'allen_owl',
            speakerName: '艾伦',
            portraitId: 'allen_obs',
            text: '还有！千万别去偷看左边那台没装滤片的「逆蚀警告副镜」，裸眼直视会被强光冻结意识！',
            actions: [{ actorId: 'allen_owl', facing: 'left', emote: 'shock', hop: true }],
          },
          {
            speakerId: 'player',
            speakerName: '调查员',
            text: '记住了！我只操作中央的四镜折射台，把星光平稳导回晶核解除气闸封锁。',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'weather_archive', label: '气象档案馆' },
      { side: 'right', targetRoom: 'star_terrace', label: '星台云巅' },
    ],
  },

  star_terrace: {
    id: 'star_terrace',
    floorTag: '晨曦观测露台',
    name: '星台云巅',
    fullTitle: '晨曦观测露台 · 星台云巅',
    subtitle: '悬于无垠云海之巅的露天星台与气闸暗舱',
    ambientHint: '完成齿轮调频与四镜折射后，点击黄铜气闸暗舱即可营救首席并重启云钟！',
    defaultSpawnX: 162,
    cast: [
      {
        id: 'chief_baiyu',
        name: '白羽长老',
        roleTitle: '首席天文学家',
        storySpecies: 'owl_teacher',
        renderSpecies: 'owl',
        mysterySpriteId: 'baiyu_obs',
        portraitId: 'baiyu_obs',
        x: 452,
        y: 282,
        facing: 'left',
        hiddenInitially: true,
      },
    ],
    hotspots: [
      {
        id: 'hs_terrace_hatch',
        kind: 'mechanism',
        x: 468,
        y: 204,
        w: 72,
        h: 74,
        label: '星台黄铜气闸暗舱',
        shortHint: '查看暗舱求救光斑或启动重启云钟终局',
        beats: OBSERVATORY_TERRACE_LOCKED_BEATS,
      },
    ],
    exits: [{ side: 'left', targetRoom: 'dome_chamber', label: '星穹圆顶大厅' }],
  },
};

export function computeObservatoryAct(
  clues: readonly string[],
  minigames: readonly string[]
): 1 | 2 | 3 | 4 {
  const gearDone = minigames.includes('clock_gear_sync');
  const prismDone = minigames.includes('star_prism_align');
  if (gearDone && prismDone) return 4;
  if (prismDone && !gearDone) return 2;
  if (gearDone || clues.includes('clue_star_key_note')) return 3;
  if (clues.includes('clue_cloud_whale_log') || clues.includes('clue_pendulum_notch')) {
    return 2;
  }
  return 1;
}
