import { rect, bevelRect } from './pixelRenderer';
import { drawModularEquippedWeapon } from './modularHdSprites';
import { drawPixelfxSwordCombo } from './weaponQuirksAndCombos';
import { drawExtraMeleeMovesetVfx } from './meleeMovesetsAndGadgetsVfx';
import { drawHiResEquippedWeapon } from './hiResWeaponSprites';
import {
  drawHiResProjectileWeaponAccent,
  drawMeacDimensionCut,
  drawMeacPolarVortex,
  drawMeacRainbowBeam,
  drawMeacTaperedKnifeLight,
  drawMeacZenithRibbon,
  hashWeaponSeed,
  resolveMeacElementTheme,
} from './meacSlashEngine';
import type { ParticleShape, SlashMotif, TrajectoryKind } from './weaponSignatureVfx';
import { drawWhipStyleOrnament, type WhipVisualStyle } from './weaponBespokeFx';
import { drawHighResMinion, type MinionSpeciesSkin } from './minionArtistry';
import {
  drawThemedBlackHole,
  drawThemedBounceObject,
  drawThemedMeteor,
  drawThemedZenithItem,
  type BlackHoleTheme,
  type BounceVisualKind,
  type MeteorVisualTheme,
  type ZenithTheme,
} from './weaponSpecialThemes';
import { WARRIOR_EXTRA_WEAPONS } from './weaponsWarriorExtra';
import { RANGER_EXTRA_WEAPONS } from './weaponsRangerExtra';
import { MAGE_EXTRA_WEAPONS } from './weaponsMageExtra';
import { SUMMONER_EXTRA_WEAPONS } from './weaponsSummonerExtra';
import { STUDENT_WEAPONS } from './weaponsStudentExtra';

export type FurryClassId = 'warrior' | 'ranger' | 'mage' | 'summoner' | 'student';
export type WeaponRarity = 'common' | 'fine' | 'epic' | 'legendary';
export type GatlingElement = 'fire' | 'ice' | 'poison' | 'lightning' | 'arcane';
export type MinionKind =
  | 'finch'
  | 'slime'
  | 'bat'
  | 'blade'
  | 'foxfire'
  | 'stardustDragon'
  | 'terraprisma';

export type WeaponShape =
  | 'dagger'
  | 'sword'
  | 'greatsword'
  | 'katana'
  | 'axe'
  | 'bat'
  | 'yoyo'
  | 'broom'
  | 'pencil'
  | 'trumpet'
  | 'pan'
  | 'umbrella'
  | 'fruit'
  | 'ball'
  | 'ruler'
  | 'scissors'
  | 'book'
  | 'flask'
  | 'chalk'
  | 'paintbrush'
  | 'whistle'
  | 'racket'
  | 'guitar'
  | 'megaphone'
  | 'slingshot'
  | 'bow'
  | 'shotgun'
  | 'smg'
  | 'rifle'
  | 'gatling'
  | 'cannon'
  | 'wand'
  | 'staff'
  | 'tome'
  | 'orb'
  | 'summonStaff'
  | 'whip';

export type WhipEffectKind =
  | 'tag'
  | 'poison'
  | 'armorBreak'
  | 'firecracker'
  | 'frost'
  | 'holySpeed'
  | 'darkHarvest'
  | 'morningStar'
  | 'kaleidoscope';

export type WeaponBehavior =
  // Warrior
  | 'meleeSlash'
  | 'meleeWave'
  | 'meleeBounceCat'
  | 'meleeZenith'
  | 'meleeSlam'
  | 'meleeFlurry'
  | 'meleeLifesteal'
  // Ranger
  | 'rangedSingle'
  | 'rangedSpread'
  | 'rangedPierce'
  | 'rangedRapid'
  | 'rangedRail'
  | 'rangedExplosive'
  | 'rangedBounce'
  | 'rangedLaser'
  // Mage
  | 'mageBolt'
  | 'mageBounce'
  | 'mageFan'
  | 'mageMeteor'
  | 'mageChain'
  | 'mageBlackHole'
  | 'mageHoming'
  | 'mageMultiLaser'
  // Summoner
  | 'summonMinion'
  | 'summonWhip';

export type ProjectileKind =
  | 'acorn'
  | 'pellet'
  | 'starArrow'
  | 'confetti'
  | 'railBolt'
  | 'gatling'
  | 'arcane'
  | 'bubble'
  | 'icicle'
  | 'terraBeam'
  | 'flameWave'
  | 'foxEmber'
  | 'soulBlast'
  | 'explosive'
  | 'disc'
  | 'leaf'
  | 'pawBolt'
  | 'sporeCap'
  | 'waterDrop'
  | 'snowflake'
  | 'sakuraPetal'
  | 'pinecone'
  | 'pumpkin'
  | 'bee'
  | 'boomerang'
  | 'crescentSlash'
  | 'crystalShard'
  | 'baseball'
  | 'basketball'
  | 'missile'
  | 'pencilBolt'
  | 'musicNote'
  | 'soundWave'
  | 'watermelon'
  | 'banana'
  | 'yoyoOrb'
  | 'paperPlane'
  | 'bobaPearl'
  | 'paintBlob'
  | 'broomStar'
  | 'chalk'
  | 'eraser'
  | 'ruler'
  | 'compass'
  | 'bookPage'
  | 'mathSymbol'
  | 'flask'
  | 'dnaHelix'
  | 'soccerBall'
  | 'shuttlecock'
  | 'bowlingBall'
  | 'grenade'
  | 'carrot'
  | 'pizza'
  | 'donut'
  | 'chili'
  | 'apple'
  | 'scissors'
  | 'card'
  | 'magnet';

export type MeteorStyle = 'star' | 'crimsonRock' | 'lunarCrescent' | 'kitsuneComet';

export const MAX_SUMMON_SLOTS = 14;

export type FurryWeaponId = string;

export interface FurryClassDef {
  id: FurryClassId;
  name: string;
  title: string;
  emoji: string;
  badgeColor: string;
  borderClass: string;
  starterWeaponId: FurryWeaponId;
  secondaryStarterWeaponId?: FurryWeaponId;
  desc: string;
  highlightWeapons: string[];
  maxHpBonus?: number;
}

export interface FurryWeaponDef {
  id: FurryWeaponId;
  classId: FurryClassId;
  name: string;
  enName: string;
  emoji: string;
  rarity: WeaponRarity;
  isStarter?: boolean;
  damage: number;
  cooldown: number;
  range: number;
  colorCore: string;
  colorOuter: string;
  glowRgba: string;
  desc: string;
  supportsPogo: boolean;
  attackStyle: 'melee' | 'ranged' | 'mage' | 'summon';
  weaponShape: WeaponShape;
  behavior: WeaponBehavior;
  projectileKind?: ProjectileKind;
  projectileCount?: number;
  spreadAngle?: number;
  projectileSpeed?: number;
  pierce?: number;
  bounces?: number;
  explosionRadius?: number;
  chainJumps?: number;
  burn?: boolean;
  homing?: boolean;
  rainbow?: boolean;
  lifestealChance?: number;
  minionKind?: MinionKind;
  minionColorA?: string;
  minionColorB?: string;
  slotCost?: number;
  whipEffect?: WhipEffectKind;
  whipTagBonus?: number;
  meteorStyle?: MeteorStyle;
}

export const RAINBOW_COLORS = [
  '#ff4d6d',
  '#fb923c',
  '#facc15',
  '#4ade80',
  '#38bdf8',
  '#a855f7',
] as const;

export const GATLING_ELEMENTS: {
  element: GatlingElement;
  core: string;
  outer: string;
  spark: string;
}[] = [
  { element: 'fire', core: '#fef08a', outer: '#ef4444', spark: '#fb923c' },
  { element: 'ice', core: '#ecfeff', outer: '#22d3ee', spark: '#67e8f9' },
  { element: 'poison', core: '#dcfce7', outer: '#4ade80', spark: '#86efac' },
  { element: 'lightning', core: '#fefce8', outer: '#facc15', spark: '#fde047' },
  { element: 'arcane', core: '#faf5ff', outer: '#c084fc', spark: '#e879f9' },
];

export const ZENITH_BLADE_PALETTES = [
  { name: 'terra', outer: '#10b981', blade: '#34d399', core: '#d1fae5', hilt: '#facc15' },
  { name: 'meow', outer: '#f472b6', blade: '#f9a8d4', core: '#ffffff', hilt: '#38bdf8' },
  { name: 'star', outer: '#f59e0b', blade: '#fde047', core: '#fefce8', hilt: '#f472b6' },
  { name: 'influx', outer: '#06b6d4', blade: '#38bdf8', core: '#e0f2fe', hilt: '#fbbf24' },
  { name: 'nights', outer: '#9333ea', blade: '#c084fc', core: '#f5d0fe', hilt: '#4ade80' },
] as const;

export const RARITY_ORDER: Record<WeaponRarity, number> = Object.assign(
  Object.create(null),
  {
    common: 0,
    fine: 1,
    epic: 2,
    legendary: 3,
  }
);

/** Warrior melee weapon range scales with rarity: each rarity tier adds +0.5x base range (1x / 1.5x / 2x / 2.5x). */
export function getWarriorRarityRangeMult(rarity: WeaponRarity): number {
  const rank = Object.prototype.hasOwnProperty.call(RARITY_ORDER, rarity)
    ? RARITY_ORDER[rarity]
    : 0;
  return 1 + rank * 0.5;
}

export const RARITY_META: Record<
  WeaponRarity,
  { label: string; borderClass: string; badgeClass: string; hex: string }
> = {
  common: {
    label: '普通',
    borderClass: 'border-slate-400/70 bg-slate-900/80 text-slate-100',
    badgeClass: 'bg-slate-700/90 text-slate-200 border-slate-400/60',
    hex: '#cbd5e1',
  },
  fine: {
    label: '精致',
    borderClass: 'border-sky-400/85 bg-sky-950/80 text-sky-100',
    badgeClass: 'bg-sky-800/90 text-sky-200 border-sky-400/75',
    hex: '#38bdf8',
  },
  epic: {
    label: '史诗',
    borderClass: 'border-fuchsia-400/90 bg-fuchsia-950/80 text-fuchsia-100',
    badgeClass: 'bg-fuchsia-800/90 text-fuchsia-200 border-fuchsia-400/80',
    hex: '#e879f9',
  },
  legendary: {
    label: '传奇',
    borderClass: 'border-amber-300 bg-amber-950/85 text-amber-100',
    badgeClass: 'bg-amber-700/90 text-amber-100 border-amber-300',
    hex: '#facc15',
  },
};

export const FURRY_CLASSES: FurryClassDef[] = [
  {
    id: 'warrior',
    name: '绒刃战士',
    title: '近战剑气 · 下劈弹跳',
    emoji: '◆',
    badgeColor: '#f97316',
    borderClass: 'border-amber-400/80 bg-amber-950/60 hover:border-amber-300',
    starterWeaponId: 'woodPawSword',
    desc: '坚毅的兽耳剑士（+1 生命），5套近战动作模组且武器品质每高一阶攻击距离提升 0.5 倍（1×→1.5×→2×→2.5×）！支持冲刺瞬斩、重锤/巨剑空中下砸冲击波、升龙挑空斩与斩弹剑意反击。',
    highlightWeapons: ['寒霜狼牙刃', '虹猫大剑', '万刃狐鸣'],
    maxHpBonus: 1,
  },
  {
    id: 'ranger',
    name: '机敏游侠',
    title: '精准射击 · 弹幕压制',
    emoji: '◆',
    badgeColor: '#38bdf8',
    borderClass: 'border-sky-400/80 bg-sky-950/60 hover:border-sky-300',
    starterWeaponId: 'acornSlingshot',
    desc: '身手矫健的毛茸神射手，弓箭类武器支持长按蓄力（随蓄力提升伤害、射程、箭矢尺寸与飞行速度，连点即射普通箭），并精通猎枪、机炮与星云激光！',
    highlightWeapons: ['双管绒枪', '彩虹机炮', '星云光炮'],
  },
  {
    id: 'mage',
    name: '秘法绒师',
    title: '星落雷链 · 黑洞秘典',
    emoji: '◆',
    badgeColor: '#c084fc',
    borderClass: 'border-purple-400/80 bg-purple-950/60 hover:border-purple-300',
    starterWeaponId: 'pawGlowWand',
    desc: '掌控星辉与绒球奥术的学者，全系法杖与魔典支持长按蓄力（随蓄力大幅提升弹幕尺寸、伤害倍率与范围，连点即速发），引动星落、雷链与引力黑洞！',
    highlightWeapons: ['雷猫权杖', '黑洞法典', '终焉圣典'],
  },
  {
    id: 'summoner',
    name: '灵契召唤师',
    title: '训兽鞭策 · 百兽协同',
    emoji: '◆',
    badgeColor: '#34d399',
    borderClass: 'border-emerald-400/80 bg-emerald-950/60 hover:border-emerald-300',
    starterWeaponId: 'leatherPawWhip',
    secondaryStarterWeaponId: 'finchStaff',
    desc: '与灵界萌兽缔结契约并挥鞭标记集火的召唤师，开局自带训兽鞭与小麻雀绒杖并拥有 2 个基础召唤栏位，可通过柯基教官最高扩容至 10 栏位，率领魔剑、云霄灵龙与霓羽灵刃踏平地牢。',
    highlightWeapons: ['爆竹狐炎鞭', '万花筒鞭', '云霄龙杖', '霓羽灵刃'],
  },
  {
    id: 'student',
    name: '学园优等生',
    title: '全科文具 · 纸模与粉笔召唤',
    emoji: '◆',
    badgeColor: '#fbbf24',
    borderClass: 'border-yellow-400/80 bg-yellow-950/60 hover:border-yellow-300',
    starterWeaponId: 'studentPencilSword',
    secondaryStarterWeaponId: 'studentPaperPlane',
    desc: '脑洞大开的福瑞全能学霸！近战挥舞铅笔尺子与悠悠球，远程发射纸飞机与纸模枪械，施展语数英理化生全学科魔法，还能挥动戒尺召唤飞天粉笔头大军集火横扫！',
    highlightWeapons: ['折纸战斗机', '微积分球', '飞天粉笔', '纸模轨炮'],
  },
];

// =============================================================================
// 117 UNIQUE FURRY-THEMED WEAPONS (27 WARRIOR / 27 RANGER / 27 MAGE / 36 SUMMONER)
// Summoner includes 9 Terraria-inspired Whips + 27 Minion Staves
// =============================================================================

