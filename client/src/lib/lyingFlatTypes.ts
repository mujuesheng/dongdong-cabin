/**
 * Core types, progression tables, building catalogs, and persistent meta-shop
 * for 《躺平发育：福瑞猛鬼宿舍》 (Lying Flat: Furry Haunted Dormitory).
 *
 * Zero external dependencies — pure strongly-typed TypeScript definitions.
 */

// ---------------------------------------------------------------------------
// 1. Building Kinds & Tile Types
// ---------------------------------------------------------------------------

export type BuildingKind =
  | 'turret'
  | 'console'
  | 'repair'
  | 'atm'
  | 'thorns'
  | 'fridge'
  | 'mine'
  | 'shield'
  | 'iceTower'
  | 'lightningTower'
  | 'spellAltar'
  | 'honeyMortar'
  | 'flameDragon'
  | 'sakuraBlade'
  | 'koiBell';

export type SpecialBuildingKind = Exclude<BuildingKind, 'turret' | 'console'>;

export type DormTileType =
  | 'void'
  | 'wall'
  | 'hallway'
  | 'fountain'
  | 'floor'
  | 'bed'
  | 'door';

export type DoorSide = 'top' | 'bottom' | 'left' | 'right';

export type FurrySpecies = 'fox' | 'corgi' | 'cat' | 'bunny' | 'wolf' | 'shiba';

export type LyingFlatMode = 'classic' | 'endless' | 'hunter';

export type ProjectileStyle =
  | 'broom'
  | 'pebble'
  | 'harpoon'
  | 'bubble'
  | 'laser'
  | 'hydro'
  | 'ion'
  | 'starPulse'
  | 'prism'
  | 'zenith'
  | 'frost'
  | 'lightning'
  | 'talisman'
  | 'honey'
  | 'flameCone'
  | 'sakuraBlade'
  | 'sonicRing';

// ---------------------------------------------------------------------------
// 2. Bed Levels (Lv.1 -> Lv.12, exact exponential Gold/sec, Power from Lv.7+)
// ---------------------------------------------------------------------------

export interface BedLevelSpec {
  readonly level: number;
  readonly name: string;
  readonly emoji: string;
  readonly goldPerSec: number;
  /** Gold required to upgrade INTO this level (0 for Lv.1). */
  readonly costGold: number;
  /** Power required to upgrade INTO this level (0 for Lv.1..6, >0 for Lv.7+). */
  readonly costPower: number;
  /** Visual wood/frame color for canvas rendering. */
  readonly frameColor: string;
  /** Visual blanket/sheet accent color for canvas rendering. */
  readonly blanketColor: string;
}

export const BED_LEVELS: readonly BedLevelSpec[] = [
  {
    level: 1,
    name: '草席小床',
    emoji: '◆',
    goldPerSec: 1,
    costGold: 0,
    costPower: 0,
    frameColor: '#8D6E63',
    blanketColor: '#C5E1A5',
  },
  {
    level: 2,
    name: '原木软床',
    emoji: '◆',
    goldPerSec: 2,
    costGold: 25,
    costPower: 0,
    frameColor: '#A1683A',
    blanketColor: '#90CAF9',
  },
  {
    level: 3,
    name: '绒毛云床',
    emoji: '◆',
    goldPerSec: 4,
    costGold: 50,
    costPower: 0,
    frameColor: '#B0BEC5',
    blanketColor: '#E1F5FE',
  },
  {
    level: 4,
    name: '樱花木床',
    emoji: '◆',
    goldPerSec: 8,
    costGold: 100,
    costPower: 0,
    frameColor: '#D48C9C',
    blanketColor: '#F8BBD0',
  },
  {
    level: 5,
    name: '鹅绒暖床',
    emoji: '◆',
    goldPerSec: 16,
    costGold: 200,
    costPower: 0,
    frameColor: '#C88D55',
    blanketColor: '#FFE0B2',
  },
  {
    level: 6,
    name: '星空悬浮床',
    emoji: '◆',
    goldPerSec: 32,
    costGold: 400,
    costPower: 0,
    frameColor: '#4A4E8A',
    blanketColor: '#7E57C2',
  },
  {
    level: 7,
    name: '黄金王座床',
    emoji: '◆',
    goldPerSec: 64,
    costGold: 800,
    costPower: 16,
    frameColor: '#D4A017',
    blanketColor: '#FFE066',
  },
  {
    level: 8,
    name: '秘银星床',
    emoji: '◆',
    goldPerSec: 128,
    costGold: 1600,
    costPower: 32,
    frameColor: '#7EA8BE',
    blanketColor: '#B8F2E6',
  },
  {
    level: 9,
    name: '霓虹梦境床',
    emoji: '◆',
    goldPerSec: 256,
    costGold: 3200,
    costPower: 64,
    frameColor: '#3A86FF',
    blanketColor: '#FF006E',
  },
  {
    level: 10,
    name: '量子休眠舱',
    emoji: '◆',
    goldPerSec: 512,
    costGold: 6400,
    costPower: 128,
    frameColor: '#00B4D8',
    blanketColor: '#90E0EF',
  },
  {
    level: 11,
    name: '星辉暖绒床',
    emoji: '◆',
    goldPerSec: 1024,
    costGold: 12800,
    costPower: 256,
    frameColor: '#F6BD60',
    blanketColor: '#FFF3B0',
  },
  {
    level: 12,
    name: '永恒穹顶圣床',
    emoji: '◆',
    goldPerSec: 2048,
    costGold: 25600,
    costPower: 512,
    frameColor: '#A855F7',
    blanketColor: '#FDE047',
  },
] as const;

