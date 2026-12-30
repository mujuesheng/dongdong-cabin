/**
 * Cross-Scene Friend Cameos & Town Easter Eggs (`furry_town_cameo_eggs_v1`).
 *
 * Brings all 7 core Furry Town friends (`dongdong`, `cuicuisha`, `mingsu`,
 * `xiaoyu`, `ramian`, `rf_cui`, `lingxun`) out into outer towns, courtyard
 * pair banter, and cozy building interiors with condition-aware easter egg
 * dialogues, first-discovery +35 Honey Coin bonuses, and Passport collection
 * tracking (automatically covered by Steam Cloud & JSON sync via `furry_town_`).
 */

import { EDITION } from './editionConfig';
import { awardFriendBondXp, type FriendBondId } from './friendBonding';
import { tryAddTownHoneyCoins } from './townEconomy';
import { recordDailyLoopPillar } from './townGameplayLoop';
import type { PortraitExpression } from '../components/PixelPortrait';
import type { PixelUiIconName } from '../components/PixelUiIcons';

export const FRIEND_CAMEO_STORAGE_KEY = 'furry_town_cameo_eggs_v1';
export const FRIEND_CAMEO_CHANGED_EVENT = 'furrytown:friend-cameo-changed';
export const CAMEO_FIRST_REWARD_COINS = 35;
export const CAMEO_FIRST_BOND_XP = 12;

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
  | 'tavern_mingsu_lingxun_toast'
  | 'seaside_pier_sunset_banter'
  | 'maple_shrine_lantern_tea'
  | 'aurora_snow_stargaze_trio'
  | 'market_ramen_stall_rivalry'
  | 'rainy_magic_bookstore_eavesdrop'
  | 'onsen_sakura_steam_banter'
  | 'coral_twilight_arcade_bet'
  | 'station_midnight_clock_watch';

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
  readonly thirdFriendId?: FriendBondId;
  readonly bondXpReward?: number;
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
  readonly ok?: boolean;
  readonly cameo: FriendCameoDef;
  readonly lines: readonly FriendCameoDialogueLine[];
  readonly isFirstDiscovery: boolean;
  readonly isSecretVariant: boolean;
  readonly rewardCoins: number;
  readonly totalDiscovered: number;
  readonly rewardBondXp?: number;
  readonly bondedFriendIds?: readonly FriendBondId[];
  readonly totalCameos?: number;
}

