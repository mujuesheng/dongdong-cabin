/**
 * 《暴风雪山庄 · 雪松古堡密室录》
 * Pure Story-Driven Furry Mystery Exploration Script & Save Persistence
 *
 * Design principles:
 * - Zero SAN meter, zero HP/combat, zero failure or punishing states.
 * - Relaxing, atmospheric alpine locked-room mystery across 6 interconnected rooms.
 * - Spoiler-free lobby & cast intros; every clue & testimony builds cleanly toward
 *   the heartwarming Dawn Deduction Finale.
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
  text: string; // Concise 16..50 Chinese chars for crisp floating speech bubbles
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

export interface SnowstormManorSave {
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredClues: string[];
  collectedTestimonies: string[];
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
  clearCount: 0,
};

export function loadSnowstormManorSave(): SnowstormManorSave {
  try {
    const raw = localStorage.getItem(SNOWSTORM_MANOR_SAVE_KEY);
    if (!raw) return { ...DEFAULT_SNOWSTORM_MANOR_SAVE, discoveredClues: [], collectedTestimonies: [] };
    const parsed = JSON.parse(raw) as Partial<SnowstormManorSave> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_SNOWSTORM_MANOR_SAVE, discoveredClues: [], collectedTestimonies: [] };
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
    return { ...DEFAULT_SNOWSTORM_MANOR_SAVE, discoveredClues: [], collectedTestimonies: [] };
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
    clearCount: cur.clearCount + 1,
  });
  return { save: next, isFirstClear };
}

// ============================================================================
// Spoiler-Free Lobby Metadata & Cast Roster
// ============================================================================

export const MANOR_LOBBY_META = {
  title: '暴风雪山庄 · 雪松古堡密室录',
  subtitle: '六间古堡密室 · 纯剧情探索推理剧场',
  premise:
    '冬至继承晚宴前夜，一场百年罕见的阿尔卑斯暴风雪彻底封死了雪松古堡的所有雪桥。23:17，反锁书房内的传家宝「极光星晶怀表」离奇失踪，古堡主人雪松老爷也仿佛凭空蒸发。漫步六间风雪烛影摇曳的厅室，聆听五位古堡宾客的证言，在黎明降临前拼凑出温情而巧妙的密室真相。',
  tags: ['暴风雪山庄密室', '纯剧情漫步探索', '无惩罚无失败', '首通 +200 🍯'],
  firstClearReward: 200,
};

export const UPPER_CLUE_IDS = [
  'clue_hearth_flue',
  'clue_frozen_clock',
  'clue_study_draft',
  'clue_warm_teacup',
  'clue_snipped_wire',
] as const;

export const MANOR_CLUES: ManorClueRecord[] = [
  {
    id: 'clue_hearth_flue',
    index: 1,
    roomId: 'hall',
    roomLabel: '一楼 · 壁炉暖厅',
    emoji: '🔥',
    title: '半开壁炉风门与松脂微风',
    summary: '壁炉柴火早在 23:10 就被压暗，可烟道风门却半开着，隐约吹来地下酒窖的松木清香。',
    deductionNote: '暖厅壁炉并非普通烟囱，它与二楼书房、地下橡木酒窖共享一条隐秘的通风石道。',
  },
  {
    id: 'clue_frozen_clock',
    index: 2,
    roomId: 'corridor',
    roomLabel: '二楼 · 钟塔回廊',
    emoji: '🕰️',
    title: '23:17 停摆座钟与窗台雪印',
    summary: '座钟摆锤被一枚黄铜发卡卡停在 23:17；湿润雪靴印通向冰封窗栓，可窗外积雪却完好无损。',
    deductionNote: '「23:17 翻窗潜逃」是一场刻意布置的时间障眼法，真正离开书房的人并未踏出窗外。',
  },
  {
    id: 'clue_study_draft',
    index: 3,
    roomId: 'study',
    roomLabel: '二楼 · 典藏密室书房',
    emoji: '📜',
    title: '内侧碎玻璃与松蜡半截便条',
    summary: '星晶怀表展柜的玻璃全朝内侧碎落在地毯上，书房暖壁炉后透出微风，并夹着半截松蜡便条。',
    deductionNote: '书房门窗虽从内部反锁，但壁炉背板存在可旋转的暗道入口，失踪者正是从这里主动离开！',
  },
  {
    id: 'clue_warm_teacup',
    index: 4,
    roomId: 'dining',
    roomLabel: '一楼 · 烛光宴会厅',
    emoji: '☕',
    title: '尚温洋甘菊茶与黑莓酒渍餐巾',
    summary: '主位银茶杯里的洋甘菊茶依然微烫；另一侧倾倒的黑莓酒杯旁，餐巾蹭着金属剪刀的铜屑油渍。',
    deductionNote: '雪松老爷在 23:15 后仍从容饮茶；而沾染黑莓酒与铜屑的金属剪，直指阁楼电报线的破坏者！',
  },
  {
    id: 'clue_snipped_wire',
    index: 5,
    roomId: 'attic',
    roomLabel: '三楼 · 电报观星阁楼',
    emoji: '⚡',
    title: '新剪断的铜电报线与古董剪痕',
    summary: '黄铜电报机的铜线刚被重型古董鉴定剪齐根剪断，绝缘皮边缘还沾着一滴紫红黑莓酒与松香灰。',
    deductionNote: '有人刻意在暴风雪夜切断古堡对外联络，生怕山谷寄来的真伪鉴定回电拆穿其秘密！',
  },
  {
    id: 'clue_hollow_cask',
    index: 6,
    roomId: 'cellar',
    roomLabel: '地下 · 橡木酒窖密道',
    emoji: '🛢️',
    title: '空心橡木酒桶与星晶怀表暗室',
    summary: '推开标着「1896 · 极光冬酿」的空心橡木酒桶，石阶后的暖灯密室里，雪松老爷正捧着真正的怀表品茶！',
    deductionNote: '六条线索彻底贯通！原来失踪案是老爷设下的护宝巧局，真正剪线图谋掉包的真凶已无处遁形！',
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
    bio: '侍奉雪松家族三十年的老银狼管家，一身笔挺黑色燕尾服与雪白领巾，举止从容一丝不苟。',
    testimony: '「23:10 我按老爷吩咐调暗了大厅壁炉，并奉上热洋甘菊茶。老爷嘱咐今晚风雪太大，若有奇事不必惊慌。」',
  },
  {
    id: 'testimony_baiyu',
    actorId: 'baiyu',
    name: '白羽',
    role: '鸮羽家庭医生',
    roomLabel: '二楼 · 钟塔回廊',
    species: 'owl_teacher',
    bio: '戴着圆框眼镜的博学鸮羽医生，披着洁白医师大衣，常年为雪松老爷调配冬日安神草茶。',
    testimony: '「回廊窗前的融雪脚印其实是我留下的——23:12 我推开侧窗掬了一小捧净雪煮茶，可没敢碰过座钟呀！」',
  },
  {
    id: 'testimony_mofei',
    actorId: 'mofei',
    name: '墨绯',
    role: '黑猫女继承人',
    roomLabel: '二楼 · 典藏密室书房',
    species: 'black_panther',
    bio: '身着酒红丝绒长裙的干练黑猫继承人，言语犀利却格外珍视祖父留下的老物件。',
    testimony: '「那枚黄铜发卡确实是我白天遗落在回廊的！我只是悄悄来书房塞冬至贺卡，绝不会打碎祖父的展柜！」',
  },
  {
    id: 'testimony_hupo',
    actorId: 'hupo',
    name: '琥珀',
    role: '金鬃古董商',
    roomLabel: '一楼 · 烛光宴会厅',
    species: 'golden_lion',
    bio: '穿着栗褐粗花呢马甲的豪爽古董鉴赏家，随身带着全套放大镜与黄铜工具，受邀来为怀表估价。',
    testimony: '「哎呀，暴风雪吵得人心慌，我不小心碰翻了黑莓酒！我一直待在宴会厅擦银器，可没上过三楼阁楼哦……」',
  },
  {
    id: 'testimony_xueyin',
    actorId: 'xueyin',
    name: '雪音',
    role: '银狐钢琴家',
    roomLabel: '三楼 · 电报观星阁楼',
    species: 'snow_fox',
    bio: '身着午夜蓝演奏裙的温柔银狐钢琴家，受邀为冬至晚宴弹奏夜曲，总爱在观星阁楼静静调音。',
    testimony: '「23:20 我上阁楼调校立式钢琴时，迎面撞见一个满身黑莓酒味的宽厚身影匆忙下楼，电报机那时就哑了。」',
  },
];

// ============================================================================
// Opening Arrival Sequence (Played on Entering the Manor in Hall)
// ============================================================================

export const MANOR_INTRO_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '暴风雪席卷阿尔卑斯松谷，百年雪松古堡在 23:17 骤然响起一阵急促铜铃。',
    stageCue: 'snow_gust',
    sfxCue: 'chime',
  },
  {
    speakerId: 'graylord',
    speakerName: '灰爵',
    text: '失礼了，远道而来的小侦探。二楼反锁书房里的「极光星晶怀表」刚刚不翼而飞。',
    actions: [
      { actorId: 'graylord', facing: 'left', emote: 'sweat' },
      { actorId: 'player', facing: 'right' },
    ],
    stageCue: 'hearth_warm',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '而且雪松老爷也不在书房里？外面的雪桥全被大雪封死了，所有人都在古堡中！',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
  },
  {
    speakerId: 'graylord',
    speakerName: '灰爵',
    text: '正是如此。一二三楼五个房间都已敞开，请自由漫步勘查，随时翻阅侦探手账吧。',
    actions: [{ actorId: 'graylord', pose: 'wave', emote: 'sparkle' }],
    sfxCue: 'sparkle',
  },
];

// ============================================================================
// Cellar Unlock Sequence (Triggered Once All 5 Upper-Manor Clues Are Found!)
// ============================================================================

export const CELLAR_UNLOCK_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '五间房的线索全部连起来了！壁炉风道、停摆座钟、碎展柜、黑莓酒渍与断掉的电报线……',
    actions: [{ actorId: 'player', emote: 'idea', hop: true }],
    stageCue: 'secret_draft',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '一楼壁炉暖厅右侧传来沉闷的石闸轻响——通往「地下 · 橡木酒窖密道」的暗门悄然开启！',
    stageCue: 'secret_draft',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '顺着暖厅右侧暗门下到地下橡木酒窖，去揭开雪松老爷与星晶怀表的最终秘密吧！',
    actions: [{ actorId: 'player', emote: 'sparkle' }],
  },
];

// ============================================================================
// 6 Interconnected Walkable Snowstorm Manor Rooms
// ============================================================================

export const MANOR_ROOMS: Record<ManorRoomId, ManorRoomDef> = {
  hall: {
    id: 'hall',
    floorTag: '一楼',
    name: '壁炉暖厅',
    fullTitle: '一楼 · 壁炉暖厅',
    subtitle: '23:18 · 跃动壁炉火光与风雪高窗',
    ambientHint:
      '暖厅壁炉正劈啪作响，银狼管家灰爵守在炉台旁。可向左去宴会厅，向右登二楼钟塔回廊。',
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
        label: '壁炉风门灰痕',
        shortHint: '俯身查看石砌壁炉的灰烬与半开烟道风门',
        clueId: 'clue_hearth_flue',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '壁炉里的橡木炭其实压得很低，炉灰边缘却有一道向里倒吸的松脂凉风！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
            stageCue: 'secret_draft',
            sfxCue: 'paper',
          },
          {
            speakerId: 'graylord',
            speakerName: '灰爵',
            text: '小侦探真是好眼力。古堡建于百年前，烟道下方确实连着地下酒窖的暖气石井。',
            actions: [{ actorId: 'graylord', moveToX: 386, facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来如此！壁炉风门竟通往书房与酒窖，先把这条关键结构记进侦探手账！',
            actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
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
        label: '询问 · 灰爵',
        shortHint: '向老银狼管家灰爵打听晚宴前后的细节',
        testimonyId: 'testimony_graylord',
        beats: [
          {
            speakerId: 'graylord',
            speakerName: '灰爵',
            text: '23:10 我亲手为老爷泡了一壶热洋甘菊茶，那时老爷正打算回二楼书房小憩。',
            actions: [{ actorId: 'graylord', facing: 'left', pose: 'hold_tablet', emote: 'none' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '灰爵先生看起来一点也不慌张呢，您是不是早就知道些什么？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'graylord',
            speakerName: '灰爵',
            text: '呵呵，老仆只负责泡好热茶、守好规矩。真相嘛，还是请侦探亲自去各厅求证吧。',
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

  corridor: {
    id: 'corridor',
    floorTag: '二楼',
    name: '钟塔回廊',
    fullTitle: '二楼 · 钟塔回廊',
    subtitle: '23:17 · 停摆座钟与窗前湿靴印',
    ambientHint:
      '老式落地座钟定格在 23:17，白羽医生正俯身察看结霜的窗栓。向左下暖厅，向右进密室书房。',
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
        label: '23:17 停摆座钟',
        shortHint: '检查停在 23:17 的座钟摆锤与窗前雪靴湿印',
        clueId: 'clue_frozen_clock',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '座钟的钟摆被人用一枚黄铜发卡卡住了，时针正好僵在 23:17！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'shock', hop: true }],
            stageCue: 'clock_chime',
            sfxCue: 'chime',
          },
          {
            speakerId: 'baiyu',
            speakerName: '白羽',
            text: '快看窗边！虽然地毯上有融雪脚印，可窗外石台上的积雪光滑平整，没人翻出去！',
            actions: [{ actorId: 'baiyu', moveToX: 392, facing: 'left', emote: 'idea' }],
            stageCue: 'snow_gust',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '也就是说，23:17 只是有人刻意制造的「案发时间」，窗外根本没有逃生者！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
            sfxCue: 'paper',
          },
        ],
      },
      {
        id: 'hs_talk_baiyu',
        kind: 'suspect',
        x: 442,
        y: 224,
        w: 62,
        h: 74,
        emoji: '💬',
        label: '询问 · 白羽',
        shortHint: '询问鸮羽家庭医生关于雪印与健康茶的事',
        testimonyId: 'testimony_baiyu',
        beats: [
          {
            speakerId: 'baiyu',
            speakerName: '白羽',
            text: '咳咳，地毯那几步融雪脚印是我留的。23:12 我开侧窗舀了一勺洁白山雪给老爷煎茶。',
            actions: [{ actorId: 'baiyu', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '那座钟里卡着的黄铜发卡，您知道是谁的吗？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'baiyu',
            speakerName: '白羽',
            text: '看样式很像墨绯小姐白天戴的发饰，不过她下午走过回廊时就说发卡松了。',
            actions: [{ actorId: 'baiyu', pose: 'hold_tablet', emote: 'none' }],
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
    subtitle: '23:21 · 碎裂展柜与壁炉暗流',
    ambientHint:
      '书房内侧门闩完好，星晶怀表展柜却碎了一地。黑猫继承人墨绯正焦急踱步。向右可上三楼阁楼。',
    isDark: false,
    defaultSpawnX: 112,
    cast: [
      {
        id: 'mofei',
        name: '墨绯',
        roleTitle: '黑猫女继承人',
        species: 'black_panther',
        x: 446,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
        outfitColor: '#6b122b',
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
        emoji: '📜',
        label: '碎展柜与壁炉暗流',
        shortHint: '勘查碎裂的怀表展柜与书房暖壁炉后的暗风',
        clueId: 'clue_study_draft',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '奇怪，展柜玻璃全是「朝内侧」跌落的，像是从里面轻轻敲开取走了怀表！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '一阵凉爽松风从暖壁炉石板缝隙吹过，卷出一张盖着雪松火漆印的半截羊皮便条。',
            stageCue: 'secret_draft',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '便条上写着「防君子不防鼠辈，珍宝移入松木冬酿」……这面壁炉后面藏着暗门！',
            actions: [{ actorId: 'player', pose: 'hold_envelope', hop: true, emote: 'sparkle' }],
          },
          {
            speakerId: 'mofei',
            speakerName: '墨绯',
            text: '松木冬酿？！那是祖父珍藏在地下酒窖最深处的老橡木酒桶代号！',
            actions: [{ actorId: 'mofei', moveToX: 404, facing: 'left', emote: 'shock', hop: true }],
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
        label: '询问 · 墨绯',
        shortHint: '安抚并询问黑猫继承人墨绯为何如此紧张',
        testimonyId: 'testimony_mofei',
        beats: [
          {
            speakerId: 'mofei',
            speakerName: '墨绯',
            text: '别用怀疑的眼神看我！我虽然嘴上嫌祖父固执，可那是他最心爱的星晶怀表！',
            actions: [{ actorId: 'mofei', facing: 'left', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '别急呀，我在书桌角看到一张崭新的冬至手绘贺卡，是您偷偷放的吧？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'sparkle' }],
          },
          {
            speakerId: 'mofei',
            speakerName: '墨绯',
            text: '呜……被看穿了！我傍晚丢了发卡，刚刚只是想趁祖父回来前把贺卡塞在桌角嘛。',
            actions: [{ actorId: 'mofei', emote: 'sweat', pose: 'idle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'corridor', label: '二楼钟塔回廊' },
      { side: 'right', targetRoom: 'attic', label: '三楼观星阁楼' },
    ],
  },

  dining: {
    id: 'dining',
    floorTag: '一楼',
    name: '烛光宴会厅',
    fullTitle: '一楼 · 烛光宴会厅',
    subtitle: '23:23 · 尚温银茶杯与倾倒黑莓酒',
    ambientHint:
      '丝绒长桌上烛火摇曳，古董商琥珀正在桌畔整理银器。桌面的茶杯与酒渍似乎暗藏玄机。',
    isDark: false,
    defaultSpawnX: 520,
    cast: [
      {
        id: 'hupo',
        name: '琥珀',
        roleTitle: '金鬃古董商',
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
        emoji: '☕',
        label: '温茶杯与黑莓酒渍',
        shortHint: '检查尚有余温的银茶杯与倾倒黑莓酒旁的餐巾',
        clueId: 'clue_warm_teacup',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '主位的银茶杯还冒着一丝温气！说明雪松老爷 23:15 之后依然安然无恙地喝过茶。',
            actions: [{ actorId: 'player', facing: 'left', emote: 'idea' }],
            stageCue: 'hearth_warm',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '咦？旁边打翻的黑莓酒染湿了白餐巾，布面上还留着细小的黄铜丝碎屑和剪刀油印！',
            actions: [{ actorId: 'player', hop: true, emote: 'shock' }],
          },
          {
            speakerId: 'hupo',
            speakerName: '琥珀',
            text: '呃……哈哈！那大概是我擦拭古董鉴定剪时不小心蹭上的吧，小侦探真细心啊！',
            actions: [{ actorId: 'hupo', moveToX: 214, facing: 'right', emote: 'sweat' }],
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
        label: '询问 · 琥珀',
        shortHint: '与古董鉴赏家琥珀聊聊怀表估价与今晚行踪',
        testimonyId: 'testimony_hupo',
        beats: [
          {
            speakerId: 'hupo',
            speakerName: '琥珀',
            text: '唉，暴风雪耽误了大伙儿的晚宴，我只顾着在这儿擦银餐具，碰倒了黑莓酒真不好意思。',
            actions: [{ actorId: 'hupo', facing: 'right', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '琥珀先生是专程来为「极光星晶怀表」做真伪鉴定的吗？',
            actions: [{ actorId: 'player', facing: 'left', emote: 'idea' }],
          },
          {
            speakerId: 'hupo',
            speakerName: '琥珀',
            text: '对、对啊！那块怀表价值连城，我可盼着早点找回来呢，绝对没离开过一楼半步！',
            actions: [{ actorId: 'hupo', pose: 'wave', emote: 'none' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [{ side: 'right', targetRoom: 'hall', label: '一楼壁炉暖厅' }],
  },

  attic: {
    id: 'attic',
    floorTag: '三楼',
    name: '电报观星阁楼',
    fullTitle: '三楼 · 电报观星阁楼',
    subtitle: '23:25 · 摇曳风灯与断线电报机',
    ambientHint:
      '天窗外风雪呼啸，风灯随梁木轻轻摇晃。银狐钢琴家雪音守在立式钢琴旁，电报桌似乎动过手脚。',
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
        emote: 'none',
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
        emoji: '⚡',
        label: '剪断的电报铜线',
        shortHint: '检查三楼观星阁楼的黄铜电报机与断线切口',
        clueId: 'clue_snipped_wire',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '电报机的铜导线被人齐根剪断了！切口平整锋利，是重型金属剪留下的痕迹！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'shock', hop: true }],
            stageCue: 'lantern_sway',
            sfxCue: 'chime',
          },
          {
            speakerId: 'xueyin',
            speakerName: '雪音',
            text: '小侦探你看电报机底座——那里滴落了一点紫红色的酒渍，还有细碎的松香灰！',
            actions: [{ actorId: 'xueyin', moveToX: 404, facing: 'left', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '紫红黑莓酒 + 重型金属剪铜屑！和一楼宴会厅的餐巾污渍完全吻合！',
            actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_xueyin',
        kind: 'suspect',
        x: 472,
        y: 224,
        w: 62,
        h: 74,
        emoji: '💬',
        label: '询问 · 雪音',
        shortHint: '向立式钢琴旁的银狐钢琴家雪音打听阁楼动静',
        testimonyId: 'testimony_xueyin',
        beats: [
          {
            speakerId: 'xueyin',
            speakerName: '雪音',
            text: '暴风雪太冷了，我 23:20 提着灯上阁楼检查立式钢琴的音准，免得冬至夜曲跑调。',
            actions: [{ actorId: 'xueyin', facing: 'left', emote: 'music' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '您上楼的时候，楼梯口有没有碰见什么人？',
            actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
          },
          {
            speakerId: 'xueyin',
            speakerName: '雪音',
            text: '有呢！一个肩膀宽厚、带着浓重黑莓酒香气的背影急匆匆擦肩下楼，差点撞灭我的灯。',
            actions: [{ actorId: 'xueyin', emote: 'sweat' }],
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
    subtitle: '05:40 · 百年酒桶暗室与黎明真相',
    ambientHint:
      '暖黄提灯照亮了成排橡木酒桶。中央那只「1896 · 极光冬酿」酒桶似乎微微透出温暖茶香……',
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
        pose: 'idle',
        emote: 'none',
        outfitColor: '#111827',
        hiddenInitially: true,
      },
      {
        id: 'hupo',
        name: '琥珀',
        roleTitle: '金鬃古董商',
        species: 'golden_lion',
        x: 472,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
        outfitColor: '#78350f',
        hiddenInitially: true,
      },
      {
        id: 'mofei',
        name: '墨绯',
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
        emote: 'none',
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
        label: '空心橡木酒桶暗门',
        shortHint: '推动「1896 · 极光冬酿」空心酒桶，揭开最终密室！',
        clueId: 'clue_hollow_cask',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '就是这只刻着「1896 · 极光冬酿」的大酒桶！轻轻一推，后面果然是条石阶暗室！',
            actions: [{ actorId: 'player', moveToX: 298, facing: 'right', hop: true, emote: 'idea' }],
            stageCue: 'secret_draft',
            sfxCue: 'door',
          },
          {
            speakerId: 'lord_cedar',
            speakerName: '雪松老爷',
            text: '哈哈哈，不愧是远道而来的名侦探！连老头子藏茶喝的秘密酒桶都被你找到了！',
            actions: [
              { actorId: 'lord_cedar', show: true, facing: 'left', hop: true, emote: 'sparkle' },
            ],
            stageCue: 'hearth_warm',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '雪松老爷平安无事！而且「极光星晶怀表」正完好无损地揣在您的马甲口袋里！',
            actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
          },
          {
            speakerId: 'lord_cedar',
            speakerName: '雪松老爷',
            text: '来吧，天边快泛起晨光了——请灰爵把客人们都请来，听你上演「黎明推理揭秘」吧！',
            actions: [
              { actorId: 'graylord', show: true, moveToX: 226, facing: 'right', emote: 'sparkle' },
              { actorId: 'lord_cedar', pose: 'wave' },
            ],
            sfxCue: 'chime',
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
// Thrilling Dawn Deduction Finale (Triggered Automatically Once 6/6 Clues Found)
// ============================================================================

export const DAWN_DEDUCTION_BEATS: ManorStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '五位宾客齐聚橡木酒窖暖灯下，石窗缝隙透进第一缕阿尔卑斯黎明金光，暴风雪停了。',
    actions: [
      { actorId: 'lord_cedar', show: true, moveToX: 364, facing: 'right' },
      { actorId: 'graylord', show: true, moveToX: 226, facing: 'right' },
      { actorId: 'baiyu', show: true, moveToX: 164, facing: 'right' },
      { actorId: 'hupo', show: true, moveToX: 468, facing: 'left', emote: 'sweat' },
      { actorId: 'mofei', show: true, moveToX: 528, facing: 'left' },
      { actorId: 'xueyin', show: true, moveToX: 576, facing: 'left' },
      { actorId: 'player', moveToX: 294, facing: 'right' },
    ],
    stageCue: 'dawn_burst',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '各位，雪松古堡密室录的真相已经水落石出！首先，根本没有什么「23:17 凭空蒸发」！',
    actions: [{ actorId: 'player', facing: 'right', pose: 'hold_tablet', emote: 'idea', hop: true }],
    stageCue: 'dawn_burst',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '老爷提前收到匿名提醒，便在 23:15 与灰爵联手，借书房壁炉暗道带着真怀表躲进酒窖！',
    actions: [
      { actorId: 'graylord', emote: 'sparkle' },
      { actorId: 'lord_cedar', emote: 'sparkle', hop: true },
    ],
  },
  {
    speakerId: 'mofei',
    speakerName: '墨绯',
    text: '哼，爷爷真是老顽童！那偷偷跑去三楼剪断电报线的家伙，又是谁？',
    actions: [{ actorId: 'mofei', facing: 'left', emote: 'anger' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '白羽医生只取了山雪，墨绯小姐只留了贺卡，而剪断电报线的人……就是琥珀先生！',
    actions: [
      { actorId: 'player', facing: 'right', hop: true, emote: 'sparkle' },
      { actorId: 'hupo', pose: 'shock_jump', emote: 'shock', hop: true },
    ],
    sfxCue: 'chime',
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '什、什么？！我一直待在一楼宴会厅擦银器呀，小侦探可不能空口无凭！',
    actions: [{ actorId: 'hupo', emote: 'sweat' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '您碰翻的黑莓酒滴在了电报机底座上，餐巾上的铜丝碎屑也正来自您的重型鉴定剪！',
    actions: [
      { actorId: 'player', pose: 'hold_envelope', emote: 'idea' },
      { actorId: 'xueyin', emote: 'sparkle' },
    ],
  },
  {
    speakerId: 'xueyin',
    speakerName: '雪音',
    text: '而且 23:20 我上阁楼调琴时，迎面擦肩下楼的那股黑莓酒香，正是琥珀先生您的！',
    actions: [{ actorId: 'xueyin', moveToX: 558, facing: 'left', emote: 'music' }],
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '呜哇……彻底败给你们了！我欠了古董行一笔债，怕山谷电报拆穿我伪造的鉴定书……',
    actions: [{ actorId: 'hupo', pose: 'kneel_defeat', emote: 'heartbreak' }],
  },
  {
    speakerId: 'hupo',
    speakerName: '琥珀',
    text: '本来只想偷偷剪断电报线拖延一晚，哪晓得真怀表早被老爷藏起来了！我对不起大家！',
    actions: [{ actorId: 'hupo', emote: 'sweat' }],
  },
  {
    speakerId: 'lord_cedar',
    speakerName: '雪松老爷',
    text: '知错肯改就好。念在你没伤人也没真碰坏宝贝，留下来帮我免费编目藏书抵债吧！',
    actions: [
      { actorId: 'lord_cedar', moveToX: 396, facing: 'right', emote: 'sparkle' },
      { actorId: 'hupo', pose: 'idle', emote: 'sparkle', hop: true },
    ],
    stageCue: 'dawn_burst',
  },
  {
    speakerId: 'mofei',
    speakerName: '墨绯',
    text: '爷爷，冬至快乐！还有小侦探，多亏你把一切查得清清楚楚，我们一起去喝热苹果酒！',
    actions: [
      { actorId: 'mofei', emote: 'sparkle', hop: true },
      { actorId: 'baiyu', emote: 'sparkle' },
      { actorId: 'graylord', pose: 'wave', emote: 'sparkle' },
      { actorId: 'player', pose: 'wave', emote: 'sparkle', hop: true },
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
  badge: '雪松古堡名侦探',
  title: '黎明推理揭秘 · 完美结案！',
  subtitle: '极光星晶怀表物归原主 · 阿尔卑斯晨光普照雪松古堡',
  epilogue: [
    '晨光刺破阿尔卑斯山谷的暴风雪，百年雪松古堡在金红朝霞中苏醒。壁炉重新燃起温暖的橡木火光，失而复得的「极光星晶怀表」在礼盒中折射出细碎星芒。',
    '雪松老爷笑着揭晓了自己的护宝巧局，墨绯红着耳尖亲手递上了冬至贺卡，白羽医生煮好了香气四溢的雪水热苹果酒，雪音则在暖厅弹起了明快的冬日圆舞曲。',
    '至于诚恳认错的古董商琥珀，此刻正系着围裙在二楼典藏书房里埋头整理古籍清单——一场惊心动魄又满载温情的暴风雪山庄之夜，画下了最圆满的句点。',
  ],
};