export const MAX_BED_LEVEL = BED_LEVELS.length;

// ---------------------------------------------------------------------------
// 3. Door Levels (Lv.1 -> Lv.12, Power required from Lv.5 钢门+)
// ---------------------------------------------------------------------------

export interface DoorLevelSpec {
  readonly level: number;
  readonly name: string;
  readonly maxHp: number;
  /** Gold required to upgrade INTO this level (0 for Lv.1). */
  readonly costGold: number;
  /** Power required to upgrade INTO this level (0 for Lv.1..4, >0 for Lv.5+). */
  readonly costPower: number;
  /** Visual palette tuple: [base, trim, glow]. */
  readonly palette: readonly [string, string, string];
}

export const DOOR_LEVELS: readonly DoorLevelSpec[] = [
  {
    level: 1,
    name: '木门',
    maxHp: 120,
    costGold: 0,
    costPower: 0,
    palette: ['#8B5A2B', '#C48A47', '#E6B980'],
  },
  {
    level: 2,
    name: '加固木门',
    maxHp: 260,
    costGold: 16,
    costPower: 0,
    palette: ['#754720', '#B87A3C', '#DFAA6E'],
  },
  {
    level: 3,
    name: '铁门',
    maxHp: 560,
    costGold: 32,
    costPower: 0,
    palette: ['#5A6573', '#8D99AE', '#C4D0E0'],
  },
  {
    level: 4,
    name: '强化铁门',
    maxHp: 1200,
    costGold: 64,
    costPower: 0,
    palette: ['#455261', '#7A8CA3', '#B4C7DE'],
  },
  {
    level: 5,
    name: '钢门',
    maxHp: 2400,
    costGold: 128,
    costPower: 8,
    palette: ['#394D63', '#6E93B5', '#A7D0F2'],
  },
  {
    level: 6,
    name: '钛合金门',
    maxHp: 4800,
    costGold: 256,
    costPower: 16,
    palette: ['#3C5270', '#7BA8D6', '#BCE4FF'],
  },
  {
    level: 7,
    name: '振金重门',
    maxHp: 9600,
    costGold: 512,
    costPower: 32,
    palette: ['#4E357A', '#8E63D4', '#CFA8FF'],
  },
  {
    level: 8,
    name: '秘银符文门',
    maxHp: 19500,
    costGold: 1024,
    costPower: 64,
    palette: ['#24596B', '#4FB8C9', '#8FF4FF'],
  },
  {
    level: 9,
    name: '晶能结界门',
    maxHp: 38000,
    costGold: 2048,
    costPower: 128,
    palette: ['#1D4E89', '#38A3FF', '#99D6FF'],
  },
  {
    level: 10,
    name: '圣光壁垒门',
    maxHp: 74000,
    costGold: 4096,
    costPower: 256,
    palette: ['#8C6114', '#F5C542', '#FFF0A8'],
  },
  {
    level: 11,
    name: '神谕星辉门',
    maxHp: 145000,
    costGold: 8192,
    costPower: 512,
    palette: ['#6E295E', '#E356B4', '#FFA8E3'],
  },
  {
    level: 12,
    name: '苍穹圣盾门',
    maxHp: 280000,
    costGold: 16384,
    costPower: 1024,
    palette: ['#2D1B69', '#A86BFF', '#FFE787'],
  },
] as const;

export const MAX_DOOR_LEVEL = DOOR_LEVELS.length;

// ---------------------------------------------------------------------------
// 4. Turret Levels (Lv.1 -> Lv.10, Power required from Lv.5+)
// ---------------------------------------------------------------------------

export interface TurretLevelSpec {
  readonly level: number;
  readonly name: string;
  readonly emoji: string;
  readonly damage: number;
  readonly dps: number;
  /** Effective attack range in map tiles (3.6 -> 5.6). */
  readonly rangeTiles: number;
  /** Milliseconds between shots. */
  readonly fireCooldownMs: number;
  /** Gold to build (Lv.1) or upgrade INTO this level (Lv.2+). */
  readonly costGold: number;
  /** Power to upgrade INTO this level (0 for Lv.1..4, >0 for Lv.5+). */
  readonly costPower: number;
  readonly projectileStyle: ProjectileStyle;
  readonly projectileSpeed: number;
  readonly color: string;
  readonly glowColor: string;
}

