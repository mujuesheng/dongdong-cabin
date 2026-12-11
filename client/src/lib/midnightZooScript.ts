/**
 * 《404 午夜动物园 · 守则怪谈漫游》
 * Pure Story-Driven Rules-Mystery Exploration Script & Save Persistence
 *
 * Design principles:
 * - Zero SAN meter, zero HP/combat, zero failure, zero gore or punishing choices.
 * - Clever, uncanny-yet-charming moonlit zoo rules mystery across 5 interconnected zones.
 * - Strictly spoiler-free lobby & cast bios; all 6 true/fake rule clues build toward
 *   the heartwarming Sunrise Opening Truth Finale.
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
  text: string; // Concise 16..52 Chinese chars for crisp floating speech bubbles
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
  /** Core rule-clue ID (1..6) unlocked upon inspection */
  clueId?: string;
  /** Staff testimony ID unlocked when talking to cast member */
  testimonyId?: string;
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
// Spoiler-Free Lobby Metadata & Cast Roster
// ============================================================================

export const ZOO_LOBBY_META = {
  title: '404 午夜动物园 · 守则怪谈漫游',
  subtitle: '五座月光园区 · 纯剧情规则怪谈探索剧场',
  premise:
    '零点钟声刚过，小镇边缘那座只在月圆之夜亮起「404」霓虹拱门的神秘动物园悄然敞开了检票口。斑驳的告示牌上写满互相矛盾的《游客守则》——地图上被涂黑的鲸鱼馆为何在夜色中泛着幽蓝微光？白狮广场的四尊石雕又为何多出一张折叠蓝票？漫步五座月光园区，与五位毛绒职员轻松对话，辨别真假守则，揭开这座午夜动物园的奇趣真相。',
  tags: ['经典规则怪谈风', '纯剧情轻松漫游', '无扣血无惊吓', '首通 +200 🍯'],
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
    title: '游客守则告示牌',
    verdict: 'half_true',
    verdictLabel: '⚠️ 待核实守则',
    ruleQuote: '「守则第 1 条：若看见穿黑衣的工作人员，请礼貌装作没看见；只信任佩戴蓝松果徽章的导游。」',
    summary: '检票大厅的旧木告示牌贴着泛黄守则，字迹工整却透着几分神秘感，末尾还画着一枚小小蓝松果。',
    deductionNote: '告示牌语气像极了悬疑怪谈，但「礼貌装作没看见」听起来倒像是不想打扰穿黑衣的人干活？',
  },
  {
    id: 'altered_zoo_map',
    index: 2,
    zoneId: 'rabbit_deer_lane',
    zoneLabel: '二区 · 兔鹿林荫小径',
    emoji: '🗺️',
    title: '被涂改的园区地图',
    verdict: 'tampered',
    verdictLabel: '❌ 被涂改假规则',
    ruleQuote: '「守则第 4 条：本园没有鲸鱼水族馆。若您在林荫道尽头看见蓝光，请立刻回头。」',
    summary: '木牌地图上「幽蓝鲸鱼水族馆」的位置被人用粗墨水划掉，旁边贴着一张临时手写的否认纸条。',
    deductionNote: '墨水还没完全干透，且下方路标依然指向鲸鱼馆——显然有人暂时不想让游客提前剧透那里的景色！',
  },
  {
    id: 'pinecone_badge',
    index: 3,
    zoneId: 'rabbit_deer_lane',
    zoneLabel: '二区 · 兔鹿林荫小径',
    emoji: '🌲',
    title: '掉落的银色松果胸针',
    verdict: 'verified',
    verdictLabel: '✅ 真实信物守则',
    ruleQuote: '「背面刻字：404 午夜导览组 · 凭蓝银松果徽章可辨识正式引导员，请安心跟随其步调。」',
    summary: '三叶草丛里闪着月光的银色松果胸针，正面镶着冰蓝琉璃，与梅花鹿导游青苔胸前的徽章同款。',
    deductionNote: '蓝松果徽章确实是园区正式导览信物，证明「信任蓝松果徽章导游」这条守则千真万确！',
  },
  {
    id: 'aquarium_log',
    index: 4,
    zoneId: 'whale_aquarium',
    zoneLabel: '三区 · 幽蓝鲸鱼水族馆',
    emoji: '🌊',
    title: '水族馆检修日志',
    verdict: 'verified',
    verdictLabel: '✅ 真实内部守则',
    ruleQuote: '「检修备忘：00:00—04:00 启动深海星光投影试机，蓝鲸仅在午夜调光阶段现身，切勿开闪光灯。」',
    summary: '观景玻璃台下的防水记录本详细写着巨型星光鲸鱼的光学调试记录，难怪白天地图上根本没有它！',
    deductionNote: '原来「不存在的鲸鱼馆」并非灵异幻觉，而是一座尚未正式公开的午夜全息星海奇观！',
  },
  {
    id: 'lion_pedestal_note',
    index: 5,
    zoneId: 'lion_statue_square',
    zoneLabel: '四区 · 白狮石雕广场',
    emoji: '🦁',
    title: '白狮底座纸条',
    verdict: 'secret_key',
    verdictLabel: '🔑 密室通行守则',
    ruleQuote: '「底座蓝票折痕：员工值班屋门禁口令 0404；蓝衣迎宾引导，黑衣幕后布景，各司其职莫惊扰。」',
    summary: '白狮石雕前爪下压着一张叠成小船的蓝色门票，背面写清了值班屋口令与黑衣、蓝衣的分工秘密！',
    deductionNote: '五条外区守则线索全部吻合！现在就能推开白狮广场右侧的「员工值班真相屋」拜访老园长了！',
  },
  {
    id: 'midnight_projector_reel',
    index: 6,
    zoneId: 'staff_archive',
    zoneLabel: '五区 · 员工值班真相屋',
    emoji: '📽️',
    title: '午夜全息试映档案',
    verdict: 'truth_file',
    verdictLabel: '🌅 终极真相档案',
    ruleQuote: '「企划书封面：《404 星光夜游动物园》开园秘密彩排守则——用一点怪谈浪漫，守护全场惊喜！」',
    summary: '老式黄铜放映机里装着完整的夜游试映胶片与彩排排班表，彻底解开了午夜动物园的全部谜团！',
    deductionNote: '所有真假守则严丝合缝！穿黑衣的其实是怕生又敬业的夜班舞台场务，而今晚正是一场浪漫的开园彩排！',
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
    bio: '守在 404 霓虹拱门检票亭里的温和树懒，说话和打孔一样不紧不慢，帽檐上别着一枚小铜哨。',
    testimony: '「欢迎……光临……零点以后才亮灯的门票呀，记得先看告示牌，别急着一路小跑哦……」',
  },
  {
    id: 'testimony_qingtai',
    actorId: 'qingtai',
    name: '青苔',
    role: '蓝衣导游梅花鹿',
    zoneLabel: '二区 · 兔鹿林荫小径',
    species: 'sika_deer',
    bio: '身着天蓝导游披风的温柔梅花鹿，鹿角间总沾着夜露清香，胸前佩戴着醒目的蓝松果徽章。',
    testimony: '「三叶草小径的地图是我慌张划掉的啦，因为里面还没调试完……哎呀，我的备用松果胸针好像掉草丛里了！」',
  },
  {
    id: 'testimony_weilan',
    actorId: 'weilan',
    name: '蔚蓝',
    role: '海豚馆员',
    zoneLabel: '三区 · 幽蓝鲸鱼水族馆',
    species: 'dolphin_keeper',
    bio: '充满活力的海豚水族馆员，穿着深海蓝防水工装，擅长调试水下柔光，总爱对着玻璃里的波纹哼小调。',
    testimony: '「嘘——你瞧见那头漂浮的星光大鲸鱼了吧？它可不是真的困在水箱里，而是用光影游出来的大家伙呢！」',
  },
  {
    id: 'testimony_jinzong',
    actorId: 'jinzong',
    name: '金鬃',
    role: '白狮守望者',
    zoneLabel: '四区 · 白狮石雕广场',
    species: 'white_lion',
    bio: '雪白毛发配淡金鬃毛的威严白狮夜巡守望者，静静伫立在四尊白狮石雕之间，眼神沉稳又护短。',
    testimony: '「听说广场上有四尊白狮石雕会数人头？哈哈，其实只是有位糊涂导游把蓝票塞在了石狮爪下留口信罢了。」',
  },
  {
    id: 'testimony_yetong',
    actorId: 'yetong',
    name: '夜瞳',
    role: '猫头鹰老园长',
    zoneLabel: '五区 · 员工值班真相屋',
    species: 'owl_director',
    bio: '戴着圆框金边眼镜的睿智猫头鹰老园长，酷爱收藏古董胶片与奇思妙想，整座动物园的夜灯都由他掌管。',
    testimony: '「哈哈哈，竟然真有勇敢又细心的小访客，顺着真假守则一路找到了我的值班真相屋！快来看放映机吧！」',
  },
];

