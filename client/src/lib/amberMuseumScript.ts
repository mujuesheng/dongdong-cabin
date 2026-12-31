/**
 * 《第 0 号展厅：琥珀回声》 (`amber_museum`)
 * Underground Crystal & Fossil Rule-Horror Mystery Script, Data & Persistence
 *
 * Architecture:
 * - 5 interconnected underground museum rooms (`sub_platform`, `crystal_foyer`,
 *   `amber_gallery`, `echo_archive`, `vault_zero`).
 * - Signature mechanic: Warm Flashlight (`warm`) vs Violet UV Verification Beam (`uv`)
 *   revealing hidden curator annotations, cracked resin seams, and counterfeit stamps.
 * - 6 Core Clues + 4 Cast Testimonies + 5 Night Curator Rules (3 with UV annotations).
 * - 2 Embedded Interactive Minigames (`amber_sonar_tune`, `amber_forgery_audit`).
 * - 2 Dramatic Rule-Violation Death Sequences (`amber_mimic_glass`, `amber_echo_lure`).
 * - Strict persist-before-reward save layer (`dongdong_amber_museum_v1`).
 */

import type {
  StoryActorPose,
  StoryActorSpecies,
  StoryEmoteId,
} from './storyTheaterTypes';

export type MuseumRoomId =
  | 'sub_platform'
  | 'crystal_foyer'
  | 'amber_gallery'
  | 'echo_archive'
  | 'vault_zero';

export type FlashlightMode = 'warm' | 'uv';

export type MuseumStageCue =
  | 'none'
  | 'crystal_hum'
  | 'uv_reveal'
  | 'amber_pulse'
  | 'echo_dread'
  | 'vault_unseal'
  | 'resonance_clear';

export type MuseumSfxCue =
  | 'click'
  | 'paper'
  | 'chime'
  | 'door'
  | 'uv'
  | 'sparkle'
  | 'heartbeat'
  | 'sonar';

export type MuseumMinigameId = 'amber_sonar_tune' | 'amber_forgery_audit';

export type MuseumDeathId = 'amber_mimic_glass' | 'amber_echo_lure';

export interface MuseumCastDef {
  id: string;
  /** Portrait speaker ID compatible with `PixelPortrait.tsx` */
  portraitId: string;
  name: string;
  roleTitle: string;
  species: StoryActorSpecies;
  x: number;
  y: number;
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hiddenInitially?: boolean;
}

export interface MuseumBeatAction {
  actorId: string; // 'player' | cast id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface MuseumStoryBeat {
  speakerId: string; // 'player' | cast id | 'narrator'
  speakerName: string;
  text: string; // Concise 18..52 Chinese chars
  actions?: MuseumBeatAction[];
  stageCue?: MuseumStageCue;
  sfxCue?: MuseumSfxCue;
}

export interface MuseumHotspotDef {
  id: string;
  kind: 'clue' | 'npc' | 'minigame';
  x: number; // Center X in 640x360 logical coords
  y: number; // Center Y
  w: number;
  h: number;
  label: string;
  shortHint: string;
  clueId?: string;
  testimonyId?: string;
  minigameId?: MuseumMinigameId;
  /** Highlighted especially when UV flashlight is active */
  uvEnhanced?: boolean;
  beats: MuseumStoryBeat[];
}

export interface MuseumTrapDef {
  id: MuseumDeathId;
  roomId: MuseumRoomId;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  promptTitle: string;
  promptDesc: string;
  dangerOptionLabel: string;
  safeOptionLabel: string;
  safeFeedback: string;
}

export interface MuseumDoorExit {
  side: 'left' | 'right';
  targetRoom: MuseumRoomId;
  label: string;
  requiresVaultUnlock?: boolean;
}

export interface MuseumRoomDef {
  id: MuseumRoomId;
  floorTag: string;
  name: string;
  fullTitle: string;
  subtitle: string;
  ambientHint: string;
  lockedUntilAudit?: boolean;
  defaultSpawnX: number;
  cast: MuseumCastDef[];
  hotspots: MuseumHotspotDef[];
  exits: MuseumDoorExit[];
}

export interface MuseumClueRecord {
  id: string;
  index: number; // 1..6
  roomId: MuseumRoomId;
  roomLabel: string;
  title: string;
  summary: string;
  uvNote: string;
}

export interface MuseumTestimonyRecord {
  id: string;
  actorId: string;
  portraitId: string;
  name: string;
  role: string;
  roomLabel: string;
  bio: string;
  testimony: string;
}

export interface MuseumRuleItem {
  id: string;
  number: string;
  title: string;
  text: string;
  uvAnnotation?: string;
}

export interface MuseumDeathDef {
  id: MuseumDeathId;
  code: string;
  title: string;
  subtitle: string;
  epitaph: string;
  hint: string;
  safeRoom: MuseumRoomId;
  safeX: number;
  accentHex: string;
}

export interface MuseumActMeta {
  act: 1 | 2 | 3 | 4 | 5;
  badge: string;
  shortTitle: string;
  targetRoom: MuseumRoomId;
  cue: string;
}

export interface SonarTargetSpec {
  targetFreqHz: number;
  minFreqHz: number;
  maxFreqHz: number;
  freqToleranceHz: number;
  targetPhaseDeg: number;
  phaseToleranceDeg: number;
  harmonicRatio: number;
  clueHint: string;
}

export interface ForgeryExhibitCard {
  id: string;
  code: string;
  name: string;
  era: string;
  toothCount: number;
  wingSymmetry: 'symmetric' | 'asymmetric';
  wingDesc: string;
  warmHueDesc: string;
  uvHueDesc: string;
  uvFluorescence: 'warm_gold' | 'cold_green' | 'crimson_vein';
  curatorMemo: string;
  isCounterfeit: boolean;
  violationSummary: string;
}

export interface AmberMuseumSave {
  cleared: boolean;
  rewardClaimed: boolean;
  discoveredClues: string[];
  collectedTestimonies: string[];
  completedMinigames: MuseumMinigameId[];
  discoveredDeaths: MuseumDeathId[];
  clearCount: number;
}

// ============================================================================
// Constants & Metadata
// ============================================================================

export const STORAGE_KEY = 'dongdong_amber_museum_v1';
export const AMBER_MUSEUM_FIRST_CLEAR_REWARD = 160;

export const MUSEUM_ROOM_ORDER: readonly MuseumRoomId[] = [
  'sub_platform',
  'crystal_foyer',
  'amber_gallery',
  'echo_archive',
  'vault_zero',
] as const;

