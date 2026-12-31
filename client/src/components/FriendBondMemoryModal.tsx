import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FRIEND_BOND_CHANGED_EVENT,
  FRIEND_BOND_IDS,
  FRIEND_BOND_PROFILES,
  FRIEND_BOND_THRESHOLDS,
  FRIEND_FAVORITE_DISHES,
  FRIEND_KEEPSAKES,
  getFriendBondInfo,
  getFriendBondTimeline,
  getFriendKeepsake,
  getUnlockedFriendKeepsakeIds,
  type FriendBondId,
  type FriendBondInfo,
  type FriendBondMilestoneNode,
  type FriendFavoriteDishMeta,
  type FriendKeepsakeDef,
} from '../lib/friendBonding';
import { tryAddTownHoneyCoins } from '../lib/townEconomy';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import {
  PixelPortrait,
  preloadFriendPortraits,
  useTypewriterText,
  type PortraitExpression,
} from './PixelPortrait';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export const FRIEND_MEMORY_STORAGE_KEY = 'furry_town_friend_memories_v1';
export const FRIEND_MEMORY_CHANGED_EVENT = 'furrytown:friend-memory-changed';

export type MemoryBackdropId =
  | 'sunset_hotspring'
  | 'starlit_attic'
  | 'midnight_ramen'
  | 'seaside_pier'
  | 'bamboo_pavilion'
  | 'arcane_observatory'
  | 'wind_hilltop';

export interface FriendMemoryRecord {
  unlockedAt: number;
  chosenBranch: 0 | 1;
  keepsakeTitle: string;
}

export interface FriendMemoryKeepsakeMeta {
  title: string;
  subtitle: string;
  icon: PixelUiIconName;
  sceneTitle: string;
}

interface MemoryDialogueBeat {
  expression: PortraitExpression;
  text: string;
  moodLabel: string;
}

interface MemoryChoiceOption {
  label: string;
  replyExpression: PortraitExpression;
  replyMoodLabel: string;
  replyText: string;
}

interface FriendMemoryTheaterScript {
  friendId: FriendBondId;
  backdrop: MemoryBackdropId;
  chapterTag: string;
  keepsake: FriendMemoryKeepsakeMeta;
  openingBeats: readonly [MemoryDialogueBeat, MemoryDialogueBeat, MemoryDialogueBeat];
  choicePromptBeat: MemoryDialogueBeat;
  choices: readonly [MemoryChoiceOption, MemoryChoiceOption];
  finaleBeat: MemoryDialogueBeat;
}

const MEMORY_FIRST_UNLOCK_REWARD_COINS = 100;