export const TURRET_LEVELS: readonly TurretLevelSpec[] = [
  {
    level: 1,
    name: '绒爪松果炮',
    emoji: '◆',
    damage: 6,
    dps: 6.3,
    rangeTiles: 3.6,
    fireCooldownMs: 950,
    costGold: 8,
    costPower: 0,
    projectileStyle: 'broom',
    projectileSpeed: 340,
    color: '#D4A373',
    glowColor: '#FAEDCD',
  },
  {
    level: 2,
    name: '柴犬骨叉弩',
    emoji: '◆',
    damage: 12,
    dps: 13.3,
    rangeTiles: 3.8,
    fireCooldownMs: 900,
    costGold: 16,
    costPower: 0,
    projectileStyle: 'pebble',
    projectileSpeed: 380,
    color: '#D97706',
    glowColor: '#FEF3C7',
  },
  {
    level: 3,
    name: '猫爪鱼干炮',
    emoji: '◆',
    damage: 24,
    dps: 27.9,
    rangeTiles: 4.0,
    fireCooldownMs: 860,
    costGold: 32,
    costPower: 0,
    projectileStyle: 'harpoon',
    projectileSpeed: 420,
    color: '#3B82F6',
    glowColor: '#BAE6FD',
  },
  {
    level: 4,
    name: '水獭泡泡机',
    emoji: '◆',
    damage: 44,
    dps: 55.0,
    rangeTiles: 4.2,
    fireCooldownMs: 800,
    costGold: 64,
    costPower: 0,
    projectileStyle: 'bubble',
    projectileSpeed: 440,
    color: '#64DFDF',
    glowColor: '#C8F9F9',
  },
  {
    level: 5,
    name: '狐火射线塔',
    emoji: '◆',
    damage: 85,
    dps: 114.9,
    rangeTiles: 4.4,
    fireCooldownMs: 740,
    costGold: 128,
    costPower: 8,
    projectileStyle: 'laser',
    projectileSpeed: 540,
    color: '#FF4D6D',
    glowColor: '#FFB3C1',
  },
  {
    level: 6,
    name: '河狸水压炮',
    emoji: '◆',
    damage: 165,
    dps: 242.6,
    rangeTiles: 4.6,
    fireCooldownMs: 680,
    costGold: 256,
    costPower: 16,
    projectileStyle: 'hydro',
    projectileSpeed: 560,
    color: '#0096C7',
    glowColor: '#90E0EF',
  },
  {
    level: 7,
    name: '雷猫轨道炮',
    emoji: '◆',
    damage: 320,
    dps: 516.1,
    rangeTiles: 4.9,
    fireCooldownMs: 620,
    costGold: 512,
    costPower: 32,
    projectileStyle: 'ion',
    projectileSpeed: 620,
    color: '#4CC9F0',
    glowColor: '#BDF0FF',
  },
  {
    level: 8,
    name: '银狼月脉冲',
    emoji: '◆',
    damage: 640,
    dps: 1142.9,
    rangeTiles: 5.1,
    fireCooldownMs: 560,
    costGold: 1024,
    costPower: 64,
    projectileStyle: 'starPulse',
    projectileSpeed: 660,
    color: '#9D4EDD',
    glowColor: '#E0AAFF',
  },
  {
    level: 9,
    name: '虹羽棱镜塔',
    emoji: '◆',
    damage: 1280,
    dps: 2560.0,
    rangeTiles: 5.3,
    fireCooldownMs: 500,
    costGold: 2048,
    costPower: 128,
    projectileStyle: 'prism',
    projectileSpeed: 700,
    color: '#FF70A6',
    glowColor: '#FFE57F',
  },
  {
    level: 10,
    name: '九尾星穹炮',
    emoji: '◆',
    damage: 2600,
    dps: 5909.1,
    rangeTiles: 5.6,
    fireCooldownMs: 440,
    costGold: 4096,
    costPower: 256,
    projectileStyle: 'zenith',
    projectileSpeed: 760,
    color: '#FFD166',
    glowColor: '#FFF8D6',
  },
] as const;

export const MAX_TURRET_LEVEL = TURRET_LEVELS.length;

// ---------------------------------------------------------------------------
// 5. Game Console / Power Generator Levels (Lv.1 -> Lv.6)
// ---------------------------------------------------------------------------

export interface ConsoleLevelSpec {
  readonly level: number;
  readonly name: string;
  readonly emoji: string;
  readonly powerPerSec: number;
  /** Gold to build (Lv.1) or upgrade INTO this level (Lv.2+). */
  readonly costGold: number;
  /** Power to upgrade INTO this level. */
  readonly costPower: number;
  readonly color: string;
  readonly glowColor: string;
}

export const CONSOLE_LEVELS: readonly ConsoleLevelSpec[] = [
  {
    level: 1,
    name: '仓鼠跑轮',
    emoji: '◆',
    powerPerSec: 1,
    costGold: 128,
    costPower: 0,
    color: '#F59E0B',
    glowColor: '#FEF08A',
  },
  {
    level: 2,
    name: '红白机',
    emoji: '◆',
    powerPerSec: 2,
    costGold: 256,
    costPower: 0,
    color: '#EF4444',
    glowColor: '#FCA5A5',
  },
  {
    level: 3,
    name: '复古街机',
    emoji: '◆',
    powerPerSec: 4,
    costGold: 512,
    costPower: 16,
    color: '#8B5CF6',
    glowColor: '#C4B5FD',
  },
  {
    level: 4,
    name: '电竞主机',
    emoji: '◆',
    powerPerSec: 8,
    costGold: 1024,
    costPower: 48,
    color: '#06B6D4',
    glowColor: '#67E8F9',
  },
  {
    level: 5,
    name: '量子超算',
    emoji: '◆',
    powerPerSec: 16,
    costGold: 2048,
    costPower: 128,
    color: '#10B981',
    glowColor: '#6EE7B7',
  },
  {
    level: 6,
    name: '聚变反应堆',
    emoji: '◆',
    powerPerSec: 32,
    costGold: 4096,
    costPower: 256,
    color: '#F59E0B',
    glowColor: '#FDE68A',
  },
] as const;

export const MAX_CONSOLE_LEVEL = CONSOLE_LEVELS.length;

// ---------------------------------------------------------------------------
// 6. Special Buildings Metadata Record
// ---------------------------------------------------------------------------

export type SpecialBuildingCategory = 'economy' | 'defense' | 'offense' | 'support';

