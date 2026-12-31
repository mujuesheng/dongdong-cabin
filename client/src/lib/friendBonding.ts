/**
 * 《东东的小屋》 7 位亲友深度羁绊送礼系统 (Friend Bonding & Gifting Engine)
 *
 * Persists friendship XP, gift counts, and Lv.5 golden bond unlocks in
 * `localStorage` under `'dongdong_friend_bonding_v1'`, deducting paid gift
 * costs from the unified Town Honey Coin wallet via `townEconomy.ts`.
 */

import { EDITION } from './editionConfig';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from './townEconomy';
import { recordDailyLoopPillar } from './townGameplayLoop';
import type { PixelUiIconName } from '../components/PixelUiIcons';

export const FRIEND_BOND_STORAGE_KEY = 'dongdong_friend_bonding_v1';
export const FRIEND_BOND_CHANGED_EVENT = 'dongdong:friend-bond-changed';
export const DAILY_FREE_WARM_TEA_LIMIT = 2;

function isValidCalendarDateKey(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const maxYear = new Date().getFullYear() + 1;
  if (y < 2000 || y > maxYear || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

function isActiveFriendBondDate(storedDate: string | undefined, todayKey: string): boolean {
  return isValidCalendarDateKey(storedDate) && storedDate >= todayKey;
}

function getFriendBondLocalDateKey(now: Date = new Date()): string {
  const safeNow = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const y = safeNow.getFullYear();
  const m = String(safeNow.getMonth() + 1).padStart(2, '0');
  const d = String(safeNow.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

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
    label: '递一杯暖茶',
    buttonLabel: '暖茶(免费)',
    emoji: '✦',
    cost: 0,
    bondXp: 15,
    reactionAction: 'sip_tea',
    desc: '免费暖心热茶，小酌一口增加 15 点羁绊值（每位亲友每日限 2 杯）。',
  },
  {
    id: 'ramen_bowl',
    label: '请吃招牌拉面',
    buttonLabel: '拉面(10币)',
    emoji: '◆',
    cost: 10,
    bondXp: 35,
    reactionAction: 'cheer_joy',
    desc: '热腾腾的夜市豚骨拉面，增加 35 点羁绊值。',
  },
  {
    id: 'honey_cake',
    label: '送手作蜂蜜蛋糕',
    buttonLabel: '蛋糕(20币)',
    emoji: '★',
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

export type FriendBondMilestoneLevel = 2 | 3 | 4 | 5;

export interface FriendBondProfile {
  readonly id: FriendBondId;
  readonly name: string;
  readonly shortName: string;
  readonly emoji: string;
  readonly accent: string;
  readonly maxBondTitle: string;
  readonly maxBondQuote: string;
  readonly giftReplies: Readonly<Record<FriendGiftId, readonly string[]>>;
  readonly highAffinityGiftReplies: Readonly<Record<FriendGiftId, readonly string[]>>;
  readonly tierMilestones: Readonly<Record<FriendBondMilestoneLevel, string>>;
  readonly favoriteDishReplies: readonly string[];
}

export const FRIEND_BOND_PROFILES: Readonly<Record<FriendBondId, FriendBondProfile>> = {
  dongdong: {
    id: 'dongdong',
    name: '橙色小狐狸·东东',
    shortName: '东东',
    emoji: '★',
    accent: '#f59e0b',
    maxBondTitle: '永恒音律知己',
    maxBondQuote: '「小屋的暖灯、黑胶的旋律，还有和脆脆鲨以及你在小镇并肩走过的每一天，都是我最珍藏的乐章。」',
    giftReplies: {
      warm_tea: [
        '呜哇，刚好润润嗓子！喝完这杯暖茶待会儿给你们多放两张私藏黑胶唱片～',
        '热乎乎的茶香配音符耳饰刚好合拍！我顺手也帮脆脆鲨留半杯暖手～',
        '茶杯边还飘着柑橘叶的清香，端在手里连窗外的晚风都变温柔了。',
      ],
      ramen_bowl: [
        '哇！热气腾腾的招牌豚骨拉面！拉面馆的头汤就是香，快叫脆脆鲨一起分溏心蛋～',
        '这也太丰盛了吧！嗦一口面条感觉灵感直接满格，今晚小屋派对加演一首！',
        '连海苔片都还脆生生的！刚调完阁楼留声机正饿着呢，这一碗太及时了！',
      ],
      honey_cake: [
        '是我最爱的手作蜂蜜蛋糕！！甜度刚刚好，额头上的休止符都要跟着开心跳起舞啦～',
        '天呐松松软软还带柑橘蜜香！切两大块，一块分给脆脆鲨，一块留给最暖心的你！',
        '烤到金黄的蛋糕边最香了！快坐下来一起分，我顺手把最欢快的那张爵士黑胶换上～',
      ],
    },
    highAffinityGiftReplies: {
      warm_tea: [
        '你每次泡的暖茶温度都跟我记忆里小屋炉火一样刚刚好……坐近一点吧，今晚的新曲只先放给你听。',
        '只要听见你推门进来的脚步声，手里这杯热茶就莫名比平时更甜三分，谢谢你一直陪着小屋。',
      ],
      ramen_bowl: [
        '哈哈，你连我喜欢多加一勺葱花和半熟溏心蛋都记得清清楚楚！这碗面下肚，感觉能再守着小镇唱一百年！',
        '每次你端着热拉面来找我，我都在想——原来被人惦记着回家吃饭，是这么让人安心的事啊。',
      ],
      honey_cake: [
        '是我最最偏爱的手作蜂蜜蛋糕！只要有你在旁边分这块蛋糕，额头上的休止符就再也不是停顿，而是最温暖的切分音。',
        '偷偷告诉你，我把和你一起吃过的每一块蜂蜜蛋糕日期都记在唱片封套背面啦——今天这一页要画上金色星星！',
      ],
    },
    tierMilestones: {
      2: '「原来和你聊黑胶和日常可以这么轻松！以后小屋的客厅沙发，永远替你留最软的那一格。」',
      3: '「不知不觉，你已经成了我写新旋律时第一个想分享的人。不管去多远的外域，累了就回来喝口热茶吧。」',
      4: '「有些藏了七年的心事，以前我只敢写进没署名的 B 面唱片里……但如果是你，我愿意慢慢放给你听。」',
      5: '「小屋的暖灯、黑胶的旋律，还有和脆脆鲨以及你在小镇并肩走过的每一天，都是我最珍藏的乐章。」',
    },
    favoriteDishReplies: [
      '这香气一闻就知道是你亲手在像素厨房掌勺的！热乎乎的甜香直往心里钻，今晚留声机为你单曲循环！',
      '太犯规了吧，居然端来我念叨好久的拿手料理！快拿副碗筷一起尝，一个人吃这么幸福太可惜啦！',
    ],
  },
  cuicuisha: {
    id: 'cuicuisha',
    name: '深蓝狐狸·脆脆鲨',
    shortName: '脆脆鲨',
    emoji: '✦',
    accent: '#38bdf8',
    maxBondTitle: '星海贴贴挚爱',
    maxBondQuote: `「耳边的小蓝铃铛每次叮当响，都是因为你在身边呀——以后也要一直牵手逛遍${EDITION.isPureGame ? '绒谷小屋' : '东东的小屋'}和小镇！」`,
    giftReplies: {
      warm_tea: [
        '嘿嘿，暖呼呼的茶捧在爪心里好舒服呀～右耳的小蓝铃铛都在轻轻晃呢',
        '刚好有点想喝热饮！喝完暖茶继续窝在小屋沙发上一起贴贴发呆吧～',
        '刚在游艺厅连闯三关手都发凉了，你递来的这杯热茶直接满血复活！',
      ],
      ramen_bowl: [
        '哇！！是夜市招牌叉烧拉面！热汤香味飘得老远，快跟东东一起趁热嗦光光',
        '溏心蛋居然还是流心的！太懂我的口味啦，开心得大尾巴都甩出浪花咯～',
        '双倍叉烧配热浓汤！吃饱喝足待会儿咱们再去海滨镇比赛捡闪亮贝壳！',
      ],
      honey_cake: [
        '哇啊啊是金闪闪的手作蜂蜜蛋糕！甜甜的奶油沾到鼻梁创可贴上了啦，超幸福～',
        '这也太宠了吧！吃一口感觉整个人都要飘起来转圈圈，今晚海盐牛奶加双倍甜！',
        '蓬松到像咬了一口落日云朵！这绝对是全福瑞小镇 S+ 级的超级补给品！',
      ],
    },
    highAffinityGiftReplies: {
      warm_tea: [
        '嘿嘿，其实我根本不渴，就是喜欢你端着暖茶走过来叫我名字的样子！快坐下，尾巴分你一半当靠垫～',
        '耳边的小蓝铃铛早就记住你的脚步节奏啦——捧着你递的热茶，连下雨天都变成最期待的冒险日！',
      ],
      ramen_bowl: [
        '哼哼，就知道只有你会把最大那片叉烧悄悄夹到我碗里！那说好了，这碗吃完由我罩着你通关所有地牢！',
        '和你并肩嗦热面的时候我就在想，不管前面的列车和雾海藏着什么谜题，只要搭档是你，我一步都不会退！',
      ],
      honey_cake: [
        '呜哇——连蜂蜜蛋糕上的糖霜弧度都刚好是我最爱的那家！快低下头，我要把今天份的最甜第一口分给你！',
        '老实说，以前我总怕大家悄悄一个人扛下秘密……但现在有你和东东在身边分吃这块蛋糕，我就一点也不怕啦！',
      ],
    },
    tierMilestones: {
      2: '「耶！冒险搭档默契值飙升！以后不管是街机打榜还是浅滩拾贝，头号队友位置我都替你锁死啦！」',
      3: '「其实我大大咧咧的时候，最在意的就是你有没有玩得开心——谢谢你总接住我奇奇怪怪的突发奇想！」',
      4: '「耳边的小蓝铃铛一见到你就停不下来！说好啦，以后不管去哪座外域小镇，都不许丢下我一个人偷跑！」',
      5: `「耳边的小蓝铃铛每次叮当响，都是因为你在身边呀——以后也要一直牵手逛遍${EDITION.isPureGame ? '绒谷小屋' : '东东的小屋'}和小镇！」`,
    },
    favoriteDishReplies: [
      '天呐居然是我最馋的那道亲手料理！！这香气简直直击灵魂，快把盘子端稳，我要开启狂炫模式啦！',
      '呜哇你也太会做饭了吧！！比夜市头牌还合我胃口，今天宣布你是本大侠认证的五星御用主厨！',
    ],
  },
  mingsu: {
    id: 'mingsu',
    name: '流云狼·溟溯',
    shortName: '溟溯',
    emoji: '◆',
    accent: '#facc15',
    maxBondTitle: '深夜拉面铁杆',
    maxBondQuote: '「红 M 帽檐下看过小镇无数晴雨，但最惬意的永远是和你一起逛完夜市、再去吧台并肩嗦一碗滚烫的豚骨面！」',
    giftReplies: {
      warm_tea: [
        '谢啦！刚吹完晚风喝口暖茶正合适，感觉浑身金白流云纹都暖融融的',
        '好香的焙茶～顺口解腻，刚好为待会儿去拉面馆加餐热个身！',
        '火候挺稳，茶汤不涩。陪我在长椅上吹两分钟夜风再走吧。',
      ],
      ramen_bowl: [
        '好家伙，居然直接端来一碗招牌叉烧豚骨拉面！！这浓汤和笋干，绝对是拉面馆头牌水准，我直接狂喜开嗦！',
        '你太懂我了！！没有什么烦恼是一碗加蛋招牌拉面解决不了的——再来杯波霸奶茶就封神啦！',
        '这碗面端上来的时机堪比绝杀！刚在风口盯完异常路线，正缺这口滚烫骨汤压惊！',
      ],
      honey_cake: [
        '哟，手作蜂蜜蛋糕当餐后甜点？蓬松香甜完全不腻，拉面配蛋糕简直双倍快乐，忍不住晃起节拍啦！',
        '哈哈今天是什么好日子，连蜂蜜蛋糕都安排上了！沾沾流云好运，下次宵夜算我请客！',
        '红 M 帽檐都差点被这股蜂蜜香勾得抬起来了——手艺真不赖，谢了搭档！',
      ],
    },
    highAffinityGiftReplies: {
      warm_tea: [
        '风向一变我就猜到你会拎着热茶过来。别客气，这截檐下挡风的位置，一直只留给你和我自己。',
        '平时我嘴上嫌麻烦，但你递来的热茶我从来没凉过一口——谢了，铁哥们。',
      ],
      ramen_bowl: [
        '哈哈，不愧是我的深夜拉面头号铁杆！连葱丝和蒜油的比例都精准踩在我的心巴上，今天这碗我必须连汤喝干净！',
        '外域的风浪再诡异，只要回到夜市能和你并肩嗦上这碗滚烫豚骨面，就觉得整座小镇稳得像铁打的一样。',
      ],
      honey_cake: [
        '嘴上说着我只认咸口夜宵，结果你送来的蜂蜜蛋糕我每次都吃得一块不剩……行吧，在你面前认输也不丢狼。',
        '这块蛋糕甜得恰到好处。记住啊，往后不管是赤枫古巷还是深夜案卷，只要你喊一声，我的后背永远交给你。',
      ],
    },
    tierMilestones: {
      2: '「眼光不错，挺合拍的嘛。往后在夜市碰见风向不对或者好玩的摊子，我第一个拉你凑热闹。」',
      3: '「老实说，能让我把红 M 帽檐抬高说话的家伙没几个——算你一个，下次宵夜别跟我抢着买单。」',
      4: '「外域的暗流我替你盯紧了。有你在身边兜底，哪怕再诡异的百鬼长街，走起来也跟散步一样踏实。」',
      5: '「红 M 帽檐下看过小镇无数晴雨，但最惬意的永远是和你一起逛完夜市、再去吧台并肩嗦一碗滚烫的豚骨面！」',
    },
    favoriteDishReplies: [
      '好家伙，你这厨房手艺已经能去夜市开分店了吧！！刚好戳中我最馋的那一口，直接封神！',
      '闻着香味我就把帽檐扶正了——能吃到你亲手做的拿手菜，今天这趟巡街值回十倍票价！',
    ],
  },
  xiaoyu: {
    id: 'xiaoyu',
    name: '霜翼旅者·萧羽',
    shortName: '萧羽',
    emoji: '✦',
    accent: '#7dd3fc',
    maxBondTitle: '极光同行旅伴',
    maxBondQuote: `「飞越再多风雪与云海，只要想起${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}的灯火与你递来的暖意，霜蓝羽翼就永远有归处的方向。」`,
    giftReplies: {
      warm_tea: [
        '谢谢你的暖茶～微烫的茶气散在冰蓝羽毛边，比极光雪镇的热可可还治愈呢',
        '旅途歇脚时能喝上一杯温茶，连远行带来的风霜都悄悄融化了',
        '端着这杯温茶翻速写本，笔尖划过纸页的声音都变得格外宁静。',
      ],
      ramen_bowl: [
        '哇，热腾腾的招牌拉面！刚从雪镇飞过来正饿着呢，这一口浓汤直接暖到翅膀尖啦',
        `${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}的烟火气果然最迷人～谢谢你请客，吃完这碗面又能轻盈飞跃云端了`,
        '滚烫的汤面冒着白雾，像把极光雪夜最温暖的灯火盛进了碗里，真好吃！',
      ],
      honey_cake: [
        '是带着阳光气息的手作蜂蜜蛋糕！甜甜的香气像极了雪后初晴的晨光，忍不住想振翅转一圈～',
        '这么精致的蜂蜜蛋糕，我都舍不得一口吃完了……谢谢你总把最温柔的旅途记忆留给我',
        '金黄松软的蛋糕配一点清茶最棒了，我顺手把这一刻也画进随身手账里好不好？',
      ],
    },
    highAffinityGiftReplies: {
      warm_tea: [
        '每次穿过北方的风雪回到绒谷，最先想念的就是你递来的这杯暖茶——好像只要握住它，星轨的残响就会安静下来。',
        '茶雾升起来的时候，连我翼尖沾着的雪粒都化成小水珠啦。能与你这样安静对坐，比看遍千山星海还要珍贵。',
      ],
      ramen_bowl: [
        '你总是算准我刚飞完长途的时间端来热面呢……这一碗吃下去，不仅身体暖了，连一路上悬着的心也稳稳落回地面。',
        '等极光镇的风雪彻底停歇，我们也在雪松钟楼下摆一张小木桌，一起吃一碗冒着热气的面吧。',
      ],
      honey_cake: [
        '收到你亲手带来的蜂蜜蛋糕，我才真正明白“归处”的味道是什么样的——微甜、温热，而且永远有人在等我降落。',
        '我把你送过的所有温柔小事都折成了手账里的星辰书签，今天这块蜂蜜蛋糕，就排在最闪亮的第一页吧。',
      ],
    },
    tierMilestones: {
      2: '「旅途中能遇到愿意停下来听风声的同伴真好。下次我在海滨或雪镇写生时，也把你画进风景里吧。」',
      3: '「不知从什么时候起，每次展开霜翼起飞，我都会下意识先回头看看小镇那盏暖灯——因为知道你在下面。」',
      4: '「星轨和极光里藏着太多沉重的回声，但只要你的节奏在我身旁响起，我就确信一定能找到不牺牲任何人的答案。」',
      5: `「飞越再多风雪与云海，只要想起${EDITION.isPureGame ? '福瑞小镇' : '东东小镇'}的灯火与你递来的暖意，霜蓝羽翼就永远有归处的方向。」`,
    },
    favoriteDishReplies: [
      '居然是你亲手烹制的我最爱的料理！这一口暖意直接驱散了所有风雪疲惫，真的好幸福……',
      '香气里满是用心的味道呢～能尝到你的拿手好菜，感觉下一段跨越云海的旅程也会一路顺风！',
    ],
  },
  ramian: {
    id: 'ramian',
    name: '蓝熊猫·拉面',
    shortName: '拉面',
    emoji: '◆',
    accent: '#38bdf8',
    maxBondTitle: '沸汤节拍搭档',
    maxBondQuote: '「耳机里的鼓点、滚沸十二小时的豚骨高汤，还有你这个最懂味道的头号铁哥们——拉面馆的灯永远为你留着！」',
    giftReplies: {
      warm_tea: [
        '哟，谢啦兄弟！颠勺站了一下午，喝口清香暖茶瞬间回血，耳机里的 BGM 都更带劲了',
        '讲究！热茶正好漱漱口，待会儿试新汤底味觉灵敏度直接拉满',
        '护目镜都差点被热茶熏出雾气啦——这波润喉补给给满分！',
      ],
      ramen_bowl: [
        '哈哈居然反过来请我吃招牌拉面！让我用异色瞳仔细品鉴下火候——嗯，面条筋道汤头够醇，有两把刷子！',
        '绝了！平时都是我给大伙下厨，被朋友请吃一碗热乎拉面的感觉原来这么爽，干杯汤勺！',
        '这葱花切得利落，骨汤收得够浓！要不改天咱俩联手出个夜市限定双厨套餐？',
      ],
      honey_cake: [
        '好家伙手作蜂蜜蛋糕？！蓝熊猫拉面馆忙完宵夜正缺一口甜食续命，护目镜一推直接跟着节拍蹦起来！',
        '香迷糊了！这蜂蜜焦香太顶了，回头我研发一款限定蜂蜜波霸奶茶专门纪念今天！',
        '咸香拉面之后来一块金黄蜂蜜蛋糕，这味觉节奏简直比副歌 Drop 还带感！',
      ],
    },
    highAffinityGiftReplies: {
      warm_tea: [
        '嘿，你连我熬汤换班的空档都摸得门清！喝完你这杯暖茶，今晚就算忙到零点零四分之后，店檐下的灯也照样精神！',
        '老伙计就是懂行——别人只看见我颠勺帅气，只有你记得顺手给我递一杯润嗓子的温茶，谢了！',
      ],
      ramen_bowl: [
        '七年前我重新点亮面摊灯笼时就发过誓，要让每个疲惫的人都能喝上热汤。现在被你端着一碗热面反过来暖到，这感觉真是顶到天花板了！',
        '哈哈，不愧是我的沸汤节拍头号搭档！这碗面咱们一人一半，再来两杯加冰波霸，今晚不醉不归！',
      ],
      honey_cake: [
        '我的天，又是你亲手挑的头牌蜂蜜蛋糕！别说了，拉面馆吧台最靠近汤锅暖气的 VIP 黄金座，从今天起永久刻上你的名字！',
        '这口甜直接给我充了百分之两百的电！回头不管是极光雪夜还是夜市大祭典，我的移动暖汤车随时替你开路！',
      ],
    },
    tierMilestones: {
      2: '「痛快！你这味蕾和节拍感都特别对我的胃口，以后来拉面馆，加面加葱全算我请客！」',
      3: '「大伙都说我熬的豚骨汤能治百病，其实让我每天干劲满满的秘方，是吧台前总有你这样懂味道的熟客。」',
      4: '「说句掏心窝的话——七年前那场静默夜之后，我已经很久没像现在这样，觉得这条夜市街真的热腾腾活过来了。」',
      5: '「耳机里的鼓点、滚沸十二小时的豚骨高汤，还有你这个最懂味道的头号铁哥们——拉面馆的灯永远为你留着！」',
    },
    favoriteDishReplies: [
      '哇塞！！这火候、这香气，简直是专业级大厨水准！你居然还记得我最爱这口，让我直接跟着鼓点摇起来！',
      '太顶了太顶了！！吃下你亲手做的拿手好菜，我感觉自己研发新汤底的灵感像泉水一样往外冒！',
    ],
  },
  rf_cui: {
    id: 'rf_cui',
    name: '魔导吟游狼·RF崔铭哲',
    shortName: 'RF崔铭哲',
    emoji: '★',
    accent: '#60a5fa',
    maxBondTitle: '星弦共鸣知音',
    maxBondQuote: '「聚光灯会熄灭，魔药会用尽，唯独与知音共鸣过的那段星弦旋律，会在每晚的风里轻轻回响。」',
    giftReplies: {
      warm_tea: [
        '多谢这份暖茶～唱完一曲治愈吟游歌喝一口润喉，连星弦琴音都更清澈了',
        '淡淡茶香配上星辉微光，此刻正适合放慢节奏，咱们随便聊聊近况吧',
        '嗯，水温恰在七十八度上下——无需法阵校准，你的心意本身便是最完美的配比。',
      ],
      ramen_bowl: [
        '哈哈，魔法铺闭店前能吃上一碗热乎招牌拉面，比任何高阶恢复魔药都管用！多谢款待',
        '太惬意了！暖胃的豚骨汤下肚，连绕着书架飞的魔法书都兴奋地打起拍子了',
        '咳……虽然我常念叨要保持魔导士的优雅，但面对这碗滚烫叉烧面，礼仪可以暂缓十分钟！',
      ],
      honey_cake: [
        '居然是手作蜂蜜蛋糕！金黄光泽宛如浓缩的星露，今晚聚光灯舞台必须为你即兴弹一首欢快舞曲！',
        '甜而不腻、余韵悠长——这份心意我收进星图手账里啦，来跟着旋律一起摇摆吧',
        '如此精致的烘烤香气，连架上那台老示波器都跟着跳出了圆润的金色波形！',
      ],
    },
    highAffinityGiftReplies: {
      warm_tea: [
        '监听了七年 104.2MHz 的孤寂频段，头一回觉得，茶杯轻碰桌面的声音比任何星轨信号都要动听。请坐，我的知音。',
        '每当你推开魔法铺风铃递来这杯暖茶，满屋子躁动的魔导器都会瞬间乖巧下来——你大概天生带着安抚人心的共振频率。',
      ],
      ramen_bowl: [
        '哈哈，连拉面老板都没能用汤勺完全收服的星辉魔导士，倒是一次次败在你端来的热拉面手下——真是一场心甘情愿的完败！',
        '深夜核对完古卷再和你分一碗热汤面，忽然觉得哪怕星海秘典里少了第四百零四拍，我们也一定能亲手补写回来。',
      ],
      honey_cake: [
        '宛如凝结了整片夏夜星露的蜂蜜蛋糕！收下你的心意之前，请允许我用星弦琴为你奏响一段只属于我们两人的私藏小夜曲。',
        '真奇特……所有魔导文献都记载奇迹需要等价交换，可你送来的这块蛋糕，却只凭纯粹的温暖就点亮了我整晚的灵感。',
      ],
    },
    tierMilestones: {
      2: '「有意思，你的波长与星弦琴的泛音竟如此契合！欢迎随时光临魔法铺，稀奇古怪的藏品都向你敞开。」',
      3: '「平日里大家多半只把我当成爱摆架子的神秘馆长，唯有你愿意耐心听完我的频谱推演——这份理解，弥足珍贵。」',
      4: '「示波器上记录了七年的杂音与偏移，如今终于迎来了最清澈的主旋律。无论星图指向何处，我都愿做你的同行学者。」',
      5: '「聚光灯会熄灭，魔药会用尽，唯独与知音共鸣过的那段星弦旋律，会在每晚的风里轻轻回响。」',
    },
    favoriteDishReplies: [
      '妙不可言！这香气层次分明宛如交响乐章，没想到你竟记住了我最偏爱的一道佳肴，今晚魔导铺加演一场专场演奏！',
      '太惊艳了！吃下你亲手烹制的挚爱料理，连魔力回路都充盈着暖金色的愉悦微光，多谢款待！',
    ],
  },
  lingxun: {
    id: 'lingxun',
    name: '风系龙·凌巽 (0x)',
    shortName: '凌巽',
    emoji: '◆',
    accent: '#38bdf8',
    maxBondTitle: '风语微醺挚友',
    maxBondQuote: '「清风无拘，代码随心；交完委托回酒馆时，知道吧台边有你这位聊得来、懂分寸的老友，便是最自在的好时光。」',
    giftReplies: {
      warm_tea: [
        '谢了。刚写完一段小工具顺便吹吹风，这杯暖茶温度拿捏得刚好，喝着很舒服',
        '偶尔把麦芽酒换成热茶歇歇也不错，轻松坐会儿聊两句挺自在的',
        '巡完界外风口回来正好手凉，这杯茶来得恰到好处。',
      ],
      ramen_bowl: [
        '哟，拉面馆的招牌豚骨？探店雷达瞬间响了——这碗汤底确实扎实，谢你请客，回头请你喝风薄荷特调',
        '干完悬赏委托正想找顿硬核宵夜，这碗拉面来得太及时了，满分探店体验！',
        '热汤配劲道面条，比酒馆里干啃麦芽饼干痛快多了。记我账上，下回换我回请。',
      ],
      honey_cake: [
        '手作蜂蜜蛋糕啊，火候和甜度都调得很稳嘛——难得情绪高涨一回，跟着酒馆音乐晃两步庆祝下',
        '平时我挺挑嘴的，但这块蜂蜜蛋糕确实惊艳，记进我的美食探店 S 级清单了',
        '甜味收得很干净，不糊嗓子。你挑点心的眼光，跟你在地牢里的走位一样准。',
      ],
    },
    highAffinityGiftReplies: {
      warm_tea: [
        '以前在雾海边独自守夜，习惯了风冷茶凉。现在每次推开酒馆门都能接过你递来的热茶，倒真有点习惯被老友照应的感觉了。',
        '别站着了，坐吧台里侧来。风铃响的时候我就知道是你——这杯暖茶算你请，今晚酒馆壁炉前的故事算我讲。',
      ],
      ramen_bowl: [
        '哈哈，你这探店投喂的精准度越来越离谱了。吃饱这碗硬核豚骨，外域再大的风浪我也能替你和东东多挡三成。',
        '老实说，七年来我一直以为守界是件只能一个人扛的冷差事。直到能和你这样并肩吃宵夜，才觉得吹过的风也挺温柔。',
      ],
      honey_cake: [
        '全小镇大概只有你能让我这个老挑嘴心甘情愿把甜点排进 S+ 榜首——行吧，为了这块蜂蜜蛋糕，今晚我破例多陪你聊半小时。',
        '收下了。记住，以后在任何外域遇到棘手麻烦，别硬撑，听见风铃响就往后退半步，剩下的交给我。',
      ],
    },
    tierMilestones: {
      2: '「做事利落，聊天也不绕弯子——挺合我脾气的。以后在酒馆碰见，风薄荷特调算我请。」',
      3: '「你的身手和定力长进很快。既然靠得住，外域几处风口的小道消息，回头我慢慢透给你。」',
      4: '「有些旧誓我守了七年，从没想过会有人把界外和绒谷重新连起来。谢了，能把后背托付给你的感觉不赖。」',
      5: '「清风无拘，代码随心；交完委托回酒馆时，知道吧台边有你这位聊得来、懂分寸的老友，便是最自在的好时光。」',
    },
    favoriteDishReplies: [
      '哟，亲手下厨做的正好是我探店清单上的心头好？这火候稳得没话说——我宣布你直接晋升风语酒馆荣誉客座主厨。',
      '香气一飘出来我就知道稳了。能吃到老友亲手做的拿手菜，比交完十份 S 级悬赏还痛快。',
    ],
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
  return Object.prototype.hasOwnProperty.call(ALIAS_TO_FRIEND_ID, normalized)
    ? ALIAS_TO_FRIEND_ID[normalized]
    : null;
}

export function isBondableFriend(npcId: string): boolean {
  return resolveFriendBondId(npcId) !== null;
}

export interface FriendBondProgress {
  xp: number;
  giftsGiven: number;
  lastGiftAt?: number;
  giftCounts?: Partial<Record<FriendGiftId, number>>;
  freeTeaDate?: string;
  freeTeaCount?: number;
}

function sanitizeProgress(raw: unknown): FriendBondProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const xp =
    typeof obj.xp === 'number' && Number.isFinite(obj.xp)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(obj.xp)))
      : 0;
  const giftsGiven =
    typeof obj.giftsGiven === 'number' && Number.isFinite(obj.giftsGiven)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(obj.giftsGiven)))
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
        cleaned[gid] = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(val));
      }
    }
    if (Object.keys(cleaned).length > 0) {
      giftCounts = cleaned;
    }
  }

  const trimmedFreeTeaDate =
    typeof obj.freeTeaDate === 'string' ? obj.freeTeaDate.trim() : '';
  const freeTeaDate = isValidCalendarDateKey(trimmedFreeTeaDate)
    ? trimmedFreeTeaDate
    : undefined;
  const freeTeaCount =
    typeof obj.freeTeaCount === 'number' && Number.isFinite(obj.freeTeaCount)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(obj.freeTeaCount)))
      : undefined;

  return {
    xp,
    giftsGiven,
    ...(lastGiftAt !== undefined ? { lastGiftAt } : {}),
    ...(giftCounts ? { giftCounts } : {}),
    ...(freeTeaDate !== undefined ? { freeTeaDate } : {}),
    ...(freeTeaDate !== undefined && freeTeaCount !== undefined ? { freeTeaCount } : {}),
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
        const mergedFreeTeaDate =
          (prev.freeTeaDate ?? '') >= (sanitized.freeTeaDate ?? '')
            ? prev.freeTeaDate
            : sanitized.freeTeaDate;
        const mergedFreeTeaCount =
          mergedFreeTeaDate
            ? prev.freeTeaDate === mergedFreeTeaDate && sanitized.freeTeaDate === mergedFreeTeaDate
              ? Math.max(prev.freeTeaCount ?? 0, sanitized.freeTeaCount ?? 0)
              : prev.freeTeaDate === mergedFreeTeaDate
                ? prev.freeTeaCount
                : sanitized.freeTeaCount
            : undefined;
        out[canonical] = {
          xp: Math.max(prev.xp, sanitized.xp),
          giftsGiven: Math.max(prev.giftsGiven, sanitized.giftsGiven),
          lastGiftAt: Math.max(prev.lastGiftAt ?? 0, sanitized.lastGiftAt ?? 0) || undefined,
          giftCounts: { ...(prev.giftCounts ?? {}), ...(sanitized.giftCounts ?? {}) },
          ...(mergedFreeTeaDate ? { freeTeaDate: mergedFreeTeaDate } : {}),
          ...(mergedFreeTeaDate && mergedFreeTeaCount !== undefined
            ? { freeTeaCount: mergedFreeTeaCount }
            : {}),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveFriendBondState(state: Record<string, FriendBondProgress>): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(FRIEND_BOND_STORAGE_KEY, JSON.stringify(state));
    try {
      window.dispatchEvent(new CustomEvent(FRIEND_BOND_CHANGED_EVENT, { detail: state }));
    } catch {
      // Ignore post-write event dispatch errors
    }
    return true;
  } catch {
    return false;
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

export function getFriendBondTierTitle(friendId: string, level: number): string {
  const canonical = resolveFriendBondId(friendId);
  const clamped = Math.max(1, Math.min(BASE_LEVEL_TITLES.length, Math.floor(level)));
  if (canonical && clamped >= FRIEND_BOND_THRESHOLDS.length) {
    return FRIEND_BOND_PROFILES[canonical].maxBondTitle;
  }
  return BASE_LEVEL_TITLES[clamped - 1] ?? BASE_LEVEL_TITLES[0];
}

export function getFriendBondMilestoneLine(friendId: string, level: number): string {
  const canonical = resolveFriendBondId(friendId);
  if (!canonical) return '';
  const profile = FRIEND_BOND_PROFILES[canonical];
  if (level >= 5) return profile.tierMilestones[5];
  if (level === 4) return profile.tierMilestones[4];
  if (level === 3) return profile.tierMilestones[3];
  if (level === 2) return profile.tierMilestones[2];
  return '';
}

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
  tierMilestoneQuote?: string;
  freeTeaUsedToday: number;
  freeTeaRemainingToday: number;
  freeTeaDailyLimit: number;
}

export function getFriendDailyFreeTeaStatus(
  friendId: string,
  now: Date = new Date()
): { usedToday: number; remainingToday: number; dailyLimit: number } {
  const canonical = resolveFriendBondId(friendId);
  if (!canonical) {
    return { usedToday: 0, remainingToday: 0, dailyLimit: DAILY_FREE_WARM_TEA_LIMIT };
  }
  const todayKey = getFriendBondLocalDateKey(now);
  const progress = loadFriendBondState()[canonical];
  const usedToday =
    progress && isActiveFriendBondDate(progress.freeTeaDate, todayKey)
      ? Math.min(DAILY_FREE_WARM_TEA_LIMIT, Math.max(0, Math.floor(progress.freeTeaCount ?? 0)))
      : 0;
  return {
    usedToday,
    remainingToday: Math.max(0, DAILY_FREE_WARM_TEA_LIMIT - usedToday),
    dailyLimit: DAILY_FREE_WARM_TEA_LIMIT,
  };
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
      freeTeaUsedToday: 0,
      freeTeaRemainingToday: 0,
      freeTeaDailyLimit: DAILY_FREE_WARM_TEA_LIMIT,
    };
  }

  const profile = FRIEND_BOND_PROFILES[canonical];
  const state = loadFriendBondState();
  const progress = state[canonical] ?? { xp: 0, giftsGiven: 0 };
  const { level, currentLevelXp, nextLevelXp, isMax } = computeLevelFromXp(progress.xp);
  const title = isMax
    ? profile.maxBondTitle
    : BASE_LEVEL_TITLES[Math.max(0, Math.min(BASE_LEVEL_TITLES.length - 1, level - 1))];
  const tierMilestoneQuote = getFriendBondMilestoneLine(canonical, level);
  const todayKey = getFriendBondLocalDateKey();
  const freeTeaUsedToday = isActiveFriendBondDate(progress.freeTeaDate, todayKey)
    ? Math.min(DAILY_FREE_WARM_TEA_LIMIT, Math.max(0, Math.floor(progress.freeTeaCount ?? 0)))
    : 0;
  const freeTeaRemainingToday = Math.max(0, DAILY_FREE_WARM_TEA_LIMIT - freeTeaUsedToday);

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
    ...(tierMilestoneQuote ? { tierMilestoneQuote } : {}),
    freeTeaUsedToday,
    freeTeaRemainingToday,
    freeTeaDailyLimit: DAILY_FREE_WARM_TEA_LIMIT,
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
  milestoneMessage?: string;
  xpGained?: number;
  coinsLeft?: number;
  freeTeaRemainingToday?: number;
}

