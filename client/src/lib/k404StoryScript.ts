/**
 * 《K404 次 · 午夜规则怪谈列车》 Pure Story-Driven Exploration & Clue-Deduction Theater Script
 *
 * Design principles:
 * - Relaxing, atmospheric cozy-suspense mystery: walk freely, inspect glowing clues, enjoy pixel acting!
 * - Zero punishing mechanics, zero SAN loss, zero failure states — 100% story & exploration driven.
 * - Organic linkage to OFFICIAL_RULES, TRUTH_NOTES, and TRAIN_ANOMALIES in anomalyTrainData.ts.
 */

import type {
  StoryActorPose,
  StoryActorSpecies,
  StoryEmoteId,
} from './storyTheaterTypes';

export interface K404CastActorDef {
  id: string;
  name: string;
  species: StoryActorSpecies;
  x: number; // 70..560
  y: number; // 268..288 (aligned to TRAIN_FLOOR_Y = 278)
  facing: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  tintOutfit?: string;
  hiddenInitially?: boolean;
}

export interface K404BeatAction {
  actorId: string; // 'player' or a cast actor id
  moveToX?: number;
  facing?: 'left' | 'right';
  pose?: StoryActorPose;
  emote?: StoryEmoteId;
  hop?: boolean;
  show?: boolean;
  hide?: boolean;
}

export interface K404StoryBeat {
  speakerId: string; // 'player' | cast actor id | 'narrator'
  speakerName: string; // For 'player', MidnightTrainGame substitutes player's character name
  text: string; // Compact, vivid Chinese line (16..52 chars for crisp floating speech bubbles)
  actions?: K404BeatAction[];
  /** Purely atmospheric visual cue during this beat (never damages player) */
  stageCue?:
    | 'none'
    | 'flicker'
    | 'blackout_brief'
    | 'red_glow'
    | 'mist_drift'
    | 'steam_hiss'
    | 'dawn_burst';
  /** Optional subtle SFX cue */
  sfxCue?: 'click' | 'paper' | 'flicker' | 'knock' | 'unlock' | 'dawn';
}

export interface K404CluePoint {
  id: string;
  x: number; // 70..560
  y: number; // 175..270 (clickable hotspot center)
  w: number;
  h: number;
  emoji: string;
  label: string;
  shortHint: string;
  required: boolean;
  noteId?: string; // Links to TRUTH_NOTES id in anomalyTrainData.ts
  anomalyId?: string; // Links to TRAIN_ANOMALIES id in anomalyTrainData.ts
  extraAnomalyIds?: string[]; // Additional linked TRAIN_ANOMALIES ids discovered alongside anomalyId
  beats: K404StoryBeat[];
}

export interface K404CarriageChapter {
  index: number; // 0..5
  code: string; // '01号车厢' .. '06号车厢'
  name: string;
  subtitle: string;
  ambientHint: string;
  /** Default visual settings for anomalyTrainRenderer.ts */
  defaultDark: boolean;
  faucetRedInitial?: boolean;
  /** Cast NPCs standing/acting inside this carriage */
  cast: K404CastActorDef[];
  /** Opening mini-performance when entering the carriage (3..5 beats) */
  introBeats: K404StoryBeat[];
  /** 2..3 interactive clues/rules to walk over and investigate */
  clues: K404CluePoint[];
  /** Short celebration/transition performance once all required clues are discovered (2..4 beats) */
  clearBeats: K404StoryBeat[];
  /** Label on the unlocked right-side exit door */
  nextDoorLabel: string;
}

export interface K404LobbyCastTag {
  name: string;
  role: string;
  species: StoryActorSpecies;
}

export interface K404LobbyMeta {
  title: string;
  subtitle: string;
  premise: string;
  tags: string[];
  castPreview: K404LobbyCastTag[];
}

// ============================================================================
// Spoiler-Free Lobby Metadata
// ============================================================================

export const K404_LOBBY_META: K404LobbyMeta = {
  title: 'K404 次 · 午夜规则怪谈列车',
  subtitle: '六节车厢 · 像素推理漫步剧场',
  premise:
    '零点刚过，绿皮列车悄然驶入松林夜雾。沿着六节灯火摇曳的车厢缓缓前行，对照守则手册与前人留下的铅笔批注，聆听同行旅人的低语，揭开这班午夜专列迟迟未到站的秘密。',
  tags: ['纯剧情探索', '微恐悬疑推理', '无惩罚无失败', '六节车厢演出'],
  castPreview: [
    { name: '伯恩', role: '老猫头鹰旅人', species: 'owl_teacher' },
    { name: '林铃', role: '雪狐乘客', species: 'snow_fox' },
    { name: '福伯', role: '餐车老厨师', species: 'elder_shiba' },
    { name: '苏菲', role: '软卧波斯猫', species: 'persian_cat' },
    { name: '陆沉', role: '银狼巡检员', species: 'wolf_officer' },
    { name: '阿邮', role: '夜班邮差猫头鹰', species: 'courier_owl' },
  ],
};

// ============================================================================
// 6 Theatrical Carriages (Pure Exploration, Zero Hardcore Mechanics)
// ============================================================================