export interface SpecialBuildingSpec {
  readonly kind: SpecialBuildingKind;
  readonly name: string;
  readonly emoji: string;
  readonly category: SpecialBuildingCategory;
  readonly shortDesc: string;
  readonly description: string;
  readonly costGold: number;
  readonly costPower: number;
  readonly maxPerRoom: number;
  readonly maxLevel: number;
  readonly upgradeGoldMult: number;
  readonly upgradePowerMult: number;
  readonly accentColor: string;
  readonly glowColor: string;
  /** Optional combat/effect parameters used directly by the simulation engine. */
  readonly rangeTiles?: number;
  readonly cooldownMs?: number;
  readonly damage?: number;
  readonly repairPctPerSec?: number;
  readonly goldPerHit?: number;
  readonly reflectPct?: number;
  readonly reflectFlatDamage?: number;
  readonly atkSlowPct?: number;
  readonly moveSlowPct?: number;
  readonly slowDurationMs?: number;
  readonly shieldTriggerHpRatio?: number;
  readonly shieldDurationMs?: number;
  readonly pctMaxHpDamage?: number;
  readonly knockbackPx?: number;
  readonly tierNames?: readonly string[];
  readonly goldPerSecByLevel?: readonly number[];
}

export const SPECIAL_BUILDINGS: Readonly<Record<SpecialBuildingKind, SpecialBuildingSpec>> = {
  repair: {
    kind: 'repair',
    name: '浣熊维修台',
    emoji: '◆',
    category: 'defense',
    shortDesc: '自动修门 +2%/s',
    description: '机械师小浣熊持续向房门发射绿光修复射线，每秒自动恢复房门 2% 最大生命值，可叠加建造。',
    costGold: 64,
    costPower: 0,
    maxPerRoom: 4,
    maxLevel: 3,
    upgradeGoldMult: 2,
    upgradePowerMult: 2,
    accentColor: '#34D399',
    glowColor: '#A7F3D0',
    repairPctPerSec: 0.02,
  },
  atm: {
    kind: 'atm',
    name: '招财猫金库',
    emoji: '◆',
    category: 'economy',
    shortDesc: '炮台命中额外+金币',
    description: '招财橘猫举爪生财！室内炮台每次击中猛鬼额外获得金币收益，等级越高单次掉落越丰厚。',
    costGold: 128,
    costPower: 8,
    maxPerRoom: 2,
    maxLevel: 3,
    upgradeGoldMult: 2.2,
    upgradePowerMult: 2,
    accentColor: '#FBBF24',
    glowColor: '#FEF08A',
    goldPerHit: 4,
  },
  thorns: {
    kind: 'thorns',
    name: '刺猬反伤桩',
    emoji: '◆',
    category: 'defense',
    shortDesc: '挠门反弹伤害',
    description: '毛绒刺猬晶刺护门！猛鬼挠门时触发强力反伤，按猛鬼攻击力与基础反伤弹回伤害。',
    costGold: 96,
    costPower: 4,
    maxPerRoom: 3,
    maxLevel: 3,
    upgradeGoldMult: 2,
    upgradePowerMult: 2,
    accentColor: '#A3E635',
    glowColor: '#D9F99D',
    reflectPct: 0.35,
    reflectFlatDamage: 18,
  },
  fridge: {
    kind: 'fridge',
    name: '企鹅制冷柜',
    emoji: '◆',
    category: 'support',
    shortDesc: '降猛鬼攻速 20%',
    description: '小企鹅冷气雪柜散发刺骨寒雾光环，降低攻击本房间猛鬼 20% 攻击速度。',
    costGold: 256,
    costPower: 16,
    maxPerRoom: 2,
    maxLevel: 2,
    upgradeGoldMult: 2.2,
    upgradePowerMult: 2,
    accentColor: '#38BDF8',
    glowColor: '#BAE6FD',
    rangeTiles: 5.2,
    atkSlowPct: 0.2,
  },
  mine: {
    kind: 'mine',
    name: '鼹鼠矿车',
    emoji: '◆',
    category: 'economy',
    shortDesc: '铜/银/金矿被动产金',
    description: '勤劳小鼹鼠全自动采掘矿脉被动产出金币，可依次升级为铜矿、银矿、金矿。',
    costGold: 192,
    costPower: 8,
    maxPerRoom: 4,
    maxLevel: 3,
    upgradeGoldMult: 2.5,
    upgradePowerMult: 2.5,
    accentColor: '#F59E0B',
    glowColor: '#FDE68A',
    tierNames: ['铜矿机', '银矿机', '金矿机'],
    goldPerSecByLevel: [8, 32, 128],
  },
  shield: {
    kind: 'shield',
    name: '玄龟星盾仪',
    emoji: '◆',
    category: 'defense',
    shortDesc: '血量<30%触发3秒无敌',
    description: '房门生命低于 30% 时自动展开 3 秒无敌能量罩，冷却时间 35 秒。',
    costGold: 320,
    costPower: 32,
    maxPerRoom: 1,
    maxLevel: 1,
    upgradeGoldMult: 1,
    upgradePowerMult: 1,
    accentColor: '#60A5FA',
    glowColor: '#DBEAFE',
    shieldTriggerHpRatio: 0.3,
    shieldDurationMs: 3000,
    cooldownMs: 35000,
  },
  iceTower: {
    kind: 'iceTower',
    name: '霜狐冰晶塔',
    emoji: '◆',
    category: 'offense',
    shortDesc: '雪晶减速猛鬼 35%',
    description: '旋转的霜狐面具晶塔，发射六角雪花冰晶造成伤害并令猛鬼减速 35%，持续 2.4 秒。',
    costGold: 256,
    costPower: 24,
    maxPerRoom: 3,
    maxLevel: 4,
    upgradeGoldMult: 2,
    upgradePowerMult: 2,
    accentColor: '#22D3EE',
    glowColor: '#CFFAFE',
    rangeTiles: 4.8,
    cooldownMs: 1100,
    damage: 42,
    moveSlowPct: 0.35,
    slowDurationMs: 2400,
  },
  lightningTower: {
    kind: 'lightningTower',
    name: '猫耳电弧塔',
    emoji: '◆',
    category: 'offense',
    shortDesc: '高频高压单体雷弧',
    description: '双猫耳铜制线圈释放超高频高压雷电，精准压制猛鬼血线并联动招财猫金库狂刷金币。',
    costGold: 512,
    costPower: 64,
    maxPerRoom: 3,
    maxLevel: 4,
    upgradeGoldMult: 2.1,
    upgradePowerMult: 2,
    accentColor: '#818CF8',
    glowColor: '#E0E7FF',
    rangeTiles: 5.0,
    cooldownMs: 420,
    damage: 115,
  },
  spellAltar: {
    kind: 'spellAltar',
    name: '灵狐镇魂灯',
    emoji: '◆',
    category: 'offense',
    shortDesc: '狐火符印击退+%伤',
    description: '悬空旋转的灵狐灯坛，每隔 8 秒发射镇魂符印击退猛鬼并附带 4.5% 最大生命真伤。',
    costGold: 768,
    costPower: 96,
    maxPerRoom: 2,
    maxLevel: 3,
    upgradeGoldMult: 2.2,
    upgradePowerMult: 2.2,
    accentColor: '#F43F5E',
    glowColor: '#FECDD3',
    rangeTiles: 5.6,
    cooldownMs: 8000,
    damage: 180,
    pctMaxHpDamage: 0.045,
    knockbackPx: 54,
  },
  honeyMortar: {
    kind: 'honeyMortar',
    name: '熊熊蜂蜜炮',
    emoji: '◆',
    category: 'offense',
    shortDesc: '黏蜜减速 45% + 溅射',
    description: '棕熊蜂蜜陶罐炮台，抛射金黄蜂蜜团黏住猛鬼双脚，大幅减速 3.2 秒并溅射甜蜜火花。',
    costGold: 160,
    costPower: 8,
    maxPerRoom: 3,
    maxLevel: 4,
    upgradeGoldMult: 2,
    upgradePowerMult: 2,
    accentColor: '#F59E0B',
    glowColor: '#FEF08A',
    rangeTiles: 4.8,
    cooldownMs: 1350,
    damage: 34,
    moveSlowPct: 0.45,
    slowDurationMs: 3200,
  },
  flameDragon: {
    kind: 'flameDragon',
    name: '幼龙喷火炉',
    emoji: '◆',
    category: 'offense',
    shortDesc: '高频龙息烈焰灼烧',
    description: '圆滚滚的幼龙雕像熔炉，持续向门外喷吐多层炽热龙息火球，对近身挠门猛鬼伤害极高。',
    costGold: 320,
    costPower: 24,
    maxPerRoom: 3,
    maxLevel: 4,
    upgradeGoldMult: 2,
    upgradePowerMult: 2,
    accentColor: '#F97316',
    glowColor: '#FDE047',
    rangeTiles: 4.2,
    cooldownMs: 520,
    damage: 78,
  },
  sakuraBlade: {
    kind: 'sakuraBlade',
    name: '樱狼飞刃塔',
    emoji: '◆',
    category: 'offense',
    shortDesc: '樱花新月飞刃连斩',
    description: '高速旋转的四叶樱花风车塔，挥出渐窄绯樱新月光刃切割走廊猛鬼，射程远且手感凌厉。',
    costGold: 448,
    costPower: 40,
    maxPerRoom: 3,
    maxLevel: 4,
    upgradeGoldMult: 2.1,
    upgradePowerMult: 2,
    accentColor: '#F472B6',
    glowColor: '#FBCFE8',
    rangeTiles: 5.4,
    cooldownMs: 640,
    damage: 135,
  },
  koiBell: {
    kind: 'koiBell',
    name: '锦鲤声波钟',
    emoji: '◆',
    category: 'support',
    shortDesc: '全房炮台攻速+16% & 音波击退',
    description: '红漆鸟居悬吊的锦鲤古钟，既能敲出金色音波震退猛鬼，又令本房间全部炮台射速永久提升 16%（可叠加）。',
    costGold: 384,
    costPower: 32,
    maxPerRoom: 2,
    maxLevel: 3,
    upgradeGoldMult: 2.2,
    upgradePowerMult: 2,
    accentColor: '#EAB308',
    glowColor: '#FEF9C3',
    rangeTiles: 5.0,
    cooldownMs: 2600,
    damage: 95,
    knockbackPx: 26,
  },
};

