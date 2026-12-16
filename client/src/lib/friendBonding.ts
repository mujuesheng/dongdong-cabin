/**
 * 《东东的小屋》 7 位亲友深度羁绊送礼系统 (Friend Bonding & Gifting Engine)
 *
 * Persists friendship XP, gift counts, and Lv.5 golden bond unlocks in
 * `localStorage` under `'dongdong_friend_bonding_v1'`, deducting paid gift
 * costs from the unified Town Honey Coin wallet via `townEconomy.ts`.
 */

import { addTownHoneyCoins, getTownHoneyCoins } from './townEconomy';

export const FRIEND_BOND_STORAGE_KEY = 'dongdong_friend_bonding_v1';
export const FRIEND_BOND_CHANGED_EVENT = 'dongdong:friend-bond-changed';

export type FriendBondId =
  | 'dongdong'
  | 'cuicuisha'
  | 'mingsu'
  | 'xiaoyu'
  | 'ramian'
  | 'rf_cui'
  | 'lingxun';

export const FRIEND_BOND_IDS: readonly FriendBondId[] = [
  'dongdong',
  'cuicuisha',
  'mingsu',
  'xiaoyu',
  'ramian',
  'rf_cui',
  'lingxun',
] as const;

export type FriendGiftId = 'warm_tea' | 'ramen_bowl' | 'honey_cake';

export type FriendReactionAction = 'sip_tea' | 'cheer_joy' | 'dance_groove';

export interface FriendGiftDef {
  readonly id: FriendGiftId;
  readonly label: string;
  readonly buttonLabel: string;
  readonly emoji: string;
  readonly cost: number;
  readonly bondXp: number;
  readonly reactionAction: FriendReactionAction;
  readonly desc: string;
}

export const FRIEND_GIFTS: readonly FriendGiftDef[] = [
  {
    id: 'warm_tea',
    label: '🍵 递一杯暖茶',
    buttonLabel: '🍵 暖茶(免费)',
    emoji: '🍵',
    cost: 0,
    bondXp: 15,
    reactionAction: 'sip_tea',
    desc: '免费暖心热茶，小酌一口增加 15 点羁绊值。',
  },
  {
    id: 'ramen_bowl',
    label: '🍜 请吃招牌拉面',
    buttonLabel: '🍜 拉面(10🍯)',
    emoji: '🍜',
    cost: 10,
    bondXp: 35,
    reactionAction: 'cheer_joy',
    desc: '热腾腾的夜市豚骨拉面，增加 35 点羁绊值。',
  },
  {
    id: 'honey_cake',
    label: '🍰 送手作蜂蜜蛋糕',
    buttonLabel: '🍰 蛋糕(20🍯)',
    emoji: '🍰',
    cost: 20,
    bondXp: 60,
    reactionAction: 'dance_groove',
    desc: '金黄香甜的手作蜂蜜蛋糕，大幅增加 60 点羁绊值！',
  },
] as const;

export const FRIEND_GIFT_MAP: Readonly<Record<FriendGiftId, FriendGiftDef>> = {
  warm_tea: FRIEND_GIFTS[0],
  ramen_bowl: FRIEND_GIFTS[1],
  honey_cake: FRIEND_GIFTS[2],
};

/** Cumulative XP required for Lv.1 -> Lv.5 */
export const FRIEND_BOND_THRESHOLDS = [0, 30, 80, 160, 260] as const;

export interface FriendBondProfile {
  readonly id: FriendBondId;
  readonly name: string;
  readonly shortName: string;
  readonly emoji: string;
  readonly accent: string;
  readonly maxBondTitle: string;
  readonly maxBondQuote: string;
  readonly giftReplies: Readonly<Record<FriendGiftId, readonly string[]>>;
}

