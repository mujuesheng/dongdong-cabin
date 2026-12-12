/**
 * 《404 午夜动物园 · 守则怪谈漫游》
 * High-IQ 5-Act Psychological Rule-Mystery Conspiracy Thriller Script & Save Persistence
 *
 * Design principles:
 * - Dual-faction rule conspiracy: Board Erasure Rules (黑红印刷体) vs. Keeper Truth Notes (蓝墨批注).
 * - Zero SAN meter, zero HP/combat, zero failure, zero gore — pure gripping suspense & revelation.
 * - Strictly spoiler-free lobby & cast bios; 2 bespoke tactile mini-games (`zoo_whale_sonar`, `zoo_uv_keypad`)
 *   woven directly into Acts 3 and 4 leading to the cathartic Act 5 Sky-Projection Dawn Finale.
 */

import type { StoryActorPose, StoryEmoteId } from './storyTheaterTypes';

export type ZooZoneId =
  | 'gate_plaza'
  | 'rabbit_deer_lane'
  | 'whale_aquarium'
  | 'lion_statue_square'
  | 'staff_archive';

export type ZooActorSpecies =
  | 'sloth_clerk'
  | 'sika_deer'
  | 'dolphin_keeper'
  | 'white_lion'
  | 'owl_director';

export type ZooStageCue =
  | 'none'
  | 'neon_flicker'
  | 'clover_breeze'
  | 'whale_pulse'
  | 'moon_chime'
  | 'projector_beam'
  | 'dawn_opening';

export type ZooSfxCue = 'click' | 'paper' | 'chime' | 'door' | 'sparkle' | 'dawn';

export type ZooRuleVerdict = 'half_true' | 'tampered' | 'verified' | 'secret_key' | 'truth_file';

export type ZooMinigameId = 'zoo_whale_sonar' | 'zoo_uv_keypad';

export interface ZooCastDef {
  id: string;
  name: string;
  roleTitle: string;
  species: ZooActorSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  outfitColor?: string;
  hiddenInitially?: boolean;
}

export interface ZooBeatAction {
  actorId: string; // 'player' or a cast id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface ZooStoryBeat {
  speakerId: string; // 'player' | cast id | 'narrator'
  speakerName: string; // For 'player', UI substitutes character nickname
  text: string; // Concise dramatic Chinese lines for crisp floating speech bubbles
  actions?: ZooBeatAction[];
  stageCue?: ZooStageCue;
  sfxCue?: ZooSfxCue;
}

export interface ZooHotspotDef {
  id: string;
  kind: 'clue' | 'staff';
  x: number; // Center X in 640x360 logical coords
  y: number; // Center Y
  w: number;
  h: number;
  emoji: string;
  label: string;
  shortHint: string;
  /** Core rule-clue ID (1..6) unlocked upon inspection or mini-game completion */
  clueId?: string;
  /** Staff testimony ID unlocked when talking to cast member */
  testimonyId?: string;
  /** Optional bespoke tactile mini-game launched right after `beats` finish */
  minigameId?: ZooMinigameId;
  /** Dramatic reveal sequence played immediately after `minigameId` completes */
  postMinigameBeats?: ZooStoryBeat[];
  beats: ZooStoryBeat[];
}

export interface ZooGateExit {
  side: 'left' | 'right';
  targetZone: ZooZoneId;
  label: string;
  requiresStaffUnlock?: boolean;
}

export interface ZooZoneDef {
  id: ZooZoneId;
  zoneTag: string;
  name: string;
  fullTitle: string;
  subtitle: string;
  ambientHint: string;
  isDark: boolean;
  lockedUntilFiveClues?: boolean;
  defaultSpawnX: number;
  cast: ZooCastDef[];
  hotspots: ZooHotspotDef[];
  exits: ZooGateExit[];
}

export interface ZooClueRecord {
  id: string;
  index: number; // 1..6
  zoneId: ZooZoneId;
  zoneLabel: string;
  emoji: string;
  title: string;
  verdict: ZooRuleVerdict;
  verdictLabel: string;
  ruleQuote: string;
  summary: string;
  deductionNote: string;
}

export interface ZooStaffRecord {
  id: string;
  actorId: string;
  name: string;
  role: string;
  zoneLabel: string;
  species: ZooActorSpecies;
  bio: string; // Strictly spoiler-free!
  testimony: string; // Unlocked when speaking to them in their zone
}

export interface ZooChapterDef {
  act: 1 | 2 | 3 | 4 | 5;
  badge: string;
  title: string;
  targetZone: ZooZoneId;
  nextStepCue: string;
}

export interface MidnightZooSave {
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredClues: string[];
  collectedTestimonies: string[];
  clearCount: number;
}

// ============================================================================
// Save Persistence (localStorage: dongdong_midnight_zoo_v1)
// ============================================================================

const MIDNIGHT_ZOO_SAVE_KEY = 'dongdong_midnight_zoo_v1';

export const DEFAULT_MIDNIGHT_ZOO_SAVE: MidnightZooSave = {
  cleared: false,
  rewardClaimed: false,
  discoveredClues: [],
  collectedTestimonies: [],
  clearCount: 0,
};

export function loadMidnightZooSave(): MidnightZooSave {
  try {
    const raw = localStorage.getItem(MIDNIGHT_ZOO_SAVE_KEY);
    if (!raw) {
      return { ...DEFAULT_MIDNIGHT_ZOO_SAVE, discoveredClues: [], collectedTestimonies: [] };
    }
    const parsed = JSON.parse(raw) as Partial<MidnightZooSave> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_MIDNIGHT_ZOO_SAVE, discoveredClues: [], collectedTestimonies: [] };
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
    return { ...DEFAULT_MIDNIGHT_ZOO_SAVE, discoveredClues: [], collectedTestimonies: [] };
  }
}

export function saveMidnightZooSave(next: MidnightZooSave): MidnightZooSave {
  try {
    localStorage.setItem(MIDNIGHT_ZOO_SAVE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('dongdong:midnight-zoo-changed'));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function isMidnightZooCleared(): boolean {
  return loadMidnightZooSave().cleared;
}

export function recordMidnightZooClue(clueId: string): MidnightZooSave {
  const cur = loadMidnightZooSave();
  if (cur.discoveredClues.includes(clueId)) return cur;
  return saveMidnightZooSave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
}

export function recordMidnightZooTestimony(testimonyId: string): MidnightZooSave {
  const cur = loadMidnightZooSave();
  if (cur.collectedTestimonies.includes(testimonyId)) return cur;
  return saveMidnightZooSave({
    ...cur,
    collectedTestimonies: [...cur.collectedTestimonies, testimonyId],
  });
}

export function recordMidnightZooClear(): {
  save: MidnightZooSave;
  isFirstClear: boolean;
} {
  const cur = loadMidnightZooSave();
  const isFirstClear = !cur.rewardClaimed;
  const next = saveMidnightZooSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredClues: ZOO_CLUES.map((c) => c.id),
    clearCount: cur.clearCount + 1,
  });
  return { save: next, isFirstClear };
}

