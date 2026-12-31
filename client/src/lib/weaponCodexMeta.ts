import type {
  FurryClassId,
  FurryWeaponDef,
  WeaponBehavior,
  WeaponRarity,
  WeaponShape,
  WhipEffectKind,
} from './furryWeapons';

export type WeaponSortMode = 'default' | 'dps' | 'damage' | 'rarity';

export interface WeaponComboMatch {
  id: string;
  name: string;
  partnerHint: string;
}

export interface WeaponCodexInsight {
  estimatedDps: number;
  speedLabel: string;
  rangeTier: string;
  archetypeTags: string[];
  quirkSummary: string | null;
  comboMatches: WeaponComboMatch[];
}

export type WeaponCodexInput = Pick<
  FurryWeaponDef,
  | 'id'
  | 'classId'
  | 'name'
  | 'enName'
  | 'rarity'
  | 'damage'
  | 'cooldown'
  | 'range'
  | 'supportsPogo'
  | 'attackStyle'
  | 'weaponShape'
  | 'behavior'
> &
  Partial<
    Pick<
      FurryWeaponDef,
      | 'projectileCount'
      | 'pierce'
      | 'bounces'
      | 'explosionRadius'
      | 'chainJumps'
      | 'burn'
      | 'homing'
      | 'rainbow'
      | 'lifestealChance'
      | 'minionKind'
      | 'whipEffect'
      | 'whipTagBonus'
      | 'meteorStyle'
    >
  >;

export const WEAPON_SORT_OPTIONS: readonly { id: WeaponSortMode; label: string }[] = [
  { id: 'default', label: '默认' },
  { id: 'dps', label: '按 DPS' },
  { id: 'damage', label: '按单发伤害' },
  { id: 'rarity', label: '按稀有度' },
] as const;

const RARITY_RANK: Record<WeaponRarity, number> = Object.assign(
  Object.create(null),
  {
    common: 0,
    fine: 1,
    epic: 2,
    legendary: 3,
  }
);

type QuirkKey =
  | 'cameraFlash'
  | 'skateboardBoost'
  | 'grapplingHook'
  | 'boomerangShield'
  | 'umbrellaGlide'
  | 'batReflect'
  | 'broomHover'
  | 'musicRhythm'
  | 'swiftBackstab'
  | 'sweetSnack'
  | 'heavyPoise'
  | 'arcaneFlow'
  | 'none';

const QUIRK_SUMMARIES: Record<Exclude<QuirkKey, 'none'>, string> = {
  cameraFlash: '定格闪光：每3击定身冻结1.8秒并附加易伤',
  skateboardBoost: '滑板涡轮：奔跑+30%加速与翻板高跳撞击',
  grapplingHook: '疾行钩爪：钩爪拉拽突袭并触发必暴一击',
  boomerangShield: '回旋飞盾：每2击掷出贯穿回旋盾消弹',
  umbrellaGlide: '撑伞滑翔：空中长按跳跃撑伞缓降微调',
  batReflect: '全垒打反弹：近战挥击抽打反弹敌方弹幕',
  broomHover: '御帚悬停：移速+10%且冲刺后低重力滑行',
  musicRhythm: '节拍共鸣：每4拍音波消弹并提速+16%',
  swiftBackstab: '疾风背刺：移速+12%且背刺必触发暴击（1.6×起）',
  sweetSnack: '甜蜜补给：每3杀回14灵魂，每10杀回+1生命',
  heavyPoise: '重武霸体：重击挥舞与下砸获金色霸体抗击退',
  arcaneFlow: '魔能涌流：手持持续缓慢回复灵魂能量',
};

const BEHAVIOR_TAG_MAP: Record<WeaponBehavior, string> = Object.assign(
  Object.create(null) as Record<WeaponBehavior, string>,
  {
    meleeSlash: '连斩',
    meleeWave: '剑气',
    meleeBounceCat: '弹射剑',
    meleeZenith: '万刃环绕',
    meleeSlam: '重砸',
    meleeFlurry: '疾刺',
    meleeLifesteal: '噬血',
    rangedSingle: '点射',
    rangedSpread: '散射',
    rangedPierce: '穿透',
    rangedRapid: '连射',
    rangedRail: '狙击',
    rangedExplosive: '爆破',
    rangedBounce: '跳弹',
    rangedLaser: '光束',
    mageBolt: '奥弹',
    mageBounce: '折跃',
    mageFan: '扇幕',
    mageMeteor: '星落',
    mageChain: '雷链',
    mageBlackHole: '引力场',
    mageHoming: '制导',
    mageMultiLaser: '棱镜光束',
    summonMinion: '灵兽召唤',
    summonWhip: '标记鞭',
  }
);

