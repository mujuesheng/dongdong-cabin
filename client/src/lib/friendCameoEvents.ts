/**
 * Cross-Scene Friend Cameos & Town Easter Eggs (`furry_town_cameo_eggs_v1`).
 *
 * Brings all 7 core Furry Town friends (`dongdong`, `cuicuisha`, `mingsu`,
 * `xiaoyu`, `ramian`, `rf_cui`, `lingxun`) out into outer towns, courtyard
 * pair banter, and cozy building interiors with condition-aware easter egg
 * dialogues, first-discovery +35 Honey Coin bonuses, and Passport collection
 * tracking (automatically covered by Steam Cloud & JSON sync via `furry_town_`).
 */

import type { FriendBondId } from './friendBonding';
import { addTownHoneyCoins } from './townEconomy';
import type { PortraitExpression } from '../components/PixelPortrait';
import type { PixelUiIconName } from '../components/PixelUiIcons';

export const FRIEND_CAMEO_STORAGE_KEY = 'furry_town_cameo_eggs_v1';
export const FRIEND_CAMEO_CHANGED_EVENT = 'furrytown:friend-cameo-changed';
export const CAMEO_FIRST_REWARD_COINS = 35;

export type FriendCameoId =
  | 'seaside_lingxun_windchime'
  | 'seaside_xiaoyu_sketch'
  | 'coral_cuicuisha_shells'
  | 'coral_dongdong_waves'
  | 'maple_mingsu_cap'
  | 'maple_rfcui_lantern'
  | 'aurora_ramian_snowbowl'
  | 'aurora_xiaoyu_starlight'
  | 'yard_dongdong_cuicuisha_duo'
  | 'yard_mingsu_lingxun_tea'
  | 'ramen_rfcui_ramian_duo'
  | 'tavern_mingsu_lingxun_toast';

export interface FriendCameoDialogueLine {
  readonly speakerId: FriendBondId;
  readonly speakerName: string;
  readonly expression: PortraitExpression;
  readonly text: string;
}

export interface FriendCameoDef {
  readonly id: FriendCameoId;
  readonly title: string;
  readonly zoneLabel: string;
  readonly clueHint: string;
  readonly primaryFriendId: FriendBondId;
  readonly partnerFriendId?: FriendBondId;
  readonly icon: PixelUiIconName;
  readonly summary: string;
  readonly defaultLines: readonly FriendCameoDialogueLine[];
  readonly secretConditionHint?: string;
  readonly secretLines?: readonly FriendCameoDialogueLine[];
}

export interface FriendCameoSaveState {
  readonly discoveredIds: readonly FriendCameoId[];
  readonly secretTriggeredIds: readonly FriendCameoId[];
  readonly updatedAt: number;
}

export interface TriggerCameoResult {
  readonly cameo: FriendCameoDef;
  readonly lines: readonly FriendCameoDialogueLine[];
  readonly isFirstDiscovery: boolean;
  readonly isSecretVariant: boolean;
  readonly rewardCoins: number;
  readonly totalDiscovered: number;
}