// ============================================================================
// Opening Sequence (Played on Entering Gate Plaza)
// ============================================================================

export const ZOO_INTRO_BEATS: ZooStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '午夜零点零四分，雾气散开，一座挂着「404 午夜动物园」霓虹拱门的月光园区悄然亮灯。',
    stageCue: 'neon_flicker',
    sfxCue: 'chime',
  },
  {
    speakerId: 'manpai',
    speakerName: '慢拍',
    text: '咔嚓……票根打好孔啦。欢迎来到午夜 404 园区，请务必先读一读旁边的《游客守则》哦。',
    actions: [
      { actorId: 'manpai', facing: 'left', pose: 'hold_envelope', emote: 'sparkle' },
      { actorId: 'player', facing: 'right' },
    ],
    stageCue: 'neon_flicker',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '哇，拱门上的 404 霓虹灯在轻轻闪烁！而且告示牌上贴着好多条古怪的守则纸条……',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
  },
  {
    speakerId: 'manpai',
    speakerName: '慢拍',
    text: '别害怕呀，这里没有危险……只需悠闲漫步、辨明真假守则，五座园区都会为你敞开秘密。',
    actions: [{ actorId: 'manpai', pose: 'wave', emote: 'music' }],
    sfxCue: 'sparkle',
  },
];