function getRarityRank(rarity: WeaponRarity): number {
  return Object.prototype.hasOwnProperty.call(RARITY_RANK, rarity)
    ? RARITY_RANK[rarity]
    : 0;
}

/** Matches getWarriorRarityRangeMult in furryWeapons.ts (1x / 1.5x / 2x / 2.5x). */
export function getEffectiveWeaponRange(
  weapon: Pick<WeaponCodexInput, 'classId' | 'attackStyle' | 'rarity' | 'range'>
): number {
  if (!weapon || typeof weapon !== 'object') return 0;
  const baseRange = Number.isFinite(weapon.range) && weapon.range > 0 ? weapon.range : 0;
  if (weapon.classId === 'warrior' && weapon.attackStyle === 'melee') {
    const mult = 1 + getRarityRank(weapon.rarity) * 0.5;
    return Math.round(baseRange * mult);
  }
  return Math.round(baseRange);
}

/**
 * Estimates sustained single-target burst DPS = damage * hitsPerBurst / cooldownSec,
 * guarded against zero, negative, or non-finite values.
 */
export function estimateWeaponDps(
  weapon: Pick<WeaponCodexInput, 'damage' | 'cooldown' | 'projectileCount'>
): number {
  if (!weapon || typeof weapon !== 'object') return 0;
  const dmg = typeof weapon.damage === 'number' && Number.isFinite(weapon.damage) ? weapon.damage : 0;
  const cdMs =
    typeof weapon.cooldown === 'number' && Number.isFinite(weapon.cooldown) ? weapon.cooldown : 0;
  if (dmg <= 0 || cdMs <= 0) return 0;

  const rawHits =
    typeof weapon.projectileCount === 'number' && Number.isFinite(weapon.projectileCount)
      ? Math.floor(weapon.projectileCount)
      : 1;
  const hitsPerBurst = Math.max(1, rawHits);
  const cooldownSec = cdMs / 1000;
  if (cooldownSec <= 0) return 0;

  const rawDps = (dmg * hitsPerBurst) / cooldownSec;
  if (!Number.isFinite(rawDps) || rawDps < 0) return 0;
  return Math.round(rawDps * 10) / 10;
}

export function classifyWeaponSpeed(cooldownMs: number): string {
  if (!Number.isFinite(cooldownMs) || cooldownMs <= 0) return '均衡';
  if (cooldownMs <= 165) return '极速';
  if (cooldownMs <= 265) return '迅捷';
  if (cooldownMs <= 360) return '均衡';
  return '重击';
}

export function classifyWeaponRange(effectiveRange: number): string {
  if (!Number.isFinite(effectiveRange) || effectiveRange <= 115) return '近身';
  if (effectiveRange <= 280) return '中距';
  if (effectiveRange <= 520) return '远程';
  return '全域';
}

/**
 * Pure mirror of getWeaponQuirk() in weaponQuirksAndCombos.ts so this module
 * stays zero-dependency and directly testable in Node.
 */