export const FURRY_WEAPONS: FurryWeaponDef[] = [
  // ===========================================================================
  // CLASS 1: WARRIOR (27 WEAPONS)
  // ===========================================================================

  // --- Common (7: 1 starter + 6) ---
  {
    id: 'woodPawSword',
    classId: 'warrior',
    name: '木爪短剑',
    enName: 'Wood Paw Sword',
    emoji: '◆',
    rarity: 'common',
    isStarter: true,
    damage: 3.0,
    cooldown: 275,
    range: 52,
    colorCore: '#fef3c7',
    colorOuter: '#b45309',
    glowRgba: 'rgba(217, 119, 6, 0.45)',
    desc: '手工雕琢的爪印橡木短剑，轻巧稳健，支持空中下劈弹跳。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'sword',
    behavior: 'meleeSlash',
  },
  {
    id: 'bambooClawDagger',
    classId: 'warrior',
    name: '竹节爪匕',
    enName: 'Bamboo Claw Dagger',
    emoji: '◆',
    rarity: 'common',
    damage: 1.8,
    cooldown: 175,
    range: 42,
    colorCore: '#ecfccb',
    colorOuter: '#65a30d',
    glowRgba: 'rgba(101, 163, 13, 0.48)',
    desc: '熊猫侠客削制的青竹利匕，出刀迅捷如风，连续疾刺压制近敌。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'dagger',
    behavior: 'meleeFlurry',
  },
  {
    id: 'stoneBearCleaver',
    classId: 'warrior',
    name: '岩熊砍骨斧',
    enName: 'Stone Bear Cleaver',
    emoji: '◆',
    rarity: 'common',
    damage: 4.0,
    cooldown: 380,
    range: 54,
    colorCore: '#e2e8f0',
    colorOuter: '#64748b',
    glowRgba: 'rgba(100, 116, 139, 0.48)',
    desc: '棕熊矿工打磨的厚重岩斧，蓄力重劈震碎面前敌群。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'axe',
    behavior: 'meleeSlam',
    explosionRadius: 36,
  },
  {
    id: 'copperClawBlade',
    classId: 'warrior',
    name: '铜爪大剑',
    enName: 'Copper Claw Blade',
    emoji: '◆',
    rarity: 'common',
    damage: 3.2,
    cooldown: 280,
    range: 58,
    colorCore: '#ffedd5',
    colorOuter: '#ea580c',
    glowRgba: 'rgba(234, 88, 12, 0.5)',
    desc: '锻造扎实的赤铜巨爪刃，更宽广的弧光挥砍可横扫成群敌人。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'greatsword',
    behavior: 'meleeSlash',
  },
  {
    id: 'thornHedgehogSword',
    classId: 'warrior',
    name: '棘刺刺猬剑',
    enName: 'Thorn Hedgehog Sword',
    emoji: '◆',
    rarity: 'common',
    damage: 2.8,
    cooldown: 250,
    range: 52,
    colorCore: '#dcfce7',
    colorOuter: '#16a34a',
    glowRgba: 'rgba(22, 163, 74, 0.48)',
    desc: '布满翠绿荆棘的刺猬长剑，轻盈锐利且自带宽幅剑弧。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'sword',
    behavior: 'meleeSlash',
  },
  {
    id: 'ironWolfDagger',
    classId: 'warrior',
    name: '铁狼双牙匕',
    enName: 'Iron Wolf Dagger',
    emoji: '◆',
    rarity: 'common',
    damage: 1.8,
    cooldown: 165,
    range: 44,
    colorCore: '#f1f5f9',
    colorOuter: '#94a3b8',
    glowRgba: 'rgba(148, 163, 184, 0.5)',
    desc: '精铁锻造的灰狼双牙短匕，超快攻速瞬间切出连环爪影。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'dagger',
    behavior: 'meleeFlurry',
  },
  {
    id: 'emberPawHatchet',
    classId: 'warrior',
    name: '炭爪小战斧',
    enName: 'Ember Paw Hatchet',
    emoji: '◆',
    rarity: 'common',
    damage: 3.8,
    cooldown: 340,
    range: 54,
    colorCore: '#fef08a',
    colorOuter: '#dc2626',
    glowRgba: 'rgba(220, 38, 38, 0.5)',
    desc: '余烬未熄的红狐柴火战斧，重劈落下引燃灼热火花。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'axe',
    behavior: 'meleeSlam',
    explosionRadius: 40,
    burn: true,
  },

  // --- Fine (8) ---
  {
    id: 'frostWolfFang',
    classId: 'warrior',
    name: '寒霜狼牙刃',
    enName: 'Frost Wolf Fang',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.8,
    cooldown: 260,
    range: 58,
    colorCore: '#ecfeff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.55)',
    desc: '凛冬银狼牙雕琢的冰霜长刀，挥砍同时掷出穿透寒冰狼牙锥。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'katana',
    behavior: 'meleeWave',
    projectileKind: 'crescentSlash',
    projectileCount: 1,
    projectileSpeed: 560,
    pierce: 2,
  },
  {
    id: 'flameFoxOdachi',
    classId: 'warrior',
    name: '炎尾斩舰刀',
    enName: 'Flame Fox Odachi',
    emoji: '◆',
    rarity: 'fine',
    damage: 5.2,
    cooldown: 285,
    range: 62,
    colorCore: '#fef08a',
    colorOuter: '#f97316',
    glowRgba: 'rgba(249, 115, 22, 0.58)',
    desc: '炽狐烈焰淬炼的大太刀，烈火斜斩并席卷灼烧敌人的赤炎浪潮。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'katana',
    behavior: 'meleeWave',
    projectileKind: 'flameWave',
    projectileCount: 1,
    projectileSpeed: 480,
    pierce: 3,
    burn: true,
  },
  {
    id: 'crimsonBatSickle',
    classId: 'warrior',
    name: '血蝠吸血镰',
    enName: 'Crimson Bat Sickle',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.7,
    cooldown: 275,
    range: 56,
    colorCore: '#ffe4e6',
    colorOuter: '#e11d48',
    glowRgba: 'rgba(225, 29, 72, 0.56)',
    desc: '夜蝠弯月血镰，斩击命中时有几率汲取生机回复自身生命！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'axe',
    behavior: 'meleeLifesteal',
    lifestealChance: 0.22,
  },
  {
    id: 'jadeMantisSabers',
    classId: 'warrior',
    name: '翠螳双爪刃',
    enName: 'Jade Mantis Sabers',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.8,
    cooldown: 145,
    range: 50,
    colorCore: '#d1fae5',
    colorOuter: '#10b981',
    glowRgba: 'rgba(16, 185, 129, 0.55)',
    desc: '青玉雕琢的迅捷双刃，化作疾风骤雨般的翡翠幻影连斩！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'dagger',
    behavior: 'meleeFlurry',
  },
  {
    id: 'thunderTigerAxe',
    classId: 'warrior',
    name: '雷虎劈山斧',
    enName: 'Thunder Tiger Axe',
    emoji: '◆',
    rarity: 'fine',
    damage: 6.4,
    cooldown: 360,
    range: 60,
    colorCore: '#fefce8',
    colorOuter: '#eab308',
    glowRgba: 'rgba(234, 179, 8, 0.58)',
    desc: '奔雷猛虎战斧，势大力沉的重劈引爆大范围金雷冲击波！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'axe',
    behavior: 'meleeSlam',
    explosionRadius: 56,
  },
  {
    id: 'sakuraFoxKatana',
    classId: 'warrior',
    name: '樱狐落华刀',
    enName: 'Sakura Fox Katana',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.5,
    cooldown: 235,
    range: 58,
    colorCore: '#fdf2f8',
    colorOuter: '#f472b6',
    glowRgba: 'rgba(244, 114, 182, 0.55)',
    desc: '春樱狐巫女的轻灵打刀，挥刀旋出可反弹壁面的樱瓣气轮。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'katana',
    behavior: 'meleeWave',
    projectileKind: 'sakuraPetal',
    projectileCount: 1,
    projectileSpeed: 520,
    bounces: 2,
  },
  {
    id: 'honeyBadgerHammer',
    classId: 'warrior',
    name: '蜜獾岩锤',
    enName: 'Honey Badger Cleaver',
    emoji: '◆',
    rarity: 'fine',
    damage: 6.7,
    cooldown: 385,
    range: 62,
    colorCore: '#fef3c7',
    colorOuter: '#d97706',
    glowRgba: 'rgba(217, 119, 6, 0.56)',
    desc: '无所畏惧的平头哥重剑，轰然劈落掀翻周围全部敌人。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'greatsword',
    behavior: 'meleeSlam',
    explosionRadius: 52,
  },
  {
    id: 'cobaltSharkSaw',
    classId: 'warrior',
    name: '蓝鲨锯刃',
    enName: 'Cobalt Shark Saw',
    emoji: '◆',
    rarity: 'fine',
    damage: 3.6,
    cooldown: 185,
    range: 56,
    colorCore: '#e0f2fe',
    colorOuter: '#0284c7',
    glowRgba: 'rgba(2, 132, 199, 0.56)',
    desc: '深海蓝鲨骨齿锻造的链锯阔剑，极速高频切割撕裂敌阵。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'greatsword',
    behavior: 'meleeFlurry',
  },

  // --- Epic (7) ---
  {
    id: 'jadeFurryTerra',
    classId: 'warrior',
    name: '苍翠狼刃',
    enName: 'Jade Wolf Blade',
    emoji: '◆',
    rarity: 'epic',
    damage: 7.8,
    cooldown: 225,
    range: 64,
    colorCore: '#d1fae5',
    colorOuter: '#10b981',
    glowRgba: 'rgba(16, 185, 129, 0.62)',
    desc: '翠玉圣兽加护的苍翠狼刃，极速翡翠新月斩并射出贯穿剑气。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'sword',
    behavior: 'meleeWave',
    projectileKind: 'terraBeam',
    projectileCount: 1,
    projectileSpeed: 620,
    pierce: 4,
  },
  {
    id: 'rainbowCatGreatsword',
    classId: 'warrior',
    name: '虹猫大剑',
    enName: 'Rainbow Cat Greatsword',
    emoji: '◆',
    rarity: 'epic',
    damage: 8.6,
    cooldown: 280,
    range: 62,
    colorCore: '#ffffff',
    colorOuter: '#f472b6',
    glowRgba: 'rgba(244, 114, 182, 0.62)',
    desc: '挥出七彩猫爪新月，并发射携带彩虹丝带、弹射3次的像素猫头！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'greatsword',
    behavior: 'meleeBounceCat',
    projectileCount: 1,
    bounces: 3,
    rainbow: true,
  },
  {
    id: 'vampireLynxReaper',
    classId: 'warrior',
    name: '猞猁赤斧',
    enName: 'Vampire Lynx Reaper',
    emoji: '◆',
    rarity: 'epic',
    damage: 8.4,
    cooldown: 265,
    range: 62,
    colorCore: '#fecdd3',
    colorOuter: '#be123c',
    glowRgba: 'rgba(190, 18, 60, 0.64)',
    desc: '赤月猞猁领主的噬魂巨斧，大范围横扫并高频吸取敌血续航。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'axe',
    behavior: 'meleeLifesteal',
    lifestealChance: 0.34,
  },
  {
    id: 'phantomPantherKatana',
    classId: 'warrior',
    name: '黑豹居合',
    enName: 'Phantom Panther Katana',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.5,
    cooldown: 155,
    range: 60,
    colorCore: '#f3e8ff',
    colorOuter: '#9333ea',
    glowRgba: 'rgba(147, 51, 234, 0.62)',
    desc: '黑豹暗影刺客的妖刀，以肉眼难辨的超快居合连斩席卷幽紫刀风！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'katana',
    behavior: 'meleeFlurry',
    projectileKind: 'terraBeam',
    projectileSpeed: 660,
    pierce: 2,
  },
  {
    id: 'magmaDragonCleaver',
    classId: 'warrior',
    name: '熔龙大剑',
    enName: 'Magma Dragon Cleaver',
    emoji: '◆',
    rarity: 'epic',
    damage: 11.0,
    cooldown: 345,
    range: 66,
    colorCore: '#fef08a',
    colorOuter: '#ea580c',
    glowRgba: 'rgba(234, 88, 12, 0.66)',
    desc: '火山绒龙鳞甲熔铸的巨剑，重劈触发炽热熔岩爆裂焚尽四周。',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'greatsword',
    behavior: 'meleeSlam',
    explosionRadius: 74,
    burn: true,
  },
  {
    id: 'auroraWolfClaymore',
    classId: 'warrior',
    name: '极光狼剑',
    enName: 'Aurora Wolf Claymore',
    emoji: '◆',
    rarity: 'epic',
    damage: 6.6,
    cooldown: 260,
    range: 64,
    colorCore: '#e0f2fe',
    colorOuter: '#06b6d4',
    glowRgba: 'rgba(6, 182, 212, 0.62)',
    desc: '沐浴北极星光的银狼阔剑，一挥绽放3枚扇形贯穿极光冰刃！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'greatsword',
    behavior: 'meleeWave',
    projectileKind: 'crescentSlash',
    projectileCount: 3,
    spreadAngle: 0.24,
    projectileSpeed: 600,
    pierce: 3,
  },
  {
    id: 'astralCatTwinblade',
    classId: 'warrior',
    name: '星猫双刃',
    enName: 'Astral Cat Twinblade',
    emoji: '◆',
    rarity: 'epic',
    damage: 7.2,
    cooldown: 220,
    range: 56,
    colorCore: '#fce7f3',
    colorOuter: '#ec4899',
    glowRgba: 'rgba(236, 72, 153, 0.62)',
    desc: '轻灵星猫双短刃，高频斩击并弹射跃动星光喵喵弹！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'dagger',
    behavior: 'meleeBounceCat',
    projectileCount: 1,
    bounces: 2,
  },

  // --- Legendary (5) ---
  {
    id: 'starFoxZenith',
    classId: 'warrior',
    name: '万刃狐鸣',
    enName: 'Myriad Fox Blades',
    emoji: '◆',
    rarity: 'legendary',
    damage: 9.8,
    cooldown: 230,
    range: 68,
    colorCore: '#e0f2fe',
    colorOuter: '#a855f7',
    glowRgba: 'rgba(168, 85, 247, 0.72)',
    desc: '群星与九尾狐火铸就的终极圣剑，挥出3把多彩回旋福瑞神剑直贯光标！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'greatsword',
    behavior: 'meleeZenith',
    projectileCount: 3,
    rainbow: true,
  },
  {
    id: 'celestialTigerZenith',
    classId: 'warrior',
    name: '白虎苍刃',
    enName: 'Sky Tiger Blades',
    emoji: '◆',
    rarity: 'legendary',
    damage: 9.5,
    cooldown: 215,
    range: 66,
    colorCore: '#fef9c3',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.72)',
    desc: '白虎星君赐福的穹顶太刀，凌空舞动4柄流光神刃绞碎一切防线！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'katana',
    behavior: 'meleeZenith',
    projectileCount: 4,
    rainbow: true,
  },
  {
    id: 'solarKitsuneExcalibur',
    classId: 'warrior',
    name: '九尾日剑',
    enName: 'Solar Kitsune Excalibur',
    emoji: '◆',
    rarity: 'legendary',
    damage: 10.8,
    cooldown: 210,
    range: 68,
    colorCore: '#fefce8',
    colorOuter: '#facc15',
    glowRgba: 'rgba(250, 204, 21, 0.74)',
    desc: '太阳九尾圣火锻成的王者之剑，每剑齐发3道炽阳裂空炎浪贯穿全场！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'sword',
    behavior: 'meleeWave',
    projectileKind: 'crescentSlash',
    projectileCount: 3,
    spreadAngle: 0.26,
    projectileSpeed: 660,
    pierce: 5,
    burn: true,
  },
  {
    id: 'abyssalWolfBloodblade',
    classId: 'warrior',
    name: '血狼巨镰',
    enName: 'Abyssal Wolf Bloodblade',
    emoji: '◆',
    rarity: 'legendary',
    damage: 15.5,
    cooldown: 245,
    range: 68,
    colorCore: '#ffe4e6',
    colorOuter: '#f43f5e',
    glowRgba: 'rgba(244, 63, 94, 0.74)',
    desc: '深渊血狼魔神的传奇巨镰，毁灭级斩击引爆暗红血浪并强效吸血！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'axe',
    behavior: 'meleeLifesteal',
    lifestealChance: 0.45,
    explosionRadius: 76,
  },
  {
    id: 'prismaticMeowOmega',
    classId: 'warrior',
    name: '幻彩猫剑',
    enName: 'Prismatic Meow Omega',
    emoji: '◆',
    rarity: 'legendary',
    damage: 12.5,
    cooldown: 235,
    range: 66,
    colorCore: '#ffffff',
    colorOuter: '#e879f9',
    glowRgba: 'rgba(232, 121, 249, 0.74)',
    desc: '猫神赐予的彩虹终极巨剑，一挥喷射双只四连弹跳彩虹神猫头！',
    supportsPogo: true,
    attackStyle: 'melee',
    weaponShape: 'greatsword',
    behavior: 'meleeBounceCat',
    projectileCount: 2,
    bounces: 4,
    rainbow: true,
  },

  // ===========================================================================
  // CLASS 2: RANGER (27 WEAPONS)
  // ===========================================================================

  // --- Common (7: 1 starter + 6) ---
  {
    id: 'acornSlingshot',
    classId: 'ranger',
    name: '坚果弹弓',
    enName: 'Acorn Slingshot',
    emoji: '◆',
    rarity: 'common',
    isStarter: true,
    damage: 3.1,
    cooldown: 320,
    range: 330,
    colorCore: '#fde68a',
    colorOuter: '#a16207',
    glowRgba: 'rgba(180, 83, 9, 0.45)',
    desc: '松鼠游侠最趁手的木叉弹弓，精准弹射硬壳橡果打击远方目标。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'slingshot',
    behavior: 'rangedSingle',
    projectileKind: 'acorn',
    projectileSpeed: 510,
  },
  {
    id: 'pineconeSling',
    classId: 'ranger',
    name: '松果叉弓',
    enName: 'Pinecone Fork Sling',
    emoji: '◆',
    rarity: 'common',
    damage: 1.7,
    cooldown: 355,
    range: 290,
    colorCore: '#fef3c7',
    colorOuter: '#15803d',
    glowRgba: 'rgba(21, 128, 61, 0.46)',
    desc: '林间花栗鼠改装的宽叉弹弓，一次弹射双颗硬松果覆盖更广角度。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'slingshot',
    behavior: 'rangedSpread',
    projectileKind: 'pinecone',
    projectileCount: 2,
    spreadAngle: 0.16,
    projectileSpeed: 460,
  },
  {
    id: 'oakRabbitBow',
    classId: 'ranger',
    name: '兔耳短弓',
    enName: 'Oak Rabbit Bow',
    emoji: '◆',
    rarity: 'common',
    damage: 3.2,
    cooldown: 310,
    range: 360,
    colorCore: '#fef9c3',
    colorOuter: '#ca8a04',
    glowRgba: 'rgba(202, 138, 4, 0.48)',
    desc: '兔耳游侠的轻便橡木短弓，平直高速的羽箭指哪打哪。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'bow',
    behavior: 'rangedSingle',
    projectileKind: 'starArrow',
    projectileSpeed: 580,
  },
  {
    id: 'pebbleBounceSling',
    classId: 'ranger',
    name: '河卵弹弓',
    enName: 'Pebble Bounce Sling',
    emoji: '◆',
    rarity: 'common',
    damage: 3.0,
    cooldown: 320,
    range: 330,
    colorCore: '#e2e8f0',
    colorOuter: '#475569',
    glowRgba: 'rgba(71, 85, 105, 0.48)',
    desc: '水獭最爱的水漂圆石弹弓，石子撞墙能灵巧反弹两次打击死角。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'slingshot',
    behavior: 'rangedBounce',
    projectileKind: 'disc',
    projectileSpeed: 500,
    bounces: 2,
  },
  {
    id: 'barkBlunderbuss',
    classId: 'ranger',
    name: '树皮猎枪',
    enName: 'Bark Blunderbuss',
    emoji: '◆',
    rarity: 'common',
    damage: 1.6,
    cooldown: 465,
    range: 225,
    colorCore: '#ffedd5',
    colorOuter: '#9a3412',
    glowRgba: 'rgba(154, 52, 18, 0.48)',
    desc: '林地浣熊拼装的喇叭口霰弹枪，近距喷吐3发散弹威力扎实。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'shotgun',
    behavior: 'rangedSpread',
    projectileKind: 'pellet',
    projectileCount: 3,
    spreadAngle: 0.28,
    projectileSpeed: 520,
  },
  {
    id: 'scrapFerretPistol',
    classId: 'ranger',
    name: '雪貂速枪',
    enName: 'Scrap Ferret SMG',
    emoji: '◆',
    rarity: 'common',
    damage: 1.5,
    cooldown: 160,
    range: 300,
    colorCore: '#f1f5f9',
    colorOuter: '#64748b',
    glowRgba: 'rgba(100, 116, 139, 0.48)',
    desc: '机械雪貂改装的轻型冲锋手枪，连绵弹丸持续压制前排怪物。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'smg',
    behavior: 'rangedRapid',
    projectileKind: 'pellet',
    projectileSpeed: 580,
  },
  {
    id: 'emberAcornLauncher',
    classId: 'ranger',
    name: '爆裂火栗筒',
    enName: 'Ember Acorn Launcher',
    emoji: '◆',
    rarity: 'common',
    damage: 4.2,
    cooldown: 515,
    range: 320,
    colorCore: '#fef08a',
    colorOuter: '#ea580c',
    glowRgba: 'rgba(234, 88, 12, 0.5)',
    desc: '发射烤熟火药板栗的便携小炮，落地炸开炽热火花灼烧一片！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'cannon',
    behavior: 'rangedExplosive',
    projectileKind: 'pinecone',
    projectileSpeed: 440,
    explosionRadius: 44,
    burn: true,
  },

  // --- Fine (8) ---
  {
    id: 'fluffShotgun',
    classId: 'ranger',
    name: '双管绒枪',
    enName: 'Fluff Shotgun',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.2,
    cooldown: 450,
    range: 250,
    colorCore: '#fef3c7',
    colorOuter: '#f59e0b',
    glowRgba: 'rgba(245, 158, 11, 0.54)',
    desc: '粗犷可爱的双管毛绒猎枪，一发轰出4颗扇形散布猎弹近距爆发。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'shotgun',
    behavior: 'rangedSpread',
    projectileKind: 'pellet',
    projectileCount: 4,
    spreadAngle: 0.3,
    projectileSpeed: 560,
  },
  {
    id: 'starFoxBow',
    classId: 'ranger',
    name: '星狐长弓',
    enName: 'Star Fox Bow',
    emoji: '◆',
    rarity: 'fine',
    damage: 5.8,
    cooldown: 325,
    range: 470,
    colorCore: '#fef9c3',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.56)',
    desc: '星辉狐耳反曲长弓，射出疾驰穿透3名敌人的炽亮星辰光箭。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'bow',
    behavior: 'rangedPierce',
    projectileKind: 'starArrow',
    projectileSpeed: 720,
    pierce: 3,
  },
  {
    id: 'confettiSmg',
    classId: 'ranger',
    name: '幻彩冲锋枪',
    enName: 'Confetti SMG',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.0,
    cooldown: 118,
    range: 350,
    colorCore: '#fdf2f8',
    colorOuter: '#ec4899',
    glowRgba: 'rgba(236, 72, 153, 0.54)',
    desc: '派对风高频彩弹冲锋枪，以疾风骤雨般的缤纷彩粒淹没对手。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'smg',
    behavior: 'rangedRapid',
    projectileKind: 'confetti',
    projectileSpeed: 620,
    rainbow: true,
  },
  {
    id: 'frostHareCrossbow',
    classId: 'ranger',
    name: '冰兔手弩',
    enName: 'Frost Hare Crossbow',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.4,
    cooldown: 305,
    range: 410,
    colorCore: '#ecfeff',
    colorOuter: '#06b6d4',
    glowRgba: 'rgba(6, 182, 212, 0.56)',
    desc: '雪兔猎手的精巧三连手弩，齐射3枚穿透寒冰弩矢封锁走位。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'bow',
    behavior: 'rangedSpread',
    projectileKind: 'snowflake',
    projectileCount: 3,
    spreadAngle: 0.18,
    projectileSpeed: 650,
    pierce: 1,
  },
  {
    id: 'boomerangShibaDisc',
    classId: 'ranger',
    name: '柴犬盘枪',
    enName: 'Shiba Disc Launcher',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.6,
    cooldown: 270,
    range: 420,
    colorCore: '#fef9c3',
    colorOuter: '#f97316',
    glowRgba: 'rgba(249, 115, 22, 0.56)',
    desc: '柴犬游侠的动能飞盘枪，锯齿飞盘在通道内狂弹4次收割敌群！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'rifle',
    behavior: 'rangedBounce',
    projectileKind: 'boomerang',
    projectileSpeed: 600,
    bounces: 4,
    pierce: 1,
  },
  {
    id: 'honeybeeMinigun',
    classId: 'ranger',
    name: '蜜蜂机枪',
    enName: 'Honeybee Minigun',
    emoji: '◆',
    rarity: 'fine',
    damage: 1.8,
    cooldown: 108,
    range: 380,
    colorCore: '#fef08a',
    colorOuter: '#eab308',
    glowRgba: 'rgba(234, 179, 8, 0.56)',
    desc: '蜂巢动力连发小机枪，自动微调追踪目标倾泻蜂刺弹雨！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'gatling',
    behavior: 'rangedRapid',
    projectileKind: 'bee',
    projectileSpeed: 600,
    homing: true,
  },
  {
    id: 'pumpkinCatMortar',
    classId: 'ranger',
    name: '南瓜榴炮',
    enName: 'Pumpkin Cat Mortar',
    emoji: '◆',
    rarity: 'fine',
    damage: 6.6,
    cooldown: 485,
    range: 400,
    colorCore: '#ffedd5',
    colorOuter: '#ea580c',
    glowRgba: 'rgba(234, 88, 12, 0.58)',
    desc: '万圣黑猫主题榴弹发射器，弹跳南瓜炸弹爆出大范围炽橙冲击波！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'cannon',
    behavior: 'rangedExplosive',
    projectileKind: 'pumpkin',
    projectileSpeed: 480,
    bounces: 1,
    explosionRadius: 62,
  },
  {
    id: 'cobaltLynxCarbine',
    classId: 'ranger',
    name: '猞猁步枪',
    enName: 'Cobalt Lynx Carbine',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.4,
    cooldown: 230,
    range: 480,
    colorCore: '#e0f2fe',
    colorOuter: '#2563eb',
    glowRgba: 'rgba(37, 99, 235, 0.56)',
    desc: '战术猞猁精工步枪，高速穿透能量弹稳定精准点杀强敌。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'rifle',
    behavior: 'rangedPierce',
    projectileKind: 'railBolt',
    projectileSpeed: 760,
    pierce: 2,
  },

  // --- Epic (7) ---
  {
    id: 'thunderCheetahRifle',
    classId: 'ranger',
    name: '猎豹雷狙',
    enName: 'Thunder Cheetah Rifle',
    emoji: '◆',
    rarity: 'epic',
    damage: 11.2,
    cooldown: 460,
    range: 620,
    colorCore: '#fefce8',
    colorOuter: '#eab308',
    glowRgba: 'rgba(250, 204, 21, 0.64)',
    desc: '猎豹纹电磁狙击步枪，瞬发射出超高速穿透电浆轨弹与雷弧尾迹。',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'rifle',
    behavior: 'rangedRail',
    projectileKind: 'railBolt',
    projectileSpeed: 980,
    pierce: 5,
  },
  {
    id: 'rainbowGatling',
    classId: 'ranger',
    name: '彩虹机炮',
    enName: 'Rainbow Gatling',
    emoji: '◆',
    rarity: 'epic',
    damage: 2.9,
    cooldown: 90,
    range: 420,
    colorCore: '#ffffff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.62)',
    desc: '多管旋转炫彩机炮，超高速倾泻火/冰/毒/雷/奥术五彩元素弹幕！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'gatling',
    behavior: 'rangedRapid',
    projectileKind: 'gatling',
    projectileSpeed: 700,
    rainbow: true,
  },
  {
    id: 'crimsonWolfScattergun',
    classId: 'ranger',
    name: '血狼猎枪',
    enName: 'Crimson Wolf Scattergun',
    emoji: '◆',
    rarity: 'epic',
    damage: 2.8,
    cooldown: 410,
    range: 300,
    colorCore: '#ffe4e6',
    colorOuter: '#e11d48',
    glowRgba: 'rgba(225, 29, 72, 0.62)',
    desc: '赤狼猎手重型转轮霰弹，贴脸六弹齐轰穿透撕裂整排怪物！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'shotgun',
    behavior: 'rangedSpread',
    projectileKind: 'pellet',
    projectileCount: 6,
    spreadAngle: 0.36,
    projectileSpeed: 640,
    pierce: 1,
  },
  {
    id: 'plasmaOtterLauncher',
    classId: 'ranger',
    name: '海獭电炮',
    enName: 'Plasma Otter Launcher',
    emoji: '◆',
    rarity: 'epic',
    damage: 10.5,
    cooldown: 460,
    range: 500,
    colorCore: '#e0e7ff',
    colorOuter: '#6366f1',
    glowRgba: 'rgba(99, 102, 241, 0.64)',
    desc: '发射自动制导等离子飞弹的科幻重炮，命中爆出巨幅奥能星爆！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'cannon',
    behavior: 'rangedExplosive',
    projectileKind: 'explosive',
    projectileSpeed: 560,
    explosionRadius: 78,
    homing: true,
  },
  {
    id: 'moonlightDeerLongbow',
    classId: 'ranger',
    name: '灵鹿月弓',
    enName: 'Moonlight Deer Longbow',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.5,
    cooldown: 300,
    range: 540,
    colorCore: '#f0f9ff',
    colorOuter: '#818cf8',
    glowRgba: 'rgba(129, 140, 248, 0.64)',
    desc: '圣鹿鹿角雕琢的月华大弓，一弦三箭齐发，每箭皆可贯穿四敌！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'bow',
    behavior: 'rangedPierce',
    projectileKind: 'starArrow',
    projectileCount: 3,
    spreadAngle: 0.14,
    projectileSpeed: 800,
    pierce: 4,
  },
  {
    id: 'ricochetFerretSMG',
    classId: 'ranger',
    name: '雪貂弹枪',
    enName: 'Ricochet Ferret SMG',
    emoji: '◆',
    rarity: 'epic',
    damage: 3.2,
    cooldown: 115,
    range: 420,
    colorCore: '#d1fae5',
    colorOuter: '#14b8a6',
    glowRgba: 'rgba(20, 184, 166, 0.62)',
    desc: '高频连射碧绿激光圆盘的战术微冲，满屏弹射清场无死角！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'smg',
    behavior: 'rangedBounce',
    projectileKind: 'disc',
    projectileSpeed: 700,
    bounces: 4,
  },
  {
    id: 'solarFoxRailgun',
    classId: 'ranger',
    name: '炽狐轨炮',
    enName: 'Solar Fox Railgun',
    emoji: '◆',
    rarity: 'epic',
    damage: 11.5,
    cooldown: 450,
    range: 640,
    colorCore: '#fef08a',
    colorOuter: '#f97316',
    glowRgba: 'rgba(249, 115, 22, 0.66)',
    desc: '炽狐火核驱动的穿甲电磁轨炮，一发炎能射线贯穿6名敌军并引燃！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'rifle',
    behavior: 'rangedRail',
    projectileKind: 'railBolt',
    projectileSpeed: 1020,
    pierce: 6,
    burn: true,
  },

  // --- Legendary (5) ---
  {
    id: 'nebulaPrismCannon',
    classId: 'ranger',
    name: '星云光炮',
    enName: 'Nebula Prism Cannon',
    emoji: '◆',
    rarity: 'legendary',
    damage: 16.0,
    cooldown: 430,
    range: 700,
    colorCore: '#ffffff',
    colorOuter: '#e879f9',
    glowRgba: 'rgba(232, 121, 249, 0.72)',
    desc: '凝聚星云折射核心的传说重炮，360°瞬发贯穿全场的七彩棱镜光束！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'cannon',
    behavior: 'rangedLaser',
    rainbow: true,
  },
  {
    id: 'sdmgSpaceDolphin',
    classId: 'ranger',
    name: '星豚机炮',
    enName: 'Space Dolphin Machine Gun',
    emoji: '◆',
    rarity: 'legendary',
    damage: 4.2,
    cooldown: 78,
    range: 500,
    colorCore: '#e0f2fe',
    colorOuter: '#0ea5e9',
    glowRgba: 'rgba(14, 165, 233, 0.72)',
    desc: '源自深空的传奇海豚双联机炮，极致射速喷射双道追踪星海弹幕！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'gatling',
    behavior: 'rangedRapid',
    projectileKind: 'gatling',
    projectileCount: 2,
    spreadAngle: 0.08,
    projectileSpeed: 780,
    homing: true,
  },
  {
    id: 'phantasmFoxBow',
    classId: 'ranger',
    name: '幻狐九弓',
    enName: 'Phantasm Fox Bow',
    emoji: '◆',
    rarity: 'legendary',
    damage: 5.2,
    cooldown: 260,
    range: 580,
    colorCore: '#ecfeff',
    colorOuter: '#22d3ee',
    glowRgba: 'rgba(34, 211, 238, 0.72)',
    desc: '九尾幻影神弓，瞬间倾泻5支自动寻的且贯穿敌阵的翠蓝幻影星箭！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'bow',
    behavior: 'rangedSpread',
    projectileKind: 'starArrow',
    projectileCount: 5,
    spreadAngle: 0.24,
    projectileSpeed: 840,
    pierce: 4,
    homing: true,
  },
  {
    id: 'supernovaBearBazooka',
    classId: 'ranger',
    name: '星熊重炮',
    enName: 'Supernova Bear Bazooka',
    emoji: '◆',
    rarity: 'legendary',
    damage: 11.5,
    cooldown: 440,
    range: 560,
    colorCore: '#fef9c3',
    colorOuter: '#f59e0b',
    glowRgba: 'rgba(245, 158, 11, 0.74)',
    desc: '星际巨熊的双联超新星火箭筒，轰出双发超大范围核爆炽焰导弹！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'cannon',
    behavior: 'rangedExplosive',
    projectileKind: 'explosive',
    projectileCount: 2,
    spreadAngle: 0.12,
    projectileSpeed: 600,
    explosionRadius: 96,
    burn: true,
  },
  {
    id: 'auroraRailPrism',
    classId: 'ranger',
    name: '极光主炮',
    enName: 'Aurora Rail Prism',
    emoji: '◆',
    rarity: 'legendary',
    damage: 17.2,
    cooldown: 410,
    range: 720,
    colorCore: '#ffffff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.74)',
    desc: '极光水晶与电磁轨融合的狙击主炮，瞬发极宽虹彩轨道光柱毁灭直线强敌！',
    supportsPogo: false,
    attackStyle: 'ranged',
    weaponShape: 'rifle',
    behavior: 'rangedLaser',
    pierce: 8,
    rainbow: true,
  },

  // ===========================================================================
  // CLASS 3: MAGE (27 WEAPONS)
  // ===========================================================================

  // --- Common (7: 1 starter + 6) ---
  {
    id: 'pawGlowWand',
    classId: 'mage',
    name: '荧光爪印杖',
    enName: 'Paw Glow Wand',
    emoji: '◆',
    rarity: 'common',
    isStarter: true,
    damage: 3.2,
    cooldown: 320,
    range: 340,
    colorCore: '#fdf4ff',
    colorOuter: '#a855f7',
    glowRgba: 'rgba(168, 85, 247, 0.48)',
    desc: '镶嵌微光肉垫宝石的学徒法杖，发射稳定温和的奥术星弹。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'wand',
    behavior: 'mageBolt',
    projectileKind: 'pawBolt',
    projectileSpeed: 530,
  },
  {
    id: 'amberSparkWand',
    classId: 'mage',
    name: '琥珀火杖',
    enName: 'Amber Spark Wand',
    emoji: '◆',
    rarity: 'common',
    damage: 3.1,
    cooldown: 320,
    range: 330,
    colorCore: '#fef08a',
    colorOuter: '#f97316',
    glowRgba: 'rgba(249, 115, 22, 0.48)',
    desc: '赤狐学徒的火晶短杖，发射炙热余烬火球并点燃目标。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'wand',
    behavior: 'mageBolt',
    projectileKind: 'pawBolt',
    projectileSpeed: 520,
    burn: true,
  },
  {
    id: 'dewdropOtterWand',
    classId: 'mage',
    name: '海獭露杖',
    enName: 'Dewdrop Otter Wand',
    emoji: '◆',
    rarity: 'common',
    damage: 2.9,
    cooldown: 300,
    range: 340,
    colorCore: '#ecfeff',
    colorOuter: '#0ea5e9',
    glowRgba: 'rgba(14, 165, 233, 0.48)',
    desc: '晨露凝结的海獭水杖，射出可在墙面轻快弹跳2次的水珠弹。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'wand',
    behavior: 'mageBounce',
    projectileKind: 'waterDrop',
    projectileSpeed: 440,
    bounces: 2,
  },
  {
    id: 'leafSquirrelTome',
    classId: 'mage',
    name: '落叶秘典',
    enName: 'Leaf Squirrel Tome',
    emoji: '◆',
    rarity: 'common',
    damage: 1.8,
    cooldown: 340,
    range: 330,
    colorCore: '#dcfce7',
    colorOuter: '#22c55e',
    glowRgba: 'rgba(34, 197, 94, 0.48)',
    desc: '森之松鼠手抄的自然魔法书，翻页飘出2枚翠绿奥术叶弹。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'tome',
    behavior: 'mageFan',
    projectileKind: 'leaf',
    projectileCount: 2,
    spreadAngle: 0.22,
    projectileSpeed: 500,
  },
  {
    id: 'glowShroomOrb',
    classId: 'mage',
    name: '菇灵宝珠',
    enName: 'Glow Shroom Orb',
    emoji: '◆',
    rarity: 'common',
    damage: 2.8,
    cooldown: 330,
    range: 360,
    colorCore: '#e0e7ff',
    colorOuter: '#6366f1',
    glowRgba: 'rgba(99, 102, 241, 0.48)',
    desc: '地底发光菌丝封存的水晶珠，释放自动追逐敌人的蓝紫孢子球。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'orb',
    behavior: 'mageHoming',
    projectileKind: 'sporeCap',
    projectileSpeed: 450,
    homing: true,
  },
  {
    id: 'staticBunnyWand',
    classId: 'mage',
    name: '静电兔杖',
    enName: 'Static Bunny Wand',
    emoji: '◆',
    rarity: 'common',
    damage: 0.9,
    cooldown: 200,
    range: 320,
    colorCore: '#fefce8',
    colorOuter: '#eab308',
    glowRgba: 'rgba(234, 179, 8, 0.5)',
    desc: '毛茸茸充满静电的兔耳短杖，长按持续发射自动寻敌的电弧并弹射至2名敌人（0.2秒高频判定）。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'wand',
    behavior: 'mageChain',
    chainJumps: 2,
  },
  {
    id: 'pebbleRuneStaff',
    classId: 'mage',
    name: '石符狐杖',
    enName: 'Pebble Rune Staff',
    emoji: '◆',
    rarity: 'common',
    damage: 3.9,
    cooldown: 380,
    range: 370,
    colorCore: '#e0f2fe',
    colorOuter: '#64748b',
    glowRgba: 'rgba(100, 116, 139, 0.5)',
    desc: '镶嵌古老符石的青狐长杖，发射沉稳穿透的灵能冲击弹。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'staff',
    behavior: 'mageBolt',
    projectileKind: 'soulBlast',
    projectileSpeed: 520,
    pierce: 1,
  },

  // --- Fine (8) ---
  {
    id: 'bubbleWaterTome',
    classId: 'mage',
    name: '水泡魔典',
    enName: 'Bubble Water Tome',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.1,
    cooldown: 235,
    range: 380,
    colorCore: '#ecfeff',
    colorOuter: '#06b6d4',
    glowRgba: 'rgba(6, 182, 212, 0.54)',
    desc: '海獭秘法师的潮汐魔典，翻页涌出可在地形间弹跳4次的晶莹水泡。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'tome',
    behavior: 'mageBounce',
    projectileKind: 'bubble',
    projectileSpeed: 460,
    bounces: 4,
  },
  {
    id: 'frostFoxScepter',
    classId: 'mage',
    name: '霜狐冰杖',
    enName: 'Frost Fox Scepter',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.5,
    cooldown: 285,
    range: 430,
    colorCore: '#f0f9ff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.58)',
    desc: '雪狐冰晶权杖，连发3枚锐利穿透的极寒冰锥齐射破敌。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'staff',
    behavior: 'mageFan',
    projectileKind: 'icicle',
    projectileCount: 3,
    spreadAngle: 0.22,
    projectileSpeed: 600,
    pierce: 2,
  },
  {
    id: 'starfallFoxStaff',
    classId: 'mage',
    name: '星落狐杖',
    enName: 'Starfall Fox Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.2,
    cooldown: 330,
    range: 520,
    colorCore: '#fef08a',
    colorOuter: '#f472b6',
    glowRgba: 'rgba(244, 114, 182, 0.58)',
    desc: '引动穹顶群星的狐火法杖，召唤2颗天降流星直坠鼠标光标轰爆！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'staff',
    behavior: 'mageMeteor',
    projectileCount: 2,
    meteorStyle: 'star',
  },
  {
    id: 'willOWispOrb',
    classId: 'mage',
    name: '幽狐火珠',
    enName: 'Will-o-Wisp Orb',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.7,
    cooldown: 300,
    range: 440,
    colorCore: '#e0e7ff',
    colorOuter: '#818cf8',
    glowRgba: 'rgba(129, 140, 248, 0.56)',
    desc: '灵狐灯火凝成的悬浮宝珠，齐放2团自动追踪并灼烧敌人的鬼火！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'orb',
    behavior: 'mageHoming',
    projectileKind: 'foxEmber',
    projectileCount: 2,
    spreadAngle: 0.26,
    projectileSpeed: 520,
    homing: true,
    burn: true,
  },
  {
    id: 'emeraldVineTome',
    classId: 'mage',
    name: '翠藤魔典',
    enName: 'Emerald Vine Tome',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.6,
    cooldown: 310,
    range: 420,
    colorCore: '#d1fae5',
    colorOuter: '#10b981',
    glowRgba: 'rgba(16, 185, 129, 0.56)',
    desc: '森灵猫妖编纂的翡翠魔典，挥洒3道穿透翠绿月牙气刃横扫洞窟。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'tome',
    behavior: 'mageFan',
    projectileKind: 'leaf',
    projectileCount: 3,
    spreadAngle: 0.28,
    projectileSpeed: 560,
    pierce: 2,
  },
  {
    id: 'sparkLynxStaff',
    classId: 'mage',
    name: '弧光猞杖',
    enName: 'Spark Lynx Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 1.4,
    cooldown: 200,
    range: 380,
    colorCore: '#ecfeff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.58)',
    desc: '苍雷猞猁法杖，长按持续引导自动追踪的青电弧在3名敌人间高频弹射（0.2秒/次判定）。',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'staff',
    behavior: 'mageChain',
    chainJumps: 3,
  },
  {
    id: 'crystalPinballOrb',
    classId: 'mage',
    name: '晶弹宝珠',
    enName: 'Crystal Pinball Orb',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.6,
    cooldown: 260,
    range: 440,
    colorCore: '#fae8ff',
    colorOuter: '#d946ef',
    glowRgba: 'rgba(217, 70, 239, 0.56)',
    desc: '折光水晶奥术宝珠，射出可在洞穴墙壁疯狂弹跳5次的秘能飞轮！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'orb',
    behavior: 'mageBounce',
    projectileKind: 'crystalShard',
    projectileSpeed: 580,
    bounces: 5,
    pierce: 1,
  },
  {
    id: 'crimsonMeteorTome',
    classId: 'mage',
    name: '赤陨残卷',
    enName: 'Crimson Meteor Tome',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.5,
    cooldown: 350,
    range: 500,
    colorCore: '#fef08a',
    colorOuter: '#ef4444',
    glowRgba: 'rgba(239, 68, 68, 0.58)',
    desc: '烈焰狮鹫留下的星陨残卷，召唤2颗炽红陨星轰砸光标并灼烧！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'tome',
    behavior: 'mageMeteor',
    projectileCount: 2,
    burn: true,
    meteorStyle: 'crimsonRock',
  },

  // --- Epic (7) ---
  {
    id: 'thunderCatStaff',
    classId: 'mage',
    name: '雷猫权杖',
    enName: 'Thunder Cat Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 2.1,
    cooldown: 200,
    range: 430,
    colorCore: '#fefce8',
    colorOuter: '#facc15',
    glowRgba: 'rgba(250, 204, 21, 0.64)',
    desc: '炸毛雷猫耳权杖，长按持续锁敌放电并在4名附近敌人间高频弹射（0.2秒/次判定）！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'staff',
    behavior: 'mageChain',
    chainJumps: 4,
  },
  {
    id: 'blackHoleYarnTome',
    classId: 'mage',
    name: '黑洞法典',
    enName: 'Black Hole Yarn Tome',
    emoji: '◆',
    rarity: 'epic',
    damage: 3.6,
    cooldown: 500,
    range: 460,
    colorCore: '#f5d0fe',
    colorOuter: '#7e22ce',
    glowRgba: 'rgba(126, 34, 206, 0.66)',
    desc: '禁忌毛线引力魔典，放出缓缓前行的黑洞绒球涡旋持续牵引并绞杀敌人！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'tome',
    behavior: 'mageBlackHole',
  },
  {
    id: 'razorpineSnowTome',
    classId: 'mage',
    name: '寒松雪典',
    enName: 'Razorpine Snow Tome',
    emoji: '◆',
    rarity: 'epic',
    damage: 3.2,
    cooldown: 220,
    range: 480,
    colorCore: '#ecfeff',
    colorOuter: '#0284c7',
    glowRgba: 'rgba(2, 132, 199, 0.64)',
    desc: '极北冰狐大师的寒松法典，超高频倾泻4枚穿透霜针冰暴！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'tome',
    behavior: 'mageFan',
    projectileKind: 'snowflake',
    projectileCount: 4,
    spreadAngle: 0.24,
    projectileSpeed: 660,
    pierce: 2,
  },
  {
    id: 'nebulaArcanumOrb',
    classId: 'mage',
    name: '星云奥珠',
    enName: 'Nebula Arcanum Orb',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.4,
    cooldown: 310,
    range: 520,
    colorCore: '#fce7f3',
    colorOuter: '#c026d3',
    glowRgba: 'rgba(192, 38, 211, 0.64)',
    desc: '凝聚星云尘埃的秘法宝珠，齐放3颗寻敌爆裂星云奥术弹！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'orb',
    behavior: 'mageHoming',
    projectileKind: 'soulBlast',
    projectileCount: 3,
    spreadAngle: 0.35,
    projectileSpeed: 540,
    homing: true,
    explosionRadius: 48,
  },
  {
    id: 'cometKitsuneStaff',
    classId: 'mage',
    name: '彗狐星杖',
    enName: 'Comet Kitsune Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 6.4,
    cooldown: 310,
    range: 560,
    colorCore: '#fef9c3',
    colorOuter: '#ec4899',
    glowRgba: 'rgba(236, 72, 153, 0.64)',
    desc: '九尾星占师的彗星法杖，引落3颗璀璨流星雨密集轰炸目标区域！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'staff',
    behavior: 'mageMeteor',
    projectileCount: 3,
    meteorStyle: 'kitsuneComet',
  },
  {
    id: 'prismaticBounceOrb',
    classId: 'mage',
    name: '七彩弹珠',
    enName: 'Prismatic Bounce Orb',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.5,
    cooldown: 240,
    range: 500,
    colorCore: '#ffffff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.64)',
    desc: '七彩折光琉璃球，双发弹跳6次的虹彩奥术泡把房间变成弹珠台！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'orb',
    behavior: 'mageBounce',
    projectileKind: 'bubble',
    projectileCount: 2,
    spreadAngle: 0.2,
    projectileSpeed: 560,
    bounces: 6,
    rainbow: true,
  },
  {
    id: 'voidVortexStaff',
    classId: 'mage',
    name: '虚空权杖',
    enName: 'Void Vortex Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.2,
    cooldown: 480,
    range: 500,
    colorCore: '#e0e7ff',
    colorOuter: '#4c1d95',
    glowRgba: 'rgba(76, 29, 149, 0.66)',
    desc: '黑猫占星师的深空权杖，释放更具毁灭性的虚空引力漩涡吞噬敌军！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'staff',
    behavior: 'mageBlackHole',
  },

  // --- Legendary (5) ---
  {
    id: 'lastPrismCodex',
    classId: 'mage',
    name: '终焉圣典',
    enName: 'Finale Light Codex',
    emoji: '◆',
    rarity: 'legendary',
    damage: 12.5,
    cooldown: 370,
    range: 660,
    colorCore: '#ffffff',
    colorOuter: '#e879f9',
    glowRgba: 'rgba(232, 121, 249, 0.74)',
    desc: '神话级全光谱圣典，向光标绽放三束汇聚的终焉彩虹奥术激光扇！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'tome',
    behavior: 'mageMultiLaser',
    projectileCount: 3,
    spreadAngle: 0.22,
    rainbow: true,
  },
  {
    id: 'lunarFlareFoxTome',
    classId: 'mage',
    name: '月狐陨典',
    enName: 'Lunar Flare Fox Tome',
    emoji: '◆',
    rarity: 'legendary',
    damage: 6.8,
    cooldown: 290,
    range: 640,
    colorCore: '#ecfeff',
    colorOuter: '#22d3ee',
    glowRgba: 'rgba(34, 211, 238, 0.74)',
    desc: '月神九尾赐福的禁典，凭空召唤5道月耀星陨无视地形倾泻轰炸！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'tome',
    behavior: 'mageMeteor',
    projectileCount: 5,
    rainbow: true,
    meteorStyle: 'lunarCrescent',
  },
  {
    id: 'stormEmperorScepter',
    classId: 'mage',
    name: '雷虎帝杖',
    enName: 'Storm Emperor Scepter',
    emoji: '◆',
    rarity: 'legendary',
    damage: 3.2,
    cooldown: 200,
    range: 520,
    colorCore: '#fefce8',
    colorOuter: '#facc15',
    glowRgba: 'rgba(250, 204, 21, 0.74)',
    desc: '白虎雷帝之杖，长按持续倾泻自动锁敌的万雷链并在至多7名敌人间0.2秒高频弹射！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'staff',
    behavior: 'mageChain',
    chainJumps: 7,
  },
  {
    id: 'cosmicSingularityOrb',
    classId: 'mage',
    name: '奇点黑洞珠',
    enName: 'Cosmic Singularity Orb',
    emoji: '◆',
    rarity: 'legendary',
    damage: 6.4,
    cooldown: 440,
    range: 580,
    colorCore: '#ffffff',
    colorOuter: '#a855f7',
    glowRgba: 'rgba(168, 85, 247, 0.74)',
    desc: '掌中宇宙奇点宝珠，放出虹彩吸积盘超级黑洞疯狂拉扯碾碎一切！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'orb',
    behavior: 'mageBlackHole',
    rainbow: true,
  },
  {
    id: 'celestialPrismScepter',
    classId: 'mage',
    name: '天界七杖',
    enName: 'Celestial Prism Scepter',
    emoji: '◆',
    rarity: 'legendary',
    damage: 11.5,
    cooldown: 360,
    range: 680,
    colorCore: '#ffffff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.74)',
    desc: '传说级天界全光谱圣杖，一挥爆射五束贯穿全屏的璀璨棱镜星辉光束！',
    supportsPogo: false,
    attackStyle: 'mage',
    weaponShape: 'staff',
    behavior: 'mageMultiLaser',
    projectileCount: 5,
    spreadAngle: 0.34,
    rainbow: true,
  },

  // ===========================================================================
  // CLASS 4: SUMMONER (36 WEAPONS: 9 TERRARIA-INSPIRED WHIPS + 27 STAVES)
  // ===========================================================================

  // --- Summoner Whips (9: 1 starter + 1 Common, 2 Fine, 3 Epic, 2 Legendary) ---
  {
    id: 'leatherPawWhip',
    classId: 'summoner',
    name: '绒皮训兽鞭',
    enName: 'Leather Paw Whip',
    emoji: '◆',
    rarity: 'common',
    isStarter: true,
    damage: 2.7,
    cooldown: 325,
    range: 124,
    colorCore: '#fde68a',
    colorOuter: '#b45309',
    glowRgba: 'rgba(180, 83, 9, 0.48)',
    desc: '经典绒皮编织的训兽短鞭，抽击标记目标吸引召唤物集火并附带 +1.0 标记增伤，支持空中下劈弹跳！',
    supportsPogo: true,
    attackStyle: 'summon',
    weaponShape: 'whip',
    behavior: 'summonWhip',
    whipEffect: 'tag',
    whipTagBonus: 1.0,
  },
  {
    id: 'snapthornVineWhip',
    classId: 'summoner',
    name: '荆棘藤蔓鞭',
    enName: 'Snapthorn Vine Whip',
    emoji: '◆',
    rarity: 'common',
    damage: 3.1,
    cooldown: 310,
    range: 134,
    colorCore: '#dcfce7',
    colorOuter: '#16a34a',
    glowRgba: 'rgba(22, 163, 74, 0.52)',
    desc: '丛林棘藤编成的灵巧长鞭，抽击附带毒刺持续侵蚀与攻速鼓舞，赋予目标 +1.2 标记增伤！',
    supportsPogo: true,
    attackStyle: 'summon',
    weaponShape: 'whip',
    behavior: 'summonWhip',
    whipEffect: 'poison',
    whipTagBonus: 1.2,
  },
  {
    id: 'spinalBoneWhip',
    classId: 'summoner',
    name: '骨脊兽爪鞭',
    enName: 'Spinal Bone Whip',
    emoji: '◆',
    rarity: 'fine',
    damage: 4.8,
    cooldown: 330,
    range: 152,
    colorCore: '#f1f5f9',
    colorOuter: '#94a3b8',
    glowRgba: 'rgba(148, 163, 184, 0.56)',
    desc: '古兽脊骨串连而成的破甲长鞭，鞭梢碎裂敌甲并大幅强化召唤物集火 (+1.8 标记增伤)！',
    supportsPogo: true,
    attackStyle: 'summon',
    weaponShape: 'whip',
    behavior: 'summonWhip',
    whipEffect: 'armorBreak',
    whipTagBonus: 1.8,
  },
  {
    id: 'firecrackerFoxWhip',
    classId: 'summoner',
    name: '爆竹狐炎鞭',
    enName: 'Firecracker Fox Whip',
    emoji: '◆',
    rarity: 'fine',
    damage: 5.2,
    cooldown: 350,
    range: 146,
    colorCore: '#fef08a',
    colorOuter: '#f97316',
    glowRgba: 'rgba(249, 115, 22, 0.6)',
    desc: '赤狐爆炎节庆长鞭，点燃目标并种下爆竹印记，召唤物下次命中触发炽焰爆裂 (+2.0 标记增伤)！',
    supportsPogo: true,
    attackStyle: 'summon',
    weaponShape: 'whip',
    behavior: 'summonWhip',
    burn: true,
    whipEffect: 'firecracker',
    whipTagBonus: 2.0,
  },
  {
    id: 'coolFrostWhip',
    classId: 'summoner',
    name: '极寒冰晶鞭',
    enName: 'Cool Frost Whip',
    emoji: '◆',
    rarity: 'epic',
    damage: 7.2,
    cooldown: 325,
    range: 164,
    colorCore: '#ecfeff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.64)',
    desc: '凛冬霜狐凝结的极寒晶鞭，抽击呼啸冰霜雪花减缓敌军并赋予 +2.6 标记增伤！',
    supportsPogo: true,
    attackStyle: 'summon',
    weaponShape: 'whip',
    behavior: 'summonWhip',
    whipEffect: 'frost',
    whipTagBonus: 2.6,
  },
  {
    id: 'durendalHolyWhip',
    classId: 'summoner',
    name: '圣光金鞭',
    enName: 'Sunlit Gold Whip',
    emoji: '◆',
    rarity: 'epic',
    damage: 7.8,
    cooldown: 285,
    range: 170,
    colorCore: '#fefce8',
    colorOuter: '#facc15',
    glowRgba: 'rgba(250, 204, 21, 0.66)',
    desc: '神圣辉金锻造的疾速圣鞭，命中大幅激发挥鞭狂热加速与 +3.0 圣光标记增伤！',
    supportsPogo: true,
    attackStyle: 'summon',
    weaponShape: 'whip',
    behavior: 'summonWhip',
    whipEffect: 'holySpeed',
    whipTagBonus: 3.0,
  },
  {
    id: 'darkHarvestShadowWhip',
    classId: 'summoner',
    name: '暗影冥鞭',
    enName: 'Dark Harvest Shadow Whip',
    emoji: '◆',
    rarity: 'epic',
    damage: 8.4,
    cooldown: 305,
    range: 176,
    colorCore: '#f3e8ff',
    colorOuter: '#9333ea',
    glowRgba: 'rgba(147, 51, 234, 0.66)',
    desc: '暗影猫妖执掌的收割冥鞭，召唤物攻击标记目标时引爆幽紫暗影震荡溅射 (+3.3 标记增伤)！',
    supportsPogo: true,
    attackStyle: 'summon',
    weaponShape: 'whip',
    behavior: 'summonWhip',
    whipEffect: 'darkHarvest',
    whipTagBonus: 3.3,
  },
  {
    id: 'morningStarWhip',
    classId: 'summoner',
    name: '晨星狼锤鞭',
    enName: 'Morning Star Whip',
    emoji: '◆',
    rarity: 'legendary',
    damage: 13.5,
    cooldown: 410,
    range: 184,
    colorCore: '#fef9c3',
    colorOuter: '#f59e0b',
    glowRgba: 'rgba(245, 158, 11, 0.74)',
    desc: '重型金星狼牙流星链鞭，毁灭级重抽震碎强敌并赐予召唤物暴击标记与 +4.5 增伤！',
    supportsPogo: true,
    attackStyle: 'summon',
    weaponShape: 'whip',
    behavior: 'summonWhip',
    whipEffect: 'morningStar',
    whipTagBonus: 4.5,
  },
  {
    id: 'kaleidoscopePrismWhip',
    classId: 'summoner',
    name: '万花筒鞭',
    enName: 'Kaleidoscope Prism Whip',
    emoji: '◆',
    rarity: 'legendary',
    damage: 12.6,
    cooldown: 295,
    range: 198,
    colorCore: '#ffffff',
    colorOuter: '#e879f9',
    glowRgba: 'rgba(232, 121, 249, 0.76)',
    desc: '光之女皇赐福的终极虹彩棱镜圣鞭！超远挥击绽放七彩星爆并赋予召唤物 +5.5 暴击标记增伤！',
    supportsPogo: true,
    attackStyle: 'summon',
    weaponShape: 'whip',
    behavior: 'summonWhip',
    rainbow: true,
    whipEffect: 'kaleidoscope',
    whipTagBonus: 5.5,
  },

  // --- Summoner Staves: Common (7: 1 secondary starter + 6) ---
  {
    id: 'finchStaff',
    classId: 'summoner',
    name: '小麻雀绒杖',
    enName: 'Finch Staff',
    emoji: '◆',
    rarity: 'common',
    isStarter: true,
    damage: 1.7,
    cooldown: 300,
    range: 375,
    colorCore: '#fef9c3',
    colorOuter: '#eab308',
    glowRgba: 'rgba(234, 179, 8, 0.48)',
    desc: '暖绒雀巢木杖，召唤栖息在头顶的可爱像素小麻雀俯冲啄击敌人！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'finch',
    minionColorA: '#fde047',
    minionColorB: '#fef9c3',
    slotCost: 1,
  },
  {
    id: 'fluffSlimeStaff',
    classId: 'summoner',
    name: '绒泥灵杖',
    enName: 'Fluff Slime Staff',
    emoji: '◆',
    rarity: 'common',
    damage: 1.8,
    cooldown: 320,
    range: 340,
    colorCore: '#e0f2fe',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.5)',
    desc: '召唤Q弹长着兽耳的毛绒史莱姆，蹦跳撞击并压制来犯敌人！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'slime',
    minionColorA: '#38bdf8',
    minionColorB: '#7dd3fc',
    slotCost: 1,
  },
  {
    id: 'honeyBeeStaff',
    classId: 'summoner',
    name: '蜜蜂花杖',
    enName: 'Honeybee Blossom Staff',
    emoji: '◆',
    rarity: 'common',
    damage: 1.7,
    cooldown: 310,
    range: 380,
    colorCore: '#fef08a',
    colorOuter: '#f59e0b',
    glowRgba: 'rgba(245, 158, 11, 0.5)',
    desc: '花蜜芬芳的绒球蜂杖，召唤圆滚滚的小蜜蜂群敏锐追螫敌人！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'finch',
    minionColorA: '#f59e0b',
    minionColorB: '#fef08a',
    slotCost: 1,
  },
  {
    id: 'owlWhistleStaff',
    classId: 'summoner',
    name: '猫头鹰哨杖',
    enName: 'Owl Whistle Staff',
    emoji: '◆',
    rarity: 'common',
    damage: 1.85,
    cooldown: 315,
    range: 390,
    colorCore: '#ffedd5',
    colorOuter: '#b45309',
    glowRgba: 'rgba(180, 83, 9, 0.5)',
    desc: '林间木雕猫头鹰哨杖，唤出夜视敏锐的小绒枭无声俯冲奇袭！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'finch',
    minionColorA: '#d97706',
    minionColorB: '#ffedd5',
    slotCost: 1,
  },
  {
    id: 'blueJayStaff',
    classId: 'summoner',
    name: '蓝鹊羽杖',
    enName: 'Blue Jay Feather Staff',
    emoji: '◆',
    rarity: 'common',
    damage: 1.75,
    cooldown: 300,
    range: 400,
    colorCore: '#dbeafe',
    colorOuter: '#2563eb',
    glowRgba: 'rgba(37, 99, 235, 0.5)',
    desc: '缀满天蓝尾羽的雀灵法杖，召唤疾飞如箭的蓝鹊穿梭啄击！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'finch',
    minionColorA: '#3b82f6',
    minionColorB: '#dbeafe',
    slotCost: 1,
  },
  {
    id: 'berrySlimeStaff',
    classId: 'summoner',
    name: '莓泥灵杖',
    enName: 'Berry Slime Staff',
    emoji: '◆',
    rarity: 'common',
    damage: 1.95,
    cooldown: 320,
    range: 350,
    colorCore: '#fce7f3',
    colorOuter: '#ec4899',
    glowRgba: 'rgba(236, 72, 153, 0.5)',
    desc: '甜丝丝的草莓果冻杖，召唤粉嫩莓果绒耳史莱姆猛烈弹跳冲撞！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'slime',
    minionColorA: '#f472b6',
    minionColorB: '#fbcfe8',
    slotCost: 1,
  },
  {
    id: 'lavaPupStaff',
    classId: 'summoner',
    name: '熔岩幼犬杖',
    enName: 'Lava Pup Staff',
    emoji: '◆',
    rarity: 'common',
    damage: 2.1,
    cooldown: 325,
    range: 360,
    colorCore: '#fef08a',
    colorOuter: '#ea580c',
    glowRgba: 'rgba(234, 88, 12, 0.52)',
    desc: '暖烘烘的火山狗爪木杖，召唤炽热滚烫的熔岩绒幼犬扑咬敌人！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'slime',
    minionColorA: '#f97316',
    minionColorB: '#fde047',
    burn: true,
    slotCost: 1,
  },

  // --- Fine (8) ---
  {
    id: 'frostBunnyStaff',
    classId: 'summoner',
    name: '冰兔跃杖',
    enName: 'Frost Bunny Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.4,
    cooldown: 315,
    range: 380,
    colorCore: '#ecfeff',
    colorOuter: '#06b6d4',
    glowRgba: 'rgba(6, 182, 212, 0.56)',
    desc: '晶莹雪绒法杖，召唤长耳冰晶雪兔高频跃起冰霜铁头功！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'slime',
    minionColorA: '#22d3ee',
    minionColorB: '#ecfeff',
    slotCost: 1,
  },
  {
    id: 'nightBatStaff',
    classId: 'summoner',
    name: '夜蝠果杖',
    enName: 'Night Bat Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.7,
    cooldown: 320,
    range: 420,
    colorCore: '#ffe4e6',
    colorOuter: '#e11d48',
    glowRgba: 'rgba(225, 29, 72, 0.58)',
    desc: '召唤成半月阵型护卫的夜影果蝠，高速穿梭俯冲斩击后俐落归队！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'bat',
    minionColorA: '#e11d48',
    minionColorB: '#6b21a8',
    slotCost: 1,
  },
  {
    id: 'crimsonBatStaff',
    classId: 'summoner',
    name: '猩红血蝠杖',
    enName: 'Crimson Bloodbat Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.9,
    cooldown: 315,
    range: 430,
    colorCore: '#fecdd3',
    colorOuter: '#be123c',
    glowRgba: 'rgba(190, 18, 60, 0.58)',
    desc: '血月祭坛的猩红蝠杖，召唤迅猛赤翼血蝠成群穿刺撕裂目标！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'bat',
    minionColorA: '#f43f5e',
    minionColorB: '#881337',
    slotCost: 1,
  },
  {
    id: 'shadowRavenStaff',
    classId: 'summoner',
    name: '暗鸦影杖',
    enName: 'Shadow Raven Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.8,
    cooldown: 315,
    range: 430,
    colorCore: '#e2e8f0',
    colorOuter: '#6366f1',
    glowRgba: 'rgba(99, 102, 241, 0.58)',
    desc: '幽夜渡鸦权杖，召唤漆黑紫瞳的暗影渡鸦编队疾速扑杀！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'bat',
    minionColorA: '#6366f1',
    minionColorB: '#1e1b4b',
    slotCost: 1,
  },
  {
    id: 'starMothStaff',
    classId: 'summoner',
    name: '星蛾流光杖',
    enName: 'Star Moth Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 2.95,
    cooldown: 310,
    range: 440,
    colorCore: '#fef9c3',
    colorOuter: '#a855f7',
    glowRgba: 'rgba(168, 85, 247, 0.58)',
    desc: '荧光鳞粉织成的星蛾法杖，召唤流光绒蛾翩翩飞袭撒落星尘！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'bat',
    minionColorA: '#c084fc',
    minionColorB: '#38bdf8',
    slotCost: 1,
  },
  {
    id: 'spiritBladeStaff',
    classId: 'summoner',
    name: '灵刃魔杖',
    enName: 'Spirit Blade Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 3.0,
    cooldown: 310,
    range: 440,
    colorCore: '#ecfeff',
    colorOuter: '#22d3ee',
    glowRgba: 'rgba(34, 211, 238, 0.6)',
    desc: '召唤悬空列阵的幽光灵刃魔剑，以极高频率往复穿刺切碎敌群！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'blade',
    minionColorA: '#06b6d4',
    minionColorB: '#ecfeff',
    slotCost: 1,
  },
  {
    id: 'frostKunaiStaff',
    classId: 'summoner',
    name: '寒霜苦无杖',
    enName: 'Frost Kunai Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 3.15,
    cooldown: 300,
    range: 450,
    colorCore: '#f0f9ff',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.6)',
    desc: '雪狐忍者的冰晶苦无杖，唤出极速飞旋的寒霜苦无密集穿刺！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'blade',
    minionColorA: '#38bdf8',
    minionColorB: '#e0f2fe',
    slotCost: 1,
  },
  {
    id: 'jadeFangBladeStaff',
    classId: 'summoner',
    name: '翡翠双牙杖',
    enName: 'Jade Fang Blade Staff',
    emoji: '◆',
    rarity: 'fine',
    damage: 3.35,
    cooldown: 305,
    range: 450,
    colorCore: '#d1fae5',
    colorOuter: '#10b981',
    glowRgba: 'rgba(16, 185, 129, 0.6)',
    desc: '碧玉狼牙雕成的御剑杖，召唤锐利翠玉灵刃来回急袭斩切！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'blade',
    minionColorA: '#10b981',
    minionColorB: '#d1fae5',
    slotCost: 1,
  },

  // --- Epic (7) ---
  {
    id: 'solarChakramStaff',
    classId: 'summoner',
    name: '烈日飞轮杖',
    enName: 'Solar Chakram Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.1,
    cooldown: 300,
    range: 480,
    colorCore: '#fef08a',
    colorOuter: '#f97316',
    glowRgba: 'rgba(249, 115, 22, 0.64)',
    desc: '烈焰金乌神杖，召唤炽热旋转的烈日炎刃高速穿梭灼烧敌阵！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'blade',
    minionColorA: '#f97316',
    minionColorB: '#fef08a',
    burn: true,
    slotCost: 1,
  },
  {
    id: 'foxFireWispStaff',
    classId: 'summoner',
    name: '狐火灵灯杖',
    enName: 'Foxfire Wisp Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 3.8,
    cooldown: 320,
    range: 480,
    colorCore: '#e0e7ff',
    colorOuter: '#818cf8',
    glowRgba: 'rgba(129, 140, 248, 0.64)',
    desc: '召唤浮空九尾狐火灵灯，自动锁敌齐射追踪灵火余烬！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'foxfire',
    minionColorA: '#6366f1',
    minionColorB: '#a5b4fc',
    slotCost: 1,
  },
  {
    id: 'thunderCloudCatStaff',
    classId: 'summoner',
    name: '雷云喵灵杖',
    enName: 'Thunder Cloud Cat Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.0,
    cooldown: 315,
    range: 490,
    colorCore: '#fefce8',
    colorOuter: '#eab308',
    glowRgba: 'rgba(234, 179, 8, 0.64)',
    desc: '召唤漂浮空中的炸毛雷云小猫灵，自动劈射金黄雷弹轰击敌群！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'foxfire',
    minionColorA: '#eab308',
    minionColorB: '#fef08a',
    slotCost: 1,
  },
  {
    id: 'miniStarshipStaff',
    classId: 'summoner',
    name: '迷你星舰杖',
    enName: 'Mini Starship Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.3,
    cooldown: 310,
    range: 510,
    colorCore: '#ecfeff',
    colorOuter: '#0ea5e9',
    glowRgba: 'rgba(14, 165, 233, 0.64)',
    desc: '外星柯基舰队的微型信号杖，召唤浮空迷你星舰连射苍蓝激光！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'foxfire',
    minionColorA: '#0284c7',
    minionColorB: '#7dd3fc',
    slotCost: 1,
  },
  {
    id: 'crystalTurretStaff',
    classId: 'summoner',
    name: '水晶炮台杖',
    enName: 'Crystal Turret Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.2,
    cooldown: 315,
    range: 500,
    colorCore: '#fce7f3',
    colorOuter: '#ec4899',
    glowRgba: 'rgba(236, 72, 153, 0.64)',
    desc: '秘境晶狐打造的水晶法杖，召唤悬浮玫红水晶炮台持续狙击！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'foxfire',
    minionColorA: '#ec4899',
    minionColorB: '#fbcfe8',
    slotCost: 1,
  },
  {
    id: 'moonlightTotemStaff',
    classId: 'summoner',
    name: '月华图腾杖',
    enName: 'Moonlight Totem Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 4.5,
    cooldown: 315,
    range: 510,
    colorCore: '#d1fae5',
    colorOuter: '#14b8a6',
    glowRgba: 'rgba(20, 184, 166, 0.64)',
    desc: '银月灵狼萨满的图腾杖，召唤碧月灵灯齐射星辉圣弹净化地牢！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'foxfire',
    minionColorA: '#14b8a6',
    minionColorB: '#99f6e4',
    slotCost: 1,
  },
  {
    id: 'prismSaberStaff',
    classId: 'summoner',
    name: '棱镜光剑杖',
    enName: 'Crystal Saber Staff',
    emoji: '◆',
    rarity: 'epic',
    damage: 5.1,
    cooldown: 315,
    range: 540,
    colorCore: '#f5d0fe',
    colorOuter: '#c084fc',
    glowRgba: 'rgba(192, 132, 252, 0.66)',
    desc: '折光紫晶铸造的御剑圣杖，召唤浮空棱镜光剑瞬闪斩裂敌阵！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'terraprisma',
    minionColorA: '#c084fc',
    minionColorB: '#38bdf8',
    slotCost: 1,
  },

  // --- Legendary (5) ---
  {
    id: 'jadeSerpentDragonStaff',
    classId: 'summoner',
    name: '碧玉灵蛇杖',
    enName: 'Jade Serpent Dragon Staff',
    emoji: '◆',
    rarity: 'legendary',
    damage: 5.6,
    cooldown: 320,
    range: 560,
    colorCore: '#d1fae5',
    colorOuter: '#10b981',
    glowRgba: 'rgba(16, 185, 129, 0.72)',
    desc: '东方翠玉龙神法杖，召唤穿墙盘旋的碧玉灵龙！重复召唤延长龙身并飙升威力！',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'stardustDragon',
    minionColorA: '#10b981',
    minionColorB: '#fde047',
    slotCost: 1,
  },
  {
    id: 'stardustDragonStaff',
    classId: 'summoner',
    name: '云霄龙杖',
    enName: 'Skyline Dragon Staff',
    emoji: '◆',
    rarity: 'legendary',
    damage: 6.0,
    cooldown: 320,
    range: 580,
    colorCore: '#cffafe',
    colorOuter: '#06b6d4',
    glowRgba: 'rgba(6, 182, 212, 0.74)',
    desc: '召唤穿墙游弋的绒尾星辰巨龙！重复召唤无限延长龙身（上限10节）并飙升威力！',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'stardustDragon',
    minionColorA: '#22d3ee',
    minionColorB: '#facc15',
    slotCost: 1,
  },
  {
    id: 'abyssalDragonStaff',
    classId: 'summoner',
    name: '深渊龙杖',
    enName: 'Abyssal Star Dragon Staff',
    emoji: '◆',
    rarity: 'legendary',
    damage: 6.4,
    cooldown: 320,
    range: 600,
    colorCore: '#f5d0fe',
    colorOuter: '#9333ea',
    glowRgba: 'rgba(147, 51, 234, 0.74)',
    desc: '统御深空暗星的龙神权杖，召唤紫炎深渊星龙穿墙绞杀！重复召唤无限增长！',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'stardustDragon',
    minionColorA: '#a855f7',
    minionColorB: '#f43f5e',
    slotCost: 1,
  },
  {
    id: 'starlightValkyrieStaff',
    classId: 'summoner',
    name: '星辉女神杖',
    enName: 'Starlight Valkyrie Staff',
    emoji: '◆',
    rarity: 'legendary',
    damage: 7.0,
    cooldown: 315,
    range: 580,
    colorCore: '#fefce8',
    colorOuter: '#facc15',
    glowRgba: 'rgba(250, 204, 21, 0.74)',
    desc: '女武神圣翼赐福的传奇御剑杖，召唤金辉圣洁浮空神剑瞬闪裁决！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'terraprisma',
    minionColorA: '#facc15',
    minionColorB: '#38bdf8',
    slotCost: 1,
  },
  {
    id: 'furryTerraprisma',
    classId: 'summoner',
    name: '霓羽灵刃',
    enName: 'Feather Prism',
    emoji: '◆',
    rarity: 'legendary',
    damage: 7.6,
    cooldown: 310,
    range: 600,
    colorCore: '#ffffff',
    colorOuter: '#f472b6',
    glowRgba: 'rgba(244, 114, 182, 0.75)',
    desc: '传说级幻彩浮空棱镜神剑！如流光般瞬闪劈斩敌人并留下绚丽彩虹轨迹！(1栏位)',
    supportsPogo: false,
    attackStyle: 'summon',
    weaponShape: 'summonStaff',
    behavior: 'summonMinion',
    minionKind: 'terraprisma',
    rainbow: true,
    slotCost: 1,
  },
  {
    id: 'aegisBoomerangShield',
    classId: 'warrior',
    name: '圣光飞盾',
    enName: 'Aegis Boomerang Shield',
    emoji: '◆',
    rarity: 'epic',
    attackStyle: 'melee',
    behavior: 'meleeWave',
    supportsPogo: true,
    damage: 4.4,
    cooldown: 320,
    range: 72,
    weaponShape: 'pan',
    colorCore: '#fef9c3',
    colorOuter: '#f59e0b',
    glowRgba: 'rgba(245,158,11,0.55)',
    desc: '可挥舞重砸也可掷出的圣光回旋飞盾！每第 2 击飞盾自动贯穿折返并消弹回能。',
    projectileKind: 'disc',
    projectileSpeed: 9.2,
    projectileCount: 1,
    pierce: 4,
  },
  {
    id: 'shadowGrappleClaw',
    classId: 'warrior',
    name: '幽影钩爪',
    enName: 'Shadow Grapple Claw',
    emoji: '◆',
    rarity: 'epic',
    attackStyle: 'melee',
    behavior: 'meleeFlurry',
    supportsPogo: true,
    damage: 4.1,
    cooldown: 270,
    range: 74,
    weaponShape: 'dagger',
    colorCore: '#e0f2fe',
    colorOuter: '#06b6d4',
    glowRgba: 'rgba(6,182,212,0.55)',
    desc: '死神月轮钩刃！攻击射出像素锁链钩爪，勾住敌人瞬间疾速滑索突袭并触发必暴一击！',
  },
  {
    id: 'neonTurboSkateboard',
    classId: 'student',
    name: '涡轮滑板',
    enName: 'Neon Turbo Skateboard',
    emoji: '◆',
    rarity: 'epic',
    attackStyle: 'melee',
    behavior: 'meleeSlam',
    supportsPogo: true,
    damage: 4.3,
    cooldown: 300,
    range: 72,
    explosionRadius: 56,
    weaponShape: 'bat',
    colorCore: '#f0abfc',
    colorOuter: '#ec4899',
    glowRgba: 'rgba(236,72,153,0.55)',
    desc: '奔跑自动踏板加速 +30% 并解锁 360° 翻板高跳，高速撞击小怪触发豚跳撞飞！',
  },
  {
    id: 'polaroidFlashCamera',
    classId: 'student',
    name: '闪光相机',
    enName: 'Polaroid Flash Camera',
    emoji: '◆',
    rarity: 'epic',
    attackStyle: 'ranged',
    behavior: 'rangedSpread',
    supportsPogo: false,
    damage: 3.4,
    cooldown: 340,
    range: 260,
    weaponShape: 'book',
    colorCore: '#fef9c3',
    colorOuter: '#38bdf8',
    glowRgba: 'rgba(56,189,248,0.55)',
    desc: '发射闪光光粒，每第 3 拍触发快门定格闪光扇面，冻结扇形内敌人 1.8 秒并附加易伤！',
    projectileKind: 'confetti',
    projectileSpeed: 8.6,
    projectileCount: 3,
    spreadAngle: 0.34,
    pierce: 1,
  },
  ...WARRIOR_EXTRA_WEAPONS,
  ...RANGER_EXTRA_WEAPONS,
  ...MAGE_EXTRA_WEAPONS,
  ...SUMMONER_EXTRA_WEAPONS,
  ...STUDENT_WEAPONS,
];