export const FRIEND_BOND_PROFILES: Readonly<Record<FriendBondId, FriendBondProfile>> = {
  dongdong: {
    id: 'dongdong',
    name: '橙色小狐狸·东东',
    shortName: '东东',
    emoji: '🦊',
    accent: '#f59e0b',
    maxBondTitle: '永恒音律知己',
    maxBondQuote: '「小屋的暖灯、黑胶的旋律，还有和脆脆鲨以及你在小镇并肩走过的每一天，都是我最珍藏的乐章。」',
    giftReplies: {
      warm_tea: [
        '呜哇，刚好润润嗓子！喝完这杯暖茶待会儿给你们多放两张私藏黑胶唱片～🦊🍵',
        '热乎乎的茶香配音符耳饰刚好合拍！我顺手也帮脆脆鲨留半杯暖手～🎵🍵',
      ],
      ramen_bowl: [
        '哇！热气腾腾的招牌豚骨拉面！拉面馆的头汤就是香，快叫脆脆鲨一起分溏心蛋～🍜🦊',
        '这也太丰盛了吧！嗦一口面条感觉灵感直接满格，今晚小屋派对加演一首！✨🍜',
      ],
      honey_cake: [
        '是我最爱的手作蜂蜜蛋糕！！甜度刚刚好，额头上的休止符都要跟着开心跳起舞啦～🍰🎵',
        '天呐松松软软还带柑橘蜜香！切两大块，一块分给脆脆鲨，一块留给最暖心的你！🦊🍰',
      ],
    },
  },
  cuicuisha: {
    id: 'cuicuisha',
    name: '深蓝狐狸·脆脆鲨',
    shortName: '脆脆鲨',
    emoji: '🦈',
    accent: '#38bdf8',
    maxBondTitle: '星海贴贴挚爱',
    maxBondQuote: '「耳边的小蓝铃铛每次叮当响，都是因为你在身边呀——以后也要一直牵手逛遍东东的小屋和小镇！」',
    giftReplies: {
      warm_tea: [
        '嘿嘿，暖呼呼的茶捧在爪心里好舒服呀～右耳的小蓝铃铛都在轻轻晃呢🦈🍵',
        '刚好有点想喝热饮！喝完暖茶继续窝在小屋沙发上一起贴贴发呆吧～💙🍵',
      ],
      ramen_bowl: [
        '哇！！是夜市招牌叉烧拉面！热汤香味飘得老远，快跟东东一起趁热嗦光光🍜🦈',
        '溏心蛋居然还是流心的！太懂我的口味啦，开心得大尾巴都甩出浪花咯～✨🍜',
      ],
      honey_cake: [
        '哇啊啊是金闪闪的手作蜂蜜蛋糕！甜甜的奶油沾到鼻梁创可贴上了啦，超幸福～🍰💙',
        '这也太宠了吧！吃一口感觉整个人都要飘起来转圈圈，今晚海盐牛奶加双倍甜！🦈🍰',
      ],
    },
  },
  mingsu: {
    id: 'mingsu',
    name: '流云狼·溟溯',
    shortName: '溟溯',
    emoji: '🐺',
    accent: '#facc15',
    maxBondTitle: '深夜拉面铁杆',
    maxBondQuote: '「红 M 帽檐下看过小镇无数晴雨，但最惬意的永远是和你一起逛完夜市、再去吧台并肩嗦一碗滚烫的豚骨面！」',
    giftReplies: {
      warm_tea: [
        '谢啦！刚吹完晚风喝口暖茶正合适，感觉浑身金白流云纹都暖融融的🐺🍵',
        '好香的焙茶～顺口解腻，刚好为待会儿去拉面馆加餐热个身！✨🍵',
      ],
      ramen_bowl: [
        '好家伙，居然直接端来一碗招牌叉烧豚骨拉面！！这浓汤和笋干，绝对是拉面馆头牌水准，我直接狂喜开嗦！🍜🐺',
        '你太懂我了！！没有什么烦恼是一碗加蛋招牌拉面解决不了的——再来杯波霸奶茶就封神啦！🧋🍜',
      ],
      honey_cake: [
        '哟，手作蜂蜜蛋糕当餐后甜点？蓬松香甜完全不腻，拉面配蛋糕简直双倍快乐，忍不住晃起节拍啦！🍰🐺',
        '哈哈今天是什么好日子，连蜂蜜蛋糕都安排上了！沾沾流云好运，下次宵夜算我请客！✨🍰',
      ],
    },
  },
  xiaoyu: {
    id: 'xiaoyu',
    name: '霜翼旅者·萧羽',
    shortName: '萧羽',
    emoji: '🪽',
    accent: '#7dd3fc',
    maxBondTitle: '极光同行旅伴',
    maxBondQuote: '「飞越再多风雪与云海，只要想起东东小镇的灯火与你递来的暖意，霜蓝羽翼就永远有归处的方向。」',
    giftReplies: {
      warm_tea: [
        '谢谢你的暖茶～微烫的茶气散在冰蓝羽毛边，比极光雪镇的热可可还治愈呢🪽🍵',
        '旅途歇脚时能喝上一杯温茶，连远行带来的风霜都悄悄融化了❄️🍵',
      ],
      ramen_bowl: [
        '哇，热腾腾的招牌拉面！刚从雪镇飞过来正饿着呢，这一口浓汤直接暖到翅膀尖啦🍜🪽',
        '东东小镇的烟火气果然最迷人～谢谢你请客，吃完这碗面又能轻盈飞跃云端了✨🍜',
      ],
      honey_cake: [
        '是带着阳光气息的手作蜂蜜蛋糕！甜甜的香气像极了雪后初晴的晨光，忍不住想振翅转一圈～🍰🪽',
        '这么精致的蜂蜜蛋糕，我都舍不得一口吃完了……谢谢你总把最温柔的旅途记忆留给我💙🍰',
      ],
    },
  },
  ramian: {
    id: 'ramian',
    name: '蓝熊猫·拉面',
    shortName: '拉面',
    emoji: '🍜',
    accent: '#38bdf8',
    maxBondTitle: '沸汤节拍搭档',
    maxBondQuote: '「耳机里的鼓点、滚沸十二小时的豚骨高汤，还有你这个最懂味道的头号铁哥们——拉面馆的灯永远为你留着！」',
    giftReplies: {
      warm_tea: [
        '哟，谢啦兄弟！颠勺站了一下午，喝口清香暖茶瞬间回血，耳机里的 BGM 都更带劲了🎧🍵',
        '讲究！热茶正好漱漱口，待会儿试新汤底味觉灵敏度直接拉满🐼🍵',
      ],
      ramen_bowl: [
        '哈哈居然反过来请我吃招牌拉面！让我用异色瞳仔细品鉴下火候——嗯，面条筋道汤头够醇，有两把刷子！🍜⚡',
        '绝了！平时都是我给大伙下厨，被朋友请吃一碗热乎拉面的感觉原来这么爽，干杯汤勺！🍜🎧',
      ],
      honey_cake: [
        '卧槽手作蜂蜜蛋糕？！拉面店忙完宵夜正缺一口甜食续命，护目镜一推直接跟着节拍蹦起来！🍰🐼',
        '香迷糊了！这蜂蜜焦香太顶了，回头我研发一款限定蜂蜜波霸奶茶专门纪念今天！✨🍰',
      ],
    },
  },
  rf_cui: {
    id: 'rf_cui',
    name: '魔导吟游狼·RF崔铭哲',
    shortName: 'RF崔铭哲',
    emoji: '🔮',
    accent: '#60a5fa',
    maxBondTitle: '星弦共鸣知音',
    maxBondQuote: '「聚光灯会熄灭，魔药会用尽，唯独与知音共鸣过的那段星弦旋律，会在每晚的风里轻轻回响。」',
    giftReplies: {
      warm_tea: [
        '多谢这份暖茶～唱完一曲治愈吟游歌喝一口润喉，连星弦琴音都更清澈了🔮🍵',
        '淡淡茶香配上星辉微光，此刻正适合放慢节奏，咱们随便聊聊近况吧🎵🍵',
      ],
      ramen_bowl: [
        '哈哈，魔法铺闭店前能吃上一碗热乎招牌拉面，比任何高阶恢复魔药都管用！多谢款待🍜🔮',
        '太惬意了！暖胃的豚骨汤下肚，连绕着书架飞的魔法书都兴奋地打起拍子了✨🍜',
      ],
      honey_cake: [
        '居然是手作蜂蜜蛋糕！金黄光泽宛如浓缩的星露，今晚聚光灯舞台必须为你即兴弹一首欢快舞曲！🍰🎵',
        '甜而不腻、余韵悠长——这份心意我收进星图手账里啦，来跟着旋律一起摇摆吧🔮🍰',
      ],
    },
  },
  lingxun: {
    id: 'lingxun',
    name: '风系龙·凌巽 (0x)',
    shortName: '凌巽',
    emoji: '🐉',
    accent: '#38bdf8',
    maxBondTitle: '风语微醺挚友',
    maxBondQuote: '「清风无拘，代码随心；交完委托回酒馆时，知道吧台边有你这位聊得来、懂分寸的老友，便是最自在的好时光。」',
    giftReplies: {
      warm_tea: [
        '谢了。刚写完一段小工具顺便吹吹风，这杯暖茶温度拿捏得刚好，喝着很舒服🐉🍵',
        '偶尔把麦芽酒换成热茶歇歇也不错，轻松坐会儿聊两句挺自在的🌬️🍵',
      ],
      ramen_bowl: [
        '哟，拉面馆的招牌豚骨？探店雷达瞬间响了——这碗汤底确实扎实，谢你请客，回头请你喝风薄荷特调🍜🐉',
        '干完悬赏委托正想找顿硬核宵夜，这碗拉面来得太及时了，满分探店体验！⚔️🍜',
      ],
      honey_cake: [
        '手作蜂蜜蛋糕啊，火候和甜度都调得很稳嘛——难得情绪高涨一回，跟着酒馆音乐晃两步庆祝下🍰🐉',
        '平时我挺挑嘴的，但这块蜂蜜蛋糕确实惊艳，记进我的美食探店 S 级清单了✨🍰',
      ],
    },
  },
};

