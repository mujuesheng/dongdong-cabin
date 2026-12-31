/**
 * 12 Collectible World Lore Tablets & Hidden Town Easter Eggs
 * 《星穹归航纪事 · 失落的第四百零四拍》全境典藏残卷与彩蛋手札
 *
 * Covers all 6 regions (2 per region: 1 deep lore archive/diary/folklore + 1 characterful town Easter egg)
 * with persistent localStorage state and one-time Honey Coin rewards.
 */

import { tryAddTownHoneyCoins } from '../townEconomy';
import { recordDailyLoopPillar } from '../townGameplayLoop';
import type { WorldZone } from '../world';
import type { StoryRegionId } from './types';

export type WorldLoreCategory = 'archive' | 'easter_egg' | 'diary' | 'folklore';

export interface WorldLoreEggDef {
  readonly id: string;
  readonly regionId: StoryRegionId;
  readonly regionName: string;
  readonly category: WorldLoreCategory;
  readonly title: string;
  readonly locationHint: string;
  readonly excerpt: string;
  readonly fullText: readonly string[];
  readonly rewardCoins: number;
}

export interface WorldLoreSaveState {
  version: 1;
  collectedIds: string[];
  lastUpdatedAt: number;
}

export interface CollectWorldLoreResult {
  firstCollect: boolean;
  rewardCoinsGranted: number;
}

export const WORLD_LORE_STORAGE_KEY = 'furry_town_world_lore_v1';
export const WORLD_LORE_CHANGED_EVENT = 'furrytown:world-lore-changed';
export const OPEN_LORE_PICKUP_EVENT = 'furrytown:open-lore-pickup';

export interface WorldLoreSpotDef {
  readonly zone: WorldZone;
  readonly x: number;
  readonly y: number;
  readonly shortLabel: string;
}

/** Exact walkable 640x360 overworld coordinates for all 12 collectible Lore Scrolls & Easter Eggs */
export const WORLD_LORE_SPOTS: Readonly<Record<string, WorldLoreSpotDef>> = Object.assign(
  Object.create(null) as Record<string, WorldLoreSpotDef>,
  {
    lore_valley_01: { zone: 'yard', x: 186, y: 296, shortLabel: '气象志残页' },
    lore_valley_02: { zone: 'market', x: 218, y: 274, shortLabel: '拉面记账本' },
    lore_seaside_01: { zone: 'seaside', x: 206, y: 328, shortLabel: '404° 气压带' },
    lore_seaside_02: { zone: 'seaside', x: 538, y: 326, shortLabel: '防海鸥守则' },
    lore_coral_01: { zone: 'coral_island', x: 412, y: 318, shortLabel: '大副航海志' },
    lore_coral_02: { zone: 'coral_island', x: 118, y: 312, shortLabel: '彩羽八卦录' },
    lore_maple_01: { zone: 'maple_town', x: 458, y: 318, shortLabel: '404 封存考' },
    lore_maple_02: { zone: 'maple_town', x: 116, y: 316, shortLabel: '鲷鱼烧论文' },
    lore_aurora_01: { zone: 'aurora', x: 146, y: 322, shortLabel: '104.2MHz日志' },
    lore_aurora_02: { zone: 'aurora', x: 446, y: 332, shortLabel: '冰湖防摔手册' },
    lore_zoo_01: { zone: 'zoo_plaza', x: 512, y: 296, shortLabel: '404 重定义卷' },
    lore_zoo_02: { zone: 'zoo_plaza', x: 198, y: 306, shortLabel: '糖罐愿望清单' },
  },
);

export interface ActiveZoneLorePickup {
  readonly egg: WorldLoreEggDef;
  readonly spot: WorldLoreSpotDef;
}

export function getUncollectedLorePickupsForZone(zone: WorldZone): ActiveZoneLorePickup[] {
  const state = loadWorldLoreState();
  const cached = zoneLorePickupsCache.get(zone);
  if (cached && cached.revision === worldLoreStateRevision) {
    return cached.pickups;
  }
  const collected = new Set(state.collectedIds);
  const out: ActiveZoneLorePickup[] = [];
  for (const egg of WORLD_LORE_EGGS) {
    if (collected.has(egg.id)) continue;
    const spot = WORLD_LORE_SPOTS[egg.id];
    if (!spot || spot.zone !== zone) continue;
    out.push({ egg, spot });
  }
  zoneLorePickupsCache.set(zone, {
    revision: worldLoreStateRevision,
    pickups: out,
  });
  return out;
}

export function triggerLorePickupInWorld(eggId: string): CollectWorldLoreResult {
  const res = collectWorldLoreEgg(eggId);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(OPEN_LORE_PICKUP_EVENT, {
        detail: { eggId, firstCollect: res.firstCollect, rewardCoinsGranted: res.rewardCoinsGranted },
      }),
    );
  }
  return res;
}

/**
 * Renders a crisp 16-bit shimmering cyan-gold pixel scroll pickup on the overworld ground.
 */