// ---------------------------------------------------------------------------
// 7. Entities & Simulation State Types
// ---------------------------------------------------------------------------

export interface DormBuilding {
  id: string;
  kind: BuildingKind;
  level: number;
  tx: number;
  ty: number;
  roomId: string;
  fireCdMs: number;
  aimAngle: number;
  recoil: number;
}

export interface DormRoomState {
  id: string;
  name: string;
  bedTx: number;
  bedTy: number;
  doorTx: number;
  doorTy: number;
  doorSide: DoorSide;
  /** Buildable empty floor tiles inside this room (excludes the bed and door tiles). */
  tiles: Array<{ tx: number; ty: number }>;
  ownerId: string | null;
  doorClosed: boolean;
  bedLevel: number;
  doorLevel: number;
  doorHp: number;
  doorMaxHp: number;
  shieldActiveMs: number;
  shieldCdMs: number;
  repairBoostMs: number;
  buildings: DormBuilding[];
  gold: number;
  power: number;
  goldAccum: number;
  powerAccum: number;
  isBreached: boolean;
}

export interface DormOccupant {
  id: string;
  name: string;
  emoji: string;
  species: FurrySpecies;
  furColor: string;
  shirtColor: string;
  isPlayer: boolean;
  x: number;
  y: number;
  targetRoomId: string | null;
  roomId: string | null;
  inBed: boolean;
  alive: boolean;
  isMinion: boolean;
  facing: -1 | 1;
  animPhase: number;
  aiThinkMs: number;
}