function resolveQuirkKey(
  weapon: Pick<WeaponCodexInput, 'id' | 'name' | 'enName' | 'weaponShape' | 'behavior'> &
    Partial<Pick<WeaponCodexInput, 'attackStyle'>>
): QuirkKey {
  if (!weapon || typeof weapon !== 'object') return 'none';
  const rawId = typeof weapon.id === 'string' ? weapon.id : '';
  const rawName = typeof weapon.name === 'string' ? weapon.name : '';
  const rawEnName = typeof weapon.enName === 'string' ? weapon.enName : '';
  const splitId = rawId.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  const key = `${splitId} ${rawName} ${rawEnName}`.toLowerCase();
  const shape: WeaponShape = weapon.weaponShape;

  if (
    key.includes('camera') ||
    key.includes('polaroid') ||
    key.includes('projector') ||
    /flash\s*light/.test(key) ||
    key.includes('相机') ||
    key.includes('拍立得') ||
    key.includes('闪光灯') ||
    key.includes('投影仪') ||
    key.includes('手电筒')
  ) {
    return 'cameraFlash';
  }
  if (
    /skate\s*board/.test(key) ||
    key.includes('skate') ||
    key.includes('roller') ||
    key.includes('scooter') ||
    /hover\s*board/.test(key) ||
    key.includes('滑板') ||
    key.includes('轮滑') ||
    key.includes('旱冰')
  ) {
    return 'skateboardBoost';
  }
  if (
    key.includes('grapple') ||
    /\bhook\b/.test(key) ||
    key.includes('anchor') ||
    key.includes('钩爪') ||
    key.includes('抓钩') ||
    key.includes('铁锚') ||
    key.includes('锁链')
  ) {
    return 'grapplingHook';
  }
  if (
    shape === 'pan' ||
    key.includes('shield') ||
    key.includes('aegis') ||
    key.includes('frisbee') ||
    key.includes('回旋盾') ||
    key.includes('神盾') ||
    key.includes('圆盾') ||
    key.includes('盾') ||
    key.includes('飞盘') ||
    key.includes('平底锅') ||
    key.includes('锅盖')
  ) {
    return 'boomerangShield';
  }
  if (
    shape === 'umbrella' ||
    key.includes('umbrella') ||
    key.includes('parasol') ||
    key.includes('伞')
  ) {
    return 'umbrellaGlide';
  }
  if (
    (weapon.attackStyle === 'melee' || weapon.behavior === 'summonWhip') &&
    (shape === 'bat' ||
      shape === 'racket' ||
      key.includes('baseball') ||
      key.includes('racket') ||
      key.includes('tennis') ||
      /ping[\s-]*pong/.test(key) ||
      key.includes('badminton') ||
      /\bgolf\b/.test(key) ||
      key.includes('hockey') ||
      key.includes('棒球') ||
      key.includes('球拍') ||
      key.includes('球棍') ||
      key.includes('网球') ||
      key.includes('乒乓') ||
      key.includes('羽毛球') ||
      key.includes('高尔夫'))
  ) {
    return 'batReflect';
  }
  if (
    shape === 'broom' ||
    key.includes('broom') ||
    /\bmop\b/.test(key) ||
    key.includes('扫把') ||
    key.includes('扫帚') ||
    key.includes('拖把')
  ) {
    return 'broomHover';
  }
  if (
    shape === 'guitar' ||
    shape === 'megaphone' ||
    shape === 'whistle' ||
    shape === 'trumpet' ||
    key.includes('trumpet') ||
    /\bhorn\b/.test(key) ||
    key.includes('flute') ||
    key.includes('violin') ||
    key.includes('piano') ||
    /\bdrum\b/.test(key) ||
    key.includes('ukulele') ||
    /\bsax/.test(key) ||
    key.includes('喇叭') ||
    key.includes('吉他') ||
    key.includes('哨') ||
    key.includes('小提琴') ||
    key.includes('长笛') ||
    key.includes('音叉') ||
    key.includes('鼓')
  ) {
    return 'musicRhythm';
  }
  if (
    shape === 'scissors' ||
    shape === 'dagger' ||
    key.includes('dagger') ||
    key.includes('scissor') ||
    key.includes('kunai') ||
    key.includes('剪刀') ||
    key.includes('匕首') ||
    key.includes('苦无') ||
    key.includes('利爪')
  ) {
    return 'swiftBackstab';
  }
  if (
    shape === 'fruit' ||
    key.includes('fruit') ||
    key.includes('berry') ||
    /\bapple\b|pineapple/.test(key) ||
    key.includes('banana') ||
    key.includes('melon') ||
    key.includes('peach') ||
    key.includes('lemon') ||
    key.includes('orange') ||
    key.includes('grape') ||
    key.includes('donut') ||
    key.includes('candy') ||
    key.includes('lollipop') ||
    /\bcake\b/.test(key) ||
    /\bmilk\b/.test(key) ||
    key.includes('boba') ||
    /\btea(?:pot)?\b/.test(key) ||
    key.includes('果') ||
    key.includes('瓜') ||
    key.includes('莓') ||
    key.includes('桃') ||
    key.includes('柠') ||
    key.includes('糖') ||
    key.includes('甜甜圈') ||
    key.includes('蛋糕') ||
    key.includes('奶茶')
  ) {
    return 'sweetSnack';
  }
  if (
    weapon.attackStyle === 'melee' &&
    (shape === 'axe' ||
      shape === 'greatsword' ||
      weapon.behavior === 'meleeSlam' ||
      key.includes('hammer') ||
      key.includes('mallet') ||
      key.includes('锤') ||
      key.includes('重斧') ||
      key.includes('巨剑'))
  ) {
    return 'heavyPoise';
  }
  if (
    shape === 'book' ||
    shape === 'flask' ||
    key.includes('tome') ||
    key.includes('grimoire') ||
    key.includes('秘典') ||
    key.includes('魔典') ||
    key.includes('烧瓶') ||
    key.includes('课本') ||
    key.includes('词典')
  ) {
    return 'arcaneFlow';
  }

  return 'none';
}

