/**
 * 《福瑞小镇》12 幕地区风物与伙伴羁绊支线剧场（Regional & Friend Side Quests）
 *
 * 包含：
 * - 六大地区 × 12 幕高质感独立支线剧场（含 4 处内嵌互动解谜机关 + 终章后日谈）
 * - 独立本地存档持久化（SIDE_QUESTS_STORAGE_KEY）与自定义事件派发
 * - 首次通关自动发放蜜罐币并永久收录专属纪念信物（Keepsake）
 */

import { tryAddTownHoneyCoins } from '../townEconomy';
import type { StoryBeat, StoryPuzzleSpec, StoryQuestNodeId, StoryRegionId } from './types';

export type SideQuestId =
  | 'sq_valley_laomu_hook'
  | 'sq_valley_mingsu_cap'
  | 'sq_seaside_alang_recipe'
  | 'sq_seaside_lingxun_sword'
  | 'sq_coral_mochao_letter'
  | 'sq_coral_qingke_compass'
  | 'sq_maple_umbrella_vow'
  | 'sq_maple_taiyaki_contest'
  | 'sq_aurora_penguin_spin'
  | 'sq_aurora_xiaoyu_feather'
  | 'sq_zoo_archive_cat'
  | 'sq_finale_dongdong_sea';

export interface SideQuestDef {
  readonly id: SideQuestId;
  readonly regionId: StoryRegionId;
  readonly regionName: string;
  readonly category: 'friend' | 'regional' | 'epilogue';
  readonly title: string;
  readonly subtitle: string;
  readonly leadSpeakerId: string;
  readonly leadSpeakerName: string;
  readonly backdrop: string;
  readonly synopsis: string;
  readonly keepsakeName: string;
  readonly rewardCoins: number;
  /** Optional prerequisite main-story node or finale requirement to prevent spoilers */
  readonly requiresNodeId?: StoryQuestNodeId;
  readonly requiresFinale?: boolean;
  readonly puzzle?: StoryPuzzleSpec;
  readonly puzzleTriggerBeatIndex?: number;
  readonly beats: readonly StoryBeat[];
}

export interface SideQuestSaveState {
  version: 1;
  completedIds: string[];
  unlockedKeepsakes: string[];
  lastUpdatedAt: number;
}

export const SIDE_QUESTS_STORAGE_KEY = 'furry_town_side_quests_v1';
export const SIDE_QUESTS_CHANGED_EVENT = 'furrytown:side-quests-changed';
export const OPEN_SIDE_QUEST_EVENT = 'furrytown:open-side-quest';