// ============================================================================
// Staff Room Unlock Sequence (Triggered Once All 5 Outer Clues Are Collected!)
// ============================================================================

export const STAFF_ARCHIVE_UNLOCK_BEATS: ZooStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '五条守则线索全部拼上了！告示牌、涂改地图、蓝松果胸针、鲸鱼检修日志，还有门禁口令 0404！',
    actions: [{ actorId: 'player', hop: true }],
    stageCue: 'moon_chime',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '白狮石雕广场右侧的铜锁发出清脆「叮咚」声——「五区 · 员工值班真相屋」的暖灯悄然亮起！',
    stageCue: 'moon_chime',
    sfxCue: 'door',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '穿黑衣的工作人员和午夜鲸鱼馆到底藏着什么惊喜？快去员工值班真相屋问问老园长吧！',
    actions: [{ actorId: 'player', hop: true }],
  },
];

// ============================================================================
// 5 Interconnected Moonlight Zoo Zones
// ============================================================================

export const ZOO_ZONES: Record<ZooZoneId, ZooZoneDef> = {
  gate_plaza: {
    id: 'gate_plaza',
    zoneTag: '一区',
    name: '午夜检票大厅',
    fullTitle: '一区 · 午夜检票大厅',
    subtitle: '00:04 · 闪烁的 404 霓虹拱门与旧守则告示牌',
    ambientHint:
      '404 霓虹拱门在月光下微微闪烁，树懒检票员慢拍守在亭边。查看《游客守则告示牌》后，向右漫步林荫小径。',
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
        emote: 'none',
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
        label: '游客守则告示牌',
        shortHint: '仔细阅读午夜检票口斑驳的《游客守则》告示牌',
        clueId: 'visitor_rules_board',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '告示牌第一条写着：「若看见穿黑衣的工作人员，请礼貌装作没看见；只信任佩戴蓝松果徽章的导游。」',
            actions: [{ actorId: 'player', facing: 'right' }],
            stageCue: 'neon_flicker',
            sfxCue: 'paper',
          },
          {
            speakerId: 'manpai',
            speakerName: '慢拍',
            text: '嗯哼……毕竟穿黑衣的同事都很容易害羞嘛，被盯着看就会忘记手头活计……记在手账里吧。',
            actions: [{ actorId: 'manpai', moveToX: 392, facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '咦？害羞？听起来这条怪谈守则背后藏着很可爱的内情呢！先记进「动物园守则手账」！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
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
        shortHint: '和树懒检票员慢拍打听 404 午夜动物园的规矩',
        testimonyId: 'testimony_manpai',
        beats: [
          {
            speakerId: 'manpai',
            speakerName: '慢拍',
            text: '呼哇……今晚的月色真舒服呀。我们 404 园区只在午夜开放试游，因为好多夜行小家伙刚睡醒。',
            actions: [{ actorId: 'manpai', facing: 'left', emote: 'music' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '慢拍先生，为什么园区编号偏偏叫「404」呢？听着像地图上找不到的神秘地方！',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'manpai',
            speakerName: '慢拍',
            text: '嘿嘿……等你在四个园区把真假守则都看明白，找到老园长就会知道 0404 的真正含义啦……',
            actions: [{ actorId: 'manpai', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    exits: [{ side: 'right', targetZone: 'rabbit_deer_lane', label: '兔鹿林荫小径' }],
  },

  rabbit_deer_lane: {
    id: 'rabbit_deer_lane',
    zoneTag: '二区',
    name: '兔鹿林荫小径',
    fullTitle: '二区 · 兔鹿林荫小径',
    subtitle: '00:12 · 月光三叶草坡与被涂改的园区地图',
    ambientHint:
      '发光三叶草在月色下摇曳，蓝衣导游梅花鹿青苔正在路牌旁张望。这里似乎藏着地图与松果胸针两条线索！',
    isDark: true,
    defaultSpawnX: 98,
    cast: [
      {
        id: 'qingtai',
        name: '青苔',
        roleTitle: '蓝衣导游梅花鹿',
        species: 'sika_deer',
        x: 468,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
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
        label: '被涂改的园区地图',
        shortHint: '检查木牌上被人划掉「鲸鱼水族馆」的园区地图',
        clueId: 'altered_zoo_map',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '木牌地图上写着「本园没有鲸鱼水族馆」，可墨水下面分明印着一只画得超精致的小蓝鲸！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'clover_breeze',
            sfxCue: 'paper',
          },
          {
            speakerId: 'qingtai',
            speakerName: '青苔',
            text: '呀、被你发现墨迹还没干透了！那条否认纸条是临时贴上去的，可别被假规则唬住啦。',
            actions: [{ actorId: 'qingtai', moveToX: 432, facing: 'left', emote: 'sweat' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '原来「没有鲸鱼馆」是条被篡改的假守则！顺着林荫小径往右走，一定能看见那片幽蓝微光！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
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
        label: '掉落的银色松果胸针',
        shortHint: '拾起月光三叶草丛里闪闪发亮的银色松果胸针',
        clueId: 'pinecone_badge',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '三叶草丛里亮晶晶的是……一枚镶着蓝琉璃的银色松果胸针！背面刻着「404 午夜导览组」。',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'clover_breeze',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'qingtai',
            speakerName: '青苔',
            text: '太好了！那就是我刚才给小兔子们数苜蓿草时弄丢的备用徽章！谢谢你帮我捡回来！',
            actions: [{ actorId: 'qingtai', moveToX: 408, facing: 'left', emote: 'sparkle', hop: true }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '有了这枚蓝银松果信物，告示牌里「信任蓝松果徽章导游」这条守则就完全坐实啦！',
            actions: [{ actorId: 'player' }],
            sfxCue: 'chime',
          },
        ],
      },
      {
        id: 'hs_talk_qingtai',
        kind: 'staff',
        x: 468,
        y: 224,
        w: 62,
        h: 76,
        emoji: '💬',
        label: '询问 · 青苔',
        shortHint: '和佩戴蓝松果徽章的梅花鹿导游青苔聊一聊',
        testimonyId: 'testimony_qingtai',
        beats: [
          {
            speakerId: 'qingtai',
            speakerName: '青苔',
            text: '晚上好呀！我是穿着蓝导游服的梅花鹿青苔，看我胸前的蓝松果徽章，绝对是正牌导游哦！',
            actions: [{ actorId: 'qingtai', facing: 'left', pose: 'wave', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '青苔，刚才林子里好像闪过一个穿黑大衣的身影，提着灯箱一溜烟跑走了，那是谁呀？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'qingtai',
            speakerName: '青苔',
            text: '嘘——按照守则请礼貌装作没看见哦！他们要是被夸奖就会脸红到把灯箱抱反的，嘿嘿！',
            actions: [{ actorId: 'qingtai', emote: 'music' }],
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

  whale_aquarium: {
    id: 'whale_aquarium',
    zoneTag: '三区',
    name: '幽蓝鲸鱼水族馆',
    fullTitle: '三区 · 幽蓝鲸鱼水族馆',
    subtitle: '00:21 · 巨型深蓝观景穹壁与游弋星光鲸影',
    ambientHint:
      '「不存在的鲸鱼馆」正泛着梦幻深蓝波光，星光蓝鲸在玻璃幕墙间悠然滑翔，海豚馆员蔚蓝守在控制台旁。',
    isDark: true,
    defaultSpawnX: 102,
    cast: [
      {
        id: 'weilan',
        name: '蔚蓝',
        roleTitle: '海豚馆员',
        species: 'dolphin_keeper',
        x: 454,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'music',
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
        emoji: '🌊',
        label: '水族馆检修日志',
        shortHint: '翻阅幽蓝玻璃幕墙前的《水族馆午夜检修日志》',
        clueId: 'aquarium_log',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '日志上写着：「00:00—04:00 开启星海全息水幕，星光蓝鲸仅在午夜调试期出现，请勿开闪光灯。」',
            actions: [{ actorId: 'player', facing: 'right' }],
            stageCue: 'whale_pulse',
            sfxCue: 'paper',
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '没错！白天这里是清澈的珊瑚池，到了午夜降下暗帘，就能让星光大鲸鱼自由游过头顶！',
            actions: [{ actorId: 'weilan', moveToX: 410, facing: 'left', emote: 'sparkle', hop: true }],
            stageCue: 'whale_pulse',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '太美了吧！难怪地图上划掉了鲸鱼馆，原来是怕大家提前泄密，破坏了开园的星海大惊喜！',
            actions: [{ actorId: 'player', hop: true }],
            sfxCue: 'sparkle',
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
        shortHint: '向海豚馆员蔚蓝打听星光鲸鱼与夜班趣事',
        testimonyId: 'testimony_weilan',
        beats: [
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '滴答滴答！听见水泡咕噜声了吗？为了不打扰真正的海洋动物睡觉，我们才做了这只星光鲸！',
            actions: [{ actorId: 'weilan', facing: 'left', emote: 'music' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '那刚才给鲸鱼投影校光的，是不是就是守则里提到的「穿黑衣的工作人员」呀？',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'weilan',
            speakerName: '蔚蓝',
            text: '哈哈，小声点！黑衣不反光才不会穿帮嘛！你去前面的白狮广场，金鬃大哥还留了东西给你呢。',
            actions: [{ actorId: 'weilan', pose: 'wave', emote: 'sparkle' }],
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

  lion_statue_square: {
    id: 'lion_statue_square',
    zoneTag: '四区',
    name: '白狮石雕广场',
    fullTitle: '四区 · 白狮石雕广场',
    subtitle: '00:30 · 四尊月光白狮石雕与神秘值班屋门禁',
    ambientHint:
      '月华洒在四尊雪白石狮雕像上，白狮守望者金鬃正环视广场。其中一尊石狮脚下似乎压着一张折起来的蓝票！',
    isDark: true,
    defaultSpawnX: 102,
    cast: [
      {
        id: 'jinzong',
        name: '金鬃',
        roleTitle: '白狮守望者',
        species: 'white_lion',
        x: 424,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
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
        emoji: '🦁',
        label: '白狮底座纸条',
        shortHint: '查看白狮石雕前爪下折叠的蓝色门票与口令纸条',
        clueId: 'lion_pedestal_note',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '四尊白狮雕像里，只有这一尊爪下压着一张折叠蓝票！上面写着：「值班屋门禁口令：0404」。',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
            stageCue: 'moon_chime',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '背面还有小字：「蓝衣负责温情引路，黑衣负责幕后调光，请勿打扰害羞的场务小队！」',
            actions: [{ actorId: 'player', facing: 'right' }],
          },
          {
            speakerId: 'jinzong',
            speakerName: '金鬃',
            text: '哈哈，不愧是最细心的夜游访客。口令与分工都找到了，右侧「员工值班真相屋」的门禁就交给你！',
            actions: [{ actorId: 'jinzong', moveToX: 386, facing: 'left', pose: 'wave', emote: 'sparkle' }],
            sfxCue: 'sparkle',
          },
        ],
      },
      {
        id: 'hs_talk_jinzong',
        kind: 'staff',
        x: 424,
        y: 224,
        w: 64,
        h: 76,
        emoji: '💬',
        label: '询问 · 金鬃',
        shortHint: '向白狮守望者金鬃打听四尊石狮的传说',
        testimonyId: 'testimony_jinzong',
        beats: [
          {
            speakerId: 'jinzong',
            speakerName: '金鬃',
            text: '站住——开个玩笑！我是白狮守望者金鬃，今晚负责替这四尊石雕前辈们照看广场的灯火。',
            actions: [{ actorId: 'jinzong', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '金鬃大哥，听说怪谈里写着「如果白狮变成了五只，请立刻躲到员工屋」，第五只就是您吧？',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
          {
            speakerId: 'jinzong',
            speakerName: '金鬃',
            text: '哈哈哈，被你一语道破！我一坐下打盹，远看还真像第五尊石狮呢！老园长就在右边屋里等你。',
            actions: [{ actorId: 'jinzong', pose: 'wave', emote: 'music' }],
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
        label: '员工值班真相屋',
        requiresStaffUnlock: true,
      },
    ],
  },

  staff_archive: {
    id: 'staff_archive',
    zoneTag: '五区',
    name: '员工值班真相屋',
    fullTitle: '五区 · 员工值班真相屋',
    subtitle: '05:18 · 暖黄台灯、排班表与午夜全息试映机',
    ambientHint:
      '暖灯照亮了满墙星光夜游设计图与整齐挂着的黑衣场务斗篷。猫头鹰老园长夜瞳正站在放映机旁微笑等你！',
    isDark: false,
    lockedUntilFiveClues: true,
    defaultSpawnX: 118,
    cast: [
      {
        id: 'yetong',
        name: '夜瞳',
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
        id: 'qingtai',
        name: '青苔',
        roleTitle: '蓝衣导游梅花鹿',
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
        roleTitle: '海豚馆员',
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
        id: 'jinzong',
        name: '金鬃',
        roleTitle: '白狮守望者',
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
        label: '午夜全息试映档案',
        shortHint: '启动黄铜试映机，查看《404 星光夜游开园档案》揭晓大结局！',
        clueId: 'midnight_projector_reel',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '放映机亮起来了！墙上打出的不是什么怪谈，而是「小镇星光夜游动物园 · 4月04日盛大开园」彩排企划！',
            actions: [{ actorId: 'player', moveToX: 256, facing: 'right', hop: true }],
            stageCue: 'projector_beam',
            sfxCue: 'sparkle',
          },
          {
            speakerId: 'yetong',
            speakerName: '夜瞳',
            text: '哈哈哈，猜中满分！所谓「404」，其实是「4 月 04 日」春季星光夜游首映日的纪念编号呀！',
            actions: [{ actorId: 'yetong', moveToX: 404, facing: 'left', hop: true, emote: 'sparkle' }],
            stageCue: 'projector_beam',
            sfxCue: 'chime',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '而且衣架上挂着一整排哑光黑斗篷——那些让人装作没看见的「黑衣人」，全是怕穿帮的夜班场务！',
            actions: [{ actorId: 'player', hop: true }],
          },
          {
            speakerId: 'yetong',
            speakerName: '夜瞳',
            text: '天边亮起晨光啦，快把大家全都叫进真相屋，听我为这位小侦探颁发「荣誉夜游体验官」奖章吧！',
            actions: [{ actorId: 'yetong', pose: 'wave', emote: 'music' }],
            sfxCue: 'dawn',
          },
        ],
      },
      {
        id: 'hs_talk_yetong',
        kind: 'staff',
        x: 438,
        y: 224,
        w: 64,
        h: 76,
        emoji: '💬',
        label: '询问 · 夜瞳',
        shortHint: '和戴金丝眼镜的猫头鹰老园长夜瞳聊一聊',
        testimonyId: 'testimony_yetong',
        beats: [
          {
            speakerId: 'yetong',
            speakerName: '夜瞳',
            text: '咕呼呼，欢迎光临值班屋！你一路上没被那些故作神秘的守则纸条吓着吧？',
            actions: [{ actorId: 'yetong', facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '一点也不怕！每条守则细看都透着大家的温柔和用心，感觉就像一场浪漫的寻宝剧场！',
            actions: [{ actorId: 'player', facing: 'right', hop: true }],
          },
          {
            speakerId: 'yetong',
            speakerName: '夜瞳',
            text: '说得真好！快去点开桌上的「午夜全息试映档案」，迎接最棒的晨光开园时刻吧！',
            actions: [{ actorId: 'yetong', pose: 'wave', emote: 'music' }],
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
// Heartwarming Sunrise Opening Truth Finale (Triggered Once 6/6 Clues Found!)
// ============================================================================

export const SUNRISE_TRUTH_FINALE_BEATS: ZooStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '金粉色的晨光穿过拱顶天窗洒满值班屋，五位毛绒职员齐聚试映光束下，夜雾化作了温柔朝霞。',
    actions: [
      { actorId: 'manpai', show: true, moveToX: 146, facing: 'right', emote: 'sparkle' },
      { actorId: 'qingtai', show: true, moveToX: 206, facing: 'right', emote: 'sparkle' },
      { actorId: 'player', moveToX: 286, facing: 'right' },
      { actorId: 'yetong', show: true, moveToX: 396, facing: 'left', emote: 'sparkle' },
      { actorId: 'weilan', show: true, moveToX: 486, facing: 'left', emote: 'music' },
      { actorId: 'jinzong', show: true, moveToX: 552, facing: 'left', emote: 'sparkle' },
    ],
    stageCue: 'dawn_opening',
    sfxCue: 'dawn',
  },
  {
    speakerId: 'yetong',
    speakerName: '夜瞳',
    text: '各位，秘密彩排圆满成功！当初我们想给小镇准备一座「星光夜游动物园」，又怕彩排提前剧透……',
    actions: [{ actorId: 'yetong', facing: 'left', pose: 'hold_tablet', emote: 'idea' }],
    stageCue: 'dawn_opening',
  },
  {
    speakerId: 'qingtai',
    speakerName: '青苔',
    text: '于是大家就玩心大起，把彩排注意事项写成了《404 午夜游客守则》——涂掉地图也是我出的主意呢！',
    actions: [{ actorId: 'qingtai', hop: true, emote: 'sweat' }],
  },
  {
    speakerId: 'weilan',
    speakerName: '蔚蓝',
    text: '至于守则里「装作没看见黑衣人」，是因为我们的夜班调光场务全是社恐小动物，穿黑斗篷怕反光又怕害羞！',
    actions: [{ actorId: 'weilan', hop: true, emote: 'music' }],
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'jinzong',
    speakerName: '金鬃',
    text: '哈哈哈，可谁料到今晚真有一位既礼貌又聪明的访客，既守了规矩、又把我们的全套彩排秘密摸得一清二楚！',
    actions: [{ actorId: 'jinzong', pose: 'wave', emote: 'sparkle' }],
  },
  {
    speakerId: 'manpai',
    speakerName: '慢拍',
    text: '叮咚……正式开园的……晨光钟声响啦……你就是我们 404 星光动物园的……第一号荣誉游客哦……',
    actions: [{ actorId: 'manpai', pose: 'wave', emote: 'sparkle', hop: true }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '原来每一条怪谈守则，都是你们写给夜色和小镇的一封温柔情书！正式开园那天，我一定第一个来打卡！',
    actions: [
      { actorId: 'player', hop: true },
      { actorId: 'yetong', pose: 'wave', emote: 'sparkle' },
      { actorId: 'qingtai', pose: 'wave', emote: 'sparkle' },
      { actorId: 'weilan', pose: 'wave', emote: 'sparkle' },
      { actorId: 'jinzong', pose: 'wave', emote: 'sparkle' },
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
  badge: '404 星光园荣誉探秘官',
  title: '晨光开园真相大结局 · 圆满解谜！',
  subtitle: '《404 星光夜游动物园》秘密彩排揭晓 · 温柔怪谈化作满园朝霞',
  epilogue: [
    '晨曦漫过 404 霓虹拱门，午夜的迷雾彻底消散。原来令人屏息的《午夜动物园守则》，其实是老园长夜瞳与全员为「4 月 04 日星光夜游开园」精心策划的秘密彩排与趣味保护幕！',
    '被涂改的地图藏着怕泄密的星海全息鲸鱼奇观，令人「礼貌装作没看见」的黑衣身影是一群怕生又敬业的夜班光学场务，而佩戴蓝松果徽章的导游们则默默守护着每一位误入月光的旅人。',
    '慢拍慢慢盖下了第一张烫金开园纪念戳，青苔把闪亮的蓝银松果别成了你的专属胸章，蔚蓝在朝霞中重启了白昼珊瑚池，金鬃笑着在广场升起了晨光彩旗——最迷人的怪谈，永远藏着最温暖的真心。',
  ],
};
