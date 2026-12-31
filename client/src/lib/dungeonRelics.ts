// ============================================================================
// Roguelike Relic / Charm System for 《福瑞的地牢冒险》
// Inspired by Hollow Knight Charms, Dead Cells Mutations & Soul Knight Buffs
// ============================================================================

export type RelicRarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RELIC_RARITY_ORDER: readonly RelicRarity[] = [
  'common',
  'rare',
  'epic',
  'legendary',
] as const;

export type RelicSynergyId = 'flame' | 'frost' | 'gale' | 'astral';

export type DungeonSynergyIconKey = 'firework' | 'winter' | 'sparkle' | 'wand';

export interface RelicSynergyMeta {
  id: RelicSynergyId;
  name: string;
  shortName: string;
  hex: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  tier2Desc: string;
  tier4Desc: string;
}

export interface DungeonBuildSynergyDef {
  id: RelicSynergyId;
  name: string;
  shortName: string;
  tag: string;
  icon: DungeonSynergyIconKey;
  accent: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  relicIds: readonly DungeonRelicId[];
  signaturePair: readonly [DungeonRelicId, DungeonRelicId];
  signaturePairTitle: string;
  tier2Desc: string;
  tier4Desc: string;
  bonusSummary: string;
  recommendedClasses: string;
  combatTip: string;
}

export const RELIC_SYNERGY_META: Readonly<Record<RelicSynergyId, RelicSynergyMeta>> = {
  flame: {
    id: 'flame',
    name: '烈焰狂潮',
    shortName: '烈焰',
    hex: '#fb923c',
    badgeBg: 'rgba(154, 52, 18, 0.78)',
    badgeBorder: '#fb923c',
    badgeText: '#ffedd5',
    tier2Desc: '全伤 +12% · 残血(<35%)斩杀 +15%',
    tier4Desc: '全伤 +28% · 暴击 +12% · 残血(<35%)斩杀 +30%',
  },
  frost: {
    id: 'frost',
    name: '极寒星盾',
    shortName: '极寒',
    hex: '#38bdf8',
    badgeBg: 'rgba(12, 74, 110, 0.78)',
    badgeBorder: '#38bdf8',
    badgeText: '#e0f2fe',
    tier2Desc: '生命上限 +1 · 无敌帧 +20% · 攻击附带霜缓',
    tier4Desc: '生命上限 +2 · 无敌帧 +20% · 霜缓 · 击杀吸血 +8% · 全伤 +15%',
  },
  gale: {
    id: 'gale',
    name: '疾风雷影',
    shortName: '疾风',
    hex: '#facc15',
    badgeBg: 'rgba(113, 63, 18, 0.78)',
    badgeBorder: '#facc15',
    badgeText: '#fef9c3',
    tier2Desc: '移速 +10% · 冲刺冷却 -15% · 暴击 +8%',
    tier4Desc: '移速 +18% · 冲刺冷却 -28% · 暴击 +18% · 暴击连锁落雷',
  },
  astral: {
    id: 'astral',
    name: '星穹秘宝',
    shortName: '星穹',
    hex: '#c084fc',
    badgeBg: 'rgba(88, 28, 135, 0.78)',
    badgeBorder: '#c084fc',
    badgeText: '#f3e8ff',
    tier2Desc: '技能蓄能 +18% · 金币 +20% · 召唤栏 +1',
    tier4Desc: '技能蓄能 +35% · 金币 +45% · 全伤 +18% · 召唤栏 +1',
  },
};

export interface ActiveRelicSynergy {
  id: RelicSynergyId;
  meta: RelicSynergyMeta;
  count: number;
  activeTier: 0 | 2 | 4;
  activeDesc: string;
}

export type SynergyVisualElement = 'fire' | 'frost' | 'storm' | 'arcane';

export interface SynergyVisualProfile {
  synergyId: string;
  element: SynergyVisualElement;
  tier: 2 | 4;
  name: string;
  calloutLabel: string;
  primaryHex: string;
  secondaryHex: string;
}

const SYNERGY_VISUAL_CONFIG: Readonly<
  Record<
    RelicSynergyId,
    {
      element: SynergyVisualElement;
      resonanceTitle: string;
      secondaryHex: string;
    }
  >
> = {
  flame: {
    element: 'fire',
    resonanceTitle: '炽焰共鸣',
    secondaryHex: '#fef08a',
  },
  frost: {
    element: 'frost',
    resonanceTitle: '凛霜共鸣',
    secondaryHex: '#e0f2fe',
  },
  gale: {
    element: 'storm',
    resonanceTitle: '疾雷共鸣',
    secondaryHex: '#fef9c3',
  },
  astral: {
    element: 'arcane',
    resonanceTitle: '星穹共鸣',
    secondaryHex: '#f3e8ff',
  },
};