const ALIAS_TO_FRIEND_ID: Readonly<Record<string, FriendBondId>> = {
  // dongdong
  dongdong: 'dongdong',
  npc_dongdong: 'dongdong',
  town_dongdong: 'dongdong',
  player_dongdong: 'dongdong',
  cabin_dongdong: 'dongdong',
  patron_dongdong: 'dongdong',
  // cuicuisha
  cuicuisha: 'cuicuisha',
  npc_cuicuisha: 'cuicuisha',
  town_cuicuisha: 'cuicuisha',
  player_cuicuisha: 'cuicuisha',
  cabin_cuicuisha: 'cuicuisha',
  patron_cuicuisha: 'cuicuisha',
  // mingsu
  mingsu: 'mingsu',
  npc_mingsu: 'mingsu',
  town_mingsu: 'mingsu',
  player_mingsu: 'mingsu',
  cabin_mingsu: 'mingsu',
  patron_mingsu: 'mingsu',
  // xiaoyu
  xiaoyu: 'xiaoyu',
  npc_xiaoyu: 'xiaoyu',
  town_xiaoyu: 'xiaoyu',
  player_xiaoyu: 'xiaoyu',
  outer_xiaoyu: 'xiaoyu',
  cabin_xiaoyu: 'xiaoyu',
  patron_xiaoyu: 'xiaoyu',
  // ramian
  ramian: 'ramian',
  npc_ramian: 'ramian',
  patron_ramian: 'ramian',
  town_ramian_bluepanda: 'ramian',
  town_ramian: 'ramian',
  player_ramian: 'ramian',
  'ramian-blue-panda': 'ramian',
  // rf_cui
  rf_cui: 'rf_cui',
  npc_rf_cui: 'rf_cui',
  patron_rf_cui: 'rf_cui',
  town_rf_cuimingzhe: 'rf_cui',
  town_rf_cui: 'rf_cui',
  player_rf_cui: 'rf_cui',
  rf_cuimingzhe: 'rf_cui',
  'rf-cui': 'rf_cui',
  // lingxun
  lingxun: 'lingxun',
  npc_lingxun: 'lingxun',
  town_lingxun: 'lingxun',
  player_lingxun: 'lingxun',
  cabin_lingxun: 'lingxun',
  patron_lingxun: 'lingxun',
  '0x': 'lingxun',
};