export const TOTAL_WEAPON_COUNT = FURRY_WEAPONS.length;

const WEAPON_BY_ID = new Map<FurryWeaponId, FurryWeaponDef>(
  FURRY_WEAPONS.map((w) => [w.id, w])
);

export function getClassWeaponCount(classId: FurryClassId): number {
  return FURRY_WEAPONS.filter((w) => w.classId === classId).length;
}

export function getClassWeapons(classId: FurryClassId): FurryWeaponDef[] {
  return FURRY_WEAPONS.filter((w) => w.classId === classId);
}

export function getFurryWeaponDef(id: FurryWeaponId): FurryWeaponDef {
  return WEAPON_BY_ID.get(id) || FURRY_WEAPONS[0];
}

export function getFurryClassDef(id: FurryClassId): FurryClassDef {
  return FURRY_CLASSES.find((c) => c.id === id) || FURRY_CLASSES[0];
}

/**
 * Progressive stage-banded, class-locked roguelike chest weapon roller.
 * - Strictly filters to `w.classId === classId && !ownedSet.has(w.id) && !w.isStarter`.
 *   (Excludes all starter weapons including `leatherPawWhip` & `finchStaff`, while keeping all 8 non-starter whips in the Summoner pool.)
 * - `floorDepth` ranges from 1 (floor 1-1) to 15 (floor 3-5):
 *   - Stage 1 (1..5): mostly Common & Fine; rare Epic only on elite/legendary chests; 0% Legendary on starter/normal chests.
 *   - Stage 2 (6..10): mostly Fine & Epic; small Legendary chance on elite/legendary chests.
 *   - Stage 3 (11..15): mostly Epic & Legendary.
 */
