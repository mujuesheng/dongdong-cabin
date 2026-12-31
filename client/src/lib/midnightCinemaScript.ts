/**
 * 《午夜加映：胶片第 13 排》 (`midnight_cinema`)
 * Surreal 3-Filter Film Reality Mystery Instance — Script, Clues, Testimonies & Persistence
 *
 * Signature Mechanic:
 *   Players switch live between 3 cinematic reality filters (`silent_bw` 黑白默片 /
 *   `retro_arcade` 霓虹街机 / `storybook` 童话绘本) using HUD buttons or keys `1` / `2` / `3`.
 *   Each filter transforms the 640×360 stage rendering AND materializes hidden cross-reality
 *   clues, testimonies, and mechanisms across 5 interconnected vintage cinema rooms.
 *
 * Save Key: `dongdong_midnight_cinema_v1` (strict persist-before-reward + prototype sanitization).
 */

import type { StoryActorPose, StoryActorSpecies, StoryEmoteId } from './storyTheaterTypes';

export type CinemaRoomId =
  | 'velvet_lobby'
  | 'auditorium_13'
  | 'projection_booth'
  | 'darkroom_splice'
  | 'silver_backstage';

export type CinemaFilterId = 'silent_bw' | 'retro_arcade' | 'storybook';

export type CinemaMinigameId = 'cinema_reel_splice' | 'cinema_prism_sync';

export type CinemaDeadEndId = 'cinema_seat13_sit' | 'cinema_nitrate_burn';

export type CinemaSfxCue = 'click' | 'paper' | 'chime' | 'door' | 'sparkle' | 'reel' | 'prism';

export interface CinemaFilterMeta {
  readonly id: CinemaFilterId;
  readonly hotkey: '1' | '2' | '3';
  readonly shortLabel: string;
  readonly fullLabel: string;
  readonly badgeEmoji: string;
  readonly accentHex: string;
  readonly eraTag: string;
  readonly desc: string;
}

export const CINEMA_FILTER_ORDER: readonly CinemaFilterId[] = [
  'silent_bw',
  'retro_arcade',
  'storybook',
] as const;

export const CINEMA_FILTERS: Readonly<Record<CinemaFilterId, CinemaFilterMeta>> = {
  silent_bw: {
    id: 'silent_bw',
    hotkey: '1',
    shortLabel: '黑白默片',
    fullLabel: '黑白默片 · 1928 银盐胶片',
    badgeEmoji: '🎞',
    accentHex: '#e2e8f0',
    eraTag: '18fps · 银盐默片',
    desc: '黑白高反差胶片滤镜，显影默片时代的隐藏字幕、票根戳印与错接底片。',
  },
  retro_arcade: {
    id: 'retro_arcade',
    hotkey: '2',
    shortLabel: '霓虹街机',
    fullLabel: '霓虹街机 · 1989 赛博投影',
    badgeEmoji: '🕹',
    accentHex: '#38bdf8',
    eraTag: '60Hz · 扫描线霓虹',
    desc: '霓虹合成波扫描线滤镜，显影电子密码矩阵、棱镜同步频率与电路暗纹。',
  },
  storybook: {
    id: 'storybook',
    hotkey: '3',
    shortLabel: '童话绘本',
    fullLabel: '童话绘本 · 暖金手绘胶卷',
    badgeEmoji: '📖',
    accentHex: '#fbbf24',
    eraTag: '24fps · 暖金水彩',
    desc: '暖色水彩手绘滤镜，显影藤蔓暗门、放映员温情手记与银幕后台真迹。',
  },
};

export interface CinemaCastDef {
  id: string;
  name: string;
  roleTitle: string;
  species: StoryActorSpecies;
  portraitId: string;
  spriteRole: 'xiaoxia_shiba' | 'mozhu_panda' | 'ali_fox' | 'mozhua_cat';
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hiddenInitially?: boolean;
}

export interface CinemaBeatAction {
  actorId: string; // 'player' | cast id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface CinemaStoryBeat {
  speakerId: string; // 'player' | cast id | 'narrator'
  speakerName: string;
  text: string; // Crisp 18..52 Chinese chars
  actions?: CinemaBeatAction[];
  sfxCue?: CinemaSfxCue;
  suggestFilter?: CinemaFilterId;
}

export interface CinemaHotspotDef {
  id: string;
  kind: 'clue' | 'suspect' | 'taboo';
  x: number; // Center X in 640x360 logical coords
  y: number; // Center Y
  w: number;
  h: number;
  label: string;
  shortHint: string;
  /** When set, hotspot is fully materialized only in this filter; in other filters it shimmers as an echo */
  requiredFilter?: CinemaFilterId;
  clueId?: string;
  testimonyId?: string;
  minigameId?: CinemaMinigameId;
  deadEndId?: CinemaDeadEndId;
  beats: CinemaStoryBeat[];
}

export interface CinemaDoorExit {
  side: 'left' | 'right';
  targetRoom: CinemaRoomId;
  label: string;
  requiresBackstageUnlock?: boolean;
}

export interface CinemaRoomDef {
  id: CinemaRoomId;
  floorTag: string;
  name: string;
  fullTitle: string;
  subtitle: string;
  lockedUntilSync?: boolean;
  defaultSpawnX: number;
  cast: CinemaCastDef[];
  hotspots: CinemaHotspotDef[];
  exits: CinemaDoorExit[];
}

export interface CinemaClueRecord {
  id: string;
  index: number; // 1..6
  roomId: CinemaRoomId;
  roomLabel: string;
  filterId: CinemaFilterId;
  title: string;
  summary: string;
  deductionNote: string;
}

export interface CinemaTestimonyRecord {
  id: string;
  actorId: string;
  portraitId: string;
  name: string;
  role: string;
  roomLabel: string;
  species: StoryActorSpecies;
  bio: string;
  testimony: string;
}