export const MUSEUM_LOBBY_META = {
  title: '第 0 号展厅：琥珀回声',
  subtitle: '地底晶洞规则怪谈 · 紫晶手电验真与声纹共振悬疑剧场',
  premise:
    '福瑞小镇晶洞最深处封存着一座未编目的地下化石馆——「第 0 号展厅」。午夜零点，一颗未知年代的巨型琥珀突然传出规律心跳回声，而站台铁门上的《夜班策展守则》警告：展厅里混入了伪装成灭绝生物的拟态展品。切亮紫晶验真手电，在声纹彻底失控前查明伪品与第 0 号秘库的真相！',
  tags: [
    '实时暖光 / 紫晶 UV 手电',
    '规则怪谈 · 双死局图鉴',
    '声纹调谐 + 伪展品验真',
    '首通 +160 蜜罐币',
  ],
  firstClearReward: AMBER_MUSEUM_FIRST_CLEAR_REWARD,
};

export const MUSEUM_ENDING_META = {
  title: '琥珀回声 · 共鸣归宁',
  subtitle: '第 0 号展厅封存危机解除 · 初代琥珀守护记录归档',
  epilogue:
    '随着两件拟态伪品被蓝晶印封存、68Hz 远古共鸣频率重新锁定，零号秘库中央的巨型母体琥珀渐渐停止躁动，化作一束柔和的暖金余晖照亮整座地底晶洞。原来那段回声并非怪物苏醒，而是百年前第一代守馆人封入琥珀的地质预警信标——它在提醒后来者，切勿让偷盗晶脉的拟态体取代真正的化石馆藏。',
  curatorNote:
    '守夜老猫馆长老橘递来一枚温热的金珀徽章：「干得漂亮，年轻的策展员。只要手电还亮着，第 0 号展厅的规矩就永远不会失守。」',
};

export const MUSEUM_ACTS: Record<1 | 2 | 3 | 4 | 5, MuseumActMeta> = {
  1: {
    act: 1,
    badge: '第 1/5 幕 · 封锁站台守则',
    shortTitle: '封锁站台守则',
    targetRoom: 'sub_platform',
    cue: '在「封锁晶洞站台」细读《夜班策展守则》并与夜班策展狼陈哥交谈，可按 F 切出紫晶 UV 光！',
  },
  2: {
    act: 2,
    badge: '第 2/5 幕 · 紫晶裂隙与伪铭牌',
    shortTitle: '紫晶裂隙与伪铭牌',
    targetRoom: 'crystal_foyer',
    cue: '途经「紫晶回响门厅」勘查晶簇裂隙，再赴「琥珀标本长廊」用紫晶光扫查被篡改的铜质铭牌！',
  },
  3: {
    act: 3,
    badge: '第 3/5 幕 · 68Hz 声纹调谐',
    shortTitle: '68Hz 声纹调谐',
    targetRoom: 'echo_archive',
    cue: '前往「地下声纹档案室」操作琥珀声纹共振调谐仪，匹配远古琥珀心跳频率并解锁录音！',
  },
  4: {
    act: 4,
    badge: '第 4/5 幕 · 伪展品验真封存',
    shortTitle: '伪展品验真封存',
    targetRoom: 'amber_gallery',
    cue: '返回「琥珀标本长廊」启动伪展品验真台，对照三条夜班守则揪出 2 件拟态伪品！',
  },
  5: {
    act: 5,
    badge: '第 5/5 幕 · 零号秘库母体琥珀',
    shortTitle: '零号秘库终局',
    targetRoom: 'vault_zero',
    cue: '零号秘库青铜闸门已解锁！步入最深处稳定巨型母体琥珀，揭晓回声真源！',
  },
};

export const MUSEUM_RULES: readonly MuseumRuleItem[] = [
  {
    id: 'rule_1',
    number: '守则 01',
    title: '齿列偶律',
    text: '真品远古琥珀化石的颌骨可见齿列必为偶数（6 枚或 8 枚）；若数出奇数齿列，切勿直视其眼眶。',
    uvAnnotation: '【紫晶暗批】拟态伪品总会长出第 7 枚错位尖牙，请立即勾选封存！',
  },
  {
    id: 'rule_2',
    number: '守则 02',
    title: '翅脉对称',
    text: '真品古翼虫琥珀的左右翅脉必呈严密对称；若发现翅脉偏斜、缺折或倒生，说明标本并非真正化石。',
    uvAnnotation: '【紫晶暗批】活体拟态虫无法复制对称翅脉，验真台下原形毕露！',
  },
  {
    id: 'rule_3',
    number: '守则 03',
    title: '树脂色温',
    text: '零号层古琥珀在紫晶验真光下呈透亮暖金蜜色；若泛冷绿幽光或暗红血丝，代表内部仍在呼吸。',
    uvAnnotation: '【紫晶暗批】本馆从未收录过“冷绿萤光琥珀”，见之必为伪展品！',
  },
  {
    id: 'rule_4',
    number: '守则 04',
    title: '展柜贴面禁令',
    text: '午夜巡馆时若听见展柜玻璃内侧响起节奏敲击，严禁凑近贴面查看——玻璃后映出的不是你。',
  },
  {
    id: 'rule_5',
    number: '守则 05',
    title: '暗渠回声禁令',
    text: '声纹档案室的零号排水暗渠若传来熟人呼唤，在未锁定 68Hz 声纹共振前，切勿伏身探听。',
  },
] as const;

export const MUSEUM_CLUES: readonly MuseumClueRecord[] = [
  {
    id: 'clue_curator_rules',
    index: 1,
    roomId: 'sub_platform',
    roomLabel: 'B0 · 封锁晶洞站台',
    title: '夜班策展守则与紫晶暗批',
    summary: '站台铁门旁贴着泛黄的《夜班策展守则》，规定了齿列偶数、翅脉对称与暖金树脂三条铁律。',
    uvNote: '紫晶光下浮现老馆长的蓝墨批注：有人在今夜偷偷替换了两座展柜的化石！',
  },
  {
    id: 'clue_crystal_fracture',
    index: 2,
    roomId: 'crystal_foyer',
    roomLabel: 'B0 · 紫晶回响门厅',
    title: '紫晶折射裂隙与冷绿残屑',
    summary: '门厅中央的天然紫晶柱表面出现细密高频震裂，底座散落着不属本馆的冷绿色粘稠树脂碎屑。',
    uvNote: '声波震频锁定在 68Hz 附近，裂痕轨迹一路指向琥珀标本长廊与声纹档案室。',
  },
  {
    id: 'clue_counterfeit_plaque',
    index: 3,
    roomId: 'amber_gallery',
    roomLabel: 'B0 · 琥珀标本长廊',
    title: '被篡改的 A-04 与 A-07 铭牌',
    summary: '长廊展柜里的四座古琥珀在暖光下看似无异，唯独 A-04 与 A-07 展柜底座有新鲜撬痕。',
    uvNote: '紫晶验真光扫过展柜玻璃，A-04 显出冷绿荧光与 7 枚怪齿，A-07 显出暗红血丝与歪折翅脉！',
  },
  {
    id: 'clue_sonar_waveform',
    index: 4,
    roomId: 'echo_archive',
    roomLabel: 'B0 · 地下声纹档案室',
    title: '68Hz 远古琥珀心跳录音',
    summary: '调谐仪锁定 68Hz、相位 120° 后，尘封磁带清晰回放出百年守馆人留下的防盗警告音频。',
    uvNote: '录音揭示：唯有在验真台标记全部 2 件伪展品并加盖蓝晶封条，零号秘库才会自动解锁。',
  },
  {
    id: 'clue_forgery_audit',
    index: 5,
    roomId: 'amber_gallery',
    roomLabel: 'B0 · 琥珀标本长廊',
    title: '伪展品封存令（A-04 / A-07）',
    summary: '依据三条夜班守则精准封存 A-04 裂颌甲虫珀与 A-07 幽翼蛛蛾珀，展廊异常低鸣骤然平息。',
    uvNote: '封存令激活了地底共振回路，最深处的「第 0 号秘库」青铜闸门随之缓缓开启！',
  },
  {
    id: 'clue_vault_monolith',
    index: 6,
    roomId: 'vault_zero',
    roomLabel: 'B0 · 第 0 号秘库',
    title: '母体琥珀与初代预警信标',
    summary: '零号秘库中央矗立着两层楼高的金色母体琥珀，核心封存着初代守馆人铸造的晶脉共振音叉。',
    uvNote: '回声并非异兽低语，而是母体琥珀感知到拟态伪品混入后自动发出的守护警钟！',
  },
] as const;