export type DreamHunterAIState =
  | 'waiting'
  | 'patrol'
  | 'chaseRoom'
  | 'attackDoor'
  | 'retreatHeal';

export interface DreamHunterState {
  x: number;
  y: number;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  speed: number;
  atkDamage: number;
  atkCdMs: number;
  atkIntervalMs: number;
  state: DreamHunterAIState;
  targetRoomId: string | null;
  path: Array<{ tx: number; ty: number }>;
  enragedMs: number;
  shockCdMs: number;
  shockAnimMs: number;
  slowMs: number;
  slowPct?: number;
  iceSlowMs?: number;
  honeySlowMs?: number;
  hurtFlashMs: number;
  swipeAnimMs: number;
  facing: -1 | 1;
}

export interface LyingFlatProjectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  style: ProjectileStyle;
  color: string;
  glowColor: string;
  radius: number;
  roomId: string;
  sourceKind: BuildingKind;
  slowMs?: number;
  slowPct?: number;
  knockbackPx?: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface LyingFlatPopup {
  id: string;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface LyingFlatParticle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  lifeMs: number;
  maxLifeMs: number;
  gravity?: number;
  shape?: 'circle' | 'square' | 'spark' | 'ring';
}

// ---------------------------------------------------------------------------
// 8. Dream Hunter Scaling Helper
// ---------------------------------------------------------------------------

export interface HunterLevelStats {
  readonly level: number;
  readonly maxHp: number;
  readonly atkDamage: number;
  readonly atkIntervalMs: number;
  readonly speed: number;
  readonly xpToNext: number;
}

/**
 * Computes balanced Dream Hunter combat stats for any level (Lv.1 -> Lv.20+ endless).
 */
export function getHunterLevelStats(level: number): HunterLevelStats {
  const lv = Number.isFinite(level) ? Math.max(1, Math.min(100, Math.floor(level))) : 1;
  const maxHp = Math.min(Number.MAX_SAFE_INTEGER, Math.round(280 * Math.pow(1.82, lv - 1)));
  const atkDamage = Math.min(Number.MAX_SAFE_INTEGER, Math.round(14 * Math.pow(1.72, lv - 1)));
  const atkIntervalMs = Math.max(460, Math.round(1080 - (lv - 1) * 38));
  const speed = Math.min(188, Math.round(92 + (lv - 1) * 6));
  const xpToNext = Math.min(Number.MAX_SAFE_INTEGER, Math.round(90 * Math.pow(1.55, lv - 1)));
  return { level: lv, maxHp, atkDamage, atkIntervalMs, speed, xpToNext };
}

// ---------------------------------------------------------------------------
// 9. Lookup & Upgrade Cost Helpers
// ---------------------------------------------------------------------------

export function getBedSpec(level: number): BedLevelSpec {
  const safe = Number.isFinite(level) ? Math.floor(level) : 1;
  const idx = Math.max(0, Math.min(BED_LEVELS.length - 1, safe - 1));
  return BED_LEVELS[idx];
}

export function getNextBedSpec(currentLevel: number): BedLevelSpec | null {
  const nextIdx = Math.floor(currentLevel);
  return nextIdx >= 0 && nextIdx < BED_LEVELS.length ? BED_LEVELS[nextIdx] : null;
}

export function getDoorSpec(level: number): DoorLevelSpec {
  const safe = Number.isFinite(level) ? Math.floor(level) : 1;
  const idx = Math.max(0, Math.min(DOOR_LEVELS.length - 1, safe - 1));
  return DOOR_LEVELS[idx];
}

export function getNextDoorSpec(currentLevel: number): DoorLevelSpec | null {
  const nextIdx = Math.floor(currentLevel);
  return nextIdx >= 0 && nextIdx < DOOR_LEVELS.length ? DOOR_LEVELS[nextIdx] : null;
}

export function getTurretSpec(level: number): TurretLevelSpec {
  const safe = Number.isFinite(level) ? Math.floor(level) : 1;
  const idx = Math.max(0, Math.min(TURRET_LEVELS.length - 1, safe - 1));
  return TURRET_LEVELS[idx];
}

export function getNextTurretSpec(currentLevel: number): TurretLevelSpec | null {
  const nextIdx = Math.floor(currentLevel);
  return nextIdx >= 0 && nextIdx < TURRET_LEVELS.length ? TURRET_LEVELS[nextIdx] : null;
}

export function getConsoleSpec(level: number): ConsoleLevelSpec {
  const safe = Number.isFinite(level) ? Math.floor(level) : 1;
  const idx = Math.max(0, Math.min(CONSOLE_LEVELS.length - 1, safe - 1));
  return CONSOLE_LEVELS[idx];
}

export function getNextConsoleSpec(currentLevel: number): ConsoleLevelSpec | null {
  const nextIdx = Math.floor(currentLevel);
  return nextIdx >= 0 && nextIdx < CONSOLE_LEVELS.length ? CONSOLE_LEVELS[nextIdx] : null;
}

export function getSpecialUpgradeCost(
  kind: SpecialBuildingKind,
  nextLevel: number
): { gold: number; power: number } | null {
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(SPECIAL_BUILDINGS, kind)) {
    return null;
  }
  if (!Number.isFinite(nextLevel)) return null;
  const lv = Math.floor(nextLevel);
  const spec = SPECIAL_BUILDINGS[kind];
  if (lv < 1 || lv > spec.maxLevel) return null;
  if (lv === 1) {
    return { gold: spec.costGold, power: spec.costPower };
  }
  const exp = lv - 1;
  return {
    gold: Math.round(spec.costGold * Math.pow(spec.upgradeGoldMult, exp)),
    power: Math.round(spec.costPower * Math.pow(spec.upgradePowerMult, exp)),
  };
}