export interface CinemaActMeta {
  act: 1 | 2 | 3 | 4 | 5;
  badge: string;
  shortTitle: string;
  targetRoom: CinemaRoomId;
  recommendedFilter: CinemaFilterId;
  cue: string;
}

export interface CinemaDeadEndDef {
  id: CinemaDeadEndId;
  code: string;
  title: string;
  subtitle: string;
  epitaph: string;
  hint: string;
  accentHex: string;
  bgHex: string;
  promptTitle: string;
  promptDesc: string;
  riskLabel: string;
  safeLabel: string;
  safeToast: string;
}

export interface MidnightCinemaSave {
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredClues: string[];
  collectedTestimonies: string[];
  completedMinigames: CinemaMinigameId[];
  discoveredDeadEnds: CinemaDeadEndId[];
  clearCount: number;
}

// ============================================================================
// Constants & Strict Whitelists
// ============================================================================

export const STORAGE_KEY = 'dongdong_midnight_cinema_v1';
export const MIDNIGHT_CINEMA_FIRST_CLEAR_REWARD = 160;

export const CINEMA_ROOM_ORDER: readonly CinemaRoomId[] = [
  'velvet_lobby',
  'auditorium_13',
  'projection_booth',
  'darkroom_splice',
  'silver_backstage',
] as const;

export const CINEMA_CLUES: readonly CinemaClueRecord[] = [
  {
    id: 'clue_torn_ticket',
    index: 1,
    roomId: 'velvet_lobby',
    roomLabel: '一楼 · 绒红售票大厅',
    filterId: 'silent_bw',
    title: '00:13 撕裂午夜票根',
    summary: '黑白默片滤镜下，售票窗口玻璃浮现出银盐字迹：第 13 排 13 号午夜加映，三盘母带错接成环。',
    deductionNote: '这并非灵异停映，而是三部不同年代的 35mm 残片被强行粘进同一卷母带，引发三重现实叠加！',
  },
  {
    id: 'clue_popcorn_reel',
    index: 2,
    roomId: 'auditorium_13',
    roomLabel: '一楼 · 十三排主放映厅',
    filterId: 'retro_arcade',
    title: '霓虹像素帧序编码',
    summary: '切换霓虹街机滤镜后，第 13 排走廊地毯亮起品红与青色点阵：标注着五段胶片的原始帧序与 60Hz 快门相位。',
    deductionNote: '暗房拼帧台必须按「开场→街机坠影→绘本迷途→三棱折射→银幕谢幕」还原，才能解除时空乱码！',
  },
  {
    id: 'clue_storybook_script',
    index: 3,
    roomId: 'auditorium_13',
    roomLabel: '一楼 · 十三排主放映厅',
    filterId: 'storybook',
    title: '童话分镜手绘残页',
    summary: '童话绘本滤镜让银幕下方长出暖金藤蔓，卷轴上留有默片先生的钢笔字：三部老电影是我舍不得销毁的梦。',
    deductionNote: '老黑猫放映员并非被恶灵掳走，而是为了抢救三卷濒临销毁的绝版胶片，独自走入了银幕光束！',
  },
  {
    id: 'clue_spliced_strip',
    index: 4,
    roomId: 'darkroom_splice',
    roomLabel: '二楼 · 硝酸暗房剪辑室',
    filterId: 'silent_bw',
    title: '修复完毕的 35mm 母带',
    summary: '在黑白默片冷光剪辑台重新拼合五帧胶片后，断裂的齿孔重新咬合，三条时间线的杂音瞬间平息。',
    deductionNote: '物理胶片已恢复正确顺序，接下来必须前往二楼放映机房校准三色光学棱镜！',
  },
  {
    id: 'clue_prism_shutter',
    index: 5,
    roomId: 'projection_booth',
    roomLabel: '二楼 · 碳弧放映机房',
    filterId: 'retro_arcade',
    title: '三色棱镜黄金相位锁',
    summary: '将默片 18fps、街机 60Hz 与绘本 24fps 同步锁定至黄金相位后，银幕幕布深处响起幕后暗门解锁声。',
    deductionNote: '三重视界已经同频共振，通往「银幕后台片场」的金色侧门正式开启！',
  },
  {
    id: 'clue_silver_curtain',
    index: 6,
    roomId: 'silver_backstage',
    roomLabel: '银幕后 · 银幕后台片场',
    filterId: 'storybook',
    title: '午夜谢幕真结局拷贝',
    summary: '在童话绘本暖光中拉响银幕落幕金绳，被困在光束里的老黑猫放映员终于带着完好胶片重返人间！',
    deductionNote: '旧胶片不必被遗忘，只要还有观众愿意坐进午夜影厅，光影就会永远温柔续映。',
  },
] as const;