const FRIEND_MEMORY_SCRIPTS: Readonly<Record<FriendBondId, FriendMemoryTheaterScript>> = {
  dongdong: {
    friendId: 'dongdong',
    backdrop: 'starlit_attic',
    chapterTag: 'LV.5 羁绊回忆 · 午夜私藏唱片',
    keepsake: {
      title: FRIEND_KEEPSAKES.dongdong.name,
      subtitle: '永恒音律知己 · 农场作物收益 +30%',
      icon: FRIEND_KEEPSAKES.dongdong.icon,
      sceneTitle: '暖灯黑胶阁楼',
    },
    openingBeats: [
      {
        expression: 'neutral',
        moodLabel: '细听黑胶',
        text: '阁楼天窗外的星河刚好转到屋檐正上方，留声机唱针落下去的沙沙声真让人安心。',
      },
      {
        expression: 'serious',
        moodLabel: '吐露心声',
        text: '说起来，以前我总担心自己写的小调太零碎，直到你常来小屋坐着听完每一首，这些旋律才算真正有了听众。',
      },
      {
        expression: 'surprised',
        moodLabel: '眼前一亮',
        text: '咦，你刚刚是不是也在跟着这段副歌轻轻打拍子？连额头上的休止符徽章都像被点亮了一样！',
      },
    ],
    choicePromptBeat: {
      expression: 'neutral',
      moodLabel: '挑选乐章',
      text: '这张金边黑胶我录了好几个夜晚，想请你挑一首当成咱们小屋的专属晚安曲——你更想先听哪一段？',
    },
    choices: [
      {
        label: '小屋暖灯与脆脆鲨的铃铛合奏',
        replyExpression: 'happy',
        replyMoodLabel: '暖心欢笑',
        replyText:
          '哈哈，就知道你会选这首！我悄悄把脆脆鲨耳边小蓝铃铛的叮当声也采进尾奏里啦，听着就像大家永远围坐在暖灯下一样。',
      },
      {
        label: '晴日草坪并肩散步时的轻快小调',
        replyExpression: 'surprised',
        replyMoodLabel: '惊喜雀跃',
        replyText:
          '哇，居然猜中我最偏心的隐藏曲目！那段吉他扫弦就是那天看你在草坪漫步时哼出来的，连微风都替我们和了声呢。',
      },
    ],
    finaleBeat: {
      expression: 'happy',
      moodLabel: '永恒知己',
      text: `以后无论走过多少晴雨，小屋的暖灯与黑胶旋律都会一直亮着——这枚${FRIEND_KEEPSAKES.dongdong.name}，就正式交给我的永恒音律知己啦！`,
    },
  },
  cuicuisha: {
    friendId: 'cuicuisha',
    backdrop: 'seaside_pier',
    chapterTag: 'LV.5 羁绊回忆 · 蓝铃与潮声',
    keepsake: {
      title: FRIEND_KEEPSAKES.cuicuisha.name,
      subtitle: '星海贴贴挚爱 · 游艺厅结算蜜罐币 +20%',
      icon: FRIEND_KEEPSAKES.cuicuisha.icon,
      sceneTitle: '星海月光栈桥',
    },
    openingBeats: [
      {
        expression: 'neutral',
        moodLabel: '聆听海风',
        text: '海风带着一点点咸甜的味道吹过木栈桥，潮水把头顶的星星揉成了一片亮晶晶的碎银子。',
      },
      {
        expression: 'serious',
        moodLabel: '轻声倾诉',
        text: '以前我总爱捧着海盐牛奶躲在栈桥角落发呆，怕人太多会盖过浪花声——可是只要你在身边，安静和热闹都变得刚刚好。',
      },
      {
        expression: 'surprised',
        moodLabel: '欢喜眨眼',
        text: '呀！快看浪花拍在木柱上的微蓝磷光，连我右耳的小蓝铃铛都在跟着晚风轻轻叮当响呢！',
      },
    ],
    choicePromptBeat: {
      expression: 'neutral',
      moodLabel: '星海之约',
      text: '今晚的星海潮声特别温柔，我把兜里温热的零食分你一半，咱们接下来怎么度过这段时光呀？',
    },
    choices: [
      {
        label: '靠在木栏杆边一起数完十二颗流星',
        replyExpression: 'happy',
        replyMoodLabel: '贴贴开心',
        replyText:
          '嘿嘿，那我要紧紧贴在你袖口边数！数到第十二颗的时候，就许愿以后每个夏天都能牵着手一起吹这阵海风。',
      },
      {
        label: '把海盐牛奶举高和海面月亮干个杯',
        replyExpression: 'surprised',
        replyMoodLabel: '满眼星光',
        replyText:
          '哇，这个仪式感也太浪漫了吧！碰杯的时候绵密奶泡差点又沾到鼻梁创可贴上啦，今晚绝对是满分甜度！',
      },
    ],
    finaleBeat: {
      expression: 'happy',
      moodLabel: '星海挚爱',
      text: `耳边的小蓝铃铛每次叮当响，都是在替我记下和你并肩走过的风景——这枚${FRIEND_KEEPSAKES.cuicuisha.name}送给你，以后也要一直一起逛遍整个小镇呀！`,
    },
  },
  mingsu: {
    friendId: 'mingsu',
    backdrop: 'midnight_ramen',
    chapterTag: 'LV.5 羁绊回忆 · 红帽与沸汤',
    keepsake: {
      title: FRIEND_KEEPSAKES.mingsu.name,
      subtitle: '深夜拉面铁杆 · 地牢冲刺冷却 -15% · 移速 +10%',
      icon: FRIEND_KEEPSAKES.mingsu.icon,
      sceneTitle: '深夜暖帘吧台',
    },
    openingBeats: [
      {
        expression: 'neutral',
        moodLabel: '夜市晚风',
        text: '夜市散场前的暖帘最舒服了，纸灯笼把石板路映得暖烘烘的，吧台后头正好飘出新熬好的豚骨香气。',
      },
      {
        expression: 'serious',
        moodLabel: '敞开心扉',
        text: '戴着这顶红 M 帽在小镇看过无数晴雨，说真的，一个人吃宵夜虽然自在，可总觉得少了点能碰碗聊天的烟火气。',
      },
      {
        expression: 'surprised',
        moodLabel: '两眼放光',
        text: '等等，这碗刚出锅的头汤居然还卧了双倍溏心蛋和厚切叉烧？！你是不是提前偷偷给后厨打过招呼啦？',
      },
    ],
    choicePromptBeat: {
      expression: 'neutral',
      moodLabel: '宵夜仪式',
      text: '这碗招牌豚骨滚烫得正合适，咱们今晚的深夜拉面铁杆局，先从哪一口开动？',
    },
    choices: [
      {
        label: '先喝一大口原味浓汤暖暖胃',
        replyExpression: 'happy',
        replyMoodLabel: '畅快大笑',
        replyText:
          '懂行！第一口热汤滑进喉咙，跑了一整天的疲惫瞬间一扫而空，连披风上的金白流云纹都觉得轻快了不少！',
      },
      {
        label: '干杯波霸奶茶再一起开嗦叉烧面',
        replyExpression: 'surprised',
        replyMoodLabel: '铁杆狂喜',
        replyText:
          '哈哈，果然只有你接得住我的双倍快乐吃法！冰甜奶茶配滚烫豚骨汤，今晚直接封神，下次宵夜必须记我账上！',
      },
    ],
    finaleBeat: {
      expression: 'happy',
      moodLabel: '深夜铁杆',
      text: `管它外面刮风下雨还是星光满天，只要吧台边还有你陪我并肩嗦面，就是最惬意的夜晚——这枚${FRIEND_KEEPSAKES.mingsu.name}，留作咱俩的专属暗号！`,
    },
  },
  xiaoyu: {
    friendId: 'xiaoyu',
    backdrop: 'sunset_hotspring',
    chapterTag: 'LV.5 羁绊回忆 · 极光与暖雾',
    keepsake: {
      title: FRIEND_KEEPSAKES.xiaoyu.name,
      subtitle: '极光同行旅伴 · 每日悬赏任务奖励 +30%',
      icon: FRIEND_KEEPSAKES.xiaoyu.icon,
      sceneTitle: '霜雪温泉露台',
    },
    openingBeats: [
      {
        expression: 'neutral',
        moodLabel: '远眺晚霞',
        text: '暮色里的温泉水汽缓缓升上露台，抬头就能看见远山上方浮起一缕淡青色的极光微晕。',
      },
      {
        expression: 'serious',
        moodLabel: '静述旅途',
        text: '以前飞越风雪和云海时，我习惯了把孤单都收进霜蓝羽翼里，从没想过哪座小镇会让我舍不得再次起飞。',
      },
      {
        expression: 'surprised',
        moodLabel: '心头一暖',
        text: '呀……你手里捧着的居然是温热蜂蜜姜茶吗？刚落在露台石阶上，暖意一下子从指尖漫到了翅膀尖呢！',
      },
    ],
    choicePromptBeat: {
      expression: 'neutral',
      moodLabel: '云端故事',
      text: '等这阵暖雾散开，夜空会彻底澄澈起来——你希望我把哪一段云端见闻讲给你听？',
    },
    choices: [
      {
        label: '极光雪镇夜空下会发光的冰晶森林',
        replyExpression: 'happy',
        replyMoodLabel: '温柔浅笑',
        replyText:
          '那里每一片雪花落地时都像风铃一样清脆，下次等霜季再来，我带你乘着顺风一起去看漫天流转的碧绿极光！',
      },
      {
        label: '穿过云海俯瞰小镇万家灯火的那一刻',
        replyExpression: 'surprised',
        replyMoodLabel: '羽翼轻振',
        replyText:
          '你知道吗？每次穿过厚厚云层，最先映进眼睛的永远是小镇窗口那一抹暖金色，让我瞬间就确认了归处的方向。',
      },
    ],
    finaleBeat: {
      expression: 'happy',
      moodLabel: '极光旅伴',
      text: `无论飞向多远的云海，只要想起小镇灯火与你递来的暖意，霜蓝羽翼就永远有归航的坐标——这枚${FRIEND_KEEPSAKES.xiaoyu.name}，请替我好好珍藏！`,
    },
  },
  ramian: {
    friendId: 'ramian',
    backdrop: 'bamboo_pavilion',
    chapterTag: 'LV.5 羁绊回忆 · 十二时辰高汤',
    keepsake: {
      title: FRIEND_KEEPSAKES.ramian.name,
      subtitle: '沸汤节拍搭档 · 料理售价 +25% · 厨房保底高星',
      icon: FRIEND_KEEPSAKES.ramian.icon,
      sceneTitle: '竹影汤釜亭院',
    },
    openingBeats: [
      {
        expression: 'neutral',
        moodLabel: '守候火候',
        text: '晚风穿过竹亭的时候沙沙作响，汤釜里熬足十二个时辰的豚骨高汤刚刚冒出细密的金黄气泡。',
      },
      {
        expression: 'serious',
        moodLabel: '主厨独白',
        text: '平时戴着耳机和护目镜守在灶台前，大伙都只看到我颠勺耍帅，其实每回试新汤底试到深夜，也会怕火候差了那么一拍。',
      },
      {
        expression: 'surprised',
        moodLabel: '拍案惊叹',
        text: '喂，你刚才闻着汤香走过来，一眼就指出柴火该转文火了？！这嗅觉和节拍感，简直比我的异色瞳还敏锐啊！',
      },
    ],
    choicePromptBeat: {
      expression: 'neutral',
      moodLabel: '点睛之笔',
      text: '今晚这锅限定秘汤刚好出锅，作为我的头号试味搭档，你想给它加上哪一味点睛之笔？',
    },
    choices: [
      {
        label: '撒一把刚烤香的白芝麻与翠绿葱花',
        replyExpression: 'happy',
        replyMoodLabel: '节拍拉满',
        replyText:
          '绝配！芝麻香气炸开的瞬间，耳机里的鼓点都跟着加速了——简简单单却把汤底的醇厚直接托上云端！',
      },
      {
        label: '配上一杯现场手摇的蜂蜜波霸奶茶',
        replyExpression: 'surprised',
        replyMoodLabel: '灵感迸发',
        replyText:
          '哈哈，一咸一甜双管齐下！我就知道咱们俩对美味的直觉永远同频，明天就把它写进拉面馆隐藏菜单！',
      },
    ],
    finaleBeat: {
      expression: 'happy',
      moodLabel: '沸汤搭档',
      text: `耳机里的节拍、滚沸的高汤，再加上最懂味道的铁哥们——这把${FRIEND_KEEPSAKES.ramian.name}送你留念，拉面馆的暖灯永远为你留着！`,
    },
  },
  rf_cui: {
    friendId: 'rf_cui',
    backdrop: 'arcane_observatory',
    chapterTag: 'LV.5 羁绊回忆 · 弦音与星图',
    keepsake: {
      title: FRIEND_KEEPSAKES.rf_cui.name,
      subtitle: '星弦共鸣知音 · 城镇繁荣建设享 8 折',
      icon: FRIEND_KEEPSAKES.rf_cui.icon,
      sceneTitle: '星辉魔导观星台',
    },
    openingBeats: [
      {
        expression: 'neutral',
        moodLabel: '仰望星盘',
        text: '观星台穹顶缓缓拢住夜风，几缕细碎的星辉正顺着古铜星盘，静静流淌到星弦琴的琴柱上。',
      },
      {
        expression: 'serious',
        moodLabel: '低吟思索',
        text: '舞台的聚光灯总有落幕之时，魔法铺里的星露魔药也会耗尽，很多时候我都在想，什么样的回响才能穿过漫长夜色留下来。',
      },
      {
        expression: 'surprised',
        moodLabel: '星辉共鸣',
        text: '呵……刚刚我随手拨动主弦时，你带来的暖灯微光居然与琴音产生了淡金色共鸣，连书架上的星图手账都自己翻开了一页！',
      },
    ],
    choicePromptBeat: {
      expression: 'neutral',
      moodLabel: '谱写星曲',
      text: '今夜星象难得如此清朗，我想把这段即兴乐章谱成星图——你想为它点亮哪一种主题音色？',
    },
    choices: [
      {
        label: '温柔治愈的晚风竖琴回响',
        replyExpression: 'happy',
        replyMoodLabel: '弦音温柔',
        replyText:
          '听，音符像露珠落在星盘上一样澄澈。能有一位不催促节奏、愿意静静聆听尾音的知音，比任何秘术奇迹都珍贵。',
      },
      {
        label: '跃动璀璨的群星共舞圆舞曲',
        replyExpression: 'surprised',
        replyMoodLabel: '星尘起舞',
        replyText:
          '哈哈，这提议正合我意！看那些漂浮的星尘光点，全都跟着欢快节拍在穹顶之下旋转起来啦！',
      },
    ],
    finaleBeat: {
      expression: 'happy',
      moodLabel: '星弦知音',
      text: `聚光灯会熄灭，魔药会用尽，唯独与知音共鸣过的星弦旋律会在每晚的风里轻声回响——这枚${FRIEND_KEEPSAKES.rf_cui.name}，赠予最懂星音的你。`,
    },
  },
  lingxun: {
    friendId: 'lingxun',
    backdrop: 'wind_hilltop',
    chapterTag: 'LV.5 羁绊回忆 · 风铃与微醺',
    keepsake: {
      title: FRIEND_KEEPSAKES.lingxun.name,
      subtitle: '风语微醺挚友 · 稀有鱼与星辉作物概率 +35%',
      icon: FRIEND_KEEPSAKES.lingxun.icon,
      sceneTitle: '清风望月山丘',
    },
    openingBeats: [
      {
        expression: 'neutral',
        moodLabel: '山丘听风',
        text: '山丘顶上的晚风比镇子里清凉不少，挂在木柱上的风铃轻轻一晃，就能把远处的灯火喧嚣吹得很远。',
      },
      {
        expression: 'serious',
        moodLabel: '淡然坦言',
        text: '我这人向来习惯独来独往，交完悬赏委托或者逛完宝藏小店，吹阵夜风就够了——不过近来总觉得，有个懂分寸的老友坐在旁边，竟比独行还自在。',
      },
      {
        expression: 'surprised',
        moodLabel: '意外会心',
        text: '哟，你还记得我随口提过的那款风薄荷特调？冰块撞在杯壁上的脆响配上这阵夜风，火候拿捏得比酒馆老调酒师还稳。',
      },
    ],
    choicePromptBeat: {
      expression: 'neutral',
      moodLabel: '微醺小叙',
      text: '难得今夜月色正好、清风徐徐，交完今日委托后，你想就着这阵山丘晚风做点什么？',
    },
    choices: [
      {
        label: '交换彼此私藏的小镇美食探店清单',
        replyExpression: 'happy',
        replyMoodLabel: '笑意微扬',
        replyText:
          '哈哈，说到美食探店我可就不困了！等会儿我把那几家深夜才点灯的宝藏小摊全标给你，下回咱们一家一家扫过去。',
      },
      {
        label: '什么都不必说，静静听一会儿风铃与虫鸣',
        replyExpression: 'surprised',
        replyMoodLabel: '默契点头',
        replyText:
          '嗯……果然还是你最懂这种分寸感。不用刻意找话题也能觉得轻松自在，这样的朋友，走遍十座城镇都难遇上一个。',
      },
    ],
    finaleBeat: {
      expression: 'happy',
      moodLabel: '风语挚友',
      text: `清风无拘，旅途随心；往后每次奔波归来，知道酒馆吧台边与山丘风铃下都有你这位老友在，便是最好的时光——这枚${FRIEND_KEEPSAKES.lingxun.name}，归你了。`,
    },
  },
};