export function resolveWeaponQuirkSummary(
  weapon: Pick<WeaponCodexInput, 'id' | 'name' | 'enName' | 'weaponShape' | 'behavior'> &
    Partial<Pick<WeaponCodexInput, 'attackStyle'>>
): string | null {
  if (!weapon || typeof weapon !== 'object') return null;
  const kind = resolveQuirkKey(weapon);
  if (kind === 'none') return null;
  return QUIRK_SUMMARIES[kind];
}

function hasAnyKeyword(haystack: string, keywords: readonly string[]): boolean {
  for (const kw of keywords) {
    if (haystack.includes(kw)) return true;
  }
  return false;
}

function resolveElementFlags(weapon: WeaponCodexInput): {
  isFlame: boolean;
  isFrost: boolean;
  isThunder: boolean;
  isPoison: boolean;
  isPrism: boolean;
} {
  const rawId = typeof weapon.id === 'string' ? weapon.id : '';
  const rawName = typeof weapon.name === 'string' ? weapon.name : '';
  const rawEnName = typeof weapon.enName === 'string' ? weapon.enName : '';
  const key = `${rawId} ${rawName} ${rawEnName}`.toLowerCase();
  const whip: WhipEffectKind | undefined = weapon.whipEffect;

  const isFlame =
    Boolean(weapon.burn) ||
    whip === 'firecracker' ||
    hasAnyKeyword(key, ['flame', 'fire', 'ember', 'lava', 'solar', 'phoenix', 'blaze', '火', '炎', '焰', '熔', '焚', '炽']);
  const isFrost =
    whip === 'frost' ||
    hasAnyKeyword(key, ['frost', 'ice', 'snow', 'glacier', 'cryo', 'chill', '寒', '冰', '霜', '雪']);
  const isThunder =
    (weapon.chainJumps ?? 0) > 0 ||
    weapon.behavior === 'mageChain' ||
    hasAnyKeyword(key, ['thunder', 'lightning', 'volt', 'spark', 'static', 'storm', 'tesla', '雷', '电', '霆']);
  const isPoison =
    whip === 'poison' ||
    hasAnyKeyword(key, ['poison', 'venom', 'acid', 'toxic', 'spore', 'plague', '毒', '蚀', '孢']);
  const isPrism =
    Boolean(weapon.rainbow) ||
    whip === 'kaleidoscope' ||
    weapon.behavior === 'mageMultiLaser' ||
    hasAnyKeyword(key, ['rainbow', 'prism', 'aurora', 'kaleidoscope', '虹', '棱镜', '万花筒', '极光']);

  return { isFlame, isFrost, isThunder, isPoison, isPrism };
}

function collectArchetypeTags(
  weapon: WeaponCodexInput,
  elements: ReturnType<typeof resolveElementFlags>
): string[] {
  const tags: string[] = [];
  const pushTag = (tag: string) => {
    if (tag && !tags.includes(tag)) tags.push(tag);
  };

  const behaviorTag = Object.prototype.hasOwnProperty.call(BEHAVIOR_TAG_MAP, weapon.behavior)
    ? BEHAVIOR_TAG_MAP[weapon.behavior]
    : undefined;
  if (behaviorTag) pushTag(behaviorTag);

  if (elements.isFlame) pushTag('灼烧');
  if (elements.isFrost) pushTag('冰霜');
  if (elements.isThunder) pushTag('雷电');
  if (elements.isPoison) pushTag('剧毒');
  if (elements.isPrism) pushTag('虹彩');

  if ((weapon.lifestealChance ?? 0) > 0) pushTag('吸血');
  if ((weapon.explosionRadius ?? 0) > 0) pushTag('范围爆破');
  if ((weapon.bounces ?? 0) > 0) pushTag('弹跳');
  if (weapon.homing) pushTag('追踪');
  if ((weapon.pierce ?? 0) > 0) pushTag('穿透');
  if ((weapon.whipTagBonus ?? 0) > 0) pushTag('集火增伤');
  if (weapon.supportsPogo) pushTag('下劈');

  return tags.slice(0, 4);
}