export const FRIEND_CAMEO_DEFS: readonly FriendCameoDef[] = Object.freeze([
  {
    id: 'seaside_lingxun_windchime',
    title: '栈桥听风铃',
    zoneLabel: '潮汐海滨镇',
    clueHint: '在潮汐海滨镇的望海栈桥附近，寻找系着风铃的银狼身影。',
    primaryFriendId: 'lingxun',
    icon: 'winter',
    summary: '凌巽在海滨栈桥借海风调校新挂上的苍龙风铃，黄昏或星夜造访会听到他的私藏心声。',
    secretConditionHint: '黄昏或星夜时段对话触发限定彩蛋',
    defaultLines: [
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'neutral',
        text: '海风比山谷里更有力道——把新打磨的风铃挂在栈桥边，声音能顺着浪花飘出好远。',
      },
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'happy',
        text: '你也来吹海风了？要是地牢打累了，就站这儿听一会儿铃声，呼吸会慢下来。',
      },
    ],
    secretLines: [
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'surprised',
        text: '没想到暮色降下来以后，你也会走到海滨栈桥这一头。',
      },
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'happy',
        text: '看，夕阳和星光落进海面的时候，风铃会多出一道清亮的泛音——这枚幸运铃声留给你。',
      },
    ],
  },
  {
    id: 'seaside_xiaoyu_sketch',
    title: '防波堤海风写生',
    zoneLabel: '潮汐海滨镇',
    clueHint: '在潮汐海滨镇靠近海岸咖啡馆或防波堤一带，留意捧着速写本的访客。',
    primaryFriendId: 'xiaoyu',
    icon: 'book',
    summary: '萧羽趁晴朗海风在防波堤记录浪花的像素纹理，把旅途见闻画进随身手账。',
    defaultLines: [
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'happy',
        text: '海滨镇的浪花是一阶一阶退下去的，画在方格本上刚好能排成整齐的像素色带！',
      },
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'neutral',
        text: '等会儿我把这张海景明信片寄回小屋——你顺便帮我留杯热可可好不好？',
      },
    ],
  },
  {
    id: 'coral_cuicuisha_shells',
    title: '星海浅滩拾贝',
    zoneLabel: '珊瑚珍珠岛',
    clueHint: '前往珊瑚珍珠岛的浅滩木栈道，看看是谁正蹲在浪边挑闪亮贝壳。',
    primaryFriendId: 'cuicuisha',
    icon: 'sparkle',
    summary: '脆脆鲨在珊瑚岛浅滩寻找能反出星空蓝光的珍珠贝，穿着泳装遇见还会触发专属害羞台词。',
    secretConditionHint: '穿着温泉泳装或携带料理拜访触发限定彩蛋',
    defaultLines: [
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'surprised',
        text: '嘘——别吓跑寄居蟹！我刚在珊瑚礁缝里找到一枚泛着蓝光的小海螺！',
      },
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'happy',
        text: '听说把耳朵贴上去能听见深海回声，回小屋我把它摆在书架最显眼的位置！',
      },
    ],
    secretLines: [
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'surprised',
        text: '哇、你也换上轻便海滨装束来踏浪啦？！还带了香喷喷的小镇便当！',
      },
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'happy',
        text: '那今天这片浅滩归我们承包了——捡到最圆的那颗星海珍珠，第一个分给你！',
      },
    ],
  },
  {
    id: 'coral_dongdong_waves',
    title: '礁石采风黑胶样本',
    zoneLabel: '珊瑚珍珠岛',
    clueHint: '在珊瑚珍珠岛的栈桥另一端，寻找带着便携录音机的橙色小狐狸。',
    primaryFriendId: 'dongdong',
    icon: 'music',
    summary: '东东带着微型留声机来珊瑚岛采集潮汐白噪音，打算做成小屋点唱机的隐藏前奏。',
    defaultLines: [
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'happy',
        text: '沙沙的退潮声配上海鸥叫，混进黑胶底噪里简直绝配！',
      },
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'neutral',
        text: '录完这段海风我就回庭院，晚上一起在阁楼试听新版海岛小夜曲吧。',
      },
    ],
  },
  {
    id: 'maple_mingsu_cap',
    title: '枫桥茶摊偷师红油',
    zoneLabel: '赤枫古镇',
    clueHint: '漫步赤枫古镇的红叶灯笼街，留意压低红 M 遮阳帽闻香驻足的流云狼。',
    primaryFriendId: 'mingsu',
    icon: 'autumn',
    summary: '溟溯专程跑来赤枫古镇研究古法枫糖红油汤底；若化身溟溯或满级挚友前来会触发双倍红 M 帽彩蛋。',
    secretConditionHint: '化身溟溯或与溟溯羁绊满级触发镜像吐槽彩蛋',
    defaultLines: [
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'neutral',
        text: '古镇茶摊的炭火慢煨很有意思，要是把这份焦香融进豚骨汤里，拉面肯定会眼前一亮。',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '别告诉拉面我偷偷跑来取经——回去咱们请你尝第一碗改良版赤枫拉面。',
      },
    ],
    secretLines: [
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'surprised',
        text: '等等……红 M 遮阳帽配流云纹，咱俩站在这儿像不像刚从百鬼夜行镜屋走出来的双胞胎？',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '哈哈，既然品味完全撞车，这碗刚出锅的枫糖暖茶就由“资深红帽俱乐部”请客了！',
      },
    ],
  },
  {
    id: 'maple_rfcui_lantern',
    title: '枫桥星轨与落叶糊脸',
    zoneLabel: '赤枫古镇',
    clueHint: '在赤枫古镇的石桥灯笼下，找一位一本正经计算红叶落点的星辉魔导士。',
    primaryFriendId: 'rf_cui',
    icon: 'wand',
    summary: '崔铭哲试图用星辉魔导罗盘预测下一片枫叶的精确落点，结果被一阵秋风完美打脸。',
    defaultLines: [
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'serious',
        text: '根据风速矢量与星辉引力扰动，下一片红叶必然精确落在石桥第三块青砖——',
      },
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'surprised',
        text: '唔！怎么直接贴我帽檐上了？！咳、刚刚那阵妖风不算数，不许笑出声！',
      },
    ],
  },
  {
    id: 'aurora_ramian_snowbowl',
    title: '极光雪夜热汤摊',
    zoneLabel: '极光雪松镇',
    clueHint: '踏入极光雪松镇的雪道中央，循着浓郁豚骨香气寻找蓝毛熊猫大厨。',
    primaryFriendId: 'ramian',
    icon: 'winter',
    summary: '拉面在极光雪松镇支起临时暖汤车，让刚探索完暴风雪山庄的旅人一口回温。',
    defaultLines: [
      {
        speakerId: 'ramian',
        speakerName: '拉面',
        expression: 'happy',
        text: '极光一出来气温就骤降！来来来，刚熬好的雪松味噌豚骨汤，喝一口浑身冒热气！',
      },
      {
        speakerId: 'ramian',
        speakerName: '拉面',
        expression: 'surprised',
        text: '连雪花飘进碗沿都瞬间化了——这大概就是全小镇最暖和的观光位了吧！',
      },
    ],
  },
  {
    id: 'aurora_xiaoyu_starlight',
    title: '霜翼望雪夜话',
    zoneLabel: '极光雪松镇',
    clueHint: '在极光雪松镇与漫步雪原的萧羽畅聊，感受雪镇与极光交织的静谧。',
    primaryFriendId: 'xiaoyu',
    icon: 'star',
    summary: '萧羽在极光雪松镇仰望绿色极光帷幕，与你约定下一次冒险的下一站。',
    defaultLines: [
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'happy',
        text: '你终于也逛到极光雪松镇啦！每次抬头看极光像丝绸一样慢慢铺开，烦恼就全吹散了。',
      },
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'neutral',
        text: '如果暴风雪山庄的谜题解累了，记得常回来雪道散散步，我一直都在。',
      },
    ],
  },
  {
    id: 'yard_dongdong_cuicuisha_duo',
    title: '庭院双狐日常互怼',
    zoneLabel: '小屋庭院',
    clueHint: '在小屋庭院中与东东或脆脆鲨互动（当两人同在庭院时触发双人彩蛋）。',
    primaryFriendId: 'dongdong',
    partnerFriendId: 'cuicuisha',
    icon: 'heart',
    summary: '东东当场抓包脆脆鲨在穿衣镜前偷试新卫衣，两人默契互怼充满小屋烟火气。',
    defaultLines: [
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'happy',
        text: '脆脆鲨，我刚才路过窗台怎么看见你对着穿衣镜转了三圈？又偷偷配新穿搭啦？',
      },
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'surprised',
        text: '喂！那叫「登台前仪表巡检」！而且你尾巴上还粘着刚才拆黑胶封膜的亮片呢！',
      },
    ],
  },
  {
    id: 'yard_mingsu_lingxun_tea',
    title: '长椅暖茶慢聊',
    zoneLabel: '小屋庭院',
    clueHint: '在小屋庭院或温泉附近，与溟溯或凌巽在黄昏/星夜搭话触发默契彩蛋。',
    primaryFriendId: 'mingsu',
    partnerFriendId: 'lingxun',
    icon: 'sunset',
    summary: '溟溯与凌巽在庭院树下碰杯暖茶，顺便点评你在地牢里的飒爽连招。',
    defaultLines: [
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'neutral',
        text: '刚才在庭院听见地牢传送门响，看来今天又有几个不长眼的 Boss 领盒饭了。',
      },
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'happy',
        text: '你的冲刺节奏比前几天利落多了。来，这杯刚温好的麦茶留给凯旋的主角。',
      },
    ],
  },
  {
    id: 'ramen_rfcui_ramian_duo',
    title: '星辉控温豚骨汤之争',
    zoneLabel: '深夜拉面馆',
    clueHint: '走进小镇的深夜拉面馆，旁听拉面大厨与星辉魔导士的跨界厨艺辩论。',
    primaryFriendId: 'ramian',
    partnerFriendId: 'rf_cui',
    icon: 'sparkle',
    summary: '崔铭哲提议用星辉法阵给拉面锅恒温 96.4 度，被拉面大厨一勺浓汤轻松说服。',
    defaultLines: [
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'serious',
        text: '拉面老板，只要在汤釜底部刻一道星辉恒温符文，就能把骨汤沸点误差锁死在千分之一内！',
      },
      {
        speakerId: 'ramian',
        speakerName: '拉面',
        expression: 'happy',
        text: '哈哈，大魔法师先尝一口我凭手感熬出来的原汤再说——来，加倍叉烧配溏心蛋！',
      },
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'surprised',
        text: '……唔！这鲜味确实超出秘典记载……老板，再来一碗，符文的事明天再议！',
      },
    ],
  },
  {
    id: 'tavern_mingsu_lingxun_toast',
    title: '风语酒馆午夜碰杯',
    zoneLabel: '风语酒馆',
    clueHint: '推开风语酒馆大门，听听吧台边关于小镇旧日传说的举杯闲谈。',
    primaryFriendId: 'lingxun',
    partnerFriendId: 'mingsu',
    icon: 'crown',
    summary: '凌巽与溟溯在壁炉暖光下举起蜂蜜麦芽饮，为所有踏遍福瑞小镇的旅人干杯。',
    defaultLines: [
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'happy',
        text: '壁炉火旺起来了，今夜风语酒馆的蜂蜜麦芽气泡正好最绵密。',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '既然主角推门进来了，那这一杯必须敬咱们越建越热闹的福瑞小镇——干杯！',
      },
    ],
  },
]);

