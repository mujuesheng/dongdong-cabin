/**
 * 《雾海灯塔 · 守夜人回声》 Pure Story-Driven Exploration & Clue Notebook Script
 *
 * Design principles:
 * - Cozy, atmospheric seaside mystery set inside a four-story coastal lighthouse.
 * - 100% pure story exploration: zero combat, zero failure states, zero punishing choices.
 * - Strict biological species consistency for all three marine/coastal companions:
 *   老海鸥船长「白帆」(seagull), 小海獭邮差「潮汐」(sea otter), 白鲸气象官「霜鲸」(beluga whale).
 * - Spoiler-free lobby premise and cast introductions.
 */

export type LighthouseFloorId = 'watchroom' | 'logroom' | 'clockwork' | 'lantern_deck';

export type LighthouseSpecies =
  | 'seagull_captain'
  | 'sea_otter_postman'
  | 'beluga_meteorologist';

export type LighthouseActorPose =
  | 'idle'
  | 'walk'
  | 'hold_book'
  | 'hold_bottle'
  | 'hold_fork'
  | 'wave'
  | 'salute';

export type LighthouseEmoteId =
  | 'none'
  | 'idea'
  | 'sparkle'
  | 'music'
  | 'sweat'
  | 'shock'
  | 'heart';

export type LighthouseStageCue =
  | 'none'
  | 'warm_hearth'
  | 'mist_swirl'
  | 'clockwork_chime'
  | 'harmonic_wave'
  | 'starlight_symphony';

export type LighthouseSfxCue =
  | 'click'
  | 'paper'
  | 'kettle'
  | 'chime'
  | 'gear'
  | 'foghorn'
  | 'symphony';

export interface LighthouseCastActorDef {
  id: string;
  name: string;
  roleTitle: string;
  species: LighthouseSpecies;
  x: number; // 86..554
  y: number; // aligned to floor Y (~278)
  facing: 'left' | 'right';
  pose?: LighthouseActorPose;
  emote?: LighthouseEmoteId;
  hiddenInitially?: boolean;
}