export const K404_CARRIAGE_CHAPTERS: K404CarriageChapter[] = [
  // --------------------------------------------------------------------------
  // Carriage 0: 01号车厢 · 午夜硬座车厢
  // --------------------------------------------------------------------------
  {
    index: 0,
    code: '01号车厢',
    name: '午夜硬座车厢',
    subtitle: '00:04 · 雾入深山隧道',
    ambientHint:
      '日光灯管轻轻嗡鸣，松林剪影在窗外飞掠。走近亮起微光的线索，先看看 12 号座的乘客须知吧。',
    defaultDark: true,
    cast: [
      {
        id: 'owl_passenger',
        name: '伯恩',
        species: 'owl_teacher',
        x: 152,
        y: 278,
        facing: 'right',
        pose: 'hold_tablet',
        emote: 'none',
      },
      {
        id: 'fox_girl',
        name: '林铃',
        species: 'snow_fox',
        x: 344,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'sweat',
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '铁轨发出悠长轻响，K404 次列车在零点浓雾中缓缓驶离站台。',
        stageCue: 'mist_drift',
      },
      {
        speakerId: 'owl_passenger',
        speakerName: '伯恩',
        text: '奇怪，老怀表怎么又卡死在 00:04 了？……咳，就当铁路局免费送咱们加时夜游吧。',
        actions: [
          { actorId: 'owl_passenger', facing: 'right', emote: 'idea' },
          { actorId: 'player', facing: 'right' },
        ],
      },
      {
        speakerId: 'fox_girl',
        speakerName: '林铃',
        text: '刚才头顶的灯闪了一下……你看 12 号茶桌上，放着一本乘客须知！',
        actions: [
          { actorId: 'fox_girl', moveToX: 318, facing: 'left', hop: true, emote: 'sweat' },
        ],
        stageCue: 'flicker',
        sfxCue: 'flicker',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '别慌，我们先把车厢里的守则和线索看清楚，再往前走。',
        actions: [
          { actorId: 'player', facing: 'right', emote: 'sparkle' },
          { actorId: 'owl_passenger', emote: 'none' },
        ],
      },
    ],
    clues: [
      {
        id: 'seat12_manual',
        x: 196,
        y: 218,
        w: 66,
        h: 64,
        emoji: '◆',
        label: '乘客须知手册',
        shortHint: '翻阅 12 号茶桌上的《K404 次乘客安全守则》',
        required: true,
        anomalyId: 'anomaly_blackout_3s',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '守则第一条写着：进隧道偶发三秒停电，原地闭眼装睡就好。',
            actions: [{ actorId: 'player', pose: 'hold_tablet', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'owl_passenger',
            speakerName: '伯恩',
            text: '下面还有第二、三条——硬座只到 42 号，餐车要认准金色圆徽！',
            actions: [{ actorId: 'owl_passenger', moveToX: 164, facing: 'right', emote: 'none' }],
          },
          {
            speakerId: 'fox_girl',
            speakerName: '林铃',
            text: '嘘——灯管开始抖了！快按守则说的闭上眼睛，数三下别动！',
            actions: [
              { actorId: 'fox_girl', facing: 'left', emote: 'shock', hop: true },
              { actorId: 'player', pose: 'idle' },
            ],
            stageCue: 'blackout_brief',
            sfxCue: 'flicker',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '三秒死寂里，冰冷脚步停在你肩旁轻数“41、42……44”；随即灯光啪地亮回原样。',
            stageCue: 'none',
          },
          {
            speakerId: 'owl_passenger',
            speakerName: '伯恩',
            text: '不错，没把咱们算进超载名单——好歹省了一张冥界站票钱。',
            actions: [
              { actorId: 'owl_passenger', emote: 'sparkle' },
              { actorId: 'fox_girl', emote: 'sparkle' },
            ],
          },
        ],
      },
      {
        id: 'seat44_note',
        x: 452,
        y: 216,
        w: 68,
        h: 68,
        emoji: '◆',
        label: '44号座铅笔批注',
        shortHint: '查看车尾多出的 44 号座与搪瓷杯底的纸条',
        required: true,
        noteId: 'note_01_seat44',
        anomalyId: 'anomaly_seat44',
        beats: [
          {
            speakerId: 'fox_girl',
            speakerName: '林铃',
            text: '等等！硬座只编到 42 号，车尾怎么多出 44 号座……椅背影子刚刚是不是站起来了？！',
            actions: [
              { actorId: 'fox_girl', moveToX: 396, facing: 'right', emote: 'shock', hop: true },
            ],
            stageCue: 'red_glow',
            sfxCue: 'flicker',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '别回头看它！茶杯底压着铅笔纸条……不对，这撇捺笔迹怎么和我自己一模一样？！',
            actions: [{ actorId: 'player', pose: 'hold_envelope', emote: 'shock' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '潦草字迹透着冷汗：「别在灯灭时回头！44号座上坐的，是上一轮没下车的你。」',
            stageCue: 'flicker',
          },
          {
            speakerId: 'owl_passenger',
            speakerName: '伯恩',
            text: '收好吧。在这趟车上，前人拿命换来的批注，可比官方守则靠谱一万倍。',
            actions: [
              { actorId: 'owl_passenger', facing: 'right', emote: 'idea' },
              { actorId: 'player', pose: 'idle' },
            ],
          },
        ],
      },
      {
        id: 'window_frost',
        x: 316,
        y: 186,
        w: 62,
        h: 68,
        emoji: '◆',
        label: '车窗倒影与拉环',
        shortHint: '观察霜窗倒影与头顶逆向轻晃的皮质拉环',
        required: true,
        anomalyId: 'anomaly_swaying_straps',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '列车在减速，头顶皮质拉环却逆着惯性狂晃……霜窗里映出的铁轨居然是血红色的！',
            actions: [{ actorId: 'player', emote: 'shock' }],
            stageCue: 'red_glow',
          },
          {
            speakerId: 'fox_girl',
            speakerName: '林铃',
            text: '玻璃上浮出半枚卡在 00:04 的铜怀表虚影！我们是不是被困进午夜循环里了？！',
            actions: [{ actorId: 'fox_girl', facing: 'left', emote: 'sweat', hop: true }],
            stageCue: 'mist_drift',
          },
          {
            speakerId: 'owl_passenger',
            speakerName: '伯恩',
            text: '眼尖！把那枚倒转怀表的擒纵销拨回 23:55，表里两层的夹缝才会显形。',
            actions: [{ actorId: 'owl_passenger', emote: 'idea', hop: true }],
            sfxCue: 'click',
          },
        ],
      },
    ],
    clearBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '咔嗒一声轻响，联动钢门上方的红灯柔和地转成了温暖的翡翠绿。',
        sfxCue: 'unlock',
      },
      {
        speakerId: 'fox_girl',
        speakerName: '林铃',
        text: '太好啦，前面飘来姜汤和素面的香味，是 02 号深夜餐车！',
        actions: [{ actorId: 'fox_girl', facing: 'right', hop: true, emote: 'sparkle' }],
      },
      {
        speakerId: 'owl_passenger',
        speakerName: '伯恩',
        text: '前头 02 号餐车若有人推销免费红烧肉，千万别碰——那玩意儿按阳寿称斤，还不开发票。',
        actions: [{ actorId: 'owl_passenger', pose: 'wave', facing: 'right' }],
      },
    ],
    nextDoorLabel: '前往 02号深夜暖汤餐车',
  },

  // --------------------------------------------------------------------------
  // Carriage 1: 02号车厢 · 深夜暖汤餐车
  // --------------------------------------------------------------------------
  {
    index: 1,
    code: '02号车厢',
    name: '深夜暖汤餐车',
    subtitle: '00:18 · 姜汤香气与暗红徽章',
    ambientHint:
      '暖黄挂灯映着红白格子桌布，热汤香气扑鼻。不过那位笑容过分殷勤的白兔侍者，胸前徽章似乎透着暗红……',
    defaultDark: false,
    cast: [
      {
        id: 'chef_shiba',
        name: '福伯',
        species: 'elder_shiba',
        x: 204,
        y: 278,
        facing: 'right',
        pose: 'hold_tray',
        emote: 'none',
      },
      {
        id: 'fake_steward',
        name: '白兔侍者',
        species: 'angora_bunny',
        x: 438,
        y: 278,
        facing: 'left',
        pose: 'hold_tray',
        emote: 'none',
        tintOutfit: '#9f1239',
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '推开餐车门，姜丝与清汤的暖香迎面而来，红白格子桌布干净素雅。',
      },
      {
        speakerId: 'chef_shiba',
        speakerName: '福伯',
        text: '哟，这么晚还醒着呀小旅人？刚熬好的清汤素面，先来台前暖暖手。',
        actions: [{ actorId: 'chef_shiba', facing: 'right', emote: 'sparkle' }],
      },
      {
        speakerId: 'fake_steward',
        speakerName: '白兔侍者',
        text: '欢迎光临～今夜特供免费招牌红烧肉，不标价、管够哦，尝一口吧？',
        actions: [
          { actorId: 'fake_steward', moveToX: 416, facing: 'left', emote: 'music' },
        ],
        stageCue: 'red_glow',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '等等……守则第三条提过餐车规矩，先别急着答应，去台前瞧瞧！',
        actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
      },
    ],
    clues: [
      {
        id: 'dining_menu',
        x: 266,
        y: 214,
        w: 74,
        h: 66,
        emoji: '◆',
        label: '餐车热汤台',
        shortHint: '靠近热汤台听福伯低声讲述餐车规矩',
        required: true,
        anomalyId: 'anomaly_owl_steward',
        beats: [
          {
            speakerId: 'chef_shiba',
            speakerName: '福伯',
            text: '来，悄悄喝口 12 元清汤素面压压惊，顺便看看那位侍者胸前。',
            actions: [{ actorId: 'chef_shiba', moveToX: 224, facing: 'right', pose: 'hold_tray' }],
            sfxCue: 'click',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '他别的是暗红徽章，而且脚底和餐车下面……居然一点影子都没有！',
            actions: [{ actorId: 'player', facing: 'right', emote: 'shock' }],
            stageCue: 'red_glow',
          },
          {
            speakerId: 'chef_shiba',
            speakerName: '福伯',
            text: '嘘，好眼力！真乘务员只戴金色圆徽，绝不会硬塞没标价的红烧肉。',
            actions: [{ actorId: 'chef_shiba', emote: 'idea' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '幸亏先喝了您的热汤，这下彻底看穿他的伪装啦。',
            actions: [{ actorId: 'player', emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'counter_log',
        x: 146,
        y: 192,
        w: 68,
        h: 72,
        emoji: '◆',
        label: '吧台交班表',
        shortHint: '翻看价目黑板背面与吧台旧交班表',
        required: true,
        noteId: 'note_02_menu',
        anomalyId: 'anomaly_red_pork',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '黑板价目表末尾的“红烧肉”价格被粉笔匆忙抹掉了……',
            actions: [{ actorId: 'player', pose: 'hold_tablet', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '翻过木板，背面留着清晰的粉笔划痕，提醒旅人只点明码标价的素面。',
          },
          {
            speakerId: 'chef_shiba',
            speakerName: '福伯',
            text: '那是上一任小厨工刻的。在 K404 上，没标价的东西可不能随便收哦。',
            actions: [
              { actorId: 'chef_shiba', facing: 'left', emote: 'none' },
              { actorId: 'player', pose: 'idle', emote: 'sparkle' },
            ],
          },
        ],
      },
      {
        id: 'service_bell',
        x: 426,
        y: 214,
        w: 70,
        h: 72,
        emoji: '◆',
        label: '黄铜餐铃',
        shortHint: '敲响黄铜餐铃，礼貌拆穿白兔侍者的破绽',
        required: true,
        anomalyId: 'anomaly_cold_steam',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '叮——不好意思，我只点 12 元清汤素面，红烧肉就不必啦！',
            actions: [{ actorId: 'player', facing: 'right', hop: true, emote: 'sparkle' }],
            sfxCue: 'click',
          },
          {
            speakerId: 'fake_steward',
            speakerName: '白兔侍者',
            text: '诶？可、可是红烧肉不要钱呀……你盯着我的鞋底看什么呢？',
            actions: [{ actorId: 'fake_steward', pose: 'shock_jump', emote: 'shock', hop: true }],
            stageCue: 'flicker',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '守则第三条写得清清楚楚：暗红徽章、车底无影，礼貌谢绝即可。',
            actions: [{ actorId: 'player', pose: 'hold_tablet', emote: 'idea' }],
          },
          {
            speakerId: 'fake_steward',
            speakerName: '白兔侍者',
            text: '咯咯……真可惜，明明只差一口，你就能永远留下来陪我们吃霸王餐了呀……',
            actions: [
              { actorId: 'fake_steward', moveToX: 528, facing: 'right', emote: 'anger', hide: true },
              { actorId: 'player', pose: 'idle' },
            ],
            stageCue: 'red_glow',
          },
          {
            speakerId: 'chef_shiba',
            speakerName: '福伯',
            text: '呼，好险！它的脖子刚才差点拧过去 180 度——多亏你记得明码标价的规矩！',
            actions: [{ actorId: 'chef_shiba', facing: 'right', emote: 'sweat', hop: true }],
            stageCue: 'none',
          },
        ],
      },
    ],
    clearBeats: [
      {
        speakerId: 'chef_shiba',
        speakerName: '福伯',
        text: '小旅人真机灵！这把软卧走廊通行钥匙给你，门锁已经弹开啦。',
        actions: [{ actorId: 'chef_shiba', moveToX: 256, pose: 'hold_envelope', emote: 'sparkle' }],
        sfxCue: 'unlock',
      },
      {
        speakerId: 'chef_shiba',
        speakerName: '福伯',
        text: '前面 03 号软卧熄着灯，听见敲门声可千万分辨清楚节奏再开门！',
        actions: [{ actorId: 'chef_shiba', pose: 'wave', facing: 'right' }],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '谢谢福伯的热汤和提醒，我会小心的！',
        actions: [{ actorId: 'player', facing: 'left', emote: 'sparkle' }],
      },
    ],
    nextDoorLabel: '前往 03号红幕软卧车厢',
  },

  // --------------------------------------------------------------------------
  // Carriage 2: 03号车厢 · 红幕软卧车厢
  // --------------------------------------------------------------------------
  {
    index: 2,
    code: '03号车厢',
    name: '红幕软卧车厢',
    subtitle: '00:33 · 红帘轻晃与敲门节拍',
    ambientHint:
      '厚重的暗红帘幕随车厢轻轻摇摆，长廊深处隐约传来叩门声。先找波斯猫旅人苏菲打听情况吧。',
    defaultDark: true,
    cast: [
      {
        id: 'sleeper_cat',
        name: '苏菲',
        species: 'persian_cat',
        x: 244,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
      },
      {
        id: 'knock_shadow',
        name: '帘外黑影',
        species: 'hyena_raider',
        x: 474,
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
        text: '软卧主灯早已熄灭，唯有床头小灯映出晃动的暗红丝绒床帘。',
      },
      {
        speakerId: 'sleeper_cat',
        speakerName: '苏菲',
        text: '嘘——新来的旅人，快放轻脚步！走廊尽头的门刚才又在响了。',
        actions: [{ actorId: 'sleeper_cat', moveToX: 222, facing: 'left', emote: 'sweat' }],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '是查票的列车员吗？福伯说要仔细听敲门节奏。',
        actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
      },
      {
        speakerId: 'sleeper_cat',
        speakerName: '苏菲',
        text: '没错，门外的声音和下铺手记都在这儿，我们一起仔细辨一辨。',
        actions: [{ actorId: 'sleeper_cat', facing: 'right', emote: 'none' }],
      },
    ],
    clues: [
      {
        id: 'curtain_knocks',
        x: 432,
        y: 204,
        w: 70,
        h: 78,
        emoji: '◆',
        label: '红帘敲门声',
        shortHint: '侧耳分辨门外敲门节奏，学习床帘躲避诀窍',
        required: true,
        anomalyId: 'anomaly_knocking',
        extraAnomalyIds: ['anomaly_curtain_breath'],
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '啪啪啪啪——！一阵急促凌乱的抓挠与拍门声骤然在红帘外响起！',
            actions: [
              { actorId: 'knock_shadow', show: true, facing: 'left', hop: true, emote: 'anger' },
            ],
            stageCue: 'red_glow',
            sfxCue: 'knock',
          },
          {
            speakerId: 'sleeper_cat',
            speakerName: '苏菲',
            text: '别出声！快拉严条纹床帘——这乱拍门的绝对不是真列车员！',
            actions: [
              { actorId: 'sleeper_cat', moveToX: 286, facing: 'right', emote: 'shock' },
              { actorId: 'player', moveToX: 318, facing: 'right', emote: 'sweat' },
            ],
          },
          {
            speakerId: 'sleeper_cat',
            speakerName: '苏菲',
            text: '记住守则第四条：真列车员永远是“咚、咚、咚——咚”三轻一重！',
            actions: [{ actorId: 'sleeper_cat', emote: 'idea' }],
          },
          {
            speakerId: 'knock_shadow',
            speakerName: '帘外黑影',
            text: '「快开门……灯要灭了……44号座站起来了……」——它竟用我的声音在门外哭喊！',
            actions: [
              { actorId: 'knock_shadow', moveToX: 540, facing: 'right', emote: 'anger', hide: true },
            ],
            stageCue: 'flicker',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '背后全是冷汗……那声音和我的声线分毫不差！难道是上一轮没躲进帘子的回声？',
            actions: [
              { actorId: 'player', emote: 'shock' },
              { actorId: 'sleeper_cat', emote: 'sweat', hop: true },
            ],
            stageCue: 'none',
          },
        ],
      },
      {
        id: 'berth_diary',
        x: 156,
        y: 208,
        w: 68,
        h: 72,
        emoji: '◆',
        label: '下铺旅人手记',
        shortHint: '阅读 7 号下铺木框刻痕与褪色车票',
        required: true,
        noteId: 'note_03_knock',
        anomalyId: 'anomaly_blank_ticket',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '木框内侧刻着“三轻一重可开门”，缝隙里还夹着一张褪色车票。',
            actions: [{ actorId: 'player', pose: 'hold_envelope', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '硬板车票发站日期竟印着「十年前的今晚 00:04」，到站栏在 404 与晨曦间渗血闪烁！',
            stageCue: 'flicker',
          },
          {
            speakerId: 'sleeper_cat',
            speakerName: '苏菲',
            text: '刚才有位银狼铁道巡检员经过这里，正往 04 号盥洗室去查线索呢！',
            actions: [
              { actorId: 'sleeper_cat', moveToX: 214, facing: 'left', emote: 'sparkle' },
              { actorId: 'player', pose: 'idle' },
            ],
          },
          {
            speakerId: 'sleeper_cat',
            speakerName: '苏菲',
            text: '听说前面盥洗室的守则第五条不太对劲，你见着他一定要多留心！',
            actions: [{ actorId: 'sleeper_cat', emote: 'none' }],
          },
        ],
      },
    ],
    clearBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '远处传来清脆的「咚、咚、咚——咚」报时轻音，走廊联动门应声开启。',
        sfxCue: 'unlock',
      },
      {
        speakerId: 'sleeper_cat',
        speakerName: '苏菲',
        text: '乱敲门的家伙彻底安静啦，给你两颗薄荷糖提提神，一路顺风！',
        actions: [{ actorId: 'sleeper_cat', pose: 'wave', facing: 'right', emote: 'sparkle' }],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '谢啦苏菲，我去 04 号盥洗室会合那位巡检员！',
        actions: [{ actorId: 'player', facing: 'right', hop: true }],
      },
    ],
    nextDoorLabel: '前往 04号雾镜盥洗室',
  },

  // --------------------------------------------------------------------------
  // Carriage 3: 04号车厢 · 雾镜盥洗室
  // --------------------------------------------------------------------------
  {
    index: 3,
    code: '04号车厢',
    name: '雾镜盥洗室',
    subtitle: '00:47 · 锈红水滴与铜镜真相',
    ambientHint:
      '温热白雾绕着黄铜水管升腾，左侧龙头正滴着可疑的锈红水珠。先和银狼巡检员陆沉一起查清守则第 5 条吧。',
    defaultDark: true,
    faucetRedInitial: true,
    cast: [
      {
        id: 'wolf_inspector',
        name: '陆沉',
        species: 'wolf_officer',
        x: 202,
        y: 278,
        facing: 'right',
        pose: 'hold_tablet',
        emote: 'none',
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '白瓷砖泛着微凉水雾，青铜水管滋滋吐出一缕轻柔蒸汽。',
        stageCue: 'steam_hiss',
      },
      {
        speakerId: 'wolf_inspector',
        speakerName: '陆沉',
        text: '停步！我是铁道巡检员陆沉——千万别照守则第 5 条用红水洗手。',
        actions: [
          { actorId: 'wolf_inspector', facing: 'left', emote: 'shock', hop: true },
        ],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '守则第 5 条？上面明明写着让我凝视铜镜、用红锈水洗手呀？',
        actions: [{ actorId: 'player', facing: 'right', emote: 'idea' }],
      },
      {
        speakerId: 'wolf_inspector',
        speakerName: '陆沉',
        text: '那一条被人恶意篡改了。我们先关紧水龙头，再低头查看铜镜上的留言。',
        actions: [{ actorId: 'wolf_inspector', facing: 'right', emote: 'none' }],
      },
    ],
    clues: [
      {
        id: 'red_faucet',
        x: 274,
        y: 220,
        w: 64,
        h: 70,
        emoji: '◆',
        label: '红锈水龙头',
        shortHint: '拧紧铜制阀门止住红锈水，查看肥皂盒下的刻字',
        required: true,
        noteId: 'note_05_faucet',
        anomalyId: 'anomaly_red_faucet',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '肥皂盒下面压着老水暖工的铜片刻字：红水不是铁锈，必须立刻拧紧！',
            actions: [{ actorId: 'player', pose: 'hold_envelope', emote: 'idea' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'wolf_inspector',
            speakerName: '陆沉',
            text: '好，我替你扶稳阀门，顺时针一鼓作气拧到底！',
            actions: [{ actorId: 'wolf_inspector', moveToX: 234, facing: 'right', emote: 'sparkle' }],
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '咔嚓一声闷响，黄铜阀门旋紧后，白瓷盆里重新流出一汪清澈凉水。',
            stageCue: 'steam_hiss',
            sfxCue: 'click',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '水彻底变清啦！刚才那股沉闷的怪味一下子散干净了。',
            actions: [{ actorId: 'player', pose: 'idle', hop: true, emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'fog_mirror',
        x: 386,
        y: 192,
        w: 72,
        h: 78,
        emoji: '◆',
        label: '雾气铜镜',
        shortHint: '垂眸轻拭镜角雾气，读出前任检修员留下的反写警告',
        required: true,
        noteId: 'note_04_mirror',
        anomalyId: 'anomaly_mirror_lag',
        extraAnomalyIds: ['anomaly_fog_glass'],
        beats: [
          {
            speakerId: 'wolf_inspector',
            speakerName: '陆沉',
            text: '灯光有点闪——垂下视线别直视镜中倒影，轻轻拂开边角水雾就好。',
            actions: [{ actorId: 'wolf_inspector', moveToX: 332, facing: 'right', emote: 'sweat' }],
            stageCue: 'flicker',
            sfxCue: 'flicker',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '镜中倒影自己扬起了嘴角！镜背霜雾浮现血字：“第5条是假的——你已错过第403次发车！”',
            actions: [{ actorId: 'player', emote: 'shock', hop: true }],
            stageCue: 'red_glow',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '灯管骤闪复明，镜里那张咧嘴笑的脸猛地僵回原位，仿佛从未动过分毫。',
            stageCue: 'none',
          },
          {
            speakerId: 'wolf_inspector',
            speakerName: '陆沉',
            text: '403 次……难怪整趟列车透着十年前的阴气。抓紧把这条反杀证据记进手账！',
            actions: [{ actorId: 'wolf_inspector', pose: 'hold_tablet', emote: 'idea' }],
            sfxCue: 'paper',
          },
        ],
      },
    ],
    clearBeats: [
      {
        speakerId: 'wolf_inspector',
        speakerName: '陆沉',
        text: '真冷静，不愧是一路走到 04 号车厢的旅人。行李厢门禁解开了！',
        actions: [{ actorId: 'wolf_inspector', facing: 'right', emote: 'sparkle' }],
        sfxCue: 'unlock',
      },
      {
        speakerId: 'wolf_inspector',
        speakerName: '陆沉',
        text: '前面邮政行李车常有寒雾飘过，我陪你一块儿进去帮阿邮整理货箱。',
        actions: [{ actorId: 'wolf_inspector', moveToX: 468, facing: 'left', pose: 'wave' }],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '有巡检员同行安心多啦，出发去 05 号行李车！',
        actions: [{ actorId: 'player', facing: 'right', hop: true, emote: 'sparkle' }],
      },
    ],
    nextDoorLabel: '前往 05号邮政行李车厢',
  },

  // --------------------------------------------------------------------------
  // Carriage 4: 05号车厢 · 邮政行李车厢
  // --------------------------------------------------------------------------
  {
    index: 4,
    code: '05号车厢',
    name: '邮政行李车厢',
    subtitle: '01:02 · 封条密语与旧皮箱日志',
    ambientHint:
      '层叠的松木箱随轨道微晃，淡蓝寒雾在货架间缓缓流淌。协助邮差阿邮核对封条、检查神秘木箱与寒雾口吧。',
    defaultDark: true,
    cast: [
      {
        id: 'courier_owl',
        name: '阿邮',
        species: 'courier_owl',
        x: 174,
        y: 278,
        facing: 'right',
        pose: 'hold_envelope',
        emote: 'sweat',
      },
      {
        id: 'cargo_wolf',
        name: '陆沉',
        species: 'wolf_officer',
        x: 368,
        y: 278,
        facing: 'left',
        pose: 'idle',
        emote: 'none',
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '高耸的松木货箱排成两列，淡紫色寒雾贴着铁皮地板轻柔滑过。',
        stageCue: 'mist_drift',
      },
      {
        speakerId: 'courier_owl',
        speakerName: '阿邮',
        text: '太好了，陆沉长官和热心旅人终于来了！这几只木箱刚刚自己晃起来了！',
        actions: [{ actorId: 'courier_owl', hop: true, emote: 'sweat', facing: 'right' }],
      },
      {
        speakerId: 'cargo_wolf',
        speakerName: '陆沉',
        text: '别急阿邮，先拿出邮袋里的封条清单，咱们按规矩逐个安抚木箱。',
        actions: [{ actorId: 'cargo_wolf', facing: 'left', emote: 'idea' }],
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '没问题，我来帮忙查清单、贴封条，顺便看看寒雾是从哪儿飘来的！',
        actions: [{ actorId: 'player', facing: 'right', emote: 'sparkle' }],
      },
    ],
    clues: [
      {
        id: 'mail_manifest',
        x: 118,
        y: 214,
        w: 66,
        h: 70,
        emoji: '◆',
        label: '邮袋封条清单',
        shortHint: '核对 K404 邮袋夹层里的黄蓝封条对照清单',
        required: true,
        noteId: 'note_06_seals',
        anomalyId: 'anomaly_k404_mail',
        beats: [
          {
            speakerId: 'courier_owl',
            speakerName: '阿邮',
            text: '这袋旧明信片印着十年前的邮戳，夹层里夹着押运员手写的封条表！',
            actions: [{ actorId: 'courier_owl', moveToX: 154, facing: 'left', pose: 'hold_envelope' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '守则第六条记住了：晃动眨眼的活物箱贴黄封条，安静邮箱贴蓝封条！',
            actions: [{ actorId: 'player', pose: 'hold_tablet', emote: 'idea' }],
          },
          {
            speakerId: 'cargo_wolf',
            speakerName: '陆沉',
            text: '清清楚楚。黄色镇压封条我这儿备了一卷，现在去瞧瞧那只晃动的箱子。',
            actions: [
              { actorId: 'cargo_wolf', emote: 'sparkle' },
              { actorId: 'player', pose: 'idle' },
            ],
          },
        ],
      },
      {
        id: 'crate_inspect',
        x: 304,
        y: 214,
        w: 72,
        h: 72,
        emoji: '◆',
        label: '晃动的神秘木箱',
        shortHint: '用灯光照看松木箱缝隙，贴上正确的黄色镇压封条',
        required: true,
        anomalyId: 'anomaly_living_crate',
        beats: [
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '咔嗒咔嗒……松木箱轻轻摇晃，缝隙里一双发着柔光的细长眼睛眨了眨！',
            sfxCue: 'knock',
            stageCue: 'flicker',
          },
          {
            speakerId: 'courier_owl',
            speakerName: '阿邮',
            text: '哎呀，它又眨眼啦！快快，黄色镇压封条递给你！',
            actions: [{ actorId: 'courier_owl', moveToX: 244, facing: 'right', hop: true, emote: 'shock' }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '乖乖睡一觉吧——啪！黄封条贴得端端正正！',
            actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
            sfxCue: 'paper',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '木箱里传出一声像小猫打哈欠般的轻叹，随后彻底安静下来。',
            stageCue: 'none',
          },
          {
            speakerId: 'courier_owl',
            speakerName: '阿邮',
            text: '哇，居然一下就哄睡着了，你也太熟练了吧！',
            actions: [{ actorId: 'courier_owl', emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'mist_vent',
        x: 454,
        y: 206,
        w: 70,
        h: 74,
        emoji: '◆',
        label: '通风口寒雾与旧皮箱',
        shortHint: '避开寒雾巡游，探查旧皮箱暗格里的秘密日志',
        required: true,
        noteId: 'note_07_blue_brake',
        anomalyId: 'anomaly_black_mist',
        beats: [
          {
            speakerId: 'cargo_wolf',
            speakerName: '陆沉',
            text: '寒雾往这边飘过来了！别直面它，先蹲到旧皮箱堆后面等它掠过。',
            actions: [
              { actorId: 'cargo_wolf', moveToX: 404, facing: 'right', emote: 'sweat' },
            ],
            stageCue: 'mist_drift',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '墨紫寒雾在通道上空静静盘旋一圈，便顺着通风口缓缓散去。',
            stageCue: 'none',
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '陆沉快看！旧皮箱暗格藏着十年前的列车长日志——失事名单里竟写着「副列车长 · 伯恩」？！',
            actions: [{ actorId: 'player', pose: 'hold_envelope', emote: 'shock' }],
            sfxCue: 'paper',
            stageCue: 'red_glow',
          },
          {
            speakerId: 'cargo_wolf',
            speakerName: '陆沉',
            text: 'K404 十年前 00:04 坠入了断桥浓雾！第 8 条红闸会永锁冥轨，唯有蓝闸能撕裂循环！',
            actions: [{ actorId: 'cargo_wolf', emote: 'shock', hop: true }],
          },
          {
            speakerId: 'player',
            speakerName: '我',
            text: '01 号车厢陪我说话的伯恩，竟然是十年前的……快去 06 号驾驶舱查清一切！',
            actions: [{ actorId: 'player', pose: 'idle', emote: 'idea' }],
            stageCue: 'none',
          },
        ],
      },
    ],
    clearBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '沉重的黄铜门栓咔嗒滑开，前方驾驶舱透出温暖微红的仪表灯光。',
        sfxCue: 'unlock',
      },
      {
        speakerId: 'courier_owl',
        speakerName: '阿邮',
        text: '货箱都安稳啦！我留在这里守好邮袋，祝你们顺利揭开真相！',
        actions: [{ actorId: 'courier_owl', pose: 'wave', facing: 'right', emote: 'sparkle' }],
      },
      {
        speakerId: 'cargo_wolf',
        speakerName: '陆沉',
        text: '集齐了这么多批注和实证，咱们这就去驾驶舱会会那位“列车长”！',
        actions: [{ actorId: 'cargo_wolf', moveToX: 492, facing: 'left', emote: 'sparkle' }],
      },
    ],
    nextDoorLabel: '前往 06号蒸汽驾驶舱',
  },

  // --------------------------------------------------------------------------
  // Carriage 5: 06号车厢 · 蒸汽驾驶舱（破晓终章）
  // --------------------------------------------------------------------------
  {
    index: 5,
    code: '06号车厢',
    name: '蒸汽驾驶舱（破晓终章）',
    subtitle: '01:19 · 真相对质与晨曦汽笛',
    ambientHint:
      '黄铜压力表轻声嘶鸣，一位举止浮夸的列车长正守在控制台前。用一路收集的规则与批注揭开真相，迎来破晓吧！',
    defaultDark: false,
    cast: [
      {
        id: 'wolf_inspector',
        name: '陆沉',
        species: 'wolf_officer',
        x: 146,
        y: 278,
        facing: 'right',
        pose: 'idle',
        emote: 'none',
      },
      {
        id: 'fake_conductor',
        name: '孔雀先生',
        species: 'peacock_fiance',
        x: 342,
        y: 278,
        facing: 'left',
        pose: 'hold_mic',
        emote: 'none',
      },
      {
        id: 'owl_passenger',
        name: '伯恩',
        species: 'owl_teacher',
        x: 248,
        y: 278,
        facing: 'right',
        pose: 'hold_mic',
        emote: 'none',
        hiddenInitially: true,
      },
      {
        id: 'real_conductor',
        name: '周爷爷',
        species: 'elder_shiba',
        x: 470,
        y: 278,
        facing: 'left',
        pose: 'wave',
        emote: 'sparkle',
        hiddenInitially: true,
      },
    ],
    introBeats: [
      {
        speakerId: 'narrator',
        speakerName: '旁白',
        text: '蒸汽压力表发出尖锐啸叫，血色浓雾拍打着前窗，控制台前的剪影缓缓转过身来。',
        stageCue: 'steam_hiss',
      },
      {
        speakerId: 'fake_conductor',
        speakerName: '孔雀先生',
        text: '欢迎来到第 404 轮终点，活人旅人！拉下红闸，就能替我坐上 44 号座永享安宁咯！',
        actions: [{ actorId: 'fake_conductor', facing: 'left', emote: 'music', hop: true }],
        stageCue: 'red_glow',
      },
      {
        speakerId: 'wolf_inspector',
        speakerName: '陆沉',
        text: '果然是 404 幽灵站台的执念化身！亮出我们一路收集的批注，当场拆穿它的鬼把戏！',
        actions: [
          { actorId: 'wolf_inspector', moveToX: 176, facing: 'right', emote: 'anger' },
          { actorId: 'player', facing: 'right', emote: 'idea' },
        ],
      },
    ],
    clues: [
      {
        id: 'truth_confrontation',
        x: 326,
        y: 204,
        w: 76,
        h: 78,
        emoji: '◆',
        label: '出示规则与批注对质',
        shortHint: '向幽灵伪列车长出示真相批注，揭开 K404 十年冥轨循环真相',
        required: true,
        anomalyId: 'anomaly_impostor_conductor',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '别装了！餐车红徽无影、第 5 条铜镜陷阱，还有第 8 条红闸，全是你篡改来收割替身的！',
            actions: [
              { actorId: 'player', pose: 'hold_tablet', hop: true, emote: 'idea' },
              { actorId: 'fake_conductor', emote: 'sweat' },
            ],
            sfxCue: 'paper',
          },
          {
            speakerId: 'fake_conductor',
            speakerName: '孔雀先生',
            text: '桀桀……识破了又怎样？车厢已拖入 00:04 里世界，没有乘务长广播权限，你们休想越界！',
            actions: [
              { actorId: 'fake_conductor', pose: 'shock_jump', hop: true, emote: 'anger' },
            ],
            stageCue: 'red_glow',
            sfxCue: 'flicker',
          },
          {
            speakerId: 'owl_passenger',
            speakerName: '伯恩',
            text: '各位旅客请注意，本列车已临时跨入灵异区段，补票不收冥币，也不支持花呗分期，请勿直视44号座的微笑。',
            actions: [
              { actorId: 'owl_passenger', show: true, facing: 'right', hop: true, pose: 'hold_mic', emote: 'idea' },
              { actorId: 'player', emote: 'shock' },
            ],
            stageCue: 'flicker',
            sfxCue: 'click',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '话音刚落，仪表红光映在钢板上——伯恩脚下竟无头影，只投出一根卡死在 00:04 的长针！',
            stageCue: 'red_glow',
          },
          {
            speakerId: 'owl_passenger',
            speakerName: '伯恩',
            text: '抱歉，01号车厢没早说。十年前 00:04 坠入断桥浓雾那晚，我这副列车长就已经留在冥轨上了。',
            actions: [{ actorId: 'owl_passenger', facing: 'left', emote: 'none' }],
          },
          {
            speakerId: 'owl_passenger',
            speakerName: '伯恩',
            text: '多出来的 44 号座，是循环留给上一轮没逃掉的“你”的空位；我每晚递守则，只为送活人下车。',
            actions: [
              { actorId: 'owl_passenger', facing: 'right', emote: 'sparkle' },
              { actorId: 'player', emote: 'shock' },
            ],
          },
          {
            speakerId: 'fake_conductor',
            speakerName: '孔雀先生',
            text: '不可能！你明明也死在十年前的 00:04，凭什么替一个活人砸碎 404 站的续命车票？！',
            actions: [
              {
                actorId: 'fake_conductor',
                moveToX: 382,
                pose: 'kneel_defeat',
                emote: 'shock',
              },
              { actorId: 'player', pose: 'idle' },
            ],
            stageCue: 'flicker',
            sfxCue: 'flicker',
          },
          {
            speakerId: 'owl_passenger',
            speakerName: '伯恩',
            text: '没办法，地府排班表死活不批我年假——加班归加班，总不能看着活人小孩被你坑进黑户吧？',
            actions: [
              { actorId: 'owl_passenger', pose: 'wave', emote: 'sparkle' },
              { actorId: 'wolf_inspector', emote: 'sparkle' },
            ],
            stageCue: 'none',
          },
          {
            speakerId: 'wolf_inspector',
            speakerName: '陆沉',
            text: '伯恩前辈镇住它了！快检查压力表暗格，请出沈渡和周爷爷留下的破晓黄铜哨！',
            actions: [{ actorId: 'wolf_inspector', moveToX: 204, facing: 'right', emote: 'sparkle' }],
          },
        ],
      },
      {
        id: 'conductor_log',
        x: 196,
        y: 196,
        w: 68,
        h: 74,
        emoji: '◆',
        label: '唤醒真正的老列车长',
        shortHint: '取出压力表下的黄铜哨与海图，唤醒守护破晓线的周爷爷',
        required: true,
        noteId: 'note_08_whistle',
        anomalyId: 'anomaly_brass_whistle',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '压力表暗格里藏着铅笔海图和温润的旧黄铜哨，还有一盏仍在跳动的煤油信号灯！',
            actions: [{ actorId: 'player', pose: 'hold_envelope', emote: 'sparkle' }],
            sfxCue: 'unlock',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '舱门轻弹，身穿深海蓝旧制服的周爷爷提着信号灯走出，暖光瞬间逼退了半室血雾。',
            actions: [
              {
                actorId: 'real_conductor',
                show: true,
                facing: 'left',
                hop: true,
                pose: 'wave',
                emote: 'sparkle',
              },
            ],
          },
          {
            speakerId: 'real_conductor',
            speakerName: '周爷爷',
            text: '老伙计伯恩撑了整整十年，总算等到能亲手拧断 00:04 循环的破局人了！',
            actions: [{ actorId: 'real_conductor', moveToX: 438, facing: 'left', emote: 'sparkle' }],
          },
          {
            speakerId: 'real_conductor',
            speakerName: '周爷爷',
            text: '孩子，接过这枚旧黄铜哨——现在去合上高压闸，拉下破晓蓝闸冲出冥轨！',
            actions: [
              { actorId: 'player', pose: 'idle', emote: 'sparkle', hop: true },
              { actorId: 'wolf_inspector', emote: 'sparkle' },
            ],
          },
        ],
      },
      {
        id: 'dawn_brake',
        x: 482,
        y: 204,
        w: 76,
        h: 78,
        emoji: '◆',
        label: '拉下破晓蓝闸与汽笛',
        shortHint: '避开诱人的红闸，果断拉下破晓蓝色制动阀并吹响黄铜哨',
        required: true,
        anomalyId: 'anomaly_red_brake',
        beats: [
          {
            speakerId: 'player',
            speakerName: '我',
            text: '跳过渗血的红闸——就是这根冰凉的蓝色制动阀！给我撕开午夜 00:04！',
            actions: [{ actorId: 'player', facing: 'right', hop: true, emote: 'sparkle' }],
            sfxCue: 'click',
          },
          {
            speakerId: 'real_conductor',
            speakerName: '周爷爷',
            text: '鸣响黄铜汽笛！K404 次告别十年冥轨循环，全速冲向破晓海岸！',
            actions: [
              { actorId: 'real_conductor', pose: 'wave', hop: true, emote: 'music' },
              { actorId: 'wolf_inspector', emote: 'sparkle' },
            ],
            stageCue: 'dawn_burst',
            sfxCue: 'dawn',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '清越哨音撕裂血月深渊，玫瑰金晨曦倾泻入舱，锈迹与幽灵站台在金光中化作漫天飞灰！',
            stageCue: 'dawn_burst',
          },
          {
            speakerId: 'owl_passenger',
            speakerName: '伯恩',
            text: '汽笛响了，404 冥轨循环彻底清零。这回真不用补票——去海滨镇晒太阳吧，活人小朋友。',
            actions: [
              { actorId: 'owl_passenger', pose: 'wave', emote: 'sparkle', facing: 'left' },
            ],
            stageCue: 'dawn_burst',
          },
          {
            speakerId: 'narrator',
            speakerName: '旁白',
            text: '朝阳穿过伯恩微微透明的羽翼，宽阔前窗外，蔚蓝的潮汐灯塔海滨镇正闪耀碎金！',
            stageCue: 'dawn_burst',
          },
        ],
      },
    ],
    clearBeats: [
      {
        speakerId: 'real_conductor',
        speakerName: '周爷爷',
        text: '仪表牌翻回「晨曦海滨专线」了！十年冥雾彻底消散，谢谢你替大家终结了 00:04！',
        actions: [
          { actorId: 'real_conductor', pose: 'wave', hop: true, emote: 'sparkle' },
        ],
        stageCue: 'dawn_burst',
        sfxCue: 'dawn',
      },
      {
        speakerId: 'wolf_inspector',
        speakerName: '陆沉',
        text: '44号空座消失了，森林车站通往潮汐灯塔海滨镇的晨曦专列从今日起正式恢复通车！',
        actions: [{ actorId: 'wolf_inspector', moveToX: 244, facing: 'right', emote: 'sparkle' }],
        stageCue: 'dawn_burst',
      },
      {
        speakerId: 'player',
        speakerName: '我',
        text: '再见啦，副列车长伯恩——带着你的那份朝阳，我这就驶进潮汐灯塔镇！',
        actions: [{ actorId: 'player', hop: true, emote: 'sparkle' }],
        stageCue: 'dawn_burst',
      },
    ],
    nextDoorLabel: '步入破晓 · 潮汐灯塔海滨镇',
  },
];

export function getK404Chapter(index: number): K404CarriageChapter {
  const safe = Number.isFinite(index)
    ? Math.max(0, Math.min(K404_CARRIAGE_CHAPTERS.length - 1, Math.floor(index)))
    : 0;
  return K404_CARRIAGE_CHAPTERS[safe];
}