const CAMEO_MAP: Readonly<Record<FriendCameoId, FriendCameoDef>> = Object.freeze(
  FRIEND_CAMEO_DEFS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<FriendCameoId, FriendCameoDef>,
  ),
);

export function getFriendCameoDef(id: FriendCameoId): FriendCameoDef {
  return CAMEO_MAP[id];
}

export function loadFriendCameoSave(): FriendCameoSaveState {
  const empty: FriendCameoSaveState = {
    discoveredIds: [],
    secretTriggeredIds: [],
    updatedAt: 0,
  };
  if (typeof window === 'undefined' || !window.localStorage) return empty;
  try {
    const raw = window.localStorage.getItem(FRIEND_CAMEO_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<FriendCameoSaveState> | null;
    const validIds = new Set<string>(FRIEND_CAMEO_DEFS.map((d) => d.id));
    const discoveredIds = Array.isArray(parsed?.discoveredIds)
      ? (parsed.discoveredIds.filter((x): x is FriendCameoId => typeof x === 'string' && validIds.has(x)))
      : [];
    const secretTriggeredIds = Array.isArray(parsed?.secretTriggeredIds)
      ? (parsed.secretTriggeredIds.filter((x): x is FriendCameoId => typeof x === 'string' && validIds.has(x)))
      : [];
    return {
      discoveredIds: Array.from(new Set(discoveredIds)),
      secretTriggeredIds: Array.from(new Set(secretTriggeredIds)),
      updatedAt: typeof parsed?.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return empty;
  }
}

function saveFriendCameoSave(next: FriendCameoSaveState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(FRIEND_CAMEO_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  window.dispatchEvent(new CustomEvent<FriendCameoSaveState>(FRIEND_CAMEO_CHANGED_EVENT, { detail: next }));
}

export function isFriendCameoDiscovered(id: FriendCameoId): boolean {
  return loadFriendCameoSave().discoveredIds.includes(id);
}

/**
 * Record discovery of a cross-scene Friend Cameo Easter Egg.
 * Awards a one-time +35 Honey Coin bonus on first discovery and returns the
 * dialogue lines (using secret variant when the special condition is met).
 */
export function triggerFriendCameo(
  id: FriendCameoId,
  options?: { secretConditionMet?: boolean },
): TriggerCameoResult {
  const cameo = CAMEO_MAP[id];
  const prev = loadFriendCameoSave();
  const isFirstDiscovery = !prev.discoveredIds.includes(id);
  const isSecretVariant = Boolean(options?.secretConditionMet && cameo.secretLines && cameo.secretLines.length > 0);

  let rewardCoins = 0;
  if (isFirstDiscovery) {
    addTownHoneyCoins(CAMEO_FIRST_REWARD_COINS);
    rewardCoins = CAMEO_FIRST_REWARD_COINS;
  }

  const nextDiscovered = isFirstDiscovery
    ? [...prev.discoveredIds, id]
    : prev.discoveredIds;
  const nextSecrets =
    isSecretVariant && !prev.secretTriggeredIds.includes(id)
      ? [...prev.secretTriggeredIds, id]
      : prev.secretTriggeredIds;

  if (isFirstDiscovery || nextSecrets.length !== prev.secretTriggeredIds.length) {
    saveFriendCameoSave({
      discoveredIds: nextDiscovered,
      secretTriggeredIds: nextSecrets,
      updatedAt: Date.now(),
    });
  }

  return {
    cameo,
    lines: isSecretVariant && cameo.secretLines ? cameo.secretLines : cameo.defaultLines,
    isFirstDiscovery,
    isSecretVariant,
    rewardCoins,
    totalDiscovered: nextDiscovered.length,
  };
}