export interface LighthouseBeatAction {
  actorId: string; // 'player' or a cast actor id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: LighthouseActorPose;
  emote?: LighthouseEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface LighthouseStoryBeat {
  speakerId: string; // 'player' | actor id | 'narrator'
  speakerName: string; // For 'player', UI substitutes player's nickname
  text: string; // Crisp 16..54 Chinese chars for compact floating speech bubbles
  actions?: LighthouseBeatAction[];
  stageCue?: LighthouseStageCue;
  sfxCue?: LighthouseSfxCue;
}

export interface LighthouseClueDef {
  id: string;
  index: number; // 1..5
  floorId: LighthouseFloorId;
  floorShortLabel: string;
  x: number; // 90..548
  y: number; // 168..264 hotspot center
  w: number;
  h: number;
  emoji: string;
  label: string;
  notebookTitle: string;
  notebookSummary: string;
  notebookQuote: string;
  beats: LighthouseStoryBeat[];
}

export interface LighthouseFloorDef {
  id: LighthouseFloorId;
  floorNumber: 1 | 2 | 3 | 4;
  shortTag: string;
  code: string;
  name: string;
  subtitle: string;
  ambientHint: string;
  hasStairsDown: boolean;
  hasStairsUp: boolean;
  cast: LighthouseCastActorDef[];
  introBeats: LighthouseStoryBeat[];
  npcChatBeats?: Record<string, LighthouseStoryBeat[]>;
}

export interface LighthouseLobbyMeta {
  title: string;
  subtitle: string;
  premise: string;
  tags: string[];
  castPreview: {
    id: string;
    name: string;
    speciesLabel: string;
    role: string;
    floorLabel: string;
    bio: string;
    species: LighthouseSpecies;
  }[];
}

export interface LighthouseEndingMeta {
  title: string;
  subtitle: string;
  badge: string;
  emoji: string;
  firstClearCoins: number;
  epilogue: string[];
}

export interface LighthouseMysterySave {
  cleared: boolean;
  firstClearRewarded: boolean;
  clearCount: number;
  discoveredClues: string[];
  visitedFloors: LighthouseFloorId[];
  lastClearedAt?: string;
}

// ============================================================================
// Persistent Save Helpers (localStorage: dongdong_lighthouse_mystery_v1)
// ============================================================================

export const LIGHTHOUSE_SAVE_KEY = 'dongdong_lighthouse_mystery_v1';
export const LIGHTHOUSE_FIRST_CLEAR_COINS = 160;

export const DEFAULT_LIGHTHOUSE_SAVE: LighthouseMysterySave = {
  cleared: false,
  firstClearRewarded: false,
  clearCount: 0,
  discoveredClues: [],
  visitedFloors: [],
};

const VALID_FLOOR_IDS: ReadonlySet<LighthouseFloorId> = new Set([
  'watchroom',
  'logroom',
  'clockwork',
  'lantern_deck',
]);

export function loadLighthouseMysterySave(): LighthouseMysterySave {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_LIGHTHOUSE_SAVE, discoveredClues: [], visitedFloors: [] };
  }
  try {
    const raw = window.localStorage.getItem(LIGHTHOUSE_SAVE_KEY);
    if (!raw) {
      return { ...DEFAULT_LIGHTHOUSE_SAVE, discoveredClues: [], visitedFloors: [] };
    }
    const parsed = JSON.parse(raw) as Partial<LighthouseMysterySave> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_LIGHTHOUSE_SAVE, discoveredClues: [], visitedFloors: [] };
    }
    const discoveredClues = Array.isArray(parsed.discoveredClues)
      ? parsed.discoveredClues.filter((v): v is string => typeof v === 'string')
      : [];
    const visitedFloors = Array.isArray(parsed.visitedFloors)
      ? parsed.visitedFloors.filter(
          (v): v is LighthouseFloorId =>
            typeof v === 'string' && VALID_FLOOR_IDS.has(v as LighthouseFloorId)
        )
      : [];
    return {
      cleared: Boolean(parsed.cleared),
      firstClearRewarded: Boolean(parsed.firstClearRewarded),
      clearCount:
        typeof parsed.clearCount === 'number' && Number.isFinite(parsed.clearCount)
          ? Math.max(0, Math.floor(parsed.clearCount))
          : 0,
      discoveredClues,
      visitedFloors,
      lastClearedAt: typeof parsed.lastClearedAt === 'string' ? parsed.lastClearedAt : undefined,
    };
  } catch {
    return { ...DEFAULT_LIGHTHOUSE_SAVE, discoveredClues: [], visitedFloors: [] };
  }
}

export function saveLighthouseMysterySave(next: LighthouseMysterySave): LighthouseMysterySave {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LIGHTHOUSE_SAVE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('dongdong:lighthouse-mystery-changed'));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
  return next;
}

export function isLighthouseMysteryCleared(): boolean {
  return loadLighthouseMysterySave().cleared;
}

export function recordLighthouseClueFound(clueId: string): LighthouseMysterySave {
  const cur = loadLighthouseMysterySave();
  if (cur.discoveredClues.includes(clueId)) return cur;
  return saveLighthouseMysterySave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
}

export function recordLighthouseFloorVisited(floorId: LighthouseFloorId): LighthouseMysterySave {
  const cur = loadLighthouseMysterySave();
  if (cur.visitedFloors.includes(floorId)) return cur;
  return saveLighthouseMysterySave({
    ...cur,
    visitedFloors: [...cur.visitedFloors, floorId],
  });
}

export function recordLighthouseMysteryClear(): {
  save: LighthouseMysterySave;
  firstClear: boolean;
} {
  const cur = loadLighthouseMysterySave();
  const firstClear = !cur.firstClearRewarded;
  const allClueIds = LIGHTHOUSE_CLUES.map((c) => c.id);
  const mergedClues = Array.from(new Set([...cur.discoveredClues, ...allClueIds]));
  const next = saveLighthouseMysterySave({
    ...cur,
    cleared: true,
    firstClearRewarded: true,
    clearCount: cur.clearCount + 1,
    discoveredClues: mergedClues,
    visitedFloors: ['watchroom', 'logroom', 'clockwork', 'lantern_deck'],
    lastClearedAt: new Date().toISOString(),
  });
  return { save: next, firstClear };
}

// ============================================================================
// Spoiler-Free Lobby Metadata
// ============================================================================