function collectComboMatches(
  weapon: WeaponCodexInput,
  quirkKey: QuirkKey,
  elements: ReturnType<typeof resolveElementFlags>
): WeaponComboMatch[] {
  const matches: WeaponComboMatch[] = [];
  const addCombo = (id: string, name: string, partnerHint: string) => {
    if (!matches.some((m) => m.id === id)) {
      matches.push({ id, name, partnerHint });
    }
  };

  // 1. Summoner Whip <-> Minion signature tag-focus combo
  if (weapon.behavior === 'summonWhip') {
    addCombo('whip_minion_tag', '鞭策集火', '搭配召唤杖 · 标记目标并触发灵兽集火增伤');
  } else if (weapon.behavior === 'summonMinion') {
    addCombo('whip_minion_tag', '鞭策集火', '搭配训兽鞭 · 享受鞭痕标记加成与全员集火');
  }

  // 2. Gravity Black Hole <-> AoE Burst combo
  if (weapon.behavior === 'mageBlackHole') {
    addCombo('blackhole_burst', '黑洞聚爆', '搭配爆破/贯通武器 · 聚怪后倾泻范围爆发');
  } else if (
    (weapon.explosionRadius ?? 0) > 0 ||
    weapon.behavior === 'rangedExplosive' ||
    weapon.behavior === 'meleeSlam' ||
    weapon.behavior === 'mageMeteor'
  ) {
    addCombo('blackhole_burst', '黑洞聚爆', '搭配黑洞法典 · 牵引聚怪后引爆重伤清群');
  }

  // 3. Elemental relic-synergy combos (aligned with dungeonRelics.ts)
  if (elements.isFlame) {
    addCombo('flame_frenzy', '烈焰狂潮', '搭配烈焰系圣物（狂战腰带/凤凰余烬）· 残血斩杀叠加灼烧');
  }
  if (elements.isFrost) {
    addCombo('frost_shatter', '极寒星盾', '搭配极寒系圣物（霜冻指环/镜面圆盾）· 霜缓控场稳健反击');
  }
  if (elements.isThunder) {
    addCombo('storm_chain', '雷霆连锁', '搭配雷鸣护符/疾风雷影 · 暴击触发连锁落雷');
  }

  // 4. High-cadence / multi-hit barrage combo
  if (
    weapon.cooldown <= 165 ||
    weapon.behavior === 'rangedRapid' ||
    weapon.behavior === 'meleeFlurry' ||
    (weapon.projectileCount ?? 1) >= 3
  ) {
    addCombo('gale_barrage', '疾风压制', '搭配四叶幸运草/雷鸣护符 · 高频连击急速触发暴击特效');
  }

  // 5. Sustain & lifesteal combo
  if (
    (weapon.lifestealChance ?? 0) > 0 ||
    weapon.behavior === 'meleeLifesteal' ||
    quirkKey === 'sweetSnack'
  ) {
    addCombo('vampire_sustain', '嗜血续航', '搭配吸血獠牙/蜂蜜香囊 · 持续回血稳过长线 Boss 战');
  }

  // 6. Aerial pogo / glide combo
  if (
    weapon.supportsPogo &&
    (weapon.attackStyle === 'melee' || quirkKey === 'umbrellaGlide' || quirkKey === 'broomHover')
  ) {
    addCombo('aerial_pogo', '空战下劈', '搭配钉刺战靴/轻羽披风 · 强化下劈弹跳伤害与滞空闪避');
  }

  // 7. Linear pierce / rail / prism beam combo
  if (
    (weapon.pierce ?? 0) >= 2 ||
    weapon.behavior === 'rangedRail' ||
    weapon.behavior === 'rangedLaser' ||
    weapon.behavior === 'mageMultiLaser'
  ) {
    addCombo('pierce_rail_line', '直线穿甲', '搭配玻璃大炮/灵能棱镜 · 走廊直线穿刺压制精英队列');
  }

  // 8. Ricochet bounce combo
  if (
    (weapon.bounces ?? 0) >= 2 ||
    weapon.behavior === 'rangedBounce' ||
    weapon.behavior === 'mageBounce' ||
    weapon.behavior === 'meleeBounceCat'
  ) {
    addCombo('ricochet_cage', '窄室跳弹', '搭配窄室地形或定身控制 · 墙面多次折返打满弹射伤害');
  }

  // 9. Homing / astral tracking combo
  if (
    weapon.homing ||
    weapon.behavior === 'mageHoming' ||
    weapon.behavior === 'meleeZenith' ||
    quirkKey === 'arcaneFlow'
  ) {
    addCombo('astral_homing', '星穹制导', '搭配星穹秘宝/灵能棱镜 · 专注走位躲弹同时自动锁定输出');
  }

  // 10. Student class cross-discipline combo fallback
  const classId: FurryClassId = weapon.classId;
  if (classId === 'student' && matches.length === 0) {
    addCombo('student_arsenal', '全科联动', '搭配学园副武器 · 切换文具特质与纸模召唤打出节奏压制');
  }

  return matches.slice(0, 2);
}