export type DungeonRelicId =
  | 'vampire_fang'
  | 'thunder_charm'
  | 'glass_cannon'
  | 'feather_cape'
  | 'mirror_buckler'
  | 'lucky_clover'
  | 'phoenix_ember'
  | 'frost_ring'
  | 'gold_magnet'
  | 'summon_crown'
  | 'dash_bomb'
  | 'berserk_belt'
  | 'mana_prism'
  | 'honey_pouch'
  | 'spike_boots'
  | 'executioner_axe'
  | 'secret_compass'
  | 'zenith_heart';

export interface DungeonRelicDef {
  id: DungeonRelicId;
  name: string;
  emoji: string;
  rarity: RelicRarity;
  synergy: RelicSynergyId;
  shortStat: string;
  desc: string;
  accent: string;
}

export interface RelicBonuses {
  dmgMult: number;
  lowHpDmgBonus: number;
  executeBonus: number;
  critBonus: number;
  speedMult: number;
  dashCdMult: number;
  goldMult: number;
  chargeSpeedMult: number;
  extraSummonSlots: number;
  extraMaxHp: number;
  pogoDmgMult: number;
  invulnMult: number;
  lifestealOnKillChance: number;
  magnetRadius: number;
  hasPhoenix: boolean;
  hasDashBomb: boolean;
  hasThunderCrit: boolean;
  hasFrostHit: boolean;
  hasHoneyBonus: boolean;
  hasSecretCompass: boolean;
}

export interface RelicRarityMeta {
  label: string;
  order: number;
  weight: number;
  hex: string;
  borderClass: string;
  badgeClass: string;
  glowStyle: string;
}

export const RELIC_RARITY_META: Record<RelicRarity, RelicRarityMeta> = {
  common: {
    label: '普通',
    order: 0,
    weight: 42,
    hex: '#cbd5e1',
    borderClass: 'border-slate-400/60 bg-slate-900/80',
    badgeClass: 'bg-slate-700/90 text-slate-200 border-slate-400/60',
    glowStyle: '0 0 18px rgba(148, 163, 184, 0.18)',
  },
  rare: {
    label: '稀有',
    order: 1,
    weight: 30,
    hex: '#38bdf8',
    borderClass: 'border-sky-400/75 bg-sky-950/60',
    badgeClass: 'bg-sky-800/90 text-sky-100 border-sky-400/75',
    glowStyle: '0 0 22px rgba(56, 189, 248, 0.24)',
  },
  epic: {
    label: '史诗',
    order: 2,
    weight: 19,
    hex: '#e879f9',
    borderClass: 'border-fuchsia-400/80 bg-fuchsia-950/60',
    badgeClass: 'bg-fuchsia-800/90 text-fuchsia-100 border-fuchsia-400/80',
    glowStyle: '0 0 24px rgba(232, 121, 249, 0.28)',
  },
  legendary: {
    label: '传奇',
    order: 3,
    weight: 9,
    hex: '#facc15',
    borderClass: 'border-amber-300/90 bg-amber-950/65',
    badgeClass: 'bg-amber-700/90 text-amber-100 border-amber-300',
    glowStyle: '0 0 28px rgba(250, 204, 21, 0.34)',
  },
};