export const LIGHTHOUSE_LOBBY_META: LighthouseLobbyMeta = {
  title: '雾海灯塔 · 守夜人回声',
  subtitle: '四层纵深灯塔 · 纯剧情海雾推理漫步剧场',
  premise:
    '每逢深雾漫过海岬的夜晚，潮汐灯塔外总能听见一声悠远而温和的雾号回声，仿佛仍有航船在白雾彼端轻声应答。沿着旋梯自由穿梭四层灯塔空间，与守夜伙伴们交谈、翻阅旧物与航海记录，拼出隐藏在雾海回声背后的温暖故事。',
  tags: ['纯剧情探索', '四层自由上下', '气泡剧场演出', '无惩罚无战斗'],
  castPreview: [
    {
      id: 'captain_baifan',
      name: '白帆',
      speciesLabel: '老海鸥船长',
      role: '一楼守夜人',
      floorLabel: '一楼 · 守夜人起居室',
      bio: '披着旧黄雨衣在铜炉旁煮姜茶的老海鸥，熟悉潮汐灯塔每一处老物件的来历。',
      species: 'seagull_captain',
    },
    {
      id: 'otter_chaoxi',
      name: '潮汐',
      speciesLabel: '小海獭邮差',
      role: '海滨漂流信整理员',
      floorLabel: '二楼 · 航海日志室',
      bio: '背着海盐味皮邮包的热心小海獭，正在日志室里细心归档海浪送来的旧信与海图。',
      species: 'sea_otter_postman',
    },
    {
      id: 'beluga_shuangjing',
      name: '霜鲸',
      speciesLabel: '白鲸气象官',
      role: '雾号与潮汐声学记录员',
      floorLabel: '三楼 · 铜轮机械层',
      bio: '戴着黄铜气压表的温润白鲸，总能从风声与铜管低鸣里听出远海雾气的细腻变化。',
      species: 'beluga_meteorologist',
    },
  ],
};

// ============================================================================
// 5 Collectible Clues (Across Floors 1, 2, and 3)
// ============================================================================