/**
 * Computes codex telemetry (DPS, speed/range tiers, archetype tags, quirk summary,
 * and combo synergies) for any weapon definition.
 */
export function computeWeaponCodexInsight(weapon: WeaponCodexInput): WeaponCodexInsight {
  if (!weapon || typeof weapon !== 'object') {
    return {
      estimatedDps: 0,
      speedLabel: '均衡',
      rangeTier: '近身',
      archetypeTags: [],
      quirkSummary: null,
      comboMatches: [],
    };
  }
  const estimatedDps = estimateWeaponDps(weapon);
  const speedLabel = classifyWeaponSpeed(weapon.cooldown);
  const effectiveRange = getEffectiveWeaponRange(weapon);
  const rangeTier = classifyWeaponRange(effectiveRange);
  const quirkKey = resolveQuirkKey(weapon);
  const quirkSummary = quirkKey === 'none' ? null : QUIRK_SUMMARIES[quirkKey];
  const elements = resolveElementFlags(weapon);
  const archetypeTags = collectArchetypeTags(weapon, elements);
  const comboMatches = collectComboMatches(weapon, quirkKey, elements);

  return {
    estimatedDps,
    speedLabel,
    rangeTier,
    archetypeTags,
    quirkSummary,
    comboMatches,
  };
}

/**
 * Returns a new array of weapons sorted by the selected codex metric without mutating input.
 */
export function sortWeaponsByMetric<T extends WeaponCodexInput>(
  weapons: readonly T[],
  mode: WeaponSortMode
): T[] {
  const copy = [...weapons];
  if (mode === 'default' || copy.length <= 1) {
    return copy;
  }

  const dpsCache = new Map<T, number>();
  const getDps = (w: T): number => {
    let val = dpsCache.get(w);
    if (val === undefined) {
      val = estimateWeaponDps(w);
      dpsCache.set(w, val);
    }
    return val;
  };

  const safeDamage = (w: T): number =>
    typeof w.damage === 'number' && Number.isFinite(w.damage) ? w.damage : 0;

  copy.sort((a, b) => {
    if (mode === 'dps') {
      const diff = getDps(b) - getDps(a);
      if (diff !== 0) return diff;
      const dmgDiff = safeDamage(b) - safeDamage(a);
      if (dmgDiff !== 0) return dmgDiff;
      return getRarityRank(b.rarity) - getRarityRank(a.rarity);
    }
    if (mode === 'damage') {
      const dmgDiff = safeDamage(b) - safeDamage(a);
      if (dmgDiff !== 0) return dmgDiff;
      const diff = getDps(b) - getDps(a);
      if (diff !== 0) return diff;
      return getRarityRank(b.rarity) - getRarityRank(a.rarity);
    }
    // mode === 'rarity'
    const rarDiff = getRarityRank(b.rarity) - getRarityRank(a.rarity);
    if (rarDiff !== 0) return rarDiff;
    const diff = getDps(b) - getDps(a);
    if (diff !== 0) return diff;
    return safeDamage(b) - safeDamage(a);
  });

  return copy;
}