export const DUNGEON_RELICS: readonly DungeonRelicDef[] = [
  {
    id: 'feather_cape',
    name: '轻羽披风',
    emoji: '◆',
    rarity: 'common',
    synergy: 'gale',
    shortStat: '移速 +15% · 冲刺冷却 -22%',
    desc: '林鸮轻羽织成的风行披风，大幅提升机动走位与冲刺频率，轻松叠出疾风连携。',
    accent: '#93c5fd',
  },
  {
    id: 'lucky_clover',
    name: '四叶幸运草',
    emoji: '◆',
    rarity: 'common',
    synergy: 'gale',
    shortStat: '暴击 +12% · 金币 +25%',
    desc: '秘泉畔采撷的四叶幸运草，稳定拔高会心几率与金币收益，是疾风暴击流的核心拼图。',
    accent: '#4ade80',
  },
  {
    id: 'gold_magnet',
    name: '聚宝磁石',
    emoji: '◆',
    rarity: 'common',
    synergy: 'astral',
    shortStat: '拾取范围 +170px · 金币 +20%',
    desc: '地精商贩遗落的强磁星坠，自动牵引全场金币与微光结晶，加速星穹经济滚雪球。',
    accent: '#fbbf24',
  },
  {
    id: 'mana_prism',
    name: '灵能棱镜',
    emoji: '◆',
    rarity: 'common',
    synergy: 'astral',
    shortStat: '技能蓄能 +35% · 冲刺冷却 -10%',
    desc: '折射以太粒子的星穹晶核，显著加快职业技与法术蓄能，兼顾更流畅的冲刺节奏。',
    accent: '#c084fc',
  },
  {
    id: 'honey_pouch',
    name: '蜂蜜香囊',
    emoji: '◆',
    rarity: 'common',
    synergy: 'astral',
    shortStat: '生命上限 +1 · 泉水与补给回血增强',
    desc: '盛满野花蜜的毛绒香囊，提升最大生命并强化补给与泉水治愈，为星穹构筑兜底续航。',
    accent: '#f59e0b',
  },
  {
    id: 'spike_boots',
    name: '钉刺战靴',
    emoji: '◆',
    rarity: 'common',
    synergy: 'gale',
    shortStat: '下劈弹跳伤害 +45% · 移速 +6%',
    desc: '鞋底嵌有星钢倒刺的空战靴，下劈弹跳（Pogo）倾泻凌厉冲击，契合疾风高速缠斗。',
    accent: '#94a3b8',
  },
  {
    id: 'mirror_buckler',
    name: '镜面圆盾',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'frost',
    shortStat: '受击无敌帧 +55% · 生命上限 +1',
    desc: '银月祭司打造的微光镜盾，受击后展开持久折射护膜从容脱身，稳固极寒防线。',
    accent: '#38bdf8',
  },
  {
    id: 'frost_ring',
    name: '霜冻指环',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'frost',
    shortStat: '攻击附带霜缓 · 全伤 +8%',
    desc: '封印极北冰晶的银环，命中敌人即触发减速霜缓并小幅增伤，是极寒控场流派的基石。',
    accent: '#67e8f9',
  },
  {
    id: 'dash_bomb',
    name: '疾影爆弹',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'flame',
    shortStat: '冲刺遗留定时爆弹 · 冲刺冷却 -15%',
    desc: '暗影工匠的炎能机关，每次冲刺都在起点埋下定时爆弹炸飞追兵，助燃烈焰爆发节奏。',
    accent: '#fb7185',
  },
  {
    id: 'berserk_belt',
    name: '狂战腰带',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'flame',
    shortStat: '残血攻击 +55% · 移速 +8%',
    desc: '角斗士的染血束带，生命跌至危急时彻底点燃斗志，配合烈焰共鸣打出惊人反杀。',
    accent: '#ef4444',
  },
  {
    id: 'secret_compass',
    name: '秘境罗盘',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'astral',
    shortStat: '揭示隐藏宝箱 · 金币 +15% · 拾取 +80px',
    desc: '指针永远指向奇珍异宝的古铜罗盘，洞察秘境暗门与宝箱方位并扩大拾取，丰盈星穹收藏。',
    accent: '#facc15',
  },
  {
    id: 'vampire_fang',
    name: '吸血獠牙',
    emoji: '◆',
    rarity: 'epic',
    synergy: 'frost',
    shortStat: '击杀 16% 概率回血 · 全伤 +6%',
    desc: '古老夜蝠遗留的绯红晶牙，击倒魔物时概率汲取生命微光，与极寒共鸣构筑稳健续航。',
    accent: '#f43f5e',
  },
  {
    id: 'thunder_charm',
    name: '雷鸣护符',
    emoji: '◆',
    rarity: 'epic',
    synergy: 'gale',
    shortStat: '暴击触发连锁落雷 · 暴击 +10%',
    desc: '铭刻风暴符文的苍蓝护符，暴击时唤来链式天雷劈穿敌群，是疾风暴击流的质变核心。',
    accent: '#fde047',
  },
  {
    id: 'summon_crown',
    name: '唤灵王冠',
    emoji: '◆',
    rarity: 'epic',
    synergy: 'astral',
    shortStat: '召唤栏 +2 · 全伤 +8%',
    desc: '绒灵军团统帅的微型星冠，额外解锁 2 个随从栏位并鼓舞全队火力，直指星穹召唤大军。',
    accent: '#e879f9',
  },
  {
    id: 'executioner_axe',
    name: '处刑者战斧',
    emoji: '◆',
    rarity: 'epic',
    synergy: 'flame',
    shortStat: '残血(<35%)斩杀 +45% · 暴击 +8%',
    desc: '沉重锋利的微缩处刑斧徽记，对低于 35% 血量的敌人倾泻毁灭收割，与烈焰斩杀叠加倍增。',
    accent: '#fb923c',
  },
  {
    id: 'glass_cannon',
    name: '玻璃大炮',
    emoji: '◆',
    rarity: 'legendary',
    synergy: 'flame',
    shortStat: '全伤 +48% · 暴击 +12% · 生命上限 -2',
    desc: '极致脆弱却蕴含毁天灭地威能的折射晶炮，高风险换取烈焰极致爆发——无伤即瞬杀 Boss。',
    accent: '#f472b6',
  },
  {
    id: 'phoenix_ember',
    name: '凤凰余烬',
    emoji: '◆',
    rarity: 'legendary',
    synergy: 'flame',
    shortStat: '致命伤涅槃复活 · 生命上限 +1',
    desc: '永不熄灭的金色神鸟火种，遭受致命一击时化焰重生并震退四周敌人，护航烈焰险招。',
    accent: '#f97316',
  },
  {
    id: 'zenith_heart',
    name: '万刃之心',
    emoji: '◆',
    rarity: 'legendary',
    synergy: 'frost',
    shortStat: '全伤 +25% · 生命 +2 · 移速/暴击 +10% · 蓄能 +20% · 召唤栏 +1',
    desc: '汇聚二十四座生态秘境星辉的至高圣物，六维全面跃升，任何构筑拾取都能直接质变。',
    accent: '#facc15',
  },
] as const;