function hasBuiltStarlightGarlandDirect(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem('furry_town_gameplay_loop_v1');
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { builtProjects?: unknown } | null;
    return Boolean(
      parsed &&
        Array.isArray(parsed.builtProjects) &&
        parsed.builtProjects.includes('starlight_garland')
    );
  } catch {
    return false;
  }
}

export function giveFriendGift(
  friendId: string,
  giftId: FriendGiftId
): GiveFriendGiftResult {
  const gift =
    typeof giftId === 'string' &&
    Object.prototype.hasOwnProperty.call(FRIEND_GIFT_MAP, giftId)
      ? FRIEND_GIFT_MAP[giftId]
      : undefined;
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
  const todayKey = getFriendBondLocalDateKey();
  const freeTeaDateActive = isActiveFriendBondDate(prev.freeTeaDate, todayKey);
  const freeTeaUsedBefore = freeTeaDateActive
    ? Math.max(0, Math.floor(prev.freeTeaCount ?? 0))
    : 0;

  if (giftId === 'warm_tea' && freeTeaUsedBefore >= DAILY_FREE_WARM_TEA_LIMIT) {
    return {
      ok: false,
      error: `今日免费暖茶已达上限（${DAILY_FREE_WARM_TEA_LIMIT}/${DAILY_FREE_WARM_TEA_LIMIT}），明天再来或赠礼吧`,
      replyText: '',
      reactionAction: gift.reactionAction,
      leveledUp: false,
      newLevel: prevLevelInfo.level,
      coinsLeft: currentCoins,
      freeTeaRemainingToday: 0,
    };
  }

  if (gift.cost > 0 && currentCoins < gift.cost) {
    return {
      ok: false,
      error: `蜜罐币不足（需要 ${gift.cost} 蜜罐币，当前 ${currentCoins} 蜜罐币）`,
      replyText: '',
      reactionAction: gift.reactionAction,
      leveledUp: false,
      newLevel: prevLevelInfo.level,
      coinsLeft: currentCoins,
    };
  }

  const garlandMult = hasBuiltStarlightGarlandDirect() ? 1.2 : 1;
  const xpGained = Math.round(gift.bondXp * garlandMult);
  const nextXp = Math.min(Number.MAX_SAFE_INTEGER, prev.xp + xpGained);
  const nextGiftsGiven = Math.min(Number.MAX_SAFE_INTEGER, prev.giftsGiven + 1);
  const nextGiftCounts: Partial<Record<FriendGiftId, number>> = {
    ...(prev.giftCounts ?? {}),
    [giftId]: Math.min(Number.MAX_SAFE_INTEGER, (prev.giftCounts?.[giftId] ?? 0) + 1),
  };
  const nextFreeTeaDate =
    giftId === 'warm_tea'
      ? freeTeaDateActive && prev.freeTeaDate! > todayKey
        ? prev.freeTeaDate!
        : todayKey
      : prev.freeTeaDate;
  const nextFreeTeaCount =
    giftId === 'warm_tea' ? freeTeaUsedBefore + 1 : prev.freeTeaCount;
  const freeTeaRemainingToday = Math.max(
    0,
    DAILY_FREE_WARM_TEA_LIMIT -
      (isActiveFriendBondDate(nextFreeTeaDate, todayKey)
        ? Math.max(0, Math.floor(nextFreeTeaCount ?? 0))
        : 0)
  );

  const nextState: Record<string, FriendBondProgress> = {
    ...state,
    [canonical]: {
      xp: nextXp,
      giftsGiven: nextGiftsGiven,
      lastGiftAt: Date.now(),
      giftCounts: nextGiftCounts,
      ...(nextFreeTeaDate ? { freeTeaDate: nextFreeTeaDate } : {}),
      ...(nextFreeTeaDate && nextFreeTeaCount !== undefined
        ? { freeTeaCount: nextFreeTeaCount }
        : {}),
    },
  };
  if (!saveFriendBondState(nextState)) {
    return {
      ok: false,
      error: '亲友羁绊存档写入失败，请稍后重试',
      replyText: '',
      reactionAction: gift.reactionAction,
      leveledUp: false,
      newLevel: prevLevelInfo.level,
      coinsLeft: currentCoins,
      freeTeaRemainingToday: Math.max(0, DAILY_FREE_WARM_TEA_LIMIT - freeTeaUsedBefore),
    };
  }
  let coinsLeft = currentCoins;
  if (gift.cost > 0) {
    const spendRes = tryAddTownHoneyCoins(-gift.cost);
    if (!spendRes.ok) {
      saveFriendBondState(state);
      return {
        ok: false,
        error: '蜜罐币钱包写入失败，已取消本次赠礼，请稍后重试',
        replyText: '',
        reactionAction: gift.reactionAction,
        leveledUp: false,
        newLevel: prevLevelInfo.level,
        coinsLeft: spendRes.coins,
        freeTeaRemainingToday: Math.max(0, DAILY_FREE_WARM_TEA_LIMIT - freeTeaUsedBefore),
      };
    }
    coinsLeft = spendRes.coins;
  }

  try {
    recordDailyLoopPillar('friend_gift');
  } catch {
    // ignore storage/loop errors
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    } catch {
      // ignore post-write event dispatch errors
    }
  }

  const nextLevelInfo = computeLevelFromXp(nextXp);
  const leveledUp = nextLevelInfo.level > prevLevelInfo.level;
  const reachedMaxNow = leveledUp && nextLevelInfo.isMax;

  const isHighAffinity = nextLevelInfo.level >= 4;
  const highPool = profile.highAffinityGiftReplies[giftId];
  const normalPool = profile.giftReplies[giftId];
  const giftCountBefore = prev.giftCounts?.[giftId] ?? prev.giftsGiven;
  const baseReply =
    isHighAffinity && highPool.length > 0
      ? (highPool[giftCountBefore % highPool.length] ?? highPool[0])
      : (normalPool[giftCountBefore % normalPool.length] ?? normalPool[0]);

  const tierTitle = getFriendBondTierTitle(canonical, nextLevelInfo.level);
  const milestoneMessage = leveledUp
    ? getFriendBondMilestoneLine(canonical, nextLevelInfo.level)
    : undefined;

  const replyText = reachedMaxNow
    ? `${baseReply} ★【羁绊满级 Lv.5 · 解锁金色称号「${profile.maxBondTitle}」】${profile.maxBondQuote}`
    : leveledUp
      ? `${baseReply} ★【羁绊升级 Lv.${nextLevelInfo.level} · ${tierTitle}】${milestoneMessage ?? `与${profile.shortName}的默契更深一层！`}`
      : baseReply;

  return {
    ok: true,
    replyText,
    reactionAction: gift.reactionAction,
    leveledUp,
    newLevel: nextLevelInfo.level,
    ...(reachedMaxNow ? { rewardTitle: profile.maxBondTitle } : {}),
    ...(milestoneMessage ? { milestoneMessage } : {}),
    xpGained,
    coinsLeft,
    freeTeaRemainingToday,
  };
}