export function loadUnlockedFriendMemories(): Partial<Record<FriendBondId, FriendMemoryRecord>> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(FRIEND_MEMORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Partial<Record<FriendBondId, FriendMemoryRecord>> = {};
    for (const key of Object.keys(FRIEND_MEMORY_SCRIPTS) as FriendBondId[]) {
      const entry = (parsed as Record<string, unknown>)[key];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const obj = entry as Record<string, unknown>;
      const unlockedAt =
        typeof obj.unlockedAt === 'number' && Number.isFinite(obj.unlockedAt)
          ? Math.floor(obj.unlockedAt)
          : Date.now();
      const chosenBranch: 0 | 1 = obj.chosenBranch === 1 ? 1 : 0;
      const keepsakeTitle = FRIEND_KEEPSAKES[key].name;
      out[key] = { unlockedAt, chosenBranch, keepsakeTitle };
    }
    return out;
  } catch {
    return {};
  }
}

function saveUnlockedFriendMemory(
  friendId: FriendBondId,
  chosenBranch: 0 | 1
): {
  firstTime: boolean;
  persisted: boolean;
  records: Partial<Record<FriendBondId, FriendMemoryRecord>>;
} {
  const existing = loadUnlockedFriendMemories();
  const prev = existing[friendId];
  const firstTime = !prev;
  const keepsakeTitle = FRIEND_KEEPSAKES[friendId].name;
  const next: Partial<Record<FriendBondId, FriendMemoryRecord>> = {
    ...existing,
    [friendId]: {
      unlockedAt: prev ? prev.unlockedAt : Date.now(),
      chosenBranch,
      keepsakeTitle,
    },
  };
  let persisted = false;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(FRIEND_MEMORY_STORAGE_KEY, JSON.stringify(next));
      persisted = true;
      window.dispatchEvent(new CustomEvent(FRIEND_MEMORY_CHANGED_EVENT, { detail: next }));
    }
  } catch {
    // Ignore storage quota or private-browsing errors gracefully.
  }
  return { firstTime, persisted, records: next };
}

export function isFriendMemoryUnlocked(friendId: FriendBondId): boolean {
  return Boolean(loadUnlockedFriendMemories()[friendId]);
}

export function getFriendMemoryKeepsake(friendId: FriendBondId): FriendMemoryKeepsakeMeta {
  return FRIEND_MEMORY_SCRIPTS[friendId].keepsake;
}

const BACKDROP_STARS: ReadonlyArray<{ left: string; top: string; size: number; delay: string; color: string }> = [
  { left: '8%', top: '14%', size: 3, delay: '0s', color: '#ffffff' },
  { left: '19%', top: '26%', size: 2, delay: '0.5s', color: '#fef08a' },
  { left: '31%', top: '12%', size: 3, delay: '1.1s', color: '#bae6fd' },
  { left: '46%', top: '18%', size: 2, delay: '0.3s', color: '#ffffff' },
  { left: '61%', top: '10%', size: 3, delay: '0.9s', color: '#fef08a' },
  { left: '74%', top: '22%', size: 2, delay: '1.4s', color: '#e0f2fe' },
  { left: '86%', top: '14%', size: 3, delay: '0.7s', color: '#ffffff' },
  { left: '92%', top: '30%', size: 2, delay: '1.8s', color: '#fde68a' },
];

const BACKDROP_THEMES: Readonly<
  Record<
    MemoryBackdropId,
    {
      skyGradient: string;
      horizonColor: string;
      groundGradient: string;
      accentGlow: string;
      lanternColor: string;
      moteColor: string;
      label: string;
    }
  >
> = {
  starlit_attic: {
    skyGradient: 'linear-gradient(180deg, #151434 0%, #261f4d 52%, #4a2a24 100%)',
    horizonColor: '#78350f',
    groundGradient: 'linear-gradient(180deg, #5c2d16 0%, #3a1a0d 100%)',
    accentGlow: 'rgba(251, 191, 36, 0.34)',
    lanternColor: '#fde047',
    moteColor: '#fef08a',
    label: '暖灯黑胶阁楼',
  },
  seaside_pier: {
    skyGradient: 'linear-gradient(180deg, #0b1636 0%, #163266 56%, #1d4e89 100%)',
    horizonColor: '#38bdf8',
    groundGradient: 'linear-gradient(180deg, #102a52 0%, #09172e 100%)',
    accentGlow: 'rgba(56, 189, 248, 0.34)',
    lanternColor: '#7dd3fc',
    moteColor: '#bae6fd',
    label: '星海月光栈桥',
  },
  midnight_ramen: {
    skyGradient: 'linear-gradient(180deg, #1d1224 0%, #4a1d24 52%, #9a3412 100%)',
    horizonColor: '#f97316',
    groundGradient: 'linear-gradient(180deg, #431a0d 0%, #260f07 100%)',
    accentGlow: 'rgba(251, 146, 60, 0.36)',
    lanternColor: '#fb923c',
    moteColor: '#fed7aa',
    label: '深夜暖帘吧台',
  },
  sunset_hotspring: {
    skyGradient: 'linear-gradient(180deg, #1e1b4b 0%, #4c1d95 36%, #be4d3a 74%, #f59e0b 100%)',
    horizonColor: '#67e8f9',
    groundGradient: 'linear-gradient(180deg, #1e3a5f 0%, #0f2138 100%)',
    accentGlow: 'rgba(103, 232, 249, 0.3)',
    lanternColor: '#fef08a',
    moteColor: '#e0f2fe',
    label: '霜雪温泉露台',
  },
  bamboo_pavilion: {
    skyGradient: 'linear-gradient(180deg, #0d2420 0%, #14453a 55%, #225e49 100%)',
    horizonColor: '#34d399',
    groundGradient: 'linear-gradient(180deg, #3c2614 0%, #24160b 100%)',
    accentGlow: 'rgba(250, 204, 21, 0.32)',
    lanternColor: '#facc15',
    moteColor: '#fef08a',
    label: '竹影汤釜亭院',
  },
  arcane_observatory: {
    skyGradient: 'linear-gradient(180deg, #0c102e 0%, #1e1b5c 54%, #3b267d 100%)',
    horizonColor: '#818cf8',
    groundGradient: 'linear-gradient(180deg, #1f1a46 0%, #120e2b 100%)',
    accentGlow: 'rgba(196, 181, 253, 0.34)',
    lanternColor: '#e9d5ff',
    moteColor: '#fde047',
    label: '星辉魔导观星台',
  },
  wind_hilltop: {
    skyGradient: 'linear-gradient(180deg, #0b1c2d 0%, #143952 54%, #1f5c6b 100%)',
    horizonColor: '#5eead4',
    groundGradient: 'linear-gradient(180deg, #174036 0%, #0d2621 100%)',
    accentGlow: 'rgba(94, 234, 212, 0.3)',
    lanternColor: '#fef08a',
    moteColor: '#99f6e4',
    label: '清风望月山丘',
  },
};