export const FRIEND_CAMEO_DEFS: readonly FriendCameoDef[] = Object.freeze([
  {
    id: 'seaside_lingxun_windchime',
    title: '栈桥听风铃',
    zoneLabel: '潮汐海滨镇',
    clueHint: '在潮汐海滨镇的望海栈桥附近，寻找系着风铃的风系龙身影。',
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
    summary: '萧羽在极光雪松镇仰望绿色极光帷幕，与你约定冒险的下一站。',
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
    secretConditionHint: '黄昏或星夜时段在庭院对话触发暖茶夜话彩蛋',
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
    secretLines: [
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '晚风一吹下来，院子里的草木香跟刚焙好的麦茶正好配成一对——这会儿连巡街都舍不得走快了。',
      },
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'happy',
        text: '暮色和星光最适合歇一口气。来，坐长椅这边，这壶刚续上的热茶一直替你温着呢。',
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
  {
    id: 'seaside_pier_sunset_banter',
    title: '栈桥落日赌浪约',
    zoneLabel: '潮汐海滨镇',
    clueHint: '黄昏时分漫步潮汐海滨镇的望海栈桥，听听三位伙伴对着灯塔光束打赌的笑谈。',
    primaryFriendId: 'dongdong',
    partnerFriendId: 'lingxun',
    thirdFriendId: 'cuicuisha',
    bondXpReward: 18,
    icon: 'sunset',
    summary: '东东、凌巽与脆脆鲨在海滨栈桥并排看落日，戏称潮声里藏着失落的第四拍，凌巽则默默注视着雾海边界。',
    secretConditionHint: '黄昏落日时段或通关《雾海灯塔》后触发深海余音彩蛋',
    defaultLines: [
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'happy',
        text: '我赌三串炭烤扇贝！等灯塔光束第三次扫过防波堤，浪花肯定刚好漫到我脚边这块木板！',
      },
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'neutral',
        text: '咦……你们有没有觉得，海浪拍在栈桥桩子上的节拍总在第四拍慢半秒？像我阁楼里那张缺了尾奏的旧黑胶。',
      },
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'serious',
        text: '雾海外的暗流一向不按常理出牌。不过只要栈桥的灯火亮着、绒谷那边的锚点稳着，风浪就翻不过堤坝。',
      },
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'surprised',
        text: '喂！你们俩怎么看着落日突然聊起深奥话题啦？快看，浪头来了——哈哈我猜中了，今晚海獭小馆凌巽请客！',
      },
    ],
    secretLines: [
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'happy',
        text: '白帆船长的百年铜齿重新转动以后，连这片落日海面的雾气都清澈了不少。',
      },
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'happy',
        text: '而且你听——灯塔的雾笛声和海风混在一起，正好把那半拍空白补圆了！真希望七年前的夜晚也能像今天这样温暖。',
      },
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'happy',
        text: '那以后每回海边放晴我们都一起来听钟看海！谁也不许再一个人偷偷守在屋里啦！',
      },
    ],
  },
  {
    id: 'maple_shrine_lantern_tea',
    title: '赤枫神社灯下茗谈',
    zoneLabel: '赤枫古镇',
    clueHint: '在赤枫古镇的红灯笼参道与茶摊附近，偶遇围坐品热抹茶的三位亲友。',
    primaryFriendId: 'xiaoyu',
    partnerFriendId: 'mingsu',
    thirdFriendId: 'rf_cui',
    bondXpReward: 18,
    icon: 'autumn',
    summary: '萧羽、溟溯与崔铭哲在绯樱神社的九十九盏红灯下品茶闲聊，意外听见示波器捕捉到的熟悉回响。',
    secretConditionHint: '星夜时段或完成赤枫探秘后触发九十九灯秘闻',
    defaultLines: [
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'neutral',
        text: '怪事，刚才巷口分明没起风，神社檐下那排红灯笼的影子却齐刷刷偏了半寸。',
      },
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'serious',
        text: '哼哼，幸亏我随身带着便携星轨示波器——看这波峰，又是一丝 104.2MHz 的微弱共鸣，源头直指内陆绒谷！',
      },
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'happy',
        text: '先别把茶凉了呀。团子丸刚烤好的红豆鲷鱼烧配热抹茶最香了——我觉得这些红灯笼不是在示警，而是在替远方的人留一盏归路灯。',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '……行吧，难得出来歇脚，算你说得有理。老崔，把你那嗡嗡响的仪器先收进斗篷里，趁热吃点心。',
      },
    ],
    secretLines: [
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'surprised',
        text: `你来得正好！第九十九盏红灯方才闪了一下，我的罗盘指针竟不指向神社正殿，而是牢牢锁向了${EDITION.isPureGame ? '绒谷小屋' : '东东小屋'}的烟囱方向。`,
      },
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'neutral',
        text: '同为赤狐血脉的感应吗……绯樱巫女说，有些借命守诺的旧伤，必须靠一群人的真心才能慢慢化开。',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '那还等什么？等会儿顺路帮东东多带一盒热乎红豆鲷鱼烧回去，咱们一块把他的旧账算清楚！',
      },
    ],
  },
  {
    id: 'aurora_snow_stargaze_trio',
    title: '雪松钟楼守星夜话',
    zoneLabel: '极光雪松镇',
    clueHint: '在极光雪松镇的星光冰湖与祈愿钟楼之间，寻找捧着热可可仰望极光的三人组。',
    primaryFriendId: 'xiaoyu',
    partnerFriendId: 'lingxun',
    thirdFriendId: 'dongdong',
    bondXpReward: 18,
    icon: 'star',
    summary: '萧羽、凌巽与东东在雪夜极光下分享棉花糖热可可，静听冰湖底下仿佛与绒谷相连的隐约共振。',
    secretConditionHint: '星夜或雪松古堡放晴后触发冰湖星脉彩蛋',
    defaultLines: [
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'neutral',
        text: '圆滚滚教练说，夜深人静时把耳朵贴近星光冰湖，能听见冰层下面传来极轻的嗡鸣，像一条通向南方地底的河流。',
      },
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'happy',
        text: '哇，那听起来就像把一整座极光镇刻进了透明彩胶唱片里！不过站久了鼻子好冰，快喝一口霜糖店长的棉花糖可可暖暖爪子～',
      },
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'neutral',
        text: '把围巾再绕一圈，风从钟楼那边灌过来可不客气。你难得跑这么远透透气，可别着凉了让我替你挨脆脆鲨念叨。',
      },
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'surprised',
        text: '哎呀凌巽，你递围巾的动作也太熟练了吧！快分你半块热松饼当谢礼！',
      },
    ],
    secretLines: [
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'happy',
        text: '看，极光倒映在冰湖上的翡翠光带，正好和你的呼吸节奏同频亮起来了。',
      },
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'happy',
        text: '七年前我以为北方的风雪永远不会停。现在有你在，冰岩的祈愿铜钟和绒谷的暖灯，终于又连成同一片星空了。',
      },
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'happy',
        text: `嘿嘿，那咱们拉钩——等雪化了，把极光镇的大家都请回${EDITION.isPureGame ? '绒谷小屋' : '东东小屋'}办一场通宵听歌茶话会！`,
      },
    ],
  },
  {
    id: 'market_ramen_stall_rivalry',
    title: '夜市拉面汤头擂台',
    zoneLabel: '福瑞夜市',
    clueHint: '夜幕降临后逛逛福瑞夜市蓝熊猫拉面馆前，围观一场热气腾腾的秘制汤底争霸赛。',
    primaryFriendId: 'ramian',
    partnerFriendId: 'mingsu',
    thirdFriendId: 'cuicuisha',
    bondXpReward: 18,
    icon: 'firework',
    summary: '溟溯携赤枫红油踢馆挑战拉面十二小时金汤，脆脆鲨火速自荐当盲测评委顺便蹭吃双倍叉烧。',
    secretConditionHint: '星夜夜市时段或与拉面、溟溯均达 Lv.3 羁绊触发宵夜加餐彩蛋',
    defaultLines: [
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '拉面老板，今天我带回来了赤枫古镇的炭煨秘制红油！敢不敢拿你的招牌十二小时豚骨汤现场比一局？',
      },
      {
        speakerId: 'ramian',
        speakerName: '拉面',
        expression: 'surprised',
        text: '哟呵，压着红 M 帽来踢馆啦？行啊！我这口老汤釜从七年前那个大雾夜重新点火起，就没输过任何一碗宵夜！',
      },
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'happy',
        text: '专业盲测评审官已就位！！为了保证公平公正，请两位大厨各自端上一碗加倍叉烧、双份溏心蛋的特大份，我绝不偏心！',
      },
      {
        speakerId: 'ramian',
        speakerName: '拉面',
        expression: 'happy',
        text: '哈哈哈哈！合着你俩一唱一和，最后赢麻了的是某只闻香而来的深蓝小狐狸呀！来，主角也坐下，人人有份！',
      },
    ],
    secretLines: [
      {
        speakerId: 'ramian',
        speakerName: '拉面',
        expression: 'happy',
        text: '既然头号铁杆都在场，干脆别分胜负了——把溟溯的赤枫焦香红油淋进我的黄金豚骨原汤，推出今晚隐藏限定「流云双绝面」！',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '嘶……这一口浓醇带微辛，直接把魂都香飘了！老规矩，第一碗留给帮小镇忙前忙后的主角。',
      },
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'surprised',
        text: '等等，别忘了给我留两颗流心溏心蛋！！今晚的夜市灯笼亮得比烟花还好看呢！',
      },
    ],
  },
  {
    id: 'rainy_magic_bookstore_eavesdrop',
    title: '雨夜魔导书架窃语',
    zoneLabel: '星弦魔法铺',
    clueHint: '细雨纷飞或星夜推开星弦魔法铺木门，在漂浮古籍书架后悄声旁听一场秘典整理。',
    primaryFriendId: 'rf_cui',
    partnerFriendId: 'xiaoyu',
    bondXpReward: 15,
    icon: 'rain',
    summary: '雨滴轻叩彩绘玻璃，崔铭哲与萧羽在魔导书架间核对泛黄的星图卷宗，顺手请偷听的你共饮肉桂暖茶。',
    secretConditionHint: '雨天或星夜造访星弦魔法铺触发书脊秘码彩蛋',
    defaultLines: [
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'serious',
        text: '奇怪，这卷 1998 年留存的航海星图，每一页页脚都少记了一小节——整本加起来，刚好空出「第四百零四拍」的留白。',
      },
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'neutral',
        text: '雨声打在屋檐上真安静呀……你看书架后面那位竖着耳朵偷听的旅人，是不是已经被我们的神秘气氛吸引过来了？',
      },
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'surprised',
        text: '咳咳！原来是你啊！既然被发现了，那这壶刚煮好的星尘肉桂热茶必须分你一杯——顺便帮我压住那本老想自己翻页的占星词典！',
      },
    ],
    secretLines: [
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'neutral',
        text: '嘘，看这两页星图夹缝里滑出来的黄铜书签——背面刻着「K404 · 归航预留席」。',
      },
      {
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        expression: 'happy',
        text: '别担心，每一段暂时缺失的乐谱，都会在雨停之后重新找到愿意合唱的人。今天先好好暖暖手吧。',
      },
    ],
  },
  {
    id: 'onsen_sakura_steam_banter',
    title: '樱花温泉雾气茶局',
    zoneLabel: '樱花温泉',
    clueHint: '前往樱花温泉的露天竹林池畔，看看谁在氤氲花瓣雾气里玩起了水上托盘漂流。',
    primaryFriendId: 'dongdong',
    partnerFriendId: 'ramian',
    thirdFriendId: 'mingsu',
    bondXpReward: 18,
    icon: 'spring',
    summary: '东东、拉面与溟溯在樱花温泉一边泡汤一边漂浮传冰牛奶，笑闹间道出守候小镇的温柔心愿。',
    secretConditionHint: '黄昏或星夜泡温泉时触发樱花茶亭品茶彩蛋',
    defaultLines: [
      {
        speakerId: 'ramian',
        speakerName: '拉面',
        expression: 'happy',
        text: '看我这记「黄金汤勺水上漂」——冰镇鲜奶和刚烤好的蜂蜜棉花糖，顺着温泉水流精准送达东东面前！',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'surprised',
        text: '喂喂喂！拐弯太急啦，木托盘直接撞我头上叠好的毛巾卷上了！这波操作扣十分！',
      },
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'happy',
        text: '哈哈哈哈！接住啦接住啦！樱花瓣飘进热气里的感觉真好——要是每天都能和大家这样无忧无虑地泡温泉聊闲天就好了。',
      },
    ],
    secretLines: [
      {
        speakerId: 'ramian',
        speakerName: '拉面',
        expression: 'happy',
        text: '夜风凉起来了，山顶观星台旁边的樱花茶亭正好沏好了热茶！来，一人一碗抹茶配蜂蜜团子，暖到心坎里！',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '不管外域还有多少怪谈和迷雾等着解，这口樱花温泉和咱们的宵夜摊，谁也别想少一个位子。',
      },
      {
        speakerId: 'dongdong',
        speakerName: '东东',
        expression: 'happy',
        text: '嗯！有你们在，还有你陪我一起守着小屋，这一晚的星空比记忆里任何时候都亮。',
      },
    ],
  },
  {
    id: 'coral_twilight_arcade_bet',
    title: '荧光浅滩漂流瓶谜约',
    zoneLabel: '珊瑚珍珠岛',
    clueHint: '在珊瑚珍珠岛的荧光浅滩与椰汁吧附近，留意正争着破译发光漂流瓶的两位伙伴。',
    primaryFriendId: 'cuicuisha',
    partnerFriendId: 'rf_cui',
    bondXpReward: 15,
    icon: 'compass',
    summary: '脆脆鲨在浅滩捞到一枚刻着黄铜坐标的荧光漂流瓶，和崔铭哲展开一场“魔导破译 vs 街机手速”的趣味比拼。',
    secretConditionHint: '星夜荧光潮汐或通关《星潮幽灵船》后触发珍珠罗盘回声',
    defaultLines: [
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'surprised',
        text: '大魔法师快看！我在彩羽的椰汁吧外头捞到一只会发蓝光的漂流瓶，瓶塞底下还刻着一串神秘坐标呢！',
      },
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'serious',
        text: '妙哉！这微弱的荧光残韵与星潮幽灵船的珍珠罗盘同源——给我十分钟，我定能用星辉算法算出它的起点！',
      },
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'happy',
        text: '那咱俩比赛！看是你先破译完漂流瓶，还是我先在游艺厅刷新高分记录——输的人请吃海盐焦糖冰沙！',
      },
    ],
    secretLines: [
      {
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        expression: 'happy',
        text: '听！星弦琴刚拨出一声泛音，漂流瓶里的蓝光就顺着海风亮了起来——那是墨潮船长的星潮号在远海致意呢。',
      },
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'happy',
        text: '嘿嘿，坐标最后指回的居然就是福瑞小镇的方向！看来不管漂多远，所有好东西都会顺着浪花回家呀！',
      },
    ],
  },
  {
    id: 'station_midnight_clock_watch',
    title: '零点零四站台听钟',
    zoneLabel: '森林车站',
    clueHint: '站在森林车站停在 00:04 的黄铜站台钟下，倾听三位守望者关于列车与归途的悄悄话。',
    primaryFriendId: 'lingxun',
    partnerFriendId: 'mingsu',
    thirdFriendId: 'cuicuisha',
    bondXpReward: 18,
    icon: 'clock',
    summary: '凌巽、溟溯与脆脆鲨在森林车站的旧铜钟下吹风闲谈，细数每一条连通外域的铁轨何时再次鸣笛。',
    secretConditionHint: '星夜时段或已解锁 K404 列车线触发站台铜钟彩蛋',
    defaultLines: [
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'neutral',
        text: '旺财警卫每天把站台铜钟擦得这么亮，指针却一直停在零点零四分——我口袋里的车票一靠近就会微微发热呢。',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'neutral',
        text: '站台屋檐下的穿堂风很有意思：左手边带着海滨的咸味，右手边混着雪松与红枫叶的气息，所有外域的铁轨最后都在这儿汇合。',
      },
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'happy',
        text: '别紧张。停运七年的老线路既然因为你的到来重新亮起了信号灯，那下一班进站的列车，只会载着好消息回家。',
      },
    ],
    secretLines: [
      {
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        expression: 'surprised',
        text: '哇！！你们听见了吗？！刚才黄铜站台钟清脆地「咔哒」响了一声，秒针真的往前跳了一格！',
      },
      {
        speakerId: 'mingsu',
        speakerName: '溟溯',
        expression: 'happy',
        text: '看来连这趟最固执的午夜专列，也终于肯把停滞的七年翻篇了。',
      },
      {
        speakerId: 'lingxun',
        speakerName: '凌巽',
        expression: 'happy',
        text: '风向正顺，信号全绿。不管下一站想去哪座小镇，我们随时陪你检票上车。',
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
    Object.create(null) as Record<FriendCameoId, FriendCameoDef>,
  ),
);