export function drawCanvasLorePickup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  tSec: number,
  label: string,
  hovered = false,
): void {
  if (!Number.isFinite(cx) || !Number.isFinite(baseY)) return;
  const safeT = Number.isFinite(tSec) ? tSec : 0;
  const x = Math.round(cx);
  const y = Math.round(baseY);
  const bob = Math.round(Math.sin(safeT * 3.6 + cx * 0.1) * 2.2);
  const pulse = 0.55 + 0.45 * Math.sin(safeT * 4.5);

  ctx.save();
  try {
    // Ground stardust ring
    ctx.fillStyle = hovered
      ? 'rgba(103, 232, 249, 0.42)'
      : `rgba(56, 189, 248, ${(0.22 + pulse * 0.16).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, hovered ? 14 : 11, hovered ? 6 : 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = hovered ? '#fef08a' : '#67e8f9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y, hovered ? 12 : 9, hovered ? 5 : 4, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Floating 16-bit rolled parchment scroll with wax seal
    const sy = y - 12 + bob;
    ctx.fillStyle = '#2a170b';
    ctx.fillRect(x - 7, sy - 5, 14, 10);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(x - 6, sy - 4, 12, 8);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x - 7, sy - 5, 3, 10);
    ctx.fillRect(x + 4, sy - 5, 3, 10);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x - 1, sy - 1, 2, 2);

    // Twinkling pixel sparkles
    const sp = Math.round(Math.sin(safeT * 6.0) * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x - 9, sy - 8 + sp, 2, 2);
    ctx.fillRect(x + 7, sy - 7 - sp, 2, 2);

    if (hovered) {
      ctx.font = 'bold 9px "Microsoft YaHei", sans-serif';
      const text = `拾取 · ${label}`;
      const tw = Math.ceil(ctx.measureText(text).width) + 10;
      const bx = Math.max(4, Math.min(636 - tw, Math.round(x - tw / 2)));
      const by = Math.max(4, sy - 22);
      const bh = 14;
      ctx.fillStyle = 'rgba(12, 22, 38, 0.92)';
      ctx.fillRect(bx, by, tw, bh);
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(bx, by, tw, 1);
      ctx.fillRect(bx, by + bh - 1, tw, 1);
      ctx.fillRect(bx, by, 1, bh);
      ctx.fillRect(bx + tw - 1, by, 1, bh);
      ctx.fillStyle = '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + tw / 2, by + 7);
    }
  } finally {
    ctx.restore();
  }
}

export const WORLD_LORE_EGGS: readonly WorldLoreEggDef[] = [
  // =========================================================================
  // 1-2. 福瑞绒谷 (valley)
  // =========================================================================
  {
    id: 'lore_valley_01',
    regionId: 'valley',
    regionName: '福瑞绒谷',
    category: 'archive',
    title: '《福瑞绒谷建镇气象志 · 残页》',
    locationHint: '小屋庭院西侧草坪、木篱笆旁石阶边的防潮铁盒内',
    excerpt:
      '自七年前十月十五日起，谷内风杯连日零转，谷口红旗垂若铅坠，唯谷心小屋烟囱之青烟笔直入云，宛如无形穹顶隔绝四海季风。',
    fullText: [
      '【建镇历第十四卷 · 抄录人：绒谷气象哨旧值守员】本谷素以「四时皆有轻岚过溪」闻名，春秋多东南湿风，冬月间偶有北岭雪气漫过松林。凡来往森林车站之铁道员，皆惯以站台三号铜风标辨识入谷时刻。',
      '然自七年前十月十四日子时零四分起，气象台铜制三杯风速计骤然停转。起初众人仅疑轴承生锈，拆洗上油三日后仍纹丝不动。令人背脊生寒者，非但风杯不转，连站台檐下悬挂的七面帆布旗幡亦垂落如铸铁，谷外白雾翻涌如沸汤，却在镇界石碑外三尺处齐齐止步，仿佛撞上一面看不见的玻璃高墙。',
      '老钓叟老木曾试着将一捧干蒲公英抛入绒溪浅滩上空，绒毛未随山势飘散，只在离水面半尺处微微打旋，继而缓缓原路落回木栈道。同年入冬，柴犬警卫旺财发现站台母钟与自己随身怀表齐齐卡死在 00:04，重调发条后，次日清晨指针竟又悄无声息退回原位。',
      '【残页末行 · 极细铅笔批注，字迹疑似崔铭哲】「七年无外风，并非气候反常，而是绒谷被某种高密度锚定场强行封存在了『永不降温的恒温罩』里。没有风，便没有寒潮，也没有空间坍缩——代价是，镇里少了一道本该吹向远方的呼吸。谁在替整座山谷顶着外头的狂风？」',
    ],
    rewardCoins: 35,
  },
  {
    id: 'lore_valley_02',
    regionId: 'valley',
    regionName: '福瑞绒谷',
    category: 'easter_egg',
    title: '《蓝熊猫拉面馆柜台底下的记账本》',
    locationHint: '福瑞夜市蓝熊猫拉面馆前、压在红灯笼木柱旁的油纸账册',
    excerpt:
      '泛黄的格子本上密密麻麻记着脆脆鲨四十七张赊账条，却在每一页右下角都被红笔规整地画上了「周五已结清 · 匿名热心赤狐」。',
    fullText: [
      '【蓝熊猫拉面馆 · 内部赊账专册（严禁给溟溯看见，免得他拿去当笑柄）】翻开封面，扉页赫然用毛笔写着一行苍劲大字：「赊一碗面可以，但不许把海苔全捞走只剩清汤！」——下方紧跟着一行歪歪扭扭的锯齿状签名：「本鲨保证下回挖到深渊大宝箱一定连本带利十倍奉还！——脆脆鲨」。',
      '第 12 条（四月晴）：特浓黄金豚骨拉面加三倍叉烧、双份流心蛋、额外加面两次。备注：声称「为了调查车站异象需要补充爆发力」，吃完抹嘴翻窗去追一只路过的蝴蝶。欠账 42 蜜罐币。右下角红字批注：周五傍晚已由东东悄悄放下 45 币，还嘱咐多给脆脆鲨留一颗糖心蛋。',
      '第 31 条（八月雨）：地狱辣味噌拉面特大碗 + 冰镇蜂蜜苹果饮两大杯。备注：与溟溯打赌「谁先在雨夜听出风向算谁赢」，输了之后恼羞成怒化悲愤为食欲。欠账 58 蜜罐币。右下角红字批注：周五打烊前东东提着刚出炉的蓝莓松饼来结账，笑称「他今天替我修好了屋檐排水槽，算工钱」。',
      '第 47 条（上月微凉）：招牌拉面 + 葱花山 + 偷吃柜台两碟脆笋。拉面老板在最后一行无奈地画了个大大的叹号：「合计四十七笔，笔笔周五准时清零。脆脆鲨至今以为自己的『深渊探险信用分』在夜市排第一，其实这傻小子但凡周五傍晚肯少打半小时街机，就能撞见某只红尾巴赤狐蹲在后厨帮我剥大蒜抵零头。」',
    ],
    rewardCoins: 40,
  },

  // =========================================================================
  // 3-4. 潮汐灯塔海滨镇 (seaside)
  // =========================================================================
  {
    id: 'lore_seaside_01',
    regionId: 'seaside',
    regionName: '潮汐灯塔海滨镇',
    category: 'archive',
    title: '《1998 年港务局未封存的 404° 气压记录》',
    locationHint: '海滨旧栈桥防潮邮筒夹层中未及归档的灰蓝纸带',
    excerpt:
      '1998 年暴风雨夜 23:40，气压笔在图纸边缘剧烈震颤，竟在常规 360° 方位刻度之外硬生生划出一条指向「404°」的幽蓝墨痕。',
    fullText: [
      '【海滨港务局水文观测室 · 1998 年 11 月 14 日夜班记录（未盖封存章）】当夜 22:15 起，外海风力骤升至十级，雾海灯塔四楼菲涅尔主棱镜维持正常每分钟六转。守塔船长白帆按规于 23:00 发回无线电简报：「能见度不足三十海尺，双联铜齿油压平稳，海面听见异常低频哨音，请港务局留意北侧暗礁航道。」',
      '23:38，监测室水银气压计在无预警状态下骤降四十二百帕，玻璃管发出刺耳鸣响。紧接着，自动方位罗盘指针脱离磁北方向，逆时针疯转三圈后猛地死死卡在圆盘缺口处——值班书记员用红笔颤抖着在纸带旁注明：「表盘刻线仅至 360°，实测偏移角叠加为 404°。该读数违背一切航海几何，建议立刻上报。」',
      '23:40 整，灯塔光束骤然中断。六分钟后，观测台收到一封被高热电弧灼焦边角的求救回执，却未等送抵局长办公室，便在次日清晨的事故听证会前离奇失踪。调查报告最终只留下一句冰冷定论：「系守塔员白帆疏忽熄灯所致，无关异常水文。」',
      '纸带背面藏着一段后来才被补上的凌厉钢笔字，落款仅有一道赤色十字刻痕：「黑潮帮切断机械层油路只是表象。我于七年前重返礁崖复勘时，在铜齿底座下发现了嵌于岩缝的古老『谐波虹吸器』——它一直在吞噬白帆二十八年的怨恨与未靠岸船员的执念，并将其顺着海底断层送往内陆绒谷。这笔账，终究要有人算清楚。」',
    ],
    rewardCoins: 45,
  },
  {
    id: 'lore_seaside_02',
    regionId: 'seaside',
    regionName: '潮汐灯塔海滨镇',
    category: 'easter_egg',
    title: '《海獭阿浪的防海鸥偷扇贝守则七条》',
    locationHint: '浪花海鲜小馆炭烤炉旁被海风吹得卷边的油渍木牌',
    excerpt:
      '「第一条：切勿相信任何戴着旧船长帽、声称替白帆船长试菜的海鸥——白帆船长从来不吃蒜蓉粉丝！」',
    fullText: [
      '【浪花海鲜小馆 · 厨师长阿浪血泪手书（修订第七版）】凡在本店炭烤区协助翻面、刷黄油或端盘者，无论你是本地渔民还是刚下 K404 列车的内陆旅人，上岗前务必熟读以下七条铁律，否则丢失的炭烤扇贝一律从你自己的夜宵里扣除！',
      '第一条：若有灰色海鸥假装单脚受伤、一瘸一拐凑到烤架半米内博取同情，立刻挥动铁夹——上礼拜它用同一招顺走了三只刚浇完蒜蓉的顶级扇贝，起飞时翅膀扇得比巡逻艇还快。第二条：绝不要相信任何声称「替白帆老船长来检查火候」的鸟类，白帆船长只喝清茶不碰蒜蓉，而且人家有正经门铃可按，不会从烟囱缝里往下钻。',
      '第三条：刷黄油时必须保持左爪护盖、右爪摇刷的防御姿态；海鸥俯冲的黄金窗口期恰好是黄油滋滋冒泡、香气飘出三丈的那两秒。第四条：若听见屋顶传来整齐划一的「嘎嘎」声，不要抬头看热闹！那是声东击西的调虎离山计，真正的主犯正贴着栈桥木板从你脚踝边潜行。',
      '第五条至第七条（合并精简版）：严禁把贝壳摆成「SOS」形状晒太阳，那会被港口的胖海鸥误认为自助餐开席信号；邮差阿邮送报时若在门口多聊超过三句话，必须先用铁锅扣住烤盘；最后一条——如果某只叫脆脆鲨的内陆访客帮着赶跑了海鸥，请立刻赏他两串烤鱿鱼，免得他比海鸥更先对扇贝下手！',
    ],
    rewardCoins: 45,
  },

  // =========================================================================
  // 5-6. 珊瑚珍珠岛 (coral)
  // =========================================================================
  {
    id: 'lore_coral_01',
    regionId: 'coral',
    regionName: '珊瑚珍珠岛',
    category: 'diary',
    title: '《星潮号大副赤尾的航海日记残章》',
    locationHint: '珊瑚船坞老海龟青壳工坊梁木上悬着的盐壳玻璃瓶内',
    excerpt:
      '「若明天清晨浓雾仍不散，我便把真账本锁进水下星盘室，自己背上私改航线的罪名。老船长脾气太倔，总得有人替全船留条清白退路。」',
    fullText: [
      '【星潮号航海副日志 · 缺损年份，十月廿七日，雾】我们在魔鬼暗礁外围已经绕行整整四天。碧海罗盘的银针不知为何始终偏离主航道四十四度，领航员星羽反复校准六分仪，却发现头顶的星图与海面上的倒影居然各自朝相反方向缓慢旋转。水手长铁锚嘴上骂着鬼天气，暗地里把最后半桶淡水全留给了见习水手。',
      '【十月廿九日，浓雾如墨】昨晚子时，海面升起一片毫无温度的冷蓝磷火，甲板木缝里渗出带着铁锈味的黑潮。墨潮船长查出货舱暗格里多了一卷不属于本船的「亡潮血契」，大发雷霆，以为船上混进了出卖全船生路的叛徒。我知道那东西不是水手藏的——它顺着海底暗流自己爬上了龙骨，就像某种专挑执念深重之船寄生的海藤壶。',
      '【十月三十日，零点零四分】墨潮是个好船长，好到宁肯拉着整艘船陪葬，也绝不肯把污染扩散到珊瑚岛的渔村。可我比谁都清楚，一旦他亲手撕毁血契，契约反噬会第一个压垮船长室的星盘。趁他去甲板巡夜，我把真正记录异常潮汐的航图抄本塞进了漂流瓶，顺着背流扔向青壳老伙计的船坞；至于明面上的日志，我故意涂改了三页航线，把所有过错揽到自己头上。',
      '【末页水渍模糊字迹】「老头子，等将来哪天有不怕冷雾的聪明旅人登上星潮号，把这笔糊涂账翻个底朝天时，你可不许哭得把虎鲸胡子都打结。记得替我跟青壳说一声——当年他帮咱包铜钉的那块副舵真结实，撞穿三层浓雾都没散架。」',
    ],
    rewardCoins: 50,
  },
  {
    id: 'lore_coral_02',
    regionId: 'coral',
    regionName: '珊瑚珍珠岛',
    category: 'easter_egg',
    title: '《鹦鹉彩羽偷听到的外海八卦合集》',
    locationHint: '珊瑚岛热带调饮屋吧台后侧挂着椰壳风铃的八卦速记板',
    excerpt:
      '「买一杯冰镇青椰送三条外海秘闻，买两杯附赠模仿虎鲸船长打喷嚏的现场原声——本鹦鹉绝不造谣，只做海风的搬运工！」',
    fullText: [
      '【彩羽特调情报局 · 绝密（但只要给瓜子就能看）】各位远道而来的客人请注意：珊瑚岛上除了碧蓝环礁和沉船传说，最值钱的宝贝其实是半夜三点趴在吧台边说胡话的醉汉船员！以下均为本调饮师亲耳听见、经海豚泡泡点头背书的珍贵一手花边：',
      '八卦甲：威风凛凛的星潮号水手长铁锚，表面上能单手拎起三百斤铸铁锚链，其实每次靠岸都要悄悄找青壳老船匠借老花镜，给自家养的小寄居蟹织迷你条纹毛衣。有人不小心撞破过一次，被他用「这是航海绳结抗盐实验」硬生生糊弄过去了。',
      '八卦乙：前阵子有个压低红 M 帽檐、浑身冷飕飕的银灰流云狼来岛上听风。他点了一杯最不甜的青柠苏打，却盯着吧台旁边那颗海星形状的发光冰块足足看了十分钟，临走前还小声问本鹦鹉「这玩意儿化得慢不慢，带回内陆给某只爱吃甜食的赤狐当伴手礼会不会半路漏水」。哼，嘴硬心软的家伙，我彩羽一眼看穿！',
      '八卦丙（特价附赠）：据海豚泡泡潜听暗礁底部的回声汇报，某位常年冷着一张脸巡查雾海边界的红瞳先锋，曾经在无人海滩上认真练习过半小时「怎么笑着夸烤鱼好吃」，结果把路过的两只寄居蟹吓得当场换了更大的螺壳。本条情报仅限内部传阅，若本人持刀来访，请立刻宣称此板系海鸥伪造！',
    ],
    rewardCoins: 50,
  },

  // =========================================================================
  // 7-8. 赤枫古镇 (maple)
  // =========================================================================
  {
    id: 'lore_maple_01',
    regionId: 'maple',
    regionName: '赤枫古镇',
    category: 'folklore',
    title: '《赤枫旧档 · 第 404 号协议与 104.2MHz 封存考》',
    locationHint: '赤枫神社鸟居后石灯笼底座的朱漆木匣内',
    excerpt:
      '「第 404 号认知封存协议以 104.2MHz 声学阻尼稳住全镇创伤记忆，代价则是锚定者终年不得远离发射基站，独自承接七年回传负荷。」',
    fullText: [
      '【赤枫狐社旧档室抄件 · 绯樱补注】七年前十月十四日 K404 次列车事故后，福瑞绒谷因全镇情绪濒临崩溃而秘密启动了《第 404 号认知封存协议》。外界多以为山谷一夜无风、常春不寒是什么玄奇禁术，实则源自一套高密度 104.2MHz 声学阻尼与认知屏蔽阵列。',
      '按协议六条正文与频谱校准记录，104.2MHz 持续副载波可将触发事故记忆的神经回响压制在安全阈值之下，替全镇留住一片不被噩梦侵扰的温和秋日；但屏蔽阵列并非无源运转——必须由一名清醒的「锚定者」留在基站覆盖区核心，持续承接被滤除的创伤信息与记忆回传负荷。',
      '此协议既成，被庇护之境立得「永昼暖春」之假象——寒潮不入、外风不侵、旧伤暂止。然其代价惨烈非常：一曰「禁足」，锚定者与谷内发射基站同频，七年来不得踏出站台黄线半步，越线即引发全镇屏蔽骤断；二曰「孤担」，七年回传负荷日积月累，若锚定者试图独自切断回传通道，铅封的第七条附则更会令全镇彻底遗忘其存在。',
      '【绯樱朱笔续记于卷尾】「旧档虽将第 404 号协议视作两害相权之死局，然我近日核对完好合影与油纸君剖出的焦竹转运单，忽觉当年立约者漏算了一件事——104.2MHz 之所以沉重，是因一人独扛全镇七年的重量。若他日取回反相消音母带、由六境见证人共同分担真相的份量，锚定者便不必再独自赴死，也能安然跨出站台黄线。」',
    ],
    rewardCoins: 55,
  },
  {
    id: 'lore_maple_02',
    regionId: 'maple',
    regionName: '赤枫古镇',
    category: 'easter_egg',
    title: '《团子丸关于鲷鱼烧咬法的三千字学术论文》',
    locationHint: '赤枫古巷鲷鱼烧铁模架下夹着红豆渍的线装手稿',
    excerpt:
      '摘要：本文通过长达二十四年的街头田野观测，严正驳斥「从鱼尾开咬属于大逆不道」之流俗偏见，并提出「三口黄金热力学模型」。',
    fullText: [
      '【作者：团子丸（赤枫古巷资深烤模工程师） · 审稿人：油纸君（仅批注了「太长不看，给我留两只微焦的」）】一、引言：长期以来，围绕红豆鲷鱼烧究竟应当「从鱼头正面突破」还是「从鱼尾迂回包抄」，赤枫古镇每年秋祭都会爆发至少三起毫无必要但场面极为热闹的口水仗。作为亲手烤出超过十二万条鲷鱼烧的柴犬，笔者认为有必要以严谨态度终结这场百年争端。',
      '二、头派与尾派的力学对比：实测表明，刚离铁模三十秒内的鲷鱼烧，鱼腹中心红豆馅温度高达八十四摄氏度。传统「头派」第一口即可直击丰沛甜心，情绪价值拉满，但有 63.4% 的概率因操之过急烫到舌尖，继而发出类似蒸汽火车的「嘶哈」声（典型样本：某位路过本摊的元气深蓝小狐狸）。反观「尾派」，先咬脆焦鱼尾以检验外皮火候，既为鱼腹争取了十二秒黄金散热窗口，又将最饱满的红豆留作终局高潮，堪称深谋远虑的延迟满足典范。',
      '三、第三学派的惊人发现：在长达三千字的实证章节后，笔者不得不记录一种极为罕见的「拦腰折断派」。据观察，极光雪松镇来访的霜翼龙狼萧羽，以及内陆魔导屋的崔铭哲，皆习惯先将鲷鱼烧从正中轻轻掰开散热，再把馅料更多的那半自然而然递给身旁的同行者。此法在热力学上近乎完美，唯一的副作用是容易让旁边排队的单身柴犬看得有点羡慕。',
      '四、结论：无论是头派、尾派还是掰半派，只要在出炉三分钟内趁热吃完、别把红豆馅滴在刚扫干净的石板路上，都是本摊最尊贵的食客！附注：本论文原稿共三千零一十二字，其余两千四百字因不慎被笔者用来包刚出炉的栗子鲷鱼烧，现已光荣融入赤枫古镇的秋夜香气之中。',
    ],
    rewardCoins: 55,
  },

  // =========================================================================
  // 9-10. 极光雪松镇 (aurora)
  // =========================================================================
  {
    id: 'lore_aurora_01',
    regionId: 'aurora',
    regionName: '极光雪松镇',
    category: 'archive',
    title: '《104.2MHz 短波监测站七年日志》',
    locationHint: '极光雪松镇热可可木屋门前雪地上、靠木牌旁的防潮铁盒内',
    excerpt:
      '连续两千五百五十五个雪夜，104.2MHz 频段在暴雪静电之下从未真正死寂——每逢零点零四分，总有一声微弱却固执的心跳自南方绒谷传来。',
    fullText: [
      '【北境短波值守日志 · 第 1 夜（七年前十月十四日）】今夜极光异常惨白，所有民用通讯频段在 00:04 同时雪崩失联。唯独 104.2MHz 副载波在剧烈噪音中截获了一段不足七秒的残缺语音，随后归于一片近乎死寂的底噪。我本以为南方那座叫福瑞绒谷的小镇已经彻底从地图上消失了——直到凌晨一点，示波器绿线轻轻跳了一下。',
      '【第 730 夜 · 暴风雪三级】整整两年。每隔二十四小时，在 00:04 这个分秒不差的节点，104.2MHz 频谱底下都会准时浮现一道极其微弱的脉冲。频谱分析排除了工业电流与地磁风暴的可能：它的间隔像极了一颗被重压扼住、却仍拼命保持规律起伏的活体心脏。我将信号放大三百倍后，隐约听见了极轻微的煎锅滋滋声，以及一句仿佛自言自语的「大家明天见」。',
      '【第 1,825 夜 · 萧羽与崔铭哲联合复核】第五年。脉冲峰值较第一年衰减了百分之四十一点七，波形边缘出现明显的「认知负荷过载」毛刺。北极熊守望冰岩在钟楼顶层用望远镜遥望南方雪线，发现沿铁道直埋铜缆敷设的 104.2MHz 屏蔽回路正在持续超载升温——南方那个替小镇独自签下第 404 号认知封存协议的人，快要撑不住了。',
      '【第 2,555 夜 · 最终页，霜糖手记】整整七年，两千五百五十五个漫长的雪夜。就在我以为这盘磁带永远只会录下越来越轻的心跳时，今晚的示波器突然炸开了一道从未有过的温暖金波——另一个全新的陌生节拍闯进了 104.2MHz，稳稳接住了那道快要断掉的呼吸。外头的暴风雪，好像终于要停了。',
    ],
    rewardCoins: 65,
  },
  {
    id: 'lore_aurora_02',
    regionId: 'aurora',
    regionName: '极光雪松镇',
    category: 'easter_egg',
    title: '《企鹅圆滚滚的冰湖防摔跤指南（附霜糖批注）》',
    locationHint: '星光冰湖换鞋木凳底下贴着防滑胶带的厚雪纸手册',
    excerpt:
      '圆滚滚正文：「摔倒不可怕，可怕的是摔倒后姿势不够圆润！」霜糖红笔批注：「请勿教唆游客像保龄球一样滑进我的可可柜台！」',
    fullText: [
      '【星光冰湖官方安全手册 · 企鹅教练圆滚滚亲授】欢迎来到全北境最晶莹透亮的星光冰湖！在系紧冰鞋鞋带前，请每位两足行走的陆地朋友牢记本教练总结的「三不慌原则」：重心前倾不慌、冰刀打滑不慌、屁股着地更不要慌——只要你顺势收起胳膊、用肚皮优雅地向前滑行三米，旁观者就会以为这是高难度的花样滑冰收尾动作！',
      '【霜糖红笔批注一】「首先声明：只有企鹅的肚皮天生自带流线型防撞缓冲，普通访客照做只会像一块失控的黄油吐司直冲进岸边雪堆里。其次，圆滚滚教练上周自己演示『优雅肚皮漂移』时，一头撞翻了冰岩老哥刚修好的暖灯架，至今还没赔灯油钱。」',
      '【圆滚滚正文 · 进阶技巧】若发现脚下冰层泛起幽蓝微光，不必惊慌，那既不是冰面裂了，也不是水怪要请客，多半是湖底的铁道直埋铜缆与 104.2MHz 中继灯正在加班闪烁。此时切忌原地蹦跳，应迅速张开双臂模仿「海鸥展翅」滑向岸边，并顺路去霜糖木屋买一杯双份棉花糖热可可压压惊。',
      '【霜糖红笔批注二】「最后一句写得非常客观中肯，予以保留并加粗！凡持有本指南在冰湖上成功站稳超过十秒、且未撞倒路标木牌者，凭圆滚滚教练盖章可在本店免费多加两颗烤焦糖棉花糖。——顺便一提，圆滚滚本人每天都会用不同款式的冷帽假装新游客来骗棉花糖，我其实每次都认出来了，只是看他滑得挺卖力才没拆穿。」',
    ],
    rewardCoins: 65,
  },

  // =========================================================================
  // 11-12. 404 星海动物园 (zoo_finale)
  // =========================================================================
  {
    id: 'lore_zoo_01',
    regionId: 'zoo_finale',
    regionName: '404 星海动物园',
    category: 'archive',
    title: '《404 星海档案室 · Error 404 重定义决议》',
    locationHint: '404 星海动物园广场东侧售票亭前、石阶旁盖有六境火漆的决议卷轴',
    excerpt:
      '经六大地区守望者与归航旅人共同表决：即日起永久废除「Error 404：坐标未寻获」之旧释义，改录为「四海零距离，四季常相见」。',
    fullText: [
      '【404 星海档案室特字第 0404 号决议 · 主笔记录：猫头鹰馆长夜鸮】昔日档案室所录之「Error 404」，本系空间秩序崩坏时最令生灵胆寒的冰冷判词——它意味着列车迷失于白雾、灯塔熄灭于黑夜、船帆困于死潮、孤影被锁在无人知晓的恒温孤岛。七年间，无数条矛盾守则借此代码滋生，试图让世界相信「遗忘才是唯一的安宁」。',
      '然经今夜六境星锚同步复鸣，自福瑞绒谷至极光雪岭之全部地脉误差已彻底归零。地底深渊中盘踞七载的静默核心瓦解为漫天星萤，曾困于旧日遗憾的守塔人、航海员、巫女与档案守望者皆已重获晴空。事实证明，真正能维系一座世界坐标的，从来不是冷冰冰的规则高墙，而是穿过千重浓雾仍愿伸出的那双手。',
      '据此，本档案室依六境联署动议，正式对第 404 号星轨节拍作出永久重定义：旧条目「Error 404：Not Found（失联与遗忘）」即日起划去存档，永不复用；新条目「Chord 404：Homecoming（四海零距离，四季常相见）」正式写入星穹总谱，永久向一切怀揣善意与思念的旅人开放通行权限。',
      '【决议末尾 · 联署火漆印鉴】福瑞绒谷：东东、脆脆鲨、拉面、溟溯、崔铭哲；潮汐灯塔海滨镇：白帆、凌巽、阿浪、阿邮；珊瑚珍珠岛：墨潮、青壳、泡泡、彩羽；赤枫古镇：绯樱、团子丸、油纸君；极光雪松镇：萧羽、霜糖、冰岩、圆滚滚；404 星海档案室：夜鸮。——以及，替整座世界补全最后一拍的那位旅人。',
    ],
    rewardCoins: 80,
  },
  {
    id: 'lore_zoo_02',
    regionId: 'zoo_finale',
    regionName: '404 星海动物园',
    category: 'diary',
    title: '《东东压在厨房糖罐底下的旅行愿望清单》',
    locationHint: '404 星海动物园西侧检票口旁的旅行信箱内（东东从厨房糖罐底取出的愿望清单）',
    excerpt:
      '「如果有一天，真的不用再靠谁一个人站在原地也能保住大家的话——我想把这五个地方，和所有人一起慢慢走一遍。」',
    fullText: [
      '【便签抬头画着一只歪歪扭扭的小狐狸脚印，纸角被反复折叠摩挲得极其柔软】写给不知道会不会到来的那一天：其实我一点都不后悔在七年前十月十四日停机事故那晚签下第 404 号认知封存协议。只要清晨推开木窗，还能听见脆脆鲨在院口大喊「早饭好了吗」、闻见拉面熬了一宿的骨汤香、看见溟溯装作路过顺手帮我把柴火码整齐，守在绒谷里就已经是世界上最幸福的事了。只是偶尔夜深风静的时候，我还是会偷偷想——如果哪天脚下的界线真的消失了，我想和大家去看看外面的世界。',
      '愿望一：搭一回不再停在 00:04 的 K404 次列车，第一站就去潮汐灯塔海滨镇。听说白帆船长的灯塔亮起来能照透十里海雾，我想在栈桥上吹一吹真正带咸味的海风，再和大家一起把阿浪烤的蒜蓉扇贝吃个精光——对了，要帮脆脆鲨看紧盘子，别让海鸥叼走。',
      '愿望二与愿望三：想去珊瑚珍珠岛，看看墨潮船长挂满金帆的星潮号，听彩羽讲一整个下午的外海笑话，再向青壳老先生讨一块海边的漂流木带回家做门牌；等秋天红枫落满石阶的时候，一定要去赤枫古镇向绯樱道一声谢，然后和大家蹲在团子丸的摊子前，认真吵一架「鲷鱼烧到底应该从头咬还是从尾咬」。',
      '愿望四与愿望五：冬天要去极光雪松镇，看一看萧羽总提起的冰蓝极光，在星光冰湖上跟着圆滚滚学滑冰（就算摔成雪球也没关系），滑累了就一起钻进霜糖的木屋捧一杯多加棉花糖的热可可。而最后一个愿望最简单——走完所有远方以后，再回到 404 星海动物园与福瑞夜市，把所有老朋友和新朋友都请到同一张长木桌前，放一场很大很大的烟花，谁也不用偷偷藏告别信，只管笑着说「明天见」。',
    ],
    rewardCoins: 80,
  },
] as const;

export const WORLD_LORE_EGG_MAP: Readonly<Record<string, WorldLoreEggDef>> = Object.assign(
  Object.create(null) as Record<string, WorldLoreEggDef>,
  Object.fromEntries(WORLD_LORE_EGGS.map((egg) => [egg.id, egg])),
);

const VALID_LORE_ID_SET: ReadonlySet<string> = new Set(WORLD_LORE_EGGS.map((egg) => egg.id));

function createDefaultWorldLoreState(): WorldLoreSaveState {
  return {
    version: 1,
    collectedIds: [],
    lastUpdatedAt: 0,
  };
}

function cloneWorldLoreState(state: WorldLoreSaveState): WorldLoreSaveState {
  return {
    ...state,
    collectedIds: [...state.collectedIds],
  };
}

let cachedWorldLoreRaw: string | null | undefined = undefined;
let cachedWorldLoreState: WorldLoreSaveState | null = null;
let worldLoreStateRevision = 0;
const zoneLorePickupsCache = new Map<
  WorldZone,
  { revision: number; pickups: ActiveZoneLorePickup[] }
>();
let worldLoreListenersBound = false;

export function invalidateWorldLoreCache(): void {
  cachedWorldLoreRaw = undefined;
  cachedWorldLoreState = null;
  worldLoreStateRevision += 1;
  zoneLorePickupsCache.clear();
}

function ensureWorldLoreCacheListeners(): void {
  if (worldLoreListenersBound || typeof window === 'undefined') return;
  worldLoreListenersBound = true;
  window.addEventListener('storage', (ev: StorageEvent) => {
    if (!ev.key || ev.key === WORLD_LORE_STORAGE_KEY) {
      invalidateWorldLoreCache();
    }
  });
  window.addEventListener('furrytown:save-slot-changed', invalidateWorldLoreCache);
  window.addEventListener(WORLD_LORE_CHANGED_EVENT, invalidateWorldLoreCache);
}

function saveWorldLoreState(state: WorldLoreSaveState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    const serialized = JSON.stringify(state);
    window.localStorage.setItem(WORLD_LORE_STORAGE_KEY, serialized);
    invalidateWorldLoreCache();
    cachedWorldLoreRaw = serialized;
    cachedWorldLoreState = cloneWorldLoreState(state);
    return true;
  } catch {
    // Ignore storage quota or private-mode access errors gracefully.
    return false;
  }
}

export function loadWorldLoreState(): WorldLoreSaveState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultWorldLoreState();
    }
    ensureWorldLoreCacheListeners();
    const raw = window.localStorage.getItem(WORLD_LORE_STORAGE_KEY);
    if (cachedWorldLoreState !== null && raw === cachedWorldLoreRaw) {
      return cloneWorldLoreState(cachedWorldLoreState);
    }
    worldLoreStateRevision += 1;
    zoneLorePickupsCache.clear();
    if (!raw) {
      const def = createDefaultWorldLoreState();
      cachedWorldLoreRaw = raw;
      cachedWorldLoreState = def;
      return cloneWorldLoreState(def);
    }
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const def = createDefaultWorldLoreState();
      cachedWorldLoreRaw = raw;
      cachedWorldLoreState = def;
      return cloneWorldLoreState(def);
    }
    const rawIds = Array.isArray(parsed.collectedIds) ? parsed.collectedIds : [];
    const seen = new Set<string>();
    const collectedIds: string[] = [];
    for (const item of rawIds) {
      if (typeof item === 'string' && VALID_LORE_ID_SET.has(item) && !seen.has(item)) {
        seen.add(item);
        collectedIds.push(item);
      }
    }
    const lastUpdatedAt =
      typeof parsed.lastUpdatedAt === 'number' &&
      Number.isFinite(parsed.lastUpdatedAt) &&
      parsed.lastUpdatedAt >= 0
        ? parsed.lastUpdatedAt
        : 0;
    const state: WorldLoreSaveState = {
      version: 1,
      collectedIds,
      lastUpdatedAt,
    };
    cachedWorldLoreRaw = raw;
    cachedWorldLoreState = state;
    return cloneWorldLoreState(state);
  } catch {
    return createDefaultWorldLoreState();
  }
}

export function collectWorldLoreEgg(eggId: string): CollectWorldLoreResult {
  if (typeof eggId !== 'string' || !VALID_LORE_ID_SET.has(eggId)) {
    return {
      firstCollect: false,
      rewardCoinsGranted: 0,
    };
  }
  const egg = WORLD_LORE_EGG_MAP[eggId];
  if (!egg) {
    return {
      firstCollect: false,
      rewardCoinsGranted: 0,
    };
  }

  const current = loadWorldLoreState();
  if (current.collectedIds.includes(egg.id)) {
    try {
      recordDailyLoopPillar('explore');
    } catch {
      // ignore storage/loop errors
    }
    return {
      firstCollect: false,
      rewardCoinsGranted: 0,
    };
  }

  const nextState: WorldLoreSaveState = {
    version: 1,
    collectedIds: [...current.collectedIds, egg.id],
    lastUpdatedAt: Date.now(),
  };

  const persisted = saveWorldLoreState(nextState);
  if (!persisted) {
    return {
      firstCollect: false,
      rewardCoinsGranted: 0,
    };
  }

  const rawRewardCoins = egg.rewardCoins > 0 ? egg.rewardCoins : 0;
  let rewardCoinsGranted = 0;
  if (rawRewardCoins > 0) {
    const credit = tryAddTownHoneyCoins(rawRewardCoins, {
      skipArcadeMultiplier: true,
    });
    if (!credit.ok) {
      saveWorldLoreState(current);
      return {
        firstCollect: false,
        rewardCoinsGranted: 0,
      };
    }
    rewardCoinsGranted = credit.appliedDelta;
  }

  try {
    recordDailyLoopPillar('explore');
  } catch {
    // ignore storage/loop errors
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(WORLD_LORE_CHANGED_EVENT, {
        detail: nextState,
      }),
    );
  }

  return {
    firstCollect: true,
    rewardCoinsGranted,
  };
}