export const LIGHTHOUSE_CLUES: LighthouseClueDef[] = [
  {
    id: 'bell_log_book',
    index: 1,
    floorId: 'watchroom',
    floorShortLabel: '一楼 · 起居室',
    x: 418,
    y: 212,
    w: 72,
    h: 66,
    emoji: '📖',
    label: '旧铜铃值班簿',
    notebookTitle: '一楼 · 守夜铜铃值班簿',
    notebookSummary:
      '翻黄的值班簿记录了近三十年每一次深雾夜的值守时刻。每逢大雾，灯塔外海都会传回一声温柔却略微失准的雾号回声。',
    notebookQuote:
      '「大雾锁港之夜，东礁雾声回荡三拍——老伙计，别忘了把茶温在炉上。」',
    beats: [
      {
        speakerId: 'player',
        speakerName: '我',
        text: '这本铜扣值班簿翻得卷了边，每页都用铅笔工整记着潮位和敲铃时刻。',
        actions: [{ actorId: 'player', pose: 'hold_book', emote: 'idea' }],
        sfxCue: 'paper',
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '呵呵，那是历代守夜人的手记。翻到折角那一页看看，你一定能发现端倪。',
        actions: [
          { actorId: 'captain_baifan', moveToX: 286, facing: 'right', emote: 'none' },
        ],
        stageCue: 'warm_hearth',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '折角页上画着小小的波浪记号：「每遇白雾潮，外海便响起三声低沉雾号，似在寻路。」',
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '年轻时我听过那声音。二楼航海日志室还收着更早的记录，潮汐正帮我整理呢。',
        actions: [
          { actorId: 'captain_baifan', emote: 'sparkle', hop: true },
          { actorId: 'player', pose: 'idle', emote: 'sparkle' },
        ],
        sfxCue: 'chime',
      },
    ],
  },
  {
    id: 'mist_tide_1998',
    index: 2,
    floorId: 'logroom',
    floorShortLabel: '二楼 · 日志室',
    x: 204,
    y: 206,
    w: 78,
    h: 66,
    emoji: '🗺️',
    label: '1998雾潮日志',
    notebookTitle: '二楼 · 1998 年雾潮航海日志',
    notebookSummary:
      '1998 年冬夜突发罕见的银白浓雾潮，一艘名为「星潮号」的午夜邮船在礁群外失去灯塔光束方位，靠雾号回声才勉强避险。',
    notebookQuote:
      '「1998.12.14 气压骤降：午夜邮船星潮号于东礁鸣笛三响，盼借塔灯与雾号归港。」',
    beats: [
      {
        speakerId: 'player',
        speakerName: '我',
        text: '海图桌正中摊着一册深蓝日志，日期停在 1998 年冬天的一场特大雾潮。',
        actions: [{ actorId: 'player', pose: 'hold_book', emote: 'idea' }],
        sfxCue: 'paper',
      },
      {
        speakerId: 'otter_chaoxi',
        speakerName: '潮汐',
        text: '哇，你找到它啦！上面写着那晚黄铜气压计指针抖个不停，海面全被银雾盖住了！',
        actions: [
          { actorId: 'otter_chaoxi', moveToX: 306, facing: 'left', hop: true, emote: 'sparkle' },
        ],
        stageCue: 'mist_swirl',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '日志字迹沉稳：「星潮号午夜邮船满载冬日家书驶近海岬，却因棱镜微偏难以锁定航道。」',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '原来雾海里传来的回声，是当年午夜邮船在白雾中反复呼应灯塔的信号！',
        actions: [
          { actorId: 'player', pose: 'idle', emote: 'sparkle' },
          { actorId: 'otter_chaoxi', emote: 'idea' },
        ],
        sfxCue: 'chime',
      },
    ],
  },
  {
    id: 'sea_glass_bottle',
    index: 3,
    floorId: 'logroom',
    floorShortLabel: '二楼 · 日志室',
    x: 454,
    y: 214,
    w: 72,
    h: 66,
    emoji: '🍾',
    label: '海玻璃漂流瓶',
    notebookTitle: '二楼 · 海玻璃漂流邮瓶',
    notebookSummary:
      '潮汐在礁湾拾到的青碧海玻璃瓶，里面卷着星潮号船员的火漆回信——他们一直记得塔灯的约定，只要灯束与雾号合拍，便能顺潮靠岸。',
    notebookQuote:
      '「若灯塔再次奏出清亮双音并扫过金青星光，我们便顺着回声把家书送回海滨镇。」',
    beats: [
      {
        speakerId: 'otter_chaoxi',
        speakerName: '潮汐',
        text: '快瞧我邮篮里这只最亮的海玻璃瓶！软木塞封得严严实实，还带着咸咸的海风味。',
        actions: [
          { actorId: 'otter_chaoxi', moveToX: 382, facing: 'right', pose: 'hold_bottle', hop: true },
        ],
        sfxCue: 'chime',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '瓶中纸卷盖着海锚火漆印——写信的正是那艘午夜邮船的航行邮差！',
        actions: [{ actorId: 'player', emote: 'sparkle' }],
        sfxCue: 'paper',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '信纸末尾画着一枚星形棱镜和两条音符波纹：「灯束归位、雾号合鸣，星潮必归。」',
      },
      {
        speakerId: 'otter_chaoxi',
        speakerName: '潮汐',
        text: '太浪漫啦！灯束和雾号管都归三楼铜轮机械层管，快去问问霜鲸前辈吧！',
        actions: [
          { actorId: 'otter_chaoxi', pose: 'wave', emote: 'heart' },
        ],
      },
    ],
  },
  {
    id: 'counterweight_pin',
    index: 4,
    floorId: 'clockwork',
    floorShortLabel: '三楼 · 机械层',
    x: 204,
    y: 206,
    w: 78,
    h: 70,
    emoji: '⚙️',
    label: '松动的配重铜销',
    notebookTitle: '三楼 · 青铜配重销校准',
    notebookSummary:
      '驱动顶层菲涅尔棱镜旋转的青铜配重轴有一枚插销微微松脱，导致光束扫海周期慢了半拍。轻轻推回卡槽后，整座齿轮组瞬间恢复制动般顺滑。',
    notebookQuote:
      '「咔哒——青铜配重归位，顶层菲涅尔棱镜重新对准了东礁主航道。」',
    beats: [
      {
        speakerId: 'player',
        speakerName: '我',
        text: '听这巨型黄铜齿轮的滴答声，每转七圈就会轻微顿一下……看，这里有枚青铜销松了！',
        actions: [{ actorId: 'player', emote: 'idea' }],
        sfxCue: 'gear',
      },
      {
        speakerId: 'beluga_shuangjing',
        speakerName: '霜鲸',
        text: '好敏锐的观察。这些年海风盐雾让配重轴稍稍滑位，难怪顶楼灯束扫海慢了半拍。',
        actions: [
          { actorId: 'beluga_shuangjing', moveToX: 298, facing: 'left', emote: 'idea' },
        ],
        stageCue: 'clockwork_chime',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '你与霜鲸合力将青铜配重销稳稳旋回卡槽——整排黄铜齿轮立刻流淌出清脆悦耳的节拍！',
        actions: [
          { actorId: 'player', hop: true, emote: 'sparkle' },
          { actorId: 'beluga_shuangjing', emote: 'sparkle' },
        ],
        sfxCue: 'chime',
      },
      {
        speakerId: 'beluga_shuangjing',
        speakerName: '霜鲸',
        text: '太稳了！光束节拍已经修好，接下来只差校准右侧雾号铜管的共鸣音高。',
        actions: [{ actorId: 'beluga_shuangjing', facing: 'right' }],
      },
    ],
  },
  {
    id: 'harmonic_tuning_fork',
    index: 5,
    floorId: 'clockwork',
    floorShortLabel: '三楼 · 机械层',
    x: 454,
    y: 208,
    w: 74,
    h: 68,
    emoji: '🎵',
    label: '共鸣海雾音叉',
    notebookTitle: '三楼 · 共鸣海雾音叉',
    notebookSummary:
      '霜鲸珍藏的黄铜双叉音叉与外海雾号管精准同频。轻敲一下，整段铜管便震荡出清越纯净的引航和弦，足以穿透万里海雾！',
    notebookQuote:
      '「嗡——纯净的升 C 与高八度泛音穿过铜管，化作唤醒雾海回声的钥匙。」',
    beats: [
      {
        speakerId: 'beluga_shuangjing',
        speakerName: '霜鲸',
        text: '来试试这枚黄铜海雾音叉吧，把它贴近雾号共鸣管口轻轻一敲。',
        actions: [
          { actorId: 'beluga_shuangjing', moveToX: 376, facing: 'right', pose: 'hold_fork', emote: 'music' },
        ],
        stageCue: 'harmonic_wave',
        sfxCue: 'foghorn',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '澄澈悠扬的金属泛音顺着雾号铜管直冲云霄，窗外迷雾竟似被温柔拨开了一道银隙！',
        stageCue: 'harmonic_wave',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '好神奇！连地板都在跟着音叉微微共振——外海好像立刻传回了欢快的汽笛声！',
        actions: [{ actorId: 'player', hop: true, emote: 'music' }],
        sfxCue: 'chime',
      },
      {
        speakerId: 'beluga_shuangjing',
        speakerName: '霜鲸',
        text: '五条线索与声光校准已全部就绪！带上音叉登上四楼「星穹菲涅尔灯台」，点燃主棱镜吧！',
        actions: [{ actorId: 'beluga_shuangjing', pose: 'salute', emote: 'sparkle' }],
      },
    ],
  },
];