export function getFriendCameoDef(id: FriendCameoId): FriendCameoDef {
  return Object.prototype.hasOwnProperty.call(CAMEO_MAP, id)
    ? CAMEO_MAP[id]
    : (undefined as unknown as FriendCameoDef);
}

export function getCameosByZone(zoneLabel: string): readonly FriendCameoDef[] {
  if (typeof zoneLabel !== 'string' || !zoneLabel.trim()) return [];
  const normalized = zoneLabel.trim();
  return FRIEND_CAMEO_DEFS.filter((c) => c.zoneLabel === normalized);
}

export function getCameosFeaturingFriend(friendId: FriendBondId): readonly FriendCameoDef[] {
  return FRIEND_CAMEO_DEFS.filter(
    (c) =>
      c.primaryFriendId === friendId ||
      c.partnerFriendId === friendId ||
      c.thirdFriendId === friendId,
  );
}

export function loadFriendCameoSave(): FriendCameoSaveState {
  const empty: FriendCameoSaveState = {
    discoveredIds: [],
    secretTriggeredIds: [],
    updatedAt: 0,
  };
  if (typeof window === 'undefined') return empty;
  try {
    const storage = window.localStorage;
    if (!storage) return empty;
    const raw = storage.getItem(FRIEND_CAMEO_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<FriendCameoSaveState> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return empty;
    const validIds = new Set<string>(FRIEND_CAMEO_DEFS.map((d) => d.id));
    const discoveredIds = Array.isArray(parsed.discoveredIds)
      ? (parsed.discoveredIds.filter((x): x is FriendCameoId => typeof x === 'string' && validIds.has(x)))
      : [];
    const secretTriggeredIds = Array.isArray(parsed.secretTriggeredIds)
      ? (parsed.secretTriggeredIds.filter((x): x is FriendCameoId => typeof x === 'string' && validIds.has(x)))
      : [];
    return {
      discoveredIds: Array.from(new Set(discoveredIds)),
      secretTriggeredIds: Array.from(new Set(secretTriggeredIds)),
      updatedAt:
        typeof parsed.updatedAt === 'number' &&
        Number.isFinite(parsed.updatedAt) &&
        parsed.updatedAt >= 0
          ? parsed.updatedAt
          : 0,
    };
  } catch {
    return empty;
  }
}

export function getFriendCameoProgress(): {
  discoveredCount: number;
  secretCount: number;
  totalCount: number;
  completionRatio: number;
} {
  const save = loadFriendCameoSave();
  const totalCount = FRIEND_CAMEO_DEFS.length;
  const discoveredCount = save.discoveredIds.length;
  return {
    discoveredCount,
    secretCount: save.secretTriggeredIds.length,
    totalCount,
    completionRatio: totalCount > 0 ? discoveredCount / totalCount : 0,
  };
}

function saveFriendCameoSave(next: FriendCameoSaveState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    storage.setItem(FRIEND_CAMEO_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent<FriendCameoSaveState>(FRIEND_CAMEO_CHANGED_EVENT, { detail: next }));
    return true;
  } catch {
    // ignore quota errors
    return false;
  }
}