export const CINEMA_TESTIMONIES: readonly CinemaTestimonyRecord[] = [
  {
    id: 'testimony_xiaoxia',
    actorId: 'xiao_xia',
    portraitId: 'xiaoxia_cinema',
    name: '小夏',
    role: '午夜卖品部柴犬',
    roomLabel: '一楼 · 绒红售票大厅',
    species: 'shiba_friend',
    bio: '守着焦糖爆米花机的热情柴犬，总会在午夜场送出一张神秘的加映券。',
    testimony: '「零点十三分一过，整座影厅突然一会儿变黑白、一会儿闪霓虹！默片先生抱着三卷旧片冲进银幕就没再出来！」',
  },
  {
    id: 'testimony_mozhu',
    actorId: 'bingyan_mozhu',
    portraitId: 'mozhu_cinema',
    name: '墨竹',
    role: '蓝熊猫领座员',
    roomLabel: '一楼 · 十三排主放映厅',
    species: 'wolf_officer',
    bio: '拎着黄铜手电的沉稳蓝熊猫领座员，熟记每一排绒布座椅的影厅守则。',
    testimony: '「千万别直接坐进发光的 13-13 空座！切换霓虹和绘本滤镜细看影厅，地毯和银幕边都藏着默片先生留下的记号。」',
  },
  {
    id: 'testimony_ali',
    actorId: 'ali',
    portraitId: 'ali_cinema',
    name: '阿狸',
    role: '35mm 胶片剪辑狐',
    roomLabel: '二楼 · 硝酸暗房剪辑室',
    species: 'snow_fox',
    bio: '颈间挂着放大镜的机敏剪辑狐，擅长在红灯暗房里接驳百年老胶卷。',
    testimony: '「暗房右侧的硝酸灯箱已经过热，千万别徒手碰！请切到黑白默片滤镜，在冷光拼帧台把五帧乱序胶片排回正序。」',
  },
  {
    id: 'testimony_mozhua',
    actorId: 'mozhua',
    portraitId: 'mozhua_cinema',
    name: '默片先生',
    role: '老黑猫放映员',
    roomLabel: '银幕后 · 银幕后台片场',
    species: 'fold_cat',
    bio: '戴着黄铜单片眼镜的老派黑猫放映员，守护福瑞夜市边缘这座老影院四十年。',
    testimony: '「我想把默片、街机与童话三部老片一起留下来，却把快门频率拧乱了……谢谢你替我拼好胶片，拉响金色谢幕绳吧！」',
  },
] as const;

export const CINEMA_DEAD_ENDS: Readonly<Record<CinemaDeadEndId, CinemaDeadEndDef>> = {
  cinema_seat13_sit: {
    id: 'cinema_seat13_sit',
    code: 'DEAD END · F-01',
    title: '第十三排永久席',
    subtitle: '你违背了影厅午夜守则，径直坐进了无人预约的 13-13 猩红空座',
    epitaph:
      '丝绒椅背如胶片齿孔般缓缓向内合拢，银幕里黑白默片的观众齐刷刷转过头来微笑——咔哒一声快门落定，你成了第 13 排永不散场的黑白定格影……',
    hint: '第 13 排 13 号空座是错接胶片的现实锚点！请改用【霓虹街机】与【童话绘本】滤镜勘查走廊与银幕边缘，切勿直接落座。',
    accentHex: '#f43f5e',
    bgHex: '#12050a',
    promptTitle: '禁忌空座 · 第 13 排 13 号',
    promptDesc: '丝绒座椅上浮着一层冰冷的银盐微光，扶手刻着小字：「未校准母带前落座者，将补位成为胶片第 13 帧。」你要坐下去吗？',
    riskLabel: '冒险坐进第 13 排 13 号空座',
    safeLabel: '冷静退开，先切换滤镜勘查线索',
    safeToast: '你收住脚步退回过道——先按 2/3 切换滤镜勘查影厅，别落入 13-13 席陷阱！',
  },
  cinema_nitrate_burn: {
    id: 'cinema_nitrate_burn',
    code: 'DEAD END · F-02',
    title: '硝酸胶片焚影',
    subtitle: '你在未降温的情况下徒手拉开了滚烫的老式碳弧硝酸灯箱',
    epitaph:
      '百年硝酸纤维底片在高温碳弧火花下骤然爆燃，刺目雪白的银幕强光瞬间吞没整间暗房，午夜加映连同你的身影一起化作漫天漂浮的灰白胶片屑……',
    hint: '右侧过热的硝酸灯箱绝对不可徒手开启！请切换至【黑白默片】滤镜，操作暗房中央安全的「35mm 冷光胶片拼帧台」。',
    accentHex: '#f97316',
    bgHex: '#140804',
    promptTitle: '高危告警 · 过热硝酸灯箱',
    promptDesc: '老式碳弧灯箱滋滋作响，滚烫的硝酸胶片盘正冒出焦糊白烟。阿狸曾警告切勿徒手触碰——你确定要强行拉开灯箱吗？',
    riskLabel: '强行拉开滚烫的硝酸胶片灯箱',
    safeLabel: '立刻关紧闸门，改用冷光拼帧台',
    safeToast: '好险！你迅速退离过热灯箱，前往中央冷光拼帧台安全拼接胶片。',
  },
};

const VALID_CLUE_IDS: ReadonlySet<string> = new Set(CINEMA_CLUES.map((c) => c.id));
const VALID_TESTIMONY_IDS: ReadonlySet<string> = new Set(CINEMA_TESTIMONIES.map((t) => t.id));
const VALID_MINIGAME_IDS: ReadonlySet<CinemaMinigameId> = new Set<CinemaMinigameId>([
  'cinema_reel_splice',
  'cinema_prism_sync',
]);
const VALID_DEAD_END_IDS: ReadonlySet<CinemaDeadEndId> = new Set<CinemaDeadEndId>([
  'cinema_seat13_sit',
  'cinema_nitrate_burn',
]);

export const DEFAULT_MIDNIGHT_CINEMA_SAVE: MidnightCinemaSave = {
  cleared: false,
  rewardClaimed: false,
  discoveredClues: [],
  collectedTestimonies: [],
  completedMinigames: [],
  discoveredDeadEnds: [],
  clearCount: 0,
};

function sanitizeStringArray<T extends string>(raw: unknown, allowed: ReadonlySet<T>): T[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<T>();
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      item !== '__proto__' &&
      item !== 'constructor' &&
      item !== 'prototype' &&
      allowed.has(item as T)
    ) {
      seen.add(item as T);
    }
  }
  return Array.from(seen);
}

function sanitizeClearCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function loadMidnightCinemaSave(): MidnightCinemaSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_MIDNIGHT_CINEMA_SAVE,
        discoveredClues: [],
        collectedTestimonies: [],
        completedMinigames: [],
        discoveredDeadEnds: [],
      };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) {
      return {
        ...DEFAULT_MIDNIGHT_CINEMA_SAVE,
        discoveredClues: [],
        collectedTestimonies: [],
        completedMinigames: [],
        discoveredDeadEnds: [],
      };
    }
    const own = (k: string): unknown =>
      Object.prototype.hasOwnProperty.call(parsed, k) ? parsed[k] : undefined;
    return {
      cleared: own('cleared') === true,
      rewardClaimed: own('rewardClaimed') === true,
      discoveredClues: sanitizeStringArray(own('discoveredClues'), VALID_CLUE_IDS),
      collectedTestimonies: sanitizeStringArray(own('collectedTestimonies'), VALID_TESTIMONY_IDS),
      completedMinigames: sanitizeStringArray(own('completedMinigames'), VALID_MINIGAME_IDS),
      discoveredDeadEnds: sanitizeStringArray(own('discoveredDeadEnds'), VALID_DEAD_END_IDS),
      clearCount: sanitizeClearCount(own('clearCount')),
    };
  } catch {
    return {
      ...DEFAULT_MIDNIGHT_CINEMA_SAVE,
      discoveredClues: [],
      collectedTestimonies: [],
      completedMinigames: [],
      discoveredDeadEnds: [],
    };
  }
}

export function trySaveMidnightCinemaSave(next: MidnightCinemaSave): {
  save: MidnightCinemaSave;
  persisted: boolean;
} {
  const sanitized: MidnightCinemaSave = {
    cleared: next.cleared === true,
    rewardClaimed: next.rewardClaimed === true,
    discoveredClues: sanitizeStringArray(next.discoveredClues, VALID_CLUE_IDS),
    collectedTestimonies: sanitizeStringArray(next.collectedTestimonies, VALID_TESTIMONY_IDS),
    completedMinigames: sanitizeStringArray(next.completedMinigames, VALID_MINIGAME_IDS),
    discoveredDeadEnds: sanitizeStringArray(next.discoveredDeadEnds, VALID_DEAD_END_IDS),
    clearCount: sanitizeClearCount(next.clearCount),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:midnight-cinema-changed'));
      } catch {
        // Ignore post-write event dispatch errors
      }
    }
    return { save: sanitized, persisted: true };
  } catch {
    return { save: sanitized, persisted: false };
  }
}

export function isMidnightCinemaCleared(): boolean {
  return loadMidnightCinemaSave().cleared;
}

export function recordMidnightCinemaClue(clueId: string): MidnightCinemaSave {
  const cur = loadMidnightCinemaSave();
  if (!VALID_CLUE_IDS.has(clueId) || cur.discoveredClues.includes(clueId)) return cur;
  const { save, persisted } = trySaveMidnightCinemaSave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
  return persisted ? save : cur;
}

export function recordMidnightCinemaTestimony(testimonyId: string): MidnightCinemaSave {
  const cur = loadMidnightCinemaSave();
  if (!VALID_TESTIMONY_IDS.has(testimonyId) || cur.collectedTestimonies.includes(testimonyId)) {
    return cur;
  }
  const { save, persisted } = trySaveMidnightCinemaSave({
    ...cur,
    collectedTestimonies: [...cur.collectedTestimonies, testimonyId],
  });
  return persisted ? save : cur;
}

export function recordMidnightCinemaMinigame(gameId: CinemaMinigameId): MidnightCinemaSave {
  const cur = loadMidnightCinemaSave();
  if (!VALID_MINIGAME_IDS.has(gameId) || cur.completedMinigames.includes(gameId)) return cur;
  const { save, persisted } = trySaveMidnightCinemaSave({
    ...cur,
    completedMinigames: [...cur.completedMinigames, gameId],
  });
  return persisted ? save : cur;
}

export function recordMidnightCinemaDeadEnd(deadEndId: CinemaDeadEndId): MidnightCinemaSave {
  const cur = loadMidnightCinemaSave();
  if (!VALID_DEAD_END_IDS.has(deadEndId) || cur.discoveredDeadEnds.includes(deadEndId)) return cur;
  const { save, persisted } = trySaveMidnightCinemaSave({
    ...cur,
    discoveredDeadEnds: [...cur.discoveredDeadEnds, deadEndId],
  });
  return persisted ? save : cur;
}

/**
 * STRICT persist-before-reward clear recorder.
 * Callers MUST ONLY mint Honey Coins when `persisted && isFirstClear` is true!
 */