const RELIC_BY_ID: Record<DungeonRelicId, DungeonRelicDef> = DUNGEON_RELICS.reduce(
  (acc, relic) => {
    acc[relic.id] = relic;
    return acc;
  },
  Object.create(null) as Record<DungeonRelicId, DungeonRelicDef>
);

const VALID_RELIC_IDS = new Set<string>(DUNGEON_RELICS.map((r) => r.id));

export function getRelicDef(id: DungeonRelicId): DungeonRelicDef {
  if (
    typeof id !== 'string' ||
    !VALID_RELIC_IDS.has(id) ||
    !Object.prototype.hasOwnProperty.call(RELIC_BY_ID, id)
  ) {
    return undefined as unknown as DungeonRelicDef;
  }
  return RELIC_BY_ID[id];
}

function getRelicIdsForSynergy(synergy: RelicSynergyId): DungeonRelicId[] {
  return DUNGEON_RELICS.filter((r) => r.synergy === synergy).map((r) => r.id);
}

/**
 * Structured catalog of all 4 real in-game Build Synergy Resonances (2-piece / 4-piece)
 * with constituent relics, signature pairings, pixel icon keys, accent colors & combat tips.
 */
export const DUNGEON_BUILD_SYNERGIES: readonly DungeonBuildSynergyDef[] = [
  {
    id: 'flame',
    name: RELIC_SYNERGY_META.flame.name,
    shortName: RELIC_SYNERGY_META.flame.shortName,
    tag: '高危爆发斩杀流',
    icon: 'firework',
    accent: RELIC_SYNERGY_META.flame.hex,
    badgeBg: RELIC_SYNERGY_META.flame.badgeBg,
    badgeBorder: RELIC_SYNERGY_META.flame.badgeBorder,
    badgeText: RELIC_SYNERGY_META.flame.badgeText,
    relicIds: getRelicIdsForSynergy('flame'),
    signaturePair: ['glass_cannon', 'phoenix_ember'],
    signaturePairTitle: '玻璃凤凰险招',
    tier2Desc: RELIC_SYNERGY_META.flame.tier2Desc,
    tier4Desc: RELIC_SYNERGY_META.flame.tier4Desc,
    bonusSummary: '全伤最高 +28% · 暴击 +12% · 残血斩杀 +30%',
    recommendedClasses: '战士 / 射手（高爆发速杀）',
    combatTip:
      '「玻璃大炮 + 凤凰余烬」可抵消生命上限扣减带来的容错压力；搭配「处刑者战斧」可在 Boss 切入 P3 狂暴残血阶段瞬间收割，冲刺留弹则能在贴脸换血时持续补伤。',
  },
  {
    id: 'frost',
    name: RELIC_SYNERGY_META.frost.name,
    shortName: RELIC_SYNERGY_META.frost.shortName,
    tag: '冰盾控场续航流',
    icon: 'winter',
    accent: RELIC_SYNERGY_META.frost.hex,
    badgeBg: RELIC_SYNERGY_META.frost.badgeBg,
    badgeBorder: RELIC_SYNERGY_META.frost.badgeBorder,
    badgeText: RELIC_SYNERGY_META.frost.badgeText,
    relicIds: getRelicIdsForSynergy('frost'),
    signaturePair: ['mirror_buckler', 'vampire_fang'],
    signaturePairTitle: '霜盾吸血永动',
    tier2Desc: RELIC_SYNERGY_META.frost.tier2Desc,
    tier4Desc: RELIC_SYNERGY_META.frost.tier4Desc,
    bonusSummary: '生命上限 +2 · 无敌帧 +20% · 霜缓 · 击杀吸血 +8%',
    recommendedClasses: '全职业通用（高束缚/无尽塔首选）',
    combatTip:
      '「镜面圆盾」叠加 2 件无敌帧加成能安全穿过多段高频弹幕，配合「霜冻指环」稳定降速拉扯；凑齐 4 件后「吸血獠牙 + 万刃之心」让长线试炼续航几乎无懈可击。',
  },
  {
    id: 'gale',
    name: RELIC_SYNERGY_META.gale.name,
    shortName: RELIC_SYNERGY_META.gale.shortName,
    tag: '疾步暴击落雷流',
    icon: 'sparkle',
    accent: RELIC_SYNERGY_META.gale.hex,
    badgeBg: RELIC_SYNERGY_META.gale.badgeBg,
    badgeBorder: RELIC_SYNERGY_META.gale.badgeBorder,
    badgeText: RELIC_SYNERGY_META.gale.badgeText,
    relicIds: getRelicIdsForSynergy('gale'),
    signaturePair: ['lucky_clover', 'thunder_charm'],
    signaturePairTitle: '暴击雷链清场',
    tier2Desc: RELIC_SYNERGY_META.gale.tier2Desc,
    tier4Desc: RELIC_SYNERGY_META.gale.tier4Desc,
    bonusSummary: '移速 +18% · 冲刺冷却 -28% · 暴击 +18% · 连锁落雷',
    recommendedClasses: '射手 / 学生 / 战士下劈流',
    combatTip:
      '拥有 3 件普通品质组件，是前期最容易成型的羁绊！「四叶幸运草 + 雷鸣护符」搭配高攻速连射或「钉刺战靴」空中 Pogo 下劈，可高频触发满屏连锁落雷秒清精英群。',
  },
  {
    id: 'astral',
    name: RELIC_SYNERGY_META.astral.name,
    shortName: RELIC_SYNERGY_META.astral.shortName,
    tag: '星法召唤滚雪球流',
    icon: 'wand',
    accent: RELIC_SYNERGY_META.astral.hex,
    badgeBg: RELIC_SYNERGY_META.astral.badgeBg,
    badgeBorder: RELIC_SYNERGY_META.astral.badgeBorder,
    badgeText: RELIC_SYNERGY_META.astral.badgeText,
    relicIds: getRelicIdsForSynergy('astral'),
    signaturePair: ['mana_prism', 'summon_crown'],
    signaturePairTitle: '星冠秘法军团',
    tier2Desc: RELIC_SYNERGY_META.astral.tier2Desc,
    tier4Desc: RELIC_SYNERGY_META.astral.tier4Desc,
    bonusSummary: '技能蓄能 +35% · 金币 +45% · 全伤 +18% · 召唤栏 +1',
    recommendedClasses: '召唤师 / 法师（经济与技能循环）',
    combatTip:
      '前期优先拿「聚宝磁石 + 秘境罗盘」收割隐藏宝箱与双倍金币扫空商店；中后期配合「灵能棱镜 + 唤灵王冠」拉满 4 件共鸣，召唤上限与大招蓄能直接质变。',
  },
] as const;