export function rollClassChestWeapon(
  classId: FurryClassId,
  ownedIds: FurryWeaponId[],
  chestTier: 'starter' | 'normal' | 'elite' | 'legendary',
  floorDepth = 1
): FurryWeaponDef | null {
  const ownedSet = new Set<FurryWeaponId>(ownedIds ?? []);
  const pool = FURRY_WEAPONS.filter(
    (w) => w.classId === classId && !ownedSet.has(w.id) && !w.isStarter
  );
  if (pool.length === 0) return null;

  const depth = Math.max(1, Math.min(15, Math.round(Number.isFinite(floorDepth) ? floorDepth : 1)));
  const stage: 1 | 2 | 3 = depth <= 5 ? 1 : depth <= 10 ? 2 : 3;
  const stageProgress = ((depth - 1) % 5) / 4; // 0.0 at x-1 -> 1.0 at x-5

  type TierEndpoints = Record<
    'starter' | 'normal' | 'elite' | 'legendary',
    { start: Record<WeaponRarity, number>; end: Record<WeaponRarity, number> }
  >;

  const stageTables: Record<1 | 2 | 3, TierEndpoints> = {
    // Stage 1 (Floors 1-1 to 1-5): Common & Fine focus; rare Epic on elite/legendary only; 0% Legendary on starter/normal
    1: {
      starter: {
        start: { common: 72, fine: 28, epic: 0, legendary: 0 },
        end: { common: 56, fine: 44, epic: 0, legendary: 0 },
      },
      normal: {
        start: { common: 65, fine: 35, epic: 0, legendary: 0 },
        end: { common: 48, fine: 52, epic: 0, legendary: 0 },
      },
      elite: {
        start: { common: 30, fine: 64, epic: 6, legendary: 0 },
        end: { common: 16, fine: 70, epic: 14, legendary: 0 },
      },
      legendary: {
        start: { common: 0, fine: 72, epic: 26, legendary: 2 },
        end: { common: 0, fine: 56, epic: 38, legendary: 6 },
      },
    },
    // Stage 2 (Floors 2-1 to 2-5): Fine & Epic focus; small Legendary chance on elite/legendary
    2: {
      starter: {
        start: { common: 18, fine: 64, epic: 18, legendary: 0 },
        end: { common: 8, fine: 58, epic: 34, legendary: 0 },
      },
      normal: {
        start: { common: 10, fine: 64, epic: 26, legendary: 0 },
        end: { common: 4, fine: 50, epic: 46, legendary: 0 },
      },
      elite: {
        start: { common: 0, fine: 42, epic: 52, legendary: 6 },
        end: { common: 0, fine: 26, epic: 62, legendary: 12 },
      },
      legendary: {
        start: { common: 0, fine: 18, epic: 66, legendary: 16 },
        end: { common: 0, fine: 8, epic: 66, legendary: 26 },
      },
    },
    // Stage 3 (Floors 3-1 to 3-5): Epic & Legendary focus
    3: {
      starter: {
        start: { common: 0, fine: 18, epic: 62, legendary: 20 },
        end: { common: 0, fine: 6, epic: 56, legendary: 38 },
      },
      normal: {
        start: { common: 0, fine: 12, epic: 58, legendary: 30 },
        end: { common: 0, fine: 0, epic: 52, legendary: 48 },
      },
      elite: {
        start: { common: 0, fine: 0, epic: 54, legendary: 46 },
        end: { common: 0, fine: 0, epic: 34, legendary: 66 },
      },
      legendary: {
        start: { common: 0, fine: 0, epic: 28, legendary: 72 },
        end: { common: 0, fine: 0, epic: 12, legendary: 88 },
      },
    },
  };

  const safeTier: 'starter' | 'normal' | 'elite' | 'legendary' =
    Object.prototype.hasOwnProperty.call(stageTables[stage], chestTier) ? chestTier : 'normal';
  const { start, end } = stageTables[stage][safeTier];
  const rarities: WeaponRarity[] = ['common', 'fine', 'epic', 'legendary'];

  const buckets = rarities
    .map((rarity) => {
      const items = pool.filter((w) => w.rarity === rarity);
      const weight = start[rarity] + (end[rarity] - start[rarity]) * stageProgress;
      return { rarity, items, weight: items.length > 0 ? Math.max(0, weight) : 0 };
    })
    .filter((b) => b.items.length > 0);

  const totalWeight = buckets.reduce((acc, b) => acc + b.weight, 0);
  if (totalWeight <= 0) {
    // Fallback if all weapons in weighted rarities are already owned: prefer lowest remaining rarity in Stage 1/2, highest in Stage 3
    const ordered = stage === 3 ? [...buckets].reverse() : buckets;
    const chosen = ordered[0];
    return chosen.items[Math.floor(Math.random() * chosen.items.length)];
  }

  let r = Math.random() * totalWeight;
  for (const bucket of buckets) {
    if (bucket.weight <= 0) continue;
    r -= bucket.weight;
    if (r <= 0) {
      return bucket.items[Math.floor(Math.random() * bucket.items.length)];
    }
  }
  const fallbackBucket = buckets[buckets.length - 1];
  return fallbackBucket.items[Math.floor(Math.random() * fallbackBucket.items.length)];
}

/**
 * Exact probability weapon chest roller by explicit chest color rarity:
 *   - 白箱 (common):    100% 白武
 *   - 蓝箱 (fine):       70% 蓝武, 30% 白武
 *   - 紫箱 (epic):       70% 紫武, 20% 蓝武, 10% 白武
 *   - 金箱 (legendary):  75% 金武, 25% 紫武 (绝不掉落蓝武)
 */
export function rollWeaponByChestRarity(
  classId: FurryClassId,
  ownedIds: FurryWeaponId[],
  chestRarity: WeaponRarity
): FurryWeaponDef | null {
  const ownedSet = new Set<FurryWeaponId>(ownedIds ?? []);
  const unownedPool = FURRY_WEAPONS.filter(
    (w) => w.classId === classId && !ownedSet.has(w.id) && !w.isStarter
  );
  if (unownedPool.length === 0) return null;

  const CHEST_RARITY_TABLES: Record<WeaponRarity, Record<WeaponRarity, number>> = {
    common: { common: 100, fine: 0, epic: 0, legendary: 0 },
    fine: { common: 30, fine: 70, epic: 0, legendary: 0 },
    epic: { common: 10, fine: 20, epic: 70, legendary: 0 },
    legendary: { common: 0, fine: 0, epic: 25, legendary: 75 },
  };

  const safeRarity: WeaponRarity = Object.prototype.hasOwnProperty.call(
    CHEST_RARITY_TABLES,
    chestRarity
  )
    ? chestRarity
    : 'common';
  const weights = CHEST_RARITY_TABLES[safeRarity];
  const order: WeaponRarity[] = ['legendary', 'epic', 'fine', 'common'];
  const weightedBuckets = order
    .map((rarity) => {
      const items = unownedPool.filter((w) => w.rarity === rarity);
      return { rarity, items, weight: items.length > 0 ? weights[rarity] : 0 };
    })
    .filter((b) => b.items.length > 0 && b.weight > 0);

  const totalWeight = weightedBuckets.reduce((sum, b) => sum + b.weight, 0);
  if (totalWeight > 0) {
    let r = Math.random() * totalWeight;
    for (const bucket of weightedBuckets) {
      r -= bucket.weight;
      if (r <= 0) {
        return bucket.items[Math.floor(Math.random() * bucket.items.length)];
      }
    }
    const last = weightedBuckets[weightedBuckets.length - 1];
    return last.items[Math.floor(Math.random() * last.items.length)];
  }

  // If every weapon in the chest's table is already owned, pick closest remaining unowned class weapon
  const fallbackOrder: WeaponRarity[] =
    safeRarity === 'common'
      ? ['common', 'fine', 'epic', 'legendary']
      : safeRarity === 'fine'
        ? ['fine', 'common', 'epic', 'legendary']
        : safeRarity === 'epic'
          ? ['epic', 'fine', 'legendary', 'common']
          : ['legendary', 'epic', 'fine', 'common'];
  for (const r of fallbackOrder) {
    const items = unownedPool.filter((w) => w.rarity === r);
    if (items.length > 0) {
      return items[Math.floor(Math.random() * items.length)];
    }
  }
  return unownedPool[Math.floor(Math.random() * unownedPool.length)];
}

// =============================================================================
// ENTITY & VFX INTERFACES
// =============================================================================

export interface MinionEntity {
  id: string;
  kind: MinionKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  slotCost: number;
  damage: number;
  attackCdMs: number;
  state: 'idle' | 'dash' | 'return';
  targetId?: string;
  dashTimerMs: number;
  segments?: { x: number; y: number }[];
  segmentCount?: number;
  trail: { x: number; y: number }[];
  hueOffset: number;
  createdAt: number;
  colorA?: string;
  colorB?: string;
  burn?: boolean;
  hitUntilMap?: Map<string, number>;
  speciesSkin?: string;
  weaponId?: string;
}

export type MeleeSlashStyle =
  | 'dagger'
  | 'sword'
  | 'katana'
  | 'greatsword'
  | 'axe'
  | 'spear'
  | 'scythe'
  | 'hammer'
  | 'fan'
  | 'pogo'
  | 'dashSlash'
  | 'diveSlam'
  | 'uppercut';

export interface WeaponSlashVfx {
  x: number;
  y: number;
  angle: number;
  colorCore: string;
  colorOuter: string;
  rainbow?: boolean;
  radius: number;
  life: number;
  maxLife: number;
  style?: MeleeSlashStyle;
  comboStep?: 0 | 1 | 2;
  flipDir?: -1 | 1;
  slashMotif?: SlashMotif;
  weaponId?: string;
  weaponName?: string;
}

export interface ProjectileEntity {
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  damage: number;
  radius: number;
  visualScale?: number;
  charged?: boolean;
  forceCrit?: boolean;
  weaponId?: string;
  trajectory?: TrajectoryKind;
  waveAmp?: number;
  waveFreq?: number;
  trajPhase?: number;
  trajAgeMs?: number;
  baseVx?: number;
  baseVy?: number;
  trailStyle?: 'normal' | 'ribbon' | 'dotted' | 'electric' | 'flame' | 'starlight' | 'rainbow' | 'bubble';
  trailShape?: ParticleShape;
  trailColor2?: string;
  trailSparkCdMs?: number;
  hitShape?: ParticleShape;
  hitShape2?: ParticleShape;
  hitColor2?: string;
  colorCore: string;
  colorOuter: string;
  rainbow?: boolean;
  life: number;
  maxLife: number;
  pierceLeft: number;
  bouncesLeft: number;
  gravity: number;
  burn?: boolean;
  explosionRadius?: number;
  homing?: boolean;
  hitIds: Set<string>;
  trail: { x: number; y: number }[];
}

export interface MeowCatProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  bouncesLeft: number;
  life: number;
  spin: number;
  bounceKind?: BounceVisualKind;
  hitCooldowns: Map<string, number>;
  trail: { x: number; y: number }[];
}

export interface FallingStarProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  damage: number;
  life: number;
  spin: number;
  visualScale?: number;
  explosionRadius?: number;
  colorCore?: string;
  colorOuter?: string;
  rainbow?: boolean;
  burn?: boolean;
  meteorStyle?: MeteorStyle;
  meteorTheme?: MeteorVisualTheme;
  trail: { x: number; y: number }[];
}

export interface PrismLaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  angle: number;
  life: number;
  maxLife: number;
  hitWall: boolean;
  widthScale?: number;
  colorCore?: string;
  colorOuter?: string;
  rainbow?: boolean;
  blackHoleTheme?: BlackHoleTheme;
}

export interface ZenithSword {
  facing: -1 | 1;
  aimAngle: number;
  rx: number;
  ry: number;
  tilt: number;
  dirSign: -1 | 1;
  elapsed: number;
  duration: number;
  damage: number;
  x: number;
  y: number;
  angle: number;
  colorOuter: string;
  colorBlade: string;
  colorCore: string;
  colorHilt: string;
  zenithTheme?: ZenithTheme;
  variantIdx?: number;
  hitCooldowns: Map<string, number>;
  trail: { x: number; y: number }[];
}

export interface ChainLightningVfx {
  points: { x: number; y: number }[];
  colorCore: string;
  colorOuter: string;
  life: number;
  maxLife: number;
}

export interface BlackHoleOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  tickCdMs: number;
  life: number;
  maxLife: number;
  spin: number;
  colorCore?: string;
  colorOuter?: string;
  rainbow?: boolean;
  blackHoleTheme?: BlackHoleTheme;
}

export interface MuzzleFlash {
  x: number;
  y: number;
  angle: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface WhipTagVfx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface WhipLashVfx {
  x: number;
  y: number;
  angle: number;
  range: number;
  colorOuter: string;
  colorCore: string;
  rainbow?: boolean;
  whipEffect?: WhipEffectKind;
  whipStyle?: WhipVisualStyle;
  life: number;
  maxLife: number;
  tipX: number;
  tipY: number;
}

// =============================================================================
// EQUIPPED WEAPON PIXEL-ART RENDERER (ALL 117 WEAPONS BY SHAPE + PALETTE, 360°)
// =============================================================================

export function drawEquippedFurryWeapon(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  aimAngle: number,
  weapon: FurryWeaponDef,
  now: number,
  recoil = 0,
  swingOffset = 0
) {
  // Resolve semantic sprite shape when fruit-themed blades/staffs/axes share weaponShape='fruit'
  let shape = weapon.weaponShape;
  if (shape === 'fruit') {
    const label = `${weapon.name} ${weapon.enName}`.toLowerCase();
    if (/匕|dagger|knife/.test(label)) shape = 'dagger';
    else if (/大剑|greatsword/.test(label)) shape = 'greatsword';
    else if (/剑|刃|blade|sword/.test(label)) shape = 'sword';
    else if (/斧|axe/.test(label)) shape = 'axe';
    else if (/锤|棒|mace|flail|bat/.test(label)) shape = 'bat';
    else if (/法杖|长杖|staff/.test(label)) shape = 'staff';
    else if (/魔杖|wand/.test(label)) shape = 'wand';
    else if (/弓|bow/.test(label)) shape = 'bow';
    else if (/炮|cannon/.test(label)) shape = 'cannon';
    else if (/枪|rifle/.test(label)) shape = 'rifle';
  }
  const targetLen =
    shape === 'greatsword' || shape === 'staff' || shape === 'whip' || shape === 'broom' || shape === 'umbrella'
      ? 36
      : shape === 'gatling' || shape === 'rifle' || shape === 'cannon' || shape === 'katana' || shape === 'guitar' || shape === 'summonStaff'
      ? 32
      : shape === 'ball' || shape === 'fruit' || shape === 'orb' || shape === 'book' || shape === 'flask'
      ? 14
      : shape === 'dagger' || shape === 'chalk' || shape === 'whistle'
      ? 22
      : 28;
  if (
    drawModularEquippedWeapon(
      ctx,
      shape,
      px,
      py,
      aimAngle,
      targetLen,
      recoil,
      swingOffset,
      undefined,
      weapon.attackStyle
    )
  ) {
    return;
  }
  // Fallback to procedural 2x renderer while image streams in
  drawHiResEquippedWeapon(ctx, px, py, aimAngle, weapon, now, recoil, swingOffset);
}

// =============================================================================
// AIM RETICLE
// =============================================================================

export function drawAimReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colorOuter: string,
  colorCore: string,
  now: number,
  isFiring = false
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const spread = Math.round((isFiring ? 7 : 5) + Math.sin(now / 160) * 1.1);