// ---------------------------------------------------------------------------
// 10. Persistent Honey Coin (蜜罐币) Meta-Shop, Dormitory Skins & Save Storage
// ---------------------------------------------------------------------------

export const LYING_FLAT_SAVE_KEY = 'dongdong_lying_flat_v1';

export type DormSkinId = 'default' | 'sakura' | 'cyber' | 'magma';

export interface DormSkinSpec {
  readonly id: DormSkinId;
  readonly name: string;
  readonly emoji: string;
  readonly cost: number;
  readonly tagline: string;
  readonly description: string;
  /** Preview swatch hexes: [door, bedTrim, turret]. */
  readonly previewColors: readonly [string, string, string];
  readonly badgeClass: string;
}

export const DORM_SKINS: readonly DormSkinSpec[] = [
  {
    id: 'default',
    name: '经典原木宿舍',
    emoji: '◆',
    cost: 0,
    tagline: '温馨原木 · 默认外观',
    description: '经典的温馨宿舍原木地板、标准防御房门与炮台涂装，原汁原味的躺平体验。',
    previewColors: ['#C48A47', '#FFE066', '#6C91BF'],
    badgeClass: 'border-slate-500/60 bg-slate-900/80 text-slate-200',
  },
  {
    id: 'sakura',
    name: '樱花御守结界',
    emoji: '◆',
    cost: 60,
    tagline: '落樱结界 · 粉金华彩',
    description: '粉嫩樱花御守房门、绯粉流金炮台与暖樱床饰，宿舍内萦绕柔和落樱光晕。',
    previewColors: ['#F472B6', '#FDE68A', '#FB7185'],
    badgeClass: 'border-pink-400/70 bg-pink-950/60 text-pink-100',
  },
  {
    id: 'cyber',
    name: '赛博霓虹堡垒',
    emoji: '◆',
    cost: 90,
    tagline: '霓虹矩阵 · 全息脉冲',
    description: '青紫赛博能量光门、全息脉冲炮台与霓虹电路光晕，打造未来感十足的防线！',
    previewColors: ['#22D3EE', '#E879F9', '#38BDF8'],
    badgeClass: 'border-cyan-400/70 bg-cyan-950/60 text-cyan-100',
  },
  {
    id: 'magma',
    name: '熔岩魔晶要塞',
    emoji: '◆',
    cost: 120,
    tagline: '黑曜熔金 · 烈焰堡垒',
    description: '黑曜镶金重装熔岩门、赤焰熔晶炮台与炙金床饰，自带炽热熔核威压气场！',
    previewColors: ['#EA580C', '#FACC15', '#EF4444'],
    badgeClass: 'border-orange-400/70 bg-orange-950/60 text-orange-100',
  },
] as const;

const VALID_DORM_SKIN_IDS: ReadonlySet<string> = new Set(DORM_SKINS.map((s) => s.id));

export function isDormSkinId(value: unknown): value is DormSkinId {
  return typeof value === 'string' && VALID_DORM_SKIN_IDS.has(value);
}

export function getDormSkinSpec(id: DormSkinId): DormSkinSpec {
  return DORM_SKINS.find((s) => s.id === id) ?? DORM_SKINS[0];
}

export const FIRST_SHIELD_DURATION_MS: readonly number[] = [0, 2500, 4500, 6500] as const;

export function getFirstShieldDurationMs(level: number): number {
  const safe = Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0;
  const idx = Math.max(0, Math.min(FIRST_SHIELD_DURATION_MS.length - 1, safe));
  return FIRST_SHIELD_DURATION_MS[idx];
}

export type HoneyUpgradeKey =
  | 'startGoldLv'
  | 'doorArmorLv'
  | 'turretHasteLv'
  | 'powerBoostLv'
  | 'startPowerLv'
  | 'firstShieldLv';

export interface LyingFlatShopState {
  honeyCoins: number;
  wins: number;
  bestWave: number;
  startGoldLv: number;
  doorArmorLv: number;
  turretHasteLv: number;
  powerBoostLv: number;
  startPowerLv: number;
  firstShieldLv: number;
  ownedSkins: DormSkinId[];
  equippedSkin: DormSkinId;
}

export type LyingFlatSave = LyingFlatShopState;

export interface HoneyUpgradeSpec {
  readonly key: HoneyUpgradeKey;
  readonly name: string;
  readonly emoji: string;
  readonly description: string;
  readonly maxLevel: number;
  readonly baseCost: number;
  readonly costStep: number;
  readonly bonusPerLevel: number;
}

