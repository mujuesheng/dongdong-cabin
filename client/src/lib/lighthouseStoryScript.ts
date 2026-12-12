/**
 * 《雾海灯塔 · 守夜人回声》 5-Act 1998 Maritime Conspiracy & 28-Year Vindication Script
 *
 * Design principles:
 * - Gripping 5-Act 1998 Maritime Conspiracy & 28-Year Vindication Drama (75+ dramatic beats)
 *   woven with 2 bespoke tactile interactive mini-games (`lighthouse_clockwork` & `lighthouse_fresnel`).
 * - Pure story & interactive-mechanism adventure: zero combat, zero failure states, zero punishing locks.
 * - Strict biological species consistency for all three marine/coastal companions:
 *   老海鸥守塔船长「白帆」(seagull_captain), 小海獭邮差「阿邮」(sea_otter_postman),
 *   白鲸气象官「冰川」(beluga_meteorologist).
 * - Strictly spoiler-free lobby premise and cast introductions.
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
  text: string; // Crisp 16..58 Chinese chars for compact floating speech bubbles
  actions?: LighthouseBeatAction[];
  stageCue?: LighthouseStageCue;
  sfxCue?: LighthouseSfxCue;
}

export interface LighthouseClueDef {
  id: string;
  index: number; // 1..5
  act: 1 | 2 | 3;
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
  requiresMinigame?: 'lighthouse_clockwork';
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

export interface LighthouseChapterDef {
  act: 1 | 2 | 3 | 4 | 5;
  badge: string;
  title: string;
  fullLabel: string;
  floorId: LighthouseFloorId;
  objective: string;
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
// 5-Act Chapter Progress Definitions
// ============================================================================

export const LIGHTHOUSE_CHAPTERS: LighthouseChapterDef[] = [
  {
    act: 1,
    badge: '第 1/5 幕',
    title: '1998 漂流密电',
    fullLabel: '第 1/5 幕 · 1998 漂流密电',
    floorId: 'watchroom',
    objective:
      '一楼起居室：核对「1998焦痕密电与值班簿」，追查 23:40 神秘熄灯的真正源头。',
  },
  {
    act: 2,
    badge: '第 2/5 幕',
    title: '失窃日志破绽',
    fullLabel: '第 2/5 幕 · 失窃日志破绽',
    floorId: 'logroom',
    objective:
      '二楼日志室：与白鲸气象官冰川交叉勘验「气压纸带与撕裂日志」及「油压表与残页暗记」。',
  },
  {
    act: 3,
    badge: '第 3/5 幕',
    title: '校准百年铜齿',
    fullLabel: '第 3/5 幕 · 校准百年铜齿',
    floorId: 'clockwork',
    objective:
      '三楼机械层：拉起「卡死的青铜配重机括」咬合钟摆棘轮，并敲响「共鸣海雾音叉」。',
  },
  {
    act: 4,
    badge: '第 4/5 幕',
    title: '棱镜聚光鸣笛',
    fullLabel: '第 4/5 幕 · 棱镜聚光鸣笛',
    floorId: 'lantern_deck',
    objective:
      '四楼星穹灯台：启动中央「菲涅尔水晶主棱镜」，三镜聚光并拉响「短·短·长」归航雾笛！',
  },
  {
    act: 5,
    badge: '第 5/5 幕',
    title: '迟来的全港昭雪',
    fullLabel: '第 5/5 幕 · 迟来的全港昭雪',
    floorId: 'lantern_deck',
    objective:
      '终幕高潮：金光撕裂二十八年浓雾，全港汽笛齐鸣，见证老守塔人白帆沉冤昭雪！',
  },
];

export interface LighthouseChapterProgress {
  currentAct: 1 | 2 | 3 | 4 | 5;
  currentChapter: LighthouseChapterDef;
  completedActs: Set<number>;
  objectiveText: string;
}

export function getLighthouseChapterProgress(
  foundClues: string[],
  fresnelCompleted: boolean,
  isEnding = false
): LighthouseChapterProgress {
  const act1Done = foundClues.includes('bell_log_book');
  const act2Done =
    foundClues.includes('mist_tide_1998') && foundClues.includes('sea_glass_bottle');
  const act3Done =
    foundClues.includes('counterweight_pin') &&
    foundClues.includes('harmonic_tuning_fork');
  const act4Done = fresnelCompleted;
  const act5Done = isEnding;

  const completedActs = new Set<number>();
  if (act1Done) completedActs.add(1);
  if (act2Done) completedActs.add(2);
  if (act3Done) completedActs.add(3);
  if (act4Done) completedActs.add(4);
  if (act5Done) completedActs.add(5);

  let currentAct: 1 | 2 | 3 | 4 | 5 = 1;
  if (act4Done) {
    currentAct = 5;
  } else if (act1Done && act2Done && act3Done) {
    currentAct = 4;
  } else if (act1Done && act2Done) {
    currentAct = 3;
  } else if (act1Done) {
    currentAct = 2;
  } else {
    currentAct = 1;
  }

  const currentChapter =
    LIGHTHOUSE_CHAPTERS.find((c) => c.act === currentAct) ?? LIGHTHOUSE_CHAPTERS[0];

  let objectiveText = currentChapter.objective;
  if (currentAct === 2) {
    const hasLog = foundClues.includes('mist_tide_1998');
    const hasBottle = foundClues.includes('sea_glass_bottle');
    if (hasLog && !hasBottle) {
      objectiveText =
        '二楼日志室：已戳破「当班打盹」谎言！再勘查右侧「油压表与残页暗记」，查明主光为何停转。';
    } else if (!hasLog && hasBottle) {
      objectiveText =
        '二楼日志室：快与冰川共同核验左侧「气压纸带与撕裂日志」，比对 23:40 关键笔迹破绽！';
    }
  } else if (currentAct === 3) {
    const hasGear = foundClues.includes('counterweight_pin');
    const hasFork = foundClues.includes('harmonic_tuning_fork');
    if (!hasGear) {
      objectiveText =
        '三楼机械层：检查左侧「卡死的青铜配重机括」，亲手拉索稳频，震出齿缝里尘封 28 年的秘密！';
    } else if (!hasFork) {
      objectiveText =
        '三楼机械层：走私印戒与断翅真相已水落石出！快敲响右侧「共鸣海雾音叉」，打通全港雾笛！';
    }
  }

  return {
    currentAct,
    currentChapter,
    completedActs,
    objectiveText,
  };
}

// ============================================================================
// Spoiler-Free Lobby Metadata (Suspenseful Hook ONLY — Zero Spoilers!)
// ============================================================================

export const LIGHTHOUSE_LOBBY_META: LighthouseLobbyMeta = {
  title: '雾海灯塔 · 守夜人回声',
  subtitle: '1998 海难悬案五幕推理剧场 · 四层纵深探索 + 两重实感机关',
  premise:
    '1998 年 11 月 14 日台风夜，当邮船逼近险峻礁群之际，星光灯塔的主光束却诡异陷入漆黑整整 17 分钟。二十八年来，老海鸥船长「白帆」始终背负着「当班打盹、渎职失守」的沉默污名——直到今晚周年风暴再临，一只封蜡完好的 1998 年海玻璃邮瓶，突然被巨浪冲上了崖底……',
  tags: ['五幕海难推理', '两重实感机关', '四层自由上下', '零惩罚纯剧情'],
  castPreview: [
    {
      id: 'captain_baifan',
      name: '白帆',
      speciesLabel: '老海鸥守塔船长',
      role: '星光灯塔守夜人',
      floorLabel: '一楼 · 守夜人起居室',
      bio: '披着褪色黄雨衣枯坐铸铁铜炉旁的老海鸥，二十八年来从不向任何人辩解 1998 年那个台风夜。',
      species: 'seagull_captain',
    },
    {
      id: 'otter_ayou',
      name: '阿邮',
      speciesLabel: '小海獭邮差',
      role: '海滨礁湾急件邮差',
      floorLabel: '一楼 / 二楼 · 奔走传讯',
      bio: '背着防水皮邮包顶风冒雨奔走礁湾的小海獭，今晚在浪尖拾到了那只被大海尘封二十八年的海玻璃邮瓶。',
      species: 'sea_otter_postman',
    },
    {
      id: 'beluga_bingchuan',
      name: '冰川',
      speciesLabel: '白鲸气象官',
      role: '海事气象与声学调查官',
      floorLabel: '二楼 / 三楼 · 档案复核',
      bio: '佩着黄铜气压表的冷静白鲸，携 1998 年原始台风气象纸带而来，执意用数据重查那段失落的 17 分钟。',
      species: 'beluga_meteorologist',
    },
  ],
};

// ============================================================================
// 5 Core Investigative Clues (Across Floors 1, 2, and 3)
// ============================================================================

export const LIGHTHOUSE_CLUES: LighthouseClueDef[] = [
  // -------- ACT 1 (1F watchroom) --------
  {
    id: 'bell_log_book',
    index: 1,
    act: 1,
    floorId: 'watchroom',
    floorShortLabel: '一楼 · 起居室',
    x: 418,
    y: 212,
    w: 76,
    h: 66,
    emoji: '📜',
    label: '1998焦痕密电与值班簿',
    notebookTitle: '第一幕证物 · 1998 港务焦痕密电',
    notebookSummary:
      '海玻璃邮瓶内的焦痕港务急电揭露：1998 年 11 月 14 日夜有人收受黑银，预谋于 23:40 截断灯塔主光！而一楼传讯铜铃拉绳当年竟被人齐根割断，令警报从未送达值班室。',
    notebookQuote:
      '「急报星光灯塔：有人在塔内收银企图于 23:40 截断主光！务保东礁航道！」',
    beats: [
      {
        speakerId: 'player',
        speakerName: '我',
        text: '炉边桌上的 1998 年旧值班簿还摊在 11 月 14 日那一页——和阿邮刚送来的焦痕密电并排一对照，时间严丝合缝！',
        actions: [{ actorId: 'player', pose: 'hold_book', emote: 'idea' }],
        sfxCue: 'paper',
      },
      {
        speakerId: 'otter_ayou',
        speakerName: '阿邮',
        text: '快看密电落款时间：1998 年 11 月 14 日 23:10！当年岸上电报员拼命往礁湾发急讯，可这只海玻璃瓶竟被乱流卷进了暗礁缝！',
        actions: [
          { actorId: 'otter_ayou', moveToX: 484, facing: 'left', pose: 'hold_bottle', hop: true, emote: 'shock' },
        ],
        stageCue: 'mist_swirl',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '等等——连值班簿旁的传讯铜铃铜线，切口都平整得像利刃削断的！白帆船长，那晚 23:25 您分明还在工整记录潮位！',
        actions: [{ actorId: 'player', emote: 'shock' }],
        sfxCue: 'chime',
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '……那是二十八年前的事了。当年海事听证会只问了一句话：既然灯塔黑了十七分钟，为什么醒来时只有我倒在一楼？',
        actions: [
          { actorId: 'captain_baifan', moveToX: 296, facing: 'right', emote: 'sweat' },
        ],
        stageCue: 'warm_hearth',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '老海鸥船长下意识按住藏在旧黄雨衣下的左翼，喉结微微滚动，却倔强地转过身去不肯再多吐半字。',
      },
      {
        speakerId: 'otter_ayou',
        speakerName: '阿邮',
        text: '白帆前辈一定藏着天大的委屈！冰川气象官正在二楼「航海日志室」核对 1998 年原始气压纸带，咱们快沿着右侧旋梯上二楼！',
        actions: [
          { actorId: 'otter_ayou', pose: 'wave', hop: true, emote: 'sparkle' },
          { actorId: 'player', pose: 'idle', emote: 'sparkle' },
        ],
        sfxCue: 'chime',
      },
    ],
  },

  // -------- ACT 2 (2F logroom) --------
  {
    id: 'mist_tide_1998',
    index: 2,
    act: 2,
    floorId: 'logroom',
    floorShortLabel: '二楼 · 日志室',
    x: 204,
    y: 206,
    w: 82,
    h: 66,
    emoji: '🗺️',
    label: '气压纸带与撕裂日志',
    notebookTitle: '第二幕反转① · 90% 油箱与重机油撕裂日志',
    notebookSummary:
      '【真相反转一】1998 气压纸带与燃料记录铁证显示：23:40 煤油储罐尚余 90% 满载，绝非油尽熄火！而值班日志的笔迹在写到半句时被猛然划断，纸面沾着一抹浓黑的重机油污渍——白帆绝非打盹，而是在值守中途惨遭伏击！',
    notebookQuote:
      '「23:38 东礁浪高七米，星潮号鸣笛逼近，正欲加压稳光——（一道沾满重机油的锋利划痕戛然而止）」',
    beats: [
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '把这卷 1998 年 11 月 14 日的台风气压纸带，和被封存在旧木箱里的原版值班日志摊开并列——你看这里！',
        actions: [
          { actorId: 'beluga_bingchuan', moveToX: 296, facing: 'left', emote: 'idea' },
          { actorId: 'player', pose: 'hold_book', emote: 'idea' },
        ],
        sfxCue: 'paper',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '气压在 23:35 骤降到 958 百帕，同时煤油压力指针却一直稳稳停在……90% 满载刻度？！',
        actions: [{ actorId: 'player', emote: 'shock', hop: true }],
        stageCue: 'mist_swirl',
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '完全正确！官方卷宗胡诌说「守塔人熟睡未添煤油导致主灯熄灭」——可 90% 满载的煤油罐足以连烧整整三夜！',
        actions: [{ actorId: 'beluga_bingchuan', emote: 'sparkle' }],
        sfxCue: 'chime',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '翻开日志最后一页，钢笔字工整写到「23:38 东礁浪高七米，星潮号鸣笛逼近，正欲加压稳光——」便被一道狂乱斜痕生生扯断！',
      },
      {
        speakerId: 'otter_ayou',
        speakerName: '阿邮',
        text: '咦？！撕裂的纸边上按着半枚黑漆漆、闻起来又冲又腻的油印……灯塔烧的是精炼白煤油，哪来的黑色重机油？！',
        actions: [
          { actorId: 'otter_ayou', moveToX: 392, facing: 'left', hop: true, emote: 'shock' },
        ],
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '那是走私柴油驳船轮机手才会沾满双手的老式重机油！一个打盹睡着的人，绝不可能在半句话中间被重机油手掌拖飞钢笔！',
        actions: [{ actorId: 'beluga_bingchuan', emote: 'idea' }],
        sfxCue: 'gear',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '第一重伪证彻底崩塌——白帆船长根本没有睡着！他在 23:38 正准备为「星潮号」护航时，在塔内遭到了歹徒突袭！',
        actions: [
          { actorId: 'player', pose: 'idle', emote: 'sparkle' },
          { actorId: 'otter_ayou', emote: 'sparkle' },
        ],
        sfxCue: 'chime',
      },
    ],
  },
  {
    id: 'sea_glass_bottle',
    index: 3,
    act: 2,
    floorId: 'logroom',
    floorShortLabel: '二楼 · 日志室',
    x: 454,
    y: 214,
    w: 78,
    h: 66,
    emoji: '🍾',
    label: '油压表与残页暗记',
    notebookTitle: '第二幕勘验 · 主光停转之谜',
    notebookSummary:
      '油压曲线与海玻璃瓶内侧的暗记证明：23:40 灯芯从未熄灭，而是 400 公斤的菲涅尔棱镜突然停止旋转，光柱被死死锁在背海的崖壁方向！凶手破坏的关键机关必在三楼铜轮机械层！',
    notebookQuote:
      '「灯火未灭，唯镜停转——三楼配重主轴遭锁死，海面骤陷十七分钟死寂。」',
    beats: [
      {
        speakerId: 'otter_ayou',
        speakerName: '阿邮',
        text: '旅人快看右桌这只海玻璃瓶内壁，还有刚才我从旧档案夹底抖出来的黄铜油压校准纸！',
        actions: [
          { actorId: 'otter_ayou', moveToX: 386, facing: 'right', pose: 'hold_bottle', hop: true },
        ],
        sfxCue: 'chime',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '油压曲线在 23:40 到 23:57 之间居然是一条笔直的亮线！也就是说，当年塔顶的火焰从头到尾根本没灭过！',
        actions: [{ actorId: 'player', emote: 'idea' }],
        sfxCue: 'paper',
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '好敏锐的推理！火焰没灭，东礁海面却黑了整整十七分钟——只有一个可能：驱动顶楼菲涅尔棱镜旋转的机械骤然停转了！',
        actions: [
          { actorId: 'beluga_bingchuan', moveToX: 318, facing: 'right', emote: 'sparkle' },
        ],
        stageCue: 'clockwork_chime',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '海图上标得清清楚楚：一旦棱镜停在背海一侧，光束便只能徒劳照在光秃秃的山崖上，外海礁群瞬间沦为漆黑陷阱。',
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '想要瞬间逼停 400 公斤重的旋转铜棱镜，歹徒必定向三楼「铜轮机械层」的青铜配重插销下了毒手！',
        actions: [{ actorId: 'beluga_bingchuan', emote: 'shock' }],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '那还等什么？立刻登上三楼「铜轮机械层」，把卡在百年铜齿里的真相亲手挖出来！',
        actions: [
          { actorId: 'player', hop: true, emote: 'sparkle' },
          { actorId: 'otter_ayou', pose: 'wave', emote: 'sparkle' },
        ],
        sfxCue: 'gear',
      },
    ],
  },

  // -------- ACT 3 (3F clockwork) --------
  {
    id: 'counterweight_pin',
    index: 4,
    act: 3,
    floorId: 'clockwork',
    floorShortLabel: '三楼 · 机械层',
    x: 204,
    y: 206,
    w: 84,
    h: 70,
    emoji: '⚙️',
    label: '卡死的青铜配重机括',
    notebookTitle: '第三幕反转② · 黑潮帮走私印戒与断翅十七分钟',
    notebookSummary:
      '【惊天反转二】亲手拉起配重拉索并三度咬合钟摆铜齿后，一枚被齿轮咬变形的「黑潮走私帮黄铜印戒」从齿缝震落！1998 年走私匪徒潜塔别死配重，白帆孤身击退双匪、左翼被砸断，仍硬生生用单翅手摇 400 公斤铜棱镜十七分钟救下「星潮号」，耗尽力气昏死而蒙冤二十八年！',
    notebookQuote:
      '「机械停了，我就咬牙用一只好翅膀硬摇 400 公斤铜棱镜十七分钟——只要邮船活着，背点骂名又算什么。」',
    requiresMinigame: 'lighthouse_clockwork',
    // When re-inspecting after completion, replays the bombshell reveal directly!
    beats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '百年黄铜巨轮如今已恢复 60-BPM 完美节拍，掌心那枚带着齿轮压痕的「黑潮帮走私印戒」仍在幽幽泛着寒光。',
        stageCue: 'clockwork_chime',
        sfxCue: 'gear',
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '二十八年了……若不是你亲手拉起这根配重拉索，这枚足以洗雪清白的走私印戒，恐怕真要在齿缝里锈成灰了。',
        actions: [{ actorId: 'captain_baifan', pose: 'salute', emote: 'heart' }],
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '黑潮帮印戒、重机油撕裂日志、以及你左翼的陈年折伤——每一环证据都已无懈可击。快校准右侧雾笛音叉，上四楼点亮全港！',
        actions: [{ actorId: 'beluga_bingchuan', emote: 'sparkle' }],
      },
    ],
  },
  {
    id: 'harmonic_tuning_fork',
    index: 5,
    act: 3,
    floorId: 'clockwork',
    floorShortLabel: '三楼 · 机械层',
    x: 454,
    y: 208,
    w: 78,
    h: 68,
    emoji: '🎵',
    label: '共鸣海雾音叉',
    notebookTitle: '第三幕准备 · 重启十里雾笛共鸣管',
    notebookSummary:
      '白鲸气象官冰川用黄铜双叉音叉校定了三楼雾号共鸣管的声波频率，令十里浓雾中的「短 · 短 · 长」归航号角重新拥有穿透风暴的力量。',
    notebookQuote:
      '「嗡——纯净的青铜泛音灌满雾号管，远海浓雾深处立刻传来了久违的汽笛回响！」',
    beats: [
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '主轴已经全速稳频，现在只差最后一步——把这枚黄铜双叉音叉贴近右侧雾号铜管，校回 1998 年的标准共鸣音高！',
        actions: [
          { actorId: 'beluga_bingchuan', moveToX: 374, facing: 'right', pose: 'hold_fork', emote: 'music' },
        ],
        stageCue: 'harmonic_wave',
        sfxCue: 'foghorn',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '铛——嗡嗡嗡！清越雄浑的铜管泛音直贯塔顶，窗外翻涌的银白浓雾竟被声浪震开了一道清冽银隙！',
        stageCue: 'harmonic_wave',
        sfxCue: 'chime',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '听！连脚下的铸铁地板都在共振——外海浓雾深处，有船队听见灯塔重新苏醒的声音了！',
        actions: [{ actorId: 'player', hop: true, emote: 'music' }],
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '周年风暴正到最猛的时刻，海湾里的邮船和渔船都在等灯塔引路！快带上音叉，咱们一起登上四楼「星穹菲涅尔灯台」！',
        actions: [
          { actorId: 'captain_baifan', show: true, moveToX: 288, facing: 'right', pose: 'salute', emote: 'sparkle' },
        ],
        sfxCue: 'chime',
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '全部物证与机械声光系统均已就位！上四楼校准菲涅尔三棱镜、拉响「短·短·长」归航雾笛，为二十八年前那一夜画上真正的句号！',
        actions: [{ actorId: 'beluga_bingchuan', pose: 'salute', emote: 'sparkle' }],
      },
    ],
  },
];

// ============================================================================
// ACT 3 Mini-Game ① (`lighthouse_clockwork`) Pre- & Post-Bombshell Cutscenes
// ============================================================================

export const CLOCKWORK_PRE_MINIGAME_BEATS: LighthouseStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '这组百年青铜配重拉索沉得像礁石，棘轮深处分明卡着一块沾满干涸重机油的硬质金属！',
    actions: [{ actorId: 'player', emote: 'shock' }],
    stageCue: 'clockwork_chime',
    sfxCue: 'gear',
  },
  {
    speakerId: 'beluga_bingchuan',
    speakerName: '冰川',
    text: '别硬撬，否则会崩坏百年齿盘！先把青铜配重拖进顶端琥珀张力槽，再于钟摆扫过绿金中区时，精准咬合三次棘轮！',
    actions: [
      { actorId: 'beluga_bingchuan', moveToX: 294, facing: 'left', emote: 'idea' },
    ],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '明白！拉紧配重拉索、稳频三道铜齿——把卡在二十八年时光里的东西给我震出来！',
    actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
    sfxCue: 'gear',
  },
];

export const CLOCKWORK_POST_MINIGAME_BEATS: LighthouseStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '咔哒——轰隆隆！！三道铜齿清脆咬合，百年黄铜主轴骤然恢复 60-BPM 飞转，一枚锈迹斑斑的硬物从齿缝中「当啷」弹落！',
    stageCue: 'clockwork_chime',
    sfxCue: 'symphony',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '那不是松掉的插销……是一枚刻着「锚蛇徽记」的黄铜走私印戒！戒圈上还留着深深的齿轮咬痕！',
    actions: [{ actorId: 'player', hop: true, emote: 'shock' }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'beluga_bingchuan',
    speakerName: '冰川',
    text: '「黑潮走私帮」的头目印戒？！1998 年横行东礁的那伙亡命之徒！它怎么会死死卡在灯塔最核心的配重齿轮里？！',
    actions: [
      { actorId: 'beluga_bingchuan', moveToX: 282, facing: 'left', emote: 'shock' },
    ],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '旋梯口传来急促踉跄的脚步声——听见巨轮轰鸣的老海鸥「白帆」赶上三楼，目光钉死在那枚黄铜印戒上，浑身剧烈一震。',
    actions: [
      { actorId: 'captain_baifan', show: true, moveToX: 472, facing: 'left', emote: 'shock' },
    ],
    sfxCue: 'gear',
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '……原来它一直卡在主轴最深处。二十八年了，我每次检修都听见齿缝发涩，却怎么也摸不到它……',
    actions: [
      { actorId: 'captain_baifan', moveToX: 404, facing: 'left', emote: 'sweat' },
    ],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '白帆船长，告诉我真相吧！1998 年 11 月 14 日 23:40，是黑潮帮走私歹徒潜进三楼别死了配重销，对不对？！',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '……是两个浑身重机油味的走私打手。他们想趁那场台风偷运私货过东礁，怕塔光暴露驳船、引来缉私艇，便破门砸毁了配重销。',
    actions: [{ actorId: 'captain_baifan', emote: 'none' }],
  },
  {
    speakerId: 'beluga_bingchuan',
    speakerName: '冰川',
    text: '等等！配重销一断，顶楼 400 公斤的菲涅尔铜棱镜瞬间停转。可海事记录写着，十七分钟后塔光竟奇迹般再次扫向东礁，救了「星潮号」——那是怎么做到的？！',
    actions: [{ actorId: 'beluga_bingchuan', facing: 'right', emote: 'shock' }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '老海鸥船长沉默了许久，终于缓缓掀开旧黄雨衣一角——他左翼羽毛下，竟是一道早已畸形愈合的陈年折骨重伤。',
    stageCue: 'warm_hearth',
    sfxCue: 'paper',
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '我在漆黑里独自拦下两个歹徒，左翼挨了铁撬棍一击，搏斗中扯掉了领头人手指上的印戒……可他们逃走时，齿轮已经卡死了。',
    actions: [{ actorId: 'captain_baifan', emote: 'sweat' }],
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '眼看「星潮号」马上撞礁，我爬上四楼，靠仅剩的一只右翅死死抵住底座，硬生生手摇 400 公斤重的铜棱镜转了整整十七分钟……直到听见邮船转向，才滚下楼梯昏了过去。',
    actions: [{ actorId: 'captain_baifan', pose: 'salute', emote: 'heart' }],
    stageCue: 'warm_hearth',
  },
  {
    speakerId: 'beluga_bingchuan',
    speakerName: '冰川',
    text: '……你拼着断翅救了一整船人，醒来却因为印戒深陷齿缝、死无对证，被草率的听证会扣上「当班睡着」的骂名？！整整二十八年？！',
    actions: [
      { actorId: 'beluga_bingchuan', hop: true, emote: 'shock' },
      { actorId: 'player', emote: 'shock' },
    ],
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '呵，老海鸥嘴笨，没物证说什么都像狡辩。只要那一百多位旅客平平安安回家了，守塔人挨点委屈，值当的。',
    actions: [{ actorId: 'captain_baifan', emote: 'heart' }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '不！二十八年的不公，今晚由我们来彻底改写！快去校准右侧的「共鸣海雾音叉」，然后一起登上四楼星穹灯台！',
    actions: [
      { actorId: 'player', hop: true, emote: 'sparkle' },
      { actorId: 'beluga_bingchuan', facing: 'right', emote: 'sparkle' },
    ],
    sfxCue: 'chime',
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
    subtitle: '周年台风夜 · 铸铁铜炉与 1998 焦痕密电',
    ambientHint:
      '台风正猛拍崖壁。核对桌上的「1998焦痕密电与值班簿」，随后沿右侧旋梯登上二楼与冰川会合！',
    hasStairsDown: false,
    hasStairsUp: true,
    cast: [
      {
        id: 'captain_baifan',
        name: '白帆',
        roleTitle: '老海鸥守塔船长',
        species: 'seagull_captain',
        x: 248,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
      },
      {
        id: 'otter_ayou',
        name: '阿邮',
        roleTitle: '小海獭邮差',
        species: 'sea_otter_postman',
        x: 520,
        y: 278,
        facing: 'left',
        pose: 'hold_bottle',
        emote: 'none',
        hiddenInitially: true,
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '11 月 14 日深夜，周年风暴怒吼着撞击礁崖。一楼铸铁铜炉炭火微红，老海鸥「白帆」沉默独坐炉边。',
        stageCue: 'warm_hearth',
        sfxCue: 'kettle',
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '……又是十一月十四日。外头这股咸腥的台风味，和 1998 年那一夜一模一样。',
        actions: [
          { actorId: 'captain_baifan', facing: 'left', emote: 'sweat' },
          { actorId: 'player', facing: 'right' },
        ],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '白帆船长，镇上都在议论 1998 年灯塔黑灯十七分钟的旧案……您真的在这里默默守了二十八年？',
        actions: [{ actorId: 'player', emote: 'idea' }],
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '背着「当班打盹、险酿海难」的污名，除了这座没人愿来的老石塔，哪儿还容得下一只老海鸥？',
        actions: [{ actorId: 'captain_baifan', facing: 'right', emote: 'none' }],
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '砰——！！厚重橡木门被狂风狠狠推开，浑身湿透的小海獭邮差「阿邮」怀抱一只海玻璃瓶冲进屋里！',
        actions: [
          { actorId: 'otter_ayou', show: true, moveToX: 468, facing: 'left', hop: true, emote: 'shock' },
        ],
        stageCue: 'mist_swirl',
        sfxCue: 'foghorn',
      },
      {
        speakerId: 'otter_ayou',
        speakerName: '阿邮',
        text: '呼哧、呼哧……白帆前辈！旅人！刚才大浪冲开了东礁暗缝，我摸到一只 1998 年火漆封口的海玻璃邮瓶！',
        actions: [
          { actorId: 'otter_ayou', moveToX: 392, facing: 'left', pose: 'hold_bottle', hop: true, emote: 'shock' },
        ],
      },
      {
        speakerId: 'captain_baifan',
        speakerName: '白帆',
        text: '1998 年的火漆？！快拿近炉火——这半截焦痕……是当年港务电报局的十万火急电文！',
        actions: [
          { actorId: 'captain_baifan', moveToX: 306, facing: 'right', emote: 'shock' },
        ],
        sfxCue: 'paper',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '电报纸边角焦黑，墨迹却惊心动魄：「急报星光灯塔！塔内有人收受黑银，预谋于 23:40 截断主灯！」',
        stageCue: 'mist_swirl',
        sfxCue: 'chime',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '23:40 截断主灯？！那正是 1998 年灯塔失明十七分钟的准确时刻——白帆船长，您是被冤枉的！',
        actions: [{ actorId: 'player', hop: true, emote: 'shock' }],
      },
      {
        speakerId: 'otter_ayou',
        speakerName: '阿邮',
        text: '我把密电摊在右桌的旧值班簿旁了！快先核对「1998焦痕密电与值班簿」，再上二楼找冰川气象官查案！',
        actions: [
          { actorId: 'otter_ayou', pose: 'wave', emote: 'idea' },
          { actorId: 'captain_baifan', moveToX: 252, facing: 'right', emote: 'none' },
        ],
      },
    ],
    npcChatBeats: {
      captain_baifan: [
        {
          speakerId: 'captain_baifan',
          speakerName: '白帆',
          text: '炉上的红糖姜茶温着呢，喝一口暖暖身子吧。这二十八年的旧账……真还能翻得过来吗？',
          actions: [{ actorId: 'captain_baifan', emote: 'sweat' }],
          stageCue: 'warm_hearth',
        },
      ],
      otter_ayou: [
        {
          speakerId: 'otter_ayou',
          speakerName: '阿邮',
          text: '我绝不相信白帆前辈会当班偷懒！那只海玻璃邮瓶可是大海替咱们存了二十八年的铁证呀！',
          actions: [{ actorId: 'otter_ayou', hop: true, emote: 'heart' }],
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
    subtitle: '1998 气压纸带 · 失窃日志与燃料曲线',
    ambientHint:
      '白鲸气象官冰川正铺开 1998 年台风档案。依次勘验「气压纸带与撕裂日志」和「油压表与残页暗记」！',
    hasStairsDown: true,
    hasStairsUp: true,
    cast: [
      {
        id: 'beluga_bingchuan',
        name: '冰川',
        roleTitle: '白鲸气象官',
        species: 'beluga_meteorologist',
        x: 326,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'idea',
      },
      {
        id: 'otter_ayou',
        name: '阿邮',
        roleTitle: '小海獭邮差',
        species: 'sea_otter_postman',
        x: 492,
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
        text: '二楼满室弥漫着旧纸卷与海盐气味，墙上黄铜气压计指针正随窗外风暴剧烈颤动。',
        stageCue: 'mist_swirl',
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '你终于上来了。阿邮刚才飞奔上来念了那封 1998 焦痕密电——它刚好拼上了我暗中追查多年的最后一块疑点。',
        actions: [
          { actorId: 'beluga_bingchuan', facing: 'left', emote: 'idea' },
          { actorId: 'player', facing: 'right' },
        ],
        sfxCue: 'paper',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '冰川前辈，您早就怀疑当年那份「守塔人打盹致熄灯」的调查结论是在掩盖真相？',
        actions: [{ actorId: 'player', emote: 'shock' }],
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '证词可以被编造，但气压纸带、煤油液位和钢笔划痕绝不会说谎。先看左桌的「气压纸带与撕裂日志」，再查右桌油压记录！',
        actions: [{ actorId: 'beluga_bingchuan', emote: 'sparkle' }],
        sfxCue: 'chime',
      },
      {
        speakerId: 'otter_ayou',
        speakerName: '阿邮',
        text: '我也把 1998 年海玻璃瓶里的残页摊在右边木架啦！咱们逐条拆穿当年的谎言！',
        actions: [{ actorId: 'otter_ayou', hop: true, emote: 'sparkle' }],
      },
    ],
    npcChatBeats: {
      beluga_bingchuan: [
        {
          speakerId: 'beluga_bingchuan',
          speakerName: '冰川',
          text: '仔细核对 23:38 到 23:40 的每一克煤油与每一道笔锋——破绽就藏在最不起眼的数据里。',
          actions: [{ actorId: 'beluga_bingchuan', emote: 'idea' }],
        },
      ],
      otter_ayou: [
        {
          speakerId: 'otter_ayou',
          speakerName: '阿邮',
          text: '顺着线索往上查，三楼铜轮机械层一定藏着让主光停转十七分钟的罪证！',
          actions: [{ actorId: 'otter_ayou', hop: true, emote: 'sparkle' }],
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
    subtitle: '卡顿百年铜齿 · 配重拉索与雾笛共鸣管',
    ambientHint:
      '巨型黄铜齿轮发出干涩异响！先操作左侧「卡死的青铜配重机括」拉索稳频，再敲响右侧「共鸣海雾音叉」。',
    hasStairsDown: true,
    hasStairsUp: true,
    cast: [
      {
        id: 'beluga_bingchuan',
        name: '冰川',
        roleTitle: '白鲸气象官',
        species: 'beluga_meteorologist',
        x: 344,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'shock',
      },
      {
        id: 'captain_baifan',
        name: '白帆',
        roleTitle: '老海鸥守塔船长',
        species: 'seagull_captain',
        x: 472,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        hiddenInitially: true,
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '踏入三楼铜轮机械层，硕大的黄铜齿盘正艰难顿挫，每一次咬合都发出刺耳的金属摩擦声。',
        stageCue: 'clockwork_chime',
        sfxCue: 'gear',
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '快听这声音——配重主轴内部卡着异物，拉索张力早已失衡，难怪二十八年来每转几圈就会卡顿！',
        actions: [
          { actorId: 'beluga_bingchuan', moveToX: 294, facing: 'left', emote: 'shock' },
          { actorId: 'player', facing: 'right' },
        ],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '只要把青铜配重拉索重新拉到锁定张力、校准三道钟摆棘轮，就能震出卡在齿缝里的元凶！',
        actions: [{ actorId: 'player', emote: 'idea' }],
      },
      {
        speakerId: 'beluga_bingchuan',
        speakerName: '冰川',
        text: '没错！去检查左侧的「卡死的青铜配重机括」，咱们亲手重启这座沉睡二十八年的百年铜轴！',
        actions: [{ actorId: 'beluga_bingchuan', emote: 'sparkle' }],
      },
    ],
    npcChatBeats: {
      beluga_bingchuan: [
        {
          speakerId: 'beluga_bingchuan',
          speakerName: '冰川',
          text: '配重归位与雾笛音叉校定缺一不可——做好这两件事，咱们就能直奔四楼点亮星穹灯台！',
          actions: [{ actorId: 'beluga_bingchuan', emote: 'music' }],
        },
      ],
      captain_baifan: [
        {
          speakerId: 'captain_baifan',
          speakerName: '白帆',
          text: '那枚走私印戒终于重见天日了……谢谢你，小旅人。四楼的菲涅尔主棱镜，正等着你去点亮它。',
          actions: [{ actorId: 'captain_baifan', pose: 'salute', emote: 'heart' }],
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
    subtitle: '全景玻璃穹顶 · 400 公斤水晶主棱镜与归航雾笛',
    ambientHint:
      '风暴已至顶峰！集齐一至三楼全部证物与机械校准后，启动中央「菲涅尔水晶主棱镜」聚光鸣笛，见证全港昭雪！',
    hasStairsDown: true,
    hasStairsUp: false,
    cast: [
      {
        id: 'captain_baifan',
        name: '白帆',
        roleTitle: '老海鸥守塔船长',
        species: 'seagull_captain',
        x: 196,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'otter_ayou',
        name: '阿邮',
        roleTitle: '小海獭邮差',
        species: 'sea_otter_postman',
        x: 412,
        y: 278,
        facing: 'left',
        pose: 'hold_bottle',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'beluga_bingchuan',
        name: '冰川',
        roleTitle: '白鲸气象官',
        species: 'beluga_meteorologist',
        x: 484,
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
        text: '推开顶层铁门，全景玻璃穹顶外狂风卷着银白浓雾呼啸而过，东礁外海隐约闪烁着寻路的微弱船灯！',
        stageCue: 'mist_swirl',
        sfxCue: 'foghorn',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '这就是那座重达 400 公斤的菲涅尔水晶主棱镜……底座黄铜扶手上，竟然还留着二十八年前被磨得发亮的深痕！',
        actions: [{ actorId: 'player', facing: 'right', emote: 'shock' }],
        stageCue: 'warm_hearth',
      },
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '风暴夜里，一位断了左翼的老海鸥船长，曾在这里用十七分钟的血与孤勇托起了整座海湾的生机。',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '靠近中央的「菲涅尔水晶主棱镜」——只要下面三层的查证与铜齿校准都已完备，就立刻三镜聚光、拉响雾笛！',
        actions: [{ actorId: 'player', emote: 'sparkle' }],
      },
    ],
  },
];

// ============================================================================
// Floor 4 Prism Lens Hotspot, Act 4 Pre-Minigame & Act 5 Finale Sequence
// ============================================================================

export const PRISM_LENS_HOTSPOT = {
  id: 'starlight_prism_lens',
  x: 320,
  y: 194,
  w: 112,
  h: 98,
  emoji: '🌟',
  labelReady: '校准菲涅尔三棱镜 · 拉响归航雾笛',
  labelWaiting: '查看菲涅尔水晶主棱镜',
};

export function buildIncompletePrismBeats(
  foundClueIds: string[]
): LighthouseStoryBeat[] {
  const missing = LIGHTHOUSE_CLUES.filter((c) => !foundClueIds.includes(c.id));
  const firstMissing = missing[0];
  const floorHint = firstMissing
    ? `还差 ${missing.length} 处关键查证（建议先前往${firstMissing.floorShortLabel}处理「${firstMissing.label}」）！`
    : '全部查证与校准已就绪，可以立刻启动主棱镜！';

  return [
    {
      speakerId: 'narrator',
      speakerName: '旁白',
      text: '菲涅尔水晶棱镜在狂风中折射出冷冽微光，但三楼配重铜轴或海难物证链尚未全部就位。',
      stageCue: 'mist_swirl',
      sfxCue: 'chime',
    },
    {
      speakerId: 'player',
      speakerName: '我',
      text: `先别急着强行聚光——${floorHint}`,
      actions: [{ actorId: 'player', emote: 'idea' }],
    },
  ];
}

// ACT 4 Pre-Minigame Urgent Storm-Peak Sequence (launches `lighthouse_fresnel`)
export const FRESNEL_PRE_MINIGAME_BEATS: LighthouseStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '呼啸狂风中，白帆、阿邮与冰川顺着旋梯齐聚四楼玻璃穹顶！浓雾最深处，传来「星潮号」焦急的远海汽笛！',
    actions: [
      { actorId: 'captain_baifan', show: true, moveToX: 186, facing: 'right', hop: true, emote: 'shock' },
      { actorId: 'otter_ayou', show: true, moveToX: 416, facing: 'left', hop: true, emote: 'shock' },
      { actorId: 'beluga_bingchuan', show: true, moveToX: 488, facing: 'left', emote: 'idea' },
      { actorId: 'player', moveToX: 262, facing: 'right', emote: 'idea' },
    ],
    stageCue: 'harmonic_wave',
    sfxCue: 'foghorn',
  },
  {
    speakerId: 'beluga_bingchuan',
    speakerName: '冰川',
    text: '台风眼正掠过东礁！三楼铜齿已满功率运转，但必须立刻手动调节三枚菲涅尔水晶棱镜，把光束精准汇焦在「星潮号」船首！',
    actions: [{ actorId: 'beluga_bingchuan', pose: 'hold_fork', emote: 'sparkle' }],
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '三镜聚光之后，紧接着拉响黄铜雾笛——「短 · 短 · 长」！那是 1998 年我与整片海湾立下的平安归航信号！',
    actions: [{ actorId: 'captain_baifan', pose: 'salute', emote: 'sparkle' }],
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '交给我来操作！三棱镜聚光、黄铜雾笛待命——今晚，让星光劈开二十八年浓雾！',
    actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
    sfxCue: 'chime',
  },
];

// ACT 5 · 迟来二十八年的全港鸣笛昭雪 (14 Soaring, Tear-Jerking Climax Beats!)
export const LIGHTHOUSE_FINALE_BEATS: LighthouseStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '唰——！！三道菲涅尔水晶光束轰然合拢，化作炽烈磅礴的金色光柱，一举劈开笼罩海岬二十八年的银白浓雾！',
    actions: [
      { actorId: 'captain_baifan', show: true, moveToX: 186, facing: 'right', emote: 'sparkle' },
      { actorId: 'otter_ayou', show: true, moveToX: 416, facing: 'left', emote: 'sparkle' },
      { actorId: 'beluga_bingchuan', show: true, moveToX: 488, facing: 'left', emote: 'music' },
      { actorId: 'player', moveToX: 262, facing: 'right', hop: true, emote: 'sparkle' },
    ],
    stageCue: 'starlight_symphony',
    sfxCue: 'symphony',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '呜——呜——呜————！「短 · 短 · 长」归航雾笛声如惊雷滚过十里海面，金色星尘在玻璃穹顶下漫天飞舞！',
    stageCue: 'starlight_symphony',
    sfxCue: 'foghorn',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '快看雾海外面！！「星潮号」精准避开东礁驶进主航道了——而且整个海滨湾的船只都亮起了灯火！',
    actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
    stageCue: 'starlight_symphony',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '呜————！呜————！呜————！刹那间，海滨港内外数十艘邮轮、渔船与巡逻艇同时拉响汽笛，震彻整片夜空！',
    stageCue: 'starlight_symphony',
    sfxCue: 'symphony',
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '这……这全港齐鸣的致敬礼笛，是在回应星光灯塔吗？二十八年了，我以为海湾早就忘了这座老塔……',
    actions: [{ actorId: 'captain_baifan', moveToX: 212, facing: 'right', emote: 'shock' }],
    stageCue: 'starlight_symphony',
  },
  {
    speakerId: 'otter_ayou',
    speakerName: '阿邮',
    text: '谁也没有忘记您，白帆前辈！！快看我刚才从港口急件袋里取出的防水邮包——它是 1998 年「星潮号」留给灯塔的封存件！',
    actions: [
      { actorId: 'otter_ayou', moveToX: 394, facing: 'left', pose: 'hold_bottle', hop: true, emote: 'heart' },
    ],
    stageCue: 'starlight_symphony',
    sfxCue: 'paper',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '阿邮颤抖着启开防水油布封口，数十封盖着「1998 · 星潮号全体旅客」邮戳的泛黄感谢信，如雪片般摊满掌心！',
    stageCue: 'starlight_symphony',
    sfxCue: 'chime',
  },
  {
    speakerId: 'otter_ayou',
    speakerName: '阿邮',
    text: '您听听第一封信：「致那位在风暴夜失明十七分钟后、仍拼死点亮归途的负伤守塔人：全船 148 名旅客平安抵港，此生铭记！」',
    actions: [{ actorId: 'otter_ayou', hop: true, emote: 'sparkle' }],
    stageCue: 'starlight_symphony',
  },
  {
    speakerId: 'otter_ayou',
    speakerName: '阿邮',
    text: '还有这封、这一整沓全都是！「我们远远望见穹顶里有道带血的翅膀在徒手推动铜镜——是您用双翼撑住了整片海的光！」',
    actions: [{ actorId: 'otter_ayou', pose: 'wave', emote: 'heart' }],
    stageCue: 'starlight_symphony',
    sfxCue: 'chime',
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '……原来那一晚，真的有人看见了。原来他们一直知道，星光灯塔从来没有抛下过任何一艘船……',
    actions: [{ actorId: 'captain_baifan', pose: 'salute', emote: 'sweat' }],
    stageCue: 'starlight_symphony',
  },
  {
    speakerId: 'beluga_bingchuan',
    speakerName: '冰川',
    text: '白帆船长，请昂首站直！焦痕密电、90% 油压与重机油撕裂日志、以及齿缝里的黑潮帮走私印戒——物证链已铁案如山！',
    actions: [
      { actorId: 'beluga_bingchuan', moveToX: 468, facing: 'left', pose: 'hold_fork', emote: 'sparkle' },
    ],
    stageCue: 'starlight_symphony',
    sfxCue: 'chime',
  },
  {
    speakerId: 'beluga_bingchuan',
    speakerName: '冰川',
    text: '我以海洋联邦海事与气象调查官的名义起誓：明晨第一道电波，全联邦将刊发正式平反公报，彻查走私余党，为您补授「金翼守夜勋章」！',
    actions: [{ actorId: 'beluga_bingchuan', pose: 'salute', hop: true, emote: 'sparkle' }],
    stageCue: 'starlight_symphony',
    sfxCue: 'symphony',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '迟来二十八年的公道，终于在今夜随塔光一起照亮全港。白帆船长，您不是失职的罪人——您是东海最了不起的守夜英雄！',
    actions: [{ actorId: 'player', hop: true, emote: 'heart' }],
    stageCue: 'starlight_symphony',
  },
  {
    speakerId: 'captain_baifan',
    speakerName: '白帆',
    text: '哈哈……好、真好啊！二十八年的心雾终于散尽了！走，下楼喝我煮得最烫的一锅红糖姜茶——敬星光，敬归航，敬永不迟到的真相！',
    actions: [
      { actorId: 'captain_baifan', pose: 'wave', hop: true, emote: 'heart' },
      { actorId: 'otter_ayou', pose: 'wave', hop: true, emote: 'sparkle' },
      { actorId: 'beluga_bingchuan', pose: 'salute', emote: 'music' },
    ],
    stageCue: 'starlight_symphony',
    sfxCue: 'symphony',
  },
];

export const LIGHTHOUSE_ENDING_META: LighthouseEndingMeta = {
  title: '✨ 终幕 · 迟来二十八年的全港昭雪',
  subtitle: '金光撕裂 1998 浓雾 · 黑潮帮阴谋伏法 · 老守塔人白帆重获金翼荣耀',
  badge: '金翼守夜昭雪者',
  emoji: '🗼',
  firstClearCoins: LIGHTHOUSE_FIRST_CLEAR_COINS,
  epilogue: [
    '三枚菲涅尔水晶棱镜汇成的磅礴金光穿透二十八年海雾，与「短 · 短 · 长」归航雾笛汇成响彻东海的礼赞，海滨湾数十艘航船同时鸣笛向星光灯塔致敬。',
    '1998 年焦痕港务密电、90% 油压与重机油撕裂日志、以及从百年铜齿中震落的黑潮帮走私印戒构成了无懈可击的铁证链。次日清晨，海洋联邦向全港颁布正式平反公报，彻查走私旧案，并追授老海鸥船长白帆最高荣誉「金翼守夜勋章」。',
    '一楼铸铁铜炉旁，红糖姜茶正冒着滚烫的白汽，阿邮将数十封 1998 年「星潮号」旅客感谢信装裱成册挂在墙上。白帆舒展羽翼，在崭新的值班簿首页写下：「1998 年那一夜的十七分钟从未熄灭——雾散天明，清白归港。」',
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