  ctx.save();
  try {
    ctx.strokeStyle = colorOuter;
    ctx.globalAlpha = isFiring ? 0.85 : 0.55;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rx, ry, spread + 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
    rect(ctx, rx - 2, ry - spread - 5, 4, 5, '#090d16');
    rect(ctx, rx - 1, ry - spread - 4, 2, 3, colorOuter);
    rect(ctx, rx - 2, ry + spread, 4, 5, '#090d16');
    rect(ctx, rx - 1, ry + spread + 1, 2, 3, colorOuter);
    rect(ctx, rx - spread - 5, ry - 2, 5, 4, '#090d16');
    rect(ctx, rx - spread - 4, ry - 1, 3, 2, colorOuter);
    rect(ctx, rx + spread, ry - 2, 5, 4, '#090d16');
    rect(ctx, rx + spread + 1, ry - 1, 3, 2, colorOuter);

    rect(ctx, rx - 2, ry - 2, 4, 4, '#090d16');
    rect(ctx, rx - 1, ry - 1, 2, 2, colorCore);
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// WEAPON SLASH VFX
// =============================================================================

export function drawWeaponSlashVfx(
  ctx: CanvasRenderingContext2D,
  se: WeaponSlashVfx,
  now: number
) {
  const t = Math.max(0, se.life / se.maxLife);
  const progress = 1 - t;
  const style: MeleeSlashStyle = se.style ?? 'sword';
  const step = se.comboStep ?? 0;
  const flip = se.flipDir ?? 1;
  const shift = Math.floor(now / 50) % RAINBOW_COLORS.length;
  const colOuter = se.rainbow ? RAINBOW_COLORS[shift] : se.colorOuter;
  const colCore = se.rainbow ? RAINBOW_COLORS[(shift + 2) % RAINBOW_COLORS.length] : se.colorCore;
  const r = Math.max(30, se.radius * 0.85);
  // Scale stroke thickness gracefully when Epic/Legendary Warrior weapons unleash 3x-4x giant slashes!
  const thickBoost = Math.min(2.15, Math.max(1, r / 68));

  // ---- 5. SWORD FLUID 3-HIT BLADE DANCE (Pixelfx Left Slash -> Right Backhand -> Forward Lunge Thrust!) ----
  if (style === 'sword') {
    drawPixelfxSwordCombo(ctx, se, colOuter, colCore, now);
    return;
  }

  ctx.save();
  try {
  ctx.lineCap = 'round';

  // ---- SPECIAL TECHNIQUE A: DASH-SLASH (Blazing Anime Phantom Streak!) ----
  if (style === 'dashSlash') {
    ctx.translate(se.x, se.y);
    ctx.rotate(se.angle);
    const len = Math.max(120, r * 1.95);
    // Wide blazing outer ribbon
    ctx.strokeStyle = colOuter;
    ctx.globalAlpha = Math.min(1, t * 0.52);
    ctx.lineWidth = 22 * thickBoost * t;
    ctx.beginPath();
    ctx.moveTo(-len * 0.65, 0);
    ctx.lineTo(len * 0.55, 0);
    ctx.stroke();

    // High-energy dual speed streaks
    ctx.strokeStyle = colCore;
    ctx.globalAlpha = Math.min(1, t * 1.1);
    ctx.lineWidth = 8 * thickBoost * t;
    ctx.beginPath();
    ctx.moveTo(-len * 0.6, -5 * thickBoost * flip);
    ctx.quadraticCurveTo(0, 6 * thickBoost * flip, len * 0.58, 0);
    ctx.stroke();

    // Pure white razor core
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = Math.min(1, t * 1.4);
    ctx.lineWidth = 3.2 * thickBoost * t;
    ctx.beginPath();
    ctx.moveTo(-len * 0.55, 0);
    ctx.lineTo(len * 0.62, 0);
    ctx.stroke();

    // Sonic boom rings along dash path
    for (const frac of [-0.25, 0.15, 0.48]) {
      ctx.strokeStyle = frac > 0.3 ? '#ffffff' : colCore;
      ctx.globalAlpha = t * 0.85;
      ctx.lineWidth = 2.2 * thickBoost * t;
      ctx.beginPath();
      ctx.ellipse(len * frac, 0, 5 * thickBoost, (14 + progress * 14) * thickBoost * (frac > 0.3 ? 1.1 : 0.8), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // MEAC SCCut.fx Spatial Dimension-Cut Flash right through the dash streak!
    drawMeacDimensionCut(ctx, 0, 0, 0, len * 1.15, 7 * thickBoost, colOuter, colCore, t, now);

    // Starburst flash at blade tip
    const fs = 16 * thickBoost * t;
    rect(ctx, len * 0.56 - fs, -1.5, fs * 2, 3, '#ffffff');
    rect(ctx, len * 0.56 - 1.5, -fs, 3, fs * 2, colCore);
    return;
  }

  // ---- SPECIAL TECHNIQUE B: GROUND-POUND DIVE SLAM (Twin Erupting Crater Shockwaves!) ----
  if (style === 'diveSlam') {
    const slamR = Math.max(78, r * 1.38);
    const expand = 0.45 + progress * 0.72;
    // Ground-level wide shockwave crater rings
    ctx.strokeStyle = colOuter;
    ctx.globalAlpha = Math.min(1, t * 0.95);
    ctx.lineWidth = 10 * thickBoost * t;
    ctx.beginPath();
    ctx.ellipse(se.x, se.y + 12, slamR * expand, 18 * thickBoost * expand, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = colCore;
    ctx.lineWidth = 4 * thickBoost * t;
    ctx.beginPath();
    ctx.ellipse(se.x, se.y + 12, slamR * expand * 0.78, 12 * thickBoost * expand, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Vertical impact energy pillar shooting skyward
    const colW = 34 * thickBoost * t;
    const colH = Math.max(92, slamR * 0.95) * (0.6 + progress * 0.5);
    ctx.fillStyle = colOuter;
    ctx.globalAlpha = t * 0.36;
    ctx.fillRect(Math.round(se.x - colW / 2), Math.round(se.y + 12 - colH), Math.round(colW), Math.round(colH));
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = t * 0.72;
    ctx.fillRect(Math.round(se.x - colW * 0.22), Math.round(se.y + 12 - colH * 0.85), Math.max(2, Math.round(colW * 0.44)), Math.round(colH * 0.85));

    // Radial erupting ground shatter spikes
    for (let i = -3; i <= 3; i++) {
      const ang = -Math.PI / 2 + i * 0.34;
      const spLen = slamR * (0.48 + (i % 2 === 0 ? 0.26 : 0.12)) * (0.7 + progress * 0.45);
      ctx.strokeStyle = Math.abs(i) <= 1 ? '#ffffff' : colCore;
      ctx.globalAlpha = t * 0.92;
      ctx.lineWidth = (3.5 - Math.abs(i) * 0.4) * thickBoost * t;
      ctx.beginPath();
      ctx.moveTo(se.x + i * 8 * thickBoost, se.y + 12);
      ctx.lineTo(se.x + Math.cos(ang) * spLen, se.y + 12 + Math.sin(ang) * spLen);
      ctx.stroke();
    }
    // MEAC Vortex.fx Polar Spiral Accretion Vortex at crater epicenter!
    drawMeacPolarVortex(ctx, se.x, se.y + 4, slamR * 0.55 * expand, colOuter, colCore, Boolean(se.rainbow), t, now, 5);
    return;
  }

  // ---- SPECIAL TECHNIQUE C: RISING DRAGON UPPERCUT (Soaring Spiral Vortex!) ----
  if (style === 'uppercut') {
    const h = Math.max(76, r * 1.35);
    const w = (28 + progress * 16) * thickBoost;
    // Helical rising ribbon
    for (let layer = 0; layer < 2; layer++) {
      ctx.strokeStyle = layer === 0 ? colOuter : '#ffffff';
      ctx.globalAlpha = Math.min(1, t * (layer === 0 ? 0.95 : 1.25));
      ctx.lineWidth = (layer === 0 ? 9 : 3.2) * thickBoost * t;
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const f = i / 14;
        const sx = se.x + Math.sin(f * Math.PI * 3.2 + progress * 8 + layer) * w * (1 - f * 0.35) * flip;
        const sy = se.y + 14 - f * h;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
    // Top rising crescent crown
    ctx.strokeStyle = colCore;
    ctx.globalAlpha = t * 0.95;
    ctx.lineWidth = 5 * thickBoost * t;
    ctx.beginPath();
    ctx.arc(se.x, se.y - h * 0.55, r * 0.65, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();
    return;
  }

  // MEAC KnifeLight.fx + MeleeWeaponEffects Tapered Multi-Band Crescent Ribbon with 16 Elemental 2x Motifs!
  const meacTheme = resolveMeacElementTheme({
    weaponId: se.weaponId,
    weaponName: se.weaponName,
    slashMotif: se.slashMotif,
    colorOuter: se.colorOuter,
    colorCore: se.colorCore,
    rainbow: se.rainbow,
  });
  const meacSeed = hashWeaponSeed(se.weaponId || se.colorOuter || style);

  const drawCrescentArc = (
    cx: number,
    cy: number,
    rad: number,
    aStart: number,
    aEnd: number,
    thick: number,
    perspectiveY = 1,
    planeAngle = se.angle
  ) => {
    drawMeacTaperedKnifeLight(ctx, {
      cx,
      cy,
      radius: rad,
      aStart,
      aEnd,
      maxWidth: thick * thickBoost * 1.18,
      colOuter,
      colCore,
      lifeRatio: t,
      theme: meacTheme,
      now,
      flipDir: flip,
      perspectiveY,
      planeAngle,
      seed: meacSeed,
    });
  };

  // ---- 1. DAGGER / CLAW MOVESET (3-Claw Rips -> Cross X-Slash -> Triple Thrust Needles!) ----
  if (style === 'dagger') {
    ctx.translate(se.x, se.y);
    ctx.rotate(se.angle);
    if (step === 0) {
      // Triple parallel razor claw scratch arcs!
      for (const offset of [-11, 0, 11]) {
        const len = r * (1.05 - Math.abs(offset) * 0.015);
        ctx.strokeStyle = colOuter;
        ctx.globalAlpha = Math.min(1, t * 0.95);
        ctx.lineWidth = 4.5 * t;
        ctx.beginPath();
        ctx.moveTo(8, offset - 10 * flip);
        ctx.quadraticCurveTo(len * 0.6, offset + 2 * flip, len * 1.15, offset + 12 * flip);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8 * t;
        ctx.stroke();
      }
    } else if (step === 1) {
      // Blazing Cross X-Slash centered ahead (MEAC SCCut.fx twin spatial rifts!)
      const cx = r * 0.68;
      const arm = r * 0.56 * (0.8 + progress * 0.35);
      drawMeacDimensionCut(ctx, cx, 0, Math.PI * 0.25, arm * 2.15, 6.5 * thickBoost, colOuter, colCore, t, now);
      drawMeacDimensionCut(ctx, cx, 0, -Math.PI * 0.25, arm * 2.15, 6.5 * thickBoost, colOuter, colCore, t, now);
    } else {
      // Triple Piercing Thrust Storm (3 long glowing needles + wind ring)!
      const lunge = r * (0.85 + progress * 0.55);
      for (const angOff of [-0.18, 0, 0.18]) {
        const len = angOff === 0 ? lunge * 1.2 : lunge * 0.95;
        const ny = Math.sin(angOff) * len;
        const nx = Math.cos(angOff) * len;
        ctx.strokeStyle = colOuter;
        ctx.globalAlpha = Math.min(1, t * 0.9);
        ctx.lineWidth = (angOff === 0 ? 7.5 : 5) * t;
        ctx.beginPath();
        ctx.moveTo(10, ny * 0.2);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (angOff === 0 ? 3 : 1.8) * t;
        ctx.stroke();
      }
      // Piercing shock oval
      ctx.strokeStyle = colCore;
      ctx.globalAlpha = t * 0.8;
      ctx.lineWidth = 2.2 * t;
      ctx.beginPath();
      ctx.ellipse(lunge * 0.58, 0, 6, 18 * (0.7 + progress * 0.5), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }

  // ---- 2. KATANA / IAIJUTSU MOVESET (Flash Draw -> Twin Swallow -> Quad Dimensional Cuts!) ----
  if (style === 'katana') {
    ctx.translate(se.x, se.y);
    ctx.rotate(se.angle);
    if (step === 0) {
      // Razor-sharp horizontal Iaijutsu beam slash (MEAC SCCut.fx spatial cut + tapered crescent!)
      const len = r * 1.44;
      drawMeacDimensionCut(ctx, len * 0.45, 0, 0, len * 1.12, 7.5 * thickBoost, colOuter, colCore, t, now);
      // Subtle trailing crescent behind draw line
      drawCrescentArc(14, 0, r * 0.88, -0.62, 0.62, 10, 0.72, 0);
      // Iai hilt flash star
      const fs = 12 * t;
      rect(ctx, 8 - fs, -1, fs * 2, 2, '#ffffff');
      rect(ctx, 8 - 1, -fs, 2, fs * 2, colCore);
    } else if (step === 1) {
      // Twin Crossing Swallow-Return Slashes!
      const len = r * 1.25;
      for (const tilt of [-0.34, 0.34]) {
        ctx.save();
        try {
          ctx.rotate(tilt);
          ctx.strokeStyle = colOuter;
          ctx.globalAlpha = Math.min(1, t * 0.85);
          ctx.lineWidth = 8.5 * t;
          ctx.beginPath();
          ctx.moveTo(4, -6 * Math.sign(tilt));
          ctx.quadraticCurveTo(len * 0.55, 8 * Math.sign(tilt), len, -2 * Math.sign(tilt));
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.4 * t;
          ctx.stroke();
        } finally {
          ctx.restore();
        }
      }
    } else {
      // Dimensional Judgement Cut (4 intersecting anime/sakura space-slice beams ahead)!
      const cx = r * 0.72;
      const rad = r * 0.72;
      const cuts = [
        { a: -0.65, ox: -8, oy: -6 },
        { a: 0.55, ox: 6, oy: -8 },
        { a: -1.35, ox: 4, oy: 6 },
        { a: 0.08, ox: -4, oy: 8 },
      ];
      // Outer dimensional aura ring
      ctx.strokeStyle = colOuter;
      ctx.globalAlpha = t * 0.45;
      ctx.lineWidth = 3 * t;
      ctx.beginPath();
      ctx.arc(cx, 0, rad * (0.75 + progress * 0.35), 0, Math.PI * 2);
      ctx.stroke();

      cuts.forEach((c, ci) => {
        const lineCol = se.rainbow
          ? RAINBOW_COLORS[(shift + ci) % RAINBOW_COLORS.length]
          : ci % 2 === 0
          ? colOuter
          : colCore;
        drawMeacDimensionCut(ctx, cx + c.ox, c.oy, c.a, rad * 2.35, 5.5 * thickBoost, lineCol, colCore, t, now);
      });
    }
    return;
  }

  // ---- 3. GREATSWORD HEAVY MOVESET (Overhead Titan Cleave -> Rising Uppercut -> Earthsplitter!) ----
  if (style === 'greatsword') {
    const cx = se.x + Math.cos(se.angle) * 14;
    const cy = se.y + Math.sin(se.angle) * 14;
    if (step === 2) {
      // Massive Earthsplitter Heavy Finisher (240° colossal triple arc + shock rays)!
      const bigR = r * 1.24;
      drawCrescentArc(cx, cy, bigR, se.angle - 1.95, se.angle + 1.95, 22);
      drawCrescentArc(cx, cy, bigR * 0.76, se.angle - 1.65, se.angle + 1.65, 10);
      // Radial shock spikes bursting outward
      for (let i = -2; i <= 2; i++) {
        const a = se.angle + i * 0.45;
        const r1 = bigR * 0.85;
        const r2 = bigR * (1.2 + progress * 0.25);
        ctx.strokeStyle = i === 0 ? '#ffffff' : colCore;
        ctx.globalAlpha = t * 0.9;
        ctx.lineWidth = (i === 0 ? 3.5 : 2.2) * t;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.stroke();
      }
    } else {
      // Titan Overhead Cleave / Rising Heavy Uppercut (wide 200° thick arc + outer spark trail)
      const sweepStart = step === 0 ? se.angle - 1.75 : se.angle - 1.45;
      const sweepEnd = step === 0 ? se.angle + 1.55 : se.angle + 1.8;
      drawCrescentArc(cx, cy, r * 1.08, sweepStart, sweepEnd, 18);
      // Secondary inner heavy energy wave
      drawCrescentArc(cx, cy, r * 0.82, sweepStart + 0.25, sweepEnd - 0.25, 7);
    }
    return;
  }

  // ---- 4. AXE / HAMMER BERSERK MOVESET (Heavy Chop -> 360° Whirlwind -> Ground Quake!) ----
  if (style === 'axe') {
    if (step === 1) {
      // BERSERK 360° DOUBLE WHIRLWIND SPIN!
      const spinR = r * 1.15;
      const rot = progress * Math.PI * 3.5 * flip;
      drawCrescentArc(se.x, se.y, spinR, rot, rot + Math.PI * 1.75, 16);
      drawCrescentArc(se.x, se.y, spinR * 0.72, rot + Math.PI, rot + Math.PI * 2.65, 9);
      // Spinning blade sparks around perimeter
      for (let i = 0; i < 6; i++) {
        const a = rot + (i * Math.PI) / 3;
        const sx = se.x + Math.cos(a) * (spinR + 4);
        const sy = se.y + Math.sin(a) * (spinR + 4);
        rect(ctx, sx - 2, sy - 2, 4, 4, i % 2 === 0 ? '#ffffff' : colCore);
      }
    } else if (step === 2) {
      // GROUND QUAKE SHATTER SLAM (wide shock arc + radial earth cracks)!
      const cx = se.x + Math.cos(se.angle) * 20;
      const cy = se.y + Math.sin(se.angle) * 14;
      const slamR = r * 1.22;
      drawCrescentArc(cx, cy, slamR, se.angle - 1.55, se.angle + 1.55, 20);
      // Expanding ground shock ellipse
      ctx.strokeStyle = colCore;
      ctx.globalAlpha = t * 0.9;
      ctx.lineWidth = 3.5 * t;
      ctx.beginPath();
      ctx.ellipse(
        cx + Math.cos(se.angle) * 18,
        se.y + 16,
        slamR * (0.65 + progress * 0.45),
        12 * (0.7 + progress * 0.4),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    } else {
      // Heavy Berserk Axe Chop!
      const cx = se.x + Math.cos(se.angle) * 14;
      const cy = se.y + Math.sin(se.angle) * 14;
      drawCrescentArc(cx, cy, r * 1.05, se.angle - 1.5, se.angle + 1.45, 17);
    }
    return;
  }

  // ---- 4.5 EXTRA HIGH-IMPACT MELEE MOVESETS (Spear / Scythe / Hammer / Fan!) ----
  if (drawExtraMeleeMovesetVfx(ctx, se, colOuter, colCore, now)) {
    return;
  }

  // Default Fallback Pogo Arc (larger, sharper, with trailing glint!)
  const cx = se.x + Math.cos(se.angle) * 12;
  const cy = se.y + Math.sin(se.angle) * 12;
  const halfArc = step === 1 ? 0.66 * Math.PI : 0.58 * Math.PI;
  const aStart = se.angle - halfArc;
  const aEnd = se.angle + halfArc;
  drawCrescentArc(cx, cy, r * (step === 1 ? 1.08 : 1.0), aStart, aEnd, step === 1 ? 16 : 14);

  const glint = Math.floor(now / 45) % 2 === 0;
  if (glint && t > 0.3) {
    const tipA = se.angle + (step === 1 ? -0.4 : 0.4) * flip;
    const gx = cx + Math.cos(tipA) * (r + 5);
    const gy = cy + Math.sin(tipA) * (r + 5);
    rect(ctx, gx - 4, gy - 1, 8, 2, '#ffffff');
    rect(ctx, gx - 1, gy - 4, 2, 8, colCore);
  }
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// GENERIC & SPECIALIZED PROJECTILES (ALL 27 BESPOKE PIXEL-ART KINDS)
// =============================================================================

export function drawProjectile(ctx: CanvasRenderingContext2D, p: ProjectileEntity, now: number) {
  ctx.save();
  try {
  const rbOuter = p.rainbow
    ? RAINBOW_COLORS[Math.floor(now / 65 + (p.x + p.y) * 0.04) % RAINBOW_COLORS.length]
    : p.colorOuter;
  const rbCore = p.rainbow
    ? RAINBOW_COLORS[(Math.floor(now / 65 + (p.x + p.y) * 0.04) + 2) % RAINBOW_COLORS.length]
    : p.colorCore;

  if (p.trail.length > 1) {
    const scaleTrail = p.visualScale ? Math.min(2.3, p.visualScale) : 1;
    const tStyle = p.trailStyle ?? (p.rainbow ? 'rainbow' : 'normal');
    for (let i = 0; i < p.trail.length - 1; i++) {
      const a = p.trail[i];
      const b = p.trail[i + 1];
      const ratio = (i + 1) / p.trail.length;
      const segCol =
        p.rainbow || tStyle === 'rainbow'
          ? RAINBOW_COLORS[(Math.floor(now / 60) + i) % RAINBOW_COLORS.length]
          : tStyle === 'flame'
          ? ratio > 0.65
            ? '#fef08a'
            : ratio > 0.35
            ? '#f97316'
            : '#dc2626'
          : p.kind === 'sakuraPetal'
          ? '#f9a8d4'
          : p.kind === 'waterDrop'
          ? '#38bdf8'
          : p.kind === 'bee'
          ? '#fef08a'
          : p.kind === 'pumpkin'
          ? '#f97316'
          : rbOuter;

      if (tStyle === 'bubble') {
        if (i % 2 === 0) {
          ctx.strokeStyle = segCol;
          ctx.globalAlpha = ratio * 0.72;
          ctx.lineWidth = 1.2 * scaleTrail;
          ctx.beginPath();
          ctx.arc(a.x, a.y, (1.8 + ratio * 3.6) * scaleTrail, 0, Math.PI * 2);
          ctx.stroke();
          rect(ctx, a.x - 1, a.y - 1, 1.5, 1.5, '#ffffff');
        }
        continue;
      }

      if (tStyle === 'dotted') {
        ctx.globalAlpha = ratio * 0.85;
        const ds = Math.max(2, Math.round((2 + ratio * 3.5) * scaleTrail));
        rect(ctx, a.x - ds * 0.5, a.y - ds * 0.5, ds, ds, i % 2 === 0 ? segCol : rbCore);
        continue;
      }

      ctx.strokeStyle = segCol;
      ctx.globalAlpha =
        ratio *
        (tStyle === 'electric' || tStyle === 'ribbon' || tStyle === 'flame'
          ? 0.8
          : p.kind === 'railBolt' || p.kind === 'crescentSlash'
          ? 0.82
          : p.kind === 'leaf' || p.kind === 'sakuraPetal' || p.kind === 'bee'
          ? 0.42
          : 0.58);
      ctx.lineWidth =
        (p.kind === 'terraBeam' || p.kind === 'flameWave' || p.kind === 'crescentSlash'
          ? 3 + ratio * 7.5
          : p.kind === 'railBolt' || p.kind === 'explosive' || p.kind === 'pumpkin'
          ? 2 + ratio * 5
          : p.kind === 'leaf' || p.kind === 'sakuraPetal' || p.kind === 'waterDrop'
          ? 1.4 + ratio * 2.6
          : 1.8 + ratio * 3.8) * scaleTrail;
      ctx.lineCap = 'round';

      if (tStyle === 'electric') {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const jit = Math.sin(now * 0.04 + i * 3.7) * 4.2 * scaleTrail;
        const mx = (a.x + b.x) * 0.5 + (-dy / len) * jit;
        const my = (a.y + b.y) * 0.5 + (dx / len) * jit;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(mx, my);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.38);
        ctx.stroke();
      } else if (tStyle === 'ribbon') {
        // Dual undulating silky ribbon trails
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const wave = Math.sin(now * 0.018 + i * 1.1) * 3.2 * scaleTrail;
        const nx = (-dy / len) * wave;
        const ny = (dx / len) * wave;
        ctx.beginPath();
        ctx.moveTo(a.x + nx, a.y + ny);
        ctx.lineTo(b.x + nx, b.y + ny);
        ctx.stroke();
        ctx.strokeStyle = rbCore;
        ctx.globalAlpha = ratio * 0.65;
        ctx.lineWidth = Math.max(1.2, ctx.lineWidth * 0.5);
        ctx.beginPath();
        ctx.moveTo(a.x - nx * 0.7, a.y - ny * 0.7);
        ctx.lineTo(b.x - nx * 0.7, b.y - ny * 0.7);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (tStyle === 'starlight' && i % 2 === 1) {
          ctx.globalAlpha = ratio * 0.9;
          const ss = Math.max(2, Math.round(2.5 * scaleTrail));
          rect(ctx, a.x - ss, a.y - 0.5, ss * 2, 1, '#ffffff');
          rect(ctx, a.x - 0.5, a.y - ss, 1, ss * 2, rbCore);
        }
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.translate(Math.round(p.x), Math.round(p.y));
  const orbitPulseScale =
    p.trajectory === 'orbitPulse' ? 1 + Math.sin(now * 0.022 + (p.trajPhase ?? 0)) * 0.16 : 1;
  const vScale = (p.visualScale && p.visualScale > 1.02 ? p.visualScale : 1) * orbitPulseScale;
  if (p.charged) {
    // Luminous charged aura halo behind fully/partially charged arrows & mage spells!
    ctx.save();
    try {
      ctx.fillStyle = rbOuter;
      ctx.globalAlpha = 0.28 + Math.sin(now * 0.02) * 0.1;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(10, p.radius * 1.45), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, p.radius * 1.15), 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }
  if (vScale !== 1) {
    ctx.scale(vScale, vScale);
  }
  const rot = Number.isFinite(p.angle) ? p.angle : Math.atan2(p.vy, p.vx);

  if (p.kind === 'acorn') {
    // Textured oak acorn with cross-hatched cap & glossy nut
    ctx.rotate(now * 0.014);
    // Top twig stem
    rect(ctx, -1, -9, 2, 3, '#451a03');
    rect(ctx, 0, -9, 1, 2, '#78350f');
    // Textured cross-hatched acorn cap
    rect(ctx, -6, -6, 12, 5, '#291002');
    rect(ctx, -5, -5, 10, 3, '#78350f');
    rect(ctx, -4, -5, 2, 1, '#a16207');
    rect(ctx, 0, -5, 2, 1, '#a16207');
    rect(ctx, -2, -3, 2, 1, '#451a03');
    rect(ctx, 2, -3, 2, 1, '#451a03');
    // Plump glossy nut body with pointed tip
    rect(ctx, -5, -1, 10, 6, '#451a03');
    rect(ctx, -4, -1, 8, 5, p.colorOuter || '#b45309');
    rect(ctx, -3, 4, 6, 2, '#78350f');
    rect(ctx, -1, 6, 2, 1, '#451a03');
    // Curved specular shine
    rect(ctx, -3, 0, 2, 3, p.colorCore || '#fde68a');
    rect(ctx, -3, 0, 1, 2, '#ffffff');
  } else if (p.kind === 'pellet') {
    // Koi-fish 2x brass/elemental slug with dark rim, specular gleam & trailing flame spark!
    ctx.rotate(rot);
    ctx.save();
    try {
      ctx.scale(0.5, 0.5);
      rect(ctx, -10, -5, 19, 10, '#0b1120');
      rect(ctx, -9, -4, 17, 8, rbOuter);
      rect(ctx, -7, -3, 13, 4, rbCore);
      rect(ctx, 2, -2, 6, 4, '#ffffff');
      rect(ctx, -13, -2, 4, 4, rbCore);
    } finally {
      ctx.restore();
    }
  } else if (p.kind === 'starArrow') {
    // Koi-fish 2x feathered energy war-arrow with barbed broadhead & fletching plumes!
    ctx.rotate(rot);
    ctx.save();
    try {
      ctx.scale(0.5, 0.5);
      ctx.fillStyle = rbOuter;
      ctx.globalAlpha = 0.3;
      ctx.fillRect(-22, -8, 44, 16);
      ctx.globalAlpha = 1;
      // Feathered fletching vanes
      rect(ctx, -21, -8, 10, 5, '#0b1120');
      rect(ctx, -20, -7, 8, 3, rbCore || '#fde047');
      rect(ctx, -21, 3, 10, 5, '#0b1120');
      rect(ctx, -20, 4, 8, 3, rbCore || '#fde047');
      // Arrow shaft with highlight
      rect(ctx, -18, -3, 32, 6, '#0b1120');
      rect(ctx, -17, -2, 30, 4, rbOuter || '#38bdf8');
      rect(ctx, -15, -1, 26, 2, '#ffffff');
      // Barbed broadhead point
      rect(ctx, 10, -7, 10, 14, '#0b1120');
      rect(ctx, 11, -6, 8, 12, '#facc15');
      rect(ctx, 17, -4, 7, 8, '#fef08a');
      rect(ctx, 21, -2, 5, 4, '#ffffff');
    } finally {
      ctx.restore();
    }
  } else if (p.kind === 'confetti') {
    ctx.rotate(now * 0.02 + p.x * 0.05);
    ctx.save();
    try {
      ctx.scale(0.5, 0.5);
      rect(ctx, -9, -7, 18, 14, '#0b1120');
      rect(ctx, -8, -6, 16, 12, rbOuter);
      rect(ctx, -5, -4, 10, 8, rbCore);
      rect(ctx, -3, -2, 5, 4, '#ffffff');
    } finally {
      ctx.restore();
    }
  } else if (p.kind === 'railBolt') {
    // Koi-fish 2x hypersonic railgun plasma spear with trailing shock chevrons!
    ctx.rotate(rot);
    ctx.save();
    try {
      ctx.scale(0.5, 0.5);
      ctx.fillStyle = rbOuter;
      ctx.globalAlpha = 0.34;
      ctx.fillRect(-34, -10, 68, 20);
      ctx.globalAlpha = 1;
      rect(ctx, -28, -6, 56, 12, '#0b1120');
      rect(ctx, -26, -5, 52, 10, rbOuter || '#38bdf8');
      rect(ctx, -22, -3, 46, 6, rbCore || '#facc15');
      rect(ctx, -18, -1, 42, 2, '#ffffff');
      // Supersonic Mach shock cone chevrons
      rect(ctx, -10, -10, 4, 4, rbCore);
      rect(ctx, -10, 6, 4, 4, rbCore);
      rect(ctx, 6, -9, 4, 3, '#ffffff');
      rect(ctx, 6, 6, 4, 3, '#ffffff');
    } finally {
      ctx.restore();
    }
  } else if (p.kind === 'gatling') {
    // Koi-fish 2x high-velocity tracer round with glowing nose & propellant tail!
    ctx.rotate(rot);
    ctx.save();
    try {
      ctx.scale(0.5, 0.5);
      ctx.globalAlpha = 0.55;
      rect(ctx, -24, -3, 18, 6, rbOuter);
      ctx.globalAlpha = 1;
      rect(ctx, -8, -6, 20, 12, '#0b1120');
      rect(ctx, -7, -5, 18, 10, rbOuter);
      rect(ctx, -4, -3, 13, 6, rbCore);
      rect(ctx, 6, -3, 7, 6, '#ffffff');
    } finally {
      ctx.restore();
    }
  } else if (p.kind === 'arcane') {
    // Koi-fish 2x rotating faceted arcane rune star-orb with polar orbit flecks!
    const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
    const baseRadius = Number.isFinite(p.radius) && p.radius > 0 ? p.radius : 6;
    const pulse = 1 + Math.sin(safeNow / 65) * 0.14;
    ctx.save();
    try {
      ctx.fillStyle = rbOuter;
      ctx.globalAlpha = 0.34;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, baseRadius * 1.6 * pulse), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.scale(0.5, 0.5);
      ctx.rotate(safeNow * 0.014);
      rect(ctx, -11, -11, 22, 22, '#0b1120');
      rect(ctx, -9, -9, 18, 18, rbOuter);
      rect(ctx, -13, -3, 26, 6, rbCore);
      rect(ctx, -3, -13, 6, 26, rbCore);
      rect(ctx, -5, -5, 10, 10, '#ffffff');
    } finally {
      ctx.restore();
    }
  } else if (p.kind === 'bubble') {
    // Iridescent translucent soap/water bubble with curved specular crescent & orbiting mini-bubble
    const r = Math.max(6.5, p.radius);
    const wobX = Math.sin(now / 80 + p.x * 0.08) * 0.9;
    const iridCol = p.rainbow
      ? RAINBOW_COLORS[(Math.floor(now / 70) + 1) % RAINBOW_COLORS.length]
      : '#a5f3fc';
    // Translucent interior
    ctx.fillStyle = rbOuter;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(0, 0, r + wobX, r - wobX, 0, 0, Math.PI * 2);
    ctx.fill();
    // Iridescent outer rim
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = rbOuter;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Inner iridescent caustic arc
    ctx.strokeStyle = iridCol;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r - 2), 0.35, 1.45);
    ctx.stroke();
    // Curved white specular crescent on upper-left
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.98;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r - 2.4), Math.PI * 1.08, Math.PI * 1.48);
    ctx.stroke();
    ctx.globalAlpha = 1;
    rect(ctx, -r * 0.45, -r * 0.55, 2, 2, '#ffffff');
    // Tiny orbiting mini-bubble
    const orbAng = now * 0.008 + p.x * 0.05;
    const mx = Math.round(Math.cos(orbAng) * (r + 3.5));
    const my = Math.round(Math.sin(orbAng) * (r + 3.5));
    ctx.strokeStyle = rbCore || '#ecfeff';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
    ctx.stroke();
    rect(ctx, mx - 1, my - 1, 1, 1, '#ffffff');
  } else if (p.kind === 'icicle') {
    // Faceted frozen ice lance with frost barbs & frosty trail flecks
    ctx.rotate(rot);
    ctx.fillStyle = p.colorOuter || '#38bdf8';
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.ellipse(1, 0, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Frosty trail flecks behind lance
    const flick = Math.floor(now / 65) % 2;
    rect(ctx, -14, flick ? -3 : 2, 2, 2, '#bae6fd');
    rect(ctx, -11, flick ? 2 : -3, 2, 2, '#ffffff');
    // Dark icy rim
    rect(ctx, -9, -4, 15, 8, '#0c4a6e');
    rect(ctx, 5, -3, 5, 6, '#0c4a6e');
    rect(ctx, 9, -2, 4, 4, '#0c4a6e');
    // Frost crystal barbs at base
    rect(ctx, -8, -5, 4, 2, p.colorOuter || '#0284c7');
    rect(ctx, -8, 3, 4, 2, p.colorOuter || '#0284c7');
    // Lower shaded crystal facet & upper bright crystal facet
    rect(ctx, -8, 0, 14, 3, p.colorOuter || '#0284c7');
    rect(ctx, -8, -3, 15, 3, p.colorCore || '#7dd3fc');
    rect(ctx, -6, -2, 13, 1, '#e0f2fe');
    // Razor-white crystal tip
    rect(ctx, 6, -2, 4, 4, '#bae6fd');
    rect(ctx, 9, -1, 4, 2, '#ffffff');
  } else if (p.kind === 'terraBeam') {
    // Koi-fish 2x Terraria Terra-Blade flying sword-wave silhouette with emerald crossguard!
    ctx.rotate(rot);
    ctx.save();
    try {
      ctx.fillStyle = rbOuter;
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.ellipse(2, 0, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.scale(0.5, 0.5);
      // Dark outline flying sword beam
      rect(ctx, -28, -9, 54, 18, '#052e16');
      rect(ctx, -24, -18, 9, 36, '#052e16');
      // Emerald crossguard & radiant core
      rect(ctx, -23, -16, 7, 32, rbOuter || '#10b981');
      rect(ctx, -21, -13, 3, 26, '#ecfdf5');
      // Tapered Terra sword wave blade
      rect(ctx, -26, -7, 48, 14, rbOuter || '#059669');
      rect(ctx, -22, -5, 48, 10, rbCore || '#34d399');
      rect(ctx, -16, -2, 46, 4, '#ffffff');
      rect(ctx, 24, -4, 10, 8, rbCore || '#6ee7b7');
      rect(ctx, 32, -2, 8, 4, '#ffffff');
    } finally {
      ctx.restore();
    }
  } else if (p.kind === 'flameWave') {
    // MEAC Tapered Elemental Flame Crescent Wave!
    ctx.rotate(rot);
    drawMeacTaperedKnifeLight(ctx, {
      cx: -5,
      cy: 0,
      radius: Math.max(12, p.radius * 1.45),
      aStart: -1.05,
      aEnd: 1.05,
      maxWidth: 10,
      colOuter: rbOuter || '#fb923c',
      colCore: rbCore || '#fef08a',
      lifeRatio: 0.92,
      theme: 'flame',
      now,
      seed: hashWeaponSeed(p.weaponId || 'flameWave'),
    });
  } else if (p.kind === 'foxEmber') {
    // Flickering teardrop foxfire spirit wisp with two tiny fox-ear flames!
    const bob = Math.sin(now * 0.015 + p.x * 0.05) * 1.4;
    const earFlick = Math.floor(now / 65) % 2;
    ctx.translate(0, Math.round(bob));
    ctx.fillStyle = p.colorOuter || '#6366f1';
    ctx.globalAlpha = 0.38;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Two tiny flickering fox-ear flames rising from top
    rect(ctx, -6, -9 - earFlick, 3, 5, p.colorOuter || '#6366f1');
    rect(ctx, -5, -10 - earFlick, 2, 3, p.colorCore || '#a5b4fc');
    rect(ctx, 3, -9 - (1 - earFlick), 3, 5, p.colorOuter || '#6366f1');
    rect(ctx, 3, -10 - (1 - earFlick), 2, 3, p.colorCore || '#a5b4fc');
    // Plump teardrop flame spirit body
    rect(ctx, -7, -4, 14, 9, '#1e1b4b');
    rect(ctx, -6, -4, 12, 8, p.colorOuter || '#6366f1');
    rect(ctx, -4, 4, 8, 2, p.colorOuter || '#6366f1');
    rect(ctx, -4, -3, 8, 6, p.colorCore || '#a5b4fc');
    rect(ctx, -2, -1, 4, 3, '#ffffff');
    // Tiny cute spirit eyes
    rect(ctx, -3, -1, 1, 2, '#1e1b4b');
    rect(ctx, 2, -1, 1, 2, '#1e1b4b');
    // Floating trailing ember spark
    rect(ctx, earFlick ? -9 : 8, -4, 2, 2, p.colorCore || '#fef08a');
  } else if (p.kind === 'soulBlast') {
    ctx.rotate(rot);
    ctx.fillStyle = p.colorOuter;
    ctx.globalAlpha = 0.34;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(10, p.radius * 1.4), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    rect(ctx, -8, -5, 16, 10, p.colorOuter || '#38bdf8');
    rect(ctx, -6, -4, 14, 8, p.colorCore || '#e0f2fe');
    rect(ctx, -3, -2, 10, 4, '#ffffff');
  } else if (p.kind === 'explosive') {
    ctx.rotate(rot);
    const spark = Math.floor(now / 55) % 2 === 0;
    ctx.fillStyle = p.colorOuter;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Thruster flame behind warhead
    rect(ctx, -11, -2, 5, 4, spark ? '#fde047' : '#fb923c');
    rect(ctx, -9, -1, 3, 2, '#ffffff');
    // Armored explosive warhead
    rect(ctx, -6, -4, 11, 8, '#1e293b');
    rect(ctx, -5, -3, 9, 6, p.colorOuter);
    rect(ctx, -2, -2, 5, 4, p.colorCore);
    rect(ctx, 4, -2, 3, 4, '#ffffff');
  } else if (p.kind === 'disc') {
    ctx.rotate(now * 0.028);
    ctx.fillStyle = p.colorOuter;
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Spinning glowing saw-disc
    rect(ctx, -6, -6, 12, 12, p.colorOuter);
    rect(ctx, -7, -2, 14, 4, p.colorCore);
    rect(ctx, -2, -7, 4, 14, p.colorCore);
    rect(ctx, -3, -3, 6, 6, '#ffffff');
    rect(ctx, -1, -1, 2, 2, p.colorOuter);

    // =========================================================================
    // 12 BESPOKE HANDCRAFTED PIXEL-ART PROJECTILE KINDS
    // =========================================================================
  } else if (p.kind === 'leaf') {
    // Pointed serrated pixel leaf with brown stem, lighter midrib + side veins, & fluttering tilt wobble!
    const flutter = Math.sin(now * 0.016 + p.x * 0.06) * 0.34;
    const tiltSquash = 0.84 + Math.cos(now * 0.014 + p.y * 0.06) * 0.16;
    ctx.rotate(rot + flutter);
    ctx.scale(1, tiltSquash);
    // Soft leafy aura
    ctx.fillStyle = p.colorOuter || '#22c55e';
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.ellipse(1, 0, 12, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Brown petiole stem at base
    rect(ctx, -10, -1, 4, 2, '#78350f');
    rect(ctx, -11, 0, 2, 2, '#451a03');
    // Dark outline serrated leaf silhouette
    rect(ctx, -6, -4, 13, 8, '#052e16');
    rect(ctx, -4, -6, 9, 12, '#052e16');
    rect(ctx, 6, -3, 4, 6, '#052e16');
    rect(ctx, 9, -2, 3, 4, '#052e16');
    // Main leaf body (deep green lower half + brighter upper half)
    rect(ctx, -5, -3, 12, 6, p.colorOuter || '#16a34a');
    rect(ctx, -3, -5, 7, 10, p.colorOuter || '#16a34a');
    rect(ctx, -3, -4, 8, 4, '#4ade80');
    // Serrated tooth notches along edges
    rect(ctx, -1, -6, 2, 1, p.colorOuter || '#22c55e');
    rect(ctx, 3, -5, 2, 1, '#4ade80');
    rect(ctx, -1, 5, 2, 1, p.colorOuter || '#15803d');
    rect(ctx, 3, 4, 2, 1, p.colorOuter || '#15803d');
    // Pointed tip
    rect(ctx, 6, -2, 3, 4, '#4ade80');
    rect(ctx, 9, -1, 2, 2, p.colorCore || '#dcfce7');
    // Bright midrib central vein & diagonal side veins
    rect(ctx, -5, 0, 14, 1, p.colorCore || '#dcfce7');
    rect(ctx, -2, -2, 2, 1, p.colorCore || '#bbf7d0');
    rect(ctx, 0, -3, 1, 1, p.colorCore || '#bbf7d0');
    rect(ctx, 2, -2, 2, 1, p.colorCore || '#bbf7d0');
    rect(ctx, -2, 2, 2, 1, '#86efac');
    rect(ctx, 2, 2, 2, 1, '#86efac');
  } else if (p.kind === 'pawBolt') {
    // Cute glowing pixel cat/fox paw print: 1 central bean pad + 3 distinct toe beans!
    const pulse = 0.92 + Math.sin(now / 70) * 0.12;
    ctx.rotate(rot + Math.PI / 2);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = p.colorOuter || '#a855f7';
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Central main bean pad (chunky rounded heart-bean)
    rect(ctx, -5, 0, 10, 6, '#1e1b4b');
    rect(ctx, -4, -1, 8, 8, '#1e1b4b');
    rect(ctx, -4, 1, 8, 4, p.colorOuter || '#a855f7');
    rect(ctx, -3, 0, 6, 6, p.colorOuter || '#a855f7');
    rect(ctx, -2, 1, 4, 3, p.colorCore || '#fdf4ff');
    rect(ctx, -1, 1, 2, 2, '#ffffff');
    // Left toe bean
    rect(ctx, -8, -5, 5, 5, '#1e1b4b');
    rect(ctx, -7, -4, 3, 3, p.colorOuter || '#a855f7');
    rect(ctx, -6, -3, 2, 2, p.colorCore || '#fdf4ff');
    // Center-top toe bean
    rect(ctx, -2, -8, 5, 5, '#1e1b4b');
    rect(ctx, -1, -7, 3, 3, p.colorOuter || '#a855f7');
    rect(ctx, -1, -6, 2, 2, '#ffffff');
    // Right toe bean
    rect(ctx, 3, -5, 5, 5, '#1e1b4b');
    rect(ctx, 4, -4, 3, 3, p.colorOuter || '#a855f7');
    rect(ctx, 4, -3, 2, 2, p.colorCore || '#fdf4ff');
  } else if (p.kind === 'sporeCap') {
    // Bioluminescent spotted pixel mushroom cap floating & bobbing with dangling spore filaments!
    const bob = Math.sin(now * 0.012 + p.x * 0.05) * 1.8;
    const sway = Math.round(Math.sin(now * 0.016 + p.y * 0.05) * 1.5);
    ctx.translate(0, Math.round(bob));
    ctx.fillStyle = p.colorOuter || '#6366f1';
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.arc(0, -1, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Dangling glowing spore filaments & floating spore specks beneath cap
    rect(ctx, -5 + sway, 3, 1, 4, p.colorCore || '#e0e7ff');
    rect(ctx, 4 - sway, 3, 1, 5, p.colorCore || '#a5b4fc');
    rect(ctx, -5 + sway, 8, 2, 2, '#ffffff');
    rect(ctx, 4 - sway, 9, 1, 1, p.colorCore || '#e0e7ff');
    // Mushroom stalk
    rect(ctx, -3, 0, 6, 6, '#1e1b4b');
    rect(ctx, -2, 1, 4, 4, '#e0e7ff');
    rect(ctx, -1, 1, 2, 4, '#ffffff');
    // Glowing gill underside
    rect(ctx, -7, 0, 14, 2, '#a5b4fc');
    // Wide domed bioluminescent mushroom cap
    rect(ctx, -8, -4, 16, 5, '#1e1b4b');
    rect(ctx, -6, -7, 12, 4, '#1e1b4b');
    rect(ctx, -7, -3, 14, 3, p.colorOuter || '#6366f1');
    rect(ctx, -5, -6, 10, 4, p.colorOuter || '#6366f1');
    rect(ctx, -3, -7, 6, 2, '#818cf8');
    // Bioluminescent cap spots
    rect(ctx, -5, -4, 2, 2, p.colorCore || '#e0e7ff');
    rect(ctx, -1, -6, 3, 2, '#ffffff');
    rect(ctx, 3, -4, 2, 2, p.colorCore || '#e0e7ff');
  } else if (p.kind === 'waterDrop') {
    // Teardrop-shaped crystal water droplet pointing along velocity with white crescent specular & trailing water beads!
    ctx.rotate(rot);
    ctx.fillStyle = p.colorOuter || '#0ea5e9';
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Tiny trailing water beads behind teardrop tail
    const beadPulse = Math.sin(now * 0.018 + p.x * 0.05) * 1;
    rect(ctx, -13, Math.round(-1 + beadPulse), 2, 2, '#7dd3fc');
    rect(ctx, -10, Math.round(1 - beadPulse), 2, 2, '#ecfeff');
    // Teardrop silhouette (pointed tail at left -8, plump crystal bulb at right +7)
    rect(ctx, -8, -1, 4, 2, '#0c4a6e');
    rect(ctx, -5, -3, 5, 6, '#0c4a6e');
    rect(ctx, -1, -5, 7, 10, '#0c4a6e');
    rect(ctx, 5, -4, 3, 8, '#0c4a6e');
    // Crystal water fill
    rect(ctx, -7, -1, 4, 2, '#38bdf8');
    rect(ctx, -4, -2, 5, 4, p.colorOuter || '#0ea5e9');
    rect(ctx, 0, -4, 6, 8, p.colorOuter || '#0ea5e9');
    rect(ctx, 5, -3, 2, 6, '#38bdf8');
    // Inner translucent bright core + crisp white curved specular crescent
    rect(ctx, 0, -3, 4, 5, p.colorCore || '#bae6fd');
    rect(ctx, 1, -3, 4, 2, '#ffffff');
    rect(ctx, 4, -2, 2, 2, '#ffffff');
  } else if (p.kind === 'snowflake') {
    // Crisp rotating 6-point crystalline pixel snowflake with icy branches & white core!
    ctx.rotate(now * 0.008 + p.x * 0.03);
    ctx.fillStyle = p.colorOuter || '#38bdf8';
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Draw 3 intersecting axes (6 crystal arms) at 0°, 60°, 120°
    for (let arm = 0; arm < 3; arm++) {
      ctx.save();
      try {
        ctx.rotate((arm * Math.PI) / 3);
        // Dark outline spine
        rect(ctx, -10, -2, 20, 4, '#0c4a6e');
        // Icy main arm
        rect(ctx, -9, -1, 18, 2, p.colorOuter || '#38bdf8');
        rect(ctx, -7, -1, 14, 1, p.colorCore || '#ecfeff');
        // V-shaped crystal side branches near both tips
        rect(ctx, -7, -3, 2, 2, '#e0f2fe');
        rect(ctx, -7, 1, 2, 2, '#e0f2fe');
        rect(ctx, 5, -3, 2, 2, '#e0f2fe');
        rect(ctx, 5, 1, 2, 2, '#e0f2fe');
        // Bright crystal tips
        rect(ctx, -10, -1, 2, 2, '#ffffff');
        rect(ctx, 8, -1, 2, 2, '#ffffff');
      } finally {
        ctx.restore();
      }
    }
    // Crisp white crystalline center diamond
    rect(ctx, -3, -3, 6, 6, p.colorOuter || '#0284c7');
    rect(ctx, -2, -2, 4, 4, '#e0f2fe');
    rect(ctx, -1, -1, 2, 2, '#ffffff');
  } else if (p.kind === 'sakuraPetal') {
    // Notched pink cherry-blossom petal fluttering & spinning along its path with pale-pink highlight!
    const flutterSpin = Math.sin(now * 0.015 + p.x * 0.06) * 0.72;
    const flutterScale = 0.78 + Math.cos(now * 0.013 + p.y * 0.06) * 0.22;
    ctx.rotate(rot + flutterSpin);
    ctx.scale(1, flutterScale);
    ctx.fillStyle = p.colorOuter || '#f472b6';
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Deep rose outline
    rect(ctx, -7, -2, 4, 4, '#9d174d');
    rect(ctx, -4, -5, 9, 10, '#9d174d');
    rect(ctx, 4, -5, 4, 4, '#9d174d'); // upper notched lobe
    rect(ctx, 4, 1, 4, 4, '#9d174d');  // lower notched lobe
    // Blossom pink petal fill with iconic cleft notch at front (+7, 0)
    rect(ctx, -6, -1, 4, 2, '#ec4899');
    rect(ctx, -3, -4, 8, 8, p.colorOuter || '#f472b6');
    rect(ctx, 4, -4, 3, 3, p.colorOuter || '#f472b6');
    rect(ctx, 4, 1, 3, 3, p.colorOuter || '#f472b6');
    // Pale-pink inner blush & white highlight
    rect(ctx, -2, -3, 6, 5, '#fbcfe8');
    rect(ctx, 0, -2, 4, 2, p.colorCore || '#fdf2f8');
    rect(ctx, 1, -2, 2, 1, '#ffffff');
    // Tiny drifting blossom spark
    rect(ctx, -9, Math.sin(now * 0.02) > 0 ? -3 : 2, 2, 2, '#fbcfe8');
  } else if (p.kind === 'pinecone') {
    // Textured layered brown/ember pinecone with diagonal scale pattern & glowing tip!
    ctx.rotate(rot + now * 0.012);
    if (p.burn) {
      ctx.fillStyle = '#f97316';
      ctx.globalAlpha = 0.36;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Woody base stem
    rect(ctx, -8, -1, 3, 2, '#451a03');
    // Layered oval pinecone silhouette with dark bark outline
    rect(ctx, -6, -5, 11, 10, '#291002');
    rect(ctx, -4, -6, 7, 12, '#291002');
    rect(ctx, 4, -3, 4, 6, '#291002');
    // Base brown core
    rect(ctx, -5, -4, 9, 8, '#78350f');
    rect(ctx, -3, -5, 5, 10, '#92400e');
    // Diagonal layered pixel pinecone scales
    rect(ctx, -4, -3, 2, 2, '#b45309');
    rect(ctx, -4, 1, 2, 2, '#b45309');
    rect(ctx, -1, -4, 2, 2, '#d97706');
    rect(ctx, -1, -1, 2, 2, '#b45309');
    rect(ctx, -1, 2, 2, 2, '#d97706');
    rect(ctx, 2, -3, 2, 2, p.burn ? '#f97316' : '#d97706');
    rect(ctx, 2, 1, 2, 2, p.burn ? '#f97316' : '#d97706');
    // Glowing / highlighted pinecone tip
    rect(ctx, 4, -2, 3, 4, p.burn ? '#fb923c' : p.colorOuter || '#b45309');
    rect(ctx, 5, -1, 2, 2, p.burn ? '#fef08a' : p.colorCore || '#fef3c7');
    if (p.burn) {
      rect(ctx, 7, -1, 2, 2, '#ffffff');
    }
  } else if (p.kind === 'pumpkin') {
    // Grinning pixel jack-o'-lantern pumpkin bomb with green curly stem, orange ribbed body & flickering glowing face!
    const tilt = Math.sin(now * 0.014 + p.x * 0.05) * 0.24;
    const flicker = Math.floor(now / 65) % 2 === 0;
    ctx.rotate(tilt);
    // Warm spooky lantern glow
    ctx.fillStyle = '#f97316';
    ctx.globalAlpha = flicker ? 0.42 : 0.3;
    ctx.beginPath();
    ctx.arc(0, 1, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Curly green pixel vine stem
    rect(ctx, -2, -10, 4, 4, '#14532d');
    rect(ctx, -1, -9, 2, 3, '#22c55e');
    rect(ctx, 1, -11, 3, 2, '#4ade80');
    // Plump orange ribbed pumpkin body with dark outline
    rect(ctx, -9, -5, 18, 12, '#431407');
    rect(ctx, -7, -7, 14, 15, '#431407');
    rect(ctx, -8, -4, 16, 10, '#ea580c');
    rect(ctx, -6, -6, 12, 13, '#f97316');
    // Pumpkin ribs (shaded vertical grooves + highlight cheeks)
    rect(ctx, -4, -6, 1, 13, '#c2410c');
    rect(ctx, 3, -6, 1, 13, '#c2410c');
    rect(ctx, -6, -4, 2, 6, '#fb923c');
    rect(ctx, 5, -4, 2, 6, '#fb923c');
    // Flickering glowing jack-o'-lantern triangular eyes & jagged grin
    const eyeCol = flicker ? '#fef08a' : '#fde047';
    const coreCol = flicker ? '#ffffff' : '#fef9c3';
    // Left triangular eye
    rect(ctx, -5, -3, 3, 3, eyeCol);
    rect(ctx, -4, -2, 1, 2, coreCol);
    // Right triangular eye
    rect(ctx, 2, -3, 3, 3, eyeCol);
    rect(ctx, 3, -2, 1, 2, coreCol);
    // Jagged toothy grin
    rect(ctx, -5, 2, 10, 2, eyeCol);
    rect(ctx, -3, 3, 2, 2, coreCol);
    rect(ctx, 1, 3, 2, 2, coreCol);
    rect(ctx, -1, 2, 2, 1, '#ea580c'); // pumpkin tooth notch
  } else if (p.kind === 'bee') {
    // Cute yellow-and-black striped pixel bumblebee oriented along velocity with flapping wings & tiny stinger!
    ctx.rotate(rot);
    if (Math.cos(rot) < 0) {
      ctx.scale(1, -1);
    }
    const wingUp = Math.floor(now / 42) % 2 === 0;
    // Rapidly flapping translucent white/sky pixel wings on top
    ctx.globalAlpha = 0.85;
    if (wingUp) {
      rect(ctx, -3, -8, 5, 5, '#e0f2fe');
      rect(ctx, -2, -7, 3, 3, '#ffffff');
      rect(ctx, 1, -7, 4, 4, '#bae6fd');
    } else {
      rect(ctx, -4, -5, 5, 3, '#e0f2fe');
      rect(ctx, -3, -4, 3, 2, '#ffffff');
      rect(ctx, 0, -5, 4, 3, '#bae6fd');
    }
    ctx.globalAlpha = 1;
    // Sharp tiny stinger at rear
    rect(ctx, -9, 0, 3, 2, '#0f172a');
    // Plump oval bee body with dark outline
    rect(ctx, -6, -4, 12, 8, '#0f172a');
    rect(ctx, -5, -3, 10, 6, '#facc15');
    rect(ctx, -4, -3, 8, 2, '#fef08a');
    // Crisp black bumblebee stripes
    rect(ctx, -3, -3, 2, 6, '#0f172a');
    rect(ctx, 0, -3, 2, 6, '#0f172a');
    // Cute eye & antennae at front
    rect(ctx, 3, -2, 2, 2, '#0f172a');
    rect(ctx, 4, -2, 1, 1, '#ffffff');
    rect(ctx, 5, -5, 2, 2, '#0f172a');
  } else if (p.kind === 'boomerang') {
    // Spinning curved L-arc crescent boomerang with highlight edge & rotation blur!
    ctx.rotate(now * 0.032);
    // Faint circular motion-blur arc ring
    ctx.strokeStyle = p.colorCore || '#fef9c3';
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, -0.4, Math.PI * 1.1);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Curved L-arc crescent boomerang silhouette with dark outline
    rect(ctx, -7, -7, 13, 5, '#431407');
    rect(ctx, -7, -3, 5, 11, '#431407');
    // Outer boomerang wings meeting at sturdy elbow
    rect(ctx, -6, -6, 11, 3, p.colorOuter || '#f97316');
    rect(ctx, -6, -4, 3, 11, p.colorOuter || '#f97316');
    // Decorative stripe accents near both tips
    rect(ctx, 2, -6, 2, 3, '#fef08a');
    rect(ctx, -6, 4, 3, 2, '#fef08a');
    // Crisp bright leading highlight edge along outer curve
    rect(ctx, -6, -6, 10, 1, p.colorCore || '#ffffff');
    rect(ctx, -6, -6, 1, 10, p.colorCore || '#ffffff');
    rect(ctx, 4, -5, 2, 2, '#ffffff');
    rect(ctx, -5, 6, 2, 2, '#ffffff');
  } else if (p.kind === 'crescentSlash') {
    // MEAC KnifeLight.fx Flying Tapered Elemental Blade-Wave Crescent!
    ctx.rotate(rot);
    const r = Math.max(12, p.radius * 1.6);
    const waveTheme = resolveMeacElementTheme({
      weaponId: p.weaponId,
      colorOuter: p.colorOuter,
      colorCore: p.colorCore,
      rainbow: p.rainbow,
      burn: p.burn,
    });
    drawMeacTaperedKnifeLight(ctx, {
      cx: -5,
      cy: 0,
      radius: r,
      aStart: -1.08,
      aEnd: 1.08,
      maxWidth: 11,
      colOuter: rbOuter,
      colCore: rbCore,
      lifeRatio: 0.94,
      theme: waveTheme,
      now,
      seed: hashWeaponSeed(p.weaponId || 'crescent'),
    });
  } else if (p.kind === 'crystalShard') {
    // Faceted rotating diamond crystal prism shard with bright bevel facets & sparkle glints!
    ctx.rotate(rot + now * 0.008);
    ctx.fillStyle = rbOuter;
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Dark faceted outline diamond
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(0, -7);
    ctx.lineTo(-10, 0);
    ctx.lineTo(0, 7);
    ctx.closePath();
    ctx.fill();
    // Upper-left bright crystal facet
    ctx.fillStyle = rbCore || '#fae8ff';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(0, -5.5);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fill();
    // Lower-right rich colored crystal facet
    ctx.fillStyle = rbOuter || '#d946ef';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(0, 5.5);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fill();
    // Inner sharp bevel highlight ridge & corner sparkle glint
    rect(ctx, -4, -2, 9, 2, '#ffffff');
    rect(ctx, -1, -4, 2, 3, '#ffffff');
    const glint = Math.floor(now / 80) % 2 === 0;
    const gx = glint ? 8 : -7;
    rect(ctx, gx - 2, -1, 5, 2, '#ffffff');
    rect(ctx, gx, -3, 1, 6, '#ffffff');
  } else if (p.kind === 'baseball') {
    // Spinning white pixel baseball with crisp crimson stitches!
    ctx.rotate(now * 0.025);
    rect(ctx, -5, -5, 10, 10, '#1e293b');
    rect(ctx, -4, -4, 8, 8, '#f8fafc');
    rect(ctx, -3, -2, 2, 4, '#ef4444');
    rect(ctx, 1, -2, 2, 4, '#ef4444');
    rect(ctx, -2, -3, 2, 2, '#ffffff');
  } else if (p.kind === 'basketball') {
    // Bouncy ribbed orange/themed sports ball with dark seam lines!
    ctx.rotate(now * 0.018);
    rect(ctx, -6, -6, 12, 12, '#1e293b');
    rect(ctx, -5, -5, 10, 10, rbOuter || '#f97316');
    rect(ctx, -5, 0, 10, 1, '#0f172a');
    rect(ctx, 0, -5, 1, 10, '#0f172a');
    rect(ctx, -3, -4, 3, 2, rbCore || '#fed7aa');
  } else if (p.kind === 'missile') {
    // Sleek warhead rocket missile with stabilizer fins & flickering jet flame!
    ctx.rotate(rot);
    const fl = Math.floor(now / 40) % 2;
    rect(ctx, -14 - fl * 3, -2, 6 + fl * 3, 4, '#f97316');
    rect(ctx, -11 - fl * 2, -1, 4 + fl * 2, 2, '#fef08a');
    rect(ctx, -8, -5, 4, 10, '#475569'); // tail fins
    bevelRect(ctx, -6, -3, 13, 6, rbOuter || '#e2e8f0', '#0f172a');
    rect(ctx, -4, -2, 9, 2, rbCore || '#ffffff');
    rect(ctx, 6, -2, 4, 4, '#ef4444'); // warhead nose cone
    rect(ctx, 9, -1, 3, 2, '#fef08a');
  } else if (p.kind === 'pencilBolt') {
    // Flying sharpened pixel pencil dart!
    ctx.rotate(rot);
    rect(ctx, -10, -2, 3, 4, '#f472b6'); // eraser
    rect(ctx, -7, -2, 2, 4, '#cbd5e1');
    bevelRect(ctx, -5, -2, 11, 4, rbOuter || '#facc15', '#451a03');
    rect(ctx, 6, -2, 3, 4, '#fde68a');
    rect(ctx, 9, -1, 3, 2, '#0f172a');
  } else if (p.kind === 'musicNote') {
    // Bouncing glowing eighth-note / musical glyph!
    const tilt = Math.sin(now * 0.016 + p.x * 0.05) * 0.25;
    ctx.rotate(tilt);
    ctx.fillStyle = rbOuter;
    ctx.globalAlpha = 0.34;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    rect(ctx, -6, 1, 6, 5, '#0f172a');
    rect(ctx, -5, 2, 4, 3, rbOuter);
    rect(ctx, -1, -8, 3, 12, '#0f172a');
    rect(ctx, 0, -7, 2, 10, rbCore);
    rect(ctx, 1, -8, 6, 4, rbOuter);
    rect(ctx, 2, -7, 4, 2, '#ffffff');
  } else if (p.kind === 'soundWave') {
    // Expanding concentric triple sonic boom arcs!
    ctx.rotate(rot);
    for (let w = 0; w < 3; w++) {
      ctx.strokeStyle = w === 0 ? '#ffffff' : w === 1 ? rbCore : rbOuter;
      ctx.globalAlpha = 0.95 - w * 0.22;
      ctx.lineWidth = 3.2 - w * 0.7;
      ctx.beginPath();
      ctx.arc(-4 - w * 3, 0, 8 + w * 4, -0.85, 0.85);
      ctx.stroke();
    }
  } else if (p.kind === 'watermelon') {
    // Juicy crimson watermelon wedge with green rind & black seeds!
    ctx.rotate(now * 0.018);
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ecfccb';
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = rbOuter || '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI);
    ctx.fill();
    rect(ctx, -3, 2, 1.5, 2, '#0f172a');
    rect(ctx, 0, 3, 1.5, 2, '#0f172a');
    rect(ctx, 3, 2, 1.5, 2, '#0f172a');
  } else if (p.kind === 'banana') {
    // Spinning curved golden banana boomerang!
    ctx.rotate(now * 0.032);
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 2, 8, -2.5, -0.6);
    ctx.stroke();
    ctx.strokeStyle = rbOuter || '#facc15';
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (p.kind === 'yoyoOrb') {
    // Whirling glowing yo-yo disc with starburst spokes!
    ctx.rotate(now * 0.035);
    ctx.fillStyle = rbOuter;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    bevelRect(ctx, -6, -6, 12, 12, rbOuter, '#0f172a');
    rect(ctx, -4, -4, 8, 8, rbCore);
    rect(ctx, -5, -1, 10, 2, '#ffffff');
    rect(ctx, -1, -5, 2, 10, '#ffffff');
  } else if (p.kind === 'paperPlane') {
    // Crisp folded origami paper airplane darting forward!
    ctx.rotate(rot);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rbCore || '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -5);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rbOuter || '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-6, 5);
    ctx.closePath();
    ctx.fill();
  } else if (p.kind === 'bobaPearl') {
    // Glossy chewy brown-sugar boba pearl with milky swirl halo!
    ctx.fillStyle = rbCore || '#fef3c7';
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    bevelRect(ctx, -5, -5, 10, 10, rbOuter || '#451a03', '#1c1917');
    rect(ctx, -3, -3, 3, 2, '#ffffff');
    rect(ctx, 1, 1, 2, 2, rbCore || '#d97706');
  } else if (p.kind === 'paintBlob') {
    // Splashing colorful ink/paint droplet with trailing paint specks!
    ctx.rotate(rot);
    rect(ctx, -9, -1, 3, 2, rbOuter);
    rect(ctx, -5, -4, 10, 8, '#0f172a');
    rect(ctx, -4, -3, 8, 6, rbOuter);
    rect(ctx, -2, -2, 5, 3, rbCore);
    rect(ctx, 0, -2, 2, 2, '#ffffff');
    rect(ctx, 4, -4, 3, 3, rbOuter);
    rect(ctx, 4, 2, 2, 2, rbCore);
  } else if (p.kind === 'broomStar') {
    // Twirling magical witch-broom comet star with glowing ribbon tail!
    ctx.rotate(now * 0.024);
    ctx.fillStyle = rbOuter;
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    rect(ctx, -8, -2, 16, 4, rbOuter);
    rect(ctx, -2, -8, 4, 16, rbOuter);
    rect(ctx, -5, -5, 10, 10, rbCore);
    rect(ctx, -2, -2, 4, 4, '#ffffff');
  } else if (p.kind === 'chalk') {
    // Spinning classroom chalk stick leaving white chalk-dust specks!
    ctx.rotate(now * 0.032);
    rect(ctx, -9, -3, 18, 6, '#334155');
    rect(ctx, -8, -2, 16, 4, rbCore || '#f8fafc');
    rect(ctx, -7, -2, 14, 1.5, '#ffffff');
    rect(ctx, -8, 1, 16, 1, rbOuter || '#cbd5e1');
    rect(ctx, 7, -1, 3, 2, '#ffffff');
  } else if (p.kind === 'eraser') {
    // Classic 2B blue-and-red rubber eraser with crisp paper sleeve!
    ctx.rotate(now * 0.024);
    bevelRect(ctx, -8, -5, 16, 10, '#f8fafc', '#0f172a');
    rect(ctx, -7, -4, 5, 8, '#ef4444');
    rect(ctx, 2, -4, 5, 8, '#3b82f6');
    rect(ctx, -2, -4, 4, 8, '#fef08a');
    rect(ctx, -1, -2, 2, 4, '#0f172a');
  } else if (p.kind === 'ruler') {
    // Whirling graduated wooden/steel ruler blade with millimeter tick marks!
    ctx.rotate(now * 0.036);
    bevelRect(ctx, -11, -3, 22, 6, rbOuter || '#facc15', '#0f172a');
    rect(ctx, -10, -2, 20, 2, rbCore || '#fef9c3');
    for (let tx = -8; tx <= 8; tx += 3) {
      rect(ctx, tx, -3, 1, tx % 6 === 0 ? 4 : 2, '#0f172a');
    }
  } else if (p.kind === 'compass') {
    // Razor-sharp V-shaped metal drafting compass dart!
    ctx.rotate(rot);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-9, -6);
    ctx.moveTo(11, 0);
    ctx.lineTo(-9, 6);
    ctx.stroke();
    ctx.strokeStyle = rbCore || '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();
    rect(ctx, 6, -2, 4, 4, rbOuter || '#38bdf8');
    rect(ctx, 10, -1, 3, 2, '#ffffff');
  } else if (p.kind === 'bookPage') {
    // Fluttering exam paper / textbook sheet with red A+ / 100 stamp!
    const flap = 0.72 + 0.28 * Math.sin(now * 0.025);
    ctx.rotate(rot + Math.sin(now * 0.02) * 0.25);
    ctx.scale(1, flap);
    bevelRect(ctx, -8, -6, 16, 12, '#f8fafc', '#1e293b');
    rect(ctx, -6, -4, 8, 1.5, '#64748b');
    rect(ctx, -6, -1, 10, 1.5, '#94a3b8');
    rect(ctx, -6, 2, 7, 1.5, '#94a3b8');
    // Red 100 / A+ grade mark!
    rect(ctx, 2, -4, 4, 4, '#ef4444');
    rect(ctx, 3, -3, 2, 2, '#fef08a');
  } else if (p.kind === 'mathSymbol') {
    // Glowing holographic pixel math symbol (π / ∑ / ∞) rotating with grid halo!
    ctx.rotate(Math.sin(now * 0.015) * 0.28);
    ctx.fillStyle = rbOuter;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Pixel Pi (π) glyph
    rect(ctx, -7, -6, 14, 3, rbOuter);
    rect(ctx, -6, -5, 12, 1.5, '#ffffff');
    rect(ctx, -4, -3, 3, 9, rbOuter);
    rect(ctx, -3, -3, 1.5, 8, rbCore);
    rect(ctx, 2, -3, 3, 9, rbOuter);
    rect(ctx, 3, -3, 1.5, 8, rbCore);
    rect(ctx, 4, 4, 3, 2, rbCore);
  } else if (p.kind === 'flask') {
    // Spinning bubbling chemistry Erlenmeyer beaker!
    ctx.rotate(now * 0.022);
    rect(ctx, -2, -9, 4, 3, '#b45309');
    rect(ctx, -3, -6, 6, 4, '#e2e8f0');
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-3, -2);
    ctx.lineTo(3, -2);
    ctx.lineTo(8, 7);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-2, -1);
    ctx.lineTo(2, -1);
    ctx.lineTo(6, 6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rbOuter;
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(4, 2);
    ctx.lineTo(6, 6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -2, 3, 2, 2, '#ffffff');
    rect(ctx, 2, 1, 2, 2, rbCore);
  } else if (p.kind === 'dnaHelix') {
    // Double-helix glowing biology bolt with cross-rungs!
    ctx.rotate(rot);
    for (let i = -8; i <= 8; i += 4) {
      const y1 = Math.sin(i * 0.45 + now * 0.018) * 5;
      const y2 = -y1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(i, y1);
      ctx.lineTo(i, y2);
      ctx.stroke();
      rect(ctx, i - 1.5, y1 - 1.5, 3, 3, rbOuter);
      rect(ctx, i - 1.5, y2 - 1.5, 3, 3, rbCore);
    }
  } else if (p.kind === 'soccerBall') {
    // Classic black-and-white pentagon soccer ball spinning!
    ctx.rotate(now * 0.025);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, -2, -2, 4, 4, '#0f172a');
    rect(ctx, -6, -1, 2, 3, '#0f172a');
    rect(ctx, 4, -2, 2, 3, '#0f172a');
    rect(ctx, -1, -6, 3, 2, '#0f172a');
    rect(ctx, -2, 4, 3, 2, '#0f172a');
    rect(ctx, -3, -4, 2, 1.5, '#ffffff');
  } else if (p.kind === 'shuttlecock') {
    // Feathered badminton shuttlecock darting tip-first!
    ctx.rotate(rot);
    // Feather skirt fan
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.lineTo(-9, -6);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-9, 6);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -8, -3, 7, 1, '#94a3b8');
    rect(ctx, -8, 2, 7, 1, '#94a3b8');
    rect(ctx, 1, -3, 2, 6, rbOuter || '#ef4444');
    // Cork nose
    bevelRect(ctx, 3, -3, 5, 6, '#f8fafc', '#0f172a');
  } else if (p.kind === 'bowlingBall') {
    // Heavy glossy 3-hole bowling ball!
    ctx.rotate(now * 0.02);
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rbOuter || '#1e1b4b';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, -4, -4, 3, 2, '#ffffff');
    rect(ctx, 1, -2, 2, 2, '#020617');
    rect(ctx, 4, 0, 2, 2, '#020617');
    rect(ctx, 1, 2, 2, 2, '#020617');
  } else if (p.kind === 'grenade') {
    // Segmented olive pineapple grenade with sputtering fuse sparks!
    ctx.rotate(now * 0.018);
    bevelRect(ctx, -6, -5, 12, 12, rbOuter || '#4d7c0f', '#0f172a');
    rect(ctx, -5, -1, 10, 1.5, '#1a2e05');
    rect(ctx, -5, 3, 10, 1.5, '#1a2e05');
    rect(ctx, -1, -4, 1.5, 10, '#1a2e05');
    // Pin lever & live fuse spark!
    rect(ctx, -2, -8, 4, 3, '#94a3b8');
    rect(ctx, 2, -9, 3, 3, Math.floor(now / 70) % 2 === 0 ? '#facc15' : '#ef4444');
    rect(ctx, 3, -8, 1.5, 1.5, '#ffffff');
  } else if (p.kind === 'carrot') {
    // Crisp pixel orange carrot with green leafy plume!
    ctx.rotate(rot);
    rect(ctx, -10, -4, 5, 3, '#22c55e');
    rect(ctx, -11, -1, 6, 2, '#4ade80');
    rect(ctx, -10, 1, 5, 3, '#16a34a');
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -2, -2, 2, 1, '#fed7aa');
    rect(ctx, 2, 1, 2, 1, '#c2410c');
  } else if (p.kind === 'pizza') {
    // Spinning cheesy pepperoni pizza slice shuriken!
    ctx.rotate(now * 0.032);
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, -8);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -6);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    // Golden crust & pepperoni circles
    rect(ctx, -7, -7, 3, 14, '#d97706');
    rect(ctx, -2, -3, 3, 3, '#dc2626');
    rect(ctx, 1, 1, 3, 3, '#dc2626');
    rect(ctx, -3, 2, 2, 2, '#dc2626');
  } else if (p.kind === 'donut') {
    // Frosted ring donut with rainbow sprinkles!
    ctx.rotate(now * 0.028);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = rbOuter || '#f472b6';
    ctx.lineWidth = 4;
    ctx.stroke();
    rect(ctx, -5, -4, 2, 1.5, '#facc15');
    rect(ctx, 3, -5, 2, 1.5, '#38bdf8');
    rect(ctx, 4, 3, 2, 1.5, '#ffffff');
    rect(ctx, -4, 4, 2, 1.5, '#4ade80');
  } else if (p.kind === 'chili') {
    // Blazing curved red chili pepper with green stem!
    ctx.rotate(rot);
    rect(ctx, -9, -2, 4, 3, '#22c55e');
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.quadraticCurveTo(3, -5, 10, 1);
    ctx.quadraticCurveTo(2, 5, -6, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-5, -3);
    ctx.quadraticCurveTo(2, -4, 8, 1);
    ctx.quadraticCurveTo(1, 3.5, -5, 2);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -2, -2, 4, 1.5, '#fef08a');
  } else if (p.kind === 'apple') {
    // Crisp shiny red pixel apple with stem & green leaf!
    ctx.rotate(now * 0.02);
    rect(ctx, -1, -9, 2, 3, '#78350f');
    rect(ctx, 1, -9, 4, 2, '#4ade80');
    bevelRect(ctx, -6, -6, 12, 12, rbOuter || '#ef4444', '#7f1d1d');
    rect(ctx, -4, -4, 3, 3, '#ffffff');
    rect(ctx, 1, -2, 3, 4, rbCore || '#fca5a5');
  } else if (p.kind === 'scissors') {
    // Actively snipping silver craft scissors flying forward!
    ctx.rotate(rot);
    const open = 0.25 + Math.abs(Math.sin(now * 0.026)) * 0.45;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, -3);
    ctx.lineTo(10, Math.sin(open) * 7);
    ctx.moveTo(-6, 3);
    ctx.lineTo(10, -Math.sin(open) * 7);
    ctx.stroke();
    rect(ctx, -9, -5, 5, 4, rbOuter || '#38bdf8');
    rect(ctx, -9, 1, 5, 4, rbOuter || '#38bdf8');
    rect(ctx, -2, -1, 3, 2, '#facc15');
  } else if (p.kind === 'card') {
    // Razor-sharp spinning flashcard / poker card!
    ctx.rotate(now * 0.042);
    bevelRect(ctx, -7, -5, 14, 10, '#ffffff', '#0f172a');
    rect(ctx, -2, -2, 4, 4, rbOuter || '#ef4444');
    rect(ctx, -5, -4, 2, 2, rbOuter || '#ef4444');
    rect(ctx, 3, 2, 2, 2, rbOuter || '#ef4444');
  } else if (p.kind === 'magnet') {
    // Classic red/blue U-shaped horseshoe magnet crackling with electric arcs!
    ctx.rotate(rot);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(0, 0, 6, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 6, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = '#3b82f6';
    ctx.beginPath();
    ctx.arc(0, 0, 6, Math.PI * 0.5, Math.PI);
    ctx.stroke();
    rect(ctx, 0, -8, 6, 4, '#e2e8f0');
    rect(ctx, 0, 4, 6, 4, '#e2e8f0');
    if (Math.floor(now / 65) % 2 === 0) {
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(6, -6);
      ctx.lineTo(9, 0);
      ctx.lineTo(6, 6);
      ctx.stroke();
    }
  }

  // Per-Weapon Koi-Fish 2x Signature Accent Layer (guarantees every weapon feels distinct in flight!)
  drawHiResProjectileWeaponAccent(
    ctx,
    p.weaponId,
    rbOuter,
    rbCore,
    Boolean(p.rainbow),
    p.radius,
    now
  );
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// MEOW CAT PROJECTILE
// =============================================================================

export function drawMeowCat(ctx: CanvasRenderingContext2D, cat: MeowCatProjectile, now: number) {
  if (cat.bounceKind && cat.bounceKind !== 'meowCat' && drawThemedBounceObject(ctx, cat, cat.bounceKind, now)) {
    return;
  }
  ctx.save();
  try {
  if (cat.trail.length > 1) {
    for (let c = 0; c < RAINBOW_COLORS.length; c++) {
      const yOff = (c - 2.5) * 2.2;
      ctx.strokeStyle = RAINBOW_COLORS[c];
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let i = 0; i < cat.trail.length; i++) {
        const pt = cat.trail[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y + yOff);
        else ctx.lineTo(pt.x, pt.y + yOff);
      }
      ctx.lineTo(cat.x, cat.y + yOff);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  ctx.translate(Math.round(cat.x), Math.round(cat.y));
  ctx.rotate(cat.spin);

  const auraCol = RAINBOW_COLORS[Math.floor(now / 70) % RAINBOW_COLORS.length];
  ctx.fillStyle = auraCol;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Cat Ears
  rect(ctx, -8, -10, 4, 4, '#f8fafc');
  rect(ctx, -7, -9, 2, 2, '#f472b6');
  rect(ctx, 4, -10, 4, 4, '#f8fafc');
  rect(ctx, 5, -9, 2, 2, '#f472b6');

  // Face
  rect(ctx, -9, -6, 18, 13, '#1e1b4b');
  rect(ctx, -8, -5, 16, 11, '#ffffff');
  rect(ctx, -7, -6, 14, 1, '#f8fafc');
  rect(ctx, -7, 1, 3, 2, '#f472b6');
  rect(ctx, 4, 1, 3, 2, '#f472b6');
  rect(ctx, -5, -2, 3, 3, '#0f172a');
  rect(ctx, -4, -2, 1, 1, '#ffffff');
  rect(ctx, 2, -2, 3, 3, '#0f172a');
  rect(ctx, 3, -2, 1, 1, '#ffffff');
  rect(ctx, -1, 1, 2, 2, '#fb7185');
  rect(ctx, -2, 3, 4, 1, '#fda4af');
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// FALLING STAR / METEOR PROJECTILE (4 BESPOKE SKY STYLES)
// =============================================================================

export function drawFallingStar(
  ctx: CanvasRenderingContext2D,
  star: FallingStarProjectile,
  now: number
) {
  if (star.meteorTheme && star.meteorTheme !== 'default' && drawThemedMeteor(ctx, star, star.meteorTheme, now)) {
    return;
  }
  ctx.save();
  try {
  const style: MeteorStyle = star.meteorStyle || 'star';
  const rbIdx = Math.floor(now / 55) % RAINBOW_COLORS.length;
  const colOuter = star.rainbow ? RAINBOW_COLORS[rbIdx] : star.colorOuter || '#f472b6';
  const colCore = star.rainbow
    ? RAINBOW_COLORS[(rbIdx + 2) % RAINBOW_COLORS.length]
    : star.colorCore || '#fde047';
  const velAngle = Math.atan2(star.vy || 1, star.vx || 0);

  // ---- TRAIL BY METEOR STYLE ----
  if (style === 'crimsonRock') {
    // Roaring fiery volcanic flame & smoke plume trail
    if (star.trail.length > 1) {
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle = ratio > 0.65 ? '#fef08a' : ratio > 0.35 ? '#f97316' : '#dc2626';
        ctx.globalAlpha = ratio * 0.88;
        ctx.lineWidth = 3 + ratio * 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        // Rising ember sparks off the volcanic trail
        if (i % 2 === 0) {
          const jx = Math.sin(now * 0.02 + i * 3.1) * 5;
          const jy = Math.cos(now * 0.02 + i * 2.7) * 5;
          rect(ctx, a.x + jx - 1, a.y + jy - 1, 3, 3, ratio > 0.5 ? '#fde047' : '#ef4444');
        }
      }
    }
  } else if (style === 'lunarCrescent') {
    // Glowing cyan-white stardust trail with concentric fading moonlit ripples!
    if (star.trail.length > 1) {
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle = ratio > 0.6 ? '#ecfeff' : '#22d3ee';
        ctx.globalAlpha = ratio * 0.78;
        ctx.lineWidth = 2 + ratio * 6.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        // Expanding moonlit stardust ripple rings along the fall path
        if (i % 3 === 1) {
          ctx.strokeStyle = '#67e8f9';
          ctx.globalAlpha = ratio * 0.55;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(a.x, a.y, 4 + (1 - ratio) * 9, 0, Math.PI * 2);
          ctx.stroke();
          rect(ctx, a.x - 1, a.y - 1, 2, 2, '#ffffff');
        }
      }
    }
  } else if (style === 'kitsuneComet') {
    // Flowing triple-ribbon foxfire flame tails!
    if (star.trail.length > 1) {
      const ribbons = [
        { offset: -5.5, color: '#ec4899', width: 4.5, phase: 0 },
        { offset: 0, color: '#f9a8d4', width: 6, phase: 1.7 },
        { offset: 5.5, color: '#fef08a', width: 4, phase: 3.4 },
      ];
      const perpX = -Math.sin(velAngle);
      const perpY = Math.cos(velAngle);
      for (const rib of ribbons) {
        for (let i = 0; i < star.trail.length - 1; i++) {
          const a = star.trail[i];
          const b = star.trail[i + 1];
          const ratio = (i + 1) / star.trail.length;
          const waveA = Math.sin(now * 0.018 - i * 0.9 + rib.phase) * 3.2 * (1 - ratio * 0.4);
          const waveB = Math.sin(now * 0.018 - (i + 1) * 0.9 + rib.phase) * 3.2 * (1 - ratio * 0.4);
          const offA = rib.offset * (1 - ratio * 0.5) + waveA;
          const offB = rib.offset * (1 - ratio * 0.5) + waveB;
          ctx.strokeStyle = rib.color;
          ctx.globalAlpha = ratio * 0.82;
          ctx.lineWidth = Math.max(1.2, ratio * rib.width);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a.x + perpX * offA, a.y + perpY * offA);
          ctx.lineTo(b.x + perpX * offB, b.y + perpY * offB);
          ctx.stroke();
        }
      }
    }
  } else {
    // Default 'star': golden stardust ribbon trail
    if (star.trail.length > 1) {
      for (let i = 0; i < star.trail.length - 1; i++) {
        const a = star.trail[i];
        const b = star.trail[i + 1];
        const ratio = (i + 1) / star.trail.length;
        ctx.strokeStyle = star.rainbow
          ? RAINBOW_COLORS[(rbIdx + i) % RAINBOW_COLORS.length]
          : ratio > 0.55
          ? colCore
          : colOuter;
        ctx.globalAlpha = ratio * 0.88;
        ctx.lineWidth = 2 + ratio * 7.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.translate(Math.round(star.x), Math.round(star.y));
  if (star.visualScale && star.visualScale > 1.02) {
    ctx.scale(star.visualScale, star.visualScale);
  }

  // ---- HEAD BODY BY METEOR STYLE ----
  if (style === 'crimsonRock') {
    // Craggy dark-volcanic meteor rock wreathed in roaring crimson/orange flames
    const flick = Math.floor(now / 50) % 2;
    // Roaring flame corona oriented opposite to fall direction
    ctx.save();
    try {
      ctx.rotate(velAngle);
      ctx.fillStyle = '#ef4444';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.ellipse(-4, 0, 18, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Sweeping pixel flame tongues licking behind the meteor
      rect(ctx, -18 - flick * 2, -6, 12, 4, '#dc2626');
      rect(ctx, -20 + flick * 2, -1, 14, 4, '#f97316');
      rect(ctx, -16 - flick, 4, 11, 3, '#ef4444');
      rect(ctx, -13, -3, 8, 6, '#fb923c');
      rect(ctx, -10, -2, 6, 4, '#fef08a');
    } finally {
      ctx.restore();
    }

    // Spinning craggy volcanic asteroid rock
    ctx.rotate(star.spin * 0.65);
    rect(ctx, -9, -8, 18, 16, '#1c1917');
    rect(ctx, -10, -5, 20, 10, '#1c1917');
    rect(ctx, -8, -7, 16, 14, '#44403c');
    rect(ctx, -9, -4, 18, 8, '#292524');
    // Craggy rock highlight facets
    rect(ctx, -6, -6, 5, 4, '#57534e');
    rect(ctx, 2, -5, 5, 5, '#57534e');
    rect(ctx, -5, 2, 6, 4, '#292524');
    // Glowing molten magma veins cracking across the rock
    rect(ctx, -6, -1, 12, 2, '#f97316');
    rect(ctx, -1, -6, 2, 12, '#f97316');
    rect(ctx, -3, -2, 6, 4, '#fde047');
    rect(ctx, -1, -1, 3, 2, '#ffffff');
  } else if (style === 'lunarCrescent') {
    // Glowing cyan-white crescent moon blade with stardust sparkles
    ctx.rotate(velAngle + Math.sin(star.spin) * 0.25);
    ctx.fillStyle = '#22d3ee';
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Outer luminous cyan crescent moon blade
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-3, 0, 11, -1.25, 1.25);
    ctx.stroke();

    // Inner aqua crescent blade
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(-1.5, 0, 11, -1.18, 1.18);
    ctx.stroke();

    // Crisp pure-white moonlit cutting edge
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 11, -1.05, 1.05);
    ctx.stroke();

    // Orbiting lunar star glints around crescent tips
    const glint = Math.floor(now / 70) % 2 === 0;
    rect(ctx, 9, -2, 5, 4, '#ecfeff');
    rect(ctx, 11, -1, 3, 2, '#ffffff');
    rect(ctx, glint ? -5 : -7, -12, 3, 3, '#ffffff');
    rect(ctx, glint ? -7 : -5, 10, 3, 3, '#a5f3fc');
  } else if (style === 'kitsuneComet') {
    // Luminous magenta fox-spirit comet head with fox-ear flames & shimmering aura!
    ctx.rotate(velAngle);
    const flick = Math.floor(now / 55) % 2;
    ctx.fillStyle = '#ec4899';
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Twin swept fox-ear spirit flames streaming back on top & bottom
    rect(ctx, -12 - flick, -10, 9, 4, '#db2777');
    rect(ctx, -10 - flick, -9, 7, 2, '#f9a8d4');
    rect(ctx, -12 + flick, 6, 9, 4, '#db2777');
    rect(ctx, -10 + flick, 7, 7, 2, '#f9a8d4');

    // Luminous comet core body
    rect(ctx, -9, -7, 17, 14, '#831843');
    rect(ctx, -8, -6, 16, 12, '#ec4899');
    rect(ctx, -5, -5, 13, 10, '#f472b6');
    rect(ctx, -2, -4, 10, 8, '#fef08a');
    rect(ctx, 1, -2, 7, 4, '#ffffff');
    // Sharp forward star glint
    rect(ctx, 8, -1, 5, 2, '#ffffff');
    rect(ctx, 5, -5, 2, 10, '#fdf2f8');
  } else {
    // Default 'star': crisp golden 5-point pixel star
    ctx.rotate(star.spin);
    ctx.fillStyle = Math.floor(now / 60) % 2 === 0 ? colCore : colOuter;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = colOuter;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 12 : 5.2;
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const sx = Math.cos(ang) * r;
      const sy = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = colCore;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 8 : 3.5;
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const sx = Math.cos(ang) * r;
      const sy = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();

    rect(ctx, -3, -3, 6, 6, '#ffffff');
    rect(ctx, -5, -1, 10, 2, '#fef9c3');
    rect(ctx, -1, -5, 2, 10, '#fef9c3');
  }
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// PRISM LASER BEAM (SUPPORTS widthScale)
// =============================================================================

export function drawPrismLaser(ctx: CanvasRenderingContext2D, laser: PrismLaserBeam, now: number) {
  const t = Math.max(0, laser.life / laser.maxLife);
  const pulse = 0.85 + Math.sin(now / 18) * 0.2;
  const len = Math.max(6, Math.hypot(laser.x2 - laser.x1, laser.y2 - laser.y1));
  const ws = laser.widthScale ?? 1;
  const scaleW = (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.4) * (Math.PI / 2))) * pulse * ws;
  const isRainbow = Boolean(laser.rainbow);
  const beamOuter = laser.colorOuter || '#38bdf8';
  const beamCore = laser.colorCore || '#ecfeff';

  ctx.save();
  try {
    ctx.translate(laser.x1, laser.y1);
    ctx.rotate(laser.angle);
    drawMeacRainbowBeam(ctx, len, scaleW, beamOuter, beamCore, isRainbow, t, ws, now, laser.hitWall);
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// ZENITH SWORD
// =============================================================================

export function drawZenithSword(ctx: CanvasRenderingContext2D, sw: ZenithSword, now: number) {
  if (
    sw.zenithTheme &&
    sw.zenithTheme !== 'swords' &&
    drawThemedZenithItem(ctx, sw, sw.zenithTheme, sw.variantIdx ?? 0, now)
  ) {
    return;
  }
  ctx.save();
  try {
    // MEAC ZenithSwordTrail.fx Smooth Tapered Orbit Ribbon + Harmonic Core!
    drawMeacZenithRibbon(ctx, sw.trail, sw.colorOuter, sw.colorCore, now);

    ctx.globalAlpha = 1;
    ctx.translate(Math.round(sw.x), Math.round(sw.y));
    ctx.rotate(sw.angle);

    ctx.fillStyle = sw.colorOuter;
    ctx.globalAlpha = 0.28 + Math.sin(now / 50) * 0.1;
    ctx.beginPath();
    ctx.ellipse(2, 0, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Koi-fish 2x faceted Zenith Sword silhouette with dark outline & fuller gleam!
    ctx.scale(0.5, 0.5);
    rect(ctx, -30, -5, 12, 10, '#0b1120');
    rect(ctx, -28, -4, 10, 8, sw.colorHilt);
    rect(ctx, -19, -13, 8, 26, '#0b1120');
    rect(ctx, -18, -12, 6, 24, sw.colorHilt);
    rect(ctx, -17, -10, 2, 20, '#ffffff');
    rect(ctx, -12, -8, 38, 16, '#0b1120');
    rect(ctx, -11, -7, 36, 14, sw.colorOuter);
    rect(ctx, -9, -5, 36, 10, sw.colorBlade);
    rect(ctx, -6, -2, 34, 4, sw.colorCore);
    rect(ctx, 25, -5, 10, 10, sw.colorBlade);
    rect(ctx, 32, -3, 9, 6, '#ffffff');
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// CHAIN LIGHTNING VFX
// =============================================================================

export function drawChainLightning(
  ctx: CanvasRenderingContext2D,
  cl: ChainLightningVfx,
  now?: number
) {
  if (cl.points.length < 2) return;
  const t = Math.max(0, cl.life / cl.maxLife);
  const jitterSeed = now !== undefined ? Math.floor(now / 36) * 1.7 : cl.life * 0.08;
  ctx.save();
  try {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const jagged: { x: number; y: number }[] = [];
  for (let i = 0; i < cl.points.length - 1; i++) {
    const p1 = cl.points[i];
    const p2 = cl.points[i + 1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const steps = Math.max(3, Math.min(10, Math.floor(dist / 22)));
    const nx = -dy / dist;
    const ny = dx / dist;

    jagged.push(p1);
    for (let s = 1; s < steps; s++) {
      const f = s / steps;
      const jitter = Math.sin(s * 13.7 + i * 7.3 + jitterSeed) * 10;
      jagged.push({
        x: p1.x + dx * f + nx * jitter,
        y: p1.y + dy * f + ny * jitter,
      });
    }
  }
  jagged.push(cl.points[cl.points.length - 1]);

  ctx.strokeStyle = cl.colorOuter;
  ctx.globalAlpha = 0.45 * t;
  ctx.lineWidth = 8 * t;
  ctx.beginPath();
  for (let i = 0; i < jagged.length; i++) {
    if (i === 0) ctx.moveTo(jagged[i].x, jagged[i].y);
    else ctx.lineTo(jagged[i].x, jagged[i].y);
  }
  ctx.stroke();

  ctx.strokeStyle = cl.colorOuter;
  ctx.globalAlpha = 0.95 * t;
  ctx.lineWidth = 3.5 * t;
  ctx.stroke();

  ctx.strokeStyle = cl.colorCore;
  ctx.globalAlpha = Math.min(1, t * 1.3);
  ctx.lineWidth = 1.6 * t;
  ctx.stroke();

  // Fractal branching secondary Tesla arcs shooting off every 3rd vertex!
  ctx.strokeStyle = cl.colorCore;
  ctx.globalAlpha = 0.72 * t;
  ctx.lineWidth = 1.1 * t;
  for (let i = 2; i < jagged.length - 1; i += 3) {
    const jp = jagged[i];
    const bAng = (i * 2.1 + jitterSeed) % (Math.PI * 2);
    const bLen = 11 + ((i * 7) % 10);
    const mx = jp.x + Math.cos(bAng) * (bLen * 0.55) + Math.sin(jitterSeed + i) * 4;
    const my = jp.y + Math.sin(bAng) * (bLen * 0.55);
    ctx.beginPath();
    ctx.moveTo(jp.x, jp.y);
    ctx.lineTo(mx, my);
    ctx.lineTo(jp.x + Math.cos(bAng) * bLen, jp.y + Math.sin(bAng) * bLen);
    ctx.stroke();
  }

  for (let i = 1; i < cl.points.length; i++) {
    const pt = cl.points[i];
    const sr = 6 * t;
    ctx.fillStyle = cl.colorOuter;
    ctx.globalAlpha = 0.7 * t;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, sr + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = t;
    rect(ctx, pt.x - sr, pt.y - 1, sr * 2, 2, '#ffffff');
    rect(ctx, pt.x - 1, pt.y - sr, 2, sr * 2, '#ffffff');
  }
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// BLACK HOLE YARN ORB
// =============================================================================

const blackHoleGradCache = new WeakMap<CanvasRenderingContext2D, CanvasGradient>();

function getBlackHoleUnitGrad(ctx: CanvasRenderingContext2D): CanvasGradient {
  let grad = blackHoleGradCache.get(ctx);
  if (!grad) {
    grad = ctx.createRadialGradient(0, 0, 0.25, 0, 0, 1.45);
    grad.addColorStop(0, 'rgba(9, 9, 11, 0.98)');
    grad.addColorStop(0.5, 'rgba(126, 34, 206, 0.78)');
    grad.addColorStop(0.8, 'rgba(232, 121, 249, 0.38)');
    grad.addColorStop(1, 'rgba(126, 34, 206, 0)');
    blackHoleGradCache.set(ctx, grad);
  }
  return grad;
}

export function drawBlackHole(ctx: CanvasRenderingContext2D, bh: BlackHoleOrb, now: number) {
  if (!Number.isFinite(bh.x) || !Number.isFinite(bh.y) || !Number.isFinite(bh.life)) {
    return;
  }
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  if (
    bh.blackHoleTheme &&
    bh.blackHoleTheme !== 'cosmicVoid' &&
    drawThemedBlackHole(ctx, bh, bh.blackHoleTheme, safeNow)
  ) {
    return;
  }
  const safeMaxLife = Math.max(1, Number.isFinite(bh.maxLife) ? bh.maxLife : 1);
  const safeRadius = Number.isFinite(bh.radius) && bh.radius > 0 ? bh.radius : 12;
  const safeSpin = Number.isFinite(bh.spin) ? bh.spin : 0;
  const t = Math.max(0, Math.min(1, bh.life / safeMaxLife));
  const fade = Math.min(1, t * 4);
  const pulse = 0.92 + Math.sin(safeNow / 75) * 0.08;
  const r = Math.max(0, safeRadius * fade * pulse);
  const rcLen = RAINBOW_COLORS.length;
  const rbIdx = (((Math.floor(safeNow / 70) % rcLen) + rcLen) % rcLen);
  const ringCol = bh.rainbow ? RAINBOW_COLORS[rbIdx] : bh.colorOuter || '#a855f7';
  const arcCol2 = bh.rainbow ? RAINBOW_COLORS[(rbIdx + 2) % rcLen] : bh.colorCore || '#38bdf8';

  ctx.save();
  try {
  ctx.translate(Math.round(bh.x), Math.round(bh.y));

  ctx.strokeStyle = ringCol;
  ctx.globalAlpha = 0.28 * fade;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.5, r * 2.1), 0, Math.PI * 2);
  ctx.stroke();

  if (r > 0.01) {
    ctx.save();
    try {
      ctx.globalAlpha = fade;
      ctx.scale(r, r);
      ctx.fillStyle = getBlackHoleUnitGrad(ctx);
      ctx.beginPath();
      ctx.arc(0, 0, 1.45, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }
  }

  // MEAC Vortex.fx Polar Spiral Accretion Arms swirling into the singularity!
  ctx.globalAlpha = fade;
  drawMeacPolarVortex(ctx, 0, 0, Math.max(0.5, r * 1.55), ringCol, arcCol2, Boolean(bh.rainbow), fade, safeNow, 5);

  ctx.rotate(safeSpin);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.strokeStyle = bh.rainbow
      ? RAINBOW_COLORS[(rbIdx + i) % rcLen]
      : i % 2 === 0
      ? ringCol
      : arcCol2;
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = 0.9 * fade;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.5, r * 0.88), a, a + 0.95);
    ctx.stroke();
  }

  for (let i = 0; i < 6; i++) {
    const ang = safeSpin * 1.5 + (i * Math.PI) / 3;
    const dist = r * (0.75 + (i % 2) * 0.32);
    rect(
      ctx,
      Math.cos(ang) * dist - 1,
      Math.sin(ang) * dist - 1,
      3,
      3,
      i % 2 === 0 ? arcCol2 : '#ffffff'
    );
  }

  ctx.globalAlpha = fade;
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.5, r * 0.56), 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = arcCol2;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// WHIP TAG VFX & MUZZLE FLASH
// =============================================================================

export function drawWhipTagVfx(ctx: CanvasRenderingContext2D, w: WhipTagVfx) {
  if (
    !Number.isFinite(w.x1) ||
    !Number.isFinite(w.y1) ||
    !Number.isFinite(w.x2) ||
    !Number.isFinite(w.y2) ||
    !Number.isFinite(w.life)
  ) {
    return;
  }
  const safeMaxLife = Math.max(1, Number.isFinite(w.maxLife) ? w.maxLife : 1);
  const t = Math.max(0, Math.min(1, w.life / safeMaxLife));
  ctx.save();
  try {
    ctx.lineCap = 'round';

    const mx = (w.x1 + w.x2) / 2;
    const my = (w.y1 + w.y2) / 2 - 14 * t;

    ctx.strokeStyle = w.color;
    ctx.globalAlpha = 0.45 * t;
    ctx.lineWidth = 6 * t;
    ctx.beginPath();
    ctx.moveTo(w.x1, w.y1);
    ctx.quadraticCurveTo(mx, my, w.x2, w.y2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.95 * t;
    ctx.lineWidth = 2 * t;
    ctx.stroke();

    const r = 6 * t;
    ctx.strokeStyle = w.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x2, w.y2, Math.max(0.5, r + 3), 0, Math.PI * 2);
    ctx.stroke();
    rect(ctx, w.x2 - r, w.y2 - 1, r * 2, 2, '#ffffff');
    rect(ctx, w.x2 - 1, w.y2 - r, 2, r * 2, '#ffffff');
  } finally {
    ctx.restore();
  }
}

export function drawWhipLashVfx(
  ctx: CanvasRenderingContext2D,
  lash: WhipLashVfx,
  now: number
) {
  const t = Math.max(0, Math.min(1, lash.life / Math.max(1, lash.maxLife)));
  const progress = 1 - t; // 0 at strike start -> 1 at fade out

  // Snap outward swiftly (0 -> 0.42), crack at full reach, then retract slightly as it fades
  const extendT =
    progress < 0.42
      ? 1 - Math.pow(1 - progress / 0.42, 2.2)
      : Math.max(0.76, 1 - (progress - 0.42) * 0.38);

  const rawDx = lash.tipX - lash.x;
  const rawDy = lash.tipY - lash.y;
  const rawDist = Math.hypot(rawDx, rawDy);
  const fullDist = rawDist > 4 ? rawDist : Math.max(24, lash.range);
  const dirX = rawDist > 4 ? rawDx / rawDist : Math.cos(lash.angle);
  const dirY = rawDist > 4 ? rawDy / rawDist : Math.sin(lash.angle);
  const nx = -dirY;
  const ny = dirX;

  const segments = 20;
  const pts: { x: number; y: number }[] = [];
  const waveScale = (1 - progress * 0.62) * Math.min(26, fullDist * 0.16);
  const phase = progress * Math.PI * 2.5;

  for (let i = 0; i <= segments; i++) {
    const u = i / segments; // 0 at handle -> 1 at tip
    const along = u * fullDist * extendT;
    const envelope = Math.sin(u * Math.PI);
    const sWave = Math.sin(u * Math.PI * 2.15 - phase) * envelope * waveScale;
    const sweepArc = Math.sin(u * Math.PI) * (0.35 - progress * 0.7) * 14;
    const offset = sWave + sweepArc;
    pts.push({
      x: lash.x + dirX * along + nx * offset,
      y: lash.y + dirY * along + ny * offset,
    });
  }

  const alpha = Math.min(1, t * 1.45);
  const rbShift = Math.floor(now / 45) % RAINBOW_COLORS.length;
  const tip = pts[pts.length - 1];
  const prevTip = pts[pts.length - 2] || { x: lash.x, y: lash.y };
  const tipAngle = Math.atan2(tip.y - prevTip.y, tip.x - prevTip.x);
  const effect: WhipEffectKind = lash.whipEffect || (lash.rainbow ? 'kaleidoscope' : 'tag');
  const isRainbow = Boolean(lash.rainbow || effect === 'kaleidoscope');

  ctx.save();
  try {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Wide luminous outer aura along the S-curve
  if (isRainbow) {
    for (let i = 0; i < pts.length - 1; i++) {
      const ratio = 1 - i / pts.length;
      const col = RAINBOW_COLORS[(rbShift + i) % RAINBOW_COLORS.length];
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.44 * alpha;
      ctx.lineWidth = (4 + ratio * 10) * (0.5 + 0.5 * t);
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = lash.colorOuter;
    ctx.globalAlpha = (effect === 'darkHarvest' ? 0.5 : 0.36) * alpha;
    ctx.lineWidth = (effect === 'morningStar' ? 12 : 10) * (0.45 + 0.55 * t);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
  }

  // 2. Bespoke handcrafted pixel-art lash links per Terraria-inspired whipEffect!
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const segAngle = Math.atan2(b.y - a.y, b.x - a.x);
    const segLen = Math.max(3, Math.hypot(b.x - a.x, b.y - a.y) + 1.5);
    const taper = 1 - (i / (pts.length - 1)) * 0.58;
    const thickness = Math.max(2, Math.round(5.8 * taper * (0.55 + 0.45 * t)));

    ctx.save();
    try {
    ctx.translate(Math.round(mx), Math.round(my));
    ctx.rotate(segAngle);
    ctx.globalAlpha = 0.96 * alpha;

    if (effect === 'tag') {
      // Braided warm leather cord with alternating weave stitches
      rect(ctx, -segLen * 0.5, -thickness * 0.5 - 1, segLen, thickness + 2, '#291002');
      rect(ctx, -segLen * 0.5, -thickness * 0.5, segLen, thickness, i % 2 === 0 ? '#b45309' : '#92400e');
      rect(ctx, -segLen * 0.3, i % 2 === 0 ? -thickness * 0.4 : 0, segLen * 0.6, Math.max(1, thickness * 0.45), '#fde68a');
    } else if (effect === 'poison') {
      // Thorny green vine with protruding rose thorns & tiny fluttering leaves!
      rect(ctx, -segLen * 0.5, -thickness * 0.5 - 1, segLen, thickness + 2, '#052e16');
      rect(ctx, -segLen * 0.5, -thickness * 0.5, segLen, thickness, '#16a34a');
      rect(ctx, -segLen * 0.4, -1, segLen * 0.8, Math.max(1, thickness * 0.4), '#4ade80');
      if (i % 2 === 0 && i > 0 && i < pts.length - 2) {
        // Sharp protruding rose thorns alternating sides
        const side = i % 4 === 0 ? -1 : 1;
        rect(ctx, -1, side * (thickness * 0.5), 3, side * 4, '#14532d');
        rect(ctx, 0, side * (thickness * 0.5 + 1), 2, side * 3, '#a3e635');
      } else if (i % 3 === 1 && i < pts.length - 3) {
        // Tiny fluttering pixel leaf sprouting off vine
        const side = i % 2 === 0 ? -1 : 1;
        rect(ctx, -2, side * (thickness * 0.5 + 1), 5, side * 3, '#22c55e');
        rect(ctx, -1, side * (thickness * 0.5 + 2), 3, side * 1, '#dcfce7');
      }
    } else if (effect === 'armorBreak') {
      // Articulated ivory vertebrae bone segments with dark socket joints
      const boneW = Math.max(4, segLen - 2);
      const boneH = Math.max(3, thickness + 1);
      // Dark socket joint connector
      rect(ctx, -segLen * 0.5, -1, segLen, 2, '#1e293b');
      // Articulated ivory vertebra block
      rect(ctx, -boneW * 0.5, -boneH * 0.5 - 1, boneW, boneH + 2, '#1e293b');
      rect(ctx, -boneW * 0.5 + 1, -boneH * 0.5, Math.max(2, boneW - 2), boneH, '#e2e8f0');
      rect(ctx, -boneW * 0.35, -boneH * 0.5, Math.max(1, boneW * 0.7), Math.max(1, boneH * 0.45), '#ffffff');
      // Dorsal bone ridge nub
      if (i % 2 === 0 && i < pts.length - 2) {
        rect(ctx, -1, -boneH * 0.5 - 2, 2, 2, '#cbd5e1');
      }
    } else if (effect === 'firecracker') {
      // Braided crimson cord with dangling red/gold firecracker tassels!
      rect(ctx, -segLen * 0.5, -thickness * 0.5 - 1, segLen, thickness + 2, '#450a0a');
      rect(ctx, -segLen * 0.5, -thickness * 0.5, segLen, thickness, i % 2 === 0 ? '#dc2626' : '#f97316');
      rect(ctx, -segLen * 0.35, -1, segLen * 0.7, 1.5, '#fef08a');
      if (i % 3 === 1 && i > 1 && i < pts.length - 2) {
        // Dangling red/gold firecracker cylinder tassel
        rect(ctx, -2, thickness * 0.5, 4, 6, '#7f1d1d');
        rect(ctx, -1, thickness * 0.5 + 1, 2, 4, '#ef4444');
        rect(ctx, -1, thickness * 0.5, 2, 1, '#facc15');
        rect(ctx, -1, thickness * 0.5 + 5, 2, 2, '#fef08a');
      }
    } else if (effect === 'frost') {
      // Jagged translucent ice-crystal diamond chain links
      const halfL = segLen * 0.55;
      const halfH = Math.max(2.5, thickness * 0.75);
      ctx.fillStyle = '#0c4a6e';
      ctx.beginPath();
      ctx.moveTo(halfL, 0);
      ctx.lineTo(0, -halfH - 1);
      ctx.lineTo(-halfL, 0);
      ctx.lineTo(0, halfH + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#0ea5e9';
      ctx.beginPath();
      ctx.moveTo(halfL - 1, 0);
      ctx.lineTo(0, -halfH);
      ctx.lineTo(-halfL + 1, 0);
      ctx.lineTo(0, halfH);
      ctx.closePath();
      ctx.fill();
      rect(ctx, -halfL * 0.5, -1, halfL, 2, '#ecfeff');
      if (i % 3 === 0) {
        rect(ctx, -1, -halfH - 2, 2, 2, '#ffffff');
      }
    } else if (effect === 'holySpeed') {
      // Gleaming golden sun-chain with miniature 4-point holy cross glints!
      rect(ctx, -segLen * 0.5, -thickness * 0.5 - 1, segLen, thickness + 2, '#713f12');
      rect(ctx, -segLen * 0.5, -thickness * 0.5, segLen, thickness, '#eab308');
      rect(ctx, -segLen * 0.4, -Math.max(1, thickness * 0.3), segLen * 0.8, Math.max(1, thickness * 0.6), '#fef08a');
      // Miniature 4-point holy cross glint every 3rd segment
      if (i % 3 === 1 && i < pts.length - 2) {
        rect(ctx, -3, -1, 6, 2, '#ffffff');
        rect(ctx, -1, -4, 2, 8, '#ffffff');
        rect(ctx, -1, -3, 2, 6, '#fef9c3');
      }
    } else if (effect === 'darkHarvest') {
      // Wispy dark-violet soul chain with spectral trailing wisps
      rect(ctx, -segLen * 0.5, -thickness * 0.5 - 1, segLen, thickness + 2, '#1e1b4b');
      rect(ctx, -segLen * 0.5, -thickness * 0.5, segLen, thickness, i % 2 === 0 ? '#7e22ce' : '#581c87');
      rect(ctx, -segLen * 0.35, -1, segLen * 0.7, 2, '#e9d5ff');
      if (i % 2 === 1 && i < pts.length - 2) {
        const wispSide = i % 4 === 1 ? -1 : 1;
        ctx.globalAlpha = 0.65 * alpha;
        rect(ctx, -3, wispSide * (thickness * 0.5 + 1), 5, wispSide * 3, '#a855f7');
        rect(ctx, -1, wispSide * (thickness * 0.5 + 2), 2, wispSide * 2, '#f3e8ff');
      }
    } else if (effect === 'morningStar') {
      // Heavy dark-iron oval chain links with hollow centers
      const linkH = Math.max(4, thickness + 2);
      const linkW = Math.max(5, segLen + 1);
      rect(ctx, -linkW * 0.5, -linkH * 0.5, linkW, linkH, '#0f172a');
      rect(ctx, -linkW * 0.5 + 1, -linkH * 0.5 + 1, linkW - 2, linkH - 2, i % 2 === 0 ? '#64748b' : '#475569');
      // Hollow link interior + metallic glint
      if (linkW >= 6 && linkH >= 4) {
        rect(ctx, -linkW * 0.25, -1, linkW * 0.5, 2, '#0f172a');
      }
      rect(ctx, -linkW * 0.35, -linkH * 0.5 + 1, linkW * 0.7, 1, '#cbd5e1');
    } else {
      // 'kaleidoscope': Faceted rainbow diamond crystal prism segments!
      const segOuter = RAINBOW_COLORS[(rbShift + i) % RAINBOW_COLORS.length];
      const segCore = RAINBOW_COLORS[(rbShift + i + 2) % RAINBOW_COLORS.length];
      const halfL = segLen * 0.56;
      const halfH = Math.max(3, thickness * 0.8);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(halfL + 1, 0);
      ctx.lineTo(0, -halfH - 1);
      ctx.lineTo(-halfL - 1, 0);
      ctx.lineTo(0, halfH + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = segOuter;
      ctx.beginPath();
      ctx.moveTo(halfL, 0);
      ctx.lineTo(0, -halfH);
      ctx.lineTo(-halfL, 0);
      ctx.lineTo(0, halfH);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = segCore;
      ctx.beginPath();
      ctx.moveTo(halfL * 0.7, 0);
      ctx.lineTo(0, -halfH * 0.65);
      ctx.lineTo(-halfL * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      rect(ctx, -2, -1, 4, 2, '#ffffff');
    }
    } finally {
      ctx.restore();
    }
  }

  // 3. Hot bright inner energy spine (subtle on heavy iron chain so links stay readable)
  if (effect !== 'morningStar') {
    ctx.strokeStyle = isRainbow ? '#ffffff' : lash.colorCore;
    ctx.globalAlpha = (effect === 'darkHarvest' ? 0.65 : 0.78) * alpha;
    ctx.lineWidth = Math.max(1.1, 2.0 * t);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
  }

  // 4. Bespoke handcrafted tip crack / weapon head / burst per whipEffect!
  const crackPeak =
    progress < 0.2 ? progress / 0.2 : Math.max(0, 1 - (progress - 0.2) / 0.8);
  const tx = Math.round(tip.x);
  const ty = Math.round(tip.y);

  // Persistent solid weapon heads for Morning Star (mace ball) & Dark Harvest (mini reaper scythe)
  if (effect === 'morningStar') {
    ctx.save();
    try {
      ctx.translate(tx, ty);
      ctx.rotate(tipAngle + progress * 2.4);
      ctx.globalAlpha = alpha;
      // Impact shockwave ring
      if (crackPeak > 0.1) {
        ctx.strokeStyle = '#f59e0b';
        ctx.globalAlpha = 0.72 * crackPeak;
        ctx.lineWidth = 2.6 * crackPeak;
        ctx.beginPath();
        ctx.arc(0, 0, 10 + (1 - t) * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = alpha;
      // 8 protruding steel/gold spikes around the mace ball
      for (let s = 0; s < 8; s++) {
        ctx.save();
        try {
          ctx.rotate((s * Math.PI) / 4);
          rect(ctx, 5, -2, 6, 4, '#0f172a');
          rect(ctx, 6, -1, 5, 2, s % 2 === 0 ? '#facc15' : '#e2e8f0');
          rect(ctx, 10, -1, 2, 2, '#ffffff');
        } finally {
          ctx.restore();
        }
      }
      // Chunky spiked golden-iron morning-star mace sphere
      rect(ctx, -7, -7, 14, 14, '#0f172a');
      rect(ctx, -6, -6, 12, 12, '#475569');
      rect(ctx, -5, -5, 10, 10, '#64748b');
      // Golden equatorial trim bands
      rect(ctx, -6, -2, 12, 4, '#d97706');
      rect(ctx, -5, -1, 10, 2, '#fde047');
      rect(ctx, -2, -6, 4, 12, '#d97706');
      rect(ctx, -1, -5, 2, 10, '#fef08a');
      rect(ctx, -3, -3, 3, 3, '#ffffff');
    } finally {
      ctx.restore();
    }
  } else if (effect === 'darkHarvest') {
    // Curved glowing mini reaper scythe crescent slashing at the tip!
    ctx.save();
    try {
      ctx.translate(tx, ty);
      ctx.rotate(tipAngle + (progress - 0.35) * 1.1);
      ctx.globalAlpha = alpha;
      // Spectral dark-violet glow halo
      ctx.fillStyle = '#9333ea';
      ctx.globalAlpha = 0.42 * alpha;
      ctx.beginPath();
      ctx.arc(2, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      // Dark iron scythe collar/haft
      ctx.globalAlpha = alpha;
      rect(ctx, -8, -2, 10, 4, '#0f172a');
      rect(ctx, -6, -1, 8, 2, '#a855f7');
      // Curved glowing reaper scythe crescent blade
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(-2, 0, 13, -1.25, 1.05);
      ctx.stroke();
      ctx.strokeStyle = '#9333ea';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(-1, 0, 13, -1.2, 1.0);
      ctx.stroke();
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0.5, 0, 13, -1.1, 0.92);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(1.5, 0, 13, -0.95, 0.78);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  } else if (crackPeak > 0.05) {
    // MEAC SCCut.fx Sonic Whip-Crack Flash Line at peak extension!
    drawMeacDimensionCut(ctx, tx, ty, tipAngle + Math.PI * 0.38, 28 * crackPeak, 3.6 * crackPeak, lash.colorOuter, lash.colorCore, crackPeak, now);
    ctx.save();
    try {
    ctx.translate(tx, ty);

    if (effect === 'tag') {
      // Cute glowing paw-print crack burst at tip!
      ctx.strokeStyle = '#fde68a';
      ctx.globalAlpha = 0.65 * crackPeak;
      ctx.lineWidth = 2 * crackPeak;
      ctx.beginPath();
      ctx.arc(0, 0, 7 + (1 - t) * 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.rotate(tipAngle + Math.PI / 2);
      ctx.globalAlpha = Math.min(1, crackPeak * 1.25);
      // Glowing main paw pad
      rect(ctx, -4, 0, 8, 5, '#b45309');
      rect(ctx, -3, 1, 6, 3, '#fde68a');
      rect(ctx, -2, 1, 4, 2, '#ffffff');
      // 3 distinct glowing toe beans
      rect(ctx, -7, -5, 4, 4, '#fde68a');
      rect(ctx, -6, -4, 2, 2, '#ffffff');
      rect(ctx, -2, -7, 4, 4, '#fde68a');
      rect(ctx, -1, -6, 2, 2, '#ffffff');
      rect(ctx, 3, -5, 4, 4, '#fde68a');
      rect(ctx, 4, -4, 2, 2, '#ffffff');
    } else if (effect === 'poison') {
      // Bubbling toxic splash ring & venom droplets at tip!
      const ringR = 6 + (1 - t) * 14;
      ctx.strokeStyle = '#22c55e';
      ctx.globalAlpha = 0.78 * crackPeak;
      ctx.lineWidth = 2.6 * crackPeak;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#4ade80';
      ctx.globalAlpha = 0.35 * crackPeak;
      ctx.beginPath();
      ctx.arc(0, 0, 6 + crackPeak * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.min(1, crackPeak * 1.2);
      for (let d = 0; d < 6; d++) {
        const ang = tipAngle + (d * Math.PI) / 3 + progress * 0.8;
        const dist = 5 + progress * 15;
        const dx = Math.round(Math.cos(ang) * dist);
        const dy = Math.round(Math.sin(ang) * dist);
        rect(ctx, dx - 2, dy - 2, 4, 4, '#15803d');
        rect(ctx, dx - 1, dy - 1, 2, 2, d % 2 === 0 ? '#a3e635' : '#dcfce7');
      }
      rect(ctx, -3, -3, 6, 6, '#4ade80');
      rect(ctx, -1, -1, 2, 2, '#ffffff');
    } else if (effect === 'armorBreak') {
      // Sharp 3-prong skeletal claw-arc slash at tip!
      ctx.rotate(tipAngle);
      ctx.globalAlpha = Math.min(1, crackPeak * 1.25);
      for (let c = -1; c <= 1; c++) {
        const yOff = c * 6;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 5 * crackPeak;
        ctx.beginPath();
        ctx.arc(-6, yOff, 14, -0.68, 0.68);
        ctx.stroke();
        ctx.strokeStyle = '#f1f5f9';
        ctx.lineWidth = 2.6 * crackPeak;
        ctx.beginPath();
        ctx.arc(-5, yOff, 14, -0.62, 0.62);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2 * crackPeak;
        ctx.beginPath();
        ctx.arc(-4, yOff, 14, -0.5, 0.5);
        ctx.stroke();
      }
    } else if (effect === 'firecracker') {
      // Explosive gold/orange/red firework burst at tip!
      const burstR = 6 + progress * 18;
      ctx.fillStyle = '#f97316';
      ctx.globalAlpha = 0.42 * crackPeak;
      ctx.beginPath();
      ctx.arc(0, 0, 8 + crackPeak * 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.min(1, crackPeak * 1.25);
      for (let r = 0; r < 8; r++) {
        const ang = (r * Math.PI) / 4 + progress * 0.4;
        const ex = Math.cos(ang) * burstR;
        const ey = Math.sin(ang) * burstR;
        ctx.strokeStyle = r % 2 === 0 ? '#facc15' : '#ef4444';
        ctx.lineWidth = 2.2 * crackPeak;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 3, Math.sin(ang) * 3);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        rect(ctx, Math.round(ex) - 2, Math.round(ey) - 2, 4, 4, r % 2 === 0 ? '#fef08a' : '#fb923c');
      }
      rect(ctx, -4, -4, 8, 8, '#facc15');
      rect(ctx, -2, -2, 4, 4, '#ffffff');
    } else if (effect === 'frost') {
      // Crisp rotating 6-point pixel snowflake burst at tip!
      ctx.rotate(now * 0.008);
      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = 0.36 * crackPeak;
      ctx.beginPath();
      ctx.arc(0, 0, 12 + crackPeak * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.min(1, crackPeak * 1.25);
      const armR = Math.round(8 + crackPeak * 6);
      for (let arm = 0; arm < 3; arm++) {
        ctx.save();
        try {
          ctx.rotate((arm * Math.PI) / 3);
          rect(ctx, -armR, -1, armR * 2, 2, '#38bdf8');
          rect(ctx, -armR + 2, -1, (armR - 2) * 2, 1, '#ffffff');
          rect(ctx, -armR + 3, -4, 2, 3, '#bae6fd');
          rect(ctx, -armR + 3, 1, 2, 3, '#bae6fd');
          rect(ctx, armR - 5, -4, 2, 3, '#bae6fd');
          rect(ctx, armR - 5, 1, 2, 3, '#bae6fd');
        } finally {
          ctx.restore();
        }
      }
      rect(ctx, -3, -3, 6, 6, '#ecfeff');
      rect(ctx, -2, -2, 4, 4, '#ffffff');
    } else if (effect === 'holySpeed') {
      // Radiant golden halo flare & sacred cross at tip!
      const haloR = 8 + (1 - t) * 12;
      ctx.strokeStyle = '#facc15';
      ctx.globalAlpha = 0.8 * crackPeak;
      ctx.lineWidth = 2.8 * crackPeak;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fefce8';
      ctx.lineWidth = 1.4 * crackPeak;
      ctx.beginPath();
      ctx.arc(0, 0, haloR * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = Math.min(1, crackPeak * 1.3);
      const crossR = Math.round(9 + crackPeak * 10);
      rect(ctx, -crossR, -2, crossR * 2, 4, '#facc15');
      rect(ctx, -2, -crossR, 4, crossR * 2, '#facc15');
      rect(ctx, -crossR + 2, -1, (crossR - 2) * 2, 2, '#ffffff');
      rect(ctx, -1, -crossR + 2, 2, (crossR - 2) * 2, '#ffffff');
      rect(ctx, -3, -3, 6, 6, '#ffffff');
    } else {
      // 'kaleidoscope': Dazzling multi-ring prismatic starburst at tip!
      const r1 = 6 + (1 - t) * 15;
      const r2 = 4 + (1 - t) * 10;
      ctx.strokeStyle = RAINBOW_COLORS[(rbShift + 1) % RAINBOW_COLORS.length];
      ctx.globalAlpha = 0.78 * crackPeak;
      ctx.lineWidth = 2.6 * crackPeak;
      ctx.beginPath();
      ctx.arc(0, 0, r1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = RAINBOW_COLORS[(rbShift + 4) % RAINBOW_COLORS.length];
      ctx.lineWidth = 2.0 * crackPeak;
      ctx.beginPath();
      ctx.arc(0, 0, r2, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating 8-ray rainbow prism starburst
      ctx.globalAlpha = Math.min(1, crackPeak * 1.3);
      const rayLen = 8 + crackPeak * 11;
      for (let r = 0; r < 8; r++) {
        const ang = (r * Math.PI) / 4 + now * 0.008;
        ctx.strokeStyle = RAINBOW_COLORS[(rbShift + r) % RAINBOW_COLORS.length];
        ctx.lineWidth = r % 2 === 0 ? 3.2 * crackPeak : 2 * crackPeak;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * rayLen, Math.sin(ang) * rayLen);
        ctx.stroke();
        const sx = Math.round(Math.cos(ang) * (rayLen + 3));
        const sy = Math.round(Math.sin(ang) * (rayLen + 3));
        rect(ctx, sx - 1, sy - 1, 3, 3, '#ffffff');
      }
      rect(ctx, -4, -4, 8, 8, RAINBOW_COLORS[rbShift]);
      rect(ctx, -2, -2, 4, 4, '#ffffff');
    }
    } finally {
      ctx.restore();
    }
  }

  if (lash.whipStyle && lash.whipStyle !== 'leather') {
    drawWhipStyleOrnament(ctx, lash.whipStyle, pts, lash.colorOuter, lash.colorCore, alpha, now);
  }
  } finally {
    ctx.restore();
  }
}

export function drawMuzzleFlash(ctx: CanvasRenderingContext2D, mf: MuzzleFlash) {
  if (
    !Number.isFinite(mf.x) ||
    !Number.isFinite(mf.y) ||
    !Number.isFinite(mf.angle) ||
    !Number.isFinite(mf.size) ||
    mf.size <= 0 ||
    !Number.isFinite(mf.life)
  ) {
    return;
  }
  const safeMaxLife = Math.max(1, Number.isFinite(mf.maxLife) ? mf.maxLife : 1);
  const t = Math.max(0, Math.min(1, mf.life / safeMaxLife));
  ctx.save();
  try {
    ctx.globalAlpha = t;
    ctx.translate(Math.round(mf.x), Math.round(mf.y));
    ctx.rotate(mf.angle);
    const r = Math.max(0.5, mf.size * (0.6 + 0.5 * t));
    ctx.fillStyle = mf.color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    rect(ctx, -r * 1.4, -1.5, r * 2.8, 3, '#ffffff');
    rect(ctx, -1.5, -r * 1.4, 3, r * 2.8, '#ffffff');
  } finally {
    ctx.restore();
  }
}

// =============================================================================
// SUMMONER MINIONS PIXEL-ART RENDERER (ALL 7 KINDS + CUSTOM COLOR THEMES)
// =============================================================================

export function drawMinion(ctx: CanvasRenderingContext2D, m: MinionEntity, now: number) {
  const skin = m.speciesSkin as MinionSpeciesSkin | undefined;
  if (skin && skin !== 'default' && drawHighResMinion(ctx, skin, m, now)) {
    return;
  }

  ctx.save();
  try {
  // ---- 1. STARDUST DRAGON (Multi-segment luminous furry dragon!) ----
  if (m.kind === 'stardustDragon') {
    const cBody = m.colorA || '#22d3ee';
    const cAccent = m.colorB || '#facc15';
    const segs: { x: number; y: number }[] =
      m.segments && m.segments.length > 0
        ? m.segments
        : Array.from({ length: Math.max(3, (m.segmentCount ?? 1) + 2) }, (_, idx) => ({
            x: m.x - Math.cos(m.angle) * idx * 11,
            y: m.y - Math.sin(m.angle) * idx * 11,
          }));

    for (let i = segs.length - 1; i >= 1; i--) {
      const seg = segs[i];
      const prev = segs[i - 1];
      const ang = Math.atan2(prev.y - seg.y, prev.x - seg.x);
      const isTail = i === segs.length - 1;
      const shimmer = 0.78 + Math.sin(now / 90 - i * 0.7) * 0.22;

      ctx.save();
      try {
        ctx.translate(Math.round(seg.x), Math.round(seg.y));
        ctx.rotate(ang);

        ctx.fillStyle = cBody;
        ctx.globalAlpha = 0.26 * shimmer;
        ctx.beginPath();
        ctx.arc(0, 0, isTail ? 9 : 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        if (isTail) {
          rect(ctx, -10, -3, 12, 6, '#0f172a');
          rect(ctx, -8, -2, 10, 4, cBody);
          rect(ctx, -13, -2, 6, 4, cAccent);
          rect(ctx, -15, -1, 4, 2, '#ffffff');
        } else {
          rect(ctx, -7, -6, 14, 12, '#0f172a');
          rect(ctx, -6, -5, 12, 10, cBody);
          rect(ctx, -5, -3, 10, 4, '#ffffff');
          ctx.globalAlpha = 0.55;
          rect(ctx, -5, -3, 10, 4, cBody);
          ctx.globalAlpha = 1;
          // Dorsal spine & belly ridge
          rect(ctx, -3, -8, 6, 3, cAccent);
          rect(ctx, -1, -9, 3, 2, '#ffffff');
          rect(ctx, -4, 4, 8, 2, cAccent);
        }
      } finally {
        ctx.restore();
      }
    }

    const head = segs[0] || { x: m.x, y: m.y };
    const headAng = m.angle;
    ctx.save();
    try {
      ctx.translate(Math.round(head.x), Math.round(head.y));
      ctx.rotate(headAng);
      if (Math.cos(headAng) < 0) ctx.scale(1, -1);

      ctx.fillStyle = cBody;
      ctx.globalAlpha = 0.34;
      ctx.beginPath();
      ctx.arc(1, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      rect(ctx, -9, -8, 5, 4, cAccent);
      rect(ctx, -11, -9, 3, 2, '#ffffff');
      rect(ctx, -8, -6, 7, 12, '#0f172a');
      rect(ctx, -5, -6, 15, 12, '#0f172a');
      rect(ctx, -4, -5, 14, 10, cBody);
      rect(ctx, -2, -4, 11, 4, '#f8fafc');
      ctx.globalAlpha = 0.45;
      rect(ctx, -2, -4, 11, 4, cBody);
      ctx.globalAlpha = 1;
      rect(ctx, 8, -4, 5, 8, cBody);
      rect(ctx, 10, -2, 3, 4, '#ffffff');
      rect(ctx, 2, -4, 4, 3, '#1e1b4b');
      rect(ctx, 3, -3, 2, 2, cAccent);
      rect(ctx, 4, -3, 1, 1, '#ffffff');
      const wag = Math.round(Math.sin(now / 90) * 1.5);
      rect(ctx, 9, 4, 5, 2, cAccent);
      rect(ctx, 12, 5 + wag, 4, 1, '#ffffff');
    } finally {
      ctx.restore();
    }
    return;
  }

  // ---- 2. TERRAPRISMA (Iridescent Rainbow / Themed Floating Prism Sword!) ----
  if (m.kind === 'terraprisma') {
    const hueIdx = Math.floor(now / 65 + m.hueOffset * 6) % RAINBOW_COLORS.length;
    const hasCustom = Boolean(m.colorA && m.colorB);
    const c1 = hasCustom
      ? Math.floor(now / 90) % 2 === 0
        ? m.colorA!
        : m.colorB!
      : RAINBOW_COLORS[hueIdx];
    const c2 = hasCustom
      ? Math.floor(now / 90) % 2 === 0
        ? m.colorB!
        : m.colorA!
      : RAINBOW_COLORS[(hueIdx + 2) % RAINBOW_COLORS.length];

    if (m.trail.length > 1) {
      for (let i = 0; i < m.trail.length - 1; i++) {
        const p1 = m.trail[i];
        const p2 = m.trail[i + 1];
        const ratio = (i + 1) / m.trail.length;
        const tc = hasCustom
          ? i % 2 === 0
            ? m.colorA!
            : m.colorB!
          : RAINBOW_COLORS[(hueIdx + i) % RAINBOW_COLORS.length];
        ctx.strokeStyle = tc;
        ctx.globalAlpha = ratio * 0.72;
        ctx.lineWidth = 2.5 + ratio * 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = ratio * 0.85;
        ctx.lineWidth = 1.2 + ratio * 3;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
    ctx.translate(Math.round(m.x), Math.round(m.y));
    ctx.rotate(m.angle);

    ctx.fillStyle = c1;
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.ellipse(2, 0, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    rect(ctx, -14, -2, 5, 4, c2);
    rect(ctx, -9, -7, 3, 14, c1);
    rect(ctx, -8, -5, 2, 10, '#ffffff');
    rect(ctx, -6, -3, 19, 6, c1);
    rect(ctx, -5, -2, 19, 4, c2);
    rect(ctx, -3, -1, 18, 2, '#ffffff');
    rect(ctx, 13, -2, 5, 4, c1);
    rect(ctx, 16, -1, 4, 2, '#ffffff');

    return;
  }

  // ---- Generic motion trail for remaining minions ----
  if (m.trail.length > 1 && (m.kind === 'bat' || m.kind === 'blade' || m.kind === 'foxfire')) {
    const trailCol =
      m.colorA || (m.kind === 'bat' ? '#e11d48' : m.kind === 'blade' ? '#22d3ee' : '#818cf8');
    for (let i = 0; i < m.trail.length - 1; i++) {
      const a = m.trail[i];
      const b = m.trail[i + 1];
      const ratio = (i + 1) / m.trail.length;
      ctx.strokeStyle = trailCol;
      ctx.globalAlpha = ratio * 0.55;
      ctx.lineWidth = 2 + ratio * 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  ctx.translate(Math.round(m.x), Math.round(m.y));
  const facingLeft = m.vx < -10 || (Math.abs(m.vx) <= 10 && Math.cos(m.angle) < 0);

  // ---- 3. FINCH (Cute flapping pixel bird / bee / owl / jay) ----
  if (m.kind === 'finch') {
    const cMain = m.colorA || '#fde047';
    const cBelly = m.colorB || '#fef9c3';
    if (facingLeft) ctx.scale(-1, 1);
    const flap = Math.floor(now / 95 + m.hueOffset * 10) % 2 === 0;
    rect(ctx, -9, -1, 4, 3, cMain);
    rect(ctx, -6, -4, 11, 8, '#1e1b4b');
    rect(ctx, -5, -3, 9, 6, cMain);
    rect(ctx, -4, 0, 7, 3, cBelly);
    rect(ctx, -3, flap ? -7 : -1, 5, 4, cMain);
    rect(ctx, -2, flap ? -6 : 0, 3, 2, cBelly);
    rect(ctx, 1, -6, 3, 2, cMain);
    rect(ctx, 1, -2, 2, 2, '#0f172a');
    rect(ctx, 1, -2, 1, 1, '#ffffff');
    rect(ctx, 0, 0, 2, 1, '#fda4af');
    rect(ctx, 4, -1, 3, 2, '#f97316');

    // ---- 4. FLUFF SLIME (Bouncy furry-eared jelly / pup / frost bunny) ----
  } else if (m.kind === 'slime') {
    const cMain = m.colorA || '#38bdf8';
    const cHi = m.colorB || '#7dd3fc';
    const squash = Math.sin(now / 120 + m.hueOffset * 8) * 1.4;
    const sw = Math.round(14 + squash);
    const sh = Math.round(11 - squash * 0.7);
    const hw = Math.round(sw / 2);
    rect(ctx, -hw + 1, -sh - 2, 4, 4, cMain);
    rect(ctx, -hw + 2, -sh - 1, 2, 2, '#fbcfe8');
    rect(ctx, hw - 5, -sh - 2, 4, 4, cMain);
    rect(ctx, hw - 4, -sh - 1, 2, 2, '#fbcfe8');
    rect(ctx, -hw - 1, -sh + 1, sw + 2, sh + 1, '#0f172a');
    rect(ctx, -hw, -sh + 2, sw, sh - 1, cMain);
    rect(ctx, -hw + 1, -sh + 3, sw - 2, Math.max(2, sh - 5), cHi);
    rect(ctx, -hw + 2, -sh + 3, 3, 2, '#ffffff');
    rect(ctx, -4, -sh + 6, 2, 3, '#0f172a');
    rect(ctx, -4, -sh + 6, 1, 1, '#ffffff');
    rect(ctx, 2, -sh + 6, 2, 3, '#0f172a');
    rect(ctx, 2, -sh + 6, 1, 1, '#ffffff');
    rect(ctx, -6, -sh + 8, 2, 1, '#f472b6');
    rect(ctx, 4, -sh + 8, 2, 1, '#f472b6');

    // ---- 5. NIGHT BAT (Sanguine-style bat / raven / star moth) ----
  } else if (m.kind === 'bat') {
    const cWing = m.colorA || '#e11d48';
    const cBody = m.colorB || '#6b21a8';
    const wingUp = Math.floor(now / 85 + m.hueOffset * 9) % 2 === 0;
    ctx.fillStyle = cWing;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    const wy = wingUp ? -7 : -1;
    rect(ctx, -13, wy, 9, 5, '#1e1b4b');
    rect(ctx, -12, wy + 1, 7, 3, cWing);
    rect(ctx, 4, wy, 9, 5, '#1e1b4b');
    rect(ctx, 5, wy + 1, 7, 3, cWing);
    rect(ctx, -4, -6, 3, 3, '#1e1b4b');
    rect(ctx, 1, -6, 3, 3, '#1e1b4b');
    rect(ctx, -5, -4, 10, 9, '#0f172a');
    rect(ctx, -4, -3, 8, 7, cBody);
    rect(ctx, -3, -1, 2, 2, '#fde047');
    rect(ctx, 1, -1, 2, 2, '#fde047');
    rect(ctx, -2, 2, 1, 2, '#ffffff');
    rect(ctx, 1, 2, 1, 2, '#ffffff');

    // ---- 6. SPIRIT BLADE (Hovering spectral blade / kunai / chakram) ----
  } else if (m.kind === 'blade') {
    const cOuter = m.colorA || '#06b6d4';
    const cCore = m.colorB || '#ecfeff';
    ctx.rotate(m.angle);
    ctx.fillStyle = cOuter;
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.ellipse(2, 0, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    rect(ctx, -11, -2, 4, 4, cOuter);
    rect(ctx, -7, -5, 2, 10, cCore);
    rect(ctx, -5, -2, 15, 4, cOuter);
    rect(ctx, -4, -1, 15, 2, cCore);
    rect(ctx, 10, -1, 4, 2, '#ffffff');

    // ---- 7. FOXFIRE WISP (Floating kitsune spirit lantern / cloud cat / turret) ----
  } else if (m.kind === 'foxfire') {
    const cOuter = m.colorA || '#6366f1';
    const cInner = m.colorB || '#a5b4fc';
    const bob = Math.sin(now / 110 + m.hueOffset * 7) * 1.5;
    ctx.translate(0, Math.round(bob));
    const flick = Math.floor(now / 70) % 2 === 0;
    ctx.fillStyle = cOuter;
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    rect(ctx, -3, -10 - (flick ? 1 : 0), 6, 4, cOuter);
    rect(ctx, -1, -12 - (flick ? 1 : 0), 2, 3, cInner);
    rect(ctx, -6, -6, 3, 4, cOuter);
    rect(ctx, 3, -6, 3, 4, cOuter);
    rect(ctx, -6, -4, 12, 10, cOuter);
    rect(ctx, -5, -3, 10, 8, cInner);
    rect(ctx, -3, -1, 6, 4, '#ffffff');
    rect(ctx, -3, 0, 2, 2, '#1e1b4b');
    rect(ctx, 1, 0, 2, 2, '#1e1b4b');
  }
  } finally {
    ctx.restore();
  }
}