export const MUSEUM_TESTIMONIES: readonly MuseumTestimonyRecord[] = [
  {
    id: 'testimony_chen_ge',
    actorId: 'chen_ge',
    portraitId: 'chenge_museum',
    name: '陈哥',
    role: '夜班策展狼',
    roomLabel: 'B0 · 封锁晶洞站台',
    bio: '值守地下展厅七年的沉稳银灰狼策展员，随身佩着双模手电与应急铜哨，最熟悉每条夜班守则。',
    testimony:
      '「零点整站台闸门就自动反锁了。我的紫晶手电借你——别忘了，按 F 切换验真光才能看清展柜里的手脚！」',
  },
  {
    id: 'testimony_deer',
    actorId: 'deer',
    portraitId: 'linlu_museum',
    name: '林鹿',
    role: '地质学者鹿',
    roomLabel: 'B0 · 紫晶回响门厅',
    bio: '专研晶洞矿脉与琥珀荧光光谱的细心梅花鹿学者，背着地质采样箱与高频测振仪。',
    testimony:
      '「天然零号琥珀在紫晶光下只会泛暖金蜜色。刚才门厅石柱震落了冷绿残屑，长廊里一定混进了活体伪品！」',
  },
  {
    id: 'testimony_penguin',
    actorId: 'penguin',
    portraitId: 'baiqi_museum',
    name: '白企',
    role: '古生物研究员企鹅',
    roomLabel: 'B0 · 地下声纹档案室',
    bio: '戴着黄铜护目镜的古生物声学研究员，痴迷远古节肢动物化石与地底回声波形记录。',
    testimony:
      '「别靠近右侧那道铁栅暗渠！先把桌上的共振调谐仪校准到 68Hz、相位 120°，就能听见初代馆长的录音！」',
  },
  {
    id: 'testimony_cat',
    actorId: 'cat',
    portraitId: 'laoju_museum',
    name: '老橘',
    role: '守夜老猫馆长',
    roomLabel: 'B0 · 琥珀标本长廊',
    bio: '驻守第 0 号展厅三十余年的橘猫老馆长，眼神锐利，掌握着零号秘库封存令与蓝晶印鉴。',
    testimony:
      '「长廊四座展柜里藏着两件拟态伪品。听完档案室录音就来验真台核对齿列、翅脉和紫晶色温，切莫直视裂玻璃！」',
  },
] as const;

export const MUSEUM_DEATH_DEFS: Record<MuseumDeathId, MuseumDeathDef> = {
  amber_mimic_glass: {
    id: 'amber_mimic_glass',
    code: 'DEAD END · A-01',
    title: '展柜贴面凝视',
    subtitle: '你违背了《守则 04》，凑近贴面窥视响起敲击声的裂缝展柜',
    epitaph:
      '玻璃倒影比你慢了半拍才抬起头。七枚错位尖牙骤然贴紧冷硬镜面，紫晶光熄灭的刹那，冰凉的粘稠树脂顺着裂隙将整条长廊悄然吞没……',
    hint: '切记《守则 04》：切勿贴面凝视敲击作响的裂缝展柜！先用紫晶光远距查验铭牌，并在验真台封存伪品。',
    safeRoom: 'amber_gallery',
    safeX: 168,
    accentHex: '#ef4444',
  },
  amber_echo_lure: {
    id: 'amber_echo_lure',
    code: 'DEAD END · A-02',
    title: '零号暗渠回声噬',
    subtitle: '你违背了《守则 05》，在未锁定声纹前伏身探向零号排水暗渠',
    epitaph:
      '暗渠下传来与陈哥一模一样的呼救声，却带着诡异的双重滞后回音。潮湿黑影沿着铁栅缝隙骤然攀上脚踝，你的声音也成了下一段循环回声……',
    hint: '切记《守则 05》：切勿轻信暗渠中的熟人呼唤！请先在声纹档案室左侧操作调谐仪锁定 68Hz 共振波。',
    safeRoom: 'echo_archive',
    safeX: 196,
    accentHex: '#a855f7',
  },
};

export const MUSEUM_TRAPS: readonly MuseumTrapDef[] = [
  {
    id: 'amber_mimic_glass',
    roomId: 'amber_gallery',
    x: 386,
    y: 208,
    w: 66,
    h: 86,
    label: '异响裂缝展柜',
    promptTitle: '叩、叩、叩……玻璃内侧传来轻敲声',
    promptDesc:
      '最右侧的裂缝展柜正微微渗出冷绿雾气，玻璃里似乎映出一张与你极其相似、却正缓缓咧开嘴角的倒影。你想怎么做？',
    dangerOptionLabel: '凑近贴面查看玻璃内侧的裂缝',
    safeOptionLabel: '牢记《守则 04》，立刻移开视线退回安全区',
    safeFeedback: '冷汗顺着耳尖滑落！你及时撤步避开凝视，玻璃内的敲击声渐渐沉寂。',
  },
  {
    id: 'amber_echo_lure',
    roomId: 'echo_archive',
    x: 492,
    y: 232,
    w: 66,
    h: 48,
    label: '零号排水暗渠',
    promptTitle: '铁栅下方飘来酷似陈哥的低声呼唤',
    promptDesc:
      '「喂……我掉进暗渠里了，快低下头把光照进来……」声音尾端带着不自然的金属重影，与《守则 05》的警示完全吻合。',
    dangerOptionLabel: '伏身贴近铁栅，把手电照进漆黑暗渠',
    safeOptionLabel: '牢记《守则 05》，无视伪造呼救并退回控制台',
    safeFeedback: '陈哥明明稳稳守在站台！你果断后退，铁栅缝隙里的幽绿反光不甘地缩回深处。',
  },
];

