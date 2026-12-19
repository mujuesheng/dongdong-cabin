// ============================================================================
// Roguelike Relic / Charm System for 《福瑞的地牢冒险》
// Inspired by Hollow Knight Charms, Dead Cells Mutations & Soul Knight Buffs
// ============================================================================

export type RelicRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type RelicSynergyId = 'flame' | 'frost' | 'gale' | 'astral';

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

export const RELIC_SYNERGY_META: Readonly<Record<RelicSynergyId, RelicSynergyMeta>> = {
  flame: {
    id: 'flame',
    name: '烈焰狂潮',
    shortName: '烈焰',
    hex: '#fb923c',
    badgeBg: 'rgba(154, 52, 18, 0.78)',
    badgeBorder: '#fb923c',
    badgeText: '#ffedd5',
    tier2Desc: '全伤 +12% · 残血斩杀 +15%',
    tier4Desc: '全伤 +28% · 暴击 +12% · 残血斩杀 +30%',
  },
  frost: {
    id: 'frost',
    name: '极寒星盾',
    shortName: '极寒',
    hex: '#38bdf8',
    badgeBg: 'rgba(12, 74, 110, 0.78)',
    badgeBorder: '#38bdf8',
    badgeText: '#e0f2fe',
    tier2Desc: '最大生命 +1 · 无敌帧 +20% · 附带霜缓',
    tier4Desc: '最大生命 +2 · 击杀吸血 +8% · 全伤 +15%',
  },
  gale: {
    id: 'gale',
    name: '疾风雷影',
    shortName: '疾风',
    hex: '#facc15',
    badgeBg: 'rgba(113, 63, 18, 0.78)',
    badgeBorder: '#facc15',
    badgeText: '#fef9c3',
    tier2Desc: '移速 +10% · 冲刺CD -15% · 暴击 +8%',
    tier4Desc: '移速 +18% · 冲刺CD -28% · 暴击 +18% · 落雷暴击',
  },
  astral: {
    id: 'astral',
    name: '星穹秘宝',
    shortName: '星穹',
    hex: '#c084fc',
    badgeBg: 'rgba(88, 28, 135, 0.78)',
    badgeBorder: '#c084fc',
    badgeText: '#f3e8ff',
    tier2Desc: '蓄能 +18% · 金币 +20% · 召唤栏 +1',
    tier4Desc: '蓄能 +35% · 金币 +45% · 全伤 +18% · 召唤栏 +1',
  },
};