function PixelMemoryBackdrop({ backdrop }: { backdrop: MemoryBackdropId }) {
  const theme = BACKDROP_THEMES[backdrop];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ background: theme.skyGradient }}
    >
      {/* Crisp 16-bit pixel scan-band dithering overlay */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(180deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 2px, transparent 2px, transparent 6px)',
        }}
      />

      {/* Crisp static pixel stars */}
      {BACKDROP_STARS.map((st, idx) => (
        <span
          key={idx}
          className="absolute opacity-90"
          style={{
            left: st.left,
            top: st.top,
            width: `${st.size}px`,
            height: `${st.size}px`,
            backgroundColor: st.color,
          }}
        />
      ))}

      {/* Moon / Skylight / Aurora focal motif per scene */}
      {backdrop === 'sunset_hotspring' && (
        <div
          className="absolute top-3 left-[16%] h-6 w-[62%] opacity-45"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, #5eead4 28%, #a7f3d0 54%, #c084fc 80%, transparent 100%)',
          }}
        />
      )}

      {backdrop === 'arcane_observatory' && (
        <div className="absolute top-4 right-10 h-14 w-24 opacity-65">
          <span className="absolute top-2 left-2 h-1.5 w-1.5 bg-[#fef08a]" />
          <span className="absolute top-6 left-10 h-2 w-2 bg-[#ffffff]" />
          <span className="absolute top-3 left-20 h-1.5 w-1.5 bg-[#c4b5fd]" />
          <span className="absolute top-11 left-14 h-1.5 w-1.5 bg-[#fef08a]" />
          <div className="absolute top-[11px] left-[10px] h-[1px] w-10 rotate-[20deg] bg-[#fde047]/65" />
          <div className="absolute top-[22px] left-[44px] h-[1px] w-10 -rotate-[18deg] bg-[#c4b5fd]/65" />
        </div>
      )}

      {backdrop === 'starlit_attic' && (
        <div className="absolute top-3 right-8 h-14 w-16 border-2 border-[#78350f] bg-[#1e1b4b]/85 shadow-[inset_0_0_0_2px_#b45309]">
          <div className="absolute top-0 bottom-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#78350f]" />
          <div className="absolute right-0 left-0 top-1/2 h-[2px] -translate-y-1/2 bg-[#78350f]" />
          <span className="absolute top-2 left-3 h-2 w-2 bg-[#fef08a]" />
        </div>
      )}

      {(backdrop === 'seaside_pier' || backdrop === 'wind_hilltop') && (
        <div
          className="absolute top-4 right-10 h-9 w-9 border-2 border-[#fef9c3]/75 bg-[#fef08a]"
          style={{ boxShadow: `0 0 0 6px ${theme.accentGlow}` }}
        />
      )}

      {backdrop === 'bamboo_pavilion' && (
        <>
          <div className="absolute top-0 bottom-8 left-6 w-2 bg-[#14532d]/80" />
          <div className="absolute top-0 bottom-8 left-10 w-1.5 bg-[#166534]/75" />
          <div className="absolute top-0 bottom-8 right-8 w-2 bg-[#14532d]/80" />
          <div className="absolute top-0 bottom-8 right-12 w-1.5 bg-[#166534]/75" />
        </>
      )}

      {backdrop === 'midnight_ramen' && (
        <div className="absolute top-0 right-0 left-0 flex justify-around border-b-2 border-[#451a03] bg-[#7c2d12]/90 px-4 py-1.5">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="h-5 w-10 border-2 border-[#451a03] bg-[#b91c1c] shadow-[inset_0_-2px_0_#7f1d1d]"
            />
          ))}
        </div>
      )}

      {/* Horizon & Pixel Ground Strip */}
      <div
        className="absolute right-0 bottom-0 left-0 h-[56px] border-t-2"
        style={{
          borderColor: theme.horizonColor,
          background: theme.groundGradient,
        }}
      />

      {/* Warm Pixel Lanterns & Halos along horizon */}
      {[18, 82].map((pct, i) => (
        <div
          key={i}
          className="absolute bottom-[44px] flex flex-col items-center"
          style={{ left: `${pct}%` }}
        >
          <div
            className="h-5 w-4 border-2 border-[#2a170b]"
            style={{
              backgroundColor: theme.lanternColor,
              boxShadow: `0 0 0 6px ${theme.accentGlow}`,
            }}
          />
          <div className="h-4 w-1 bg-[#2a170b]" />
        </div>
      ))}

      {/* Subtle Static Pixel Atmosphere Motes */}
      {[14, 34, 56, 72, 88].map((pct, i) => (
        <span
          key={i}
          className="absolute h-1.5 w-1.5 opacity-75"
          style={{
            left: `${pct}%`,
            bottom: `${30 + (i % 3) * 18}px`,
            backgroundColor: theme.moteColor,
          }}
        />
      ))}
    </div>
  );
}

interface FriendKeepsakePlaqueProps {
  keepsake: FriendKeepsakeDef;
  level: number;
  xp: number;
  maxBondXp: number;
}