// ============================================================================
// Embedded Minigame Data
// ============================================================================

export const SONAR_TARGET_SPEC: SonarTargetSpec = {
  targetFreqHz: 68,
  minFreqHz: 40,
  maxFreqHz: 100,
  freqToleranceHz: 3,
  targetPhaseDeg: 120,
  phaseToleranceDeg: 14,
  harmonicRatio: 2.0,
  clueHint: '目标参数线索：地质裂隙测得主频约 68 Hz，相位偏移约 120°。',
};

export const FORGERY_EXHIBITS: readonly ForgeryExhibitCard[] = [
  {
    id: 'exhibit_a02',
    code: 'A-02',
    name: '白垩古蝉琥珀',
    era: '约 9,800 万年前',
    toothCount: 8,
    wingSymmetry: 'symmetric',
    wingDesc: '左右前翅均具 12 道细密羽脉，完全镜面对称。',
    warmHueDesc: '通透蜜糖琥珀色，内含微小远古气泡。',
    uvHueDesc: '紫晶光下泛柔和暖金蜜辉，无任何异色斑纹。',
    uvFluorescence: 'warm_gold',
    curatorMemo: '编号完整，树脂包体致密沉静。',
    isCounterfeit: false,
    violationSummary: '完全符合三条夜班守则（8 枚偶数齿 / 翅脉对称 / 暖金蜜色），确系真品。',
  },
  {
    id: 'exhibit_a04',
    code: 'A-04',
    name: '裂颌巨甲虫珀',
    era: '标签年代模糊',
    toothCount: 7,
    wingSymmetry: 'symmetric',
    wingDesc: '鞘翅纹路规整，但下颌位置异常隆起。',
    warmHueDesc: '暖光下呈深焦糖色，表面有细微划痕。',
    uvHueDesc: '紫晶光下骤现刺眼冷绿萤光，且颌骨多出一枚第 7 尖齿！',
    uvFluorescence: 'cold_green',
    curatorMemo: '底座留有崭新撬痕，似乎在午夜轻微挪动过。',
    isCounterfeit: true,
    violationSummary: '违反《守则 01》奇数齿列（7 枚）及《守则 03》冷绿幽光——系拟态伪品！',
  },
  {
    id: 'exhibit_a06',
    code: 'A-06',
    name: '羽鳞古蜻蜓珀',
    era: '约 1.1 亿年前',
    toothCount: 6,
    wingSymmetry: 'symmetric',
    wingDesc: '四翼翅脉丝毫不差，左右对称如雕版拓印。',
    warmHueDesc: '清澈金橙色，晶洞折射出淡金光晕。',
    uvHueDesc: '紫晶光下呈现纯正暖金蜜色，纹丝不动。',
    uvFluorescence: 'warm_gold',
    curatorMemo: '初代馆长亲手编目的镇馆化石之一。',
    isCounterfeit: false,
    violationSummary: '完全符合三条夜班守则（6 枚偶数齿 / 翅脉对称 / 暖金蜜色），确系真品。',
  },
  {
    id: 'exhibit_a07',
    code: 'A-07',
    name: '幽翼蛛蛾琥珀',
    era: '无入库年份',
    toothCount: 8,
    wingSymmetry: 'asymmetric',
    wingDesc: '左翅宽展而右翅向内反折缺脉，呈明显不对称畸变！',
    warmHueDesc: '暖光下呈暗琥珀红，内部影子忽隐忽现。',
    uvHueDesc: '紫晶光下浮现搏动般的暗红血丝，并伴随低沉摩擦音！',
    uvFluorescence: 'crimson_vein',
    curatorMemo: '无初代编目钢印，展柜玻璃内侧凝结着湿冷水汽。',
    isCounterfeit: true,
    violationSummary: '违反《守则 02》翅脉不对称反折及《守则 03》暗红血丝——系拟态伪品！',
  },
] as const;

// ============================================================================
// Story Cutscene Beats (Concise 18..52 Chinese chars per beat!)
// ============================================================================

export const MUSEUM_INTRO_BEATS: MuseumStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '午夜零点整，地下晶洞站台的防爆铁闸「哐当」落下。幽蓝矿脉深处，传来一声沉闷如心跳的琥珀回声。',
    actions: [
      { actorId: 'chen_ge', show: true, moveToX: 430, facing: 'left', emote: 'shock' },
      { actorId: 'player', moveToX: 168, facing: 'right' },
    ],
    stageCue: 'crystal_hum',
    sfxCue: 'door',
  },
  {
    speakerId: 'chen_ge',
    speakerName: '陈哥',
    text: '你终于赶到了！第 0 号展厅午夜突然触发自动封锁，连我巡馆七年都没听过这么清晰的心跳声。',
    actions: [{ actorId: 'chen_ge', moveToX: 404, facing: 'left', emote: 'sweat', hop: true }],
    sfxCue: 'heartbeat',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '站台灯都在闪……这声音是从展厅深处传来的？而且墙上那张《夜班策展守则》看着不太寻常。',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
    sfxCue: 'paper',
  },
  {
    speakerId: 'chen_ge',
    speakerName: '陈哥',
    text: '拿着这支双模手电！按 F 或点右上角可切换「紫晶验真光」——普通暖光看不见的暗批和伪装，它全能照出来。',
    actions: [{ actorId: 'chen_ge', pose: 'hold_tablet', emote: 'sparkle', hop: true }],
    stageCue: 'uv_reveal',
    sfxCue: 'uv',
  },
  {
    speakerId: 'chen_ge',
    speakerName: '陈哥',
    text: '记住守则铁律：别贴面看异响玻璃，也别听暗渠呼救。先读完站台守则牌，再往右侧门厅逐间彻查吧！',
    actions: [{ actorId: 'chen_ge', facing: 'left', emote: 'none' }],
  },
];

export const SONAR_LEADIN_BEATS: MuseumStoryBeat[] = [
  {
    speakerId: 'player',
    speakerName: '我',
    text: '这台黄铜示波仪还在运转，屏幕上的金色心电波形正在以某种固定频率反复搏动！',
    actions: [{ actorId: 'player', facing: 'right', emote: 'idea', hop: true }],
    stageCue: 'amber_pulse',
    sfxCue: 'sonar',
  },
  {
    speakerId: 'penguin',
    speakerName: '白企',
    text: '没错！林鹿在门厅测出的震频是 68Hz 左右，相位偏移大约 120°。快调谐探针波形与它完全重合！',
    actions: [{ actorId: 'penguin', moveToX: 392, facing: 'left', emote: 'sparkle' }],
  },
];