// ============================================================================
// 5-Act Psychological Thriller Chapter Definitions
// ============================================================================

export const ZOO_CHAPTERS: ZooChapterDef[] = [
  {
    act: 1,
    badge: '第 1/5 幕 · 00:04矛盾守则',
    title: '零点零四分的矛盾守则',
    targetZone: 'gate_plaza',
    nextStepCue: '在一区检票大厅查验《游客守则告示牌》，识破黑红印刷体与蓝墨批注的剧烈矛盾！',
  },
  {
    act: 2,
    badge: '第 2/5 幕 · 兔鹿林荫密徽',
    title: '兔鹿林荫与涂改真相',
    targetZone: 'rabbit_deer_lane',
    nextStepCue: '前往「二区 · 兔鹿林荫小径」，勘察被涂黑的地图并寻回首席馆长的银松果徽章！',
  },
  {
    act: 3,
    badge: '第 3/5 幕 · 蓝鲸声呐解封',
    title: '禁忌鲸鱼馆的黑匣子真相',
    targetZone: 'whale_aquarium',
    nextStepCue: '潜入「三区 · 幽蓝鲸鱼水族馆」，调谐深海全息声呐控制台，解封七年前的黑匣子录像！',
  },
  {
    act: 4,
    badge: '第 4/5 幕 · 紫外线验真破锁',
    title: '撕破黑墨谎言与白狮觉醒',
    targetZone: 'lion_statue_square',
    nextStepCue: '前往「四区 · 白狮石雕广场」，用紫外光验真涂黑守则并拨开 0404 青铜密码锁！',
  },
  {
    act: 5,
    badge: '第 5/5 幕 · 档案室天幕破雾',
    title: '园长档案室天幕投影与破雾黎明',
    targetZone: 'staff_archive',
    nextStepCue: '步入「五区 · 园长档案室」，会合猫头鹰老园长夜鸮并启动黄铜天幕放映机，终结七年迷雾！',
  },
];

export function getActiveZooChapter(discoveredClues: string[]): ZooChapterDef {
  if (discoveredClues.includes('lion_pedestal_note')) {
    return ZOO_CHAPTERS[4];
  }
  if (discoveredClues.includes('aquarium_log')) {
    return ZOO_CHAPTERS[3];
  }
  if (
    discoveredClues.includes('altered_zoo_map') &&
    discoveredClues.includes('pinecone_badge')
  ) {
    return ZOO_CHAPTERS[2];
  }
  if (discoveredClues.includes('visitor_rules_board')) {
    return ZOO_CHAPTERS[1];
  }
  return ZOO_CHAPTERS[0];
}

// ============================================================================
// Spoiler-Free Lobby Metadata & Cast Roster
// ============================================================================

export const ZOO_LOBBY_META = {
  title: '404 午夜动物园 · 守则怪谈漫游',
  subtitle: '五幕高能心理规则悬疑剧场 · 双实感互动机关',
  premise:
    '七年前，在一份语焉不详的「水族馆安全事故」官方通报后，滨海野生动物保护园一夜之间从所有城市地图上彻底消失。此后每逢午夜零点零四分，锈迹斑斑的 404 铁门总会在海雾中诡异浮现——检票口张贴着两套彼此撕咬、针锋相对的《游客守则》：黑红印刷体严令你无视一切深海鸣响，页边却藏着颤抖的蓝墨手写警告。踏入迷雾笼罩的五座园区，拆解谎言守则，撬开被封死七年的 00:04 谜案。',
  tags: ['五幕规则怪谈悬疑', '声呐共振 + 紫外验真锁', '零剧透高能反转', '首通 +200 🍯'],
  firstClearReward: 200,
};

export const OUTER_ZOO_CLUE_IDS = [
  'visitor_rules_board',
  'altered_zoo_map',
  'pinecone_badge',
  'aquarium_log',
  'lion_pedestal_note',
] as const;

export const ZOO_CLUES: ZooClueRecord[] = [
  {
    id: 'visitor_rules_board',
    index: 1,
    zoneId: 'gate_plaza',
    zoneLabel: '一区 · 午夜检票大厅',
    emoji: '📋',
    title: '双重笔迹守则告示牌',
    verdict: 'half_true',
    verdictLabel: '⚠️ 阵营矛盾守则',
    ruleQuote:
      '黑红印刷：「第1条：本园绝无蓝鲸水族馆，请无视一切地底声呐。」｜蓝墨页边：「别信黑印字！石板下的震动是求救黑匣子！」',
    summary:
      '检票口的旧告示牌被暴力涂改，三区「蓝鲸水族馆」惨遭黑记号笔斜杠划毁，但字缝里夹着饲养员拼死留下的蓝墨反驳批注。',
    deductionNote:
      '守则并非出自一人之手！地底传来的规律低频声呐证明：三区不仅真实存在，更藏着某股势力极力掩盖的致命真相。',
  },
  {
    id: 'altered_zoo_map',
    index: 2,
    zoneId: 'rabbit_deer_lane',
    zoneLabel: '二区 · 兔鹿林荫小径',
    emoji: '🗺️',
    title: '被黑漆涂毁的园区地图',
    verdict: 'tampered',
    verdictLabel: '❌ 董事会抹除伪证',
    ruleQuote:
      '黑印覆盖：「本园因安全塌方永久注销，严禁查阅原三区导览图。」｜蓝墨注脚：「黑红字=董事会抹除守则；蓝墨字=饲养员真相笔记。」',
    summary:
      '林荫道木牌上的三区坐标被厚重黑漆抹去，梅花鹿铃铛低声揭示了「董事会抹除守则」与「饲养员真相笔记」两派暗战的内幕。',
    deductionNote:
      '官方通报与黑漆涂改如出一辙——七年前根本不是普通停业，而是有人刻意从地图与记忆中抹杀整座保护园！',
  },
  {
    id: 'pinecone_badge',
    index: 3,
    zoneId: 'rabbit_deer_lane',
    zoneLabel: '二区 · 兔鹿林荫小径',
    emoji: '🌲',
    title: '首席馆长的银松果密徽',
    verdict: 'verified',
    verdictLabel: '✅ 饲养员核心信物',
    ruleQuote:
      '「背面钢印：滨海保护园 · 首席水族馆长 04 号权限徽章——可强制唤醒三区观景台深海黑匣子。」',
    summary:
      '用防水胶带紧贴在涂毁地图背面的银色松果胸针，曾属于七年前台风夜死守鲸鱼馆的首席水族馆长。',
    deductionNote:
      '难怪黑印守则严禁游客信任蓝松果标志——因为这枚银松果正是重启鲸鱼馆加密黑匣子的唯一物理密钥！',
  },
  {
    id: 'aquarium_log',
    index: 4,
    zoneId: 'whale_aquarium',
    zoneLabel: '三区 · 幽蓝鲸鱼水族馆',
    emoji: '🐋',
    title: '蓝鲸声呐黑匣子录像',
    verdict: 'verified',
    verdictLabel: '🎬 铁证反转 #1',
    ruleQuote:
      '「全息黑匣子回放 · 00:04：主电网正常，地产财团买通空壳董事会，趁台风夜蓄意切断鲸鱼穹顶备用电源！」',
    summary:
      '通过声呐共振唤醒星光蓝鲸遗留的金色波形后，龟裂观景台重放了七年前台风夜的绝密监控，彻底击碎「安全事故」谎言。',
    deductionNote:
      '真相触目惊心：财团先掏空生态保育信托，再蓄意断电制造关园借口以低价吞并绝版海景地，并将举证饲养员全部拉黑封口！',
  },
  {
    id: 'lion_pedestal_note',
    index: 5,
    zoneId: 'lion_statue_square',
    zoneLabel: '四区 · 白狮石雕广场',
    emoji: '🦁',
    title: '紫光验真原件与 0404 门禁',
    verdict: 'secret_key',
    verdictLabel: '🔑 伪守则击碎',
    ruleQuote:
      '「紫外显影真言：档案室密码从未销毁——建园纪念日 0-4-0-4；黑墨覆盖的印刷守则系董事会事后篡改伪造。」',
    summary:
      '紫外光束穿透黑漆涂抹层，当场揭露董事会篡改原版守则的铁证；四枚青铜滚轮定格 0404，令死守七年的白狮队长白鬃彻底觉醒。',
    deductionNote:
      '白鬃含泪敬礼并推开了五区铁门！最后一步，进入园长档案室取出未经篡改的台风总账与断电日志！',
  },
  {
    id: 'midnight_projector_reel',
    index: 6,
    zoneId: 'staff_archive',
    zoneLabel: '五区 · 园长档案室',
    emoji: '📽️',
    title: '台风原始总账与天幕胶片',
    verdict: 'truth_file',
    verdictLabel: '🌅 终极铁证',
    ruleQuote:
      '「滨海野生动物保护园原始财务总账 + 备用发电机远程拉闸日志 + 蓝鲸黑匣子母带——全城天幕公映！」',
    summary:
      '猫头鹰老园长夜鸮在 00:04 时间褶皱中死守七年的完整证据链，经黄铜全息放映机投向整片滨海夜空。',
    deductionNote:
      '铁证如山，七年认知迷雾彻底崩碎！滨海野生动物保护园在金色晨曦中洗刷冤屈、重返城市版图！',
  },
];