export const HONEY_SHOP_UPGRADES: readonly HoneyUpgradeSpec[] = [
  {
    key: 'startGoldLv',
    name: '开局零花钱',
    emoji: '◆',
    description: '每级使开局初始金币 +25',
    maxLevel: 8,
    baseCost: 15,
    costStep: 15,
    bonusPerLevel: 25,
  },
  {
    key: 'doorArmorLv',
    name: '加厚门板',
    emoji: '◆',
    description: '每级永久提升房门最大生命 +10%',
    maxLevel: 8,
    baseCost: 20,
    costStep: 20,
    bonusPerLevel: 0.1,
  },
  {
    key: 'turretHasteLv',
    name: '炮台超频',
    emoji: '◆',
    description: '每级永久提升炮台射速 +6%',
    maxLevel: 8,
    baseCost: 25,
    costStep: 25,
    bonusPerLevel: 0.06,
  },
  {
    key: 'powerBoostLv',
    name: '高效发电',
    emoji: '◆',
    description: '每级永久提升游戏机发电速率 +12%',
    maxLevel: 8,
    baseCost: 25,
    costStep: 25,
    bonusPerLevel: 0.12,
  },
  {
    key: 'startPowerLv',
    name: '开局附赠闪电',
    emoji: '◆',
    description: '每级使开局初始电力 +4 电（最高 +20 电，抢先冲钢门/黄金床）',
    maxLevel: 5,
    baseCost: 20,
    costStep: 20,
    bonusPerLevel: 4,
  },
  {
    key: 'firstShieldLv',
    name: '紧急圣盾护门',
    emoji: '◆',
    description: '每局首次门血低于 40% 自动触发无敌圣盾（2.5s / 4.5s / 6.5s）',
    maxLevel: 3,
    baseCost: 35,
    costStep: 35,
    bonusPerLevel: 2,
  },
] as const;

export const DEFAULT_LYING_FLAT_SAVE: Readonly<LyingFlatShopState> = {
  honeyCoins: 30,
  wins: 0,
  bestWave: 0,
  startGoldLv: 0,
  doorArmorLv: 0,
  turretHasteLv: 0,
  powerBoostLv: 0,
  startPowerLv: 0,
  firstShieldLv: 0,
  ownedSkins: ['default'],
  equippedSkin: 'default',
};

export function getHoneyUpgradeCost(spec: HoneyUpgradeSpec, currentLevel: number): number | null {
  if (!Number.isFinite(currentLevel)) return null;
  const lv = Math.max(0, Math.floor(currentLevel));
  if (lv >= spec.maxLevel) return null;
  return spec.baseCost + lv * spec.costStep;
}

function toSafeNonNegInt(value: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.max(0, Math.floor(value));
  return Math.min(max, clamped);
}

function sanitizeOwnedSkins(raw: unknown): DormSkinId[] {
  const result: DormSkinId[] = ['default'];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (isDormSkinId(item) && !result.includes(item)) {
        result.push(item);
      }
    }
  }
  return result;
}

function cloneDefaultSave(): LyingFlatShopState {
  return {
    ...DEFAULT_LYING_FLAT_SAVE,
    ownedSkins: [...DEFAULT_LYING_FLAT_SAVE.ownedSkins],
  };
}

export function loadLyingFlatSave(): LyingFlatShopState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return cloneDefaultSave();
    }
    const raw = window.localStorage.getItem(LYING_FLAT_SAVE_KEY);
    if (!raw) return cloneDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return cloneDefaultSave();
    }
    const obj = parsed as Record<string, unknown>;
    const ownedSkins = sanitizeOwnedSkins(obj.ownedSkins);
    const equippedSkin: DormSkinId =
      isDormSkinId(obj.equippedSkin) && ownedSkins.includes(obj.equippedSkin)
        ? obj.equippedSkin
        : 'default';

    return {
      honeyCoins: toSafeNonNegInt(obj.honeyCoins, DEFAULT_LYING_FLAT_SAVE.honeyCoins, 999_999_999),
      wins: toSafeNonNegInt(obj.wins, DEFAULT_LYING_FLAT_SAVE.wins, Number.MAX_SAFE_INTEGER),
      bestWave: toSafeNonNegInt(obj.bestWave, DEFAULT_LYING_FLAT_SAVE.bestWave, Number.MAX_SAFE_INTEGER),
      startGoldLv: toSafeNonNegInt(obj.startGoldLv, 0, 8),
      doorArmorLv: toSafeNonNegInt(obj.doorArmorLv, 0, 8),
      turretHasteLv: toSafeNonNegInt(obj.turretHasteLv, 0, 8),
      powerBoostLv: toSafeNonNegInt(obj.powerBoostLv, 0, 8),
      startPowerLv: toSafeNonNegInt(obj.startPowerLv, 0, 5),
      firstShieldLv: toSafeNonNegInt(obj.firstShieldLv, 0, 3),
      ownedSkins,
      equippedSkin,
    };
  } catch {
    return cloneDefaultSave();
  }
}

export function saveLyingFlatSave(state: LyingFlatShopState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const ownedSkins = sanitizeOwnedSkins(state.ownedSkins);
    const equippedSkin: DormSkinId =
      isDormSkinId(state.equippedSkin) && ownedSkins.includes(state.equippedSkin)
        ? state.equippedSkin
        : 'default';
    const sanitized: LyingFlatShopState = {
      honeyCoins: toSafeNonNegInt(state.honeyCoins, 0, 999_999_999),
      wins: toSafeNonNegInt(state.wins, 0, Number.MAX_SAFE_INTEGER),
      bestWave: toSafeNonNegInt(state.bestWave, 0, Number.MAX_SAFE_INTEGER),
      startGoldLv: toSafeNonNegInt(state.startGoldLv, 0, 8),
      doorArmorLv: toSafeNonNegInt(state.doorArmorLv, 0, 8),
      turretHasteLv: toSafeNonNegInt(state.turretHasteLv, 0, 8),
      powerBoostLv: toSafeNonNegInt(state.powerBoostLv, 0, 8),
      startPowerLv: toSafeNonNegInt(state.startPowerLv, 0, 5),
      firstShieldLv: toSafeNonNegInt(state.firstShieldLv, 0, 3),
      ownedSkins,
      equippedSkin,
    };
    window.localStorage.setItem(LYING_FLAT_SAVE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    // Ignore storage quota or private-browsing errors gracefully.
    return false;
  }
}