export const SIDE_QUESTS: readonly SideQuestDef[] = [
  // =========================================================================
  // 1. 福瑞绒谷 · 地区风物 — 《三十年前的黄铜鱼钩》
  // =========================================================================
  {
    id: 'sq_valley_laomu_hook',
    regionId: 'valley',
    regionName: '福瑞绒谷',
    category: 'regional',
    title: '三十年前的黄铜鱼钩',
    subtitle: '绒溪芦苇荡里的旧铜微光，与老河狸年轻时的远航旧梦',
    leadSpeakerId: 'laomu',
    leadSpeakerName: '老木',
    backdrop: 'outdoor_pond.webp',
    synopsis:
      '水獭小画家团子在绒溪栈道边速写时，意外听见老河狸老木对着一枚褪色黄铜鱼钩长叹。原来那枚没有倒刺的鱼钩，承载着三十年前福瑞绒谷第一代木船下水时的旧约。',
    keepsakeName: '老木的初航黄铜鱼钩',
    rewardCoins: 60,
    requiresNodeId: 'q01_6',
    beats: [
      {
        id: 'sq1_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '福瑞绒谷 · 地区风物志',
        mood: 'warm',
        text: '午后的绒溪水面像一块被太阳晒暖的绿琉璃。芦苇梢随风轻点，木栈道尽头传来「哗啦」一声轻响——老木提竿出水，鱼线末端空空如也，却拴着一枚磨得发亮的古旧黄铜钩。',
      },
      {
        id: 'sq1_b02',
        speakerId: 'tuanzi',
        speakerName: '团子',
        speakerTitle: '绒溪栈道 · 水獭小画家',
        expression: 'surprised',
        coStarId: 'laomu',
        coStarName: '老木',
        coStarExpression: 'neutral',
        mood: 'warm',
        text: '哇，{player}快来看！我蹲在这儿画了一整个下午的倒影，老木爷爷的浮标沉了四次，结果每一次抬竿，他都故意把鱼放走，还对着鱼钩发呆呢！',
      },
      {
        id: 'sq1_b03',
        speakerId: 'laomu',
        speakerName: '老木',
        speakerTitle: '绒溪鱼塘老钓叟',
        expression: 'happy',
        coStarId: 'tuanzi',
        coStarName: '团子',
        coStarExpression: 'surprised',
        mood: 'warm',
        text: '嘿嘿，小团子眼神倒尖。可别冤枉老头子手笨——你凑近瞧瞧，这枚黄铜鱼钩从三十年前打出来那天起，就压根没开过倒刺。',
      },
      {
        id: 'sq1_b04',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '{player}接过鱼钩端详。钩柄内侧刻着一行极细的小字：「绒谷一号 · 首航平安」，弯弧处被溪水与岁月摩挲得圆润温厚，在斜阳下泛着蜂蜜般的旧金光泽。',
      },
      {
        id: 'sq1_b05',
        speakerId: 'laomu',
        speakerName: '老木',
        speakerTitle: '绒溪鱼塘老钓叟',
        expression: 'neutral',
        mood: 'sorrow',
        text: '三十年前，绒谷还没有铁路，也没有那么多灯笼。那会儿我还是个精力用不完的河狸小子，和珊瑚岛的老青壳一起砍松木、敲铜钉，铆足劲造了镇里第一艘渡河木船。',
      },
      {
        id: 'sq1_b06',
        speakerId: 'tuanzi',
        speakerName: '团子',
        speakerTitle: '绒溪栈道 · 水獭小画家',
        expression: 'surprised',
        coStarId: 'laomu',
        coStarName: '老木',
        coStarExpression: 'neutral',
        mood: 'warm',
        text: '咦，原来老木爷爷年轻时也出海闯荡过呀！我还以为你天生就长在木栈道的小板凳上呢！',
      },
      {
        id: 'sq1_b07',
        speakerId: 'laomu',
        speakerName: '老木',
        speakerTitle: '绒溪鱼塘老钓叟',
        expression: 'happy',
        coStarId: 'tuanzi',
        coStarName: '团子',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '臭小子，胡说什么呢！当年船下水前，青壳把最后一点边角黄铜敲成这枚直钩送我，说真正的好水手，钓的不是鱼获，是顺水而来的好消息。后来山谷修桥筑坝，我才留下来守着这汪活水。',
      },
      {
        id: 'sq1_b08',
        speakerId: 'laomu',
        speakerName: '老木',
        speakerTitle: '绒溪鱼塘老钓叟',
        expression: 'neutral',
        mood: 'warm',
        text: '前些年白雾封谷，连漂流木都不肯往上游游了。今天太阳这么好，我把老伙计系上鱼线泡一泡水，倒真叫它把{player}这位能走出山谷、见识外头风浪的远客给钓到栈道上来了。',
        choices: [
          {
            id: 'laomu_sketch',
            label: '「让团子把你和这枚鱼钩画下来，我替你带给珊瑚岛的青壳看」',
            replySpeakerId: 'laomu',
            replySpeakerName: '老木',
            replySpeakerTitle: '绒溪鱼塘老钓叟',
            replyExpression: 'happy',
            replyText: '哈哈哈！好主意！那老海龟要是看见我胡子都白成芦花了，肯定要笑话我钓鱼三十年连半桶都没装满。团子，记得把我的草帽画神气点儿！',
          },
          {
            id: 'laomu_promise',
            label: '「等风平浪静，我们再修一艘新的绒谷木船下水吧」',
            replySpeakerId: 'laomu',
            replySpeakerName: '老木',
            replySpeakerTitle: '绒溪鱼塘老钓叟',
            replyExpression: 'happy',
            replyText: '这话听着舒坦！老头子虽说划不动远海的桨了，可替你们挑松木、抹桐油的手艺可一点没生疏！',
          },
        ],
      },
      {
        id: 'sq1_b09',
        speakerId: 'tuanzi',
        speakerName: '团子',
        speakerTitle: '绒溪栈道 · 水獭小画家',
        expression: 'happy',
        coStarId: 'laomu',
        coStarName: '老木',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '沙沙沙——画好啦！水面上的碎金、芦苇丛，还有老木爷爷手里发光的黄铜鱼钩，全都装进画纸里了！{player}，你也站过来一点，我给你补个剪影！',
      },
      {
        id: 'sq1_b10',
        speakerId: 'laomu',
        speakerName: '老木',
        speakerTitle: '绒溪鱼塘老钓叟',
        expression: 'happy',
        mood: 'warm',
        text: '来，{player}，这枚旧黄铜鱼钩就解下来送你作个护身符吧。你替这老伙计走过山海、吹吹外头的风，就算替我重走一遍当年的首航啦。',
      },
      {
        id: 'sq1_b11',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '沉甸甸的黄铜鱼钩落入掌心，还留着绒溪水清凉的气息。栈道下几尾锦鲤摆尾跃出水面，漾开一圈圈金色的涟漪，仿佛在为新的远航轻声喝彩。',
      },
    ],
  },

  // =========================================================================
  // 2. 福瑞绒谷 · 伙伴羁绊 — 《红 M 帽檐下的深夜食谱》
  // =========================================================================
  {
    id: 'sq_valley_mingsu_cap',
    regionId: 'valley',
    regionName: '福瑞绒谷',
    category: 'friend',
    requiresNodeId: 'q01_3',
    title: '红 M 帽檐下的深夜食谱',
    subtitle: '凌晨两点的蓝熊猫拉面馆，流云狼压在帽檐下的温柔秘密',
    leadSpeakerId: 'mingsu',
    leadSpeakerName: '溟溯',
    backdrop: 'building_ramen_interior.webp',
    synopsis:
      '夜深人静时，向来挑剔冷淡的流云狼溟溯独自坐在蓝熊猫拉面馆角落，手里拿着一本写满细碎标注的旧笔记本。拉面老板一语道破：这本「失眠食谱」，原是他在七年漫长巡风夜里记下的安心之味。',
    keepsakeName: '溟溯手写失眠拉面配方',
    rewardCoins: 70,
    beats: [
      {
        id: 'sq2_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '伙伴羁绊 · 溟溯篇',
        mood: 'warm',
        text: '子夜过后的夜市早已收摊，唯独蓝熊猫拉面馆檐下的纸灯笼还亮着一团柔和的橘黄。推门进去，滚烫的猪骨清香裹着柚子皮的微酸扑面而来，吧台尽头坐着一抹熟悉的银灰身影。',
      },
      {
        id: 'sq2_b02',
        speakerId: 'mingsu',
        speakerName: '溟溯',
        speakerTitle: '流云狼 · 听风漫步家',
        expression: 'surprised',
        coStarId: 'ramian',
        coStarName: '拉面',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '……啧，脚步这么轻，我还当是夜风掀了门帘。{player}，大半夜不睡觉满镇乱晃，是嫌明天早上起不来吗？',
      },
      {
        id: 'sq2_b03',
        speakerId: 'ramian',
        speakerName: '拉面',
        speakerTitle: '蓝熊猫拉面馆主理人',
        expression: 'happy',
        coStarId: 'mingsu',
        coStarName: '溟溯',
        coStarExpression: 'neutral',
        mood: 'warm',
        text: '哈哈，{player}来得正好！快看某位嘴硬的听风漫步家——刚才还在念叨「外头风向太吵睡不着」，结果一闻到我新熬的昆布木鱼花清汤，耳朵尖动得比谁都快。',
      },
      {
        id: 'sq2_b04',
        speakerId: 'mingsu',
        speakerName: '溟溯',
        speakerTitle: '流云狼 · 听风漫步家',
        expression: 'serious',
        coStarId: 'ramian',
        coStarName: '拉面',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '少胡说，那是在测热蒸汽的上升气流……把本子还我，别往客人那边推！',
      },
      {
        id: 'sq2_b05',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '柜台上摊着一本巴掌大的牛皮纸小册，页脚被汤气熏得微微卷起。上面竟不是什么风向测绘图，而是字迹利落的一行行深夜笔记：「大雾夜：加半勺现磨白胡椒，去寒」「霜降：溏心蛋煮六分二十秒，蛋白不散」。',
      },
      {
        id: 'sq2_b06',
        speakerId: 'ramian',
        speakerTitle: '蓝熊猫拉面馆主理人',
        speakerName: '拉面',
        expression: 'happy',
        coStarId: 'mingsu',
        coStarName: '溟溯',
        coStarExpression: 'surprised',
        mood: 'warm',
        text: '可别小看这本食谱哟，{player}。七年前白雾刚封镇那会儿，镇里不少人夜里惊醒睡不着，溟溯嘴上说去外头巡风，其实每次回来都悄悄给我改汤底，还替东东记下最不呛鼻的葱花切法。',
      },
      {
        id: 'sq2_b07',
        speakerId: 'mingsu',
        speakerName: '溟溯',
        speakerTitle: '流云狼 · 听风漫步家',
        expression: 'neutral',
        mood: 'warm',
        text: '……我只是受不了有人半夜端着一碗咸得发苦的汤，还非说那是「提神」。既然总得熬夜听风，顺手把宵夜调到能入口的水准，不是天经地义么。',
      },
      {
        id: 'sq2_b08',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '拉面笑着把两碗刚起锅的细面端到吧台前。金澄澄的清汤表面漂着三点翠绿葱花与一片薄如蝉翼的柚子皮，溟溯压了压红 M 帽檐，却把那碗多加了半颗溏心蛋的默默推到了{player}手边。',
      },
      {
        id: 'sq2_b09',
        speakerId: 'mingsu',
        speakerName: '溟溯',
        speakerTitle: '流云狼 · 听风漫步家',
        expression: 'neutral',
        mood: 'warm',
        text: '趁热吃，面软了可就白费我盯着沙漏掐的那十五秒了。……怎么，味道还合你心意么？',
        choices: [
          {
            id: 'mingsu_praise_taste',
            label: '「柚子皮配白胡椒刚刚好，比任何安神茶都管用」',
            replySpeakerId: 'mingsu',
            replySpeakerName: '溟溯',
            replySpeakerTitle: '流云狼 · 听风漫步家',
            replyExpression: 'happy',
            replyText: '哼，总算遇见个舌头没被辣椒麻木的搭档。既然你喝得出来里面的门道，下次失眠时直接来蓝熊猫拉面馆报我的名字，拉面老板不会收你加蛋钱的。',
          },
          {
            id: 'mingsu_tease_soft',
            label: '「原来嘴最硬的流云狼，私下竟是个这么细心的人」',
            replySpeakerId: 'mingsu',
            replySpeakerName: '溟溯',
            replySpeakerTitle: '流云狼 · 听风漫步家',
            replyExpression: 'surprised',
            replyText: '咳……胡扯什么，赶紧吃你的面！这话要是传到脆脆鲨耳朵里，明天全镇都能编出三段顺口溜来。',
          },
        ],
      },
      {
        id: 'sq2_b10',
        speakerId: 'ramian',
        speakerName: '拉面',
        speakerTitle: '蓝熊猫拉面馆主理人',
        expression: 'happy',
        coStarId: 'mingsu',
        coStarName: '溟溯',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '哈哈，难得看溟溯耳朵红到帽檐底下去了！来，这张我刚才用复写纸拓下来的手写配方卡，{player}收好，以后就算走去极光雪镇，照着煮也能喝到绒谷的夜宵味儿。',
      },
      {
        id: 'sq2_b11',
        speakerId: 'mingsu',
        speakerName: '溟溯',
        speakerTitle: '流云狼 · 听风漫步家',
        expression: 'happy',
        mood: 'warm',
        text: '行了，拿去吧。记住了——风太大的夜晚不必硬撑着一个人吹，这盏灯底下永远有一碗热汤留着位置。',
      },
    ],
  },

  // =========================================================================
  // 3. 潮汐灯塔海滨镇 · 地区风物 — 《浪花小馆的失传海盐焦糖》（内嵌音律编钟解谜）
  // =========================================================================
  {
    id: 'sq_seaside_alang_recipe',
    regionId: 'seaside',
    regionName: '潮汐灯塔海滨镇',
    category: 'regional',
    requiresNodeId: 'q02_6',
    title: '浪花小馆的失传海盐焦糖',
    subtitle: '爷爷留下的五音海贝秘方铁盒，与只响在涨潮前的星光甜韵',
    leadSpeakerId: 'alang',
    leadSpeakerName: '阿浪',
    backdrop: 'building_seaside_cafe.webp',
    synopsis:
      '海獭大厨阿浪在翻修浪花小馆后厨时，找出了爷爷留下的黄铜音乐秘方盒，里面封存着失传二十年的「海盐星光布丁」真方。唯有依序敲响潮汐五音贝铃，铁盒才会再度开启。',
    keepsakeName: '海盐星光布丁秘方',
    rewardCoins: 80,
    puzzleTriggerBeatIndex: 5,
    puzzle: {
      kind: 'rhythm_chime',
      title: '浪花秘方盒 · 潮汐五音贝铃锁',
      subtitle: '先试听爷爷留在铜盒盖上的五拍海潮旋律，再依序敲响对应贝铃解开暗扣',
      bellLabels: ['潮', '盐', '星', '糖', '浪'],
      sequence: [0, 2, 1, 4, 2],
      hintText: '依序敲响：潮(1) → 星(3) → 盐(2) → 浪(5) → 星(3)',
      solvedMessage: '叮咚——五音落定，黄铜秘方盒清脆弹开，海盐与香草荚的微甜旧香扑面而来！',
    },
    beats: [
      {
        id: 'sq3_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '潮汐灯塔海滨镇 · 地区风物志',
        mood: 'warm',
        text: '咸润的海风顺着浪花小馆半敞的木窗涌进来，把吧台上的贝壳风铃吹得清脆作响。阿浪正满头大汗地蹲在灶台边，怀里抱着一只锈迹斑斑却擦得锃亮的八角黄铜铁盒。',
      },
      {
        id: 'sq3_b02',
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        speakerTitle: '冒险搭档 · 元气深蓝小狐狸',
        expression: 'surprised',
        coStarId: 'alang',
        coStarName: '阿浪',
        coStarExpression: 'serious',
        mood: 'warm',
        text: '阿浪老板，你捧着个音乐盒跟撬生蚝似的较什么劲呢？难不成里面藏着海盗船长的藏宝图？',
      },
      {
        id: 'sq3_b03',
        speakerId: 'alang',
        speakerName: '阿浪',
        speakerTitle: '浪花海鲜小馆 · 海獭大厨',
        expression: 'happy',
        coStarId: 'cuicuisha',
        coStarName: '脆脆鲨',
        coStarExpression: 'surprised',
        mood: 'warm',
        text: '比藏宝图金贵多啦！这是我爷爷年轻时定做的秘方铁盒——里头锁着当年让整条栈桥排起长队的「海盐星光布丁」原版手稿！',
      },
      {
        id: 'sq3_b04',
        speakerId: 'alang',
        speakerName: '阿浪',
        speakerTitle: '浪花海鲜小馆 · 海獭大厨',
        expression: 'neutral',
        mood: 'mystery',
        text: '可惜爷爷走得急，只留下句口诀：「顺着晚潮的调子敲五下，糖就不会熬苦」。我试着敲了一上午，铁盒每次都「咔哒」顶回来，急得我锅里的焦糖都糊了两回！',
      },
      {
        id: 'sq3_b05',
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        speakerTitle: '冒险搭档 · 元气深蓝小狐狸',
        expression: 'happy',
        coStarId: 'alang',
        coStarName: '阿浪',
        coStarExpression: 'neutral',
        mood: 'warm',
        text: '哎呀，论听声辨调、解机关锁，{player}可是全镇头一号高手！阿浪老板，快把五音贝铃架到吧台上，让我俩帮你把爷爷的甜品秘方请出来！',
      },
      {
        id: 'sq3_b06',
        speakerId: null,
        speakerName: '旁白',
        mood: 'mystery',
        text: '黄铜盒盖上嵌着五枚弧度各异的珍珠母贝键，分别铭刻着「潮、盐、星、糖、浪」五字。海浪拍打木桩的节拍渐渐清晰，盒芯深处响起了一段古老而轻快的提示音——',
      },
      {
        id: 'sq3_b07',
        speakerId: 'alang',
        speakerName: '阿浪',
        speakerTitle: '浪花海鲜小馆 · 海獭大厨',
        expression: 'surprised',
        coStarId: 'cuicuisha',
        coStarName: '脆脆鲨',
        coStarExpression: 'happy',
        mood: 'festival',
        text: '开了！！真的弹开了！快看里面——压在干香草荚底下的泛黄卡片，居然还完好无损！',
      },
      {
        id: 'sq3_b08',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '牛皮卡上以工整的圆体墨水写着火候秘诀：在琥珀色焦糖即将冒泡的一瞬，撒入三指捏细的日晒粗海盐与半勺烤麦芽，再盖上冰凉的鲜奶布丁，入口先微咸，后回甘如星光落舌尖。',
      },
      {
        id: 'sq3_b09',
        speakerId: 'alang',
        speakerName: '阿浪',
        speakerTitle: '浪花海鲜小馆 · 海獭大厨',
        expression: 'happy',
        mood: 'warm',
        text: '原来如此……以前我总把盐放得太早，把糖香压死啦！等等我十分钟，第一炉正宗的「海盐星光布丁」马上端上来，{player}先挑第一勺怎么吃！',
        choices: [
          {
            id: 'alang_top_caramel',
            label: '「先敲开顶上脆脆的海盐焦糖壳，再连布丁一起舀到底」',
            replySpeakerId: 'alang',
            replySpeakerName: '阿浪',
            replySpeakerTitle: '浪花海鲜小馆 · 海獭大厨',
            replyExpression: 'happy',
            replyText: '行家！爷爷在卡片背面写的正是这一句——脆焦糖、微咸盐粒和嫩滑布丁一勺入口，才尝得出潮水退去后沙滩上闪光的滋味！',
          },
          {
            id: 'alang_share_first',
            label: '「把第一份摆在窗边致敬爷爷，我们一起分第二份」',
            replySpeakerId: 'alang',
            replySpeakerName: '阿浪',
            replySpeakerTitle: '浪花海鲜小馆 · 海獭大厨',
            replyExpression: 'happy',
            replyText: '哎呀……{player}你这么一说，我眼眶都有点热了。爷爷要是看见小馆今天这么热闹，肯定会笑得胡须直翘！',
          },
        ],
      },
      {
        id: 'sq3_b10',
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        speakerTitle: '冒险搭档 · 元气深蓝小狐狸',
        expression: 'happy',
        coStarId: 'alang',
        coStarName: '阿浪',
        coStarExpression: 'happy',
        mood: 'festival',
        text: '呜哇——这也太好吃了吧！！海盐咸咸的衬得焦糖一点都不腻，感觉整片晚霞都在嘴里化开了！阿浪老板，我宣布从今天起这里就是海滨镇第一甜品圣地！',
      },
      {
        id: 'sq3_b11',
        speakerId: 'alang',
        speakerName: '阿浪',
        speakerTitle: '浪花海鲜小馆 · 海獭大厨',
        expression: 'happy',
        mood: 'warm',
        text: '哈哈，这份亲手誊抄的《海盐星光布丁秘方》送给你们作纪念！以后无论哪天累了，来栈桥吹吹风，小馆永远给{player}留着最新鲜出炉的一份！',
      },
    ],
  },

  // =========================================================================
  // 4. 潮汐灯塔海滨镇 · 伙伴羁绊 — 《栈桥孤灯下的旧木剑》
  // =========================================================================
  {
    id: 'sq_seaside_lingxun_sword',
    regionId: 'seaside',
    regionName: '潮汐灯塔海滨镇',
    category: 'friend',
    title: '栈桥孤灯下的旧木剑',
    subtitle: '七年前笨拙刻下的赤狐爪印，与巡境先锋从未说出口的牵挂',
    leadSpeakerId: 'lingxun',
    leadSpeakerName: '凌巽',
    backdrop: 'outer_seaside.webp',
    synopsis:
      '海滨栈桥的黄昏退潮后，赤瞳守卫凌巽独自坐在孤灯下修补一柄早已开裂的旧木剑。那把剑既不锋利也不合手，剑格上却歪歪扭扭刻着一只赤狐小爪印——那是七年前静默夜前夕，东东留给他的最后一件礼物。',
    keepsakeName: '刻着赤狐爪印的旧木剑穗',
    rewardCoins: 90,
    requiresNodeId: 'q05_6',
    beats: [
      {
        id: 'sq4_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '伙伴羁绊 · 凌巽篇',
        mood: 'sorrow',
        text: '晚潮退去时，海滨栈桥只剩下一盏暖黄孤灯在雾气里轻晃。向来刀不离身的凌巽罕见地把长刃搁在身旁木箱上，膝头横着一柄边缘起毛的短木剑，正用细砂纸一点点打磨裂纹。',
      },
      {
        id: 'sq4_b02',
        speakerId: 'lingxun',
        speakerName: '凌巽',
        speakerTitle: '巡境先锋 · 赤瞳守卫',
        expression: 'serious',
        mood: 'sorrow',
        text: '……是你啊，{player}。海边入夜风冷，巡防的事今晚已经结束了，不必特意跑这一趟。',
      },
      {
        id: 'sq4_b03',
        speakerId: null,
        speakerName: '旁白',
        mood: 'sorrow',
        text: '借着孤灯微光，{player}看见那柄松木剑的护手处，被人用小刀刻出了一枚歪歪斜斜、深浅不一的狐狸爪印，旁边还缠着一截洗得发白的暗红棉绳剑穗。',
      },
      {
        id: 'sq4_b04',
        speakerId: 'lingxun',
        speakerName: '凌巽',
        speakerTitle: '巡境先锋 · 赤瞳守卫',
        expression: 'neutral',
        mood: 'sorrow',
        text: '……被你看见了么。放心，不是什么见不得人的战利品。不过是七年前，某个连削苹果都会切到手指的家伙，熬了两个通宵刻给我的「出征护身剑」。',
      },
      {
        id: 'sq4_b05',
        speakerId: 'lingxun',
        speakerName: '凌巽',
        speakerTitle: '巡境先锋 · 赤瞳守卫',
        expression: 'serious',
        mood: 'sorrow',
        text: '那时候白雾刚从外海压过来，我准备独自出镇探路，笑他削的剑歪得像根烤糊的法棍。他却一本正经地把红绳系在我腕上，说——「等你把海雾赶跑了，咱们一起去栈桥边看一次真正的涨潮。」',
      },
      {
        id: 'sq4_b06',
        speakerId: null,
        speakerName: '旁白',
        mood: 'sorrow',
        text: '海风吹过栈桥木板缝隙，发出低沉的呜咽。凌巽垂下赤瞳，指腹轻轻摩挲过那道笨拙的爪印刻痕，声音比平时轻了几分。',
      },
      {
        id: 'sq4_b07',
        speakerId: 'lingxun',
        speakerName: '凌巽',
        speakerTitle: '巡境先锋 · 赤瞳守卫',
        expression: 'serious',
        mood: 'sorrow',
        text: '后来我赶回来时，他已经替整座镇子签下了第 404 号认知封存协议、接通了 104.2MHz 屏蔽回路，反倒逼着我发誓不许把真相告诉任何人。这七年，每回我在界外守到快撑不住，就摸一摸这截旧剑穗——提醒自己，篱笆里还有个傻瓜在等海风吹回来。',
      },
      {
        id: 'sq4_b08',
        speakerId: 'lingxun',
        speakerName: '凌巽',
        speakerTitle: '巡境先锋 · 赤瞳守卫',
        expression: 'neutral',
        mood: 'warm',
        text: '旧木头终究经不起七年海盐侵蚀，前天晚上裂了一道细缝。{player}，换作是你，这种早已挥不动的旧木剑，你会怎么处置？',
        choices: [
          {
            id: 'lingxun_repair',
            label: '「用桐油和金漆补好裂纹，等带东东来看海时亲手还给他瞧」',
            replySpeakerId: 'lingxun',
            replySpeakerName: '凌巽',
            replySpeakerTitle: '巡境先锋 · 赤瞳守卫',
            replyExpression: 'happy',
            replyText: '……嗯。以金补裂，倒挺衬那家伙总爱把苦差事笑成糖的性子。真到那天，我可得当面数落他当年刻的爪印少画了一根脚趾。',
          },
          {
            id: 'lingxun_together',
            label: '「你已经一个人守了七年，往后的巡境路让我和你一起走」',
            replySpeakerId: 'lingxun',
            replySpeakerName: '凌巽',
            replySpeakerTitle: '巡境先锋 · 赤瞳守卫',
            replyExpression: 'happy',
            replyText: '……好。很少有人敢直接站到我身侧接这句话。既然你开口了，{player}，以后海雾再起时，背后就交给你了。',
          },
        ],
      },
      {
        id: 'sq4_b09',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '凌巽从木剑尾端仔细解下那条系了七年的双股红穗，将其中一缕崭新编入的赤狐爪印木牌递到{player}掌心，动作郑重得仿佛在交付半枚军符。',
      },
      {
        id: 'sq4_b10',
        speakerId: 'lingxun',
        speakerName: '凌巽',
        speakerTitle: '巡境先锋 · 赤瞳守卫',
        expression: 'happy',
        mood: 'warm',
        text: '这枚复刻的爪印剑穗给你留着。真佩服你啊，{player}——七年来我用长刀劈不开的浓雾，偏偏被你用一张旧车票和满腔傻劲撕开了口子。',
      },
      {
        id: 'sq4_b11',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '远处的雾海灯塔缓缓扫过一道温暖的金光。栈桥孤灯下，两道被拉长的影子并肩映在潮湿的木板上，咸涩的海风里，第一次夹带着令人安心的暖意。',
      },
    ],
  },

  // =========================================================================
  // 5. 珊瑚珍珠岛 · 地区风物 — 《沉海七年的未寄海信》
  // =========================================================================
  {
    id: 'sq_coral_mochao_letter',
    regionId: 'coral',
    regionName: '珊瑚珍珠岛',
    category: 'regional',
    title: '沉海七年的未寄海信',
    subtitle: '珊瑚礁缝里打捞出的火漆漂流筒，与星潮号水手们的最后家书',
    leadSpeakerId: 'mochao',
    leadSpeakerName: '墨潮',
    backdrop: 'outer_coral.webp',
    synopsis:
      '海豚向导泡泡在翡翠环礁深处捞起一只防水铜筒，里面封存着七年前「星潮号」水手们未能寄出的家书。鹦鹉调饮师彩羽辨认出邮戳上的旧地址，众人陪虎鲸船长墨潮一同完成了迟到七年的寄信仪式。',
    keepsakeName: '星潮号火漆纪念信封',
    rewardCoins: 85,
    requiresNodeId: 'q03_6',
    beats: [
      {
        id: 'sq5_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '珊瑚珍珠岛 · 地区风物志',
        mood: 'mystery',
        text: '退潮后的翡翠环礁在阳光下折射出碎钻般的蓝绿光斑。海豚泡泡顶着一只沾满海藻与贝壳的密封黄铜筒跃出浅滩，溅起一串亮晶晶的水花。',
      },
      {
        id: 'sq5_b02',
        speakerId: 'paopao',
        speakerName: '泡泡',
        speakerTitle: '珊瑚珍珠岛 · 海豚向导',
        expression: 'surprised',
        coStarId: 'caiyu',
        coStarName: '彩羽',
        coStarExpression: 'surprised',
        mood: 'mystery',
        text: '{player}，彩羽姐姐，快来看我从七号珊瑚洞里捞出了什么！铜筒上面盖着双锚星纹火漆，好像是星潮号的信件邮筒！',
      },
      {
        id: 'sq5_b03',
        speakerId: 'caiyu',
        speakerName: '彩羽',
        speakerTitle: '珊瑚岛热带鹦鹉调饮师',
        expression: 'serious',
        coStarId: 'paopao',
        coStarName: '泡泡',
        coStarExpression: 'surprised',
        mood: 'mystery',
        text: '哎呀……这邮戳日期，正是七年前星潮号误入冥海浓雾的前一夜。快去请墨潮船长过来，这筒里怕是装着当年水手们托海流捎回岸上的家书！',
      },
      {
        id: 'sq5_b04',
        speakerId: null,
        speakerName: '旁白',
        mood: 'sorrow',
        text: '不久后，披着深蓝船长大衣的虎鲸墨潮大步走来。他接过黄铜筒，厚实的掌心微微一顿，拧开蜡封的那一刹那，七封叠得整整齐齐的蓝纹信纸静静滑落出来。',
      },
      {
        id: 'sq5_b05',
        speakerId: 'mochao',
        speakerName: '墨潮',
        speakerTitle: '星潮号 · 虎鲸船长',
        expression: 'serious',
        coStarId: 'caiyu',
        coStarName: '彩羽',
        coStarExpression: 'neutral',
        mood: 'sorrow',
        text: '……是阿健、老铜、还有大副的笔迹。那晚大雾压顶，指南针全疯了，我命令大家把最想对家人说的话封进防水邮筒抛进暖流——没想到，海流竟替我们把它藏在珊瑚岛底下足足七年。',
      },
      {
        id: 'sq5_b06',
        speakerId: 'paopao',
        speakerName: '泡泡',
        speakerTitle: '珊瑚珍珠岛 · 海豚向导',
        expression: 'neutral',
        coStarId: 'mochao',
        coStarName: '墨潮',
        coStarExpression: 'serious',
        mood: 'sorrow',
        text: '信纸一点都没湿呢……第一封写给海滨镇的阿妈，说「等这趟航程分了红，就给你买一把不漏风的红枫油纸伞」；第二封写给绒谷的面铺，说「欠的两碗叉烧面钱压在船舱枕头底下」。',
      },
      {
        id: 'sq5_b07',
        speakerId: 'caiyu',
        speakerName: '彩羽',
        speakerTitle: '珊瑚岛热带鹦鹉调饮师',
        expression: 'happy',
        coStarId: 'mochao',
        coStarName: '墨潮',
        coStarExpression: 'surprised',
        mood: 'warm',
        text: '船长，别发愣啦！血契都已经烧干净、雾海也重通航线了——现在把这七封信盖上今天的新邮戳寄出去，还不算晚！',
      },
      {
        id: 'sq5_b08',
        speakerId: 'mochao',
        speakerName: '墨潮',
        speakerTitle: '星潮号 · 虎鲸船长',
        expression: 'neutral',
        mood: 'warm',
        text: '……是啊，迟到七年的信，总好过永远沉在海底。{player}，最底下还有一张空白的火漆信笺，是我当年没来得及写完的船长附页。你觉得，最后该替大伙儿添上一句什么？',
        choices: [
          {
            id: 'mochao_home_safe',
            label: '「星潮号已破雾归航，欠下的面与油纸伞，我们亲自送上门」',
            replySpeakerId: 'mochao',
            replySpeakerName: '墨潮',
            replySpeakerTitle: '星潮号 · 虎鲸船长',
            replyExpression: 'happy',
            replyText: '痛快！！这才像星潮号船长落下的笔！明早涨潮我就鸣笛起锚，挨个港口把这些年的账和思念全数结清！',
          },
          {
            id: 'mochao_thank_sea',
            label: '「感谢大海妥善保管，让每一声牵挂都找到了回岸的路」',
            replySpeakerId: 'mochao',
            replySpeakerName: '墨潮',
            replySpeakerTitle: '星潮号 · 虎鲸船长',
            replyExpression: 'happy',
            replyText: '说得好。从前我恨透了这片困住我们的深蓝，如今倒要向它脱帽致敬——它毕竟把最重要的东西完好无损地还给了我们。',
          },
        ],
      },
      {
        id: 'sq5_b09',
        speakerId: 'caiyu',
        speakerName: '彩羽',
        speakerTitle: '珊瑚岛热带鹦鹉调饮师',
        expression: 'happy',
        coStarId: 'paopao',
        coStarName: '泡泡',
        coStarExpression: 'happy',
        mood: 'festival',
        text: '好嘞！我这就调三杯冰镇青椰苏打庆祝「星潮海邮重新开张」！泡泡，待会儿咱们一起把这捆盖了双火漆的信交给海滨的阿邮！',
      },
      {
        id: 'sq5_b10',
        speakerId: 'mochao',
        speakerName: '墨潮',
        speakerTitle: '星潮号 · 虎鲸船长',
        expression: 'happy',
        mood: 'warm',
        text: '这枚印着星潮双锚的纪念火漆信封，就作为头号见证礼赠予你，{player}。只要船还在海面上走，星潮号的甲板永远对你敞开。',
      },
      {
        id: 'sq5_b11',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '洁白的海鸥掠过浪尖，七封跨越七年时光的家书被细心系上麻绳。这一次，它们不再需要漂泊在漆黑的海底，而是乘着澄澈的日光驶向久候的岸边。',
      },
    ],
  },

  // =========================================================================
  // 6. 珊瑚珍珠岛 · 地区风物 — 《海龟老船匠的最后一只罗盘》（内嵌星盘罗盘解谜）
  // =========================================================================
  {
    id: 'sq_coral_qingke_compass',
    regionId: 'coral',
    regionName: '珊瑚珍珠岛',
    category: 'regional',
    title: '海龟老船匠的最后一只罗盘',
    subtitle: '旧海图室里的三环贝母星盘，与写给后来航海者的一生心血',
    leadSpeakerId: 'qingke',
    leadSpeakerName: '青壳',
    backdrop: 'inst_ship_chart_room.webp',
    synopsis:
      '造船六十载的海龟老船匠青壳决定封锯归隐，临行前却始终卡在最后一只「三环贝母袖珍罗盘」的偏磁校准上。在旧海图室的油灯光里，他请你一同拨正外、中、内三环星轨刻度。',
    keepsakeName: '青壳亲制贝母袖珍罗盘',
    rewardCoins: 95,
    requiresFinale: true,
    puzzleTriggerBeatIndex: 5,
    puzzle: {
      kind: 'compass_align',
      title: '贝母三环袖珍罗盘 · 磁偏归零校准',
      subtitle: '旋转外、中、内三层黄铜星环，对准青壳老船匠六十年测绘出的黄金归航方位',
      ringLabels: ['外环 · 季风航向', '中环 · 暖流刻度', '内环 · 珊瑚磁极'],
      targetSteps: [1, 4, 6],
      initialSteps: [5, 1, 2],
      bearingBadge: '归航基准：45° / 180° / 270°',
      hintText: '将外环拨至【东北 45°】、中环拨至【南 180°】、内环拨至【西 270°】即可咬合铜齿！',
      solvedMessage: '咔嗒三声脆响，三环贝母严丝合缝，磁针稳稳定住不再抖动！',
    },
    beats: [
      {
        id: 'sq6_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '珊瑚珍珠岛 · 匠心遗珍',
        mood: 'warm',
        text: '旧海图室的木案上铺满了泛黄的潮汐海图，松香与老桐油的味道沁人心脾。海龟老船匠青壳戴着厚厚的黄铜放大镜，正对着一只巴掌大的贝母罗盘轻轻摇头。',
      },
      {
        id: 'sq6_b02',
        speakerId: 'qingke',
        speakerName: '青壳',
        speakerTitle: '珊瑚船坞 · 海龟老船匠',
        expression: 'happy',
        mood: 'warm',
        text: '哦，是{player}来了呀。慢慢走，别踩到地上我刚刨下来的紫檀木花——老头子干了一辈子造船匠，今天总算要收官啦。',
      },
      {
        id: 'sq6_b03',
        speakerId: 'qingke',
        speakerName: '青壳',
        speakerTitle: '珊瑚船坞 · 海龟老船匠',
        expression: 'neutral',
        mood: 'mystery',
        text: '六十年前我学徒出师，给每艘下水的新船都配一只亲手磨的罗盘。如今眼神花喽，手里这只贝母三环盘，便是我此生最后一件作品——只是三层铜齿总差一丝丝咬合不上。',
      },
      {
        id: 'sq6_b04',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '油灯映照下，罗盘由细腻的珍珠母贝与暗金黄铜嵌合而成，外环刻着季风，中环刻着暖流，内环则是精密的珊瑚礁磁极刻度，宛如把整片南洋浓缩在了方寸之间。',
      },
      {
        id: 'sq6_b05',
        speakerId: 'qingke',
        speakerName: '青壳',
        speakerTitle: '珊瑚船坞 · 海龟老船匠',
        expression: 'serious',
        mood: 'mystery',
        text: '我查了大半宿航海日志，终于算清了六境联通后的最新磁偏角：外环季风指东北四十五度，中环暖流朝正南一百八十度，内环磁极锁正西二百七十度。{player}，年轻人手稳眼明，替老夫把这最后一道锁芯校上吧！',
      },
      {
        id: 'sq6_b06',
        speakerId: null,
        speakerName: '旁白',
        mood: 'mystery',
        text: '{player}双手捧起微温的贝母罗盘，指腹贴上三层细密的黄铜滚花齿圈。随着每一次轻转，盘芯里传来古老怀表般清越的「嗒、嗒」声——',
      },
      {
        id: 'sq6_b07',
        speakerId: 'qingke',
        speakerName: '青壳',
        speakerTitle: '珊瑚船坞 · 海龟老船匠',
        expression: 'surprised',
        mood: 'festival',
        text: '好！好极了！听见那声「咔嗒」了吗？三层铜齿严丝合缝，磁针半点多余的晃动都没有——比我三十岁那年校得还要俊俏！',
      },
      {
        id: 'sq6_b08',
        speakerId: 'qingke',
        speakerName: '青壳',
        speakerTitle: '珊瑚船坞 · 海龟老船匠',
        expression: 'happy',
        mood: 'warm',
        text: '呵呵，看来老天爷也觉得，最后一只罗盘不该锁在我的旧木箱里吃灰，而该交给真正把全境海路重新连成一线的人。{player}，你说罗盘最紧要的本事是什么？',
        choices: [
          {
            id: 'qingke_point_home',
            label: '「不是只指北方，而是让远行的人永远找得到回家的路」',
            replySpeakerId: 'qingke',
            replySpeakerName: '青壳',
            replySpeakerTitle: '珊瑚船坞 · 海龟老船匠',
            replyExpression: 'happy',
            replyText: '妙啊！老夫活了一百多岁，最爱听的就是这句实在话。船能开出去叫本事，能平平安安载着大家归港，才叫圆满！',
          },
          {
            id: 'qingke_courage',
            label: '「在白雾遮天的时候，依然替船员守住心里的那点笃定」',
            replySpeakerId: 'qingke',
            replySpeakerName: '青壳',
            replySpeakerTitle: '珊瑚船坞 · 海龟老船匠',
            replyExpression: 'happy',
            replyText: '说到了点子上！再凶的暗礁也怕心里不慌的水手。这只罗盘跟了你，算是碰见最懂它的知音了。',
          },
        ],
      },
      {
        id: 'sq6_b09',
        speakerId: 'qingke',
        speakerName: '青壳',
        speakerTitle: '珊瑚船坞 · 海龟老船匠',
        expression: 'happy',
        mood: 'warm',
        text: '来，收好这只「青壳亲制贝母袖珍罗盘」。对了，回绒谷见着老木那只老河狸，顺便告诉他——当年他赢走的那壶珊瑚椰酒，等我歇完腰，迟早坐火车去讨回来！',
      },
      {
        id: 'sq6_b10',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '老船匠摘下黄铜放大镜，慢悠悠合上了六十年的造船手记。窗外涛声舒缓，海图室里的油灯静静燃着，照亮了掌心中流转着虹彩微光的贝母罗盘。',
      },
    ],
  },

  // =========================================================================
  // 7. 赤枫古镇 · 地区风物 — 《二十四骨红枫伞的百年旧约》（内嵌九宫点灯解谜）
  // =========================================================================
  {
    id: 'sq_maple_umbrella_vow',
    regionId: 'maple',
    regionName: '赤枫古镇',
    category: 'regional',
    title: '二十四骨红枫伞的百年旧约',
    subtitle: '伞坊桐油香里的最后一道暗纹，与九宫烘漆灯阵下的无声守护',
    leadSpeakerId: 'feiying',
    leadSpeakerName: '绯樱',
    backdrop: 'inst_maple_umbrella_workshop.webp',
    synopsis:
      '百年伞坊「赤枫堂」正要完成第二十四柄镇社油纸伞的最后一道桐油烘漆，却因九宫暖灯阵明暗失衡而迟迟无法显影。赤狐巫女绯樱与沉默的浣熊伞匠油纸君联手，揭开了伞骨里藏了百年的守望旧约。',
    keepsakeName: '绯枫竹骨迷你油纸伞',
    rewardCoins: 95,
    requiresFinale: true,
    puzzleTriggerBeatIndex: 5,
    puzzle: {
      kind: 'lantern_lights_out',
      title: '伞坊九宫烘漆灯阵 · 全明显纹',
      subtitle: '调整九宫格红灯明暗，使九盏烘漆暖灯同时点亮，让二十四骨竹芯里的星枫暗纹彻底显现',
      initialGrid: [false, false, false, true, true, true, false, false, false],
      hintText: '依次轻点【第一行正中】与【第三行正中】两盏红灯即可九宫全明！',
      solvedMessage: '九盏绯红暖灯轰然齐明，油纸伞面浮现出细密温润的金色星枫纹路！',
    },
    beats: [
      {
        id: 'sq7_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '赤枫古镇 · 匠魂旧约',
        mood: 'mystery',
        text: '推开赤枫伞坊的格子木门，清冽的竹青味与熟桐油香立刻将人包围。屋梁下悬着数十柄朱红油纸伞，唯独正中央竹架上那柄二十四骨大伞仍半合着，像在等待某个迟来的节气。',
      },
      {
        id: 'sq7_b02',
        speakerId: 'feiying',
        speakerName: '绯樱',
        speakerTitle: '赤枫神社 · 赤狐巫女',
        expression: 'happy',
        coStarId: 'youzhijun',
        coStarName: '油纸君',
        coStarExpression: 'neutral',
        mood: 'warm',
        text: '你来得正好，{player}。百年前赤枫古镇立社时，初代巫女与伞坊先祖立下旧约：每逢大雾散尽、六境重明之岁，便要新制一柄二十四骨绯枫伞，替远归的旅人挡去夜露。',
      },
      {
        id: 'sq7_b03',
        speakerId: 'youzhijun',
        speakerName: '油纸君',
        speakerTitle: '赤枫伞坊 · 浣熊纸伞匠',
        expression: 'serious',
        coStarId: 'feiying',
        coStarName: '绯樱',
        coStarExpression: 'neutral',
        mood: 'mystery',
        text: '……竹骨已削，桑皮纸已裱，二十四根青竹内侧也刻齐了归航星纹。只差最后一道「九宫暖灯烘漆」，火候若有一盏偏暗，桐油便锁不住金粉。',
      },
      {
        id: 'sq7_b04',
        speakerId: 'feiying',
        speakerName: '绯樱',
        speakerTitle: '赤枫神社 · 赤狐巫女',
        expression: 'neutral',
        coStarId: 'youzhijun',
        coStarName: '油纸君',
        coStarExpression: 'serious',
        mood: 'warm',
        text: '油纸君嘴上不说，其实为了这柄伞，他连着七年都在挑最韧的霜后毛竹——嘴上说「雾没散就不封顶」，却一天也没舍得把竹胚撤下架子。',
      },
      {
        id: 'sq7_b05',
        speakerId: 'youzhijun',
        speakerName: '油纸君',
        speakerTitle: '赤枫伞坊 · 浣熊纸伞匠',
        expression: 'neutral',
        mood: 'mystery',
        text: '……好竹要等好天，好伞要等能走夜路的人。烘漆阵的开关连着九宫风道，牵一发而动四邻。{player}，你在神社破过无影灯阵，这最后一步，请由你替它点亮吧。',
      },
      {
        id: 'sq7_b06',
        speakerId: null,
        speakerName: '旁白',
        mood: 'mystery',
        text: '九宫红灯架上，唯有中排三盏静静亮着暖光，上下六盏仍沉在暗影里。随着{player}抬手触碰竹制灯钮，暖流开始在古旧的灯格间缓缓流转——',
      },
      {
        id: 'sq7_b07',
        speakerId: 'feiying',
        speakerName: '绯樱',
        speakerTitle: '赤枫神社 · 赤狐巫女',
        expression: 'surprised',
        coStarId: 'youzhijun',
        coStarName: '油纸君',
        coStarExpression: 'happy',
        mood: 'festival',
        text: '哇……快看伞面！九灯齐明的瞬间，藏在桑皮纸夹层里的二十四道金枫星纹全都透出来了，宛如把一整片秋夜星河撑在了头顶！',
      },
      {
        id: 'sq7_b08',
        speakerId: 'youzhijun',
        speakerName: '油纸君',
        speakerTitle: '赤枫伞坊 · 浣熊纸伞匠',
        expression: 'happy',
        mood: 'warm',
        text: '……成了。百年旧约，至此圆满。{player}，按照伞坊古礼，成伞之日需由点灯之人替它取一个寄语——你希望这柄伞守住什么？',
        choices: [
          {
            id: 'umbrella_rain_shelter',
            label: '「愿每个冒雨赶路的人，抬头时都有一檐暖红替他遮风」',
            replySpeakerId: 'youzhijun',
            replySpeakerName: '油纸君',
            replySpeakerTitle: '赤枫伞坊 · 浣熊纸伞匠',
            replyExpression: 'happy',
            replyText: '……极好。制伞之人一生所求，不过是让人淋不到冷雨。我这就把这句话细细题在伞柄内侧。',
          },
          {
            id: 'umbrella_reunion',
            label: '「愿散落各处的故友，总能在同一片晴朗的红枫下重逢」',
            replySpeakerId: 'feiying',
            replySpeakerName: '绯樱',
            replySpeakerTitle: '赤枫神社 · 赤狐巫女',
            replyExpression: 'happy',
            replyText: '真温柔的寄语呀……听见这句，连我耳畔的神社铜铃都欢喜得轻响了一声呢。',
          },
        ],
      },
      {
        id: 'sq7_b09',
        speakerId: 'youzhijun',
        speakerName: '油纸君',
        speakerTitle: '赤枫伞坊 · 浣熊纸伞匠',
        expression: 'happy',
        coStarId: 'feiying',
        coStarName: '绯樱',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '这是用同批霜竹边角削成的「绯枫竹骨迷你油纸伞」，虽小，却同样有二十四根细骨。拿去挂在窗边吧，晴天赏红，雨天听风。',
      },
      {
        id: 'sq7_b10',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '夕阳斜斜照进伞坊，朱红伞面上的金枫暗纹熠熠生辉。百年旧约并未老去，只是在今夜换了一双温柔的手继续撑起。',
      },
    ],
  },

  // =========================================================================
  // 8. 赤枫古镇 · 伙伴羁绊 — 《鲷鱼烧尊严辩论赛》
  // =========================================================================
  {
    id: 'sq_maple_taiyaki_contest',
    regionId: 'maple',
    regionName: '赤枫古镇',
    category: 'friend',
    requiresNodeId: 'q04_6',
    title: '鲷鱼烧尊严辩论赛',
    subtitle: '从头咬起还是从尾开吃？一场轰动赤枫茶寮的世纪甜品大辩论',
    leadSpeakerId: 'tuanziwan',
    leadSpeakerName: '团子丸',
    backdrop: 'inst_maple_teahouse.webp',
    synopsis:
      '赤枫古镇刚恢复太平，茶寮里就爆发了一场事关美食尊严的「世纪大辩论」——元气吃货脆脆鲨与柴犬鲷鱼烧师傅团子丸各执一词，非要拉着你充当最高裁判，裁定鲷鱼烧到底该从哪一头下嘴！',
    keepsakeName: '赤枫金星美食品鉴徽章',
    rewardCoins: 75,
    beats: [
      {
        id: 'sq8_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '赤枫古镇 · 烟火日常',
        mood: 'festival',
        text: '焦香四溢的赤枫茶寮里，一盘刚出炉、冒着滚烫白气的金黄红豆鲷鱼烧正稳稳端在矮木桌中央。然而桌边气氛却剑拔弩张，宛如即将开庭的世纪大审。',
      },
      {
        id: 'sq8_b02',
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        speakerTitle: '冒险搭档 · 元气深蓝小狐狸',
        expression: 'serious',
        coStarId: 'tuanziwan',
        coStarName: '团子丸',
        coStarExpression: 'serious',
        mood: 'festival',
        text: '休想说服我，团子丸大叔！吃鲷鱼烧当然必须「从头一口闷」啊！鱼头里塞着最饱满滚烫的蜜红豆沙，第一口就冲进甜蜜巅峰，这才是勇者对待甜品的最高敬意！',
      },
      {
        id: 'sq8_b03',
        speakerId: 'tuanziwan',
        speakerName: '团子丸',
        speakerTitle: '赤枫古巷 · 柴犬鲷鱼烧师傅',
        expression: 'serious',
        coStarId: 'cuicuisha',
        coStarName: '脆脆鲨',
        coStarExpression: 'serious',
        mood: 'festival',
        text: '汪！年轻人就是毛躁！老夫烤了一辈子鲷鱼烧，岂能容你这么糟蹋火候？必须「从脆鱼尾慢慢啃起」！先品麦香焦壳，再步步逼近热红豆馅，那叫先抑后扬、渐入佳境！',
      },
      {
        id: 'sq8_b04',
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        speakerTitle: '冒险搭档 · 元气深蓝小狐狸',
        expression: 'surprised',
        coStarId: 'tuanziwan',
        coStarName: '团子丸',
        coStarExpression: 'serious',
        mood: 'warm',
        text: '才怪呢！要是从尾巴开始嚼，吃到一半被外头飘过的落叶分了神，回头鱼头里的豆沙都凉成红豆泥砖块了！{player}，快评评理，你站哪一派？！',
      },
      {
        id: 'sq8_b05',
        speakerId: 'tuanziwan',
        speakerName: '团子丸',
        speakerTitle: '赤枫古巷 · 柴犬鲷鱼烧师傅',
        expression: 'happy',
        coStarId: 'cuicuisha',
        coStarName: '脆脆鲨',
        coStarExpression: 'surprised',
        mood: 'warm',
        text: '哼哼，说得对，让见多识广的{player}来做最高裁判！来，先尝一只老夫新调的「红枫栗子双馅版」，酥皮烤得薄如蝉翼，连鱼鳍边边都挂着焦糖脆边！',
      },
      {
        id: 'sq8_b06',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '两双炯炯有神的眼睛死死盯着{player}手里的鲷鱼烧——脆脆鲨攥着小拳头跃跃欲试，团子丸则端着抹茶碗老神在在，茶寮里的风铃似乎都屏住了呼吸。',
      },
      {
        id: 'sq8_b07',
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        speakerTitle: '冒险搭档 · 元气深蓝小狐狸',
        expression: 'serious',
        coStarId: 'tuanziwan',
        coStarName: '团子丸',
        coStarExpression: 'serious',
        mood: 'festival',
        text: '事关赤枫古镇未来一百年的甜品食礼！{player}，请庄严宣判你的第一口落点！',
        choices: [
          {
            id: 'taiyaki_head',
            label: '「支持头派！趁最烫的时候一口咬住红豆核心才叫痛快！」',
            replySpeakerId: 'cuicuisha',
            replySpeakerName: '脆脆鲨',
            replySpeakerTitle: '冒险搭档 · 元气深蓝小狐狸',
            replyExpression: 'happy',
            replyText: '耶！！英雄所见略同！！听见了吗团子丸大叔，正义属于热乎乎的满口红豆沙！不过……呼呼呼好烫好烫，快给我倒杯凉抹茶！',
          },
          {
            id: 'taiyaki_tail',
            label: '「支持尾派！咔嚓咔嚓嚼着焦脆鱼尾慢慢推进最有仪式感！」',
            replySpeakerId: 'tuanziwan',
            replySpeakerName: '团子丸',
            replySpeakerTitle: '赤枫古巷 · 柴犬鲷鱼烧师傅',
            replyExpression: 'happy',
            replyText: '哈哈哈！果然是懂茶配点心的雅士！先听一声脆响，再尝满腹甘甜，连茶香都跟着立体起来啦！',
          },
          {
            id: 'taiyaki_split',
            label: '「直接从中间掰成两半，鱼头给脆脆鲨、鱼尾配大叔的抹茶！」',
            replySpeakerId: 'tuanziwan',
            replySpeakerName: '团子丸',
            replySpeakerTitle: '赤枫古巷 · 柴犬鲷鱼烧师傅',
            replyExpression: 'surprised',
            replyText: '唔……从鱼肚一分为二，两边互不耽误，还能一人尝一半热气？高！实在高！老夫输得心服口服！',
          },
        ],
      },
      {
        id: 'sq8_b08',
        speakerId: 'tuanziwan',
        speakerName: '团子丸',
        speakerTitle: '赤枫古巷 · 柴犬鲷鱼烧师傅',
        expression: 'happy',
        coStarId: 'cuicuisha',
        coStarName: '脆脆鲨',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '哈哈，其实老头子哪真在乎你们从哪头吃哟。前些年街上冷清得连烤炉都积灰，如今能听见你们在茶寮里为了一只鲷鱼烧吵得热火朝天，比什么都叫人开心！',
      },
      {
        id: 'sq8_b09',
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        speakerTitle: '冒险搭档 · 元气深蓝小狐狸',
        expression: 'happy',
        coStarId: 'tuanziwan',
        coStarName: '团子丸',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '嘿嘿，那大叔你再多烤六只吧！两只带给东东，两只给溟溯配宵夜，剩下两只嘛——我跟{player}回程路上边走边当宵夜！',
      },
      {
        id: 'sq8_b10',
        speakerId: 'tuanziwan',
        speakerName: '团子丸',
        speakerTitle: '赤枫古巷 · 柴犬鲷鱼烧师傅',
        expression: 'happy',
        mood: 'festival',
        text: '好嘞！这枚「赤枫金星美食品鉴徽章」挂在胸口，以后来老夫摊子买鲷鱼烧，一律免费多加一勺特制赤枫栗子泥！',
      },
      {
        id: 'sq8_b11',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '铁烤模再次合拢，滋滋作响的甜香顺着纸窗飘向红枫长街。这场没有输家的世纪大辩论，最终以满屋笑声和三杯续满的热抹茶圆满落幕。',
      },
    ],
  },

  // =========================================================================
  // 9. 极光雪松镇 · 地区风物 — 《星光冰湖三连跳特训》
  // =========================================================================
  {
    id: 'sq_aurora_penguin_spin',
    regionId: 'aurora',
    regionName: '极光雪松镇',
    category: 'regional',
    requiresNodeId: 'q05_6',
    title: '星光冰湖三连跳特训',
    subtitle: '绚烂极光下的银冰华尔兹，与圆滚滚教练最热血的零度花滑课',
    leadSpeakerId: 'yuangungun',
    leadSpeakerName: '圆滚滚',
    backdrop: 'outer_aurora.webp',
    synopsis:
      '暴雪停歇后的星光冰湖清澈如镜。戴着条纹冷帽的企鹅滑冰教练圆滚滚雄心勃勃，发誓要在极光最亮的一晚教你练成招牌「极光三连旋转跳」，雪狐霜糖则端着热可可在湖畔当起了啦啦队长。',
    keepsakeName: '圆滚滚的亮银滑冰哨',
    rewardCoins: 85,
    beats: [
      {
        id: 'sq9_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '极光雪松镇 · 冰湖欢歌',
        mood: 'festival',
        text: '翠绿与靛紫交织的极光在雪松树梢轻盈摆尾，把整片星光冰湖映成一面流光溢彩的天然舞池。清脆的哨声「哔——」地划破夜空，一只戴着条纹毛线帽的圆润企鹅正以极其丝滑的弧线贴冰滑来。',
      },
      {
        id: 'sq9_b02',
        speakerId: 'yuangungun',
        speakerName: '圆滚滚',
        speakerTitle: '星光冰湖 · 企鹅滑冰教练',
        expression: 'happy',
        coStarId: 'shuangtang',
        coStarName: '霜糖',
        coStarExpression: 'happy',
        mood: 'festival',
        text: '哔哔——集合！{player}，极光这么给面子，冰面硬度更是十年一遇的完美镜面！今晚正是开启「星光冰湖三连跳魔鬼特训」的绝佳良机！',
      },
      {
        id: 'sq9_b03',
        speakerId: 'shuangtang',
        speakerName: '霜糖',
        speakerTitle: '极光雪松镇 · 雪狐热可可店主',
        expression: 'happy',
        coStarId: 'yuangungun',
        coStarName: '圆滚滚',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '哈哈，别听教练把名字起得那么吓人，{player}。我已经在湖岸边备好了加厚雪垫和一大壶棉花糖热可可——就算摔成雪球，爬起来也有热饮压惊！',
      },
      {
        id: 'sq9_b04',
        speakerId: 'yuangungun',
        speakerName: '圆滚滚',
        speakerTitle: '星光冰湖 · 企鹅滑冰教练',
        expression: 'serious',
        mood: 'action',
        text: '咳咳，注意听讲！所谓三连跳，秘诀全在八个字：「重心压低、双臂收紧、相信冰刃、听风起跳！」看好本教练的示范动作——极光螺旋冲刺！',
      },
      {
        id: 'sq9_b05',
        speakerId: null,
        speakerName: '旁白',
        mood: 'festival',
        text: '圆滚滚双翅一拢，像一枚充满干劲的黑白小陀螺冲入湖心，冰刃在镜面上划出三道闪耀着极光倒影的优美弧线——紧接着在收尾定格时微微一滑，顺势肚皮朝下丝滑滑出五米远，稳稳停在雪堆前。',
      },
      {
        id: 'sq9_b06',
        speakerId: 'yuangungun',
        speakerName: '圆滚滚',
        speakerTitle: '星光冰湖 · 企鹅滑冰教练',
        expression: 'surprised',
        coStarId: 'shuangtang',
        coStarName: '霜糖',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '咳、咳咳！刚才最后那段肚皮滑行叫做「企鹅流应急卸力式」，是专门展示给你们看的安全缓冲姿势！绝不是踩到冰渣打滑！',
      },
      {
        id: 'sq9_b07',
        speakerId: 'shuangtang',
        speakerName: '霜糖',
        speakerTitle: '极光雪松镇 · 雪狐热可可店主',
        expression: 'happy',
        coStarId: 'yuangungun',
        coStarName: '圆滚滚',
        coStarExpression: 'surprised',
        mood: 'warm',
        text: '噗嗤……好啦好啦，我给圆滚滚教练打十分！现在轮到{player}上场啦——系紧冰鞋鞋带，准备用什么风格完成极光首秀呢？',
        choices: [
          {
            id: 'skate_spin_triple',
            label: '「全力加速！沿着极光倒影挑战标准三连旋转跳！」',
            replySpeakerId: 'yuangungun',
            replySpeakerName: '圆滚滚',
            replySpeakerTitle: '星光冰湖 · 企鹅滑冰教练',
            replyExpression: 'surprised',
            replyText: '哔——漂亮！！收臂干脆、落冰连半点碎雪都没溅歪！天哪，本教练教滑冰十年，头一回碰见当晚就出师的天才弟子！',
          },
          {
            id: 'skate_penguin_slide',
            label: '「先优雅旋转一圈，再致敬教练来一记豪华肚皮滑行！」',
            replySpeakerId: 'yuangungun',
            replySpeakerName: '圆滚滚',
            replySpeakerTitle: '星光冰湖 · 企鹅滑冰教练',
            replyExpression: 'happy',
            replyText: '哇哈哈哈！太有眼光了！艺术分满分、节目效果满分！霜糖快看，企鹅流滑行终于后继有人啦！',
          },
        ],
      },
      {
        id: 'sq9_b08',
        speakerId: null,
        speakerName: '旁白',
        mood: 'festival',
        text: '冰刃切开清脆的冰面，碎雪在彩带般的极光下扬起漫天星尘。湖畔传来霜糖清脆的掌声与银铃般的笑声，连冰层深处似乎也随着轻快的节拍泛起温柔回响。',
      },
      {
        id: 'sq9_b09',
        speakerId: 'shuangtang',
        speakerName: '霜糖',
        speakerTitle: '极光雪松镇 · 雪狐热可可店主',
        expression: 'happy',
        coStarId: 'yuangungun',
        coStarName: '圆滚滚',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '辛苦啦，两位冰上明星！快捧一杯刚出炉的热可可暖暖手——你看，雪停了之后，整座极光雪松镇终于又像童话书里那样闪闪发亮了。',
      },
      {
        id: 'sq9_b10',
        speakerId: 'yuangungun',
        speakerName: '圆滚滚',
        speakerTitle: '星光冰湖 · 企鹅滑冰教练',
        expression: 'happy',
        mood: 'warm',
        text: '正式授予你「星光冰湖荣誉特训生」称号！这枚「圆滚滚的亮银滑冰哨」送给你——下次带东东和脆脆鲨一起来玩时，吹一声哨，湖心最好的冰道随时替你们留着！',
      },
    ],
  },

  // =========================================================================
  // 10. 极光雪松镇 · 伙伴羁绊 — 《冰蓝霜羽的秘密航路》
  // =========================================================================
  {
    id: 'sq_aurora_xiaoyu_feather',
    regionId: 'aurora',
    regionName: '极光雪松镇',
    category: 'friend',
    title: '冰蓝霜羽的秘密航路',
    subtitle: '雪松钟楼上的七年刻痕，与霜翼龙狼独自飞越两千五百夜的无声守望',
    leadSpeakerId: 'xiaoyu',
    leadSpeakerName: '萧羽',
    backdrop: 'outer_aurora.webp',
    synopsis:
      '北极熊守望冰岩在清扫祈愿钟楼顶层时，无意间带你看见了铜钟梁柱上密密麻麻的划痕——那是七年来，霜翼龙狼萧羽每逢深夜独自往返极光雪镇与福瑞绒谷、寻找解锚之法时留下的航程记号。',
    keepsakeName: '霜翼极光纪念羽',
    rewardCoins: 100,
    requiresNodeId: 'q05_6',
    beats: [
      {
        id: 'sq10_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '伙伴羁绊 · 萧羽篇',
        mood: 'mystery',
        text: '深冬的祈愿钟楼在极光映照下静谧如画。北极熊冰岩提着黄铜暖灯走上塔台，顺着灯影指了指高大松木柱的背风面——那里整齐刻着一排排细小的羽形短痕，密密麻麻，绵延了整整七层。',
      },
      {
        id: 'sq10_b02',
        speakerId: 'bingyan',
        speakerName: '冰岩',
        speakerTitle: '雪松祈愿钟楼 · 北极熊守望',
        expression: 'neutral',
        coStarId: 'xiaoyu',
        coStarName: '萧羽',
        coStarExpression: 'surprised',
        mood: 'sorrow',
        text: '前几天暴雪太大，我上梁检查避雷铜链才发现这些刻痕。一数竟有两千五百多道——恰好是七年前静默夜至今的每一个夜晚。萧羽，这些……全是你飞回来歇脚时刻的吧？',
      },
      {
        id: 'sq10_b03',
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        speakerTitle: '霜翼龙狼 · 守星旅者',
        expression: 'surprised',
        coStarId: 'bingyan',
        coStarName: '冰岩',
        coStarExpression: 'neutral',
        mood: 'sorrow',
        text: '……被冰岩叔发现了啊。明明特意挑在背风的梁柱后面刻的，看来还是没藏够深。',
      },
      {
        id: 'sq10_b04',
        speakerId: null,
        speakerName: '旁白',
        mood: 'sorrow',
        text: '夜风拂过萧羽肩头的冰蓝羽梢，细碎的雪粒在灯光下熠熠生辉。他抬手轻轻抚过最底下那道已经有些发浅的刻痕，眼眸安静得像高空中的星尘。',
      },
      {
        id: 'sq10_b05',
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        speakerTitle: '霜翼龙狼 · 守星旅者',
        expression: 'neutral',
        mood: 'sorrow',
        text: '七年前浓雾切断铁道后，地面无路可走，唯有高空云层之上还留着一条避开 104.2MHz 屏蔽回路干扰的狭窄气流。每隔几夜，我都会趁着夜色飞去福瑞绒谷上空绕一圈，听一听小屋屋檐下的风铃是不是还在跳动。',
      },
      {
        id: 'sq10_b06',
        speakerId: 'bingyan',
        speakerName: '冰岩',
        speakerTitle: '雪松祈愿钟楼 · 北极熊守望',
        expression: 'serious',
        coStarId: 'xiaoyu',
        coStarName: '萧羽',
        coStarExpression: 'neutral',
        mood: 'sorrow',
        text: '傻孩子，零下三十度的平流层逆风割得翅膀都在流血，你竟一声不吭飞了七年……难怪每回清晨我在雪地里总能捡到半片结着冰碴的蓝羽毛。',
      },
      {
        id: 'sq10_b07',
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        speakerTitle: '霜翼龙狼 · 守星旅者',
        expression: 'happy',
        coStarId: 'bingyan',
        coStarName: '冰岩',
        coStarExpression: 'neutral',
        mood: 'warm',
        text: '其实不算苦。只要远远看见绒谷窗前亮着灯、看见东东还在院子里给花浇水，我就知道自己还没迟到——一定还来得及找到不用牺牲任何人的解锚办法。',
      },
      {
        id: 'sq10_b08',
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        speakerTitle: '霜翼龙狼 · 守星旅者',
        expression: 'neutral',
        mood: 'warm',
        text: '直到你的 404 节拍穿透云层那天，我在高空听见了七年来第一声清亮完整的合弦。{player}，这条秘密航路终于完成了使命——往后这些刻痕，你觉得该怎么收尾？',
        choices: [
          {
            id: 'xiaoyu_rest_wings',
            label: '「以后别再独自顶着风雪飞了，换我们坐星轨列车来接你」',
            replySpeakerId: 'xiaoyu',
            replySpeakerName: '萧羽',
            replySpeakerTitle: '霜翼龙狼 · 守星旅者',
            replyExpression: 'happy',
            replyText: '……嗯，听起来比逆着暴风雪拍翅膀舒服多了。那下次列车进站时，记得帮我留一个靠窗、能看见极光和星星的座位。',
          },
          {
            id: 'xiaoyu_new_mark',
            label: '「在最上面刻一颗星星吧，纪念这七年没有白费的每一次起飞」',
            replySpeakerId: 'xiaoyu',
            replySpeakerName: '萧羽',
            replySpeakerTitle: '霜翼龙狼 · 守星旅者',
            replyExpression: 'happy',
            replyText: '真好。两千五百多个孤单的夜晚，因为最后这颗星，全都有了最温柔的落款。',
          },
        ],
      },
      {
        id: 'sq10_b09',
        speakerId: 'bingyan',
        speakerName: '冰岩',
        speakerTitle: '雪松祈愿钟楼 · 北极熊守望',
        expression: 'happy',
        coStarId: 'xiaoyu',
        coStarName: '萧羽',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '哈哈，说得好！今晚我替你们敲响三声暖钟——不是为了驱散暴风雪，是为了庆祝咱们的守星旅者，终于可以安安心心降落在温暖的人间啦。',
      },
      {
        id: 'sq10_b10',
        speakerId: 'xiaoyu',
        speakerName: '萧羽',
        speakerTitle: '霜翼龙狼 · 守星旅者',
        expression: 'happy',
        mood: 'warm',
        text: '这枚褪下极光霜华的「霜翼极光纪念羽」送给你，{player}。无论以后你走到多远的天空下，只要风过羽梢，我都听得见你的呼唤。',
      },
      {
        id: 'sq10_b11',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '厚重而温柔的铜钟声在雪岭间缓缓荡开。冰蓝色的霜羽在掌心泛起细腻星光，映照着梁柱顶端那颗崭新刻下的五角星。',
      },
    ],
  },

  // =========================================================================
  // 11. 404 星海动物园 · 地区风物 — 《404 档案室的第零号馆藏》（内嵌示波器解谜）
  // =========================================================================
  {
    id: 'sq_zoo_archive_cat',
    regionId: 'zoo_finale',
    regionName: '404 星海动物园',
    category: 'regional',
    title: '404 档案室的第零号馆藏',
    subtitle: '尘封在矛盾守则最深处的「000 号」母带，与全镇跑调却滚烫的建镇大合唱',
    leadSpeakerId: 'yexiao',
    leadSpeakerName: '夜鸮',
    backdrop: 'inst_zoo_staff_archive.webp',
    synopsis:
      '清理 404 星海动物园的馆藏档案室时，猫头鹰馆长夜鸮与频谱学者崔铭哲在铁柜夹层里发现了一盘标号「000」的绝密磁带。原以为藏着惊天危机，调频解码后竟响起了令全场笑中带泪的建镇纪念日大合唱！',
    keepsakeName: '第零号建镇星轨磁带',
    rewardCoins: 110,
    requiresNodeId: 'q06_3',
    puzzleTriggerBeatIndex: 5,
    puzzle: {
      kind: 'oscilloscope_tune',
      title: '404 档案室母带 · 第零号声纹还原',
      subtitle: '调节老式星轨示波器的主频、相位与振幅，消去七年磁粉杂音，还原第零号馆藏磁带原声',
      frequencyLabel: 'ARCHIVE-000 · 40.4kHz 母带通道',
      targetFreq: 4,
      targetPhase: 5,
      targetAmp: 4,
      hintText: '将主频刻度调至 4、相位偏移调至 5、振幅增益调至 4，即可锁住建镇母带清澈原声。',
      solvedMessage: '沙沙杂音骤然消散，温暖欢快的木吉他与全镇七嘴八舌的合唱声瞬间灌满了档案室！',
    },
    beats: [
      {
        id: 'sq11_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '404 星海动物园 · 馆藏秘闻',
        mood: 'mystery',
        text: '档案室里成排的旧铁柜如今已不再散发阴冷的白雾。猫头鹰馆长夜鸮推了推圆框老花镜，小心翼翼地从最底层的暗格里捧出一只贴着红色封条的铝制磁带盒。',
      },
      {
        id: 'sq11_b02',
        speakerId: 'yexiao',
        speakerName: '夜鸮',
        speakerTitle: '404 星海动物园 · 猫头鹰馆长',
        expression: 'serious',
        coStarId: 'rf_cui',
        coStarName: '崔铭哲',
        coStarExpression: 'surprised',
        mood: 'mystery',
        text: '奇怪……本馆所有档案均从 001 号编起，可这盘藏在暗格最深处的母带，封签上却用金墨写着「第零号馆藏 · 非全员齐聚不得启封」。',
      },
      {
        id: 'sq11_b03',
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        speakerTitle: 'RF 魔导屋馆长 · 频谱学者',
        expression: 'surprised',
        coStarId: 'yexiao',
        coStarName: '夜鸮',
        coStarExpression: 'serious',
        mood: 'mystery',
        text: '哦豁？连我的频谱库里都没收录过 000 号！别急，我正好把便携式频谱示波器带在包里——难不成里面录着比「十月十四日停机事故」更早的建镇原始档案？',
      },
      {
        id: 'sq11_b04',
        speakerId: null,
        speakerName: '旁白',
        mood: 'tension',
        text: '磁带卡入老式放音机，转轴缓缓旋转，扬声器里先爆出一阵刺耳的电流啸叫，夹杂着隐隐约约的笑闹与拍手声，却被厚重的磁偏噪声严严实实盖住。',
      },
      {
        id: 'sq11_b05',
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        speakerTitle: 'RF 魔导屋馆长 · 频谱学者',
        expression: 'serious',
        coStarId: 'yexiao',
        coStarName: '夜鸮',
        coStarExpression: 'neutral',
        mood: 'mystery',
        text: '磁头年代太久，波形漂移得很厉害！{player}，快帮我把示波器调到最稳的声纹同步点，咱们倒要听听这「第零号最高机密」到底录了什么！',
      },
      {
        id: 'sq11_b06',
        speakerId: null,
        speakerName: '旁白',
        mood: 'mystery',
        text: '翠绿色的示波器萤幕亮起，两条跳跃的声波曲线在暗室里交错起伏。随着三枚黄铜旋钮缓缓转动，尘封多年的真实声纹逐渐露出轮廓——',
      },
      {
        id: 'sq11_b07',
        speakerId: null,
        speakerName: '旁白',
        mood: 'festival',
        text: '「预备——三、二、一！祝福瑞小镇建镇快乐！」「喂，脆脆鲨你抢拍啦！」「拉面老板的汤勺敲得比锣还响！」「溟溯你别躲在麦克风后面不张嘴呀！」「哈哈哈哈重录重录——」',
      },
      {
        id: 'sq11_b08',
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        speakerTitle: 'RF 魔导屋馆长 · 频谱学者',
        expression: 'surprised',
        coStarId: 'yexiao',
        coStarName: '夜鸮',
        coStarExpression: 'happy',
        mood: 'festival',
        text: '噗哈哈哈！！等、等等！后面那个高音劈叉还非要硬唱完的……该不会是我自己吧？！天哪，我还以为是什么惊天秘辛，原来是七年前建镇纪念日那天，全镇喝完苹果汽水后的大合唱黑历史！',
      },
      {
        id: 'sq11_b09',
        speakerId: 'yexiao',
        speakerName: '夜鸮',
        speakerTitle: '404 星海动物园 · 猫头鹰馆长',
        expression: 'happy',
        coStarId: 'rf_cui',
        coStarName: '崔铭哲',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '呵呵，现在我倒明白了为何它排在「第零号」。磁带最后还有一段东东轻声留下的独白：「如果哪天大家忘了自己为什么聚在这里，就把这盘跑调的歌放给全镇听吧。」',
      },
      {
        id: 'sq11_b10',
        speakerId: 'rf_cui',
        speakerName: '崔铭哲',
        speakerTitle: 'RF 魔导屋馆长 · 频谱学者',
        expression: 'happy',
        mood: 'warm',
        text: '……唉，被东东那个家伙狠狠将了一军啊。{player}，这盘既搞笑又催泪的第零号母带，你打算拿它怎么办？',
        choices: [
          {
            id: 'tape_night_broadcast',
            label: '「今晚在福瑞夜市全境广播，顺便把你的高音劈叉留作压轴！」',
            replySpeakerId: 'rf_cui',
            replySpeakerName: '崔铭哲',
            replySpeakerTitle: 'RF 魔导屋馆长 · 频谱学者',
            replyExpression: 'surprised',
            replyText: '喂喂喂！留情啊{player}！行吧行吧，只要能让全镇笑得像七年前那么开心，我这频谱学者的偶像包袱不要也罢！',
          },
          {
            id: 'tape_record_sequel',
            label: '「留出 B 面空白磁轨，把六境重逢后的新大合唱接着录上去！」',
            replySpeakerId: 'yexiao',
            replySpeakerName: '夜鸮',
            replySpeakerTitle: '404 星海动物园 · 猫头鹰馆长',
            replyExpression: 'happy',
            replyText: '极佳的馆藏提案！A 面是七年前的初衷，B 面是六境归航后的新生——这才是 404 星海档案室最值得传世的镇馆之宝。',
          },
        ],
      },
      {
        id: 'sq11_b11',
        speakerId: 'yexiao',
        speakerName: '夜鸮',
        speakerTitle: '404 星海动物园 · 猫头鹰馆长',
        expression: 'happy',
        mood: 'warm',
        text: '这盘复刻好的「第零号建镇星轨磁带」请一定收好，{player}。里面没有冰冷的规则，只有这座小镇最真实、最热闹的心跳声。',
      },
    ],
  },

  // =========================================================================
  // 12. 终章后日谈 — 《后日谈 · 东东的第一张海滨拍立得》（需通关终章）
  // =========================================================================
  {
    id: 'sq_finale_dongdong_sea',
    regionId: 'zoo_finale',
    regionName: '404 星海动物园',
    category: 'epilogue',
    requiresFinale: true,
    title: '后日谈 · 东东的第一张海滨拍立得',
    subtitle: '走出绒谷木篱笆的第一个晴朗清晨，赤狐的爪尖终于踏进了真实的浪花里',
    leadSpeakerId: 'dongdong',
    leadSpeakerName: '东东',
    backdrop: 'outer_seaside.webp',
    synopsis:
      '终审长桌落幕后的第一个晴朗清晨，卸下七年独担重负（或在伙伴们暂代值守下终于得以喘息）的东东拿着那张「往返不限期」的烫金车票来到潮汐灯塔海滨镇。在脆脆鲨、凌巽、阿浪与你的簇拥下，他拍下了人生第一张海滨拍立得。',
    keepsakeName: '东东的海滨初见拍立得',
    rewardCoins: 150,
    beats: [
      {
        id: 'sq12_b01',
        speakerId: null,
        speakerName: '旁白',
        chapterBanner: '终章后日谈 · 四海零距离的晴晨',
        mood: 'festival',
        text: '碧蓝的海水在晨光下碎成千万片跳跃的金箔，洁白的浪花一层层漫上细软的沙滩。终审落幕后，伙伴们轮流替东东搭起值守班次，头一回把清晨的空闲硬塞进他怀里；头班列车刚鸣过欢快的汽笛，一道熟悉的红金身影便深吸了一口带着海盐味的风，小心翼翼地把脚踩上了温热的细沙。',
      },
      {
        id: 'sq12_b02',
        speakerId: 'dongdong',
        speakerName: '东东',
        speakerTitle: '小屋主人 · 暖阳赤狐',
        expression: 'surprised',
        coStarId: 'cuicuisha',
        coStarName: '脆脆鲨',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '哇……{player}，快看！真的海浪居然是凉丝丝的，还会冒出像汽水一样的小白泡！而且……我的脚踝一点也不重，海风吹在耳朵上，软绵绵的像刚晒好的棉被！',
      },
      {
        id: 'sq12_b03',
        speakerId: 'cuicuisha',
        speakerName: '脆脆鲨',
        speakerTitle: '冒险搭档 · 元气深蓝小狐狸',
        expression: 'happy',
        coStarId: 'dongdong',
        coStarName: '东东',
        coStarExpression: 'happy',
        mood: 'festival',
        text: '哈哈哈，东东你刚才下车时连尾巴毛都激动得蓬成大蒲公英啦！走走走，再往浅滩迈两步，让浪花打湿鞋边才算正式和大海握过手！',
      },
      {
        id: 'sq12_b04',
        speakerId: 'lingxun',
        speakerName: '凌巽',
        speakerTitle: '巡境先锋 · 赤瞳守卫',
        expression: 'happy',
        coStarId: 'dongdong',
        coStarName: '东东',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '慢点跑，笨蛋，别一头栽进湿沙里。……七年前你在木剑上许的那个愿，如今总算兑现了——瞧见没，这才是真正的清晨涨潮。',
      },
      {
        id: 'sq12_b05',
        speakerId: 'dongdong',
        speakerName: '东东',
        speakerTitle: '小屋主人 · 暖阳赤狐',
        expression: 'happy',
        coStarId: 'lingxun',
        coStarName: '凌巽',
        coStarExpression: 'happy',
        mood: 'warm',
        text: '嗯！比我在旧明信片上想象的还要大、还要亮一百倍！凌巽，你以前在栈桥上一个人看海的时候，原来每天都看着这么漂亮的蓝呀。',
      },
      {
        id: 'sq12_b06',
        speakerId: 'alang',
        speakerName: '阿浪',
        speakerTitle: '浪花海鲜小馆 · 海獭大厨',
        expression: 'happy',
        coStarId: 'cuicuisha',
        coStarName: '脆脆鲨',
        coStarExpression: 'happy',
        mood: 'festival',
        text: '欢迎光临潮汐灯塔海滨镇，久仰大名的东东大老板！海盐星光布丁和刚离炭火的蒜蓉扇贝已经摆满海景长桌啦——不过开吃之前，本馆长先替大家留住今天最珍贵的一瞬！',
      },
      {
        id: 'sq12_b07',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '阿浪高高举起一台复古薄荷绿拍立得相机，海鸥恰好排成一列掠过远处洁白的雾海灯塔。脆脆鲨一把揽住东东的肩膀，凌巽嘴角带着难得柔和的笑意站在另一侧，众人齐齐朝{player}挥手呼喊。',
      },
      {
        id: 'sq12_b08',
        speakerId: 'dongdong',
        speakerName: '东东',
        speakerTitle: '小屋主人 · 暖阳赤狐',
        expression: 'happy',
        mood: 'festival',
        text: '{player}，别站在一边呀，快站到我身边正中间来！没有你，我可到不了这片沙滩——倒数三秒，咱们一起摆个什么姿势留在这第一张拍立得里？',
        choices: [
          {
            id: 'photo_jump_wave',
            label: '「迎着浪花一起高高跃起，向大海举起那张新的烫金车票！」',
            replySpeakerId: 'dongdong',
            replySpeakerName: '东东',
            replySpeakerTitle: '小屋主人 · 暖阳赤狐',
            replyExpression: 'happy',
            replyText: '好耶！！三、二、一——跳！哈哈哈哈，浪花溅到裤脚上啦，但我今天开心得像要飞到灯塔顶上去了！',
          },
          {
            id: 'photo_warm_hug',
            label: '「肩并肩比个胜利手势，把大家的笑脸和灯塔一起装进相框！」',
            replySpeakerId: 'dongdong',
            replySpeakerName: '东东',
            replySpeakerTitle: '小屋主人 · 暖阳赤狐',
            replyExpression: 'happy',
            replyText: '嗯！凌巽别躲呀，脆脆鲨你尾巴挡住镜头边边啦——咔嚓！这一刻，真的好想永远留住啊！',
          },
        ],
      },
      {
        id: 'sq12_b09',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '「咔嚓——滋滋」一声轻响，雪白的拍立得相纸缓缓吐出。在海风轻轻摇晃下，画面渐渐显影：碧海、灯塔、飞溅的细浪，以及五张毫无阴霾、灿烂得如同盛夏朝阳的笑脸。',
      },
      {
        id: 'sq12_b10',
        speakerId: null,
        speakerName: '旁白',
        mood: 'warm',
        text: '东东用马克笔在相纸白边上歪歪扭扭写下一行小字：「致 {player} —— 离开篱笆后的第一片海，往后珊瑚岛、赤枫镇和极光雪湖，也要一起去拍满整本相册！」',
      },
      {
        id: 'sq12_b11',
        speakerId: 'dongdong',
        speakerName: '东东',
        speakerTitle: '小屋主人 · 暖阳赤狐',
        expression: 'happy',
        mood: 'warm',
        text: '这张「东东的海滨初见拍立得」交给你保管啦，{player}。走吧，阿浪老板的烤扇贝和海盐布丁正冒着热气呢——今天谁都不许提分别，只管尽情享受阳光和大海！',
      },
      {
        id: 'sq12_b12',
        speakerId: null,
        speakerName: '旁白',
        mood: 'festival',
        text: '浪花温柔地抚平了沙滩上的旧脚印，又映出并肩走向长桌的新足迹。山海万里，归航无期——属于{player}与福瑞小镇伙伴们的晴朗日常，才刚刚翻开最甜美的第一页。',
      },
    ],
  },
] as const;