export const ZOO_STAFF_RECORDS: ZooStaffRecord[] = [
  {
    id: 'testimony_manpai',
    actorId: 'manpai',
    name: '慢拍',
    role: '树懒检票员',
    zoneLabel: '一区 · 午夜检票大厅',
    species: 'sloth_clerk',
    bio: '蜷缩在 404 霓虹检票亭阴影里的老检票员，动作迟缓却眼神惊惶，攥着一叠被黑笔划烂的旧折页。',
    testimony:
      '「七年前天还没亮，他们就用浆糊把『安全事故』封条糊死了铁门……我只来得及在折页夹层里偷偷塞进蓝墨警告。」',
  },
  {
    id: 'testimony_lingdang',
    actorId: 'lingdang',
    name: '铃铛',
    role: '梅花鹿巡林员',
    zoneLabel: '二区 · 兔鹿林荫小径',
    species: 'sika_deer',
    bio: '藏身月光三叶草林荫的机敏梅花鹿，脖颈铜铃被布条紧紧缠住以防出声，时刻警惕着广场方向的巡逻脚步。',
    testimony:
      '「黑红印刷字是董事会用来抹杀记忆的刀，蓝墨水才是我们留给外界的火种——千万别让白狮看见你手里的银松果！」',
  },
  {
    id: 'testimony_weilan',
    actorId: 'weilan',
    name: '蔚蓝',
    role: '海豚水族馆员',
    zoneLabel: '三区 · 幽蓝鲸鱼水族馆',
    species: 'dolphin_keeper',
    bio: '在地图上「不存在」的鲸鱼馆里独自值守的海豚馆员，身着浸透海雾的深蓝防水服，守着一台裂纹密布的声呐控制台。',
    testimony:
      '「那晚我们拼死保住了池里所有生命，却保不住保护园的名字……唯有蓝鲸的声呐黑匣子，把拉闸的黑手拍得清清楚楚。」',
  },
  {
    id: 'testimony_baizong',
    actorId: 'baizong',
    name: '白鬃',
    role: '前安保队长白狮',
    zoneLabel: '四区 · 白狮石雕广场',
    species: 'white_lion',
    bio: '高大肃穆的雪白雄狮，曾任园区首席安保队长。七年来寸步不离档案室铁门，只凭手中那份印刷守则执法。',
    testimony:
      '「我用七年忠诚守护了一道彻头彻尾的伪令……今天起，我替所有被抹黑的兄弟，把这座铁门亲手推开！」',
  },
  {
    id: 'testimony_yexiao',
    actorId: 'yexiao',
    name: '夜鸮',
    role: '猫头鹰老园长',
    zoneLabel: '五区 · 园长档案室',
    species: 'owl_director',
    bio: '戴着裂纹金丝眼镜的沉静猫头鹰老园长，自七年前那场暴雨停电夜起，便再没有人见过他离开档案室半步。',
    testimony:
      '「我自愿留在零点零四分的时间褶皱里，不是为了躲避黑夜，而是为了等一个敢撕破假守则的见证者，一起点亮天幕！」',
  },
];

// ============================================================================
// Act 1 Opening Sequence (Played on Entering Gate Plaza — 5 Eerie Beats)
// ============================================================================

export const ZOO_INTRO_BEATS: ZooStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '零点零四分，刺骨海雾骤然裂开——七年前从城市地图上彻底消失的滨海保护园，竟亮起了惨白的「404」霓虹铁门。',
    stageCue: 'neon_flicker',
    sfxCue: 'chime',
  },
  {
    speakerId: 'manpai',
    speakerName: '慢拍',
    text: '咔……嚓……你、你居然能穿过迷雾看见检票口？！快拿好这份折页，动作小点，别惊动广场那边的巡逻……',
    actions: [
      { actorId: 'manpai', facing: 'left', pose: 'hold_envelope', emote: 'sweat' },
      { actorId: 'player', facing: 'right' },
    ],
    stageCue: 'neon_flicker',
    sfxCue: 'paper',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '这份游客折页不对劲……「三区：蓝鲸水族馆」被人用粗黑记号笔狠狠划烂了！可脚下的石板正在发颤！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
  },
  {
    speakerId: 'manpai',
    speakerName: '慢拍',
    text: '嘘！别大声念那个名字……黑印《守则》第一条命令我们：本园绝无鲸鱼馆，若听见深海声呐，必须立刻无视！',
    actions: [{ actorId: 'manpai', moveToX: 406, facing: 'left', emote: 'shock' }],
    sfxCue: 'click',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '低沉的次声波正一声接一声从地底撞击鞋底……先去检票口的《游客守则告示牌》看个究竟！',
    actions: [{ actorId: 'player', facing: 'right' }],
    stageCue: 'neon_flicker',
  },
];