export const SONAR_SOLVED_BEATS: MuseumStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '68Hz 尘封磁带',
    text: '嗡——双波完美重合！老旧磁带缓缓转动，一道沉稳苍老的嗓音穿透百年静默在档案室里回荡。',
    actions: [
      { actorId: 'player', emote: 'shock', hop: true },
      { actorId: 'penguin', emote: 'sparkle', hop: true },
    ],
    stageCue: 'resonance_clear',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'narrator',
    speakerName: '初代馆长录音',
    text: '「致后来守夜人：零号母体琥珀内置 68Hz 共鸣音叉。若展廊混入拟态伪品，母体便会发出心跳警报。」',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '初代馆长录音',
    text: '「切记依齿列偶律、翅脉对称、紫晶暖金三铁律，在验真台封存全部 2 件伪展品，零号秘库闸门方会开启。」',
    stageCue: 'amber_pulse',
  },
  {
    speakerId: 'penguin',
    speakerName: '白企',
    text: '太震撼了！原来那心跳声不是怪物苏醒，而是母体琥珀发出的防盗警钟！快回「琥珀标本长廊」启动验真台吧！',
    actions: [{ actorId: 'penguin', hop: true, emote: 'idea' }],
    sfxCue: 'click',
  },
];

export const AUDIT_LEADIN_BEATS: MuseumStoryBeat[] = [
  {
    speakerId: 'cat',
    speakerName: '老橘',
    text: '录音已经拿到了吧？这台验真台配有暖光与紫晶双灯，四座展柜的切片档案都已摊开在案头。',
    actions: [{ actorId: 'cat', moveToX: 162, facing: 'right', emote: 'idea' }],
    stageCue: 'uv_reveal',
    sfxCue: 'paper',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '好！我这就对照齿列数、翅脉对称与紫晶荧光三条守则，把藏在展廊里的 2 件拟态伪品全部揪出来！',
    actions: [{ actorId: 'player', emote: 'sparkle', hop: true }],
  },
];

export const AUDIT_SOLVED_BEATS: MuseumStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '两枚蓝晶封条稳稳压下！A-04 与 A-07 展柜内的幽绿与暗红异光骤然熄灭，地底石门传来轰鸣解锁声！',
    actions: [
      { actorId: 'player', emote: 'sparkle', hop: true },
      { actorId: 'cat', emote: 'sparkle', hop: true },
    ],
    stageCue: 'vault_unseal',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'cat',
    speakerName: '老橘',
    text: '精准无误！裂颌甲虫珀多出第 7 枚怪齿还泛冷绿光，幽翼蛛蛾珀翅脉反折又渗暗红血丝，全被你锁死了。',
    actions: [{ actorId: 'cat', facing: 'right', emote: 'idea' }],
    sfxCue: 'chime',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '声纹档案室右侧通往「第 0 号秘库」的青铜闸门已经打开！我去最后稳住那颗巨型母体琥珀！',
    actions: [{ actorId: 'player', facing: 'right', hop: true }],
    sfxCue: 'door',
  },
];

export const VAULT_FINALE_BEATS: MuseumStoryBeat[] = [
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '青铜共鸣柱逐一亮起，两层楼高的巨型金色母体琥珀悬浮在晶洞穹顶中央，内部封着一枚闪耀的黄铜音叉。',
    actions: [
      { actorId: 'player', moveToX: 248, facing: 'right', emote: 'shock' },
      { actorId: 'chen_ge', show: true, moveToX: 152, facing: 'right', emote: 'sparkle' },
      { actorId: 'cat', show: true, moveToX: 468, facing: 'left', emote: 'sparkle' },
    ],
    stageCue: 'amber_pulse',
    sfxCue: 'sonar',
  },
  {
    speakerId: 'player',
    speakerName: '我',
    text: '将 68Hz 共鸣密钥接入青铜底座，再把蓝晶封存印扣上回声锁——母体琥珀，可以安心沉睡了！',
    actions: [{ actorId: 'player', moveToX: 286, facing: 'right', emote: 'sparkle', hop: true }],
    stageCue: 'resonance_clear',
    sfxCue: 'chime',
  },
  {
    speakerId: 'narrator',
    speakerName: '旁白',
    text: '嗡——一圈圈清越温暖的金色音波涤荡整座地下馆藏，诡异重影尽数消散，晶洞穹顶洒下宁静星芒。',
    stageCue: 'resonance_clear',
    sfxCue: 'sparkle',
  },
  {
    speakerId: 'chen_ge',
    speakerName: '陈哥',
    text: '站台铁闸恢复供电了！多亏你守住了全部夜班规矩，既没中拟态体的圈套，又帮老馆长解开了百年心结。',
    actions: [{ actorId: 'chen_ge', moveToX: 196, facing: 'right', hop: true, emote: 'sparkle' }],
  },
  {
    speakerId: 'cat',
    speakerName: '老橘',
    text: '第 0 号展厅从今夜起重新归于安宁。收下这笔策展荣誉赏金吧——欢迎随时再回晶洞听琥珀回声！',
    actions: [{ actorId: 'cat', moveToX: 432, facing: 'left', emote: 'sparkle', hop: true }],
    sfxCue: 'sparkle',
  },
];

// ============================================================================
// 5 Exploreable Museum Rooms
// ============================================================================