export interface ActiveRelicSynergy {
  id: RelicSynergyId;
  meta: RelicSynergyMeta;
  count: number;
  activeTier: 0 | 2 | 4;
  activeDesc: string;
}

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
    desc: '由林间猫头鹰换下的轻盈尾羽织成，大幅提升走位敏捷度并缩短冲刺间隔。',
    accent: '#93c5fd',
  },
  {
    id: 'lucky_clover',
    name: '四叶幸运草',
    emoji: '◆',
    rarity: 'common',
    synergy: 'gale',
    shortStat: '暴击 +12% · 金币 +25%',
    desc: '生长在绒森古林秘泉旁的四叶草，让每一击都更容易触发会心并收获更多战利品。',
    accent: '#4ade80',
  },
  {
    id: 'gold_magnet',
    name: '聚宝磁石',
    emoji: '◆',
    rarity: 'common',
    synergy: 'astral',
    shortStat: '吸附 +170px · 金币 +20%',
    desc: '地精商贩遗落的强磁吊坠，自动将散落全场的金币与微光结晶牵引至身旁。',
    accent: '#fbbf24',
  },
  {
    id: 'mana_prism',
    name: '灵能棱镜',
    emoji: '◆',
    rarity: 'common',
    synergy: 'astral',
    shortStat: '充能 +35% · 冲刺冷却 -10%',
    desc: '能将散逸的以太粒子折射聚焦的晶核，显著加快职业技与法术蓄能速度。',
    accent: '#c084fc',
  },
  {
    id: 'honey_pouch',
    name: '蜂蜜香囊',
    emoji: '◆',
    rarity: 'common',
    synergy: 'astral',
    shortStat: '最大生命 +1 · 回复增益',
    desc: '装满金黄野花蜜的毛绒小袋，提升最大生命并强化补给品与泉水的治愈效果。',
    accent: '#f59e0b',
  },
  {
    id: 'spike_boots',
    name: '钉刺战靴',
    emoji: '◆',
    rarity: 'common',
    synergy: 'gale',
    shortStat: '下劈伤害 +45% · 移速 +6%',
    desc: '鞋底嵌有星钢倒刺的空战靴，踩踏与下劈弹跳（Pogo）时倾泻更凌厉的冲击力。',
    accent: '#94a3b8',
  },
  {
    id: 'mirror_buckler',
    name: '镜面圆盾',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'frost',
    shortStat: '无敌帧 +55% · 最大生命 +1',
    desc: '银月祭司打造的微光镜盾，受击后形成持久折射护膜，从容脱离密集弹幕。',
    accent: '#38bdf8',
  },
  {
    id: 'frost_ring',
    name: '霜冻指环',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'frost',
    shortStat: '攻击附带霜缓 · 伤害 +8%',
    desc: '封印着极北冰晶的银环，命中敌人时令其短暂冰缓，同时略微提升输出威力。',
    accent: '#67e8f9',
  },
  {
    id: 'dash_bomb',
    name: '疾影爆弹',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'flame',
    shortStat: '冲刺遗留爆弹 · 冷却 -15%',
    desc: '暗影工匠的得意机关：每次冲刺都在起点留下一枚定时微光爆弹炸飞追兵。',
    accent: '#fb7185',
  },
  {
    id: 'berserk_belt',
    name: '狂战腰带',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'flame',
    shortStat: '残血伤害 +55% · 移速 +8%',
    desc: '兽族角斗士的染血束带，生命值跌至危急时彻底点燃斗志，爆发惊人反杀伤害。',
    accent: '#ef4444',
  },
  {
    id: 'secret_compass',
    name: '秘境罗盘',
    emoji: '◆',
    rarity: 'rare',
    synergy: 'astral',
    shortStat: '揭示秘境宝箱 · 金币 +15%',
    desc: '指针永远朝向奇珍异宝的古铜罗盘，洞察隐藏房间与宝箱方位并扩大拾取范围。',
    accent: '#facc15',
  },
  {
    id: 'vampire_fang',
    name: '吸血獠牙',
    emoji: '◆',
    rarity: 'epic',
    synergy: 'frost',
    shortStat: '击杀 16% 吸血 · 伤害 +6%',
    desc: '古老夜蝠留下的绯红晶牙，击倒魔物时汲取生命微光回复自身体力。',
    accent: '#f43f5e',
  },
  {
    id: 'thunder_charm',
    name: '雷鸣护符',
    emoji: '◆',
    rarity: 'epic',
    synergy: 'gale',
    shortStat: '暴击落雷连锁 · 暴击 +10%',
    desc: '铭刻风暴符文的苍蓝护符，打出暴击时召来天雷电弧在敌群间弹跳肆虐。',
    accent: '#fde047',
  },
  {
    id: 'summon_crown',
    name: '唤灵王冠',
    emoji: '◆',
    rarity: 'epic',
    synergy: 'astral',
    shortStat: '召唤栏 +2 · 全伤害 +8%',
    desc: '象征绒灵军团统帅的微型星冠，额外解锁 2 个随从栏位并鼓舞全队火力。',
    accent: '#e879f9',
  },
  {
    id: 'executioner_axe',
    name: '处刑者战斧',
    emoji: '◆',
    rarity: 'epic',
    synergy: 'flame',
    shortStat: '残血斩杀 +45% · 暴击 +8%',
    desc: '沉重而锋利的微缩处刑斧徽记，对生命值低于 35% 的敌人造成毁灭性收割伤害。',
    accent: '#fb923c',
  },
  {
    id: 'glass_cannon',
    name: '玻璃大炮',
    emoji: '◆',
    rarity: 'legendary',
    synergy: 'flame',
    shortStat: '伤害 +48% · 暴击 +12% · 生命 -2',
    desc: '极致脆弱却蕴含毁天灭地能量的折射晶炮——只要不被碰倒，Boss 也会瞬间蒸发。',
    accent: '#f472b6',
  },
  {
    id: 'phoenix_ember',
    name: '凤凰余烬',
    emoji: '◆',
    rarity: 'legendary',
    synergy: 'flame',
    shortStat: '致命时涅槃复活 · 最大生命 +1',
    desc: '永不熄灭的金色神鸟火种，遭受致命一击时化焰重生并震退四周全部敌人。',
    accent: '#f97316',
  },
  {
    id: 'zenith_heart',
    name: '万刃之心',
    emoji: '◆',
    rarity: 'legendary',
    synergy: 'frost',
    shortStat: '伤害 +25% · 生命 +2 · 全维强化',
    desc: '汇聚二十四座生态秘境星辉的至高圣物，全面增幅攻击、生命、移速、暴击、充能与召唤上限。',
    accent: '#facc15',
  },
] as const;

const RELIC_BY_ID: Record<DungeonRelicId, DungeonRelicDef> = DUNGEON_RELICS.reduce(
  (acc, relic) => {
    acc[relic.id] = relic;
    return acc;
  },
  {} as Record<DungeonRelicId, DungeonRelicDef>
);

const VALID_RELIC_IDS = new Set<string>(DUNGEON_RELICS.map((r) => r.id));

export function getRelicDef(id: DungeonRelicId): DungeonRelicDef {
  return RELIC_BY_ID[id];
}

/**
 * Roll `count` distinct unowned relics weighted by rarity.
 * Falls back gracefully if fewer than `count` unowned relics remain.
 */
export function rollRelicChoices(owned: DungeonRelicId[], count = 3): DungeonRelicDef[] {
  const ownedSet = new Set<DungeonRelicId>(owned);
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
  const uniqueOwned = new Set<DungeonRelicId>(owned);
  const counts: Record<RelicSynergyId, number> = {
    flame: 0,
    frost: 0,
    gale: 0,
    astral: 0,
  };
  for (const id of uniqueOwned) {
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

  const uniqueOwned = new Set<DungeonRelicId>(owned);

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
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(DISCOVERED_RELICS_STORAGE_KEY);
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
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(DISCOVERED_RELICS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  return next;
}