const FriendKeepsakePlaque: React.FC<FriendKeepsakePlaqueProps> = ({
  keepsake,
  level,
  xp,
  maxBondXp,
}) => {
  const unlocked = level >= FRIEND_BOND_THRESHOLDS.length;
  const remainingXp = Math.max(0, maxBondXp - xp);
  const maxProgressPct = unlocked
    ? 100
    : Math.max(0, Math.min(100, Math.round((xp / Math.max(1, maxBondXp)) * 100)));

  if (unlocked) {
    return (
      <div
        className="relative overflow-hidden border border-[#c9a259] bg-[#fffdf8] px-3 py-2 group-data-[px-fullscreen=true]/modal:px-4 group-data-[px-fullscreen=true]/modal:py-3"
        aria-label={`Lv.5 满绊专属信物 ${keepsake.name} 已授予`}
      >
        <div className="flex items-start gap-2.5">
          <div
            className="relative flex h-9 w-9 shrink-0 items-center justify-center border border-[#c9a259] bg-[#fdf7ea] group-data-[px-fullscreen=true]/modal:h-10 group-data-[px-fullscreen=true]/modal:w-10"
            style={{ outline: `2px solid ${keepsake.accent}`, outlineOffset: '-4px' }}
          >
            <PixelUiIcon name={keepsake.icon} size={17} />
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="border border-[#d9a660] bg-[#fdf7ea] px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-[#8c5a14]">
                  Lv.5 满绊专属信物
                </span>
                <span className="truncate text-xs font-bold text-[#1f1b16] sm:text-[13px]">
                  {keepsake.name}
                </span>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 border border-[#c9a259] bg-[#f9efd8] px-1.5 py-0.5 text-[11px] font-bold text-[#70470e]">
                <PixelUiIcon name="crown" size={11} />
                <span>已授予 · Lv.5 满绊</span>
              </span>
            </div>

            <p className="text-[11px] leading-snug font-semibold text-[#3f372e] group-data-[px-fullscreen=true]/modal:text-xs">
              {keepsake.quote}
            </p>

            <div className="flex items-start gap-1 border-t border-dashed border-[#dfd6c5] pt-1 text-[11px] leading-snug font-medium text-[#786c5c] group-data-[px-fullscreen=true]/modal:text-xs">
              <PixelUiIcon name="sparkle" size={11} className="mt-0.5 shrink-0" />
              <span>{keepsake.passiveNote}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative overflow-hidden border border-dashed border-[#cbbda6] bg-[#f4efe4] px-3 py-2 group-data-[px-fullscreen=true]/modal:px-4 group-data-[px-fullscreen=true]/modal:py-3"
      aria-label={`Lv.5 满绊专属信物 ${keepsake.name} 尚未解锁`}
    >
      <div className="flex items-center gap-2.5">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center border border-[#cbbda6] bg-[#ebe3d3] group-data-[px-fullscreen=true]/modal:h-10 group-data-[px-fullscreen=true]/modal:w-10">
          <PixelUiIcon name={keepsake.icon} size={17} className="opacity-45 grayscale" />
          <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center border border-[#5c5346] bg-[#786c5c]">
            <PixelUiIcon name="lock" size={9} />
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="border border-[#d8cebc] bg-[#ede4d3] px-1.5 py-0.5 text-[11px] font-semibold text-[#5c5346]">
                Lv.5 满绊专属信物
              </span>
              <span className="truncate text-xs font-bold text-[#5c5346]">{keepsake.name}</span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 border border-[#d8cebc] bg-[#fffdf8] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#5c5346]">
              <PixelUiIcon name="lock" size={10} />
              <span>{`需 Lv.5 解锁（当前 Lv.${level} · 距满绊还差 ${remainingXp} XP）`}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden bg-[#dfd6c5]">
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${maxProgressPct}%`,
                  backgroundColor: '#8c5a14',
                }}
              />
            </div>
            <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[#5c5346]">
              {xp}/{maxBondXp} XP ({maxProgressPct}%)
            </span>
          </div>

          <p className="text-[11px] leading-snug font-medium text-[#786c5c]">
            赠送暖茶、拉面、手作蜂蜜蛋糕或亲手料理提升羁绊，达成 Lv.5 满绊即可永久铭刻此专属信物。
          </p>
        </div>
      </div>
    </div>
  );
};

interface FriendBondTimelineStripProps {
  timeline: readonly FriendBondMilestoneNode[];
  currentLevel: number;
  keepsake: FriendKeepsakeDef;
}

const FriendBondTimelineStrip: React.FC<FriendBondTimelineStripProps> = ({
  timeline,
  currentLevel,
  keepsake,
}) => {
  const reachedCount = timeline.filter((node) => node.reached).length;
  const maxUnlocked = currentLevel >= FRIEND_BOND_THRESHOLDS.length;

  return (
    <section
      aria-label="Lv.1 至 Lv.5 羁绊里程碑时间轴"
      className="border border-[#dfd6c5] bg-[#fffdf8] px-2.5 py-2 group-data-[px-fullscreen=true]/modal:px-3.5 group-data-[px-fullscreen=true]/modal:py-2.5"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-[#1f1b16]">
          <PixelUiIcon name="sparkle" size={11} />
          <span>Lv.1→Lv.5 羁绊里程碑时间轴</span>
          <span className="border border-[#dfd6c5] bg-[#f8f3e8] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#8c5a14]">
            已达成 {reachedCount}/{timeline.length}
          </span>
        </div>

        <span
          title={`Lv.5 满绊专属信物：${keepsake.name} — ${keepsake.passiveNote}`}
          className={`inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 text-[11px] font-semibold ${
            maxUnlocked
              ? 'border-[#c9a259] bg-[#fdf7ea] text-[#70470e]'
              : 'border-dashed border-[#cbbda6] bg-[#f4efe4] text-[#5c5346]'
          }`}
        >
          <PixelUiIcon name={keepsake.icon} size={10} />
          <span>Lv.5 信物：{keepsake.name}</span>
        </span>
      </div>

      <ol className="flex gap-1.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0">
        {timeline.map((node) => {
          const isNextTarget = !node.reached && node.level === currentLevel + 1;
          const isLv5 = node.level === 5;
          const cardTone = node.reached
            ? isLv5
              ? 'border-[#c9a259] bg-[#fdf7ea] text-[#1f1b16]'
              : 'border-[#d2b174] bg-[#fcf6e8] text-[#1f1b16]'
            : isNextTarget
              ? 'border-[#c9a259] border-dashed bg-[#fffdf8] text-[#5c5346]'
              : 'border-[#e3dac9] bg-[#f4efe4] text-[#786c5c]';

          return (
            <li
              key={node.level}
              title={`LV.${node.level} ${node.title}（需 ${node.xpRequired} XP）· ${node.rewardSummary}`}
              className={`flex min-w-[108px] shrink-0 flex-col gap-0.5 border px-1.5 py-1.5 transition-colors sm:min-w-0 group-data-[px-fullscreen=true]/modal:px-2 group-data-[px-fullscreen=true]/modal:py-1.5 ${cardTone}`}
            >
              <div className="flex items-center justify-between gap-1 leading-none">
                <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-bold tabular-nums">
                  <span>LV.{node.level}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums opacity-85">
                  <span className="hidden sm:inline">{node.xpRequired}XP</span>
                  {node.reached ? (
                    <PixelUiIcon name={isLv5 ? 'crown' : 'check'} size={10} />
                  ) : isNextTarget ? (
                    <PixelUiIcon name="sparkle" size={10} />
                  ) : (
                    <PixelUiIcon name="lock" size={9} />
                  )}
                </span>
              </div>

              <div className="truncate text-[11px] leading-tight font-bold">
                {node.title}
              </div>

              <div className="flex min-w-0 items-center gap-0.5 text-[11px] leading-tight font-medium opacity-90">
                {isLv5 && (
                  <PixelUiIcon
                    name={keepsake.icon}
                    size={10}
                    className={node.reached ? 'shrink-0' : 'shrink-0 opacity-65'}
                  />
                )}
                <span className="truncate group-data-[px-fullscreen=true]/modal:whitespace-normal">
                  {isLv5 ? `信物·${keepsake.name}` : node.rewardSummary}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export interface FriendBondMemoryModalProps {
  open: boolean;
  friendId: FriendBondId | null;
  onClose: () => void;
}

export const FriendBondMemoryModal: React.FC<FriendBondMemoryModalProps> = ({
  open,
  friendId,
  onClose,
}) => {
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [chosenBranch, setChosenBranch] = useState<0 | 1 | null>(null);
  const [revealSignal, setRevealSignal] = useState<number>(0);
  const [awardedCoins, setAwardedCoins] = useState<number>(0);
  const [alreadyUnlockedBefore, setAlreadyUnlockedBefore] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [finalePersisted, setFinalePersisted] = useState<boolean>(false);
  const [persistRetryTick, setPersistRetryTick] = useState<number>(0);
  const [bondInfo, setBondInfo] = useState<FriendBondInfo | null>(() =>
    friendId ? getFriendBondInfo(friendId) : null
  );
  const [unlockedKeepsakeCount, setUnlockedKeepsakeCount] = useState<number>(
    () => getUnlockedFriendKeepsakeIds().length
  );
  const completionSavedRef = useRef<boolean>(false);
  const syncedFriendIdRef = useRef<FriendBondId | null>(null);
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const advanceBtnRef = useRef<HTMLButtonElement | null>(null);
  const firstChoiceBtnRef = useRef<HTMLButtonElement | null>(null);
  const finaleConfirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);

  const script = friendId ? FRIEND_MEMORY_SCRIPTS[friendId] : null;
  const profile = friendId ? FRIEND_BOND_PROFILES[friendId] : null;
  const keepsakeMedal = friendId ? getFriendKeepsake(friendId) : null;
  const favoriteDish: FriendFavoriteDishMeta | null = friendId
    ? FRIEND_FAVORITE_DISHES[friendId]
    : null;

  // Reset theater state whenever opened, closed, or friend changes
  useEffect(() => {
    backdropDownRef.current = false;
    if (!open || !friendId) {
      syncedFriendIdRef.current = null;
      setStepIndex(0);
      setChosenBranch(null);
      setRevealSignal(0);
      setAwardedCoins(0);
      setAlreadyUnlockedBefore(false);
      setSaveError(null);
      setFinalePersisted(false);
      completionSavedRef.current = false;
      return;
    }
    syncedFriendIdRef.current = null;
    preloadFriendPortraits(friendId);
    setStepIndex(0);
    setChosenBranch(null);
    setRevealSignal(0);
    setAwardedCoins(0);
    setAlreadyUnlockedBefore(isFriendMemoryUnlocked(friendId));
    setSaveError(null);
    setFinalePersisted(false);
    setBondInfo(getFriendBondInfo(friendId));
    setUnlockedKeepsakeCount(getUnlockedFriendKeepsakeIds().length);
    completionSavedRef.current = false;
  }, [open, friendId]);

  // Mark the active friend as synchronized only after stepIndex === 0 has committed,
  // preventing same-commit stale-stepIndex Finale unlocks when switching friends.
  useEffect(() => {
    if (open && friendId && stepIndex === 0) {
      syncedFriendIdRef.current = friendId;
    }
  }, [open, friendId, stepIndex]);

  useEffect(() => {
    if (!open || !friendId) return;
    const syncBond = () => {
      setBondInfo(getFriendBondInfo(friendId));
      setUnlockedKeepsakeCount(getUnlockedFriendKeepsakeIds().length);
    };
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key === null ||
        ev.key === 'dongdong_friend_bonding_v1' ||
        ev.key === FRIEND_MEMORY_STORAGE_KEY
      ) {
        syncBond();
        setAlreadyUnlockedBefore(isFriendMemoryUnlocked(friendId));
      }
    };
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, syncBond);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, syncBond);
      window.removeEventListener('storage', onStorage);
    };
  }, [open, friendId]);

  useEffect(() => {
    if (!open) return;
    const handleSaveSlotChanged = () => {
      backdropDownRef.current = false;
      syncedFriendIdRef.current = null;
      completionSavedRef.current = false;
      setStepIndex(0);
      setChosenBranch(null);
      setRevealSignal(0);
      setAwardedCoins(0);
      setAlreadyUnlockedBefore(false);
      setSaveError(null);
      setFinalePersisted(false);
      onClose();
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [open, onClose]);

  const isFinaleCard = stepIndex >= 6;
  const isChoiceStep = stepIndex === 3;

  const currentBeat = useMemo<MemoryDialogueBeat | null>(() => {
    if (!script || isFinaleCard) return null;
    if (stepIndex === 0) return script.openingBeats[0];
    if (stepIndex === 1) return script.openingBeats[1];
    if (stepIndex === 2) return script.openingBeats[2];
    if (stepIndex === 3) return script.choicePromptBeat;
    if (stepIndex === 4) {
      const pick = script.choices[chosenBranch ?? 0];
      return {
        expression: pick.replyExpression,
        moodLabel: pick.replyMoodLabel,
        text: pick.replyText,
      };
    }
    return script.finaleBeat;
  }, [script, isFinaleCard, stepIndex, chosenBranch]);

  const { visibleText, isTyping } = useTypewriterText(
    open ? (currentBeat?.text ?? '') : '',
    22,
    open ? friendId : null,
    revealSignal
  );

  // Persist memory unlock & grant one-time +100 Honey Coins upon reaching Finale card
  useEffect(() => {
    if (
      !open ||
      !friendId ||
      syncedFriendIdRef.current !== friendId ||
      stepIndex !== 6 ||
      !isFinaleCard ||
      completionSavedRef.current
    ) {
      return;
    }
    if (!getFriendBondInfo(friendId).isMax) {
      setAwardedCoins(0);
      setSaveError(null);
      setFinalePersisted(false);
      return;
    }
    completionSavedRef.current = true;
    let prevRaw: string | null = null;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        prevRaw = window.localStorage.getItem(FRIEND_MEMORY_STORAGE_KEY);
      }
    } catch {
      prevRaw = null;
    }
    const branch: 0 | 1 = chosenBranch ?? 0;
    const { firstTime, persisted } = saveUnlockedFriendMemory(friendId, branch);
    if (!persisted) {
      completionSavedRef.current = false;
      setAwardedCoins(0);
      setFinalePersisted(false);
      setSaveError('本地存储空间不足，羁绊纪念品与回忆进度保存失败，请清理浏览器空间后点击「重试保存」。');
      soundEngine.playHurt();
      return;
    }
    if (firstTime) {
      const credit = tryAddTownHoneyCoins(MEMORY_FIRST_UNLOCK_REWARD_COINS, {
        skipArcadeMultiplier: true,
      });
      if (!credit.ok) {
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            if (prevRaw === null) {
              window.localStorage.removeItem(FRIEND_MEMORY_STORAGE_KEY);
            } else {
              window.localStorage.setItem(FRIEND_MEMORY_STORAGE_KEY, prevRaw);
            }
            window.dispatchEvent(
              new CustomEvent(FRIEND_MEMORY_CHANGED_EVENT, {
                detail: loadUnlockedFriendMemories(),
              })
            );
          }
        } catch {
          // best-effort rollback
        }
        completionSavedRef.current = false;
        setAwardedCoins(0);
        setFinalePersisted(false);
        setSaveError('本地存储空间不足，首次回忆蜜罐币赏金与纪念品保存失败（已安全回滚），请清理浏览器空间后点击「重试保存」。');
        soundEngine.playHurt();
        return;
      }
      setSaveError(null);
      setFinalePersisted(true);
      setAwardedCoins(credit.appliedDelta);
      soundEngine.playLevelUp();
    } else {
      setSaveError(null);
      setFinalePersisted(true);
      setAwardedCoins(0);
      soundEngine.playSecretUnlock();
    }
  }, [open, friendId, stepIndex, isFinaleCard, chosenBranch, persistRetryTick]);

  const handleRetryFinalePersist = useCallback(() => {
    if (!open || !friendId || !isFinaleCard) return;
    soundEngine.playClick();
    completionSavedRef.current = false;
    setSaveError(null);
    setPersistRetryTick((tick) => tick + 1);
  }, [open, friendId, isFinaleCard]);

  const handleAdvance = useCallback(() => {
    if (!open || !script) return;
    if (isFinaleCard) return;
    if (isTyping) {
      setRevealSignal((n) => n + 1);
      return;
    }
    if (isChoiceStep) {
      // Wait for explicit choice click or 1/2 hotkey
      return;
    }
    soundEngine.playClick();
    setStepIndex((prev) => Math.min(6, prev + 1));
  }, [open, script, isFinaleCard, isTyping, isChoiceStep]);

  const handlePickChoice = useCallback(
    (choiceIdx: 0 | 1) => {
      if (!open || !script || !isChoiceStep) return;
      if (isTyping) {
        setRevealSignal((n) => n + 1);
      }
      soundEngine.playMagicSparkle();
      setChosenBranch(choiceIdx);
      setStepIndex(4);
    },
    [open, script, isChoiceStep, isTyping]
  );

  const handleReplay = useCallback(() => {
    if (!friendId) return;
    soundEngine.playDoorOpen();
    setAlreadyUnlockedBefore(isFriendMemoryUnlocked(friendId));
    setAwardedCoins(0);
    setSaveError(null);
    setFinalePersisted(false);
    setChosenBranch(null);
    setRevealSignal(0);
    completionSavedRef.current = false;
    setStepIndex(0);
  }, [friendId]);

  // Autofocus active primary control on open and beat transitions (advance / first choice / Finale confirm)
  useEffect(() => {
    if (!open || !friendId) return;
    const rafId = window.requestAnimationFrame(() => {
      if (isFinaleCard) {
        finaleConfirmBtnRef.current?.focus({ preventScroll: true });
      } else if (isChoiceStep) {
        firstChoiceBtnRef.current?.focus({ preventScroll: true });
      } else {
        advanceBtnRef.current?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, friendId, stepIndex, isFinaleCard, isChoiceStep]);

  // Keyboard controls: ESC closes (only when topmost dialog), Space/Enter reveals or advances, 1/2 selects branch
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(dialogRootRef.current ?? modalRef.current)) return;
      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onClose();
        return;
      }
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const targetInDialog = Boolean(target && dialogRootRef.current?.contains(target));
      const targetTag = target?.tagName ?? '';
      const isInteractiveControl =
        targetInDialog &&
        (targetTag === 'BUTTON' ||
          targetTag === 'INPUT' ||
          targetTag === 'TEXTAREA' ||
          targetTag === 'SELECT' ||
          targetTag === 'A' ||
          Boolean(target?.isContentEditable));

      if (isFinaleCard) {
        if (e.key === 'Enter' || e.key === ' ') {
          if (isInteractiveControl) return;
          e.preventDefault();
          soundEngine.playClick();
          onClose();
        }
        return;
      }
      if (isChoiceStep && !isTyping) {
        if (
          targetTag === 'INPUT' ||
          targetTag === 'TEXTAREA' ||
          targetTag === 'SELECT' ||
          Boolean(target?.isContentEditable)
        ) {
          return;
        }
        if (e.key === '1') {
          e.preventDefault();
          handlePickChoice(0);
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          handlePickChoice(1);
          return;
        }
      }
      if (e.key === ' ' || e.key === 'Enter') {
        if (isInteractiveControl) return;
        e.preventDefault();
        handleAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isFinaleCard, isChoiceStep, isTyping, handleAdvance, handlePickChoice, onClose]);

  const bondTimeline = useMemo<FriendBondMilestoneNode[]>(() => {
    if (!friendId) return [];
    return getFriendBondTimeline(friendId);
  }, [friendId, bondInfo?.xp, bondInfo?.level]);

  if (!open || !friendId || !script || !profile || !keepsakeMedal || !favoriteDish) return null;

  const totalBeats = 6;
  const displayStep = Math.min(totalBeats, stepIndex + 1);
  const totalFriends = FRIEND_BOND_IDS.length;
  const maxTierLevel = FRIEND_BOND_THRESHOLDS.length;
  const maxBondXp = FRIEND_BOND_THRESHOLDS[maxTierLevel - 1];
  const liveBondInfo =
    bondInfo && bondInfo.friendId === friendId ? bondInfo : getFriendBondInfo(friendId);
  const bondLevel = liveBondInfo.level;
  const bondIsMax = liveBondInfo.isMax;
  const bondXp = liveBondInfo.xp;
  const nextLevelXp = liveBondInfo.nextLevelXp;
  const currentLevelXp = liveBondInfo.currentLevelXp;
  const bondTierPct =
    bondIsMax || nextLevelXp === null
      ? 100
      : Math.max(
          0,
          Math.min(
            100,
            Math.round(((bondXp - currentLevelXp) / Math.max(1, nextLevelXp - currentLevelXp)) * 100)
          )
        );
  const xpRemaining = nextLevelXp !== null ? Math.max(0, nextLevelXp - bondXp) : 0;
  const activeBranchChoice = script.choices[chosenBranch ?? 0];
  const showFinalePersisted = isFinaleCard && !saveError && finalePersisted;

  return (
    <div
      ref={dialogRootRef}
      data-px-theme="cabin"
      role="dialog"
      aria-modal="true"
      aria-label={`${profile.shortName} Lv.5 羁绊回忆小剧场`}
      className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[75] flex items-center justify-center bg-[#18120c]/75"
      onMouseDown={(e) => {
        e.stopPropagation();
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        e.stopPropagation();
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="px-modal group/modal flex max-h-[min(100%,96dvh)] w-full max-w-3xl flex-col overflow-hidden !bg-[#f8f3e8] !text-[#1f1b16]"
      >
        {/* ==================== Compact Single-Line Theater Header ==================== */}
        <div className="px-modal-head flex shrink-0 flex-nowrap items-center justify-between gap-2 !py-1.5 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon name="book" size={15} />
            </span>
            <h2 className="truncate text-sm font-black text-[var(--px-head-fg)] sm:text-base">
              {profile.shortName} · {script.keepsake.sceneTitle}
            </h2>
            <span className="px-plate hidden shrink-0 !py-0.5 text-[11px] sm:inline-flex">
              <PixelUiIcon name="crown" size={11} />
              <span>{profile.maxBondTitle}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="border-2 border-[var(--px-ink)] bg-[#451a03] px-2 py-0.5 font-mono text-[11px] font-black tabular-nums text-[#fde047]">
              {isFinaleCard
                ? saveError
                  ? '保存失败'
                  : showFinalePersisted
                    ? '★ 纪念已解锁'
                    : `${totalBeats} / ${totalBeats}`
                : `${displayStep} / ${totalBeats}`}
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close !h-7 !w-7 text-xs font-black"
              aria-label="关闭回忆小剧场"
            >
              ×
            </button>
          </div>
        </div>

        {/* ==================== Scroll-Safe Editorial Warm-Cream Journal Body ==================== */}
        <div className="editorial-surface relative z-0 min-h-0 flex-1 overflow-y-auto bg-[#f8f3e8] p-2.5 text-[#1f1b16] sm:p-3 group-data-[px-fullscreen=true]/modal:flex group-data-[px-fullscreen=true]/modal:flex-col group-data-[px-fullscreen=true]/modal:justify-center group-data-[px-fullscreen=true]/modal:p-5">
          <div className="mx-auto flex w-full flex-col gap-2 group-data-[px-fullscreen=true]/modal:max-w-4xl group-data-[px-fullscreen=true]/modal:gap-3">
            {/* Compact Bond Tier Progress, Favorite Dish Wishlist & Chapter Stepper Strip */}
            <div className="flex flex-col gap-1.5 border border-[#dfd6c5] bg-[#fffdf8] px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="inline-flex shrink-0 items-center gap-1 border border-[#c9a259] bg-[#fdf7ea] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#70470e]">
                    <PixelUiIcon name={bondIsMax ? 'crown' : 'heart'} size={11} />
                    <span>LV.{bondLevel}</span>
                    <span className="hidden sm:inline">· {liveBondInfo.title}</span>
                  </span>

                  <div className="flex min-w-[110px] flex-1 flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold leading-none text-[#5c5346]">
                      <span className="tabular-nums">
                        {bondIsMax
                          ? `★ 满级金色羁绊 · 赠礼 ${liveBondInfo.giftsGiven} 次`
                          : `距 LV.${bondLevel + 1} 还差 ${xpRemaining} XP`}
                      </span>
                      <span className="font-mono tabular-nums text-[#8c5a14]">
                        {bondIsMax || nextLevelXp === null
                          ? `${bondXp} XP · MAX`
                          : `${bondXp}/${nextLevelXp} (${bondTierPct}%)`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden bg-[#dfd6c5]">
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${bondTierPct}%`,
                          backgroundColor: bondIsMax ? '#8c5a14' : '#b83b3b',
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {/* Compact Keepsake Collection Progress Badge */}
                  <span
                    title={`已收集 ${unlockedKeepsakeCount} / ${totalFriends} 位亲友的 Lv.5 满绊专属信物`}
                    className={`inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none tabular-nums ${
                      unlockedKeepsakeCount >= totalFriends
                        ? 'border-[#c9a259] bg-[#fdf7ea] text-[#70470e]'
                        : unlockedKeepsakeCount > 0
                          ? 'border-[#d2b174] bg-[#fcf6e8] text-[#8c5a14]'
                          : 'border-[#dfd6c5] bg-[#f4efe4] text-[#5c5346]'
                    }`}
                  >
                    <PixelUiIcon name="trophy" size={11} />
                    <span>
                      羁绊信物 {unlockedKeepsakeCount} / {totalFriends}
                    </span>
                  </span>

                  {/* 6-Beat Chapter Progress Indicators */}
                  <div
                    className="flex shrink-0 items-center gap-1"
                    aria-label={`回忆章节进度 ${isFinaleCard ? totalBeats : displayStep}/${totalBeats}`}
                  >
                    {Array.from({ length: totalBeats }, (_, idx) => {
                      const beatNum = idx + 1;
                      const completed = isFinaleCard || idx < stepIndex;
                      const current = !isFinaleCard && idx === stepIndex;
                      const isBranchNode = idx === 3;
                      return (
                        <span
                          key={beatNum}
                          title={
                            isBranchNode
                              ? `第 ${beatNum} 幕 · 心意分支`
                              : beatNum === totalBeats
                                ? `第 ${beatNum} 幕 · 纪念品终章`
                                : `第 ${beatNum} 幕`
                          }
                          className={`inline-flex h-5 items-center justify-center border font-mono text-[11px] font-bold leading-none tabular-nums ${
                            current
                              ? 'w-5 border-[#1e6b52] bg-[#1e6b52] text-[#faf6ee]'
                              : completed
                                ? 'w-4 border-[#c9a259] bg-[#fdf7ea] text-[#8c5a14]'
                                : 'w-4 border-[#dfd6c5] bg-[#f4efe4] text-[#786c5c]'
                          }`}
                        >
                          {isBranchNode ? '◆' : beatNum === totalBeats ? '★' : beatNum}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Compact Favorite Dish Wishlist Callout Badge */}
              <div
                title={favoriteDish.flavorNote}
                className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-dashed border-[#dfd6c5] pt-1.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="inline-flex shrink-0 items-center gap-1 border border-[#d2b174] bg-[#fdf7ea] px-1.5 py-0.5 text-[11px] font-semibold text-[#8c5a14]">
                    <PixelUiIcon name="honey" size={10} />
                    <span>最爱料理心愿</span>
                  </span>
                  <span className="shrink-0 border border-[#dfd6c5] bg-[#f8f3e8] px-1.5 py-0.5 text-[11px] font-bold text-[#1f1b16]">
                    最爱料理: {favoriteDish.dishName}
                  </span>
                  <span className="hidden min-w-0 flex-1 truncate text-[11px] font-medium text-[#786c5c] md:inline">
                    {favoriteDish.flavorNote}
                  </span>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 border border-[#b7d6c8] bg-[#e6f2ec] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#175440]">
                  <PixelUiIcon name="heart" size={10} />
                  <span>亲手赠礼 +140 XP</span>
                </span>
              </div>
            </div>

            {/* 5-Step Horizontal Lv.1->Lv.5 Bond Milestone Timeline */}
            <FriendBondTimelineStrip
              timeline={bondTimeline}
              currentLevel={bondLevel}
              keepsake={keepsakeMedal}
            />

            {!isFinaleCard && currentBeat ? (
              <>
                {/* Atmospheric 16-Bit Pixel Stage Backdrop */}
                <div className="relative h-[124px] w-full overflow-hidden border-2 border-[#cbbda6] sm:h-[130px] group-data-[px-fullscreen=true]/modal:h-[min(36dvh,280px)]">
                  <PixelMemoryBackdrop backdrop={script.backdrop} />

                  {/* Top-left Location Plate */}
                  <div className="absolute top-2 left-2.5 z-10 inline-flex items-center gap-1.5 border border-[#c9a259] bg-[#1f1b16]/90 px-2 py-0.5 text-[11px] font-bold text-[#fef3c7]">
                    <PixelUiIcon name={script.keepsake.icon} size={12} />
                    <span>{script.keepsake.sceneTitle}</span>
                  </div>

                  {/* Top-right Mood Tag */}
                  <div className="absolute top-2 right-2.5 z-10 inline-flex items-center gap-1 border border-[#dfd6c5] bg-[#fffdf8]/95 px-2 py-0.5 text-[11px] font-bold text-[#8c5a14]">
                    <PixelUiIcon name="sparkle" size={11} />
                    <span>{currentBeat.moodLabel}</span>
                  </div>

                  {/* Center Stage Portrait + Character Nameplate */}
                  <div className="absolute right-0 bottom-2 left-0 z-10 flex flex-col items-center gap-1 group-data-[px-fullscreen=true]/modal:bottom-5">
                    <PixelPortrait
                      npcId={friendId}
                      speakerName={profile.name}
                      expression={currentBeat.expression}
                      size="lg"
                      tone="amber"
                    />
                    <div className="inline-flex items-center gap-1.5 border border-[#c9a259] bg-[#1f1b16]/92 px-2.5 py-0.5 text-[11px] font-bold text-[#fef3c7]">
                      <PixelUiIcon name="heart" size={11} />
                      <span>{profile.name}</span>
                    </div>
                  </div>
                </div>

                {/* Editorial Warm-Cream Journal Dialogue Panel */}
                <div
                  onClick={handleAdvance}
                  className="relative cursor-pointer select-none border border-[#dfd6c5] bg-[#fffdf8] p-3 transition hover:border-[#c9a259] sm:p-3.5 group-data-[px-fullscreen=true]/modal:p-4"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-dashed border-[#dfd6c5] pb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1f1b16]">
                      <PixelUiIcon name="heart" size={12} />
                      <span>{profile.shortName}</span>
                      <span className="border border-[#d2b174] bg-[#fdf7ea] px-1.5 py-0.5 text-[11px] font-semibold text-[#8c5a14]">
                        ✦ {currentBeat.moodLabel}
                      </span>
                    </span>
                    <span className="text-[11px] font-medium text-[#786c5c]">
                      {isTyping ? (
                        <>
                          点击
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                            或按空格
                          </span>
                          补全对话
                        </>
                      ) : isChoiceStep ? (
                        <>
                          请选择你的暖心回应
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                            {' '}(按 1 / 2)
                          </span>
                        </>
                      ) : (
                        <>
                          点击
                          <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                            或按空格
                          </span>
                          继续
                        </>
                      )}
                    </span>
                  </div>

                  <p className="min-h-[42px] text-[13.5px] leading-relaxed font-semibold text-[#1f1b16] sm:text-sm group-data-[px-fullscreen=true]/modal:min-h-[68px] group-data-[px-fullscreen=true]/modal:text-[15px] group-data-[px-fullscreen=true]/modal:leading-relaxed">
                    {visibleText}
                    {isTyping && (
                      <span className="ml-0.5 inline-block text-[#8c5a14]">▌</span>
                    )}
                  </p>

                  {!isChoiceStep && (
                    <div className="mt-1.5 flex justify-end">
                      <button
                        ref={advanceBtnRef}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAdvance();
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 border border-[#1e6b52] bg-[#f2f8f5] px-2.5 py-0.5 text-[11px] font-bold text-[#175440] transition-colors hover:bg-[#e2f2eb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e6b52]"
                      >
                        <PixelUiIcon name="play" size={10} />
                        <span>
                          {isTyping
                            ? '快速显示'
                            : stepIndex === 5
                              ? '领取羁绊纪念品'
                              : '下一句'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Interactive 2-Choice Affectionate Player Response */}
                {isChoiceStep && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {script.choices.map((opt, idx) => (
                      <button
                        key={idx}
                        ref={idx === 0 ? firstChoiceBtnRef : undefined}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePickChoice(idx as 0 | 1);
                        }}
                        className="flex min-h-[38px] cursor-pointer items-center justify-start gap-2 border border-[#1e6b52] bg-[#fffdf8] px-3 py-2 text-left text-xs leading-snug text-[#1f1b16] transition-colors hover:bg-[#f2f8f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e6b52] group-data-[px-fullscreen=true]/modal:min-h-[46px] group-data-[px-fullscreen=true]/modal:px-3.5"
                      >
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center bg-[#1e6b52] font-mono text-[11px] font-bold text-[#faf6ee]">
                          {idx + 1}
                        </span>
                        <span className="font-bold">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Dedicated Lv.5 Max-Bond Keepsake Medal Plaque */}
                <FriendKeepsakePlaque
                  keepsake={keepsakeMedal}
                  level={bondLevel}
                  xp={bondXp}
                  maxBondXp={maxBondXp}
                />
              </>
            ) : (
              /* ==================== Finale Keepsake Award Card ==================== */
              <div className="flex flex-col gap-2.5 group-data-[px-fullscreen=true]/modal:gap-3.5">
                {saveError && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="flex flex-wrap items-center justify-between gap-2 border border-[#d9776c] bg-[#fdf1ef] px-3 py-2 text-xs font-semibold text-[#8f2626]"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-1.5">
                      <PixelUiIcon name="warning" size={14} className="mt-0.5 shrink-0" />
                      <span className="leading-snug">{saveError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRetryFinalePersist}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 border border-[#8f2626] bg-[#fffdf8] px-2.5 py-1 text-[11px] font-bold text-[#8f2626] transition-colors hover:bg-[#fbe3df] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8f2626]"
                    >
                      <PixelUiIcon name="sparkle" size={11} />
                      <span>重试保存</span>
                    </button>
                  </div>
                )}

                <div className="relative overflow-hidden border border-[#c9a259] bg-[#fffdf8] p-3.5 sm:p-4 group-data-[px-fullscreen=true]/modal:p-5">
                  <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:items-center sm:text-left">
                    <PixelPortrait
                      npcId={friendId}
                      speakerName={profile.name}
                      expression="happy"
                      size="lg"
                      tone="amber"
                    />

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                        {showFinalePersisted ? (
                          <>
                            <span className="inline-flex items-center gap-1 border border-[#c9a259] bg-[#fdf7ea] px-2 py-0.5 text-[11px] font-bold text-[#8c5a14]">
                              <PixelUiIcon name="crown" size={11} />
                              <span>金色羁绊纪念品解锁</span>
                            </span>
                            {awardedCoins > 0 ? (
                              <span className="inline-flex items-center gap-1 border border-[#b7d6c8] bg-[#e6f2ec] px-2 py-0.5 text-[11px] font-bold text-[#175440]">
                                <PixelUiIcon name="honey" size={11} />
                                <span>首次回忆赏金 +{awardedCoins}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 border border-[#dfd6c5] bg-[#f8f3e8] px-2 py-0.5 text-[11px] font-semibold text-[#5c5346]">
                                <PixelUiIcon name="check" size={11} />
                                <span>{alreadyUnlockedBefore ? '回忆重温 · 已永久珍藏' : '已永久珍藏'}</span>
                              </span>
                            )}
                          </>
                        ) : saveError ? (
                          <span className="inline-flex items-center gap-1 border border-[#d9776c] bg-[#fdf1ef] px-2 py-0.5 text-[11px] font-bold text-[#8f2626]">
                            <PixelUiIcon name="warning" size={11} />
                            <span>纪念品保存未完成 · 请重试</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 border border-[#dfd6c5] bg-[#f8f3e8] px-2 py-0.5 text-[11px] font-semibold text-[#5c5346]">
                            <PixelUiIcon name="sparkle" size={11} />
                            <span>{bondIsMax ? '正在保存纪念品…' : 'Lv.5 满绊后可解锁纪念品'}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-center gap-2 sm:justify-start">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#c9a259] bg-[#fdf7ea]">
                          <PixelUiIcon name={script.keepsake.icon} size={18} />
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-bold text-[#1f1b16] sm:text-lg">
                            {script.keepsake.title}
                          </h3>
                          <p className="text-[11px] font-semibold text-[#8c5a14]">
                            {script.keepsake.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                        <span className="inline-flex items-center gap-1 border border-[#d2b174] bg-[#fdf7ea] px-2 py-0.5 text-[11px] font-bold text-[#70470e]">
                          <PixelUiIcon name="star" size={12} />
                          <span>满级称号：{profile.maxBondTitle}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 border border-[#dfd6c5] bg-[#f8f3e8] px-2 py-0.5 text-[11px] font-medium text-[#5c5346]">
                          <span>✦ {activeBranchChoice.label}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Official Lv.5 Golden Bond Quote */}
                  <div className="mt-2.5 border-t border-dashed border-[#dfd6c5] pt-2 text-xs leading-relaxed font-semibold text-[#3f372e]">
                    <span className="mr-1.5 inline-flex items-center gap-1 text-[#8c5a14]">
                      <PixelUiIcon name="sparkle" size={12} />
                      <span>{profile.shortName}的金色寄语：</span>
                    </span>
                    <span>{profile.maxBondQuote}</span>
                  </div>
                </div>

                {/* Dedicated Lv.5 Max-Bond Keepsake Medal Plaque */}
                <FriendKeepsakePlaque
                  keepsake={keepsakeMedal}
                  level={bondLevel}
                  xp={bondXp}
                  maxBondXp={maxBondXp}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 border border-[#d8cebc] bg-[#fffdf8] px-3.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                  >
                    <PixelUiIcon name="play" size={12} />
                    <span>再看一遍</span>
                  </button>
                  <button
                    ref={finaleConfirmBtnRef}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onClose();
                    }}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 bg-[#1e6b52] px-4 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e6b52]"
                  >
                    <PixelUiIcon name="check" size={13} />
                    <span>{showFinalePersisted ? '收好纪念品' : '返回小镇'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ==================== Compact Editorial Footer Bar ==================== */}
        <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[#c7b79c] bg-[#e9dfca] px-3 py-2 text-[11px] font-medium text-[#5c5346] shadow-[0_-2px_0_rgba(42,23,11,0.08)] sm:px-4">
          <span className="inline-flex items-center gap-1">
            <PixelUiIcon name="sparkle" size={12} />
            <span>
              {isFinaleCard ? (
                saveError ? (
                  '保存失败：请点击上方「重试保存」以同步写入冒险者护照'
                ) : showFinalePersisted ? (
                  '纪念品已自动存入冒险者护照 · 随时可重复温习'
                ) : (
                  '达成 Lv.5 满绊并成功保存后，纪念品将同步收录至冒险者护照'
                )
              ) : (
                <>
                  <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                    Space / Enter 推进对话 · 1 / 2 选择分支 · ESC 退出
                  </span>
                  <span className="md:hidden [@media(pointer:coarse)]:inline">
                    轻触对话卡片推进剧情 · 点选回应分支
                  </span>
                </>
              )}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[#8c5a14]">
            <PixelUiIcon name="heart" size={11} />
            <span>{script.chapterTag}</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export default FriendBondMemoryModal;