/**
 * Roll `count` distinct unowned relics weighted by rarity.
 * Falls back gracefully if fewer than `count` unowned relics remain.
 */
export function rollRelicChoices(owned: DungeonRelicId[], count = 3): DungeonRelicDef[] {
  const safeOwned = Array.isArray(owned) ? owned : [];
  const ownedSet = new Set<DungeonRelicId>(safeOwned);
  const pool = DUNGEON_RELICS.filter((r) => !ownedSet.has(r.id));
  const picks: DungeonRelicDef[] = [];
  const target = Math.max(0, Math.min(count, pool.length));

  while (picks.length < target && pool.length > 0) {
    const totalWeight = pool.reduce(
      (sum, relic) => sum + RELIC_RARITY_META[relic.rarity].weight,
      0
    );
    let roll = Math.random() * totalWeight;
    let chosenIdx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= RELIC_RARITY_META[pool[i].rarity].weight;
      if (roll <= 0) {
        chosenIdx = i;
        break;
      }
    }
    const [picked] = pool.splice(chosenIdx, 1);
    if (picked) picks.push(picked);
  }

  return picks;
}

/**
 * Compute active 2-piece / 4-piece Build Synergies from currently owned relics.
 */
export function computeActiveRelicSynergies(
  owned: DungeonRelicId[]
): ActiveRelicSynergy[] {
  const uniqueOwned = new Set<DungeonRelicId>(Array.isArray(owned) ? owned : []);
  const counts: Record<RelicSynergyId, number> = {
    flame: 0,
    frost: 0,
    gale: 0,
    astral: 0,
  };
  for (const id of uniqueOwned) {
    if (
      typeof id !== 'string' ||
      !VALID_RELIC_IDS.has(id) ||
      !Object.prototype.hasOwnProperty.call(RELIC_BY_ID, id)
    ) {
      continue;
    }
    const def = RELIC_BY_ID[id];
    if (def) counts[def.synergy] += 1;
  }
  const order: RelicSynergyId[] = ['flame', 'frost', 'gale', 'astral'];
  return order
    .map((id) => {
      const count = counts[id];
      const meta = RELIC_SYNERGY_META[id];
      const activeTier: 0 | 2 | 4 = count >= 4 ? 4 : count >= 2 ? 2 : 0;
      return {
        id,
        meta,
        count,
        activeTier,
        activeDesc: activeTier === 4 ? meta.tier4Desc : activeTier === 2 ? meta.tier2Desc : '',
      };
    })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.activeTier - a.activeTier || b.count - a.count);
}