/**
 * Resolves any outdoor NPC ID, interior NPC ID, tavern patron ID, sprite ID,
 * or playable species string into one of the 7 canonical `FriendBondId`s.
 */
export function resolveFriendBondId(npcIdOrSpecies: string): FriendBondId | null {
  if (typeof npcIdOrSpecies !== 'string') return null;
  const normalized = npcIdOrSpecies.trim().toLowerCase();
  if (!normalized) return null;
  return ALIAS_TO_FRIEND_ID[normalized] ?? null;
}

export function isBondableFriend(npcId: string): boolean {
  return resolveFriendBondId(npcId) !== null;
}

export interface FriendBondProgress {
  xp: number;
  giftsGiven: number;
  lastGiftAt?: number;
  giftCounts?: Partial<Record<FriendGiftId, number>>;
}

function sanitizeProgress(raw: unknown): FriendBondProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const xp =
    typeof obj.xp === 'number' && Number.isFinite(obj.xp)
      ? Math.max(0, Math.floor(obj.xp))
      : 0;
  const giftsGiven =
    typeof obj.giftsGiven === 'number' && Number.isFinite(obj.giftsGiven)
      ? Math.max(0, Math.floor(obj.giftsGiven))
      : 0;
  const lastGiftAt =
    typeof obj.lastGiftAt === 'number' && Number.isFinite(obj.lastGiftAt)
      ? Math.floor(obj.lastGiftAt)
      : undefined;

  let giftCounts: Partial<Record<FriendGiftId, number>> | undefined;
  if (obj.giftCounts && typeof obj.giftCounts === 'object' && !Array.isArray(obj.giftCounts)) {
    const gcObj = obj.giftCounts as Record<string, unknown>;
    const cleaned: Partial<Record<FriendGiftId, number>> = {};
    for (const gid of ['warm_tea', 'ramen_bowl', 'honey_cake'] as const) {
      const val = gcObj[gid];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        cleaned[gid] = Math.floor(val);
      }
    }
    if (Object.keys(cleaned).length > 0) {
      giftCounts = cleaned;
    }
  }

  return {
    xp,
    giftsGiven,
    ...(lastGiftAt !== undefined ? { lastGiftAt } : {}),
    ...(giftCounts ? { giftCounts } : {}),
  };
}