// ============================================================================
// 4 Vertical Lighthouse Floors (Free Exploration Up & Down!)
// ============================================================================

export const LIGHTHOUSE_FLOORS: LighthouseFloorDef[] = [
  {
    id: 'watchroom',
    floorNumber: 1,
    shortTag: '1F 起居室',
    code: '一楼',
    name: '守夜人起居室',
    subtitle: '浮木暖灯 · 姜茶铜炉与旧雨衣',
    ambientHint:
      '暖炉上的铜壶轻轻哼鸣，雨衣还留着海雾微凉。调查桌上的「旧铜铃值班簿」，或沿着右侧旋梯上楼探索。',
    hasStairsDown: false,
    hasStairsUp: true,
    cast: [
      {
        id: 'captain_baifan',
        name: '白帆',
        roleTitle: '老海鸥船长',
        species: 'seagull_captain',
        x: 242,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '推开厚重橡木门，浮木吊灯洒下橘色暖光，炉上姜茶正冒着细软白汽。',
        stageCue: 'warm_hearth',
        sfxCue: 'kettle',
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '喔，今晚海雾浓得像奶油呢，小旅人！快进来烤烤手，听见外头那声雾号回声了吗？',
        actions: [
          { actorId: 'captain_baifan', facing: 'left', pose: 'wave', emote: 'sparkle' },
          { actorId: 'player', facing: 'right' },
        ],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '听见啦，悠长又温柔，好像海雾里正有朋友在呼唤灯塔。',
        actions: [
          { actorId: 'player', emote: 'idea' },
          { actorId: 'captain_baifan', pose: 'idle' },
        ],
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '四层灯塔都可以自由上下走动。先翻翻我桌上的旧值班簿，再上楼找潮汐和霜鲸聊聊吧！',
        actions: [{ actorId: 'captain_baifan', facing: 'right', emote: 'none' }],
      },
    ],
    npcChatBeats: {
      captain_baifan: [
        {
          speakerId: 'captain_baifan',
          speakerName: '白帆',
          text: '炉上的红糖姜茶随时温着！要是找齐了五件线索，咱们就一起去四楼点亮星穹灯台。',
          actions: [{ actorId: 'captain_baifan', pose: 'wave', emote: 'sparkle' }],
          stageCue: 'warm_hearth',
        },
      ],
    },
  },
  {
    id: 'logroom',
    floorNumber: 2,
    shortTag: '2F 日志室',
    code: '二楼',
    name: '航海日志室',
    subtitle: '泛黄海图 · 黄铜气压计与漂流邮瓶',
    ambientHint:
      '海图卷轴堆满橡木长桌，海玻璃瓶泛着柔润青光。和小海獭邮差「潮汐」一起调查「1998雾潮日志」与「海玻璃漂流瓶」吧。',
    hasStairsDown: true,
    hasStairsUp: true,
    cast: [
      {
        id: 'otter_chaoxi',
        name: '潮汐',
        roleTitle: '小海獭邮差',
        species: 'sea_otter_postman',
        x: 332,
        y: 278,
        facing: 'left',
        pose: 'hold_bottle',
        emote: 'none',
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '二楼满室都是松木与海盐的书卷气息，墙上黄铜气压计正微微轻晃。',
        stageCue: 'mist_swirl',
      },
      {
        speakerId: 'otter_chaoxi',
        speakerName: '潮汐',
        text: '嗨呀！你也是循着雾号回声上来的吗？我刚分拣完今天礁湾漂来的邮瓶！',
        actions: [
          { actorId: 'otter_chaoxi', hop: true, facing: 'left', emote: 'sparkle' },
          { actorId: 'player', facing: 'right' },
        ],
        sfxCue: 'chime',
      },
      {
        speakerId: 'otter_chaoxi',
        speakerName: '潮汐',
        text: '长桌上摊着一本 1998 年的雾潮日志，右边木架还有一只特别亮的海玻璃瓶，快去瞧瞧！',
        actions: [{ actorId: 'otter_chaoxi', pose: 'idle', emote: 'idea' }],
      },
    ],
    npcChatBeats: {
      otter_chaoxi: [
        {
          speakerId: 'otter_chaoxi',
          speakerName: '潮汐',
          text: '每一只漂流邮瓶都装着海上的牵挂呀！楼上三楼机械层能听到更清晰的雾号共鸣哦。',
          actions: [{ actorId: 'otter_chaoxi', hop: true, emote: 'heart' }],
        },
      ],
    },
  },
  {
    id: 'clockwork',
    floorNumber: 3,
    shortTag: '3F 机械层',
    code: '三楼',
    name: '铜轮机械层',
    subtitle: '巨型黄铜齿轮 · 配重摆轴与雾号铜管',
    ambientHint:
      '巨型黄铜齿轮规律滴答作响，雾号铜管透着深海微凉。协助白鲸气象官「霜鲸」校准「松动的配重铜销」与「共鸣海雾音叉」。',
    hasStairsDown: true,
    hasStairsUp: true,
    cast: [
      {
        id: 'beluga_shuangjing',
        name: '霜鲸',
        roleTitle: '白鲸气象官',
        species: 'beluga_meteorologist',
        x: 332,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'music',
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '踏入三楼，巨大的黄铜配重齿轮缓缓咬合，一排海蓝色雾号铜管低低共鸣。',
        stageCue: 'clockwork_chime',
        sfxCue: 'gear',
      },
      {
        speakerId: 'beluga_shuangjing',
        speakerName: '霜鲸',
        text: '欢迎上来。我正在倾听雾号管道的声波——外海的回声很温柔，只是塔内节拍慢了半拍。',
        actions: [
          { actorId: 'beluga_shuangjing', facing: 'left', emote: 'idea' },
          { actorId: 'player', facing: 'right' },
        ],
      },
      {
        speakerId: 'beluga_shuangjing',
        speakerName: '霜鲸',
        text: '左侧配重轴和右侧音叉架都藏着关键。修好它们，顶楼星穹灯台就能唤醒整片雾海。',
        actions: [{ actorId: 'beluga_shuangjing', emote: 'sparkle' }],
      },
    ],
    npcChatBeats: {
      beluga_shuangjing: [
        {
          speakerId: 'beluga_shuangjing',
          speakerName: '霜鲸',
          text: '白鲸天生对水声和雾中回响最敏感啦。调好配重与音叉，我们就能上四楼点亮主棱镜！',
          actions: [{ actorId: 'beluga_shuangjing', emote: 'music' }],
        },
      ],
    },
  },
  {
    id: 'lantern_deck',
    floorNumber: 4,
    shortTag: '4F 星穹灯台',
    code: '四楼',
    name: '星穹菲涅尔灯台',
    subtitle: '全景玻璃穹顶 · 雾海星夜与金青主光束',
    ambientHint:
      '全景玻璃穹顶外是星河与银白海雾交织的夜海。集齐全部 5 条线索后，点亮中央「星穹菲涅尔主棱镜」即可触发雾海回声大合奏结局！',
    hasStairsDown: true,
    hasStairsUp: false,
    cast: [
      {
        id: 'captain_baifan',
        name: '白帆',
        roleTitle: '老海鸥船长',
        species: 'seagull_captain',
        x: 196,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'otter_chaoxi',
        name: '潮汐',
        roleTitle: '小海獭邮差',
        species: 'sea_otter_postman',
        x: 422,
        y: 278,
        facing: 'left',
        pose: 'hold_bottle',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'beluga_shuangjing',
        name: '霜鲸',
        roleTitle: '白鲸气象官',
        species: 'beluga_meteorologist',
        x: 486,
        y: 278,
        facing: 'left',
        pose: 'hold_fork',
        emote: 'none',
        hiddenInitially: true,
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '登上顶层全景玻璃穹顶，整片星夜雾海尽收眼底，多面菲涅尔水晶棱镜静静伫立中央。',
        stageCue: 'mist_swirl',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '好壮观的星穹灯台！远处白雾里隐约有星点船灯在轻轻摇晃……',
        actions: [{ actorId: 'player', facing: 'right', emote: 'sparkle' }],
      },
    ],
  },
];