export function recordMidnightCinemaClear(): {
  save: MidnightCinemaSave;
  persisted: boolean;
  isFirstClear: boolean;
} {
  const cur = loadMidnightCinemaSave();
  const wouldBeFirstClear = !cur.rewardClaimed;
  const { save: saved, persisted } = trySaveMidnightCinemaSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredClues: Array.from(
      new Set([...cur.discoveredClues, ...CINEMA_CLUES.map((c) => c.id)])
    ),
    completedMinigames: Array.from(
      new Set<CinemaMinigameId>([
        ...cur.completedMinigames,
        'cinema_reel_splice',
        'cinema_prism_sync',
      ])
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
// Five-Act Narrative Meta & Lobby / Ending Metadata
// ============================================================================

export const CINEMA_ACTS: Readonly<Record<1 | 2 | 3 | 4 | 5, CinemaActMeta>> = {
  1: {
    act: 1,
    badge: '第 1/5 幕 · 午夜加映票根',
    shortTitle: '午夜加映票根',
    targetRoom: 'velvet_lobby',
    recommendedFilter: 'silent_bw',
    cue: '在「绒红售票大厅」切至【1 黑白默片】滤镜，勘查售票窗口的 00:13 撕裂票根！',
  },
  2: {
    act: 2,
    badge: '第 2/5 幕 · 第十三排双重视界',
    shortTitle: '十三排双重视界',
    targetRoom: 'auditorium_13',
    recommendedFilter: 'retro_arcade',
    cue: '进入「十三排主放映厅」，分别切至【2 霓虹街机】与【3 童话绘本】搜集两道跨现实线索！',
  },
  3: {
    act: 3,
    badge: '第 3/5 幕 · 35mm 胶片拼帧',
    shortTitle: '35mm 胶片拼帧',
    targetRoom: 'darkroom_splice',
    recommendedFilter: 'silent_bw',
    cue: '前往「硝酸暗房剪辑室」，切至【1 黑白默片】操作冷光拼帧台复原五帧母带！',
  },
  4: {
    act: 4,
    badge: '第 4/5 幕 · 三色棱镜同步',
    shortTitle: '三色棱镜同步',
    targetRoom: 'projection_booth',
    recommendedFilter: 'retro_arcade',
    cue: '前往「碳弧放映机房」，切至【2 霓虹街机】启动三色棱镜同步机对齐三轨频率！',
  },
  5: {
    act: 5,
    badge: '第 5/5 幕 · 银幕后台谢幕',
    shortTitle: '银幕后台谢幕',
    targetRoom: 'silver_backstage',
    recommendedFilter: 'storybook',
    cue: '银幕侧门已开！踏入「银幕后台片场」并切至【3 童话绘本】，解救老黑猫放映员！',
  },
};

export function computeCinemaAct(
  clues: readonly string[],
  minigames: readonly CinemaMinigameId[]
): 1 | 2 | 3 | 4 | 5 {
  const spliceDone =
    minigames.includes('cinema_reel_splice') || clues.includes('clue_spliced_strip');
  const prismDone =
    minigames.includes('cinema_prism_sync') || clues.includes('clue_prism_shutter');
  if (spliceDone && prismDone) return 5;
  if (spliceDone) return 4;
  if (prismDone) return 3;
  if (clues.includes('clue_popcorn_reel') && clues.includes('clue_storybook_script')) return 3;
  if (clues.includes('clue_torn_ticket')) return 2;
  return 1;
}

export const CINEMA_LOBBY_META = {
  title: '午夜加映：胶片第 13 排',
  subtitle: '三滤镜跨现实奇幻影院推理 · 实时切换黑白默片 / 霓虹街机 / 童话绘本',
  premise:
    '福瑞夜市尽头的老牌绒红电影院，在零点十三分悄悄亮起「13-13 午夜加映」霓虹招牌。一卷受损的 35mm 老胶片将黑白默片、霓虹街机与童话绘本三部电影强行接成死循环，连老黑猫放映员默片先生也被卷进了银幕光束之中！按 1 / 2 / 3 实时切换胶片现实滤镜，解开错接胶片之谜，带他平安回到散场灯光下吧。',
  firstClearReward: MIDNIGHT_CINEMA_FIRST_CLEAR_REWARD,
};

export const CINEMA_ENDING_META = {
  title: '午夜谢幕 · 金色胶片重映',
  badge: '第 13 排真结局',
  subtitle: '三重视界同频共振，银幕重归温柔暖金光影',
  epilogue: [
    '随着三色棱镜锁定在黄金相位，受损的 35mm 母带重新平稳转动——默片的雪白银光、街机的青红霓虹与绘本的暖金藤蔓融汇成一道温暖星河。',
    '银幕幕布徐徐拉开，戴着黄铜单片眼镜的老黑猫默片先生抱着完好无损的三卷经典胶片走出光束，向第 13 排深深鞠了一躬。',
    '小夏端来刚出炉的焦糖爆米花，墨竹点亮散场柔光壁灯，阿狸把全新的「第 13 排荣誉放映券」郑重放进你的掌心。',
  ],
};

// ============================================================================
// Intro, Minigame Follow-Up & True Finale Cutscene Scripts (~46 crisp beats!)
// ============================================================================

export const CINEMA_INTRO_BEATS: CinemaStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '午夜影院旁白',
    text: '零点十三分，福瑞夜市尽头的绒红电影院突然拉响老式铜铃，门厅霓虹打出「13-13 午夜加映」。',
    sfxCue: 'chime',
  },
  {
    speakerId: 'xiao_xia',
    speakerName: '小夏',
    text: '太好了，你终于来了！刚才整座影院像胶片卡带一样，在黑白默片、街机和童话画风之间疯狂闪烁！',
    actions: [{ actorId: 'xiao_xia', facing: 'left', emote: 'shock', hop: true }],
    sfxCue: 'click',
  },
  {
    speakerId: 'player',
    speakerName: '主角',
    text: '放映员默片先生人呢？我手里这张 13-13 场次券，摸起来居然带着放映机碳弧灯的余温。',
    actions: [{ actorId: 'player', moveToX: 196, facing: 'right' }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'xiao_xia',
    speakerName: '小夏',
    text: '默片先生冲进主厅后就不见了！快按上方滤镜栏或快捷键 1/2/3 切换胶片现实，先用「黑白默片」查查售票窗！',
    actions: [{ actorId: 'xiao_xia', emote: 'idea' }],
    sfxCue: 'sparkle',
    suggestFilter: 'silent_bw',
  },
];

export const REEL_SPLICE_SUCCESS_BEATS: CinemaStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '暗房拼帧台',
    text: '咔嗒——五帧错接的 35mm 胶片严丝合缝咬入铜齿，暗房顶灯的杂乱频闪瞬间平息！',
    sfxCue: 'reel',
  },
  {
    speakerId: 'ali',
    speakerName: '阿狸',
    text: '漂亮！这五段画面其实是默片先生亲手剪的「光影告别作」，有人误把三盘残片倒插进了同一卷轴！',
    actions: [{ actorId: 'ali', emote: 'sparkle', hop: true }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'player',
    speakerName: '主角',
    text: '母带顺序已经复原，但三部电影的帧率还互相撕扯着——下一步去二楼「碳弧放映机房」校准棱镜！',
    actions: [{ actorId: 'player', facing: 'left' }],
    sfxCue: 'click',
    suggestFilter: 'retro_arcade',
  },
];