/**
 * Pure, Node-testable mapper from owned relic IDs to active elemental synergy
 * visual profiles (2-piece & 4-piece) derived directly from `DUNGEON_BUILD_SYNERGIES`.
 * Sorted highest tier first, then highest piece count, then catalog order.
 */
export function getActiveSynergyVisualProfiles(
  ownedRelicIds: readonly string[]
): SynergyVisualProfile[] {
  const safeOwned = Array.isArray(ownedRelicIds) ? ownedRelicIds : [];
  if (safeOwned.length === 0) return [];
  const uniqueOwned = new Set<string>(safeOwned);

  const matched: Array<{
    profile: SynergyVisualProfile;
    count: number;
    orderIndex: number;
  }> = [];

  DUNGEON_BUILD_SYNERGIES.forEach((syn, orderIndex) => {
    let count = 0;
    for (const relicId of syn.relicIds) {
      if (uniqueOwned.has(relicId)) count += 1;
    }
    if (count < 2) return;
    const tier: 2 | 4 = count >= 4 ? 4 : 2;
    const cfg = SYNERGY_VISUAL_CONFIG[syn.id];
    matched.push({
      count,
      orderIndex,
      profile: {
        synergyId: syn.id,
        element: cfg.element,
        tier,
        name: syn.name,
        calloutLabel: `${cfg.resonanceTitle} ${tier}件`,
        primaryHex: syn.accent,
        secondaryHex: cfg.secondaryHex,
      },
    });
  });

  matched.sort(
    (a, b) =>
      b.profile.tier - a.profile.tier ||
      b.count - a.count ||
      a.orderIndex - b.orderIndex
  );

  return matched.map((m) => m.profile);
}

/**
 * Compare previous vs next owned relic IDs and return synergy profiles that
 * newly activated (tier 2/4) or upgraded from tier 2 to tier 4.
 */
export function detectTriggeredSynergyProfiles(
  prevOwnedRelicIds: readonly string[],
  nextOwnedRelicIds: readonly string[]
): SynergyVisualProfile[] {
  const safePrev = Array.isArray(prevOwnedRelicIds) ? prevOwnedRelicIds : [];
  const safeNext = Array.isArray(nextOwnedRelicIds) ? nextOwnedRelicIds : [];
  const prevProfiles = getActiveSynergyVisualProfiles(safePrev);
  const nextProfiles = getActiveSynergyVisualProfiles(safeNext);
  const prevTierById = new Map<string, 2 | 4>();
  for (const p of prevProfiles) {
    prevTierById.set(p.synergyId, p.tier);
  }
  return nextProfiles.filter((p) => {
    const prevTier = prevTierById.get(p.synergyId) ?? 0;
    return p.tier > prevTier;
  });
}

/**
 * Compute aggregated gameplay bonuses from the player's currently owned relics
 * (including automatic 2-piece & 4-piece Build Synergy Resonance bonuses).
 */