export function loadFriendBondState(): Record<string, FriendBondProgress> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(FRIEND_BOND_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, FriendBondProgress> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const canonical = resolveFriendBondId(key);
      if (!canonical) continue;
      const sanitized = sanitizeProgress(value);
      if (!sanitized) continue;
      const prev = out[canonical];
      if (!prev) {
        out[canonical] = sanitized;
      } else {
        out[canonical] = {
          xp: Math.max(prev.xp, sanitized.xp),
          giftsGiven: Math.max(prev.giftsGiven, sanitized.giftsGiven),
          lastGiftAt: Math.max(prev.lastGiftAt ?? 0, sanitized.lastGiftAt ?? 0) || undefined,
          giftCounts: { ...(prev.giftCounts ?? {}), ...(sanitized.giftCounts ?? {}) },
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveFriendBondState(state: Record<string, FriendBondProgress>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(FRIEND_BOND_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(FRIEND_BOND_CHANGED_EVENT, { detail: state }));
  } catch {
    // Ignore private-browsing or storage quota errors gracefully.
  }
}

function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number | null;
  isMax: boolean;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  for (let i = FRIEND_BOND_THRESHOLDS.length - 1; i >= 0; i--) {
    if (safeXp >= FRIEND_BOND_THRESHOLDS[i]) {
      level = i + 1;
      break;
    }
  }
  const currentLevelXp = FRIEND_BOND_THRESHOLDS[level - 1] ?? 0;
  const isMax = level >= FRIEND_BOND_THRESHOLDS.length;
  const nextLevelXp = isMax ? null : FRIEND_BOND_THRESHOLDS[level];
  return { level, currentLevelXp, nextLevelXp, isMax };
}

const BASE_LEVEL_TITLES: readonly string[] = [
  '初识好友',
  '熟络伙伴',
  '暖心挚友',
  '默契知音',
  '金色羁绊',
];

export interface FriendBondInfo {
  friendId: FriendBondId | null;
  level: number;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number | null;
  giftsGiven: number;
  isMax: boolean;
  title: string;
  maxBondTitle: string;
  maxBondQuote: string;
}

export function getFriendBondInfo(friendId: string): FriendBondInfo {
  const canonical = resolveFriendBondId(friendId);
  if (!canonical) {
    return {
      friendId: null,
      level: 1,
      xp: 0,
      currentLevelXp: 0,
      nextLevelXp: FRIEND_BOND_THRESHOLDS[1],
      giftsGiven: 0,
      isMax: false,
      title: BASE_LEVEL_TITLES[0],
      maxBondTitle: '',
      maxBondQuote: '',
    };
  }

  const profile = FRIEND_BOND_PROFILES[canonical];
  const state = loadFriendBondState();
  const progress = state[canonical] ?? { xp: 0, giftsGiven: 0 };
  const { level, currentLevelXp, nextLevelXp, isMax } = computeLevelFromXp(progress.xp);
  const title = isMax
    ? profile.maxBondTitle
    : BASE_LEVEL_TITLES[Math.max(0, Math.min(BASE_LEVEL_TITLES.length - 1, level - 1))];

  return {
    friendId: canonical,
    level,
    xp: progress.xp,
    currentLevelXp,
    nextLevelXp,
    giftsGiven: progress.giftsGiven,
    isMax,
    title,
    maxBondTitle: profile.maxBondTitle,
    maxBondQuote: profile.maxBondQuote,
  };
}

export interface GiveFriendGiftResult {
  ok: boolean;
  error?: string;
  replyText: string;
  reactionAction: FriendReactionAction;
  leveledUp: boolean;
  newLevel: number;
  rewardTitle?: string;
  xpGained?: number;
  coinsLeft?: number;
}

export function giveFriendGift(
  friendId: string,
  giftId: FriendGiftId
): GiveFriendGiftResult {
  const gift = FRIEND_GIFT_MAP[giftId];
  const canonical = resolveFriendBondId(friendId);

  if (!gift) {
    return {
      ok: false,
      error: '未知礼物类型',
      replyText: '',
      reactionAction: 'sip_tea',
      leveledUp: false,
      newLevel: 1,
    };
  }

  if (!canonical) {
    return {
      ok: false,
      error: '该居民暂不支持亲友羁绊送礼',
      replyText: '',
      reactionAction: gift.reactionAction,
      leveledUp: false,
      newLevel: 1,
    };
  }

  const profile = FRIEND_BOND_PROFILES[canonical];
  const state = loadFriendBondState();
  const prev = state[canonical] ?? { xp: 0, giftsGiven: 0 };
  const prevLevelInfo = computeLevelFromXp(prev.xp);

  const currentCoins = getTownHoneyCoins();
  if (gift.cost > 0 && currentCoins < gift.cost) {
    return {
      ok: false,
      error: `蜜罐币不足（需要 ${gift.cost} 🍯，当前 ${currentCoins} 🍯）`,
      replyText: '',
      reactionAction: gift.reactionAction,
      leveledUp: false,
      newLevel: prevLevelInfo.level,
      coinsLeft: currentCoins,
    };
  }

  const coinsLeft = gift.cost > 0 ? addTownHoneyCoins(-gift.cost) : currentCoins;
  const nextXp = prev.xp + gift.bondXp;
  const nextGiftsGiven = prev.giftsGiven + 1;
  const nextGiftCounts: Partial<Record<FriendGiftId, number>> = {
    ...(prev.giftCounts ?? {}),
    [giftId]: (prev.giftCounts?.[giftId] ?? 0) + 1,
  };

  const nextState: Record<string, FriendBondProgress> = {
    ...state,
    [canonical]: {
      xp: nextXp,
      giftsGiven: nextGiftsGiven,
      lastGiftAt: Date.now(),
      giftCounts: nextGiftCounts,
    },
  };
  saveFriendBondState(nextState);

  const nextLevelInfo = computeLevelFromXp(nextXp);
  const leveledUp = nextLevelInfo.level > prevLevelInfo.level;
  const reachedMaxNow = leveledUp && nextLevelInfo.isMax;

  const replyPool = profile.giftReplies[giftId];
  const baseReply = replyPool[prev.giftsGiven % replyPool.length] ?? replyPool[0];
  const replyText = reachedMaxNow
    ? `${baseReply} ✨【羁绊满级 Lv.5 · 解锁金色称号「${profile.maxBondTitle}」】${profile.maxBondQuote}`
    : leveledUp
      ? `${baseReply} ✨（与${profile.shortName}的羁绊提升至 Lv.${nextLevelInfo.level}！）`
      : baseReply;

  return {
    ok: true,
    replyText,
    reactionAction: gift.reactionAction,
    leveledUp,
    newLevel: nextLevelInfo.level,
    ...(reachedMaxNow ? { rewardTitle: profile.maxBondTitle } : {}),
    xpGained: gift.bondXp,
    coinsLeft,
  };
}

export interface FriendBondSummary {
  giftedUniqueCount: number;
  maxBondCount: number;
  totalGifts: number;
}

export function getFriendBondSummary(): FriendBondSummary {
  const state = loadFriendBondState();
  let giftedUniqueCount = 0;
  let maxBondCount = 0;
  let totalGifts = 0;

  for (const id of FRIEND_BOND_IDS) {
    const entry = state[id];
    if (!entry) continue;
    if (entry.giftsGiven > 0 || entry.xp > 0) {
      giftedUniqueCount += 1;
    }
    totalGifts += Math.max(0, entry.giftsGiven);
    if (computeLevelFromXp(entry.xp).isMax) {
      maxBondCount += 1;
    }
  }

  return {
    giftedUniqueCount,
    maxBondCount,
    totalGifts,
  };
}