export function isFriendCameoDiscovered(id: FriendCameoId): boolean {
  if (!Object.prototype.hasOwnProperty.call(CAMEO_MAP, id)) return false;
  return loadFriendCameoSave().discoveredIds.includes(id);
}

/**
 * Record discovery of a cross-scene Friend Cameo Easter Egg.
 * Awards a one-time +35 Honey Coin bonus and small discovery Bond XP to all
 * participating friends on first discovery, returning the dialogue lines
 * (using secret variant when the special condition is met).
 */
export function triggerFriendCameo(
  id: FriendCameoId,
  options?: { secretConditionMet?: boolean },
): TriggerCameoResult {
  if (!Object.prototype.hasOwnProperty.call(CAMEO_MAP, id)) {
    const prev = loadFriendCameoSave();
    return {
      ok: false,
      cameo: undefined as unknown as FriendCameoDef,
      lines: [],
      isFirstDiscovery: false,
      isSecretVariant: false,
      rewardCoins: 0,
      totalDiscovered: prev.discoveredIds.length,
      rewardBondXp: 0,
      bondedFriendIds: [],
      totalCameos: FRIEND_CAMEO_DEFS.length,
    };
  }
  const cameo = CAMEO_MAP[id];
  const prev = loadFriendCameoSave();
  const isFirstDiscovery = !prev.discoveredIds.includes(id);
  const isSecretVariant = Boolean(options?.secretConditionMet && cameo.secretLines && cameo.secretLines.length > 0);

  const nextDiscovered = isFirstDiscovery
    ? [...prev.discoveredIds, id]
    : prev.discoveredIds;
  const nextSecrets =
    isSecretVariant && !prev.secretTriggeredIds.includes(id)
      ? [...prev.secretTriggeredIds, id]
      : prev.secretTriggeredIds;

  let persisted = true;
  if (isFirstDiscovery || nextSecrets.length !== prev.secretTriggeredIds.length) {
    persisted = saveFriendCameoSave({
      discoveredIds: nextDiscovered,
      secretTriggeredIds: nextSecrets,
      updatedAt: Date.now(),
    });
  }

  let rewardCoins = 0;
  let rewardBondXp = 0;
  const bondedFriendIds: FriendBondId[] = [];
  if (isFirstDiscovery && persisted) {
    const credit = tryAddTownHoneyCoins(CAMEO_FIRST_REWARD_COINS, {
      skipArcadeMultiplier: true,
    });
    if (!credit.ok) {
      saveFriendCameoSave(prev);
      return {
        ok: false,
        cameo,
        lines: isSecretVariant && cameo.secretLines ? cameo.secretLines : cameo.defaultLines,
        isFirstDiscovery: false,
        isSecretVariant,
        rewardCoins: 0,
        totalDiscovered: prev.discoveredIds.length,
        rewardBondXp: 0,
        bondedFriendIds: [],
        totalCameos: FRIEND_CAMEO_DEFS.length,
      };
    }
    rewardCoins = credit.appliedDelta;

    const participants = Array.from(
      new Set<FriendBondId>(
        [cameo.primaryFriendId, cameo.partnerFriendId, cameo.thirdFriendId].filter(
          (fid): fid is FriendBondId => Boolean(fid),
        ),
      ),
    );
    const xpEach = cameo.bondXpReward ?? CAMEO_FIRST_BOND_XP;
    for (const fid of participants) {
      const awarded = awardFriendBondXp(fid, xpEach);
      if (awarded.ok && awarded.friendId) {
        bondedFriendIds.push(awarded.friendId);
      }
    }
    if (bondedFriendIds.length > 0) {
      rewardBondXp = xpEach;
    }
  }

  try {
    recordDailyLoopPillar('explore');
  } catch {
    // ignore storage/loop errors
  }

  return {
    ok: persisted,
    cameo,
    lines: isSecretVariant && cameo.secretLines ? cameo.secretLines : cameo.defaultLines,
    isFirstDiscovery: isFirstDiscovery && persisted,
    isSecretVariant,
    rewardCoins,
    totalDiscovered: persisted ? nextDiscovered.length : prev.discoveredIds.length,
    rewardBondXp,
    bondedFriendIds,
    totalCameos: FRIEND_CAMEO_DEFS.length,
  };
}