export const SIDE_QUEST_MAP: Readonly<Record<string, SideQuestDef>> = Object.assign(
  Object.create(null) as Record<string, SideQuestDef>,
  Object.fromEntries(SIDE_QUESTS.map((q) => [q.id, q])),
);

const VALID_SIDE_QUEST_ID_SET: ReadonlySet<string> = new Set(SIDE_QUESTS.map((q) => q.id));
const VALID_KEEPSAKE_NAME_SET: ReadonlySet<string> = new Set(
  SIDE_QUESTS.map((q) => q.keepsakeName),
);

export function getSideQuestById(questId: string): SideQuestDef | null {
  if (typeof questId !== 'string' || !VALID_SIDE_QUEST_ID_SET.has(questId)) return null;
  return SIDE_QUEST_MAP[questId] ?? null;
}

function createDefaultSideQuestState(): SideQuestSaveState {
  return {
    version: 1,
    completedIds: [],
    unlockedKeepsakes: [],
    lastUpdatedAt: 0,
  };
}

export function loadSideQuestState(): SideQuestSaveState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultSideQuestState();
    }
    const raw = window.localStorage.getItem(SIDE_QUESTS_STORAGE_KEY);
    if (!raw) return createDefaultSideQuestState();
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createDefaultSideQuestState();
    }

    const completedRaw = Array.isArray(parsed.completedIds) ? parsed.completedIds : [];
    const completedIds = Array.from(
      new Set(
        completedRaw.filter(
          (id): id is string => typeof id === 'string' && VALID_SIDE_QUEST_ID_SET.has(id),
        ),
      ),
    );

    const keepsakesSet = new Set<string>(
      Array.isArray(parsed.unlockedKeepsakes)
        ? parsed.unlockedKeepsakes.filter(
            (k): k is string => typeof k === 'string' && VALID_KEEPSAKE_NAME_SET.has(k),
          )
        : [],
    );
    // Guarantee every completed quest's keepsake is present
    for (const id of completedIds) {
      const quest = SIDE_QUEST_MAP[id];
      if (quest) keepsakesSet.add(quest.keepsakeName);
    }

    return {
      version: 1,
      completedIds,
      unlockedKeepsakes: Array.from(keepsakesSet),
      lastUpdatedAt:
        typeof parsed.lastUpdatedAt === 'number' &&
        Number.isFinite(parsed.lastUpdatedAt) &&
        parsed.lastUpdatedAt >= 0
          ? parsed.lastUpdatedAt
          : 0,
    };
  } catch {
    return createDefaultSideQuestState();
  }
}