export const PRISM_SYNC_SUCCESS_BEATS: CinemaStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '三色棱镜同步机',
    text: '嗡——黑白 18fps、街机 60Hz 与绘本 24fps 在棱镜中心交汇成纯金光束，整座影院随之轻轻一震！',
    sfxCue: 'prism',
  },
  {
    speakerId: 'player',
    speakerName: '主角',
    text: '三色滤镜彻底同频了！听见了吗？影厅银幕后面传来沉重的铜栓解锁声！',
    actions: [{ actorId: 'player', hop: true }],
    sfxCue: 'door',
  },
  {
    speakerId: 'narrator',
    speakerName: '放映机房广播',
    text: '「银幕后台片场」金色侧门现已开启！切至【3 童话绘本】滤镜，前往银幕背后迎接老放映员吧。',
    sfxCue: 'sparkle',
    suggestFilter: 'storybook',
  },
];

export const CINEMA_FINALE_BEATS: CinemaStoryBeat[] = [
  {
    speakerId: 'mozhua',
    speakerName: '默片先生',
    text: '咔嚓……原来那阵刺眼的乱码停下来了。你真的把三部不同时代的老胶片重新对齐了！',
    actions: [{ actorId: 'mozhua', show: true, facing: 'left', emote: 'sparkle', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '主角',
    text: '默片先生，你为了保住这些老胶片独自闯进光束，大家在外面都急坏了。现在跟我一起出去吧！',
    actions: [{ actorId: 'player', moveToX: 256, facing: 'right' }],
    sfxCue: 'click',
  },
  {
    speakerId: 'mozhua',
    speakerName: '默片先生',
    text: '老影院差点要拆掉老胶片库，我只想着至少再放一场午夜加映……没想到把三部戏的梦搅在了一起。',
    actions: [{ actorId: 'mozhua', moveToX: 352, facing: 'left', emote: 'heartbreak' }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'mozhua',
    speakerName: '默片先生',
    text: '现在三条光轨已经合而为一。来，和我一起拉下这根金色谢幕绳——让第 13 排亮起最温柔的散场灯！',
    actions: [{ actorId: 'mozhua', emote: 'music', hop: true }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '午夜影院旁白',
    text: '金色幕布徐徐绽放，漫天温暖胶片星屑洒满第 13 排——《午夜加映：胶片第 13 排》圆满谢幕！',
    sfxCue: 'prism',
  },
];

// ============================================================================
// 5 Exploreable Cinema Rooms, Cast & Cross-Reality Hotspots
// ============================================================================

export const CINEMA_ROOMS: Readonly<Record<CinemaRoomId, CinemaRoomDef>> = {
  velvet_lobby: {
    id: 'velvet_lobby',
    floorTag: '一楼门厅',
    name: '绒红售票大厅',
    fullTitle: '一楼 · 绒红售票大厅',
    subtitle: '丝绒门帘与霓虹招牌交错的百年影院入口',
    defaultSpawnX: 168,
    cast: [
      {
        id: 'xiao_xia',
        name: '小夏',
        roleTitle: '午夜卖品部柴犬',
        species: 'shiba_friend',
        portraitId: 'xiaoxia_cinema',
        spriteRole: 'xiaoxia_shiba',
        x: 472,
        y: 278,
        facing: 'left',
      },
    ],
    hotspots: [
      {
        id: 'hs_torn_ticket',
        kind: 'clue',
        x: 318,
        y: 204,
        w: 84,
        h: 72,
        label: '00:13 撕裂午夜票根',
        shortHint: '黑白默片滤镜显影售票窗银盐票根',
        requiredFilter: 'silent_bw',
        clueId: 'clue_torn_ticket',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '绒红售票窗',
            text: '黑白默片滤镜一落定，售票窗口玻璃上立刻浮现出泛着银光的 1928 默片字幕框！',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '主角',
            text: '半张撕裂的「13-13」午夜加映票根贴在窗缝里，背面印着警告：三盘母带错接成环！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'xiao_xia',
            speakerName: '小夏',
            text: '难怪画面一直在三种风格间跳变！快推开右侧绒红大门去「十三排主放映厅」看看吧！',
            actions: [{ actorId: 'xiao_xia', facing: 'left', emote: 'idea' }],
            sfxCue: 'click',
          },
        ],
      },
      {
        id: 'hs_talk_xiaoxia',
        kind: 'suspect',
        x: 472,
        y: 245,
        w: 38,
        h: 66,
        label: '询问小夏',
        shortHint: '向卖品部柴犬小夏打听午夜加映经过',
        testimonyId: 'testimony_xiaoxia',
        beats: [
          {
            speakerId: 'xiao_xia',
            speakerName: '小夏',
            text: '零点十三分一过，爆米花机突然吐出像素方块，整座影厅就在默片、街机和绘本之间来回切屏！',
            actions: [{ actorId: 'xiao_xia', facing: 'left', emote: 'sweat', hop: true }],
            sfxCue: 'click',
          },
          {
            speakerId: 'xiao_xia',
            speakerName: '小夏',
            text: '默片先生怀里抱着三卷老胶片冲进主厅，大喊着「不能让旧梦烧掉」，转眼就消失在银幕光束里了！',
            actions: [{ actorId: 'xiao_xia', emote: 'shock' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '主角',
            text: '放心，只要我们切换三种胶片滤镜找齐线索、修好母带和棱镜，一定能把默片先生接出来。',
            actions: [{ actorId: 'player', facing: 'right' }],
            sfxCue: 'sparkle',
          },
        ],
      },
    ],
    exits: [
      {
        side: 'right',
        targetRoom: 'auditorium_13',
        label: '十三排主放映厅',
      },
    ],
  },

  auditorium_13: {
    id: 'auditorium_13',
    floorTag: '一楼影厅',
    name: '十三排主放映厅',
    fullTitle: '一楼 · 十三排主放映厅',
    subtitle: '丝绒座席正对闪烁三重光影的巨幅银幕',
    defaultSpawnX: 112,
    cast: [
      {
        id: 'bingyan_mozhu',
        name: '墨竹',
        roleTitle: '蓝熊猫领座员',
        species: 'wolf_officer',
        portraitId: 'mozhu_cinema',
        spriteRole: 'mozhu_panda',
        x: 454,
        y: 278,
        facing: 'left',
      },
    ],
    hotspots: [
      {
        id: 'hs_popcorn_reel',
        kind: 'clue',
        x: 206,
        y: 236,
        w: 68,
        h: 50,
        label: '霓虹像素帧序编码',
        shortHint: '霓虹街机滤镜显影地毯点阵编码',
        requiredFilter: 'retro_arcade',
        clueId: 'clue_popcorn_reel',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '霓虹扫描线矩阵',
            text: '切换至霓虹街机滤镜，第 13 排过道瞬间亮起品红与青色像素网格，一组帧序密码浮现半空！',
            sfxCue: 'prism',
          },
          {
            speakerId: 'player',
            speakerName: '主角',
            text: '上面记着五帧母带的正确顺序：开场→街机坠影→绘本迷途→三棱折射→银幕谢幕！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'bingyan_mozhu',
            speakerName: '墨竹',
            text: '真厉害！这组像素编码正好对应二楼暗房的拼帧台，别忘了再切「童话绘本」看看银幕下方。',
            actions: [{ actorId: 'bingyan_mozhu', emote: 'idea' }],
            sfxCue: 'click',
            suggestFilter: 'storybook',
          },
        ],
      },
      {
        id: 'hs_storybook_script',
        kind: 'clue',
        x: 526,
        y: 186,
        w: 66,
        h: 74,
        label: '童话分镜手绘残页',
        shortHint: '童话绘本滤镜显影银幕边藤蔓手记',
        requiredFilter: 'storybook',
        clueId: 'clue_storybook_script',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '暖金手绘藤蔓',
            text: '童话绘本滤镜下，银幕边框绽开暖金藤蔓，一页手绘分镜纸悄然飘落在地毯中央。',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '主角',
            text: '纸上写着默片先生的心愿：「黑白是回忆，霓虹是悸动，绘本是归处——三卷老片一卷都不能少。」',
            actions: [{ actorId: 'player', facing: 'right' }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '主角',
            text: '原来如此！集齐这两道线索后，我们该上二楼暗房把错接的 35mm 母带重新接好。',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_taboo_seat13',
        kind: 'taboo',
        x: 378,
        y: 238,
        w: 54,
        h: 50,
        label: '13-13 禁忌空座',
        shortHint: '散发诡异银盐冷光的第 13 排空座',
        deadEndId: 'cinema_seat13_sit',
        beats: [],
      },
      {
        id: 'hs_talk_mozhu',
        kind: 'suspect',
        x: 454,
        y: 245,
        w: 38,
        h: 66,
        label: '询问墨竹',
        shortHint: '向蓝熊猫领座员墨竹询问影厅守则',
        testimonyId: 'testimony_mozhu',
        beats: [
          {
            speakerId: 'bingyan_mozhu',
            speakerName: '墨竹',
            text: '午夜场的规矩只有一条：千万别在母带修好前坐进正中发光的 13-13 空座，会被胶片定格！',
            actions: [{ actorId: 'bingyan_mozhu', facing: 'left', emote: 'shock' }],
            sfxCue: 'click',
          },
          {
            speakerId: 'bingyan_mozhu',
            speakerName: '墨竹',
            text: '按 2 切到霓虹街机能看见地毯点阵，按 3 切到童话绘本能看见银幕手记。二楼就是放映机房和暗房！',
            actions: [{ actorId: 'bingyan_mozhu', emote: 'sparkle', hop: true }],
            sfxCue: 'chime',
          },
        ],
      },
    ],
    exits: [
      {
        side: 'left',
        targetRoom: 'velvet_lobby',
        label: '绒红售票大厅',
      },
      {
        side: 'right',
        targetRoom: 'projection_booth',
        label: '碳弧放映机房',
      },
    ],
  },

  projection_booth: {
    id: 'projection_booth',
    floorTag: '二楼机房',
    name: '碳弧放映机房',
    fullTitle: '二楼 · 碳弧放映机房',
    subtitle: '巨型双轴 35mm 放映机与三色光学棱镜台',
    defaultSpawnX: 120,
    cast: [],
    hotspots: [
      {
        id: 'hs_prism_sync',
        kind: 'clue',
        x: 326,
        y: 214,
        w: 86,
        h: 72,
        label: '三色放映棱镜同步机',
        shortHint: '霓虹街机滤镜下启动三轨相位同步机',
        requiredFilter: 'retro_arcade',
        clueId: 'clue_prism_shutter',
        minigameId: 'cinema_prism_sync',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '碳弧放映机房',
            text: '霓虹街机滤镜穿透碳弧尘雾，放映镜头前的三色光学棱镜亮起三条失步跳动的波形轨！',
            sfxCue: 'prism',
          },
          {
            speakerId: 'player',
            speakerName: '主角',
            text: '默片、街机、绘本三条光轨的快门相位错开了——必须亲手调准三色棱镜，让银幕后台现身！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      {
        side: 'left',
        targetRoom: 'auditorium_13',
        label: '十三排主放映厅',
      },
      {
        side: 'right',
        targetRoom: 'darkroom_splice',
        label: '硝酸暗房剪辑室',
      },
    ],
  },

  darkroom_splice: {
    id: 'darkroom_splice',
    floorTag: '二楼暗房',
    name: '硝酸暗房剪辑室',
    fullTitle: '二楼 · 硝酸暗房剪辑室',
    subtitle: '红灯漫照的 35mm 手摇剪辑台与胶片风干架',
    defaultSpawnX: 124,
    cast: [
      {
        id: 'ali',
        name: '阿狸',
        roleTitle: '35mm 胶片剪辑狐',
        species: 'snow_fox',
        portraitId: 'ali_cinema',
        spriteRole: 'ali_fox',
        x: 492,
        y: 278,
        facing: 'left',
      },
    ],
    hotspots: [
      {
        id: 'hs_reel_splice',
        kind: 'clue',
        x: 274,
        y: 214,
        w: 82,
        h: 52,
        label: '35mm 胶片剪辑拼帧台',
        shortHint: '黑白默片滤镜下复原五帧错接母带',
        requiredFilter: 'silent_bw',
        clueId: 'clue_spliced_strip',
        minigameId: 'cinema_reel_splice',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '冷光剪辑台',
            text: '切入黑白默片滤镜，冷光灯箱清晰照出五段被倒接的 35mm 胶片齿孔与年代编码。',
            sfxCue: 'reel',
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '来得正好！我把剪接钳和胶带准备好了，快按剧情时间线把这五帧母带重新拼回正序！',
            actions: [{ actorId: 'ali', facing: 'left', emote: 'idea', hop: true }],
            sfxCue: 'click',
          },
        ],
      },
      {
        id: 'hs_taboo_nitrate',
        kind: 'taboo',
        x: 396,
        y: 214,
        w: 54,
        h: 50,
        label: '过热硝酸灯箱',
        shortHint: '冒出焦糊白烟的老式碳弧灯箱',
        deadEndId: 'cinema_nitrate_burn',
        beats: [],
      },
      {
        id: 'hs_talk_ali',
        kind: 'suspect',
        x: 492,
        y: 245,
        w: 38,
        h: 66,
        label: '询问阿狸',
        shortHint: '向胶片剪辑狐阿狸了解拼帧窍门',
        testimonyId: 'testimony_ali',
        beats: [
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '别碰我旁边那个滋滋冒烟的老式硝酸灯箱！一碰高温碳弧火花，整盘胶片都会瞬间烧穿！',
            actions: [{ actorId: 'ali', facing: 'left', emote: 'anger', hop: true }],
            sfxCue: 'click',
          },
          {
            speakerId: 'ali',
            speakerName: '阿狸',
            text: '切到【1 黑白默片】滤镜用中央冷光拼帧台：按「午夜开场→街机坠影→绘本迷途→三棱折射→银幕谢幕」排好就行！',
            actions: [{ actorId: 'ali', emote: 'sparkle' }],
            sfxCue: 'paper',
          },
        ],
      },
    ],
    exits: [
      {
        side: 'left',
        targetRoom: 'projection_booth',
        label: '碳弧放映机房',
      },
      {
        side: 'right',
        targetRoom: 'silver_backstage',
        label: '银幕后台片场',
        requiresBackstageUnlock: true,
      },
    ],
  },

  silver_backstage: {
    id: 'silver_backstage',
    floorTag: '银幕背后',
    name: '银幕后台片场',
    fullTitle: '银幕后 · 银幕后台片场',
    subtitle: '三色光束交汇的梦境舞台与金色谢幕幕布',
    lockedUntilSync: true,
    defaultSpawnX: 128,
    cast: [
      {
        id: 'mozhua',
        name: '默片先生',
        roleTitle: '老黑猫放映员',
        species: 'fold_cat',
        portraitId: 'mozhua_cinema',
        spriteRole: 'mozhua_cat',
        x: 416,
        y: 278,
        facing: 'left',
      },
    ],
    hotspots: [
      {
        id: 'hs_silver_curtain',
        kind: 'clue',
        x: 288,
        y: 208,
        w: 66,
        h: 80,
        label: '金色谢幕绳与真结局拷贝',
        shortHint: '童话绘本滤镜下唤醒谢幕金光，迎接真结局',
        requiredFilter: 'storybook',
        clueId: 'clue_silver_curtain',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '银幕后台片场',
            text: '童话绘本滤镜柔和铺开，缠绕在默片先生身边的冰冷光束化作温暖的金色丝带！',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'player',
            speakerName: '主角',
            text: '三色母带已经完全接好——现在拉下金色谢幕绳，结束这场午夜错接循环吧！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'chime',
          },
        ],
      },
      {
        id: 'hs_talk_mozhua',
        kind: 'suspect',
        x: 416,
        y: 245,
        w: 38,
        h: 66,
        label: '与默片先生对话',
        shortHint: '安抚被困在光束中的老黑猫放映员',
        testimonyId: 'testimony_mozhua',
        beats: [
          {
            speakerId: 'mozhua',
            speakerName: '默片先生',
            text: '咳咳……透过银幕看见你在三重视界里奔走解谜，真像看着一部最棒的侦探电影啊。',
            actions: [{ actorId: 'mozhua', facing: 'left', emote: 'sparkle' }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'mozhua',
            speakerName: '默片先生',
            text: '请切到【3 童话绘本】滤镜，拉下我身旁的金色谢幕绳——让我们一起走出银幕吧！',
            actions: [{ actorId: 'mozhua', emote: 'music', hop: true }],
            sfxCue: 'sparkle',
            suggestFilter: 'storybook',
          },
        ],
      },
    ],
    exits: [
      {
        side: 'left',
        targetRoom: 'darkroom_splice',
        label: '硝酸暗房剪辑室',
      },
    ],
  },
};