export function computeRelicBonuses(owned: DungeonRelicId[]): RelicBonuses {
  const bonuses: RelicBonuses = {
    dmgMult: 1,
    lowHpDmgBonus: 0,
    executeBonus: 0,
    critBonus: 0,
    speedMult: 1,
    dashCdMult: 1,
    goldMult: 1,
    chargeSpeedMult: 1,
    extraSummonSlots: 0,
    extraMaxHp: 0,
    pogoDmgMult: 1,
    invulnMult: 1,
    lifestealOnKillChance: 0,
    magnetRadius: 0,
    hasPhoenix: false,
    hasDashBomb: false,
    hasThunderCrit: false,
    hasFrostHit: false,
    hasHoneyBonus: false,
    hasSecretCompass: false,
  };

  const safeOwned = Array.isArray(owned) ? owned : [];
  const uniqueOwned = new Set<DungeonRelicId>(safeOwned);

  for (const id of uniqueOwned) {
    switch (id) {
      case 'vampire_fang':
        bonuses.lifestealOnKillChance += 0.16;
        bonuses.dmgMult *= 1.06;
        break;
      case 'thunder_charm':
        bonuses.hasThunderCrit = true;
        bonuses.critBonus += 0.1;
        break;
      case 'glass_cannon':
        bonuses.dmgMult *= 1.48;
        bonuses.critBonus += 0.12;
        bonuses.extraMaxHp -= 2;
        break;
      case 'feather_cape':
        bonuses.speedMult *= 1.15;
        bonuses.dashCdMult *= 0.78;
        break;
      case 'mirror_buckler':
        bonuses.invulnMult *= 1.55;
        bonuses.extraMaxHp += 1;
        break;
      case 'lucky_clover':
        bonuses.critBonus += 0.12;
        bonuses.goldMult *= 1.25;
        break;
      case 'phoenix_ember':
        bonuses.hasPhoenix = true;
        bonuses.extraMaxHp += 1;
        break;
      case 'frost_ring':
        bonuses.hasFrostHit = true;
        bonuses.dmgMult *= 1.08;
        break;
      case 'gold_magnet':
        bonuses.magnetRadius += 170;
        bonuses.goldMult *= 1.2;
        break;
      case 'summon_crown':
        bonuses.extraSummonSlots += 2;
        bonuses.dmgMult *= 1.08;
        break;
      case 'dash_bomb':
        bonuses.hasDashBomb = true;
        bonuses.dashCdMult *= 0.85;
        break;
      case 'berserk_belt':
        bonuses.lowHpDmgBonus += 0.55;
        bonuses.speedMult *= 1.08;
        break;
      case 'mana_prism':
        bonuses.chargeSpeedMult *= 1.35;
        bonuses.dashCdMult *= 0.9;
        break;
      case 'honey_pouch':
        bonuses.hasHoneyBonus = true;
        bonuses.extraMaxHp += 1;
        break;
      case 'spike_boots':
        bonuses.pogoDmgMult *= 1.45;
        bonuses.speedMult *= 1.06;
        break;
      case 'executioner_axe':
        bonuses.executeBonus += 0.45;
        bonuses.critBonus += 0.08;
        break;
      case 'secret_compass':
        bonuses.hasSecretCompass = true;
        bonuses.goldMult *= 1.15;
        bonuses.magnetRadius += 80;
        break;
      case 'zenith_heart':
        bonuses.dmgMult *= 1.25;
        bonuses.extraMaxHp += 2;
        bonuses.speedMult *= 1.1;
        bonuses.critBonus += 0.1;
        bonuses.chargeSpeedMult *= 1.2;
        bonuses.extraSummonSlots += 1;
        break;
    }
  }

  // Apply 2-piece & 4-piece Build Synergy Resonance Bonuses
  const activeSynergies = computeActiveRelicSynergies(Array.from(uniqueOwned));
  for (const syn of activeSynergies) {
    if (syn.activeTier === 0) continue;
    switch (syn.id) {
      case 'flame':
        if (syn.activeTier === 4) {
          bonuses.dmgMult *= 1.28;
          bonuses.critBonus += 0.12;
          bonuses.executeBonus += 0.3;
        } else {
          bonuses.dmgMult *= 1.12;
          bonuses.executeBonus += 0.15;
        }
        break;
      case 'frost':
        bonuses.hasFrostHit = true;
        bonuses.invulnMult *= 1.2;
        if (syn.activeTier === 4) {
          bonuses.extraMaxHp += 2;
          bonuses.lifestealOnKillChance += 0.08;
          bonuses.dmgMult *= 1.15;
        } else {
          bonuses.extraMaxHp += 1;
        }
        break;
      case 'gale':
        if (syn.activeTier === 4) {
          bonuses.speedMult *= 1.18;
          bonuses.dashCdMult *= 0.72;
          bonuses.critBonus += 0.18;
          bonuses.hasThunderCrit = true;
        } else {
          bonuses.speedMult *= 1.1;
          bonuses.dashCdMult *= 0.85;
          bonuses.critBonus += 0.08;
        }
        break;
      case 'astral':
        bonuses.extraSummonSlots += 1;
        if (syn.activeTier === 4) {
          bonuses.chargeSpeedMult *= 1.35;
          bonuses.goldMult *= 1.45;
          bonuses.dmgMult *= 1.18;
        } else {
          bonuses.chargeSpeedMult *= 1.18;
          bonuses.goldMult *= 1.2;
        }
        break;
    }
  }

  // Keep multipliers cleanly bounded and rounded to avoid floating-point noise
  bonuses.dmgMult = Number(bonuses.dmgMult.toFixed(3));
  bonuses.speedMult = Number(Math.min(1.85, bonuses.speedMult).toFixed(3));
  bonuses.dashCdMult = Number(Math.max(0.42, bonuses.dashCdMult).toFixed(3));
  bonuses.goldMult = Number(bonuses.goldMult.toFixed(3));
  bonuses.chargeSpeedMult = Number(bonuses.chargeSpeedMult.toFixed(3));
  bonuses.pogoDmgMult = Number(bonuses.pogoDmgMult.toFixed(3));
  bonuses.invulnMult = Number(bonuses.invulnMult.toFixed(3));
  bonuses.critBonus = Number(Math.min(0.85, bonuses.critBonus).toFixed(3));
  bonuses.lifestealOnKillChance = Number(
    Math.min(0.5, bonuses.lifestealOnKillChance).toFixed(3)
  );

  return bonuses;
}