export const MUSEUM_ROOMS: Record<MuseumRoomId, MuseumRoomDef> = {
  sub_platform: {
    id: 'sub_platform',
    floorTag: 'SUB-0 · 入口站台',
    name: '封锁晶洞站台',
    fullTitle: '地下 0 层 · 封锁晶洞站台',
    subtitle: '自动落闸的旧矿轨站台，贴着泛黄的《夜班策展守则》',
    ambientHint: '按 F 切换紫晶 UV 手电，可照出守则板上的隐藏蓝墨暗批！',
    defaultSpawnX: 170,
    cast: [
      {
        id: 'chen_ge',
        portraitId: 'chenge_museum',
        name: '陈哥',
        roleTitle: '夜班策展狼',
        species: 'wolf_officer',
        x: 422,
        y: 282,
        facing: 'left',
      },
    ],
    hotspots: [
      {
        id: 'hs_curator_rules',
        kind: 'clue',
        x: 274,
        y: 178,
        w: 64,
        h: 68,
        label: '查验《夜班策展守则》',
        shortHint: '查看五条夜班铁律与紫晶 UV 暗批',
        clueId: 'clue_curator_rules',
        uvEnhanced: true,
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '泛黄纸页上写着五条守则：真品必为偶数齿列、翅脉对称、紫晶下呈暖金蜜色；切忌贴面看玻璃或听暗渠！',
            actions: [{ actorId: 'player', emote: 'idea' }],
            stageCue: 'uv_reveal',
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '等等——在紫晶验真光照射下，纸背竟透出蓝墨暗批：「今夜有人偷换了 2 座展柜，冷绿与暗红皆是拟态体！」',
            actions: [{ actorId: 'player', hop: true, emote: 'shock' }],
            stageCue: 'uv_reveal',
            sfxCue: 'uv',
          },
          {
            speakerId: 'chen_ge',
            speakerName: '陈哥',
            text: '老馆长的亲笔密批！我把守则同步录入你的便携卷宗了，随时按 Tab 或点上方「守则」对照查验！',
            actions: [{ actorId: 'chen_ge', facing: 'left', emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'hs_talk_chen_ge',
        kind: 'npc',
        x: 422,
        y: 249,
        w: 38,
        h: 66,
        label: '询问夜班策展狼·陈哥',
        shortHint: '了解午夜封锁经过与手电用法',
        testimonyId: 'testimony_chen_ge',
        beats: [
          {
            speakerId: 'chen_ge',
            speakerName: '陈哥',
            text: '零点前十分钟我还巡过长廊，一切风平浪静。可零点钟声一响，最深处便传来低频心跳，站台闸门随即反锁。',
            actions: [{ actorId: 'chen_ge', facing: 'left', emote: 'sweat' }],
            sfxCue: 'click',
          },
          {
            speakerId: 'chen_ge',
            speakerName: '陈哥',
            text: '我守在站台防着退路失守。你拿着双模手电往右去「紫晶回响门厅」，林鹿正在那边测晶柱震频！',
            actions: [{ actorId: 'chen_ge', emote: 'sparkle' }],
          },
        ],
      },
    ],
    exits: [
      {
        side: 'right',
        targetRoom: 'crystal_foyer',
        label: '紫晶门厅',
      },
    ],
  },

  crystal_foyer: {
    id: 'crystal_foyer',
    floorTag: 'SUB-0 · 晶洞中庭',
    name: '紫晶回响门厅',
    fullTitle: '地下 0 层 · 紫晶回响门厅',
    subtitle: '巨型青紫晶簇拱卫的地底穹顶，共振声波正让石柱微微轻颤',
    ambientHint: '用紫晶光扫过中央晶簇检台，可看清异常荧光残屑！',
    defaultSpawnX: 112,
    cast: [
      {
        id: 'deer',
        portraitId: 'linlu_museum',
        name: '林鹿',
        roleTitle: '地质学者鹿',
        species: 'angora_bunny',
        x: 454,
        y: 282,
        facing: 'left',
      },
    ],
    hotspots: [
      {
        id: 'hs_crystal_fracture',
        kind: 'clue',
        x: 318,
        y: 204,
        w: 80,
        h: 76,
        label: '勘查紫晶裂隙与残屑',
        shortHint: '检测晶簇震频与冷绿树脂残屑',
        clueId: 'clue_crystal_fracture',
        uvEnhanced: true,
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '紫晶柱底座的测振表死死停在 68Hz，地面还沾着几滴不寻常的冷绿色粘稠树脂碎屑！',
            actions: [{ actorId: 'player', emote: 'idea', hop: true }],
            stageCue: 'crystal_hum',
            sfxCue: 'chime',
          },
          {
            speakerId: 'deer',
            speakerName: '林鹿',
            text: '没错！天然零号古琥珀绝不会发冷绿光。那些残屑像是什么活物蜕壳时沿着长廊一路滴落下来的！',
            actions: [{ actorId: 'deer', facing: 'left', emote: 'shock' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '68Hz 的震频数据很关键！我记下这个数值，接着去右侧的「琥珀标本长廊」核查展柜！',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'hs_talk_deer',
        kind: 'npc',
        x: 454,
        y: 249,
        w: 38,
        h: 66,
        label: '询问地质学者·林鹿',
        shortHint: '获取琥珀紫晶荧光与 68Hz 频段线索',
        testimonyId: 'testimony_deer',
        beats: [
          {
            speakerId: 'deer',
            speakerName: '林鹿',
            text: '我用光谱仪核对过历史记录：真品零号古琥珀在紫晶光下只泛暖金蜜色，泛冷绿或血丝的统统不对劲！',
            actions: [{ actorId: 'deer', facing: 'left', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'deer',
            speakerName: '林鹿',
            text: '白企在更里头的「地下声纹档案室」校准磁带。若想听清回声的含义，记得带上 68Hz 这个频点去找他！',
            actions: [{ actorId: 'deer', emote: 'sparkle' }],
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'sub_platform', label: '封锁站台' },
      { side: 'right', targetRoom: 'amber_gallery', label: '琥珀长廊' },
    ],
  },

  amber_gallery: {
    id: 'amber_gallery',
    floorTag: 'SUB-0 · 主展厅',
    name: '琥珀标本长廊',
    fullTitle: '地下 0 层 · 琥珀标本长廊',
    subtitle: '四座黄铜玻璃展柜林立，紫晶光下藏着令人脊背发凉的破绽',
    ambientHint: '紫晶光下可看清伪展柜标记！切忌贴面凝视右侧异响裂缝展柜！',
    defaultSpawnX: 112,
    cast: [
      {
        id: 'cat',
        portraitId: 'laoju_museum',
        name: '老橘',
        roleTitle: '守夜老猫馆长',
        species: 'fold_cat',
        x: 176,
        y: 282,
        facing: 'right',
      },
    ],
    hotspots: [
      {
        id: 'hs_counterfeit_plaque',
        kind: 'clue',
        x: 252,
        y: 208,
        w: 66,
        h: 86,
        label: '紫晶扫查展柜铭牌',
        shortHint: '对比 A-02 至 A-07 展柜底座与荧光异常',
        clueId: 'clue_counterfeit_plaque',
        uvEnhanced: true,
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '普通暖光下四座展柜几乎一模一样……但切出紫晶验真光一扫，A-04 与 A-07 的铜牌底座竟全是新鲜撬痕！',
            actions: [{ actorId: 'player', emote: 'shock', hop: true }],
            stageCue: 'uv_reveal',
            sfxCue: 'uv',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: 'A-04 隐约泛出冷绿萤光，A-07 展柜内壁竟有一道暗红脉纹在缓慢搏动——它们绝不是死去的化石！',
            actions: [{ actorId: 'player', emote: 'idea' }],
            sfxCue: 'heartbeat',
          },
          {
            speakerId: 'cat',
            speakerName: '老橘',
            text: '眼光很毒嘛！先去右侧「声纹档案室」把 68Hz 录音解出来，确认封存程序后再回到中央验真台盖印！',
            actions: [{ actorId: 'cat', facing: 'right', emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'hs_forgery_audit',
        kind: 'minigame',
        x: 320,
        y: 222,
        w: 40,
        h: 64,
        label: '启动伪展品验真台',
        shortHint: '对照三条守则标记 2 件伪展品以解封零号秘库',
        clueId: 'clue_forgery_audit',
        minigameId: 'amber_forgery_audit',
        beats: [],
      },
      {
        id: 'hs_talk_cat',
        kind: 'npc',
        x: 176,
        y: 249,
        w: 38,
        h: 66,
        label: '询问守夜馆长·老橘',
        shortHint: '了解展柜秘闻与蓝晶封存令',
        testimonyId: 'testimony_cat',
        beats: [
          {
            speakerId: 'cat',
            speakerName: '老橘',
            text: '别被最右边那座敲玻璃的裂缝展柜骗了。只要你不贴面直视它，它就永远出不了那层铅化玻璃。',
            actions: [{ actorId: 'cat', facing: 'right', emote: 'idea' }],
            sfxCue: 'click',
          },
          {
            speakerId: 'cat',
            speakerName: '老橘',
            text: '四件展品里恰好有两件是拟态伪品。用验真台的紫晶灯逐一比对齿列、翅脉和色温，就能开启第 0 号秘库！',
            actions: [{ actorId: 'cat', emote: 'sparkle' }],
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'crystal_foyer', label: '紫晶门厅' },
      { side: 'right', targetRoom: 'echo_archive', label: '声纹档案室' },
    ],
  },

  echo_archive: {
    id: 'echo_archive',
    floorTag: 'SUB-0 · 声学密室',
    name: '地下声纹档案室',
    fullTitle: '地下 0 层 · 地下声纹档案室',
    subtitle: '满墙磁带与双频示波控制台，右侧暗渠不断回荡怪异低语',
    ambientHint: '校准 68Hz / 120° 声纹调谐仪！切勿伏身探听右侧零号暗渠！',
    defaultSpawnX: 118,
    cast: [
      {
        id: 'penguin',
        portraitId: 'baiqi_museum',
        name: '白企',
        roleTitle: '古生物研究员企鹅',
        species: 'owl_teacher',
        x: 368,
        y: 282,
        facing: 'left',
      },
    ],
    hotspots: [
      {
        id: 'hs_sonar_console',
        kind: 'minigame',
        x: 122,
        y: 214,
        w: 68,
        h: 62,
        label: '操作声纹共振调谐仪',
        shortHint: '匹配 68Hz / 120° 远古琥珀心跳波形',
        clueId: 'clue_sonar_waveform',
        minigameId: 'amber_sonar_tune',
        beats: [],
      },
      {
        id: 'hs_talk_penguin',
        kind: 'npc',
        x: 368,
        y: 249,
        w: 38,
        h: 66,
        label: '询问古生物研究员·白企',
        shortHint: '获取声纹调谐参数与暗渠警告',
        testimonyId: 'testimony_penguin',
        beats: [
          {
            speakerId: 'penguin',
            speakerName: '白企',
            text: '我刚截获这段地底回声时差点吓掉护目镜——它的基频稳得惊人，林鹿测得大约 68Hz，相位在 120° 上下！',
            actions: [{ actorId: 'penguin', facing: 'left', emote: 'idea', hop: true }],
            sfxCue: 'sonar',
          },
          {
            speakerId: 'penguin',
            speakerName: '白企',
            text: '还有，右侧那个排水暗渠刚冒出酷似陈哥的声音喊我过去，我可没上当！咱们先调通示波台再说！',
            actions: [{ actorId: 'penguin', emote: 'sweat' }],
          },
        ],
      },
    ],
    exits: [
      { side: 'left', targetRoom: 'amber_gallery', label: '琥珀长廊' },
      {
        side: 'right',
        targetRoom: 'vault_zero',
        label: '第 0 号秘库',
        requiresVaultUnlock: true,
      },
    ],
  },

  vault_zero: {
    id: 'vault_zero',
    floorTag: 'SUB-0 · 终极密库',
    name: '第 0 号秘库',
    fullTitle: '地下 0 层 · 第 0 号秘库',
    subtitle: '巨型金色母体琥珀静静矗立于晶脉共鸣穹顶中央',
    ambientHint: '走近中央巨型母体琥珀，接入 68Hz 共鸣密钥完成终局封存！',
    lockedUntilAudit: true,
    defaultSpawnX: 130,
    cast: [
      {
        id: 'chen_ge',
        portraitId: 'chenge_museum',
        name: '陈哥',
        roleTitle: '夜班策展狼',
        species: 'wolf_officer',
        x: 152,
        y: 282,
        facing: 'right',
        hiddenInitially: true,
      },
      {
        id: 'cat',
        portraitId: 'laoju_museum',
        name: '老橘',
        roleTitle: '守夜老猫馆长',
        species: 'fold_cat',
        x: 468,
        y: 282,
        facing: 'left',
        hiddenInitially: true,
      },
    ],
    hotspots: [
      {
        id: 'hs_vault_monolith',
        kind: 'clue',
        x: 320,
        y: 204,
        w: 86,
        h: 102,
        label: '稳定巨型母体琥珀',
        shortHint: '接入 68Hz 共鸣锁与蓝晶封存印，揭晓第 0 号秘库真相',
        clueId: 'clue_vault_monolith',
        uvEnhanced: true,
        beats: [],
      },
    ],
    exits: [{ side: 'left', targetRoom: 'echo_archive', label: '声纹档案室' }],
  },
};

// ============================================================================
// Save Persistence (Strict Sanitization + Persist-Before-Reward)
// ============================================================================

const VALID_CLUE_IDS: ReadonlySet<string> = new Set(MUSEUM_CLUES.map((c) => c.id));
const VALID_TESTIMONY_IDS: ReadonlySet<string> = new Set(MUSEUM_TESTIMONIES.map((t) => t.id));
const VALID_MINIGAME_IDS: ReadonlySet<MuseumMinigameId> = new Set<MuseumMinigameId>([
  'amber_sonar_tune',
  'amber_forgery_audit',
]);
const VALID_DEATH_IDS: ReadonlySet<MuseumDeathId> = new Set<MuseumDeathId>([
  'amber_mimic_glass',
  'amber_echo_lure',
]);

export const DEFAULT_AMBER_MUSEUM_SAVE: AmberMuseumSave = {
  cleared: false,
  rewardClaimed: false,
  discoveredClues: [],
  collectedTestimonies: [],
  completedMinigames: [],
  discoveredDeaths: [],
  clearCount: 0,
};

function sanitizeStringList(raw: unknown, allowed: ReadonlySet<string>): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && allowed.has(item)) {
      seen.add(item);
    }
  }
  return Array.from(seen);
}

function sanitizeClearCount(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

function cloneDefaultSave(): AmberMuseumSave {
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

export function loadAmberMuseumSave(): AmberMuseumSave {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return cloneDefaultSave();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return cloneDefaultSave();
    }
    const rec = parsed as Record<string, unknown>;
    const own = (key: string): unknown =>
      Object.prototype.hasOwnProperty.call(rec, key) ? rec[key] : undefined;

    return {
      cleared: own('cleared') === true,
      rewardClaimed: own('rewardClaimed') === true,
      discoveredClues: sanitizeStringList(own('discoveredClues'), VALID_CLUE_IDS),
      collectedTestimonies: sanitizeStringList(own('collectedTestimonies'), VALID_TESTIMONY_IDS),
      completedMinigames: sanitizeStringList(
        own('completedMinigames'),
        VALID_MINIGAME_IDS
      ) as MuseumMinigameId[],
      discoveredDeaths: sanitizeStringList(
        own('discoveredDeaths'),
        VALID_DEATH_IDS
      ) as MuseumDeathId[],
      clearCount: sanitizeClearCount(own('clearCount')),
    };
  } catch {
    return cloneDefaultSave();
  }
}

export function trySaveAmberMuseumSave(next: AmberMuseumSave): {
  save: AmberMuseumSave;
  persisted: boolean;
} {
  const sanitized: AmberMuseumSave = {
    cleared: next.cleared === true,
    rewardClaimed: next.rewardClaimed === true,
    discoveredClues: sanitizeStringList(next.discoveredClues, VALID_CLUE_IDS),
    collectedTestimonies: sanitizeStringList(next.collectedTestimonies, VALID_TESTIMONY_IDS),
    completedMinigames: sanitizeStringList(
      next.completedMinigames,
      VALID_MINIGAME_IDS
    ) as MuseumMinigameId[],
    discoveredDeaths: sanitizeStringList(
      next.discoveredDeaths,
      VALID_DEATH_IDS
    ) as MuseumDeathId[],
    clearCount: sanitizeClearCount(next.clearCount),
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { save: sanitized, persisted: false };
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    try {
      window.dispatchEvent(new Event('dongdong:amber-museum-changed'));
    } catch {
      // Ignore post-write event dispatch errors
    }
    return { save: sanitized, persisted: true };
  } catch {
    return { save: sanitized, persisted: false };
  }
}

export function saveAmberMuseumSave(next: AmberMuseumSave): AmberMuseumSave {
  return trySaveAmberMuseumSave(next).save;
}

export function isAmberMuseumCleared(): boolean {
  return loadAmberMuseumSave().cleared;
}

export function recordAmberMuseumClue(clueId: string): AmberMuseumSave {
  const cur = loadAmberMuseumSave();
  if (typeof clueId !== 'string' || !VALID_CLUE_IDS.has(clueId)) return cur;
  if (cur.discoveredClues.includes(clueId)) return cur;
  return saveAmberMuseumSave({
    ...cur,
    discoveredClues: [...cur.discoveredClues, clueId],
  });
}

export function recordAmberMuseumTestimony(testimonyId: string): AmberMuseumSave {
  const cur = loadAmberMuseumSave();
  if (typeof testimonyId !== 'string' || !VALID_TESTIMONY_IDS.has(testimonyId)) return cur;
  if (cur.collectedTestimonies.includes(testimonyId)) return cur;
  return saveAmberMuseumSave({
    ...cur,
    collectedTestimonies: [...cur.collectedTestimonies, testimonyId],
  });
}

export function recordAmberMuseumMinigame(gameId: MuseumMinigameId): AmberMuseumSave {
  const cur = loadAmberMuseumSave();
  if (typeof gameId !== 'string' || !VALID_MINIGAME_IDS.has(gameId)) return cur;
  if (cur.completedMinigames.includes(gameId)) return cur;
  return saveAmberMuseumSave({
    ...cur,
    completedMinigames: [...cur.completedMinigames, gameId],
  });
}

export function recordAmberMuseumDeath(deathId: MuseumDeathId): {
  save: AmberMuseumSave;
  isNew: boolean;
} {
  const cur = loadAmberMuseumSave();
  if (typeof deathId !== 'string' || !VALID_DEATH_IDS.has(deathId)) {
    return { save: cur, isNew: false };
  }
  if (cur.discoveredDeaths.includes(deathId)) {
    return { save: cur, isNew: false };
  }
  const { save, persisted } = trySaveAmberMuseumSave({
    ...cur,
    discoveredDeaths: [...cur.discoveredDeaths, deathId],
  });
  return { save: persisted ? save : cur, isNew: persisted };
}

/**
 * STRICT persist-before-reward clear recorder:
 * - Only returns `isFirstClear: true` when `localStorage` write succeeded (`persisted`)
 *   AND `rewardClaimed` was previously `false`.
 * - Callers MUST check `persisted && isFirstClear` before crediting Honey Coins.
 */
export function recordAmberMuseumClear(): {
  save: AmberMuseumSave;
  persisted: boolean;
  isFirstClear: boolean;
} {
  const cur = loadAmberMuseumSave();
  const wouldBeFirstClear = !cur.rewardClaimed;
  const { save: saved, persisted } = trySaveAmberMuseumSave({
    ...cur,
    cleared: true,
    rewardClaimed: true,
    discoveredClues: Array.from(
      new Set([...cur.discoveredClues, ...MUSEUM_CLUES.map((c) => c.id)])
    ),
    completedMinigames: Array.from(
      new Set<MuseumMinigameId>([
        ...cur.completedMinigames,
        'amber_sonar_tune',
        'amber_forgery_audit',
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

export function computeMuseumAct(
  clues: readonly string[],
  minigames: readonly string[]
): 1 | 2 | 3 | 4 | 5 {
  const auditDone =
    minigames.includes('amber_forgery_audit') || clues.includes('clue_forgery_audit');
  if (auditDone) return 5;
  const sonarDone =
    minigames.includes('amber_sonar_tune') || clues.includes('clue_sonar_waveform');
  if (sonarDone) return 4;
  const plaqueDone = clues.includes('clue_counterfeit_plaque');
  if (plaqueDone) return 3;
  const rulesDone = clues.includes('clue_curator_rules');
  if (rulesDone) return 2;
  return 1;
}

export function resolveMuseumTargetRoom(
  clues: readonly string[],
  minigames: readonly string[]
): MuseumRoomId {
  const act = computeMuseumAct(clues, minigames);
  if (
    act === 2 &&
    clues.includes('clue_crystal_fracture') &&
    !clues.includes('clue_counterfeit_plaque')
  ) {
    return 'amber_gallery';
  }
  return MUSEUM_ACTS[act].targetRoom;
}