function saveSideQuestState(state: SideQuestSaveState): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SIDE_QUESTS_STORAGE_KEY, JSON.stringify(state));
      try {
        window.dispatchEvent(new CustomEvent(SIDE_QUESTS_CHANGED_EVENT, { detail: state }));
      } catch {
        // Ignore post-write event dispatch errors
      }
      return true;
    }
    return false;
  } catch {
    // Ignore storage quota or private-mode errors gracefully
    return false;
  }
}

export interface CompleteSideQuestResult {
  ok: boolean;
  firstClear: boolean;
  rewardCoinsGranted: number;
  keepsakeName: string;
}

export function completeSideQuest(questId: SideQuestId): CompleteSideQuestResult {
  if (typeof questId !== 'string' || !VALID_SIDE_QUEST_ID_SET.has(questId)) {
    return { ok: false, firstClear: false, rewardCoinsGranted: 0, keepsakeName: '' };
  }
  const quest = SIDE_QUEST_MAP[questId];
  if (!quest) {
    return { ok: false, firstClear: false, rewardCoinsGranted: 0, keepsakeName: '' };
  }

  const prev = loadSideQuestState();
  const completedSet = new Set(prev.completedIds);
  const keepsakeSet = new Set(prev.unlockedKeepsakes);
  const firstClear = !completedSet.has(quest.id);

  completedSet.add(quest.id);
  keepsakeSet.add(quest.keepsakeName);

  // Keep canonical quest order for clean display
  const orderedCompleted = SIDE_QUESTS.map((q) => q.id).filter((id) => completedSet.has(id));
  const orderedKeepsakes = SIDE_QUESTS.map((q) => q.keepsakeName).filter((name) =>
    keepsakeSet.has(name),
  );

  const persisted = saveSideQuestState({
    version: 1,
    completedIds: orderedCompleted,
    unlockedKeepsakes: orderedKeepsakes,
    lastUpdatedAt: Date.now(),
  });
  if (!persisted) {
    return {
      ok: false,
      firstClear: false,
      rewardCoinsGranted: 0,
      keepsakeName: '',
    };
  }

  let rewardCoinsGranted = 0;
  if (firstClear && quest.rewardCoins > 0) {
    const credit = tryAddTownHoneyCoins(quest.rewardCoins, {
      skipArcadeMultiplier: true,
    });
    if (!credit.ok) {
      saveSideQuestState(prev);
      return {
        ok: false,
        firstClear: false,
        rewardCoinsGranted: 0,
        keepsakeName: quest.keepsakeName,
      };
    }
    rewardCoinsGranted = credit.appliedDelta;
  }

  return {
    ok: true,
    firstClear,
    rewardCoinsGranted,
    keepsakeName: quest.keepsakeName,
  };
}

export function openSideQuest(questId: SideQuestId): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(OPEN_SIDE_QUEST_EVENT, { detail: { questId } }),
  );
}