// ============================================================================
// Persistent Discovered Relics Tracker (localStorage)
// ============================================================================
export const DISCOVERED_RELICS_STORAGE_KEY = 'dongdong_dungeon_relics_v1';

export function loadDiscoveredRelics(): DungeonRelicId[] {
  if (typeof window === 'undefined') return [];
  try {
    const storage = window.localStorage;
    if (!storage) return [];
    const raw = storage.getItem(DISCOVERED_RELICS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<DungeonRelicId>();
    for (const item of parsed) {
      if (typeof item === 'string' && VALID_RELIC_IDS.has(item)) {
        seen.add(item as DungeonRelicId);
      }
    }
    return Array.from(seen);
  } catch {
    return [];
  }
}

export function markRelicDiscovered(id: DungeonRelicId): DungeonRelicId[] {
  const current = loadDiscoveredRelics();
  if (!VALID_RELIC_IDS.has(id)) return current;
  if (current.includes(id)) return current;
  const next = [...current, id];
  if (typeof window !== 'undefined') {
    try {
      const storage = window.localStorage;
      if (!storage) return current;
      storage.setItem(DISCOVERED_RELICS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      return current;
    }
    try {
      window.dispatchEvent(new Event('dongdong:achievement-check'));
    } catch {
      // Ignore event dispatch errors in restricted environments
    }
  }
  return next;
}

export interface RelicRarityDiscoveryStat {
  rarity: RelicRarity;
  discovered: number;
  total: number;
  percent: number;
}

export interface RelicDiscoveryStats {
  discovered: number;
  total: number;
  percent: number;
  byRarity: Record<RelicRarity, RelicRarityDiscoveryStat>;
}

/**
 * Compute live relic discovery completion stats overall and per rarity tier.
 * Optionally merges in-run owned relics so newly picked relics count immediately.
 */
export function getRelicDiscoveryStats(
  discoveredIds?: Iterable<DungeonRelicId>,
  ownedIds?: Iterable<DungeonRelicId>
): RelicDiscoveryStats {
  const combined = new Set<DungeonRelicId>(
    discoveredIds ? discoveredIds : loadDiscoveredRelics()
  );
  if (ownedIds) {
    for (const id of ownedIds) {
      if (VALID_RELIC_IDS.has(id)) combined.add(id);
    }
  }

  const byRarity: Record<RelicRarity, RelicRarityDiscoveryStat> = {
    common: { rarity: 'common', discovered: 0, total: 0, percent: 0 },
    rare: { rarity: 'rare', discovered: 0, total: 0, percent: 0 },
    epic: { rarity: 'epic', discovered: 0, total: 0, percent: 0 },
    legendary: { rarity: 'legendary', discovered: 0, total: 0, percent: 0 },
  };

  let discovered = 0;
  for (const relic of DUNGEON_RELICS) {
    const bucket = byRarity[relic.rarity];
    bucket.total += 1;
    if (combined.has(relic.id)) {
      bucket.discovered += 1;
      discovered += 1;
    }
  }

  for (const rarity of RELIC_RARITY_ORDER) {
    const bucket = byRarity[rarity];
    bucket.percent =
      bucket.total > 0 ? Math.round((bucket.discovered / bucket.total) * 100) : 0;
  }

  const total = DUNGEON_RELICS.length;
  const percent = total > 0 ? Math.round((discovered / total) * 100) : 0;

  return {
    discovered,
    total,
    percent,
    byRarity,
  };
}