/**
 * Award non-gift discovery/encounter Bond XP (e.g. Cross-Scene Friend Cameos)
 * without altering gift counters or existing XP tier thresholds.
 */
export function awardFriendBondXp(
  friendId: string,
  xpAmount: number
): {
  ok: boolean;
  friendId: FriendBondId | null;
  xpGained: number;
  leveledUp: boolean;
  newLevel: number;
  milestoneMessage?: string;
} {
  const canonical = resolveFriendBondId(friendId);
  const safeAdd = Number.isFinite(xpAmount)
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(xpAmount)))
    : 0;
  if (!canonical || safeAdd <= 0) {
    return { ok: false, friendId: canonical, xpGained: 0, leveledUp: false, newLevel: 1 };
  }

  const state = loadFriendBondState();
  const prev = state[canonical] ?? { xp: 0, giftsGiven: 0 };
  const prevLevel = computeLevelFromXp(prev.xp).level;
  const nextXp = Math.min(Number.MAX_SAFE_INTEGER, prev.xp + safeAdd);
  const nextLevelInfo = computeLevelFromXp(nextXp);

  if (!saveFriendBondState({
    ...state,
    [canonical]: {
      ...prev,
      xp: nextXp,
    },
  })) {
    return { ok: false, friendId: canonical, xpGained: 0, leveledUp: false, newLevel: prevLevel };
  }

  const leveledUp = nextLevelInfo.level > prevLevel;
  const milestoneMessage = leveledUp
    ? getFriendBondMilestoneLine(canonical, nextLevelInfo.level)
    : undefined;

  return {
    ok: true,
    friendId: canonical,
    xpGained: safeAdd,
    leveledUp,
    newLevel: nextLevelInfo.level,
    ...(milestoneMessage ? { milestoneMessage } : {}),
  };
}