// ============================================================================
// Floor 4 Prism Lens Hotspot & Finale Sequence
// ============================================================================

export const PRISM_LENS_HOTSPOT = {
  id: 'starlight_prism_lens',
  x: 320,
  y: 194,
  w: 108,
  h: 98,
  emoji: '🌟',
  labelReady: '点亮星穹主棱镜 · 触发大合奏',
  labelWaiting: '查看星穹菲涅尔主棱镜',
};

export function buildIncompletePrismBeats(
  foundClueIds: string[]
): LighthouseStoryBeat[] {
  const missing = LIGHTHOUSE_CLUES.filter((c) => !foundClueIds.includes(c.id));
  const firstMissing = missing[0];
  const floorHint = firstMissing
    ? `好像还差 ${missing.length} 条线索（先去${firstMissing.floorShortLabel}看看「${firstMissing.label}」吧）！`
    : '所有线索都齐啦，可以点亮主棱镜了！';

  return [
    {
      speakerId: 'narrator',
      speakerName: '旁白',
      text: '菲涅尔水晶棱镜泛着清冷星辉，但雾号共鸣与光束校准尚未全部就位。',
      stageCue: 'mist_swirl',
      sfxCue: 'chime',
    },
    {
      speakerId: 'player',
      speakerName: '我',
      text: `先别急着启动主灯——${floorHint}`,
      actions: [{ actorId: 'player', emote: 'idea' }],
    },
  ];
}