// ============================================================================
// Legacy Fallback Unlock Sequence (If somehow unlocked outside minigame flow)
// ============================================================================

export const STAFF_ARCHIVE_UNLOCK_BEATS: ZooStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '伴随着 0404 青铜锁芯清脆弹开，白狮广场右侧封死七年的「五区 · 园长档案室」铁门缓缓洞开！',
    stageCue: 'moon_chime',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '黑匣子录像与紫光验真原件全都齐备——立刻步入园长档案室，会合猫头鹰老园长夜鸮！',
    actions: [{ actorId: 'player', hop: true }],
  },
];

// ============================================================================
// 5 Interconnected Zones (Acts 1 -> 5, 50+ Rich Psychological Thriller Beats)
// ============================================================================

export const ZOO_ZONES: Record<ZooZoneId, ZooZoneDef> = {
  // --------------------------------------------------------------------------
  // ACT 1 · 零点零四分的矛盾守则 (Gate Plaza)
  // --------------------------------------------------------------------------
  gate_plaza: {
    id: 'gate_plaza',
    zoneTag: '一区',
    name: '午夜检票大厅',
    fullTitle: '一区 · 午夜检票大厅',
    subtitle: '00:04 · 渗雾铁门、惨白 404 霓虹与矛盾告示牌',
    ambientHint:
      '石板下传来规律的深海次声震动。查验《游客守则告示牌》并向树懒慢拍打探七年前的异常，再向右步入林荫小径。',
    isDark: true,
    defaultSpawnX: 148,
    cast: [
      {
        id: 'manpai',
        name: '慢拍',
        roleTitle: '树懒检票员',
        species: 'sloth_clerk',
        x: 422,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
        outfitColor: '#1e3a5f',
      },
    ],
    hotspots: [
      {
        id: 'hs_visitor_rules_board',
        kind: 'clue',
        x: 276,
        y: 196,
        w: 84,
        h: 76,
        emoji: '📋',
        label: '矛盾守则告示牌',
        shortHint: '查验检票口被暴力划毁的《游客守则》与页边蓝墨批注',
        clueId: 'visitor_rules_board',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '黑红印刷的第一条写得森冷强硬：「本园绝无蓝鲸水族馆；一切地底低频声呐皆为幻觉，严禁靠近三区！」',
            actions: [{ actorId: 'player', facing: 'right' }],
            stageCue: 'neon_flicker',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '等等——折页夹角和告示牌底沿，竟用蓝墨水颤抖地写着另一行字：「别信黑印字！声呐是黑匣子在求救！」',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'manpai',
            speakerName: '慢拍',
            text: '你果然看出来了……这根本不是一套守则。七年前「水族馆事故」通报贴上铁门那晚，印刷体就强行覆盖了园区。',
            actions: [{ actorId: 'manpai', moveToX: 390, facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '如果是真的安全事故，为什么要把整个三区从折页上暴力涂黑，还下令禁止任何人听地底的声呐？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'manpai',
            speakerName: '慢拍',
            text: '因为那晚根本不是……嘘！有人在四区巡逻！快往右去二区林荫道找梅花鹿铃铛，她藏着没被销毁的物证！',
            actions: [{ actorId: 'manpai', pose: 'wave', emote: 'sweat' }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '脚底的深海低频震动又清晰了一分……两套针锋相对的守则背后，必定埋着七年前的惊天隐情！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
        ],
      },
      {
        id: 'hs_talk_manpai',
        kind: 'staff',
        x: 422,
        y: 224,
        w: 64,
        h: 76,
        emoji: '💬',
        label: '询问 · 慢拍',
        shortHint: '低声向神色紧张的树懒检票员慢拍打听七年前的 00:04',
        testimonyId: 'testimony_manpai',
        beats: [
          {
            speakerId: 'manpai',
            speakerName: '慢拍',
            text: '七年前那个台风夜，我正好值午夜班……零点零四分，整座海湾的探照灯突然全灭了，连应急灯都没亮。',
            actions: [{ actorId: 'manpai', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '应急发电机不是会自动接管吗？为什么官方报告说水族馆突发老化崩溃，连夜永久注销了保护园？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'manpai',
            speakerName: '慢拍',
            text: '天还没亮，穿西装的人就封了大门，把园区编号改成了「404」——意为查无此园。敢开口辩解的同事全失踪了工作。',
            actions: [{ actorId: 'manpai', emote: 'heartbreak' }],
          },
          {
            speakerId: 'manpai',
            speakerName: '慢拍',
            text: '快去二区找铃铛吧……记住，看见蓝墨水留下的记号，就顺着它走；看见黑红印刷禁令，就一定要多留个心眼！',
            actions: [{ actorId: 'manpai', pose: 'hold_envelope', emote: 'idea' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [{ side: 'right', targetZone: 'rabbit_deer_lane', label: '兔鹿林荫小径' }],
  },

  // --------------------------------------------------------------------------
  // ACT 2 · 兔鹿林荫与涂改真相 (Rabbit & Deer Lane)
  // --------------------------------------------------------------------------
  rabbit_deer_lane: {
    id: 'rabbit_deer_lane',
    zoneTag: '二区',
    name: '兔鹿林荫小径',
    fullTitle: '二区 · 兔鹿林荫小径',
    subtitle: '00:12 · 黑漆涂毁的导览图与失落的银松果密徽',
    ambientHint:
      '梅花鹿铃铛在林荫暗影中焦急张望。勘察被黑漆涂毁的地图牌，并在其背后与草坡间寻出首席馆长的银松果徽章！',
    isDark: true,
    defaultSpawnX: 98,
    cast: [
      {
        id: 'lingdang',
        name: '铃铛',
        roleTitle: '梅花鹿巡林员',
        species: 'sika_deer',
        x: 468,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
        outfitColor: '#0284c7',
      },
    ],
    hotspots: [
      {
        id: 'hs_altered_zoo_map',
        kind: 'clue',
        x: 204,
        y: 196,
        w: 80,
        h: 76,
        emoji: '🗺️',
        label: '被涂毁的园区地图',
        shortHint: '勘察被厚重黑漆涂抹三区坐标的木牌地图与蓝墨暗记',
        clueId: 'altered_zoo_map',
        beats: [
          {
            speakerId: 'lingdang',
            speakerName: '铃铛',
            text: '嘘——快蹲低身子！终于有能穿过迷雾的外乡人走到二区了……听我说，园区守则根本不是同一个人写的！',
            actions: [
              { actorId: 'lingdang', moveToX: 416, facing: 'left', emote: 'shock' },
              { actorId: 'player', facing: 'right' },
            ],
            stageCue: 'clover_breeze',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '我猜中了！这块地图牌上，三区「蓝鲸水族馆」被人用黑漆涂死，旁边却留着极细的蓝墨箭头指向右侧！',
            actions: [{ actorId: 'player', hop: true }],
          },
          {
            speakerId: 'lingdang',
            speakerName: '铃铛',
            text: '所有黑红印刷体都是「董事会抹除守则」——他们要彻底洗掉七年前那晚的记忆，把保护园变成一场虚无怪谈！',
            actions: [{ actorId: 'lingdang', facing: 'left', emote: 'anger' }],
          },
          {
            speakerId: 'lingdang',
            speakerName: '铃铛',
            text: '而页边那些颤抖的蓝墨笔迹，是我们这群幸存饲养员写下的「真相笔记」——只为引导一个外乡人找到埋藏的铁证！',
            actions: [{ actorId: 'lingdang', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '等一下……这块被涂毁的地图木牌后面，贴着一道翘起的防水胶带，草坡边似乎有什么银色金属在反光！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'lingdang',
            speakerName: '铃铛',
            text: '那就是我拼死藏起来的钥匙！快去把木牌后跌落的「银松果徽章」取出来，那是打开三区黑匣子的唯一凭证！',
            actions: [{ actorId: 'lingdang', pose: 'wave', emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'hs_pinecone_badge',
        kind: 'clue',
        x: 344,
        y: 244,
        w: 72,
        h: 58,
        emoji: '🌲',
        label: '银松果权限徽章',
        shortHint: '取下胶带封存并藏在地图背后与三叶草间的首席馆长银松果徽章',
        clueId: 'pinecone_badge',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '撕开防水胶带——这是一枚沉甸甸的银色松果徽章！背面刻着钢印：「滨海保护园 · 首席水族馆长 04 号权限」。',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'clover_breeze',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'lingdang',
            speakerName: '铃铛',
            text: '太好了，磁条还完好无损！七年前台风断电那一晚，首席馆长就是把它塞进我手里，让我藏在涂改地图背面！',
            actions: [{ actorId: 'lingdang', moveToX: 406, facing: 'left', emote: 'sparkle', hop: true }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '怪不得黑印守则咬死「绝不可相信蓝松果徽章」——董事会怕的就是这枚能调出三区底层监控的最高权限徽章！',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'lingdang',
            speakerName: '铃铛',
            text: '拿着它向右闯进「不存在的三区」吧！海豚馆员蔚蓝一直守着裂开的观景控制台，只有这枚徽章能启动声呐解锁！',
            actions: [{ actorId: 'lingdang', pose: 'wave', emote: 'idea' }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '银松果徽章收妥！地底的蓝鲸声呐越来越响了——下一站，直奔三区幽蓝鲸鱼水族馆！',
            actions: [{ actorId: 'player', hop: true }],
          },
        ],
      },
      {
        id: 'hs_talk_lingdang',
        kind: 'staff',
        x: 468,
        y: 224,
        w: 62,
        h: 76,
        emoji: '💬',
        label: '询问 · 铃铛',
        shortHint: '向神色警惕的梅花鹿铃铛打听两派守则与被黑名单封口的内幕',
        testimonyId: 'testimony_lingdang',
        beats: [
          {
            speakerId: 'lingdang',
            speakerName: '铃铛',
            text: '别奇怪我把铜铃缠住了……四区的白狮白鬃耳力极好，他至今死守着董事会的印刷守则，以为我们在破坏园区规矩。',
            actions: [{ actorId: 'lingdang', facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '白鬃也是当年的保护园职员吗？为什么他反而帮着董事会守住秘密？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'lingdang',
            speakerName: '铃铛',
            text: '他当年是尽忠职守的安保队长，却被一份以假乱真的伪造公文骗了整整七年……没有铁证放在他眼前，他绝不肯让路。',
            actions: [{ actorId: 'lingdang', emote: 'heartbreak' }],
          },
          {
            speakerId: 'lingdang',
            speakerName: '铃铛',
            text: '所以一定要先去三区鲸鱼馆解封黑匣子！只有铁证，才能让所有被谎言蒙蔽的人醒过来。',
            actions: [{ actorId: 'lingdang', pose: 'wave', emote: 'idea' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetZone: 'gate_plaza', label: '午夜检票大厅' },
      { side: 'right', targetZone: 'whale_aquarium', label: '幽蓝鲸鱼水族馆' },
    ],
  },

  // --------------------------------------------------------------------------
  // ACT 3 · [小游戏① zoo_whale_sonar] 禁忌鲸鱼馆的黑匣子真相 (Whale Aquarium)
  // --------------------------------------------------------------------------
  whale_aquarium: {
    id: 'whale_aquarium',
    zoneTag: '三区',
    name: '幽蓝鲸鱼水族馆',
    fullTitle: '三区 · 幽蓝鲸鱼水族馆',
    subtitle: '00:21 · 禁忌深蓝穹壁、龟裂控制台与蓝鲸求救声呐',
    ambientHint:
      '「不存在的鲸鱼馆」正回荡着悲怆的深海声呐！上前操作裂开的《深海声呐黑匣子控制台》，启动全息声呐共振！',
    isDark: true,
    defaultSpawnX: 102,
    cast: [
      {
        id: 'weilan',
        name: '蔚蓝',
        roleTitle: '海豚水族馆员',
        species: 'dolphin_keeper',
        x: 454,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#0369a1',
      },
    ],
    hotspots: [
      {
        id: 'hs_aquarium_log',
        kind: 'clue',
        x: 288,
        y: 212,
        w: 88,
        h: 72,
        emoji: '📡',
        label: '深海声呐黑匣子',
        shortHint: '接入银松果权限，调谐蓝鲸全息声呐波形以解封七年前的黑匣子录像',
        clueId: 'aquarium_log',
        minigameId: 'zoo_whale_sonar',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '踏入被黑漆从地图抹去的「禁忌三区」，整面巨型深蓝穹壁微微震颤——一头星光蓝鲸的回声幻影正发出急促悲鸣。',
            stageCue: 'whale_pulse',
            sfxCue: 'chime',
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '站住！你手里亮着微光的……是首席馆长的银松果 04 号徽章？！你竟然真的看穿了黑印守则闯进来了！',
            actions: [
              { actorId: 'weilan', moveToX: 406, facing: 'left', emote: 'shock', hop: true },
              { actorId: 'player', facing: 'right' },
            ],
            stageCue: 'whale_pulse',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '铃铛告诉我，七年前台风夜的真相黑匣子就锁在这台裂开的观景控制台里！快让我接入权限！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '加密层被财团工程师锁死了，唯有手动推动频率与振幅推杆、与蓝鲸的金色求救波形完全共振，才能强行回放黑匣子！',
            actions: [{ actorId: 'weilan', pose: 'hold_tablet', emote: 'idea' }],
            sfxCue: 'sparkle',
          },
        ],
        postMinigameBeats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '青色声呐与金色蓝鲸歌声完美重合！星光鲸影发出一声撼动穹顶的深海长鸣，七年前的绝密全息黑匣子轰然播放！',
            stageCue: 'whale_pulse',
            sfxCue: 'dawn',
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '解封了！快看画面右下角的时间戳——七年前 4 月 4 日 00:04，台风正猛，可主配电盘明明全部显示绿灯正常！',
            actions: [{ actorId: 'weilan', moveToX: 392, facing: 'left', emote: 'shock', hop: true }],
            stageCue: 'whale_pulse',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '天哪……全息监控拍得一清二楚！有人用董事会总控密钥强行远程拉闸，蓄意切断了鲸鱼穹顶的备用发电机！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '七年前根本从来没有过什么「意外事故」！幕后黑手是一家盯上这片绝版海岸线的冷血地产财团！',
            actions: [{ actorId: 'weilan', emote: 'anger' }],
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '他们先安插傀儡进董事会，暗中把保护园的生态保育信托基金掏空一空，再趁台风夜故意切断鲸鱼馆供电！',
            actions: [{ actorId: 'weilan', emote: 'heartbreak' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '好毒的连环计！人为制造「致命安全隐患」，逼迫保护园永久关停，好把整块黄金海景地低价收入囊中！',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '那晚我们全员泡在冰水里手动摇泵，拼死保住了所有动物零伤亡……可第二天清晨，财团还是抢先发了伪造的「安全崩溃报告」！',
            actions: [{ actorId: 'weilan', moveToX: 416, facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '每一个想拿着证据出庭作证的饲养员，一夜之间全被他们打入行业黑名单、封杀禁言，连保护园坐标都从地图抹得干干净净！',
            actions: [{ actorId: 'weilan', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '黑匣子全息母带已经完整拷入银松果芯片！可要彻底定罪，还差老园长锁在五区档案室里的原始资金账本与断电日志！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '带上这支紫外线验真灯去四区白狮广场！白鬃被涂黑的假守则蒙骗了七年，用紫光照出黑墨下的真相，他一定会醒过来！',
            actions: [{ actorId: 'weilan', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
      {
        id: 'hs_talk_weilan',
        kind: 'staff',
        x: 454,
        y: 224,
        w: 64,
        h: 76,
        emoji: '💬',
        label: '询问 · 蔚蓝',
        shortHint: '向独守禁忌三区的海豚馆员蔚蓝打听黑匣子与白狮广场的防线',
        testimonyId: 'testimony_weilan',
        beats: [
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '听见穹壁里那阵低频回响了吗？那是当年被紧急转移前，蓝鲸留在声呐阵列里最后一段声纹——也是黑匣子的声纹锁。',
            actions: [{ actorId: 'weilan', facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '董事会把这里从地图上抹掉，又在守则里严令无视声呐，就是怕有人顺着声音解开这段监控？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '没错！等调谐好黑匣子控制台，就带着紫光灯去四区找白鬃。唯有当面撕穿伪守则，他才会放开五区档案室的铁门！',
            actions: [{ actorId: 'weilan', pose: 'wave', emote: 'idea' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetZone: 'rabbit_deer_lane', label: '兔鹿林荫小径' },
      { side: 'right', targetZone: 'lion_statue_square', label: '白狮石雕广场' },
    ],
  },

  // --------------------------------------------------------------------------
  // ACT 4 · [小游戏② zoo_uv_keypad] 撕破黑墨谎言与白狮觉醒 (Lion Statue Square)
  // --------------------------------------------------------------------------
  lion_statue_square: {
    id: 'lion_statue_square',
    zoneTag: '四区',
    name: '白狮石雕广场',
    fullTitle: '四区 · 白狮石雕广场',
    subtitle: '00:30 · 肃杀石雕群、涂黑守则原件与 0404 青铜档案锁',
    ambientHint:
      '前安保队长白鬃死守在五区档案室铁门前。查验《底座涂黑守则与青铜锁》，用紫外光揭穿黑墨伪造并拨开 0404 密码！',
    isDark: true,
    defaultSpawnX: 102,
    cast: [
      {
        id: 'baizong',
        name: '白鬃',
        roleTitle: '前安保队长白狮',
        species: 'white_lion',
        x: 424,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'anger',
        outfitColor: '#1e293b',
      },
    ],
    hotspots: [
      {
        id: 'hs_lion_pedestal_note',
        kind: 'clue',
        x: 274,
        y: 212,
        w: 84,
        h: 74,
        emoji: '🔦',
        label: '紫光验真 · 档案铜锁',
        shortHint: '用紫外光扫过白狮底座涂黑守则揭示真言，并拨动青铜滚轮至 0404',
        clueId: 'lion_pedestal_note',
        minigameId: 'zoo_uv_keypad',
        beats: [
          {
            speakerId: 'baizong',
            speakerName: '白鬃',
            text: '站住！外乡人，你擅闯已被注销的三区，已触犯《园区禁令》！我奉职守卫档案室七年，绝不容任何人再踏前半步！',
            actions: [
              { actorId: 'baizong', moveToX: 378, facing: 'left', emote: 'anger' },
              { actorId: 'player', facing: 'right' },
            ],
            stageCue: 'moon_chime',
            sfxCue: 'click',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '白鬃队长，你盲从了七年的黑红印刷守则是董事会伪造的！七年前根本没有事故，是地产财团蓄意拉闸断电！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
          {
            speakerId: 'baizong',
            speakerName: '白鬃',
            text: '荒谬！白狮底座封存着董事会盖章的夜间守则原件——白纸黑字写着「档案室密码已销毁，严禁开启」！你有何凭证反驳？',
            actions: [{ actorId: 'baizong', facing: 'left', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '那就睁大眼睛看清楚！这支紫外线验真灯会照穿三段涂黑墨迹下的荧光真言——然后我要亲手拨开 0404 青铜锁！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
        ],
        postMinigameBeats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '紫光扫过漆黑涂抹层，三道荧蓝真言赫然灼目；随着四枚青铜滚轮咔哒定格「0-4-0-4」，厚重的档案室铁锁轰然弹开！',
            stageCue: 'moon_chime',
            sfxCue: 'door',
          },
          {
            speakerId: 'baizong',
            speakerName: '白鬃',
            text: '……怎么会……黑漆底下透出来的荧光字迹，竟然是老园长夜鸮亲笔签发的建园守则原件？！',
            actions: [{ actorId: 'baizong', moveToX: 356, facing: 'left', pose: 'shock_jump', emote: 'shock' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '看清楚了吧，白鬃队长！密码从未销毁——0404 是保护园建园纪念日，也是七年前财团拉闸构陷你们的那一分钟！',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '白鬃死死盯着紫光下暴露无遗的篡改痕迹，雪白鬃毛在夜风中微微发颤，整个广场陷入令人窒息的沉默……',
            actions: [{ actorId: 'baizong', pose: 'kneel_defeat', emote: 'heartbreak' }],
          },
          {
            speakerId: 'baizong',
            speakerName: '白鬃',
            text: '七年……整整七年，我以为自己是在替蒙冤停业的同僚死守最后的规矩，甚至一次次驱离想探查真相的人……',
            actions: [{ actorId: 'baizong', emote: 'heartbreak' }],
          },
          {
            speakerId: 'baizong',
            speakerName: '白鬃',
            text: '到头来，我用全部忠诚守护的这份「铁律」，竟是毁掉保护园、把所有战友钉上黑名单的弥天大谎！',
            actions: [{ actorId: 'baizong', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '现在还不晚！鲸鱼馆黑匣子录像已经到手，只要取出档案室里的原始台风账本与断电日志，就能让财团的罪行大白于天下！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'baizong',
            speakerName: '白鬃',
            text: '（白鬃猛然起身，眼中迷惘尽散，向你郑重行了一记笔挺的安保军礼，反手轰然推开五区档案室铁门！）',
            actions: [{ actorId: 'baizong', moveToX: 432, facing: 'left', pose: 'wave', emote: 'pact', hop: true }],
            sfxCue: 'door',
          },
          {
            speakerId: 'baizong',
            speakerName: '白鬃',
            text: '破雾者，多谢你砸碎了我眼前的黑墨！老园长夜鸮就在五区档案室等你——这一回，换我替你们守住背后的大门！',
            actions: [{ actorId: 'baizong', pose: 'wave', emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'hs_talk_baizong',
        kind: 'staff',
        x: 424,
        y: 224,
        w: 64,
        h: 76,
        emoji: '💬',
        label: '询问 · 白鬃',
        shortHint: '与威严守门的前安保队长白鬃对峙，探听他死守档案室的缘由',
        testimonyId: 'testimony_baizong',
        beats: [
          {
            speakerId: 'baizong',
            speakerName: '白鬃',
            text: '四尊石狮雕像面向四方，我面向铁门——七年前董事会把《封园守则》拍在我桌上，命令我绝不放外人踏进档案室一步。',
            actions: [{ actorId: 'baizong', facing: 'left', emote: 'anger' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '你从来没怀疑过，为什么原本印着蓝松果徽记的园区规章，一夜之间全换成了冷冰冰的黑红涂改印刷体吗？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'baizong',
            speakerName: '白鬃',
            text: '……少用言语动摇我的职责！若你真能证明底座原件被人篡改，就当着我的面验明那块守则牌！',
            actions: [{ actorId: 'baizong', facing: 'left', emote: 'sweat' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetZone: 'whale_aquarium', label: '幽蓝鲸鱼水族馆' },
      {
        side: 'right',
        targetZone: 'staff_archive',
        label: '园长档案室',
        requiresStaffUnlock: true,
      },
    ],
  },

  // --------------------------------------------------------------------------
  // ACT 5 · 园长档案室天幕投影与破雾黎明 (Staff Archive Finale)
  // --------------------------------------------------------------------------
  staff_archive: {
    id: 'staff_archive',
    zoneTag: '五区',
    name: '园长档案室',
    fullTitle: '五区 · 园长档案室',
    subtitle: '00:04 · 原始台风账本、断电日志与黄铜天幕放映机',
    ambientHint:
      '台灯照亮满墙未被篡改的原始档案与黄铜全息放映机。与猫头鹰老园长夜鸮会合，启动天幕放映机终结七年迷雾！',
    isDark: false,
    lockedUntilFiveClues: true,
    defaultSpawnX: 118,
    cast: [
      {
        id: 'yexiao',
        name: '夜鸮',
        roleTitle: '猫头鹰老园长',
        species: 'owl_director',
        x: 438,
        y: 278,
        facing: 'left',
        pose: 'hold_tablet',
        emote: 'sparkle',
        outfitColor: '#334155',
      },
      {
        id: 'manpai',
        name: '慢拍',
        roleTitle: '树懒检票员',
        species: 'sloth_clerk',
        x: 164,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#1e3a5f',
        hiddenInitially: true,
      },
      {
        id: 'lingdang',
        name: '铃铛',
        roleTitle: '梅花鹿巡林员',
        species: 'sika_deer',
        x: 222,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#0284c7',
        hiddenInitially: true,
      },
      {
        id: 'weilan',
        name: '蔚蓝',
        roleTitle: '海豚水族馆员',
        species: 'dolphin_keeper',
        x: 504,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#0369a1',
        hiddenInitially: true,
      },
      {
        id: 'baizong',
        name: '白鬃',
        roleTitle: '前安保队长白狮',
        species: 'white_lion',
        x: 562,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
        outfitColor: '#1e293b',
        hiddenInitially: true,
      },
    ],
    hotspots: [
      {
        id: 'hs_midnight_projector_reel',
        kind: 'clue',
        x: 316,
        y: 204,
        w: 92,
        h: 76,
        emoji: '📽️',
        label: '黄铜天幕放映机',
        shortHint: '装入黑匣子母带与原始台风总账，向滨海夜空投射终极铁证！',
        clueId: 'midnight_projector_reel',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '桌上摊开着七年前未经篡改的《生态保育信托总账》与《备用发电机拉闸日志》，全部铁证都在这里！',
            actions: [{ actorId: 'player', moveToX: 256, facing: 'right', hop: true }],
            stageCue: 'projector_beam',
            sfxCue: 'paper',
          },
          {
            speakerId: 'yexiao',
            speakerName: '夜鸮',
            text: '我自愿困在这道 00:04 的时间褶皱里整整七年，就是为了防止财团销毁最后一份原始台风总账与供电记录。',
            actions: [{ actorId: 'yexiao', moveToX: 404, facing: 'left', pose: 'hold_tablet', emote: 'idea' }],
            stageCue: 'projector_beam',
          },
          {
            speakerId: 'yexiao',
            speakerName: '夜鸮',
            text: '把你从鲸鱼馆带出的黑匣子芯片插入这台黄铜全息放映机吧——今晚，我们要把真相投射在整片滨海夜空之上！',
            actions: [{ actorId: 'yexiao', emote: 'sparkle', hop: true }],
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '芯片就位，原始账本微缩胶片装载完毕！慢拍、铃铛、蔚蓝、白鬃——让我们一起按下启动闸，彻底击碎七年迷雾！',
            actions: [{ actorId: 'player', hop: true }],
            stageCue: 'projector_beam',
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_yexiao',
        kind: 'staff',
        x: 438,
        y: 224,
        w: 64,
        h: 76,
        emoji: '💬',
        label: '询问 · 夜鸮',
        shortHint: '与坚守在 00:04 时间褶皱中的猫头鹰老园长夜鸮深谈',
        testimonyId: 'testimony_yexiao',
        beats: [
          {
            speakerId: 'yexiao',
            speakerName: '夜鸮',
            text: '七年前 00:04 断电的那一刻，我知道财团天亮就会伪造报告、封杀全员，于是把原始账本反锁进了这道时间夹缝。',
            actions: [{ actorId: 'yexiao', facing: 'left', emote: 'heartbreak' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '所以整座园区每晚只在零点零四分浮现，就是为了等待一个不被黑印假守则蒙蔽的外乡人？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'yexiao',
            speakerName: '夜鸮',
            text: '正是如此。单靠我们这些被拉黑的守园人，声音传不出海雾；唯有清醒的见证者亲手启动放映机，天幕才能穿透谎言。',
            actions: [{ actorId: 'yexiao', pose: 'hold_tablet', emote: 'idea' }],
          },
          {
            speakerId: 'yexiao',
            speakerName: '夜鸮',
            text: '快去启动桌上的黄铜全息放映机吧，全园的兄弟们都已经赶到门外，等着迎接这场迟到七年的黎明！',
            actions: [{ actorId: 'yexiao', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [{ side: 'left', targetZone: 'lion_statue_square', label: '返回白狮广场' }],
  },
};

export const ZOO_ZONE_ORDER: ZooZoneId[] = [
  'gate_plaza',
  'rabbit_deer_lane',
  'whale_aquarium',
  'lion_statue_square',
  'staff_archive',
];

// ============================================================================
// Act 5 Cathartic Sky-Projection Dawn Finale (12 Cinematic Beats!)
// ============================================================================

export const SUNRISE_TRUTH_FINALE_BEATS: ZooStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '档案室穹顶轰然洞开！黄铜全息放映机喷薄出璀璨金蓝光柱，直刺滨海云霄——五位守园人齐聚光幕之下！',
    actions: [
      { actorId: 'manpai', show: true, moveToX: 146, facing: 'right', emote: 'sparkle' },
      { actorId: 'lingdang', show: true, moveToX: 206, facing: 'right', emote: 'sparkle' },
      { actorId: 'player', moveToX: 286, facing: 'right' },
      { actorId: 'yexiao', show: true, moveToX: 396, facing: 'left', emote: 'sparkle' },
      { actorId: 'weilan', show: true, moveToX: 486, facing: 'left', emote: 'sparkle' },
      { actorId: 'baizong', show: true, moveToX: 552, facing: 'left', emote: 'pact' },
    ],
    stageCue: 'projector_beam',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'yexiao',
    speakerName: '夜鸮',
    text: '七年前 00:04，财团以为靠几页伪造守则和一纸黑名单就能封死一切——可数字与影像从不说谎！',
    actions: [{ actorId: 'yexiao', facing: 'left', pose: 'hold_tablet', emote: 'idea' }],
    stageCue: 'projector_beam',
  },
  {
    speakerId: 'weilan',
    speakerName: '蔚蓝',
    text: '全息黑匣子已投满整个海湾夜空！星光蓝鲸正托举着台风夜蓄意拉闸的铁证录像，全城抬头就能看得一清二楚！',
    actions: [{ actorId: 'weilan', hop: true, emote: 'sparkle' }],
    stageCue: 'whale_pulse',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'lingdang',
    speakerName: '铃铛',
    text: '被挪用的生态保育信托流水、伪造的安全报告签章、还有被强行抹除的保护园坐标……每一页原件都清晰映在云幕上！',
    actions: [{ actorId: 'lingdang', hop: true, emote: 'sparkle' }],
  },
  {
    speakerId: 'baizong',
    speakerName: '白鬃',
    text: '当年我错信黑红伪令，耽误了七年光阴；今日我白鬃立誓，亲手将整箱原始账本押送公证与检方，绝不放过任何一个黑手！',
    actions: [{ actorId: 'baizong', pose: 'wave', emote: 'pact', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'manpai',
    speakerName: '慢拍',
    text: '咔嚓……七年来第一张……印着真实园名的入园票根……终于打好孔啦……外头的黑雾正在整片消散呢……',
    actions: [{ actorId: 'manpai', pose: 'hold_envelope', emote: 'sparkle', hop: true }],
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '万丈天幕投影撕裂了笼罩海岸七年的认知迷雾，404 冰冷霓虹悄然熄灭，第一缕炽烈金色晨曦正跃出东海海平线！',
    stageCue: 'dawn_opening',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '看天边——财团的「抹除守则」已经随黑雾灰飞烟灭，而你们用蓝墨水写下的求救与坚守，终于传遍了整座城市！',
    actions: [{ actorId: 'player', hop: true }],
    stageCue: 'dawn_opening',
  },
  {
    speakerId: 'yexiao',
    speakerName: '夜鸮',
    text: '谢谢你，敢于质疑第一条守则的破雾者。从这一刻起，停滞在零点零四分的时钟终于重新走动了！',
    actions: [{ actorId: 'yexiao', pose: 'wave', emote: 'sparkle' }],
    stageCue: 'dawn_opening',
  },
  {
    speakerId: 'weilan',
    speakerName: '蔚蓝',
    text: '所有被冤枉拉黑的饲养员都能洗刷清白、重返岗位！等潮水退去，真正的鲸鱼馆也会重新向阳光敞开！',
    actions: [{ actorId: 'weilan', pose: 'wave', emote: 'music', hop: true }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'baizong',
    speakerName: '白鬃',
    text: '不再是查无此地的「404 午夜怪谈」——「滨海野生动物保护园」的名字，正随着朝阳重回城市版图！',
    actions: [
      { actorId: 'baizong', pose: 'wave', emote: 'sparkle' },
      { actorId: 'lingdang', pose: 'wave', emote: 'sparkle' },
      { actorId: 'manpai', pose: 'wave', emote: 'sparkle' },
    ],
    stageCue: 'dawn_opening',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '金色日出照亮整片海岸了！这场迟到了七年的公道与黎明，属于每一位从未放弃真相的守园人——欢迎重返人间！',
    actions: [
      { actorId: 'player', hop: true },
      { actorId: 'yexiao', pose: 'wave', emote: 'sparkle' },
    ],
    stageCue: 'dawn_opening',
    sfxCue: 'dawn',
  },
];

// ============================================================================
// Ending Celebration Summary Copy
// ============================================================================

export const ZOO_ENDING_META = {
  emoji: '🌅',
  badge: '00:04 破雾见证者',
  title: '天幕破雾 · 滨海保护园真相大白！',
  subtitle: '双阵营守则谜案彻底告破 · 七年迷雾随金色朝阳永久消散',
  epilogue: [
    '黄铜全息放映机将蓝鲸声呐黑匣子与台风夜原始总账投映在整片滨海夜空之上，瞬间击碎了笼罩七年的认知迷雾。冷血地产财团掏空保育信托、趁台风夜蓄意切断备用电源以低价侵占海景地、伪造「安全事故」报告并封杀举证职员的罪行彻底败露，涉案傀儡董事悉数落网。',
    '曾被伪造守则蒙蔽七年的前安保队长白鬃含泪觉醒，亲自将完整原件移交公证；树懒慢拍、梅花鹿铃铛、海豚蔚蓝与猫头鹰老园长夜鸮等全体蒙冤饲养员恢复名誉与执照，停滞在 00:04 的时间褶皱终于迎来了真正的日出。',
    '次日清晨，锈蚀的「404」霓虹招牌被永久卸下，金色海风中，「滨海野生动物保护园」的真实名牌重新亮起在城市地图与海岸线之上——谎言可以涂黑纸页，却永远抹不去坚守真相的微光。',
  ],
};