/**
 * Build a warm, personality-tailored reaction line for homemade Pixel Kitchen dishes,
 * scaling tone smoothly for high-affinity (Lv.4+) bonds.
 */
export function getFriendDishGiftReaction(
  friendId: string,
  dishName: string,
  options?: { isFavorite?: boolean; xpGained?: number }
): string {
  const canonical = resolveFriendBondId(friendId);
  if (!canonical) {
    return `谢谢你亲手做的「${dishName}」！`;
  }
  const profile = FRIEND_BOND_PROFILES[canonical];
  const info = getFriendBondInfo(canonical);
  const xpSuffix =
    typeof options?.xpGained === 'number' && options.xpGained > 0
      ? `（羁绊 +${options.xpGained}）`
      : '';

  if (options?.isFavorite) {
    const pool = profile.favoriteDishReplies;
    const tailored = pool[info.giftsGiven % pool.length] ?? pool[0];
    const affinityTag = info.level >= 4 ? `★「${info.title}」偏爱盛赞 · ` : '';
    return `${affinityTag}「${dishName}」！${tailored}${xpSuffix}`;
  }

  return info.level >= 4
    ? `刚出锅的「${dishName}」还带着你熟悉的火候香气——每次尝到你的手艺，都觉得回小镇真好！${xpSuffix}`
    : `哇，是你亲手在像素厨房做的「${dishName}」！热乎乎的太用心了，谢谢你！${xpSuffix}`;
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

export interface FriendKeepsakeDef {
  readonly friendId: FriendBondId;
  readonly name: string;
  readonly icon: PixelUiIconName;
  readonly accent: string;
  readonly quote: string;
  readonly passiveNote: string;
}

/**
 * Handcrafted Lv.5 Max-Bond Keepsake Medals for all 7 core Furry Town friends.
 * Each keepsake reflects its character's signature lore, voice, and shared memory.
 */
export const FRIEND_KEEPSAKES: Readonly<Record<FriendBondId, FriendKeepsakeDef>> = {
  dongdong: {
    friendId: 'dongdong',
    name: '黑胶音符铜徽',
    icon: 'music',
    accent: '#f59e0b',
    quote: '「休止符从不是旋律的终点，而是等你在小屋暖灯下落座、一起翻开 B 面黑胶的温柔留白。」',
    passiveNote: '铭刻着阁楼留声机 33 转余韵的暖铜徽章，每次推开小屋木门，耳畔都仿佛飘来柑橘茶香与轻快爵士节拍。',
  },
  cuicuisha: {
    friendId: 'cuicuisha',
    name: '潮汐蓝铃星坠',
    icon: 'star',
    accent: '#38bdf8',
    quote: '「右耳的小蓝铃铛早就记熟了你的脚步拍子——不管走去哪片星滩与雾海，摇响它我就会立刻跑来并肩！」',
    passiveNote: '缀着星海磷光与清脆铃音的深蓝星坠，见证着游艺厅机台与月光栈桥永远为你留着的头号搭档席位。',
  },
  mingsu: {
    friendId: 'mingsu',
    name: '流云黄铜旧票夹',
    icon: 'firework',
    accent: '#facc15',
    quote: '「红 M 帽檐下走过无数异常风口，最踏实的站牌永远写着：回夜市吧台，和你并肩嗦一碗滚烫豚骨面。」',
    passiveNote: '刻有金白流云纹与 K404 巡街记号的旧黄铜票夹，夹层里似乎还留着深夜拉面馆的暖帘香气。',
  },
  xiaoyu: {
    friendId: 'xiaoyu',
    name: '极光霜羽金翎',
    icon: 'winter',
    accent: '#7dd3fc',
    quote: '「飞越再多风雪与云海，只要掌心还留着这枚霜羽的微光，绒谷的暖灯就是我永不偏航的归航坐标。」',
    passiveNote: '沾染极光雪镇初晴晨光的冰蓝羽翎徽记，夹在随身旅途手账里时，仿佛能听见雪松钟楼的清越风声。',
  },
  ramian: {
    friendId: 'ramian',
    name: '暖炉秘汤金勺',
    icon: 'jukebox',
    accent: '#38bdf8',
    quote: '「耳机里的鼓点不停，锅里的十二时辰高汤常沸——吧台最暖和的 VIP 黄金座，从今天起刻上你的名字！」',
    passiveNote: '镌刻着拉面馆头汤火候秘诀的黄金音浪小勺，凭此信物踏入夜市吧台，随时能唤起热气腾腾的烟火节拍。',
  },
  rf_cui: {
    friendId: 'rf_cui',
    name: '星弦频率金徽',
    icon: 'wand',
    accent: '#60a5fa',
    quote: '「监听了七年的 104.2MHz 孤寂频段，终于因你的回声织出最清澈的和弦——愿这缕星弦泛音长留晚风中。」',
    passiveNote: '以古铜星盘与示波器谐波铸就的魔导徽章，静夜贴近耳畔，能捕捉到星弦琴轻柔而安定的淡金色共振。',
  },
  lingxun: {
    friendId: 'lingxun',
    name: '青蓝龙鳞风铃',
    icon: 'compass',
    accent: '#38bdf8',
    quote: '「清风无拘，代码随心；往后无论在哪片外域风口遇上风浪，听见这枚风铃轻响，便知老友就在身后。」',
    passiveNote: '系着青蓝风鳞的古铜小铃，悬在风语酒馆与旅人行囊之间，夜风拂过时会荡出只有熟客才懂的清朗暗号。',
  },
};

export function getFriendKeepsake(friendId: FriendBondId): FriendKeepsakeDef | undefined {
  return typeof friendId === 'string' &&
    Object.prototype.hasOwnProperty.call(FRIEND_KEEPSAKES, friendId)
    ? FRIEND_KEEPSAKES[friendId]
    : undefined;
}

export function getUnlockedFriendKeepsakeIds(): FriendBondId[] {
  const state = loadFriendBondState();
  const unlocked: FriendBondId[] = [];
  for (const id of FRIEND_BOND_IDS) {
    const entry = state[id];
    if (entry && computeLevelFromXp(entry.xp).isMax) {
      unlocked.push(id);
    }
  }
  return unlocked;
}

export interface FriendKeepsakeStatus {
  friendId: FriendBondId;
  name: string;
  shortName: string;
  level: number;
  unlocked: boolean;
  keepsake: FriendKeepsakeDef;
  xp: number;
  nextThreshold: number | null;
}

export function getAllFriendKeepsakeStatuses(): FriendKeepsakeStatus[] {
  const state = loadFriendBondState();
  return FRIEND_BOND_IDS.map((friendId) => {
    const profile = FRIEND_BOND_PROFILES[friendId];
    const progress = state[friendId] ?? { xp: 0, giftsGiven: 0 };
    const { level, nextLevelXp, isMax } = computeLevelFromXp(progress.xp);
    return {
      friendId,
      name: profile.name,
      shortName: profile.shortName,
      level,
      unlocked: isMax,
      keepsake: FRIEND_KEEPSAKES[friendId],
      xp: progress.xp,
      nextThreshold: nextLevelXp,
    };
  });
}

export interface FriendFavoriteDishMeta {
  readonly friendId: FriendBondId;
  readonly dishId: string;
  readonly dishName: string;
  readonly flavorNote: string;
}

/**
 * Canonical signature cooked-dish wishlists for all 7 core Furry Town friends.
 * Every `dishId` and `dishName` maps 1:1 to `COOKING_RECIPES` in `townCooking.ts`
 * and satisfies the friend's favorite-dish affinity keywords for bonus Bond XP.
 */
export const FRIEND_FAVORITE_DISHES: Readonly<Record<FriendBondId, FriendFavoriteDishMeta>> = {
  dongdong: {
    friendId: 'dongdong',
    dishId: 'honey_butter_croissant',
    dishName: '蜂蜜黄油可颂',
    flavorNote: '刚出炉刷满槐花蜜的酥脆月牙可颂，配阁楼暖茶与黑胶旋律刚好合拍。',
  },
  cuicuisha: {
    friendId: 'cuicuisha',
    dishId: 'pan_fried_crucian',
    dishName: '香煎小溪鲫鱼',
    flavorNote: '铜锅慢煎至鱼皮金黄酥脆的家常鲜味，游艺厅连胜归来最解馋的补给。',
  },
  mingsu: {
    friendId: 'mingsu',
    dishId: 'fox_tonkotsu_ramen',
    dishName: '狐狸秘制豚骨拉面',
    flavorNote: '八小时慢熬浓白豚骨配溏心蛋与炙烤叉烧，深夜巡街归来的头号挚爱。',
  },
  xiaoyu: {
    friendId: 'xiaoyu',
    dishId: 'moon_blueberry_pancake',
    dishName: '月光蓝莓松饼塔',
    flavorNote: '三层云朵松饼淋上星夜蓝莓果酱，像极光雪夜初晴时分的一缕甜暖。',
  },
  ramian: {
    friendId: 'ramian',
    dishId: 'onsen_seafood_hotpot',
    dishName: '温泉极品海鲜锅',
    flavorNote: '山泉高汤与鲜活河鲜咕嘟同沸，熬汤主厨休班试味最爱的一锅浓鲜。',
  },
  rf_cui: {
    friendId: 'rf_cui',
    dishId: 'celestial_fox_bento',
    dishName: '星穹九尾御膳盒',
    flavorNote: '汇集绒谷珍馐与秘藏花蜜的星穹九宫格御膳，最契合星弦魔导士的雅致品味。',
  },
  lingxun: {
    friendId: 'lingxun',
    dishId: 'stardew_koi_sushi',
    dishName: '绒溪锦鲤寿司拼盘',
    flavorNote: '晶莹锦鲤鱼生佐醋香珍珠米与紫苏清香，风系龙探店清单上的 S 级珍味。',
  },
};

export function getFriendFavoriteDish(friendId: string): FriendFavoriteDishMeta | null {
  const canonical = resolveFriendBondId(friendId);
  return canonical ? FRIEND_FAVORITE_DISHES[canonical] : null;
}

export interface FriendBondMilestoneNode {
  readonly level: 1 | 2 | 3 | 4 | 5;
  readonly title: string;
  readonly rewardSummary: string;
  readonly xpRequired: number;
  readonly reached: boolean;
}

const FRIEND_MILESTONE_PERK_SUMMARIES: Readonly<
  Record<FriendBondId, { readonly lv3Perk: string; readonly lv5Perk: string }>
> = {
  dongdong: {
    lv3Perk: '农场收益 +15%',
    lv5Perk: '农场收益 +30%',
  },
  cuicuisha: {
    lv3Perk: '游艺厅币 +10%',
    lv5Perk: '游艺厅币 +20%',
  },
  mingsu: {
    lv3Perk: '冲刺CD -8% · 速 +5%',
    lv5Perk: '冲刺CD -15% · 速 +10%',
  },
  xiaoyu: {
    lv3Perk: '悬赏奖励 +15%',
    lv5Perk: '悬赏奖励 +30%',
  },
  ramian: {
    lv3Perk: '料理售价 +12%',
    lv5Perk: '售价 +25% · 保底高星',
  },
  rf_cui: {
    lv3Perk: '繁荣建设 9 折',
    lv5Perk: '繁荣建设 8 折',
  },
  lingxun: {
    lv3Perk: '钓鱼稀有 +15%',
    lv5Perk: '钓鱼稀有 +35%',
  },
};

/**
 * Returns the complete 5-step Lv.1 -> Lv.5 bond progression timeline for a friend,
 * including per-tier XP thresholds, passive perks, and the Lv.5 Keepsake Medal preview.
 */
export function getFriendBondTimeline(friendId: string): FriendBondMilestoneNode[] {
  const canonical = resolveFriendBondId(friendId);
  if (!canonical) {
    return [
      {
        level: 1,
        title: BASE_LEVEL_TITLES[0],
        rewardSummary: '开启日常赠礼与料理心愿',
        xpRequired: FRIEND_BOND_THRESHOLDS[0],
        reached: true,
      },
      {
        level: 2,
        title: BASE_LEVEL_TITLES[1],
        rewardSummary: '解锁熟络心声与专属问候',
        xpRequired: FRIEND_BOND_THRESHOLDS[1],
        reached: false,
      },
      {
        level: 3,
        title: BASE_LEVEL_TITLES[2],
        rewardSummary: '解锁亲友半阶被动祝福',
        xpRequired: FRIEND_BOND_THRESHOLDS[2],
        reached: false,
      },
      {
        level: 4,
        title: BASE_LEVEL_TITLES[3],
        rewardSummary: '解锁高亲密专属赠礼台词',
        xpRequired: FRIEND_BOND_THRESHOLDS[3],
        reached: false,
      },
      {
        level: 5,
        title: BASE_LEVEL_TITLES[4],
        rewardSummary: '满绊专属信物 · 回忆小剧场',
        xpRequired: FRIEND_BOND_THRESHOLDS[4],
        reached: false,
      },
    ];
  }

  const info = getFriendBondInfo(canonical);
  const keepsake = FRIEND_KEEPSAKES[canonical];
  const perk = FRIEND_MILESTONE_PERK_SUMMARIES[canonical];
  const dish = FRIEND_FAVORITE_DISHES[canonical];

  return [
    {
      level: 1,
      title: getFriendBondTierTitle(canonical, 1),
      rewardSummary: `开启赠礼 · 心愿「${dish.dishName}」`,
      xpRequired: FRIEND_BOND_THRESHOLDS[0],
      reached: info.level >= 1,
    },
    {
      level: 2,
      title: getFriendBondTierTitle(canonical, 2),
      rewardSummary: '解锁熟络阶段里程碑心声',
      xpRequired: FRIEND_BOND_THRESHOLDS[1],
      reached: info.level >= 2,
    },
    {
      level: 3,
      title: getFriendBondTierTitle(canonical, 3),
      rewardSummary: `被动祝福：${perk.lv3Perk}`,
      xpRequired: FRIEND_BOND_THRESHOLDS[2],
      reached: info.level >= 3,
    },
    {
      level: 4,
      title: getFriendBondTierTitle(canonical, 4),
      rewardSummary: '高亲密专属台词 · 深层心事',
      xpRequired: FRIEND_BOND_THRESHOLDS[3],
      reached: info.level >= 4,
    },
    {
      level: 5,
      title: getFriendBondTierTitle(canonical, 5),
      rewardSummary: `信物「${keepsake.name}」· ${perk.lv5Perk}`,
      xpRequired: FRIEND_BOND_THRESHOLDS[4],
      reached: info.level >= 5,
    },
  ];
}