export const LIGHTHOUSE_FINALE_BEATS: LighthouseStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '随着五条线索拼合完整，白帆、潮汐与霜鲸顺着旋梯齐聚星穹玻璃灯台！',
    actions: [
      { actorId: 'captain_baifan', show: true, moveToX: 186, facing: 'right', hop: true, emote: 'sparkle' },
      { actorId: 'otter_chaoxi', show: true, moveToX: 432, facing: 'left', hop: true, emote: 'sparkle' },
      { actorId: 'beluga_shuangjing', show: true, moveToX: 492, facing: 'left', emote: 'music' },
      { actorId: 'player', moveToX: 256, facing: 'right', emote: 'sparkle' },
    ],
    stageCue: 'harmonic_wave',
    sfxCue: 'chime',
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '1998 年没能赶上靠岸的「星潮号」午夜邮船，今晚终于能顺着完整灯束回家啦！',
    actions: [{ actorId: 'captain_baifan', pose: 'salute', emote: 'sparkle' }],
  },
  {
    speakerId: 'beluga_shuangjing',
    speakerName: '霜鲸',
    text: '配重齿轮已全速校准——我来敲响共鸣音叉，为雾海奏出最清亮的引航和弦！',
    actions: [{ actorId: 'beluga_shuangjing', pose: 'hold_fork', hop: true, emote: 'music' }],
    stageCue: 'harmonic_wave',
    sfxCue: 'foghorn',
  },
  {
    speakerId: 'otter_chaoxi',
    speakerName: '潮汐',
    text: '我也把海玻璃瓶里的祝愿高高举起！小旅人，快转动开关点亮星穹主棱镜吧！',
    actions: [{ actorId: 'otter_chaoxi', pose: 'hold_bottle', hop: true, emote: 'heart' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '星穹菲涅尔主棱镜——全功率点亮！让雾海回声带远方的朋友平安归港！',
    actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
    stageCue: 'starlight_symphony',
    sfxCue: 'symphony',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '唰——！两道磅礴的金青星光光柱穿透玻璃穹顶，如羽翼般缓缓扫开整片银色雾海！',
    stageCue: 'starlight_symphony',
    sfxCue: 'symphony',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '远海传来三声清亮欢快的回响汽笛，挂满暖黄提灯的午夜邮船「星潮号」破雾而来，稳稳驶向海滨港湾！',
    actions: [
      { actorId: 'captain_baifan', pose: 'wave', hop: true, emote: 'heart' },
      { actorId: 'otter_chaoxi', pose: 'wave', hop: true, emote: 'sparkle' },
      { actorId: 'beluga_shuangjing', pose: 'salute', emote: 'music' },
    ],
    stageCue: 'starlight_symphony',
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '太棒了！今夜的雾海回声大合奏，会成为潮汐灯塔最温暖的一页守夜日志！',
    actions: [{ actorId: 'captain_baifan', emote: 'sparkle' }],
    stageCue: 'starlight_symphony',
  },
];

export const LIGHTHOUSE_ENDING_META: LighthouseEndingMeta = {
  title: '✨ 雾海回声大合奏结局',
  subtitle: '星穹棱镜点亮雾海 · 午夜邮船「星潮号」平安归港',
  badge: '星穹守夜回声者',
  emoji: '🗼',
  firstClearCoins: LIGHTHOUSE_FIRST_CLEAR_COINS,
  epilogue: [
    '金色与海青色交织的菲涅尔星光缓缓扫过海岬，与共鸣音叉奏出的悠扬雾号在夜空合二为一。',
    '尘封自 1998 年的银白海雾被温柔拨开，满载冬日家书与海风祝愿的午夜邮船「星潮号」拉响三声欢快汽笛，顺着灯塔光路稳稳靠泊潮汐海滨镇。',
    '一楼炉火旁的红糖姜茶正冒着热气，白帆船长郑重在值班簿上写下新的一行：「雾散星明，老友归航，守夜人的回声终得回应。」',
  ],
};

// ============================================================================
// Lookup Helpers
// ============================================================================

export function getLighthouseFloor(floorId: LighthouseFloorId): LighthouseFloorDef {
  return LIGHTHOUSE_FLOORS.find((f) => f.id === floorId) ?? LIGHTHOUSE_FLOORS[0];
}

export function getLighthouseFloorClues(floorId: LighthouseFloorId): LighthouseClueDef[] {
  return LIGHTHOUSE_CLUES.filter((c) => c.floorId === floorId);
}

export function getAdjacentFloorId(
  current: LighthouseFloorId,
  direction: 'up' | 'down'
): LighthouseFloorId | null {
  const idx = LIGHTHOUSE_FLOORS.findIndex((f) => f.id === current);
  if (idx < 0) return null;
  const nextIdx = direction === 'up' ? idx + 1 : idx - 1;
  return LIGHTHOUSE_FLOORS[nextIdx]?.id ?? null;
}
