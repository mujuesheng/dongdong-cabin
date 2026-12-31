import { rect, bevelRect, hash2d } from './pixelRenderer';
import {
  getBiomeById,
  pickBiomeBoss,
  rollBiomeForStage,
  type BiomeBossDef,
  type BiomeDef,
} from './dungeonBiomes';
import {
  filterSpikesAndTrapsSafe,
  type BiomeTrap,
  type SafeZoneRect,
} from './dungeonTraps';
import { generateVariedRoomLayout } from './dungeonRoomLayouts';
import {
  buildVerticalAscentArchitecture,
  pickArchitecturalShaftBounds,
  verifyAndPatchVerticalReachability,
} from './dungeonVerticalRoutes';

const DASH_4_6: number[] = [4, 6];

export type RoomKind =
  | 'start'
  | 'combat'
  | 'elite'
  | 'treasure'
  | 'event'
  | 'parkour'
  | 'portal'
  | 'boss';

export type RoomTheme = 'forestRuins' | 'crystal' | 'fungal' | 'pathOfPain' | 'starSanctum';
export type EventKind =
  | 'fountain'
  | 'blacksmith'
  | 'statue'
  | 'gacha'
  | 'instructor'
  | 'tavern'
  | 'mercenary';
export type BossVariant = 'forestWolf' | 'crystalQueen' | 'abyssOverlord';
export type DungeonStage = 1 | 2 | 3;
export type DungeonSubFloor = 1 | 2 | 3 | 4 | 5;

export interface DungeonPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
  bounce?: boolean;
  oneWay?: boolean;
}

export interface SpikeStrip {
  x: number;
  y: number;
  w: number;
  h: number;
  dir?: 'up' | 'down';
}

export interface SawbladeHazard {
  id: string;
  x: number;
  y: number;
  radius: number;
  endX?: number;
  endY?: number;
  speed?: number;
  phase?: number;
}

export interface ParkourCheckpoint {
  id: string;
  x: number;
  y: number;
}

export type ChestKind = 'weapon' | 'gold';
export type ChestRarity = 'common' | 'fine' | 'epic' | 'legendary';

export interface DungeonChest {
  id: string;
  x: number;
  y: number;
  tier: 'starter' | 'normal' | 'elite' | 'legendary';
  /** 'weapon' = 武器箱, 'gold' = 金币箱 (defaults to 'weapon' for legacy saves) */
  kind?: ChestKind;
  /** Explicit 4-tier color rarity: common(白) / fine(蓝) / epic(紫) / legendary(金) */
  rarity?: ChestRarity;
  label: string;
}

export function resolveChestKind(chest: DungeonChest): ChestKind {
  if (!chest || typeof chest !== 'object') return 'weapon';
  return chest.kind === 'gold' ? 'gold' : 'weapon';
}

const VALID_CHEST_RARITIES: ReadonlySet<string> = new Set([
  'common',
  'fine',
  'epic',
  'legendary',
]);

export function resolveChestRarity(chest: DungeonChest): ChestRarity {
  if (!chest || typeof chest !== 'object') return 'common';
  if (typeof chest.rarity === 'string' && VALID_CHEST_RARITIES.has(chest.rarity)) {
    return chest.rarity as ChestRarity;
  }
  if (chest.tier === 'legendary') return 'legendary';
  if (chest.tier === 'elite') return 'epic';
  if (chest.tier === 'starter') return 'fine';
  return 'common';
}

export function rarityToLegacyChestTier(rarity: ChestRarity): DungeonChest['tier'] {
  if (rarity === 'legendary') return 'legendary';
  if (rarity === 'epic') return 'elite';
  if (rarity === 'fine') return 'starter';
  return 'normal';
}

export function formatChestLabel(kind: ChestKind, rarity: ChestRarity, suffix?: string): string {
  const colorName =
    rarity === 'legendary' ? '金' : rarity === 'epic' ? '紫' : rarity === 'fine' ? '蓝' : '白';
  const kindText = kind === 'weapon' ? '武器箱' : '金币箱';
  return `${colorName}${kindText}${suffix ? ` · ${suffix}` : ''}`;
}

/**
 * Rolls a progression-balanced chest rarity (`common`白 / `fine`蓝 / `epic`紫 / `legendary`金)
 * according to floor depth (1..15) and room role (`treasure` / `elite` / `combat`).
 */
export function rollProgressChestRarity(
  floorDepth: number,
  context: 'treasure' | 'elite' | 'combat',
  rand: () => number = Math.random
): ChestRarity {
  const d = Number.isFinite(floorDepth) ? Math.max(1, Math.min(15, Math.round(floorDepth))) : 1;
  const r = rand();
  if (context === 'treasure') {
    if (d <= 2) return r < 0.2 ? 'common' : 'fine'; // 1-1~1-2: mostly 蓝武器箱
    if (d <= 5) return r < 0.55 ? 'fine' : 'epic'; // 1-3~1-5: 蓝/紫武器箱
    if (d <= 8) return r < 0.2 ? 'fine' : r < 0.85 ? 'epic' : 'legendary'; // 2-1~2-3: 紫为主，小概率金
    if (d <= 11) return r < 0.55 ? 'epic' : 'legendary'; // 2-4~3-1: 紫/金武器箱
    return r < 0.25 ? 'epic' : 'legendary'; // 3-2~3-5: 金武器箱为主
  }
  if (context === 'elite') {
    if (d <= 5) return r < 0.55 ? 'fine' : 'epic'; // Stage 1 精英房: 蓝/紫箱
    if (d <= 10) return r < 0.65 ? 'epic' : 'legendary'; // Stage 2 精英房: 紫/金箱
    return r < 0.25 ? 'epic' : 'legendary'; // Stage 3 精英房: 金箱为主
  }
  // Normal combat room clear (gold chest): gentle escalation from 白 -> 蓝 -> 紫 -> 金
  if (d <= 3) return r < 0.7 ? 'common' : 'fine';
  if (d <= 6) return r < 0.25 ? 'common' : r < 0.9 ? 'fine' : 'epic';
  if (d <= 10) return r < 0.45 ? 'fine' : r < 0.92 ? 'epic' : 'legendary';
  return r < 0.6 ? 'epic' : 'legendary';
}

export interface WeaponChoicePedestal {
  id: string;
  x: number;
  y: number;
  tier: 'normal' | 'elite' | 'legendary';
}

export interface DungeonEnemySpawn {
  id: string;
  kind: 'beetle' | 'fly' | 'knight' | 'mageBug' | 'boss';
  x: number;
  y: number;
  patrolMin: number;
  patrolMax: number;
  hp: number;
}

export interface RoomExit {
  to: string;
  spawnX: number;
  spawnY: number;
  minX?: number;
  maxX?: number;
  minY?: number;
  maxY?: number;
  entryVx?: number;
  entryVy?: number;
}

export interface RoomEventShrine {
  id: string;
  kind: EventKind;
  x: number;
  y: number;
  title: string;
  desc: string;
}

export interface FloorPortal {
  x: number;
  y: number;
  label: string;
  isFinalVictory?: boolean;
}

export interface RoomConnections {
  left?: string;
  right?: string;
  up?: string;
  down?: string;
}

export interface RoguelikeRoomDef {
  id: string;
  name: string;
  subtitle: string;
  kind: RoomKind;
  theme: RoomTheme;
  width: number;
  height: number;
  gridX: number;
  gridY: number;
  platforms: DungeonPlatform[];
  spikes: SpikeStrip[];
  sawblades: SawbladeHazard[];
  traps?: BiomeTrap[];
  checkpoints: ParkourCheckpoint[];
  chests: DungeonChest[];
  weaponPedestals?: WeaponChoicePedestal[];
  bench?: { x: number; y: number };
  relic?: {
    id: 'doubleJump' | 'dash' | 'maskShard';
    x: number;
    y: number;
    emoji: string;
    title: string;
    desc: string;
  };
  eventShrine?: RoomEventShrine;
  portal?: FloorPortal;
  /** 3-6 Victory Hall central trophy pedestal */
  victoryTrophy?: { x: number; y: number; label: string };
  bossVariant?: BossVariant;
  enemies: DungeonEnemySpawn[];
  connections: RoomConnections;
  exits: {
    left?: RoomExit;
    right?: RoomExit;
    up?: RoomExit;
    down?: RoomExit;
  };
  introCutscene?: {
    targetX: number;
    targetY: number;
    holdMs: number;
    label: string;
  };
}

export interface FloorMap {
  stage: DungeonStage;
  subFloor: DungeonSubFloor;
  floorDepth: number;
  stageName: string;
  floorCode: string;
  biome: BiomeDef;
  stageBoss: BiomeBossDef;
  seed: number;
  gridW: number;
  gridH: number;
  startRoomId: string;
  parkourRoomId?: string;
  bossOrPortalRoomId: string;
  rooms: Record<string, RoguelikeRoomDef>;
  roomList: RoguelikeRoomDef[];
}

/** Backward-compatible alias for earlier single-floor callers */
export type RoguelikeRunMap = FloorMap;

// ============================================================================
// Seeded PRNG (Mulberry32) for deterministic, replayable roguelike runs
// ============================================================================
interface SeededRng {
  next: () => number;
  int: (min: number, max: number) => number;
  pick: <T>(arr: readonly T[]) => T;
  shuffle: <T>(arr: readonly T[]) => T[];
}

function createRng(seed: number): SeededRng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min;
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)];
  const shuffle = <T,>(arr: readonly T[]): T[] => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  };
  return { next, int, pick, shuffle };
}

/**
 * Computes the real-time world position of a static or moving sawblade at timestamp `now` (ms).
 */
export function getSawbladePosition(
  saw: SawbladeHazard,
  now: number
): { x: number; y: number } {
  const sx = Number.isFinite(saw.x) ? saw.x : 0;
  const sy = Number.isFinite(saw.y) ? saw.y : 0;
  if (saw.endX === undefined && saw.endY === undefined) {
    return { x: sx, y: sy };
  }
  const ex = saw.endX !== undefined && Number.isFinite(saw.endX) ? saw.endX : sx;
  const ey = saw.endY !== undefined && Number.isFinite(saw.endY) ? saw.endY : sy;
  const safeNow = Number.isFinite(now) ? now : 0;
  const speed = saw.speed !== undefined && Number.isFinite(saw.speed) ? saw.speed : 1.5;
  const phase = saw.phase !== undefined && Number.isFinite(saw.phase) ? saw.phase : 0;
  const t = 0.5 - 0.5 * Math.cos((safeNow / 1000) * speed + phase);
  return {
    x: sx + (ex - sx) * t,
    y: sy + (ey - sy) * t,
  };
}

// ============================================================================
// Stage Metadata, Theme Pools & Naming Tables
// ============================================================================
interface StageConfig {
  stageName: string;
  primaryTheme: RoomTheme;
  themes: readonly RoomTheme[];
  startName: string;
  startSubtitle: string;
  bossVariant: BossVariant;
  bossName: string;
  bossSubtitle: string;
  bossTheme: RoomTheme;
  bossBaseHp: number;
  bossChestLabel: string;
  nextStageLabel: string;
  combatNames: ReadonlyArray<{ name: string; subtitle: string; theme: RoomTheme }>;
  eliteNames: ReadonlyArray<{ name: string; subtitle: string; theme: RoomTheme }>;
  treasureName: { name: string; subtitle: string; theme: RoomTheme };
  portalName: { name: string; subtitle: string; theme: RoomTheme };
}

const STAGE_CONFIGS: Record<DungeonStage, StageConfig> = {
  1: {
    stageName: '第一阶段 · 绒森古遗迹',
    primaryTheme: 'forestRuins',
    themes: ['forestRuins', 'fungal'],
    startName: '绒森秘境营地',
    startSubtitle: 'VERDANT RUINS SANCTUARY',
    bossVariant: 'forestWolf',
    bossName: '森林狼王 · 古藤守卫',
    bossSubtitle: 'CANOPY ALPHA · ANCIENT VINE GUARDIAN',
    bossTheme: 'forestRuins',
    bossBaseHp: 34,
    bossChestLabel: '森王古藤秘匣',
    nextStageLabel: '深入 2-1 · 紫晶绒宫秘窟',
    combatNames: [
      { name: '荧光菌林长廊', subtitle: 'LUMINOUS FUNGAL CORRIDOR', theme: 'fungal' },
      { name: '古藤遗迹中庭', subtitle: 'ANCIENT VINE COURTYARD', theme: 'forestRuins' },
      { name: '苔石回廊', subtitle: 'MOSSSTONE CLOISTER', theme: 'forestRuins' },
      { name: '孢子密林通道', subtitle: 'SPORE CANOPY PASSAGE', theme: 'fungal' },
      { name: '翠影断桥厅', subtitle: 'EMERALD ARCHWAY HALL', theme: 'forestRuins' },
    ],
    eliteNames: [
      { name: '荆棘守卫厅', subtitle: 'THORNBLOOD ELITE CHAMBER', theme: 'forestRuins' },
      { name: '毒孢禁卫长廊', subtitle: 'MYCELIUM WARDEN HALL', theme: 'fungal' },
    ],
    treasureName: {
      name: '绒森藏宝阁',
      subtitle: 'VERDANT RELIC VAULT',
      theme: 'crystal',
    },
    portalName: {
      name: '遗迹传送石阵',
      subtitle: 'ANCIENT WAYGATE HALL',
      theme: 'fungal',
    },
  },
  2: {
    stageName: '第二阶段 · 紫晶绒宫秘窟',
    primaryTheme: 'crystal',
    themes: ['crystal', 'pathOfPain'],
    startName: '紫晶绒宫前厅',
    startSubtitle: 'AMETHYST PALACE VESTIBULE',
    bossVariant: 'crystalQueen',
    bossName: '晶翼女皇 · 棱镜织者',
    bossSubtitle: 'PRISM SOVEREIGN · CRYSTAL QUEEN',
    bossTheme: 'crystal',
    bossBaseHp: 52,
    bossChestLabel: '女皇棱镜王匣',
    nextStageLabel: '深入 3-1 · 星穹深渊圣殿',
    combatNames: [
      { name: '紫晶矿脉回廊', subtitle: 'AMETHYST VEIN GALLERY', theme: 'crystal' },
      { name: '苍白钟楼长廊', subtitle: 'PALE CLOCKWORK CORRIDOR', theme: 'pathOfPain' },
      { name: '棱镜折射高殿', subtitle: 'PRISM REFRACTION HALL', theme: 'crystal' },
      { name: '银辉卫廊', subtitle: 'SILVER PALACE COLONNADE', theme: 'pathOfPain' },
      { name: '晶簇悬桥厅', subtitle: 'CRYSTAL SPIRE CROSSING', theme: 'crystal' },
    ],
    eliteNames: [
      { name: '晶甲骑士殿', subtitle: 'CRYSTAL KNIGHT GARRISON', theme: 'crystal' },
      { name: '绒宫皇家禁厅', subtitle: 'ROYAL PALACE ELITE SANCTUM', theme: 'pathOfPain' },
    ],
    treasureName: {
      name: '晶辉密藏宝库',
      subtitle: 'AMETHYST TREASURE VAULT',
      theme: 'crystal',
    },
    portalName: {
      name: '棱镜星门大厅',
      subtitle: 'PRISM WAYGATE CHAMBER',
      theme: 'crystal',
    },
  },
  3: {
    stageName: '第三阶段 · 星穹深渊圣殿',
    primaryTheme: 'starSanctum',
    themes: ['starSanctum', 'pathOfPain'],
    startName: '星穹圣殿入口',
    startSubtitle: 'ASTRAL ABYSS ANTECHAMBER',
    bossVariant: 'abyssOverlord',
    bossName: '终焉深渊守望者',
    bossSubtitle: 'ABYSSAL OVERLORD · END OF THE VOID',
    bossTheme: 'starSanctum',
    bossBaseHp: 72,
    bossChestLabel: '终焉星穹神匣',
    nextStageLabel: '星穹凯旋之门（通关结算）',
    combatNames: [
      { name: '星穹回廊', subtitle: 'ASTRAL SANCTUM GALLERY', theme: 'starSanctum' },
      { name: '虚空裂隙圣廊', subtitle: 'VOID RIFT CLOISTER', theme: 'starSanctum' },
      { name: '苍白审判长厅', subtitle: 'PALE JUDGEMENT HALL', theme: 'pathOfPain' },
      { name: '星蚀观象台', subtitle: 'ECLIPSE OBSERVATORY', theme: 'starSanctum' },
      { name: '深渊回声殿', subtitle: 'ECHOES OF THE ABYSS', theme: 'pathOfPain' },
    ],
    eliteNames: [
      { name: '深渊魔像禁殿', subtitle: 'ABYSSAL SENTINEL CHAMBER', theme: 'starSanctum' },
      { name: '星穹近卫试炼厅', subtitle: 'ASTRAL GUARD ELITE HALL', theme: 'pathOfPain' },
    ],
    treasureName: {
      name: '星穹王冠宝库',
      subtitle: 'CELESTIAL CROWN VAULT',
      theme: 'starSanctum',
    },
    portalName: {
      name: '深渊星穹传送门',
      subtitle: 'ASTRAL WAYGATE SANCTUM',
      theme: 'starSanctum',
    },
  },
};

const EVENT_SHRINE_TEMPLATES: Record<
  EventKind,
  { roomName: string; subtitle: string; title: string; desc: string; theme: RoomTheme }
> = {
  fountain: {
    roomName: '圣泉秘庭',
    subtitle: 'WISHING FOUNTAIN SANCTUARY',
    title: '许愿圣泉',
    desc: '澄澈星泉涌动！祈愿可恢复生命并获得随机神圣祝福！',
    theme: 'forestRuins',
  },
  blacksmith: {
    roomName: '棕熊熔火铁匠铺',
    subtitle: 'BEAR BLACKSMITH · SOUL FORGE',
    title: '棕熊铁匠 · 武器淬炼',
    desc: '炽热星火锻砧！棕熊铁匠为你淬炼强化当前主武器，永久提升攻击威力！',
    theme: 'pathOfPain',
  },
  statue: {
    roomName: '古神祈愿坛',
    subtitle: 'CRIMSON STATUE ALTAR',
    title: '猩红祭坛雕像',
    desc: '向古老守望者雕像献礼，唤出强力赐福护佑或稀有战利品！',
    theme: 'starSanctum',
  },
  gacha: {
    roomName: '幸运扭蛋小屋',
    subtitle: 'LUCKY CAPSULE ARCADE ROOM',
    title: '幸运像素扭蛋机',
    desc: '摇动复古扭蛋机！随机爆出高阶武器、补给药水或神秘惊喜！',
    theme: 'crystal',
  },
  instructor: {
    roomName: '柯基教官特训营',
    subtitle: 'CORGI DRILL INSTRUCTOR · TALENT CAMP',
    title: '柯基教官 · 天赋特训',
    desc: '消耗金币找柯基教官升级召唤上限、追踪距离与全职业战斗天赋！',
    theme: 'forestRuins',
  },
  tavern: {
    roomName: '橘猫微醺酒馆',
    subtitle: 'TABBY CAT TAVERN · SPECIALTY DRINKS',
    title: '橘猫微醺酒馆 · 特调饮品',
    desc: '花费金币畅饮橘猫店长的元气特调（浓缩咖啡/草莓牛奶/抹茶拿铁/血橙特调），获得本局永久增益！',
    theme: 'forestRuins',
  },
  mercenary: {
    roomName: '狼刃雇佣兵营地',
    subtitle: 'WOLF BLADE MERCENARY CAMP',
    title: '狼刃雇佣兵 · 随行护卫',
    desc: '花费金币雇佣一位强力银狼剑客雇佣兵随你并肩作战（不占召唤栏位）！',
    theme: 'pathOfPain',
  },
};

// ============================================================================
// Constants & Strict Shaft/Bounce Invariant Guards
// ============================================================================
const GRID_W = 5;
const GRID_H = 4;
const WALL_W = 24;
const CEIL_H = 24;
const FLOOR_H = 48;
const DOOR_H = 96;
const SHAFT_W = 120;
const SHAFT_NO_BOUNCE_MARGIN = 84; // Strictly > 80px requirement!

type Dir = 'left' | 'right' | 'up' | 'down';

const OPPOSITE_DIR: Record<Dir, Dir> = {
  left: 'right',
  right: 'left',
  up: 'down',
  down: 'up',
};

const DIR_DELTA: Record<Dir, { dx: number; dy: number }> = {
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
};

interface GraphNode {
  id: string;
  gx: number;
  gy: number;
  kind: RoomKind;
  distFromStart: number;
  neighbors: Partial<Record<Dir, string>>;
}

function cellKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

function getShaftBounds(roomId: string, roomWidth: number, kind: RoomKind): { minX: number; maxX: number } {
  return pickArchitecturalShaftBounds(roomId, roomWidth, kind, SHAFT_W, WALL_W);
}

function overlapsRange(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && a1 > b0;
}

/**
 * STRICT INVARIANT ENFORCER:
 * Guarantees that NO `bounce: true` platform in ANY room EVER overlaps
 * `[shaftMinX - 80, shaftMaxX + 80]` of ANY `up` or `down` shaft opening!
 * If any platform would ever violate this, it is cleanly converted to a normal
 * non-bounce stepping platform (`bounce: false, oneWay: true`).
 */
function enforceNoBounceNearShafts(
  platforms: DungeonPlatform[],
  shafts: Array<{ minX: number; maxX: number }>
): DungeonPlatform[] {
  if (shafts.length === 0) return platforms;
  return platforms.map((p) => {
    if (!p.bounce) return p;
    for (const s of shafts) {
      if (overlapsRange(p.x, p.x + p.w, s.minX - SHAFT_NO_BOUNCE_MARGIN, s.maxX + SHAFT_NO_BOUNCE_MARGIN)) {
        return { x: p.x, y: p.y, w: p.w, h: p.h, oneWay: true };
      }
    }
    return p;
  });
}

function filterSpikesSafeFromShaftsAndDoors(
  spikes: SpikeStrip[],
  roomWidth: number,
  shafts: Array<{ minX: number; maxX: number }>,
  keepLeftMargin: number,
  keepRightMargin: number
): SpikeStrip[] {
  return spikes.filter((sp) => {
    if (sp.x < keepLeftMargin || sp.x + sp.w > roomWidth - keepRightMargin) return false;
    for (const s of shafts) {
      // Keep shaft drop column AND adjacent upper-landing safety ledges 100% spike-free!
      if (overlapsRange(sp.x, sp.x + sp.w, s.minX - 96, s.maxX + 120)) {
        return false;
      }
    }
    return true;
  });
}

// ============================================================================
// Procedural 2D Grid Graph Generator (Soul Knight Branching + Loops)
// ============================================================================
function generateFloorGraph(
  stage: DungeonStage,
  subFloor: DungeonSubFloor,
  rng: SeededRng
): { nodes: Map<string, GraphNode>; startId: string; bossOrPortalId: string; parkourId?: string } {
  const isBossFloor = subFloor === 5;
  // Parkour (Path of Pain) is now a standalone challenge mode — keep Roguelike floors 100% pure combat fun!
  const includeParkour = false;

  // Guaranteed roles:
  //   start (1) + boss/portal (1) + treasure (1) + event (1) + elite (1)
  //   + combat (2 or 3) => always 7 or 8 combat/loot/event rooms!
  const targetRoomCount = rng.next() < 0.5 ? 7 : 8;

  // Choose varied graph archetype for fresh Soul Knight / Dead Cells silhouettes every run
  const archetype = rng.pick(['branchingTree', 'twinLoop', 'verticalTower', 'crossSanctum'] as const);

  // Pick a varied starting cell inside the 5x4 grid
  const startCandidates: Array<[number, number]> =
    archetype === 'crossSanctum'
      ? [
          [2, 1],
          [2, 2],
          [1, 1],
          [3, 2],
        ]
      : archetype === 'verticalTower'
      ? [
          [1, 3],
          [2, 3],
          [3, 3],
          [2, 0],
        ]
      : [
          [0, 1],
          [0, 2],
          [1, 2],
          [2, 1],
          [2, 2],
          [4, 1],
          [4, 2],
          [1, 3],
        ];
  const [startGx, startGy] = rng.pick(startCandidates);

  const byCell = new Map<string, GraphNode>();
  const nodes = new Map<string, GraphNode>();
  const startNode: GraphNode = {
    id: 'room_start',
    gx: startGx,
    gy: startGy,
    kind: 'start',
    distFromStart: 0,
    neighbors: {},
  };
  byCell.set(cellKey(startGx, startGy), startNode);
  nodes.set(startNode.id, startNode);

  const dirs: readonly Dir[] = ['left', 'right', 'up', 'down'];
  let nextIdx = 1;

  // Direction weights per archetype for distinct floor shapes
  const dirWeight = (d: Dir): number => {
    if (archetype === 'verticalTower') return d === 'up' || d === 'down' ? 2.4 : 1.0;
    if (archetype === 'crossSanctum') return 1.4;
    if (archetype === 'twinLoop') return d === 'left' || d === 'right' ? 1.8 : 1.2;
    return d === 'left' || d === 'right' ? 1.5 : 1.1;
  };

  let guard = 0;
  while (nodes.size < targetRoomCount && guard < 240) {
    guard++;
    const allNodes = Array.from(nodes.values());
    // Cross-sanctum prefers expanding from start early; branchingTree mixes frontier & mid nodes
    let base: GraphNode;
    if (archetype === 'crossSanctum' && nodes.size <= 4) {
      base = startNode;
    } else if (rng.next() < 0.62) {
      base = allNodes[allNodes.length - 1];
    } else {
      base = rng.pick(allNodes);
    }

    const candidates: Array<{ dir: Dir; nx: number; ny: number; w: number }> = [];
    for (const d of dirs) {
      const nx = base.gx + DIR_DELTA[d].dx;
      const ny = base.gy + DIR_DELTA[d].dy;
      if (nx < 0 || nx >= GRID_W || ny < 0 || ny >= GRID_H) continue;
      if (byCell.has(cellKey(nx, ny))) continue;
      // Avoid cramming a tight 2x2 solid block early unless twinLoop wants a loop
      let adjOccupied = 0;
      for (const od of dirs) {
        if (byCell.has(cellKey(nx + DIR_DELTA[od].dx, ny + DIR_DELTA[od].dy))) adjOccupied++;
      }
      if (archetype !== 'twinLoop' && adjOccupied >= 3 && rng.next() < 0.75) continue;
      candidates.push({ dir: d, nx, ny, w: dirWeight(d) });
    }
    if (candidates.length === 0) continue;

    // Weighted pick
    const totalW = candidates.reduce((s, c) => s + c.w, 0);
    let roll = rng.next() * totalW;
    let chosen = candidates[candidates.length - 1];
    for (const c of candidates) {
      roll -= c.w;
      if (roll <= 0) {
        chosen = c;
        break;
      }
    }

    const newId = `room_f${stage}_${subFloor}_${nextIdx++}`;
    const child: GraphNode = {
      id: newId,
      gx: chosen.nx,
      gy: chosen.ny,
      kind: 'combat',
      distFromStart: 0,
      neighbors: {},
    };
    base.neighbors[chosen.dir] = child.id;
    child.neighbors[OPPOSITE_DIR[chosen.dir]] = base.id;
    byCell.set(cellKey(chosen.nx, chosen.ny), child);
    nodes.set(child.id, child);
  }

  // Optionally add 1–2 extra loop connections between adjacent rooms for Metroidvania shortcuts
  const desiredLoops = archetype === 'twinLoop' ? 2 : rng.next() < 0.55 ? 1 : 0;
  let loopsAdded = 0;
  for (const node of rng.shuffle(Array.from(nodes.values()))) {
    if (loopsAdded >= desiredLoops) break;
    for (const d of rng.shuffle(dirs)) {
      if (loopsAdded >= desiredLoops) break;
      if (node.neighbors[d]) continue;
      const other = byCell.get(cellKey(node.gx + DIR_DELTA[d].dx, node.gy + DIR_DELTA[d].dy));
      if (!other) continue;
      // Connect both sides cleanly
      node.neighbors[d] = other.id;
      other.neighbors[OPPOSITE_DIR[d]] = node.id;
      loopsAdded++;
    }
  }

  // BFS shortest distances from startRoom
  const queue: string[] = [startNode.id];
  const visited = new Set<string>([startNode.id]);
  startNode.distFromStart = 0;
  while (queue.length > 0) {
    const curId = queue.shift()!;
    const cur = nodes.get(curId)!;
    for (const nbId of Object.values(cur.neighbors)) {
      if (!nbId || visited.has(nbId)) continue;
      visited.add(nbId);
      const nb = nodes.get(nbId)!;
      nb.distFromStart = cur.distFromStart + 1;
      queue.push(nbId);
    }
  }

  // Assign Special Roles intelligently across the generated graph
  const nonStart = Array.from(nodes.values()).filter((n) => n.id !== startNode.id);
  const degree = (n: GraphNode) => Object.keys(n.neighbors).length;
  const assigned = new Set<string>([startNode.id]);

  // 1. Boss / Portal: farthest room from start (preferring a leaf node for dramatic climax!)
  const sortedForBoss = nonStart.slice().sort((a, b) => {
    const leafBonusA = degree(a) === 1 ? 1.5 : 0;
    const leafBonusB = degree(b) === 1 ? 1.5 : 0;
    return b.distFromStart + leafBonusB - (a.distFromStart + leafBonusA);
  });
  const bossOrPortalNode = sortedForBoss[0];
  bossOrPortalNode.kind = isBossFloor ? 'boss' : 'portal';
  assigned.add(bossOrPortalNode.id);

  // 2. Parkour (if included): prefer a leaf or horizontal-connected node for epic flow
  let parkourId: string | undefined;
  if (includeParkour) {
    const pool = nonStart
      .filter((n) => !assigned.has(n.id))
      .sort((a, b) => {
        const score = (n: GraphNode) =>
          (degree(n) === 1 ? 2.0 : 0) +
          (n.neighbors.left || n.neighbors.right ? 1.5 : 0) +
          (n.distFromStart >= 2 ? 1.0 : 0);
        return score(b) - score(a);
      });
    if (pool.length > 0) {
      pool[0].kind = 'parkour';
      assigned.add(pool[0].id);
      parkourId = pool[0].id;
    }
  }

  // 3. Treasure Vault: prefer a leaf / branch room!
  const treasurePool = nonStart
    .filter((n) => !assigned.has(n.id))
    .sort((a, b) => {
      const score = (n: GraphNode) =>
        (degree(n) === 1 ? 3.0 : 0) + Math.abs(n.distFromStart - 2) * -0.4;
      return score(b) - score(a);
    });
  if (treasurePool.length > 0) {
    treasurePool[0].kind = 'treasure';
    assigned.add(treasurePool[0].id);
  }

  // 4. Random Event Shrine: another branch or mid-floor room
  const eventPool = nonStart
    .filter((n) => !assigned.has(n.id))
    .sort((a, b) => {
      const score = (n: GraphNode) => (degree(n) === 1 ? 1.6 : 0.6) - Math.abs(n.distFromStart - 2) * 0.3;
      return score(b) - score(a);
    });
  if (eventPool.length > 0) {
    eventPool[0].kind = 'event';
    assigned.add(eventPool[0].id);
  }

  // 5. Elite Room: mid-to-far room (often near the boss/portal!)
  const elitePool = nonStart
    .filter((n) => !assigned.has(n.id))
    .sort((a, b) => b.distFromStart - a.distFromStart);
  if (elitePool.length > 0) {
    elitePool[0].kind = 'elite';
    assigned.add(elitePool[0].id);
  }

  // Remaining unassigned rooms stay as `'combat'` rooms (2~3 per floor)
  return {
    nodes,
    startId: startNode.id,
    bossOrPortalId: bossOrPortalNode.id,
    parkourId,
  };
}

// ============================================================================
// Dynamic Room Shell + Hollow Knight / Dead Cells Vertical Architecture Builder
// ============================================================================
function buildRoomShell(
  roomId: string,
  width: number,
  height: number,
  kind: RoomKind,
  biome: BiomeDef,
  seed: number,
  hasLeft: boolean,
  hasRight: boolean,
  hasUp: boolean,
  hasDown: boolean
): {
  platforms: DungeonPlatform[];
  floorY: number;
  shafts: Array<{ minX: number; maxX: number }>;
  upShaft?: { minX: number; maxX: number };
  downShaft?: { minX: number; maxX: number };
  protectedCatchDeck?: DungeonPlatform;
} {
  const floorY = height - FLOOR_H;
  const platforms: DungeonPlatform[] = [];
  const shafts: Array<{ minX: number; maxX: number }> = [];
  const shaft = getShaftBounds(roomId, width, kind);
  const upShaft = hasUp ? shaft : undefined;
  const downShaft = hasDown ? shaft : undefined;
  if (upShaft) shafts.push(upShaft);
  if (downShaft && (!upShaft || downShaft.minX !== upShaft.minX)) shafts.push(downShaft);

  // 1. Ceiling (carved cleanly ONLY when hasUp)
  if (upShaft) {
    platforms.push({ x: 0, y: 0, w: upShaft.minX, h: CEIL_H });
    platforms.push({ x: upShaft.maxX, y: 0, w: width - upShaft.maxX, h: CEIL_H });
  } else {
    platforms.push({ x: 0, y: 0, w: width, h: CEIL_H });
  }

  // 2. Left & Right Walls (carved cleanly ONLY when hasLeft / hasRight)
  if (hasLeft) {
    platforms.push({ x: 0, y: CEIL_H, w: WALL_W, h: floorY - DOOR_H - CEIL_H });
  } else {
    platforms.push({ x: 0, y: CEIL_H, w: WALL_W, h: floorY - CEIL_H });
  }
  if (hasRight) {
    platforms.push({ x: width - WALL_W, y: CEIL_H, w: WALL_W, h: floorY - DOOR_H - CEIL_H });
  } else {
    platforms.push({ x: width - WALL_W, y: CEIL_H, w: WALL_W, h: floorY - CEIL_H });
  }

  // 3. Floor (for non-parkour rooms; parkour builds its own chasm + sanctuaries)
  if (kind !== 'parkour') {
    if (downShaft) {
      platforms.push({ x: 0, y: floorY, w: downShaft.minX, h: FLOOR_H });
      platforms.push({ x: downShaft.maxX, y: floorY, w: width - downShaft.maxX, h: FLOOR_H });
    } else {
      platforms.push({ x: 0, y: floorY, w: width, h: FLOOR_H });
    }
  }

  // 4. Hollow Knight × Dead Cells Vertical Ascent Architecture (8 varied styles,
  //    ZERO repetitive zig-zag stairs!) + Protected Top-Hole Catch & Launch Deck!
  let protectedCatchDeck: DungeonPlatform | undefined;
  if (upShaft && kind !== 'parkour') {
    const verticalRoute = buildVerticalAscentArchitecture({
      roomId,
      width,
      height,
      floorY,
      wallW: WALL_W,
      ceilH: CEIL_H,
      shaftW: SHAFT_W,
      upShaft,
      downShaft,
      biome,
      roomKind: kind,
      seed,
    });
    protectedCatchDeck = verticalRoute.catchDeck;
    platforms.push(verticalRoute.catchDeck, ...verticalRoute.routePlatforms);
  }

  return { platforms, floorY, shafts, upShaft, downShaft, protectedCatchDeck };
}

// ============================================================================
// Scaled Enemy Factory
// ============================================================================
function scaledHp(
  kind: 'beetle' | 'fly' | 'knight' | 'mageBug',
  floorDepth: number,
  isElite: boolean
): number {
  const depthScale = 1 + (floorDepth - 1) * 0.14;
  const eliteMult = isElite ? 1.35 : 1.0;
  const base =
    kind === 'knight' ? 5.2 : kind === 'mageBug' ? 3.8 : kind === 'beetle' ? 3.1 : 2.5;
  return Math.max(2, Math.round(base * depthScale * eliteMult));
}

function makeFloorEnemy(
  id: string,
  kind: 'beetle' | 'knight',
  x: number,
  floorY: number,
  patrolMin: number,
  patrolMax: number,
  floorDepth: number,
  isElite: boolean
): DungeonEnemySpawn {
  return {
    id,
    kind,
    x: Math.round(x),
    y: floorY - (kind === 'knight' ? 20 : 18),
    patrolMin: Math.round(patrolMin),
    patrolMax: Math.round(patrolMax),
    hp: scaledHp(kind, floorDepth, isElite),
  };
}

function makeAirEnemy(
  id: string,
  kind: 'fly' | 'mageBug',
  x: number,
  y: number,
  patrolMin: number,
  patrolMax: number,
  floorDepth: number,
  isElite: boolean
): DungeonEnemySpawn {
  return {
    id,
    kind,
    x: Math.round(x),
    y: Math.round(y),
    patrolMin: Math.round(patrolMin),
    patrolMax: Math.round(patrolMax),
    hp: scaledHp(kind, floorDepth, isElite),
  };
}

// ============================================================================
// Per-Kind Procedural Room Builders
// ============================================================================
function buildRoomDef(
  node: GraphNode,
  stage: DungeonStage,
  subFloor: DungeonSubFloor,
  floorDepth: number,
  biome: BiomeDef,
  combatNameCursor: { idx: number },
  combatChestAssigned: { done: boolean },
  rng: SeededRng
): RoguelikeRoomDef {
  const cfg = STAGE_CONFIGS[stage];
  const hasLeft = Boolean(node.neighbors.left);
  const hasRight = Boolean(node.neighbors.right);
  const hasUp = Boolean(node.neighbors.up);
  const hasDown = Boolean(node.neighbors.down);

  const connections: RoomConnections = {
    left: node.neighbors.left,
    right: node.neighbors.right,
    up: node.neighbors.up,
    down: node.neighbors.down,
  };

  // Pick room dimensions based on role + procedural variety
  let width = 1360;
  let height = 660;
  if (node.kind === 'start') {
    width = 1260;
    height = 640;
  } else if (node.kind === 'treasure' || node.kind === 'event') {
    width = 1200;
    height = 640;
  } else if (node.kind === 'portal') {
    width = 1340;
    height = 660;
  } else if (node.kind === 'boss') {
    width = 1440;
    height = 680;
  } else if (node.kind === 'parkour') {
    width = 2040;
    height = 760;
  } else if (node.kind === 'elite') {
    width = 1520;
    height = 700;
  } else {
    // Combat room: varied Dead Cells room proportions
    const dim = rng.pick([
      { w: 1380, h: 660 },
      { w: 1500, h: 700 },
      { w: 1620, h: 720 },
    ]);
    width = dim.w;
    height = dim.h;
  }

  const shell = buildRoomShell(
    node.id,
    width,
    height,
    node.kind,
    biome,
    rng.int(1, 999999),
    hasLeft,
    hasRight,
    hasUp,
    hasDown
  );
  const { platforms, floorY, shafts, upShaft, downShaft, protectedCatchDeck } = shell;
  const spikes: SpikeStrip[] = [];
  const sawblades: SawbladeHazard[] = [];
  const traps: BiomeTrap[] = [];
  const checkpoints: ParkourCheckpoint[] = [];
  const chests: DungeonChest[] = [];
  let weaponPedestals: WeaponChoicePedestal[] | undefined;
  const enemies: DungeonEnemySpawn[] = [];

  let name = cfg.startName;
  let subtitle = cfg.startSubtitle;
  let theme: RoomTheme = cfg.primaryTheme;
  let bench: { x: number; y: number } | undefined;
  let eventShrine: RoomEventShrine | undefined;
  let portal: FloorPortal | undefined;
  let bossVariant: BossVariant | undefined;
  let introCutscene: RoguelikeRoomDef['introCutscene'];

  const safeWingLeft = (offset = 0) => Math.max(WALL_W + 76, 150 + offset);
  const safeWingRight = (offset = 0) => Math.min(width - WALL_W - 76, width - 170 - offset);

  // --------------------------------------------------------------------------
  // 1. START ROOM (192 Procedural Sanctuary Layouts, 0 Hazards)
  // --------------------------------------------------------------------------
  if (node.kind === 'start') {
    name = `${stage}-${subFloor} ${cfg.startName}`;
    subtitle = cfg.startSubtitle;
    theme = cfg.primaryTheme;
    bench = { x: 128, y: floorY };

    // Inviting starter Blue Weapon Chest on 1-1 (玩家刚进入游戏必给武器蓝箱!)
    const starterLedgeX = 270;
    const starterLedgeY = floorY - 64;
    if (stage === 1 && subFloor === 1) {
      platforms.push({ x: starterLedgeX, y: starterLedgeY, w: 152, h: 16, oneWay: true });
      chests.push({
        id: `chest_starter_${stage}_${subFloor}`,
        x: starterLedgeX + 76,
        y: starterLedgeY,
        tier: 'starter',
        kind: 'weapon',
        rarity: 'fine',
        label: formatChestLabel('weapon', 'fine', '启程赠礼'),
      });
    }

    const startLayout = generateVariedRoomLayout({
      roomId: node.id,
      kind: 'start',
      width,
      height,
      floorY,
      stage,
      biome,
      hasLeft,
      hasRight,
      hasUp,
      hasDown,
      shafts,
      protectedPoints: [
        { x: 128, y: floorY, padX: 160, padY: 130 },
        { x: starterLedgeX + 76, y: starterLedgeY, padX: 130, padY: 100 },
      ],
      rng,
    });
    platforms.push(...startLayout.platforms);

    // Light warm-up foes on the far east wing (away from bench & any center down-shaft)
    const eastMin = downShaft ? Math.max(downShaft.maxX + 120, 820) : 820;
    const eastMax = width - 84;
    if (eastMax - eastMin >= 160) {
      enemies.push(
        makeFloorEnemy(
          `${node.id}_e1`,
          'beetle',
          (eastMin + eastMax) * 0.5,
          floorY,
          eastMin,
          eastMax,
          floorDepth,
          false
        )
      );
      enemies.push(
        makeAirEnemy(
          `${node.id}_e2`,
          stage >= 2 && rng.next() > 0.5 ? 'mageBug' : 'fly',
          eastMin + (eastMax - eastMin) * 0.65,
          floorY - 160,
          eastMin,
          eastMax,
          floorDepth,
          false
        )
      );
    }
  }

  // --------------------------------------------------------------------------
  // 2. TREASURE VAULT ROOM (192 Procedural Sanctuary Layouts, 0 Hazards)
  // --------------------------------------------------------------------------
  else if (node.kind === 'treasure') {
    name = cfg.treasureName.name;
    subtitle = cfg.treasureName.subtitle;
    theme = cfg.treasureName.theme;

    const treasureLayout = generateVariedRoomLayout({
      roomId: node.id,
      kind: 'treasure',
      width,
      height,
      floorY,
      stage,
      biome,
      hasLeft,
      hasRight,
      hasUp,
      hasDown,
      shafts,
      rng,
    });
    platforms.push(...treasureLayout.platforms);

    // Preserve the legacy RNG stream for later rooms when loading an existing seed.
    // Former pedestal rooms consumed only this roll. Give their new chest a private stream.
    const legacyRoll = rng.next();
    const vaultRng = legacyRoll < 0.5 ? createRng(Math.floor(legacyRoll * 0x100000000)) : rng;
    const slot =
      treasureLayout.chestSlots.length > 0
        ? vaultRng.pick(treasureLayout.chestSlots)
        : { x: downShaft ? Math.round(downShaft.minX * 0.55) : Math.round(width * 0.5), y: floorY };
    const chestRarity = rollProgressChestRarity(floorDepth, 'treasure', vaultRng.next);
    chests.push({
      id: `chest_vault_${stage}_${subFloor}`,
      x: Math.round(slot.x),
      y: Math.round(slot.y),
      tier: rarityToLegacyChestTier(chestRarity),
      kind: 'weapon',
      rarity: chestRarity,
      label: formatChestLabel('weapon', chestRarity, '宝库秘藏'),
    });
  }

  // --------------------------------------------------------------------------
  // 3. RANDOM EVENT SHRINE ROOM (192 Procedural Layouts, 0 Hazards)
  // --------------------------------------------------------------------------
  else if (node.kind === 'event') {
    const weightedEventPool: EventKind[] = [
      'instructor',
      'instructor',
      'blacksmith',
      'blacksmith',
      'tavern',
      'tavern',
      'mercenary',
      'mercenary',
      'fountain',
      'statue',
      'gacha',
    ];
    const eventKind: EventKind =
      subFloor === 2 ? 'instructor' : rng.pick(weightedEventPool);
    const tmpl = EVENT_SHRINE_TEMPLATES[eventKind];
    name = tmpl.roomName;
    subtitle = tmpl.subtitle;
    theme = tmpl.theme;

    // Place the Event Shrine cleanly on guaranteed solid ground (off-center if downShaft exists!)
    const shrineX = downShaft
      ? rng.next() > 0.5
        ? Math.round(downShaft.minX * 0.52)
        : Math.round(downShaft.maxX + (width - downShaft.maxX) * 0.48)
      : Math.round(width * 0.5);

    eventShrine = {
      id: `shrine_${stage}_${subFloor}_${eventKind}`,
      kind: eventKind,
      x: Math.max(180, Math.min(width - 180, shrineX)),
      y: floorY,
      title: tmpl.title,
      desc: tmpl.desc,
    };

    const eventLayout = generateVariedRoomLayout({
      roomId: node.id,
      kind: 'event',
      width,
      height,
      floorY,
      stage,
      biome,
      hasLeft,
      hasRight,
      hasUp,
      hasDown,
      shafts,
      protectedPoints: [{ x: eventShrine.x, y: floorY, padX: 160, padY: 130 }],
      rng,
    });
    platforms.push(...eventLayout.platforms);
  }

  // --------------------------------------------------------------------------
  // 4. PARKOUR GAUNTLET ROOM (Path of Pain — ZERO Bounce Under Shafts!)
  // --------------------------------------------------------------------------
  else if (node.kind === 'parkour') {
    name = '绒锋试炼长廊 · PATH OF PAIN';
    subtitle = 'WHITE PALACE SAWBLADE GAUNTLET';
    theme = 'pathOfPain';
    bench = { x: 98, y: floorY };
    introCutscene = {
      targetX: 960,
      targetY: floorY - 210,
      holdMs: 1200,
      label: '绒锋试炼长廊 · PATH OF PAIN',
    };

    const sawSpeedScale = (0.94 + rng.next() * 0.16) * (1 + (stage - 1) * 0.08);
    const diagFlip = rng.next() > 0.5;
    const altPattern = rng.next() > 0.5;

    // Start Sanctuary (x = 0..260, solid floor at floorY)
    platforms.push({ x: 0, y: floorY, w: 260, h: FLOOR_H });
    // Chasm bottom floor (x = 260..1660, lined with continuous spikes)
    platforms.push({ x: 260, y: height - 26, w: 1400, h: 26 });

    // Reward Sanctuary (x = 1660..2040, solid floor at floorY, carved ONLY if hasDown at 1760..1880!)
    if (downShaft) {
      platforms.push({ x: 1660, y: floorY, w: downShaft.minX - 1660, h: FLOOR_H });
      platforms.push({ x: downShaft.maxX, y: floorY, w: width - downShaft.maxX, h: FLOOR_H });
    } else {
      platforms.push({ x: 1660, y: floorY, w: width - 1660, h: FLOOR_H });
    }

    // === STAGE 1 (x = 290..760): Bouncy Mushroom & Moving Sawblade Chasm ===
    // All bounce mushrooms sit strictly inside x = 310..1530 (> 200px away from 1760..1880 shaft!)
    platforms.push(
      { x: 318, y: floorY - 36, w: 68, h: 16, bounce: true },
      { x: 432, y: floorY - 104, w: 80, h: 16 },
      { x: 556, y: floorY - 76, w: 68, h: 16, bounce: true },
      { x: 668, y: floorY - 142, w: 78, h: 16 }
    );

    // Checkpoint 1 Island (x = 776..896)
    platforms.push({ x: 776, y: floorY - 142, w: 120, h: 22 });

    // === STAGE 2 (x = 930..1280): Arched Sawblade Corridor + Pogo Spikes ===
    platforms.push(
      { x: 938, y: floorY - 196, w: 78, h: 16 },
      { x: 1054, y: floorY - 242, w: 82, h: 16 },
      // Lower pogo-spike bar + rescue bouncer
      { x: 1028, y: floorY - 112, w: 132, h: 16 },
      { x: 1188, y: floorY - 178, w: 64, h: 16, bounce: true }
    );

    // Checkpoint 2 Island (x = 1280..1400)
    platforms.push({ x: 1280, y: floorY - 216, w: 120, h: 22 });

    // === STAGE 3 (x = 1434..1646): Twin Sawblade Descent into Reward Sanctuary ===
    platforms.push(
      { x: 1448, y: altPattern ? floorY - 168 : floorY - 192, w: 70, h: 16 },
      { x: 1540, y: floorY - 96, w: 64, h: 16, bounce: true },
      { x: 1568, y: floorY - 184, w: 66, h: 16, oneWay: true }
    );

    // Chasm spike beds + mid-air pogo spike strip
    spikes.push(
      { x: 264, y: height - 38, w: 508, h: 12 },
      { x: 776, y: height - 38, w: 500, h: 12 },
      { x: 1280, y: height - 38, w: 376, h: 12 },
      { x: 1034, y: floorY - 124, w: 120, h: 12 }
    );

    // Spinning White Palace Sawblades
    sawblades.push(
      {
        id: `${node.id}_saw1`,
        x: 394,
        y: floorY - 168,
        endX: 544,
        endY: floorY - 168,
        radius: 19,
        speed: 1.5 * sawSpeedScale,
        phase: rng.next() * Math.PI,
      },
      {
        id: `${node.id}_saw2`,
        x: 636,
        y: floorY - 210,
        endX: 636,
        endY: floorY - 82,
        radius: 19,
        speed: 1.45 * sawSpeedScale,
        phase: rng.next() * Math.PI,
      },
      {
        id: `${node.id}_saw3`,
        x: 974,
        y: floorY - 284,
        radius: 19,
        phase: 0.4,
      },
      {
        id: `${node.id}_saw4`,
        x: diagFlip ? 1020 : 1148,
        y: diagFlip ? floorY - 168 : floorY - 294,
        endX: diagFlip ? 1148 : 1020,
        endY: diagFlip ? floorY - 294 : floorY - 168,
        radius: 18,
        speed: 1.42 * sawSpeedScale,
        phase: rng.next() * Math.PI,
      },
      {
        id: `${node.id}_saw5`,
        x: 1222,
        y: floorY - 286,
        endX: 1324,
        endY: floorY - 286,
        radius: 18,
        speed: 1.62 * sawSpeedScale,
        phase: rng.next() * Math.PI,
      },
      {
        id: `${node.id}_saw6`,
        x: 1514,
        y: floorY - 246,
        endX: 1514,
        endY: floorY - 144,
        radius: 18,
        speed: 1.68 * sawSpeedScale,
        phase: rng.next() * Math.PI,
      },
      {
        id: `${node.id}_saw7`,
        x: 1626,
        y: floorY - 118,
        radius: 19,
        phase: 1.1,
      }
    );

    // 4 Gothic Lantern Checkpoints
    checkpoints.push(
      { id: `${node.id}_cp0`, x: 214, y: floorY },
      { id: `${node.id}_cp1`, x: 836, y: floorY - 142 },
      { id: `${node.id}_cp2`, x: 1340, y: floorY - 216 },
      { id: `${node.id}_cp3`, x: 1696, y: floorY }
    );

    // Parkour Reward Weapon Chest cleanly placed on solid floor inside Reward Sanctuary (never over shaft!)
    const chestX = downShaft ? 1954 : 1860;
    const rewardRarity: ChestRarity = stage >= 2 ? 'legendary' : 'epic';
    chests.push({
      id: `chest_parkour_${stage}_${subFloor}`,
      x: chestX,
      y: floorY,
      tier: rarityToLegacyChestTier(rewardRarity),
      kind: 'weapon',
      rarity: rewardRarity,
      label: formatChestLabel('weapon', rewardRarity, '试炼秘藏'),
    });
  }

  // --------------------------------------------------------------------------
  // 5. PORTAL ROOM (X-1 .. X-4 — 256 Procedural Portal Hall Layouts)
  // --------------------------------------------------------------------------
  else if (node.kind === 'portal') {
    name = cfg.portalName.name;
    subtitle = cfg.portalName.subtitle;
    theme = cfg.portalName.theme;

    const nextFloorCode = `${stage}-${subFloor + 1}`;
    const portalX = Math.min(width - 140, Math.max(downShaft ? downShaft.maxX + 180 : 920, Math.round(width * 0.76)));
    portal = {
      x: portalX,
      y: floorY,
      label: `前往 ${nextFloorCode} 层`,
    };

    const portalLayout = generateVariedRoomLayout({
      roomId: node.id,
      kind: 'portal',
      width,
      height,
      floorY,
      stage,
      biome,
      hasLeft,
      hasRight,
      hasUp,
      hasDown,
      shafts,
      protectedPoints: [{ x: portalX, y: floorY, padX: 190, padY: 150 }],
      rng,
    });
    platforms.push(...portalLayout.platforms);
    spikes.push(...portalLayout.spikes);
    traps.push(...portalLayout.traps);

    // Portal guardian squad (3-4 enemies)
    const leftMin = safeWingLeft(0);
    const leftMax = downShaft ? downShaft.minX - 48 : Math.round(width * 0.45);
    const rightMin = downShaft ? downShaft.maxX + 64 : Math.round(width * 0.55);
    const rightMax = safeWingRight(0);

    if (leftMax - leftMin >= 140) {
      enemies.push(
        makeFloorEnemy(
          `${node.id}_g1`,
          'knight',
          (leftMin + leftMax) * 0.5,
          floorY,
          leftMin,
          leftMax,
          floorDepth,
          false
        )
      );
    }
    if (rightMax - rightMin >= 140) {
      enemies.push(
        makeFloorEnemy(
          `${node.id}_g2`,
          stage >= 2 ? 'knight' : 'beetle',
          (rightMin + rightMax) * 0.5,
          floorY,
          rightMin,
          rightMax,
          floorDepth,
          false
        )
      );
    }
    enemies.push(
      makeAirEnemy(
        `${node.id}_g3`,
        'mageBug',
        Math.round(width * 0.36),
        floorY - 186,
        180,
        Math.round(width * 0.52),
        floorDepth,
        false
      ),
      makeAirEnemy(
        `${node.id}_g4`,
        'fly',
        Math.round(width * 0.68),
        floorY - 210,
        Math.round(width * 0.52),
        width - 140,
        floorDepth,
        false
      )
    );
  }

  // --------------------------------------------------------------------------
  // 6. BOSS ARENA ROOM (1-5, 2-5, 3-5 — 256 Procedural Arena Layouts, 0 Traps)
  // --------------------------------------------------------------------------
  else if (node.kind === 'boss') {
    name = cfg.bossName;
    subtitle = cfg.bossSubtitle;
    theme = cfg.bossTheme;
    bossVariant = cfg.bossVariant;

    const bossHp = cfg.bossBaseHp + rng.int(0, stage === 1 ? 4 : stage === 2 ? 6 : 8);
    introCutscene = {
      targetX: Math.round(width * 0.68),
      targetY: floorY - 96,
      holdMs: 1450,
      label: cfg.bossName,
    };

    const bossLayout = generateVariedRoomLayout({
      roomId: node.id,
      kind: 'boss',
      width,
      height,
      floorY,
      stage,
      biome,
      hasLeft,
      hasRight,
      hasUp,
      hasDown,
      shafts,
      protectedPoints: [
        { x: Math.round(width * 0.68), y: floorY, padX: 110, padY: 120 },
        { x: width - 252, y: floorY, padX: 160, padY: 130 },
        { x: width - 128, y: floorY, padX: 160, padY: 130 },
      ],
      rng,
    });
    platforms.push(...bossLayout.platforms);

    // Boss Spawn
    enemies.push({
      id: `boss_${stage}_${bossVariant}`,
      kind: 'boss',
      x: Math.round(width * 0.68),
      y: floorY - 44,
      patrolMin: downShaft ? Math.max(220, downShaft.maxX + 60) : 220,
      patrolMax: width - 160,
      hp: bossHp,
    });

    // Victory Legendary Weapon Chest + Post-Boss Stage Portal (both cleanly on solid east floor)
    chests.push({
      id: `chest_boss_${stage}`,
      x: width - 252,
      y: floorY,
      tier: 'legendary',
      kind: 'weapon',
      rarity: 'legendary',
      label: formatChestLabel('weapon', 'legendary', cfg.bossChestLabel),
    });

    portal = {
      x: width - 128,
      y: floorY,
      label: cfg.nextStageLabel,
      isFinalVictory: stage === 3,
    };
  }

  // --------------------------------------------------------------------------
  // 7. ELITE & COMBAT ARENAS (3,072 Procedural Layouts × 24-Biome Multi-Traps!)
  // --------------------------------------------------------------------------
  else {
    const isElite = node.kind === 'elite';
    if (isElite) {
      const preset = rng.pick(cfg.eliteNames);
      name = preset.name;
      subtitle = preset.subtitle;
      theme = preset.theme;
    } else {
      const preset = cfg.combatNames[combatNameCursor.idx % cfg.combatNames.length];
      combatNameCursor.idx++;
      name = preset.name;
      subtitle = preset.subtitle;
      theme = preset.theme;
    }

    const combatLayout = generateVariedRoomLayout({
      roomId: node.id,
      kind: isElite ? 'elite' : 'combat',
      width,
      height,
      floorY,
      stage,
      biome,
      hasLeft,
      hasRight,
      hasUp,
      hasDown,
      shafts,
      rng,
    });
    platforms.push(...combatLayout.platforms);
    spikes.push(...combatLayout.spikes);
    traps.push(...combatLayout.traps);

    // Normal combat rooms & Elite arenas now spawn chests ONLY upon room clear:
    // - Combat room cleared -> 1 Gold Chest (rarity scaled by progress)
    // - Elite room cleared  -> 2 Chests (1 Weapon Chest + 1 Gold Chest)
    void combatChestAssigned;
    void combatLayout.chestSlots;

    // Enemy Waves (scaled by floorDepth & elite multiplier)
    const leftMin = safeWingLeft(0);
    const leftMax = downShaft ? Math.max(leftMin + 130, downShaft.minX - 48) : Math.round(width * 0.44);
    const rightMin = downShaft ? Math.min(width - 220, downShaft.maxX + 64) : Math.round(width * 0.56);
    const rightMax = safeWingRight(0);

    if (isElite) {
      enemies.push(
        makeFloorEnemy(
          `${node.id}_el1`,
          'knight',
          (leftMin + leftMax) * 0.5,
          floorY,
          leftMin,
          leftMax,
          floorDepth,
          true
        ),
        makeFloorEnemy(
          `${node.id}_el2`,
          'knight',
          (rightMin + rightMax) * 0.5,
          floorY,
          rightMin,
          rightMax,
          floorDepth,
          true
        ),
        makeAirEnemy(
          `${node.id}_el3`,
          'mageBug',
          Math.round(width * 0.34),
          floorY - 210,
          170,
          Math.round(width * 0.5),
          floorDepth,
          true
        ),
        makeAirEnemy(
          `${node.id}_el4`,
          'mageBug',
          Math.round(width * 0.66),
          floorY - 210,
          Math.round(width * 0.5),
          width - 170,
          floorDepth,
          true
        ),
        makeAirEnemy(
          `${node.id}_el5`,
          'fly',
          Math.round(width * 0.5),
          floorY - 280,
          Math.round(width * 0.3),
          Math.round(width * 0.7),
          floorDepth,
          true
        )
      );
    } else {
      const groundKindA: 'beetle' | 'knight' =
        floorDepth >= 4 || rng.next() > 0.55 ? 'knight' : 'beetle';
      const groundKindB: 'beetle' | 'knight' =
        floorDepth >= 7 || rng.next() > 0.45 ? 'knight' : 'beetle';

      enemies.push(
        makeFloorEnemy(
          `${node.id}_c1`,
          groundKindA,
          (leftMin + leftMax) * 0.5,
          floorY,
          leftMin,
          leftMax,
          floorDepth,
          false
        ),
        makeFloorEnemy(
          `${node.id}_c2`,
          groundKindB,
          (rightMin + rightMax) * 0.5,
          floorY,
          rightMin,
          rightMax,
          floorDepth,
          false
        ),
        makeAirEnemy(
          `${node.id}_c3`,
          rng.next() > 0.45 ? 'mageBug' : 'fly',
          Math.round(width * 0.32),
          floorY - 190,
          160,
          Math.round(width * 0.52),
          floorDepth,
          false
        ),
        makeAirEnemy(
          `${node.id}_c4`,
          floorDepth >= 3 && rng.next() > 0.4 ? 'mageBug' : 'fly',
          Math.round(width * 0.68),
          floorY - 180,
          Math.round(width * 0.48),
          width - 160,
          floorDepth,
          false
        )
      );
      if (floorDepth >= 5 || rng.next() > 0.5) {
        enemies.push(
          makeAirEnemy(
            `${node.id}_c5`,
            'fly',
            Math.round(width * 0.5),
            floorY - 260,
            Math.round(width * 0.28),
            Math.round(width * 0.72),
            floorDepth,
            false
          )
        );
      }
    }
  }

/**
 * STRICT GEOMETRY SANITIZER (Zero Overlapping/Stacked Platforms, Protected Top-Hole Catch Deck,
 * Sculpted Hollow Knight / Dead Cells Solid Terrain Support & Zero Chest/Shrine Clipping!):
 * 1. Keeps all outer shell slabs (ceiling/walls/floor) untouched.
 * 2. Preserves `protectedCatchDeck` directly under `upShaft` 100% UNCONDITIONALLY so dropping
 *    from an upper room NEVER plummets straight to the floor!
 * 3. Allows sculpted floor-anchored solid terraces (`y + h === floorY`, height <= 128px) and
 *    ceiling-anchored masonry vaults (`y <= CEIL_H + 8`) while protecting doorway & shaft clearances.
 * 4. Runs BFS jump-reachability validation so 100% of `hasUp` rooms are mathematically climbable!
 */
function sanitizeRoomGeometry(
  platforms: DungeonPlatform[],
  width: number,
  floorY: number,
  shafts: Array<{ minX: number; maxX: number }>,
  upShaft: { minX: number; maxX: number } | undefined,
  downShaft: { minX: number; maxX: number } | undefined,
  protectedCatchDeck: DungeonPlatform | undefined,
  chests: DungeonChest[],
  weaponPedestals: WeaponChoicePedestal[] | undefined,
  bench: { x: number; y: number } | undefined,
  portal: FloorPortal | undefined,
  eventShrine: RoomEventShrine | undefined
): DungeonPlatform[] {
  const shellPlats: DungeonPlatform[] = [];
  const interiorPlats: DungeonPlatform[] = [];

  for (const p of platforms) {
    const isCeiling = p.y <= 4;
    const isWall = (p.x <= 2 || p.x + p.w >= width - 2) && p.h >= 60;
    const isFloor = p.y >= floorY - 2;
    const isCatch =
      protectedCatchDeck !== undefined &&
      p.x === protectedCatchDeck.x &&
      p.y === protectedCatchDeck.y &&
      p.w === protectedCatchDeck.w;
    if (isCeiling || isWall || isFloor) {
      shellPlats.push(p);
    } else if (!isCatch) {
      interiorPlats.push(p);
    }
  }

  // Place protected top-hole catch deck FIRST so it is NEVER deleted or crowded!
  const accepted: DungeonPlatform[] = [];
  if (protectedCatchDeck) {
    accepted.push({ ...protectedCatchDeck, oneWay: true, bounce: undefined });
  }

  // Filter interior platforms for strict non-overlap & clean vertical breathing room (>= 48px)
  for (const raw of interiorPlats) {
    const x0 = Math.max(WALL_W + 8, Math.round(raw.x));
    const x1 = Math.min(width - WALL_W - 8, Math.round(raw.x + raw.w));
    const w = x1 - x0;
    const y = Math.round(raw.y);
    const h = Math.max(12, Math.round(raw.h));
    const isSolid = !raw.oneWay && !raw.bounce;
    const isFloorTerrace = isSolid && Math.abs(y + h - floorY) <= 4 && h >= 28 && h <= 128;
    const isCeilingVault = isSolid && y <= CEIL_H + 8 && y + h <= floorY - 122 && h >= 36;

    if (w < (isCeilingVault ? 28 : 54)) continue;

    // Regular floating decks must stay clear of ceiling & floor;
    // sculpted floor terraces & ceiling vaults anchor flush cleanly!
    if (!isFloorTerrace && !isCeilingVault) {
      if (y < CEIL_H + 50 || y + h > floorY - 46) continue;
    }

    // Never block horizontal entry doorway corridors with solid blocks!
    if (isSolid && y + h > floorY - 122 && (x0 < 164 || x1 > width - 164)) {
      continue;
    }
    // Never block a floor drop shaft or its flanking up-exit landing aprons near the bottom!
    if (downShaft && y + h > floorY - 104 && overlapsRange(x0, x1, downShaft.minX - 76, downShaft.maxX + 76)) {
      continue;
    }
    // Never place solid masonry across an upper shaft column!
    if (upShaft && isSolid && overlapsRange(x0, x1, upShaft.minX - 28, upShaft.maxX + 28)) {
      continue;
    }
    // Never clutter directly above or right inside the protected top-hole catch deck!
    if (
      protectedCatchDeck &&
      y < protectedCatchDeck.y + 52 &&
      overlapsRange(x0, x1, protectedCatchDeck.x - 10, protectedCatchDeck.x + protectedCatchDeck.w + 10)
    ) {
      continue;
    }

    let conflicts = false;
    for (const q of accepted) {
      const qIsSolid = !q.oneWay && !q.bounce;
      const qIsFloorTerrace = qIsSolid && Math.abs(q.y + q.h - floorY) <= 4;
      // Allow two stepped solid floor terraces to sit flush side-by-side without horizontal gap!
      const hPad = isFloorTerrace && qIsFloorTerrace ? 0 : 8;
      const hOverlap = x0 < q.x + q.w + hPad && x1 + hPad > q.x;
      if (!hOverlap) continue;
      // Reject if overlapping vertically OR stacked closer than 48px!
      const vDist = Math.abs(y - q.y);
      const vOverlap = y < q.y + q.h + 12 && y + h + 12 > q.y;
      if (vOverlap || vDist < 48) {
        conflicts = true;
        break;
      }
    }
    if (conflicts) continue;

    accepted.push({
      x: x0,
      y,
      w,
      h,
      oneWay: raw.oneWay ?? true,
      ...(raw.bounce ? { bounce: true } : {}),
    });
  }

  // Helper: check if a floor X lies on solid floor (not over downShaft, clear of walls)
  const clampSafeFloorX = (rawX: number): number => {
    let fx = Math.max(WALL_W + 96, Math.min(width - WALL_W - 96, Math.round(rawX)));
    if (downShaft && fx >= downShaft.minX - 42 && fx <= downShaft.maxX + 42) {
      fx = downShaft.minX > width - downShaft.maxX ? downShaft.minX - 72 : downShaft.maxX + 72;
    }
    return Math.max(WALL_W + 96, Math.min(width - WALL_W - 96, fx));
  };

  // Validate & snap every chest onto an actual accepted platform OR clean solid floor!
  for (const ch of chests) {
    // Check if resting cleanly on an accepted interior platform (excluding top catch deck)
    let support = accepted.find(
      (p) =>
        !p.bounce &&
        (!protectedCatchDeck || p.y !== protectedCatchDeck.y || p.x !== protectedCatchDeck.x) &&
        ch.x >= p.x + 22 &&
        ch.x <= p.x + p.w - 22 &&
        Math.abs(p.y - ch.y) <= 18
    );
    if (support) {
      ch.y = support.y;
    } else if (Math.abs(ch.y - floorY) <= 18 && (!downShaft || ch.x < downShaft.minX - 36 || ch.x > downShaft.maxX + 36)) {
      ch.y = floorY;
    } else {
      // Relocate cleanly onto the nearest wide non-bounce platform or solid floor!
      support = accepted.find(
        (p) =>
          !p.bounce &&
          p.w >= 96 &&
          p.y >= CEIL_H + 135 &&
          (!protectedCatchDeck || p.y !== protectedCatchDeck.y || p.x !== protectedCatchDeck.x)
      );
      if (support) {
        ch.x = Math.round(support.x + support.w * 0.5);
        ch.y = support.y;
      } else {
        ch.x = clampSafeFloorX(ch.x);
        ch.y = floorY;
      }
    }
  }

  // Build strict headroom clearance boxes for every interactable (ZERO platforms may cut through!)
  const headroomBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (const ch of chests) {
    headroomBoxes.push({ x: ch.x - 38, y: ch.y - 64, w: 76, h: 62 });
  }
  for (const ped of weaponPedestals ?? []) {
    headroomBoxes.push({ x: ped.x - 28, y: ped.y - 58, w: 56, h: 56 });
  }
  if (bench) {
    headroomBoxes.push({ x: bench.x - 32, y: bench.y - 54, w: 64, h: 52 });
  }
  if (portal) {
    headroomBoxes.push({ x: portal.x - 42, y: portal.y - 84, w: 84, h: 82 });
  }
  if (eventShrine) {
    headroomBoxes.push({ x: eventShrine.x - 44, y: eventShrine.y - 78, w: 88, h: 76 });
  }

  const finalInterior = accepted.filter((p) => {
    // NEVER delete the protected top-hole landing deck!
    if (
      protectedCatchDeck &&
      p.x === protectedCatchDeck.x &&
      p.y === protectedCatchDeck.y &&
      p.w === protectedCatchDeck.w
    ) {
      return true;
    }
    for (const box of headroomBoxes) {
      // Never cut through an interactable's body/headroom!
      if (p.x < box.x + box.w && p.x + p.w > box.x && p.y < box.y + box.h && p.y + p.h > box.y) {
        return false;
      }
    }
    return true;
  });

  const safeNoBounce = enforceNoBounceNearShafts([...shellPlats, ...finalInterior], shafts);
  const patched = verifyAndPatchVerticalReachability(
    safeNoBounce,
    protectedCatchDeck,
    width,
    floorY,
    WALL_W,
    downShaft
  );

  // BZ P1-4: Verify BFS jump-reachability from floor to every elevated chest under MAX_JUMP_UP = 132.
  // If any chest's supporting surface is unreachable (e.g., Treasure Vault chest 154px above bare floor),
  // insert a safe `oneWay: true` stepping ledge ~76px below the chest (centered and clamped inside room).
  if (chests.length > 0) {
    const CHEST_MAX_JUMP_UP = 132;
    const CHEST_MAX_BOUNCE_UP = 215;
    const CHEST_MAX_HORIZ_GAP = 195;

    type ChestWalkSurface = { x0: number; x1: number; y: number; isFloor: boolean; isBounce: boolean };
    const buildChestSurfaces = (list: DungeonPlatform[]): ChestWalkSurface[] => {
      const out: ChestWalkSurface[] = [];
      for (const p of list) {
        if (p.y <= 32) continue;
        if ((p.x <= 2 || p.x + p.w >= width - 2) && p.h >= 60 && p.y < floorY - 8) continue;
        if (p.w < 44) continue;
        out.push({
          x0: p.x,
          x1: p.x + p.w,
          y: p.y,
          isFloor: p.y >= floorY - 4,
          isBounce: Boolean(p.bounce),
        });
      }
      return out;
    };
    const canJumpSurface = (from: ChestWalkSurface, to: ChestWalkSurface): boolean => {
      const dy = from.y - to.y;
      const maxUp = from.isBounce ? CHEST_MAX_BOUNCE_UP : CHEST_MAX_JUMP_UP;
      if (dy > maxUp) return false;
      const hGap = Math.max(0, Math.max(from.x0 - to.x1, to.x0 - from.x1));
      const allowedH = dy > 100 ? CHEST_MAX_HORIZ_GAP - 45 : CHEST_MAX_HORIZ_GAP;
      return hGap <= allowedH;
    };

    for (const ch of chests) {
      if (ch.y >= floorY - 4) continue;
      let targetX = ch.x;
      let targetY = ch.y;

      for (let attempt = 0; attempt < 3; attempt++) {
        const surfaces = buildChestSurfaces(patched);
        const visited = new Set<number>();
        const queue: number[] = [];
        surfaces.forEach((s, idx) => {
          if (s.isFloor) {
            visited.add(idx);
            queue.push(idx);
          }
        });
        let chestReached = false;
        while (queue.length > 0) {
          const curIdx = queue.shift()!;
          const cur = surfaces[curIdx];
          if (cur.x0 - 8 <= ch.x && ch.x <= cur.x1 + 8 && Math.abs(cur.y - ch.y) <= 18) {
            chestReached = true;
            break;
          }
          for (let nxt = 0; nxt < surfaces.length; nxt++) {
            if (visited.has(nxt)) continue;
            if (canJumpSurface(cur, surfaces[nxt])) {
              visited.add(nxt);
              queue.push(nxt);
            }
          }
        }
        if (chestReached) break;

        const ledgeW = 132;
        const ledgeY = Math.min(floorY - 52, Math.max(CEIL_H + 56, Math.round(targetY + 76)));
        let ledgeX = Math.max(
          WALL_W + 20,
          Math.min(width - WALL_W - ledgeW - 20, Math.round(targetX - ledgeW * 0.5))
        );
        if (
          downShaft &&
          ledgeY > floorY - 104 &&
          overlapsRange(ledgeX, ledgeX + ledgeW, downShaft.minX - 14, downShaft.maxX + 14)
        ) {
          const leftAlt = downShaft.minX - ledgeW - 20;
          const rightAlt = downShaft.maxX + 20;
          ledgeX =
            leftAlt >= WALL_W + 20
              ? leftAlt
              : Math.min(width - WALL_W - ledgeW - 20, rightAlt);
        }
        // Nudge clear of any interactable headroom box if directly underneath
        for (const box of headroomBoxes) {
          if (
            ledgeX < box.x + box.w &&
            ledgeX + ledgeW > box.x &&
            ledgeY < box.y + box.h &&
            ledgeY + 14 > box.y
          ) {
            const leftNudge = box.x - ledgeW - 6;
            const rightNudge = box.x + box.w + 6;
            if (leftNudge >= WALL_W + 20 && Math.abs(leftNudge + ledgeW * 0.5 - targetX) <= 145) {
              ledgeX = leftNudge;
            } else if (
              rightNudge + ledgeW <= width - WALL_W - 20 &&
              Math.abs(rightNudge + ledgeW * 0.5 - targetX) <= 145
            ) {
              ledgeX = rightNudge;
            }
          }
        }
        patched.push({
          x: Math.round(ledgeX),
          y: ledgeY,
          w: ledgeW,
          h: 14,
          oneWay: true,
        });
        targetY = ledgeY;
        targetX = Math.round(ledgeX + ledgeW * 0.5);
      }
    }
  }

  return patched;
}

  // Strictly enforce ZERO overlapping/stacked platforms, ZERO chest/shrine clipping,
  // GUARANTEED top-hole landing deck, BFS climbability & ZERO bounce pads near shafts!
  const safePlatforms =
    node.kind === 'parkour'
      ? enforceNoBounceNearShafts(platforms, shafts)
      : sanitizeRoomGeometry(
          platforms,
          width,
          floorY,
          shafts,
          upShaft,
          downShaft,
          protectedCatchDeck,
          chests,
          weaponPedestals,
          bench,
          portal,
          eventShrine
        );

  // Guarantee ZERO ground enemies or bosses spawn buried inside accepted solid floor terraces
  // and clamp patrol ranges cleanly onto their terrace or out of solid terrace side walls.
  const solidInteriorBlocks = safePlatforms.filter(
    (p) =>
      !p.oneWay &&
      !p.bounce &&
      p.y > 4 &&
      p.y < floorY - 2 &&
      !((p.x <= 2 || p.x + p.w >= width - 2) && p.h >= 60)
  );
  if (solidInteriorBlocks.length > 0 && enemies.length > 0) {
    for (const e of enemies) {
      if (e.kind !== 'beetle' && e.kind !== 'knight' && e.kind !== 'boss') continue;
      const halfH = e.kind === 'boss' ? 44 : e.kind === 'knight' ? 20 : 18;
      const halfW = e.kind === 'boss' ? 28 : e.kind === 'knight' ? 14 : 12;
      const bodyTop = e.y - halfH;
      const bodyBot = e.y + halfH;

      const overlapping = solidInteriorBlocks
        .filter(
          (p) =>
            e.x + halfW > p.x &&
            e.x - halfW < p.x + p.w &&
            bodyBot > p.y &&
            bodyTop < p.y + p.h
        )
        .sort((a, b) => a.y - b.y);

      if (overlapping.length > 0) {
        const host = overlapping[0];
        e.y = Math.round(host.y - halfH);
        const minX = Math.round(host.x + 12);
        const maxX = Math.round(host.x + host.w - 12);
        const safePad = Math.min(Math.max(12, halfW), Math.floor(host.w * 0.45));
        const safeMinX = Math.round(host.x + safePad);
        const safeMaxX = Math.round(host.x + host.w - safePad);
        if (safeMinX <= safeMaxX) {
          e.x = Math.max(safeMinX, Math.min(safeMaxX, e.x));
        } else {
          e.x = Math.round(host.x + host.w * 0.5);
        }
        if (minX <= maxX) {
          e.patrolMin = Math.max(minX, Math.min(e.x, e.patrolMin));
          e.patrolMax = Math.min(maxX, Math.max(e.x, e.patrolMax));
        } else {
          e.patrolMin = e.x;
          e.patrolMax = e.x;
        }
      }

      // Clamp patrol range (and spawn X if flush against a taller adjacent step) out of solid walls
      // at the enemy's final vertical band!
      const finalTop = e.y - halfH;
      const finalBot = e.y + halfH;
      const wallMargin = halfW + 4;
      for (const p of solidInteriorBlocks) {
        if (finalBot <= p.y || finalTop >= p.y + p.h) continue;
        if (p.x + p.w <= e.x) {
          e.patrolMin = Math.max(e.patrolMin, Math.round(p.x + p.w + wallMargin));
        } else if (p.x >= e.x) {
          e.patrolMax = Math.min(e.patrolMax, Math.round(p.x - wallMargin));
        }
      }
      if (e.patrolMin > e.x) e.patrolMin = e.x;
      if (e.patrolMax < e.x) e.patrolMax = e.x;
    }
  }
  const finalSafeZones: SafeZoneRect[] = [
    // Left & right doorway landing corridors (200px wide, 210px tall)
    { x: 0, y: floorY - 210, w: 200, h: 240 },
    { x: width - 200, y: floorY - 210, w: 200, h: 240 },
  ];
  for (const s of shafts) {
    finalSafeZones.push({ x: s.minX - 110, y: 0, w: s.maxX - s.minX + 220, h: height });
  }
  if (bench) {
    finalSafeZones.push({ x: bench.x - 140, y: bench.y - 140, w: 280, h: 180 });
  }
  if (portal) {
    finalSafeZones.push({ x: portal.x - 165, y: portal.y - 160, w: 330, h: 200 });
  }
  if (eventShrine) {
    finalSafeZones.push({ x: eventShrine.x - 150, y: eventShrine.y - 140, w: 300, h: 180 });
  }
  for (const ch of chests) {
    finalSafeZones.push({ x: ch.x - 110, y: ch.y - 110, w: 220, h: 140 });
  }
  for (const ped of weaponPedestals ?? []) {
    finalSafeZones.push({ x: ped.x - 110, y: ped.y - 120, w: 220, h: 150 });
  }

  // Reconcile traps against final sanitized `safePlatforms` BEFORE safe-zone filtering:
  // eliminate mid-air floating upward vents, thin-air crushers, and buried laser gates!
  let reconciledTraps: BiomeTrap[] = traps;
  if (node.kind !== 'parkour' && traps.length > 0) {
    const survivingSolidTerraces = solidInteriorBlocks.filter((p) => p.y > CEIL_H + 16);
    const survivingCeilingVaults = solidInteriorBlocks.filter((p) => p.y <= CEIL_H + 16);
    const survivingFloorSlabs = safePlatforms.filter(
      (p) => !p.oneWay && !p.bounce && p.y >= floorY - 2
    );
    const isPointBuriedInSolid = (px: number, py: number): boolean =>
      solidInteriorBlocks.some(
        (p) => px >= p.x && px <= p.x + p.w && py > p.y + 1 && py < p.y + p.h - 1
      );

    const nextTraps: BiomeTrap[] = [];
    for (const tr of traps) {
      if (tr.kind === 'flameVent') {
        if (!tr.dir || tr.dir === 'up') {
          const overlapping = survivingSolidTerraces.filter(
            (p) => p.x < tr.x + tr.width - 2 && p.x + p.w > tr.x + 2
          );
          if (overlapping.length > 0) {
            const topY = Math.round(Math.min(...overlapping.map((p) => p.y)));
            if (topY > CEIL_H + 40) {
              nextTraps.push({ ...tr, y: topY });
            }
          } else {
            const hasFloorSupport = survivingFloorSlabs.some(
              (p) => p.x < tr.x + tr.width - 2 && p.x + p.w > tr.x + 2
            );
            if (hasFloorSupport) {
              nextTraps.push({ ...tr, y: floorY });
            }
          }
        } else {
          const overlappingVaults = survivingCeilingVaults.filter(
            (p) => p.x < tr.x + tr.width - 2 && p.x + p.w > tr.x + 2
          );
          const targetY =
            overlappingVaults.length > 0
              ? Math.round(Math.max(...overlappingVaults.map((p) => p.y + p.h)))
              : CEIL_H + 2;
          if (targetY < floorY - 64) {
            nextTraps.push({ ...tr, y: targetY });
          }
        }
      } else if (tr.kind === 'crusher') {
        const buriedAtTop = survivingSolidTerraces.some(
          (p) =>
            p.x < tr.x + tr.w - 2 &&
            p.x + p.w > tr.x + 2 &&
            p.y < tr.topY + tr.h &&
            p.y + p.h > tr.topY
        );
        if (buriedAtTop) continue;

        const overlappingSolidBelow = survivingSolidTerraces.filter(
          (p) => p.x < tr.x + tr.w - 2 && p.x + p.w > tr.x + 2 && p.y >= tr.topY + tr.h
        );
        const highestSolidBelow =
          overlappingSolidBelow.length > 0
            ? Math.round(Math.min(...overlappingSolidBelow.map((p) => p.y)))
            : floorY;

        const origSurfaceY = tr.bottomY + tr.h + 7;
        const origSupportPlat = safePlatforms.find(
          (p) =>
            !p.bounce &&
            p.x < tr.x + tr.w - 4 &&
            p.x + p.w > tr.x + 4 &&
            Math.abs(p.y - origSurfaceY) <= 10
        );

        let targetSurfaceY: number;
        if (origSupportPlat && origSupportPlat.y <= highestSolidBelow + 2) {
          targetSurfaceY = Math.round(origSupportPlat.y);
        } else {
          targetSurfaceY = highestSolidBelow;
        }

        if (targetSurfaceY >= floorY - 2) {
          const hasFloorSupport = survivingFloorSlabs.some(
            (p) => p.x < tr.x + tr.w - 2 && p.x + p.w > tr.x + 2
          );
          if (!hasFloorSupport) continue;
        }

        const newBottomY = Math.round(targetSurfaceY - tr.h - 7);
        if (newBottomY - tr.topY < 48) continue;
        nextTraps.push({ ...tr, bottomY: newBottomY });
      } else if (tr.kind === 'laserGate') {
        if (Math.abs(tr.x1 - tr.x2) <= 2) {
          const lx = Math.round((tr.x1 + tr.x2) * 0.5);
          let topY = Math.round(Math.min(tr.y1, tr.y2));
          let botY = Math.round(Math.max(tr.y1, tr.y2));
          const blockers = solidInteriorBlocks
            .filter(
              (p) =>
                lx >= p.x - 3 &&
                lx <= p.x + p.w + 3 &&
                p.y + p.h > topY + 1 &&
                p.y < botY - 1
            )
            .sort((a, b) => a.y - b.y);

          if (blockers.length === 0) {
            if (botY - topY >= 56 && !isPointBuriedInSolid(tr.x1, tr.y1) && !isPointBuriedInSolid(tr.x2, tr.y2)) {
              nextTraps.push(tr);
            }
          } else {
            // Compute unobstructed vertical spans along [topY, botY] and keep the longest valid span
            const spans: Array<{ a: number; b: number }> = [];
            let cursor = topY;
            for (const p of blockers) {
              const segEnd = Math.round(p.y - 2);
              if (segEnd - cursor >= 56) {
                spans.push({ a: cursor, b: segEnd });
              }
              cursor = Math.max(cursor, Math.round(p.y + p.h + 2));
            }
            if (botY - cursor >= 56) {
              spans.push({ a: cursor, b: botY });
            }
            spans.sort((u, v) => v.b - v.a - (u.b - u.a));
            const best = spans[0];
            if (
              best &&
              !isPointBuriedInSolid(lx, best.a) &&
              !isPointBuriedInSolid(lx, best.b)
            ) {
              const reversed = tr.y1 > tr.y2;
              nextTraps.push({
                ...tr,
                x1: lx,
                x2: lx,
                y1: reversed ? best.b : best.a,
                y2: reversed ? best.a : best.b,
              });
            }
          }
        } else {
          if (!isPointBuriedInSolid(tr.x1, tr.y1) && !isPointBuriedInSolid(tr.x2, tr.y2)) {
            nextTraps.push(tr);
          }
        }
      } else {
        nextTraps.push(tr);
      }
    }
    reconciledTraps = nextTraps;
  }

  let safeSpikes = spikes;
  let safeTraps = reconciledTraps;
  if (node.kind !== 'parkour') {
    const filtered = filterSpikesAndTrapsSafe(
      filterSpikesSafeFromShaftsAndDoors(spikes, width, shafts, WALL_W + 176, WALL_W + 176),
      reconciledTraps,
      finalSafeZones
    );
    safeSpikes = filtered.spikes;
    safeTraps = filtered.traps;
  }

  return {
    id: node.id,
    name,
    subtitle,
    kind: node.kind,
    theme,
    width,
    height,
    gridX: node.gx,
    gridY: node.gy,
    platforms: safePlatforms,
    spikes: safeSpikes,
    sawblades,
    traps: safeTraps,
    checkpoints,
    chests,
    weaponPedestals,
    bench,
    eventShrine,
    portal,
    bossVariant,
    enemies,
    connections,
    exits: {},
    introCutscene,
  };
}

// ============================================================================
// Wire Exact Bidirectional Exits Between Connected Rooms
// ============================================================================
function wireRoomExits(rooms: Record<string, RoguelikeRoomDef>): void {
  for (const room of Object.values(rooms)) {
    const floorY = room.height - FLOOR_H;
    const shaft = getShaftBounds(room.id, room.width, room.kind);

    if (room.connections.left) {
      const nb = rooms[room.connections.left];
      const nbFloorY = nb.height - FLOOR_H;
      room.exits.left = {
        to: nb.id,
        spawnX: nb.width - 56,
        spawnY: nbFloorY - 4,
        minY: floorY - DOOR_H - 8,
        maxY: floorY + 4,
      };
    }

    if (room.connections.right) {
      const nb = rooms[room.connections.right];
      const nbFloorY = nb.height - FLOOR_H;
      room.exits.right = {
        to: nb.id,
        spawnX: 56,
        spawnY: nbFloorY - 4,
        minY: floorY - DOOR_H - 8,
        maxY: floorY + 4,
      };
    }

    if (room.connections.up) {
      const upper = rooms[room.connections.up];
      const upperFloorY = upper.height - FLOOR_H;
      const upperShaft = getShaftBounds(upper.id, upper.width, upper.kind);
      // Land squarely on the solid flat floor RIGHT BESIDE the upper room's floor opening!
      const canLandRight = upperShaft.maxX + 84 < upper.width - WALL_W;
      const spawnX = canLandRight ? upperShaft.maxX + 48 : upperShaft.minX - 48;
      const entryVx = canLandRight ? 1.5 : -1.5;

      // Elevate spawnY above any overlapping solid platform in upper.platforms so the player never spawns buried!
      let spawnY = upperFloorY - 4;
      const playerHalfW = 14;
      const playerBodyH = 40;
      for (let pass = 0; pass < 4; pass++) {
        let elevated = false;
        for (const plat of upper.platforms) {
          if (plat.oneWay || plat.bounce) continue;
          if (plat.y <= 4 || plat.y >= upperFloorY - 2) continue;
          if ((plat.x <= 2 || plat.x + plat.w >= upper.width - 2) && plat.h >= 60) continue;
          const hOverlap = spawnX + playerHalfW > plat.x && spawnX - playerHalfW < plat.x + plat.w;
          const vOverlap = spawnY > plat.y && spawnY - playerBodyH < plat.y + plat.h;
          if (hOverlap && vOverlap) {
            const nextY = Math.min(spawnY, plat.y - 4);
            if (nextY < spawnY) {
              spawnY = nextY;
              elevated = true;
            }
          }
        }
        if (!elevated) break;
      }

      room.exits.up = {
        to: upper.id,
        minX: shaft.minX - 4,
        maxX: shaft.maxX + 4,
        spawnX,
        spawnY,
        entryVx,
        entryVy: -3.2,
      };
    }

    if (room.connections.down) {
      const lower = rooms[room.connections.down];
      const lowerShaft = getShaftBounds(lower.id, lower.width, lower.kind);
      // Drop gently through the lower room's ceiling opening DIRECTLY ONTO the guaranteed
      // protected top-hole catch deck at y = 122 (NEVER plummeting straight to the floor!)
      room.exits.down = {
        to: lower.id,
        minX: shaft.minX - 4,
        maxX: shaft.maxX + 4,
        spawnX: lowerShaft.minX + Math.round(SHAFT_W / 2),
        spawnY: 66,
        entryVx: 0,
        entryVy: 1.3,
      };
    }
  }
}

export function getSafeRoomTeleportSpawn(rm: RoguelikeRoomDef): { x: number; y: number } {
  if (rm.kind === 'parkour') {
    if (rm.checkpoints && rm.checkpoints.length > 0) {
      return { x: Math.round(rm.checkpoints[0].x), y: Math.round(rm.checkpoints[0].y) };
    }
    if (rm.bench) {
      return { x: Math.round(rm.bench.x), y: Math.round(rm.bench.y) };
    }
    return { x: 108, y: rm.height - FLOOR_H };
  }

  const bottomFloorPlatform = rm.platforms
    .filter(
      (p) =>
        !p.oneWay &&
        !p.bounce &&
        p.y > rm.height * 0.5 &&
        p.y + p.h >= rm.height - 8 &&
        p.w >= 96
    )
    .sort((a, b) => b.w - a.w)[0];
  const floorY = bottomFloorPlatform ? bottomFloorPlatform.y : rm.height - FLOOR_H;
  const hasSolidFloorAt = (x: number, y: number): boolean =>
    rm.platforms.some(
      (p) =>
        !p.bounce &&
        x >= p.x + 22 &&
        x <= p.x + p.w - 22 &&
        Math.abs(p.y - y) <= 14
    );

  const isHazardClear = (x: number, y: number, padX = 140, padY = 110): boolean => {
    for (const sp of rm.spikes) {
      if (x + padX > sp.x && x - padX < sp.x + sp.w && y + 36 > sp.y - padY && y - padY < sp.y + sp.h) {
        return false;
      }
    }
    for (const saw of rm.sawblades) {
      const ex = saw.endX ?? saw.x;
      const ey = saw.endY ?? saw.y;
      const minX = Math.min(saw.x, ex) - saw.radius;
      const maxX = Math.max(saw.x, ex) + saw.radius;
      const minY = Math.min(saw.y, ey) - saw.radius;
      const maxY = Math.max(saw.y, ey) + saw.radius;
      if (x + padX > minX && x - padX < maxX && y + 36 > minY - padY && y - padY < maxY) {
        return false;
      }
    }
    for (const tr of rm.traps ?? []) {
      let minX = 0;
      let maxX = 0;
      let minY = 0;
      let maxY = 0;
      if (tr.kind === 'pendulum') {
        const reach = tr.armLength + tr.ballRadius;
        minX = tr.pivotX - reach;
        maxX = tr.pivotX + reach;
        minY = tr.pivotY;
        maxY = tr.pivotY + reach;
      } else if (tr.kind === 'flameVent') {
        minX = tr.x;
        maxX = tr.x + tr.width;
        minY = tr.dir === 'up' ? tr.y - tr.jetHeight : tr.y;
        maxY = tr.dir === 'up' ? tr.y : tr.y + tr.jetHeight;
      } else if (tr.kind === 'laserGate') {
        minX = Math.min(tr.x1, tr.x2) - 10;
        maxX = Math.max(tr.x1, tr.x2) + 10;
        minY = Math.min(tr.y1, tr.y2) - 10;
        maxY = Math.max(tr.y1, tr.y2) + 10;
      } else {
        minX = tr.x;
        maxX = tr.x + tr.w;
        minY = tr.topY;
        maxY = tr.bottomY + tr.h;
      }
      if (x + padX > minX && x - padX < maxX && y + 36 > minY - padY && y - padY < maxY) {
        return false;
      }
    }
    return true;
  };

  const candidates: Array<{ x: number; y: number }> = [];
  if (rm.bench) candidates.push({ x: Math.round(rm.bench.x), y: Math.round(rm.bench.y) });
  if (rm.eventShrine) candidates.push({ x: Math.round(rm.eventShrine.x), y: Math.round(rm.eventShrine.y) });
  if (rm.portal && rm.kind !== 'boss') {
    candidates.push({ x: Math.round(rm.portal.x), y: Math.round(rm.portal.y) });
  }
  if (rm.weaponPedestals && rm.weaponPedestals[0]) {
    candidates.push({ x: Math.round(rm.weaponPedestals[0].x), y: Math.round(rm.weaponPedestals[0].y) });
  }
  // Prefer left & right doorway safe corridors before room center!
  candidates.push({ x: 108, y: floorY });
  candidates.push({ x: rm.width - 108, y: floorY });
  for (const ch of rm.chests) {
    candidates.push({ x: Math.round(ch.x), y: Math.round(ch.y) });
  }
  // Scan evenly across solid floor platforms
  for (const frac of [0.22, 0.78, 0.35, 0.65, 0.5]) {
    candidates.push({ x: Math.round(rm.width * frac), y: floorY });
  }

  for (const pt of candidates) {
    if (hasSolidFloorAt(pt.x, pt.y) && isHazardClear(pt.x, pt.y, 140, 110)) {
      return pt;
    }
  }
  for (const pt of candidates) {
    if (hasSolidFloorAt(pt.x, pt.y) && isHazardClear(pt.x, pt.y, 70, 70)) {
      return pt;
    }
  }
  return { x: 108, y: floorY };
}

function enforceUniversalTeleportSafety(rooms: Record<string, RoguelikeRoomDef>): void {
  const incomingSpawns: Record<string, Array<{ x: number; y: number }>> = {};
  for (const room of Object.values(rooms)) {
    const exits = [room.exits.left, room.exits.right, room.exits.up, room.exits.down];
    for (const ex of exits) {
      if (!ex) continue;
      if (!incomingSpawns[ex.to]) incomingSpawns[ex.to] = [];
      incomingSpawns[ex.to].push({ x: ex.spawnX, y: ex.spawnY });
    }
  }

  for (const room of Object.values(rooms)) {
    if (room.kind === 'parkour') continue;

    // Guarantee sanctuary & reward rooms NEVER contain traps or floor spikes!
    if (
      room.kind === 'start' ||
      room.kind === 'treasure' ||
      room.kind === 'event' ||
      room.kind === 'portal'
    ) {
      room.spikes = [];
      room.traps = [];
      room.sawblades = [];
      continue;
    }

    const floorY = room.height - FLOOR_H;
    const tp = getSafeRoomTeleportSpawn(room);
    const zones: SafeZoneRect[] = [
      // Generous 240px doorway entry corridors on both ends
      { x: 0, y: floorY - 230, w: 240, h: 260 },
      { x: room.width - 240, y: floorY - 230, w: 240, h: 260 },
      // Fast-travel spawn safe shield (160px radius!)
      { x: tp.x - 160, y: tp.y - 160, w: 320, h: 210 },
    ];

    for (const sp of incomingSpawns[room.id] ?? []) {
      zones.push({ x: sp.x - 160, y: sp.y - 160, w: 320, h: 220 });
    }
    if (room.bench) {
      zones.push({ x: room.bench.x - 160, y: room.bench.y - 150, w: 320, h: 200 });
    }
    for (const ch of room.chests) {
      zones.push({ x: ch.x - 130, y: ch.y - 120, w: 260, h: 160 });
    }

    const filtered = filterSpikesAndTrapsSafe(room.spikes, room.traps ?? [], zones);
    room.spikes = filtered.spikes;
    room.traps = filtered.traps;
    room.sawblades = room.sawblades.filter((saw) => {
      const ex = saw.endX ?? saw.x;
      const ey = saw.endY ?? saw.y;
      const minX = Math.min(saw.x, ex) - saw.radius;
      const maxX = Math.max(saw.x, ex) + saw.radius;
      const minY = Math.min(saw.y, ey) - saw.radius;
      const maxY = Math.max(saw.y, ey) + saw.radius;
      return !zones.some((z) => maxX > z.x && minX < z.x + z.w && maxY > z.y && minY < z.y + z.h);
    });
  }
}

// ============================================================================
// Public Procedural Floor Generator: Soul Knight 3-Stage x 5-Floor (1-1 to 3-5)
// ============================================================================
export function generateFloorMap(
  stage: DungeonStage,
  subFloor: DungeonSubFloor,
  seed?: number,
  biomeOverride?: BiomeDef
): FloorMap {
  const safeStage = (Number.isFinite(stage) ? Math.max(1, Math.min(3, Math.round(stage))) : 1) as DungeonStage;
  const safeSubFloor = (Number.isFinite(subFloor) ? Math.max(1, Math.min(5, Math.round(subFloor))) : 1) as DungeonSubFloor;
  const floorDepth = (safeStage - 1) * 5 + safeSubFloor;
  const baseSeed =
    seed !== undefined
      ? (seed >>> 0) || 1337
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1337;
  // Mix stage & subFloor into RNG state so passing a run seed produces distinct floors 1-1..3-5
  const floorSeed =
    (baseSeed ^ Math.imul(safeStage * 73856093 + safeSubFloor * 19349663, 0x9e3779b1)) >>> 0 || 1337;
  const rng = createRng(floorSeed);
  const cfg = STAGE_CONFIGS[safeStage];
  const biome = biomeOverride ?? rollBiomeForStage(safeStage, baseSeed);
  const stageBoss = pickBiomeBoss(biome, baseSeed ^ Math.imul(safeStage, 99173));

  const { nodes, startId, bossOrPortalId, parkourId } = generateFloorGraph(safeStage, safeSubFloor, rng);

  const rooms: Record<string, RoguelikeRoomDef> = {};
  const roomList: RoguelikeRoomDef[] = [];
  const combatNameCursor = { idx: rng.int(0, cfg.combatNames.length - 1) };
  const combatChestAssigned = { done: false };
  let biomeCombatIdx = 0;

  for (const node of nodes.values()) {
    const def = buildRoomDef(
      node,
      safeStage,
      safeSubFloor,
      floorDepth,
      biome,
      combatNameCursor,
      combatChestAssigned,
      rng
    );
    // Apply the rolled 24-Biome theme, room names, and biome-specific Boss!
    def.theme = biome.legacyTheme;
    if (def.kind === 'start') {
      def.name = `${biome.roomNamePrefix}入口营地`;
      def.subtitle = `${biome.enName} — FLOOR ${safeStage}-${safeSubFloor}`;
    } else if (def.kind === 'combat') {
      def.name = biome.combatRoomNames[biomeCombatIdx % biome.combatRoomNames.length];
      def.subtitle = biome.enName;
      biomeCombatIdx += 1;
    } else if (def.kind === 'elite') {
      def.name = `${biome.roomNamePrefix}精英守卫厅`;
      def.subtitle = `${biome.enName} — ELITE GAUNTLET`;
    } else if (def.kind === 'boss') {
      def.name = `${biome.roomNamePrefix}首领圣殿`;
      def.subtitle = `${stageBoss.name} · ${stageBoss.subtitle}`;
      if (def.introCutscene) {
        def.introCutscene.label = ` ${stageBoss.name} · ${stageBoss.subtitle}`;
      }
    }
    rooms[def.id] = def;
    roomList.push(def);
  }

  wireRoomExits(rooms);
  enforceUniversalTeleportSafety(rooms);

  return {
    stage: safeStage,
    subFloor: safeSubFloor,
    floorDepth,
    stageName: `${biome.emoji} ${biome.name}`,
    floorCode: `${safeStage}-${safeSubFloor}`,
    biome,
    stageBoss,
    seed: baseSeed,
    gridW: GRID_W,
    gridH: GRID_H,
    startRoomId: startId,
    parkourRoomId: parkourId,
    bossOrPortalRoomId: bossOrPortalId,
    rooms,
    roomList,
  };
}

/**
 * Backward-friendly helper returning a freshly generated 1-1 floor map.
 */
export function generateRoguelikeRun(seed?: number): FloorMap {
  return generateFloorMap(1, 1, seed);
}

/**
 * Standalone Hardcore 3-Stage Path of Pain Parkour Gauntlet ("绒锋试炼 · 极难版").
 * Players can enter anytime mid-run (e.g. when stuck on a Boss floor); clearing all 3
 * precision sawblade/pogo rooms grants a temporary 1-floor Legendary class relic and
 * returns them straight to their saved roguelike floor!
 */
export function generateParkourDungeon(seed?: number): FloorMap {
  const baseSeed =
    seed !== undefined
      ? (seed >>> 0) || 2026
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 2026;
  const rng = createRng(baseSeed);

  const H = 760;
  const floorY = H - FLOOR_H; // 716

  const makeShellPlatforms = (width: number, hasLeft: boolean, hasRight: boolean): DungeonPlatform[] => {
    const plats: DungeonPlatform[] = [{ x: 0, y: 0, w: width, h: CEIL_H }];
    plats.push({
      x: 0,
      y: CEIL_H,
      w: WALL_W,
      h: hasLeft ? floorY - DOOR_H - CEIL_H : floorY - CEIL_H,
    });
    plats.push({
      x: width - WALL_W,
      y: CEIL_H,
      w: WALL_W,
      h: hasRight ? floorY - DOOR_H - CEIL_H : floorY - CEIL_H,
    });
    return plats;
  };

  // ==================== STAGE 1: 绒锋锯齿回廊 I (2240px) ====================
  const w1 = 2240;
  const p1: DungeonPlatform[] = [
    ...makeShellPlatforms(w1, false, true),
    // Start & End Sanctuaries
    { x: 0, y: floorY, w: 224, h: FLOOR_H },
    { x: 1984, y: floorY, w: w1 - 1984, h: FLOOR_H },
    // Solid chasm floor slab beneath bottom chasm spikes
    { x: 224, y: H - 24, w: 1760, h: 24 },
    // Section 1: Narrow solid perches + low spiked ceiling block
    { x: 286, y: floorY - 46, w: 54, h: 16 },
    { x: 440, y: floorY - 102, w: 52, h: 16 },
    { x: 422, y: floorY - 216, w: 118, h: 18 }, // low ceiling obstacle
    { x: 602, y: floorY - 68, w: 52, h: 16 },
    { x: 736, y: floorY - 134, w: 50, h: 16 },
    // Checkpoint 1 Island
    { x: 838, y: floorY - 134, w: 92, h: 20 },
    // Section 2: Spiked pogo bar + tiny perch
    { x: 1006, y: floorY - 112, w: 232, h: 16 },
    { x: 1316, y: floorY - 168, w: 52, h: 16 },
    // Checkpoint 2 Island
    { x: 1438, y: floorY - 186, w: 92, h: 20 },
    // Section 3: Low ceiling dash corridor + narrow landing
    { x: 1606, y: floorY - 150, w: 50, h: 16 },
    { x: 1672, y: floorY - 244, w: 158, h: 18 },
    { x: 1852, y: floorY - 118, w: 48, h: 16 },
  ];
  const sp1: SpikeStrip[] = [
    // Continuous chasm floor spikes
    { x: 226, y: H - 36, w: 1756, h: 12 },
    // Spikes beneath low ceiling blocks & atop pogo bridge
    { x: 426, y: floorY - 198, w: 110, h: 12, dir: 'down' },
    { x: 1010, y: floorY - 124, w: 224, h: 12 },
    { x: 1676, y: floorY - 226, w: 150, h: 12, dir: 'down' },
  ];
  const saw1: SawbladeHazard[] = [
    { id: 'p1_s1', x: 356, y: floorY - 152, endX: 432, endY: floorY - 152, radius: 19, speed: 2.15, phase: 0.2 },
    { id: 'p1_s2', x: 560, y: floorY - 210, endX: 560, endY: floorY - 62, radius: 19, speed: 2.25, phase: 1.4 },
    { id: 'p1_s3', x: 672, y: floorY - 188, endX: 748, endY: floorY - 188, radius: 18, speed: 2.35, phase: 0.8 },
    { id: 'p1_s4', x: 1068, y: floorY - 246, endX: 1068, endY: floorY - 144, radius: 19, speed: 2.25, phase: 0.1 },
    { id: 'p1_s5', x: 1188, y: floorY - 144, endX: 1188, endY: floorY - 246, radius: 19, speed: 2.25, phase: 0.1 },
    { id: 'p1_s6', x: 1266, y: floorY - 116, endX: 1388, endY: floorY - 238, radius: 18, speed: 2.3, phase: 1.7 },
    { id: 'p1_s7', x: 1748, y: floorY - 118, radius: 20, phase: 0.5 }, // pogo saw under ceiling!
    { id: 'p1_s8', x: 1926, y: floorY - 224, endX: 1926, endY: floorY - 82, radius: 19, speed: 2.45, phase: 2.1 },
  ];
  const room1: RoguelikeRoomDef = {
    id: 'pop_stage1',
    name: '绒锋试炼 I · 绒锋锯齿回廊',
    subtitle: 'PATH OF PAIN — HARDCORE TRIAL I',
    kind: 'parkour',
    theme: 'pathOfPain',
    width: w1,
    height: H,
    gridX: 0,
    gridY: 0,
    platforms: p1,
    spikes: sp1,
    sawblades: saw1,
    checkpoints: [
      { id: 'p1_cp0', x: 180, y: floorY },
      { id: 'p1_cp1', x: 884, y: floorY - 134 },
      { id: 'p1_cp2', x: 1484, y: floorY - 186 },
      { id: 'p1_cp3', x: 2042, y: floorY },
    ],
    chests: [],
    bench: { x: 96, y: floorY },
    enemies: [],
    connections: { right: 'pop_stage2' },
    exits: {},
  };

  // ==================== STAGE 2: 苍白尖刺高塔 II (2360px) ====================
  const w2 = 2360;
  const p2: DungeonPlatform[] = [
    ...makeShellPlatforms(w2, true, true),
    { x: 0, y: floorY, w: 214, h: FLOOR_H },
    { x: 2104, y: floorY, w: w2 - 2104, h: FLOOR_H },
    // Solid chasm floor slab beneath bottom chasm spikes
    { x: 214, y: H - 24, w: 1890, h: 24 },
    // Section 1: Pure 3-Saw Pogo Chasm -> tiny rest perch -> CP1
    { x: 752, y: floorY - 148, w: 46, h: 16 },
    { x: 858, y: floorY - 168, w: 88, h: 20 },
    // Section 2: Zig-zag tiny perches + ceiling choke
    { x: 1020, y: floorY - 224, w: 44, h: 16 },
    { x: 1192, y: floorY - 138, w: 44, h: 16 },
    { x: 1138, y: floorY - 252, w: 146, h: 18 },
    { x: 1362, y: floorY - 228, w: 44, h: 16 },
    // Checkpoint 2 Island
    { x: 1506, y: floorY - 188, w: 90, h: 20 },
    // Section 3: Twin suspended spiked pogo beams
    { x: 1662, y: floorY - 138, w: 134, h: 16 },
    { x: 1872, y: floorY - 174, w: 134, h: 16 },
  ];
  const sp2: SpikeStrip[] = [
    { x: 216, y: H - 36, w: 1886, h: 12 },
    { x: 1142, y: floorY - 234, w: 138, h: 12, dir: 'down' },
    { x: 1666, y: floorY - 150, w: 126, h: 12 },
    { x: 1876, y: floorY - 186, w: 126, h: 12 },
  ];
  const saw2: SawbladeHazard[] = [
    // Section 1: 3-Saw Pogo Chain + upper blocker saw
    { id: 'p2_s1', x: 334, y: floorY - 108, radius: 21, phase: 0.3 },
    { id: 'p2_s2', x: 492, y: floorY - 174, endX: 492, endY: floorY - 110, radius: 21, speed: 2.0, phase: 0.9 },
    { id: 'p2_s3', x: 652, y: floorY - 116, radius: 21, phase: 1.5 },
    { id: 'p2_s4', x: 344, y: floorY - 244, endX: 654, endY: floorY - 244, radius: 19, speed: 2.45, phase: 0.4 },
    // Section 2: Criss-cross vertical & diagonal gauntlets
    { id: 'p2_s5', x: 1110, y: floorY - 270, endX: 1110, endY: floorY - 110, radius: 19, speed: 2.5, phase: 0.2 },
    { id: 'p2_s6', x: 1284, y: floorY - 112, endX: 1284, endY: floorY - 270, radius: 19, speed: 2.55, phase: 0.7 },
    { id: 'p2_s7', x: 1320, y: floorY - 146, endX: 1476, endY: floorY - 276, radius: 18, speed: 2.6, phase: 1.8 },
    // Section 3: Twin pogo-beam guardian saws
    { id: 'p2_s8', x: 1834, y: floorY - 248, endX: 1834, endY: floorY - 88, radius: 19, speed: 2.6, phase: 0.6 },
    { id: 'p2_s9', x: 1682, y: floorY - 252, endX: 1998, endY: floorY - 252, radius: 18, speed: 2.55, phase: 1.9 },
    { id: 'p2_s10', x: 2056, y: floorY - 234, endX: 2056, endY: floorY - 96, radius: 19, speed: 2.65, phase: 1.1 },
  ];
  const room2: RoguelikeRoomDef = {
    id: 'pop_stage2',
    name: '绒锋试炼 II · 苍白尖刺高塔',
    subtitle: 'PATH OF PAIN — HARDCORE TRIAL II',
    kind: 'parkour',
    theme: 'pathOfPain',
    width: w2,
    height: H,
    gridX: 1,
    gridY: 0,
    platforms: p2,
    spikes: sp2,
    sawblades: saw2,
    checkpoints: [
      { id: 'p2_cp0', x: 164, y: floorY },
      { id: 'p2_cp1', x: 902, y: floorY - 168 },
      { id: 'p2_cp2', x: 1551, y: floorY - 188 },
      { id: 'p2_cp3', x: 2158, y: floorY },
    ],
    chests: [],
    enemies: [],
    connections: { left: 'pop_stage1', right: 'pop_stage3' },
    exits: {},
  };

  // ==================== STAGE 3: 绝境神殿终试炼 III (2520px) ====================
  const w3 = 2520;
  const p3: DungeonPlatform[] = [
    ...makeShellPlatforms(w3, true, false),
    { x: 0, y: floorY, w: 204, h: FLOOR_H },
    { x: 2224, y: floorY, w: w3 - 2224, h: FLOOR_H },
    // Solid chasm floor slab beneath bottom chasm spikes
    { x: 204, y: H - 24, w: 2020, h: 24 },
    // Section 1: Razor ceiling tunnel + ultra-narrow 42px perches
    { x: 292, y: floorY - 86, w: 42, h: 16 },
    { x: 468, y: floorY - 148, w: 42, h: 16 },
    { x: 644, y: floorY - 96, w: 42, h: 16 },
    { x: 336, y: floorY - 246, w: 384, h: 18 },
    // Checkpoint 1 Island
    { x: 818, y: floorY - 160, w: 86, h: 20 },
    // Section 2: 660px PURE 5-Sawblade Pogo Odyssey (ZERO floor!) + mid hanging spike gate
    { x: 1236, y: floorY - 262, w: 118, h: 18 },
    // Checkpoint 2 Island
    { x: 1642, y: floorY - 178, w: 86, h: 20 },
    // Section 3: Final X-Saw Crucible -> Relic Sanctum
    { x: 1836, y: floorY - 130, w: 40, h: 16 },
    { x: 1942, y: floorY - 166, w: 124, h: 16 },
  ];
  const sp3: SpikeStrip[] = [
    { x: 206, y: H - 36, w: 2016, h: 12 },
    { x: 340, y: floorY - 228, w: 376, h: 12, dir: 'down' },
    { x: 1240, y: floorY - 244, w: 110, h: 12, dir: 'down' },
    { x: 1946, y: floorY - 178, w: 116, h: 12 },
  ];
  const saw3: SawbladeHazard[] = [
    // Section 1: 3 counter-phased vertical tunnel choppers
    { id: 'p3_s1', x: 382, y: floorY - 210, endX: 382, endY: floorY - 78, radius: 19, speed: 2.55, phase: 0.0 },
    { id: 'p3_s2', x: 558, y: floorY - 78, endX: 558, endY: floorY - 210, radius: 19, speed: 2.65, phase: 0.0 },
    { id: 'p3_s3', x: 734, y: floorY - 222, endX: 734, endY: floorY - 82, radius: 19, speed: 2.75, phase: 1.2 },
    // Section 2: 5-Sawblade Pogo Odyssey!
    { id: 'p3_s4', x: 1012, y: floorY - 128, radius: 21, phase: 0.2 },
    { id: 'p3_s5', x: 1152, y: floorY - 178, endX: 1152, endY: floorY - 106, radius: 21, speed: 2.35, phase: 0.8 },
    { id: 'p3_s6', x: 1294, y: floorY - 124, radius: 22, phase: 1.6 }, // under hanging spike gate!
    { id: 'p3_s7', x: 1434, y: floorY - 112, endX: 1434, endY: floorY - 184, radius: 21, speed: 2.45, phase: 0.4 },
    { id: 'p3_s8', x: 1564, y: floorY - 134, radius: 21, phase: 2.0 },
    { id: 'p3_s9', x: 960, y: floorY - 270, endX: 1190, endY: floorY - 270, radius: 18, speed: 2.65, phase: 1.1 },
    { id: 'p3_s10', x: 1390, y: floorY - 270, endX: 1610, endY: floorY - 270, radius: 18, speed: 2.75, phase: 0.3 },
    // Section 3: Final X-Saw Crucible + Sanctuary Gatekeeper
    { id: 'p3_s11', x: 1756, y: floorY - 238, endX: 1894, endY: floorY - 96, radius: 18, speed: 2.75, phase: 0.2 },
    { id: 'p3_s12', x: 1938, y: floorY - 252, endX: 2076, endY: floorY - 112, radius: 18, speed: 2.75, phase: 1.7 },
    { id: 'p3_s13', x: 2144, y: floorY - 256, endX: 2144, endY: floorY - 82, radius: 20, speed: 2.85, phase: 0.9 },
  ];
  const room3: RoguelikeRoomDef = {
    id: 'pop_stage3',
    name: '绒锋试炼 III · 苍白绝境终试炼',
    subtitle: 'PATH OF PAIN — FINAL GAUNTLET',
    kind: 'parkour',
    theme: 'pathOfPain',
    width: w3,
    height: H,
    gridX: 2,
    gridY: 0,
    platforms: p3,
    spikes: sp3,
    sawblades: saw3,
    checkpoints: [
      { id: 'p3_cp0', x: 152, y: floorY },
      { id: 'p3_cp1', x: 861, y: floorY - 160 },
      { id: 'p3_cp2', x: 1685, y: floorY - 178 },
      { id: 'p3_cp3', x: 2274, y: floorY },
    ],
    chests: [],
    portal: {
      x: 2410,
      y: floorY,
      label: '苦痛通关 · 领取传奇神器',
      isFinalVictory: true,
    },
    introCutscene: {
      targetX: 1294,
      targetY: floorY - 150,
      holdMs: 1150,
      label: '终极五锯连弹试炼 · 抵达终点即可携传奇神器凯旋！',
    },
    enemies: [],
    connections: { left: 'pop_stage2' },
    exits: {},
  };

  // Use rng lightly so seed remains deterministic if ever extended
  void rng.next();

  const rooms: Record<string, RoguelikeRoomDef> = {
    [room1.id]: room1,
    [room2.id]: room2,
    [room3.id]: room3,
  };
  wireRoomExits(rooms);
  enforceUniversalTeleportSafety(rooms);

  const palaceBiome = getBiomeById('palace');
  return {
    stage: 3,
    subFloor: 5,
    floorDepth: 15,
    stageName: '极难跑酷 · 绒锋试炼',
    floorCode: '苦痛',
    biome: palaceBiome,
    stageBoss: palaceBiome.bossPool[0],
    seed: baseSeed,
    gridW: 3,
    gridH: 1,
    startRoomId: room1.id,
    parkourRoomId: room1.id,
    bossOrPortalRoomId: room3.id,
    rooms,
    roomList: [room1, room2, room3],
  };
}

// ============================================================================
// Pixel-Art World Render Helpers
// ============================================================================

interface ThemePalette {
  skyTop: string;
  skyMid: string;
  skyBot: string;
  farCol: string;
  farHi: string;
  midCol: string;
  midAccent: string;
  sporeA: string;
  sporeB: string;
}

const THEME_PALETTES: Record<RoomTheme, ThemePalette> = {
  forestRuins: {
    skyTop: '#0b1920',
    skyMid: '#122830',
    skyBot: '#19353c',
    farCol: '#102229',
    farHi: '#1c3b44',
    midCol: '#173138',
    midAccent: '#34d399',
    sporeA: '#a7f3d0',
    sporeB: '#fde68a',
  },
  crystal: {
    skyTop: '#130b26',
    skyMid: '#1f123d',
    skyBot: '#2c1852',
    farCol: '#1a1033',
    farHi: '#3b216b',
    midCol: '#241447',
    midAccent: '#f472b6',
    sporeA: '#f9a8d4',
    sporeB: '#67e8f9',
  },
  fungal: {
    skyTop: '#0f1324',
    skyMid: '#1a1b36',
    skyBot: '#242246',
    farCol: '#15182e',
    farHi: '#2a2a54',
    midCol: '#1d203d',
    midAccent: '#a78bfa',
    sporeA: '#5eead4',
    sporeB: '#c4b5fd',
  },
  pathOfPain: {
    skyTop: '#171b26',
    skyMid: '#232938',
    skyBot: '#2f374a',
    farCol: '#1e2433',
    farHi: '#3c465e',
    midCol: '#272f42',
    midAccent: '#e2e8f0',
    sporeA: '#f8fafc',
    sporeB: '#bae6fd',
  },
  starSanctum: {
    skyTop: '#070914',
    skyMid: '#0e132b',
    skyBot: '#181e42',
    farCol: '#0c1026',
    farHi: '#273166',
    midCol: '#141a38',
    midAccent: '#fbbf24',
    sporeA: '#fef08a',
    sporeB: '#93c5fd',
  },
};

function wrapPos(v: number, span: number): number {
  return ((v % span) + span) % span;
}

/**
 * Draws a rich multi-layer 640x360 pixel-art parallax cavern/ruins backdrop
 * in screen coordinates (0..640, 0..360), scrolling distant architecture at
 * 0.25x and mid-ground ruins/arches at 0.5x camera speed.
 */
export function drawParallaxBackdrop(
  ctx: CanvasRenderingContext2D,
  room: RoguelikeRoomDef,
  camX: number,
  camY: number,
  now: number
): void {
  const pal = THEME_PALETTES[room.theme];
  const W = 800;
  const H = 450;

  // 1. Stepped atmospheric pixel gradient bands (crisp retro sky/cavern depth)
  rect(ctx, 0, 0, W, 110, pal.skyTop);
  rect(ctx, 0, 110, W, 130, pal.skyMid);
  rect(ctx, 0, 240, W, Math.max(120, H - 240), pal.skyBot);
  // Subtle dithered horizon seam
  for (let x = 0; x < W; x += 4) {
    rect(ctx, x, 108, 2, 2, pal.skyMid);
    rect(ctx, x + 2, 110, 2, 2, pal.skyTop);
    rect(ctx, x, 238, 2, 2, pal.skyBot);
    rect(ctx, x + 2, 240, 2, 2, pal.skyMid);
  }

  // Optional starry sky or White Palace window light shafts in far sky
  if (room.theme === 'starSanctum') {
    for (let i = 0; i < 42; i++) {
      const sx = wrapPos(Math.floor(hash2d(i, 7) * 760 - camX * 0.12), W);
      const sy = Math.floor(hash2d(i, 19) * 210);
      const twinkle = Math.sin(now * 0.003 + i * 1.7) > 0.2;
      rect(ctx, sx, sy, twinkle ? 2 : 1, twinkle ? 2 : 1, i % 3 === 0 ? pal.sporeA : pal.sporeB);
    }
    // Distant crescent moon / eclipse ring
    const moonX = Math.round(wrapPos(480 - camX * 0.1, 780) - 40);
    const moonY = Math.round(68 - camY * 0.08);
    rect(ctx, moonX - 18, moonY - 18, 36, 36, '#1e2952');
    rect(ctx, moonX - 14, moonY - 14, 28, 28, '#fef08a');
    rect(ctx, moonX - 8, moonY - 16, 22, 26, pal.skyTop);
  } else if (room.theme === 'pathOfPain') {
    // Pale cathedral stained-glass vertical shafts of light
    const lightSpan = 160;
    const offset = wrapPos(-camX * 0.18, lightSpan);
    for (let x = offset - lightSpan; x < W + lightSpan; x += lightSpan) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.05)';
      ctx.fillRect(Math.round(x + 28), 0, 56, H);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.04)';
      ctx.fillRect(Math.round(x + 42), 0, 28, H);
    }
  }

  // 2. Far Parallax Layer (0.25x camera speed)
  const farSpan = 160;
  const farOffX = wrapPos(-camX * 0.25, farSpan);
  const farOffY = Math.round(-camY * 0.15);

  for (let i = -1; i <= Math.ceil(W / farSpan) + 1; i++) {
    const bx = Math.round(farOffX + i * farSpan);

    if (room.theme === 'pathOfPain') {
      // Towering White Palace gothic pointed arches
      rect(ctx, bx, 0, 24, H, pal.farCol);
      rect(ctx, bx + 2, 0, 3, H, pal.farHi);
      rect(ctx, bx + 24, 18, farSpan - 24, 14, pal.farCol);
      rect(ctx, bx + 36, 32, farSpan - 48, 12, pal.farCol);
      rect(ctx, bx + 54, 44, farSpan - 84, 10, pal.farCol);
      // Faint silhouette clockwork gear inside arch
      const gx = bx + 86;
      const gy = 148 + (farOffY % 40);
      rect(ctx, gx - 16, gy - 16, 32, 32, pal.farCol);
      rect(ctx, gx - 10, gy - 10, 20, 20, pal.skyMid);
      rect(ctx, gx - 4, gy - 4, 8, 8, pal.farHi);
    } else if (room.theme === 'crystal') {
      // Giant distant faceted crystal spires
      const spireH = 150 + Math.floor(hash2d(i + 50, 3) * 70);
      const topY = H - spireH;
      rect(ctx, bx + 32, topY + 24, 44, spireH, pal.farCol);
      rect(ctx, bx + 42, topY + 8, 24, 20, pal.farCol);
      rect(ctx, bx + 50, topY, 8, 10, pal.farHi);
      rect(ctx, bx + 34, topY + 26, 6, spireH - 26, pal.farHi);
    } else if (room.theme === 'fungal') {
      // Giant distant fungal canopy silhouettes
      rect(ctx, bx + 64, 140, 18, H - 140, pal.farCol);
      rect(ctx, bx + 26, 118, 94, 28, pal.farCol);
      rect(ctx, bx + 38, 104, 70, 16, pal.farCol);
      rect(ctx, bx + 42, 110, 18, 6, pal.farHi);
      rect(ctx, bx + 82, 122, 14, 6, pal.farHi);
    } else {
      // Ancient ruined stone aqueduct pillars (forestRuins & starSanctum)
      rect(ctx, bx + 12, 0, 28, H, pal.farCol);
      rect(ctx, bx + 14, 0, 4, H, pal.farHi);
      rect(ctx, bx + 40, 28, farSpan - 28, 16, pal.farCol);
      rect(ctx, bx + 40, 44, farSpan - 28, 4, pal.farHi);
    }
  }

  // 3. Mid-Ground Parallax Layer (0.5x camera speed)
  const midSpan = 192;
  const midOffX = wrapPos(-camX * 0.5, midSpan);
  const midOffY = Math.round(wrapPos(-camY * 0.25, 80) - 40);

  for (let i = -1; i <= Math.ceil(W / midSpan) + 1; i++) {
    const mx = Math.round(midOffX + i * midSpan);

    if (room.theme === 'forestRuins') {
      // Ruined column + hanging glowing moss vines
      rect(ctx, mx + 20, 40 + midOffY, 20, H, pal.midCol);
      rect(ctx, mx + 16, 40 + midOffY, 28, 8, pal.farHi);
      for (let v = 0; v < 4; v++) {
        const vx = mx + 64 + v * 28;
        const vh = 48 + Math.floor(hash2d(i + 20, v) * 64);
        rect(ctx, vx, 0, 3, vh, pal.midCol);
        rect(ctx, vx, vh - 8, 4, 8, pal.midAccent);
      }
    } else if (room.theme === 'crystal') {
      // Mid-ground hanging crystal clusters & glowing shards
      rect(ctx, mx + 28, 0, 18, 62, pal.midCol);
      rect(ctx, mx + 32, 62, 10, 22, pal.midAccent);
      rect(ctx, mx + 116, H - 96, 26, 96, pal.midCol);
      rect(ctx, mx + 122, H - 114, 14, 24, pal.midAccent);
      rect(ctx, mx + 126, H - 108, 4, 18, '#ffffff');
    } else if (room.theme === 'fungal') {
      // Mid-ground glowing toadstools & hanging spores
      rect(ctx, mx + 44, H - 110, 10, 110, pal.midCol);
      rect(ctx, mx + 24, H - 126, 50, 20, pal.midCol);
      rect(ctx, mx + 32, H - 122, 10, 5, pal.midAccent);
      rect(ctx, mx + 52, H - 118, 12, 5, pal.sporeA);
    } else if (room.theme === 'pathOfPain') {
      // Ornate pale palace pillars + royal hanging banners
      rect(ctx, mx + 18, 0, 16, H, pal.midCol);
      rect(ctx, mx + 20, 0, 3, H, pal.farHi);
      // Hanging silver-white banner
      rect(ctx, mx + 92, 0, 28, 96, '#334155');
      rect(ctx, mx + 96, 0, 20, 88, '#475569');
      rect(ctx, mx + 102, 20, 8, 40, pal.midAccent);
      rect(ctx, mx + 98, 88, 16, 8, '#334155');
    } else {
      // Star Sanctum floating arcane obelisks & halo rings
      const floatY = Math.round(Math.sin(now * 0.0018 + i) * 5);
      rect(ctx, mx + 72, 110 + floatY, 18, 140, pal.midCol);
      rect(ctx, mx + 76, 98 + floatY, 10, 14, pal.midAccent);
      rect(ctx, mx + 64, 154 + floatY, 34, 4, pal.midAccent);
    }
  }

  // 4. Drifting Ambient Spores / Motes (parallax + organic wave)
  for (let i = 0; i < 24; i++) {
    const seedX = hash2d(i, 101) * 900;
    const seedY = hash2d(i, 202) * 460;
    const driftX = (now * (0.012 + (i % 4) * 0.004)) * (i % 2 === 0 ? 1 : -0.7);
    const driftY = Math.sin(now * 0.0015 + i * 2.1) * 12;
    const px = Math.round(wrapPos(seedX + driftX - camX * 0.38, W));
    const py = Math.round(wrapPos(seedY + driftY - camY * 0.3, H));
    const bright = Math.sin(now * 0.004 + i) > -0.2;
    ctx.globalAlpha = bright ? 0.72 : 0.32;
    rect(ctx, px, py, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1, i % 2 === 0 ? pal.sporeA : pal.sporeB);
  }
  ctx.globalAlpha = 1;
}

/**
 * Draws a White Palace spinning metallic sawblade at world coordinates `(x, y)`
 * along with its bolted warning rail track if it moves.
 */
export function drawSawblade(
  ctx: CanvasRenderingContext2D,
  saw: SawbladeHazard,
  x: number,
  y: number,
  now: number
): void {
  // 1. Warning rail track for moving sawblades
  if (saw.endX !== undefined || saw.endY !== undefined) {
    const sx = Math.round(saw.x);
    const sy = Math.round(saw.y);
    const ex = Math.round(saw.endX ?? saw.x);
    const ey = Math.round(saw.endY ?? saw.y);

    ctx.save();
    try {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      const pulse = 0.4 + 0.35 * Math.sin(now * 0.008 + (saw.phase ?? 0));
      ctx.strokeStyle = `rgba(226, 232, 240, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.setLineDash(DASH_4_6);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    } finally {
      ctx.restore();
    }

    bevelRect(ctx, sx - 5, sy - 5, 10, 10, '#64748b', '#0f172a');
    rect(ctx, sx - 1, sy - 1, 2, 2, '#e2e8f0');
    bevelRect(ctx, ex - 5, ey - 5, 10, 10, '#64748b', '#0f172a');
    rect(ctx, ex - 1, ey - 1, 2, 2, '#e2e8f0');
  }

  // 2. Spinning Metallic Sawblade Body
  const cx = Math.round(x);
  const cy = Math.round(y);
  const r = Math.max(10, Math.round(saw.radius));
  const spin = now * 0.013 + (saw.phase ?? 0);
  const teethCount = 12;

  ctx.save();
  try {
    ctx.translate(cx, cy);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    try {
      ctx.rotate(spin);
      ctx.beginPath();
      for (let i = 0; i < teethCount; i++) {
        const a0 = (i / teethCount) * Math.PI * 2;
        const aTip = ((i + 0.34) / teethCount) * Math.PI * 2;
        const aBase = ((i + 0.72) / teethCount) * Math.PI * 2;
        const innerR = r * 0.74;
        if (i === 0) {
          ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        } else {
          ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        }
        ctx.lineTo(Math.cos(aTip) * (r + 1.5), Math.sin(aTip) * (r + 1.5));
        ctx.lineTo(Math.cos(aBase) * innerR, Math.sin(aBase) * innerR);
      }
      ctx.closePath();
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const sx = Math.round(Math.cos(a) * (r * 0.44));
        const sy = Math.round(Math.sin(a) * (r * 0.44));
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      }
    } finally {
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r * 0.28), 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1;
    ctx.stroke();

    rect(ctx, -2, -2, 4, 4, '#f8fafc');
    rect(ctx, -Math.round(r * 0.45), -Math.round(r * 0.45), 3, 2, '#ffffff');
  } finally {
    ctx.restore();
  }
}

export interface ChestPalette {
  body: string;
  bodyShade: string;
  lid: string;
  lidHi: string;
  trim: string;
  trimHi: string;
  gem: string;
  aura: string;
  pillBorder: string;
  pillText: string;
}

export const CHEST_RARITY_PALETTES: Record<ChestRarity, ChestPalette> = {
  common: {
    body: '#94a3b8',
    bodyShade: '#64748b',
    lid: '#cbd5e1',
    lidHi: '#f8fafc',
    trim: '#475569',
    trimHi: '#e2e8f0',
    gem: '#f1f5f9',
    aura: 'rgba(226, 232, 240, 0.24)',
    pillBorder: '#e2e8f0',
    pillText: '#f8fafc',
  },
  fine: {
    body: '#1d4ed8',
    bodyShade: '#1e3a8a',
    lid: '#2563eb',
    lidHi: '#60a5fa',
    trim: '#7dd3fc',
    trimHi: '#e0f2fe',
    gem: '#38bdf8',
    aura: 'rgba(56, 189, 248, 0.34)',
    pillBorder: '#38bdf8',
    pillText: '#e0f2fe',
  },
  epic: {
    body: '#581c87',
    bodyShade: '#3b0764',
    lid: '#7e22ce',
    lidHi: '#c084fc',
    trim: '#e9d5ff',
    trimHi: '#faf5ff',
    gem: '#d946ef',
    aura: 'rgba(192, 132, 252, 0.40)',
    pillBorder: '#c084fc',
    pillText: '#f3e8ff',
  },
  legendary: {
    body: '#b45309',
    bodyShade: '#78350f',
    lid: '#d97706',
    lidHi: '#fde047',
    trim: '#fef08a',
    trimHi: '#ffffff',
    gem: '#38bdf8',
    aura: 'rgba(250, 204, 21, 0.48)',
    pillBorder: '#facc15',
    pillText: '#fef9c3',
  },
};

function drawInteractPill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  text: string,
  borderColor: string,
  textColor: string,
  now: number
): void {
  const bob = Math.round(Math.sin(now * 0.006) * 2.5);
  ctx.save();
  try {
    ctx.font = 'bold 11px "Microsoft YaHei", "PingFang SC", sans-serif';
    const textW = Math.ceil(ctx.measureText(text).width);
    const pillW = Math.max(60, textW + 16);
    const pillH = 20;
    const pillX = Math.round(cx - pillW / 2);
    const pillY = Math.round(topY - 24 + bob);

    bevelRect(ctx, pillX, pillY, pillW, pillH, '#161326', borderColor);
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, pillY + pillH / 2 + 0.5);
  } finally {
    ctx.restore();
  }
}

/**
 * Draws a distinct tier-styled pixel treasure chest resting with its bottom on `(chest.x, chest.y)`.
 */
export function drawTreasureChest(
  ctx: CanvasRenderingContext2D,
  chest: DungeonChest,
  opened: boolean,
  nearPlayer: boolean,
  interactLabel: string,
  now: number
): void {
  const rarity = resolveChestRarity(chest);
  const kind = resolveChestKind(chest);
  const pal = CHEST_RARITY_PALETTES[rarity];
  const cx = Math.round(chest.x);
  const cy = Math.round(chest.y);
  const w = rarity === 'legendary' ? 34 : rarity === 'epic' ? 31 : rarity === 'fine' ? 29 : 28;
  const h = rarity === 'legendary' ? 24 : rarity === 'epic' ? 22 : rarity === 'fine' ? 21 : 20;
  const left = Math.round(cx - w / 2);
  const top = cy - h;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // Ground contact shadow
  ctx.fillStyle = 'rgba(10, 8, 18, 0.50)';
  ctx.fillRect(left - 2, cy - 2, w + 4, 4);

  // Rarity aura, tiered vertical light pillars, stepped golden pedestal & rising sparkle motes while unopened
  if (!opened) {
    const pulse = 0.7 + 0.3 * Math.sin(now * 0.0055 + cx * 0.05);
    if (rarity === 'fine') {
      // Subtle vertical shimmer above Fine chest
      ctx.save();
      try {
        ctx.globalAlpha = 0.14 * pulse;
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - 5, cy - 30, 10, 28);
        ctx.globalAlpha = 0.24 * pulse;
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(cx - 1, cy - 28, 2, 24);
      } finally {
        ctx.restore();
      }
    } else if (rarity === 'epic') {
      // 48px purple-tinted light pillar
      ctx.save();
      try {
        ctx.globalAlpha = 0.2 * pulse;
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(cx - 8, cy - 48, 16, 48);
        ctx.globalAlpha = 0.3 * pulse;
        ctx.fillStyle = '#e9d5ff';
        ctx.fillRect(cx - 3, cy - 46, 6, 46);
      } finally {
        ctx.restore();
      }
    } else if (rarity === 'legendary') {
      // 72px radiant golden pillar + stepped golden pedestal aura
      ctx.save();
      try {
        ctx.globalAlpha = 0.22 * pulse;
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 12, cy - 72, 24, 72);
        ctx.globalAlpha = 0.34 * pulse;
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx - 5, cy - 70, 10, 70);
        ctx.globalAlpha = 0.3 * pulse;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 2, cy - 66, 4, 66);
      } finally {
        ctx.restore();
      }
      // Stepped golden pedestal aura at base
      rect(ctx, left - 5, cy - 3, w + 10, 4, '#120c18');
      rect(ctx, left - 4, cy - 2, w + 8, 2, '#facc15');
      rect(ctx, left - 2, cy - 1, w + 4, 1, '#fef9c3');
    }

    ctx.save();
    try {
      ctx.fillStyle = pal.aura;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(cx, top + h * 0.45, rarity === 'legendary' ? 25 : rarity === 'epic' ? 21 : 17, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }

    const moteCount = rarity === 'legendary' ? 6 : rarity === 'epic' ? 4 : rarity === 'fine' ? 2 : 0;
    const rainbow = ['#fef08a', '#38bdf8', '#f472b6', '#4ade80', '#c084fc', '#fb923c'];
    for (let i = 0; i < moteCount; i++) {
      const phase = (now * 0.002 + i * 1.15) % 1;
      const mx = Math.round(cx + Math.sin(now * 0.003 + i * 2.3) * 14);
      const my = Math.round(cy - 4 - phase * 30);
      const col =
        rarity === 'legendary'
          ? rainbow[i % rainbow.length]
          : kind === 'gold' && i % 2 === 0
            ? '#fde047'
            : pal.gem;
      rect(ctx, mx, my, 2, 2, col);
    }
  }

  // Chest Base Box (4-rarity colored armor body + shaded bottom + metallic corner bands)
  bevelRect(ctx, left, top + 8, w, h - 8, pal.body, '#120c18');
  rect(ctx, left + 2, cy - 4, w - 4, 3, pal.bodyShade);
  // Twin vertical metal straps (thicker armored bands for Weapon Chest, golden coin-rim bands for Gold Chest!)
  const strapCol = kind === 'gold' ? '#facc15' : pal.trim;
  const strapHi = kind === 'gold' ? '#fef9c3' : pal.trimHi;
  rect(ctx, left + 2, top + 9, 3, h - 10, strapCol);
  rect(ctx, left + 2, top + 9, 1, h - 10, strapHi);
  rect(ctx, left + w - 5, top + 9, 3, h - 10, strapCol);
  rect(ctx, left + w - 5, top + 9, 1, h - 10, strapHi);
  if (rarity === 'fine') {
    // Brass corner rivets on Fine chest base
    rect(ctx, left + 1, cy - 4, 2, 2, '#fbbf24');
    rect(ctx, left + w - 3, cy - 4, 2, 2, '#fbbf24');
  } else if (rarity === 'epic') {
    // Double iron bands on Epic chest base
    rect(ctx, left + 7, top + 9, 2, h - 10, strapCol);
    rect(ctx, left + w - 9, top + 9, 2, h - 10, strapCol);
    rect(ctx, left + 1, cy - 6, w - 2, 2, '#1e1b2e');
  } else if (rarity === 'legendary') {
    // Stepped gilded corner feet
    rect(ctx, left - 1, cy - 3, 4, 3, '#facc15');
    rect(ctx, left + w - 3, cy - 3, 4, 3, '#facc15');
  }

  if (opened) {
    // Open dark interior + glowing loot residue (gold coins pile vs rarity weapon shimmer)
    rect(ctx, left + 3, top + 6, w - 6, 5, '#120a16');
    if (kind === 'gold') {
      // Gleaming spilled coins inside opened Gold Chest
      rect(ctx, left + 5, top + 8, w - 10, 2, '#ca8a04');
      rect(ctx, left + 7, top + 7, 4, 2, '#facc15');
      rect(ctx, cx - 1, top + 7, 5, 2, '#fde047');
      rect(ctx, left + w - 11, top + 8, 3, 2, '#fef9c3');
    } else {
      rect(ctx, left + 6, top + 8, w - 12, 2, pal.gem);
    }
    // Tilted open lid
    bevelRect(ctx, left + 1, top - 4, w - 2, 9, pal.lid, '#120c18');
    rect(ctx, left + 3, top - 3, w - 6, 2, pal.lidHi);
    rect(ctx, left + 3, top + 2, w - 6, 2, strapCol);
  } else {
    // Closed bevel lid with distinct 4-tier silhouette (readable even in grayscale!)
    bevelRect(ctx, left - 1, top, w + 2, 10, pal.lid, '#120c18');
    rect(ctx, left + 1, top + 1, w - 2, 2, pal.lidHi);
    rect(ctx, left + 1, top + 1, 3, 8, strapCol);
    rect(ctx, left + w - 4, top + 1, 3, 8, strapCol);
    rect(ctx, left + 1, top + 8, w - 2, 2, strapCol);

    if (rarity === 'fine') {
      // Domed lid cap + brass corner rivets
      bevelRect(ctx, left + 3, top - 2, w - 6, 3, pal.lid, '#120c18');
      rect(ctx, left + 5, top - 1, w - 10, 1, pal.lidHi);
      rect(ctx, left, top + 1, 2, 2, '#fbbf24');
      rect(ctx, left + w - 2, top + 1, 2, 2, '#fbbf24');
      rect(ctx, left, top + 1, 1, 1, '#fef9c3');
      rect(ctx, left + w - 2, top + 1, 1, 1, '#fef9c3');
    } else if (rarity === 'epic') {
      // Double iron lid bands + horned/spiked corner crests
      rect(ctx, left + 7, top + 1, 2, 8, strapCol);
      rect(ctx, left + w - 9, top + 1, 2, 8, strapCol);
      // Left horn crest
      rect(ctx, left - 4, top - 3, 4, 4, '#120c18');
      rect(ctx, left - 3, top - 2, 3, 2, strapCol);
      rect(ctx, left - 3, top - 3, 2, 1, strapHi);
      // Right horn crest
      rect(ctx, left + w, top - 3, 4, 4, '#120c18');
      rect(ctx, left + w, top - 2, 3, 2, strapCol);
      rect(ctx, left + w + 1, top - 3, 2, 1, strapHi);
      // Center spiky crest ridge
      rect(ctx, cx - 3, top - 2, 6, 2, '#120c18');
      rect(ctx, cx - 2, top - 2, 4, 1, pal.lidHi);
    } else if (rarity === 'legendary') {
      // Winged royal crown crest on lid top
      // Left stepped wing
      rect(ctx, left - 5, top - 2, 5, 5, '#120c18');
      rect(ctx, left - 4, top - 1, 4, 2, '#facc15');
      rect(ctx, left - 3, top - 2, 2, 1, '#fef9c3');
      rect(ctx, left - 3, top + 1, 3, 1, '#d97706');
      // Right stepped wing
      rect(ctx, left + w, top - 2, 5, 5, '#120c18');
      rect(ctx, left + w, top - 1, 4, 2, '#facc15');
      rect(ctx, left + w + 1, top - 2, 2, 1, '#fef9c3');
      rect(ctx, left + w, top + 1, 3, 1, '#d97706');
      // 3-prong royal crown
      rect(ctx, cx - 6, top - 3, 12, 3, '#120c18');
      rect(ctx, cx - 5, top - 2, 10, 2, '#facc15');
      rect(ctx, cx - 5, top - 4, 2, 2, '#fef08a');
      rect(ctx, cx - 1, top - 5, 2, 3, '#ffffff');
      rect(ctx, cx + 3, top - 4, 2, 2, '#fef08a');
    }

    // Center Clasp Emblem: Distinct Weapon Crest (Crossed Blades) vs Coin Medallion (Gold Coin)!
    if (kind === 'gold') {
      // Gleaming octagonal gold coin medallion on front clasp
      bevelRect(ctx, cx - 5, top + 5, 10, 9, '#b45309', '#120c18');
      rect(ctx, cx - 3, top + 6, 6, 7, '#facc15');
      rect(ctx, cx - 2, top + 7, 4, 5, '#fef08a');
      rect(ctx, cx - 1, top + 8, 2, 3, '#b45309');
      rect(ctx, cx - 2, top + 7, 1, 1, '#ffffff');
    } else {
      // Weapon Chest: Metallic diamond crest with vertical blade glint & rarity gem!
      const coreGem =
        rarity === 'legendary'
          ? ['#fef08a', '#38bdf8', '#f472b6', '#4ade80'][Math.floor(now / 180) % 4]
          : pal.gem;
      bevelRect(ctx, cx - 5, top + 5, 10, 9, pal.trim, '#120c18');
      rect(ctx, cx - 3, top + 7, 6, 5, '#1e1b2e');
      // Tiny crisp sword-cross highlight inside emblem
      rect(ctx, cx - 1, top + 6, 2, 7, coreGem);
      rect(ctx, cx - 3, top + 9, 6, 1, pal.trimHi);
      rect(ctx, cx - 1, top + 6, 1, 2, '#ffffff');
    }

    // Subtle floating mini-icon badge above closed chest so player tells Weapon vs Gold at a glance!
    const bobY = Math.round(Math.sin(now * 0.005 + cx * 0.07) * 1.5);
    const badgeY =
      top - (rarity === 'legendary' ? 12 : rarity === 'epic' ? 10 : rarity === 'fine' ? 9 : 7) + bobY;
    if (kind === 'gold') {
      // Mini spinning pixel coin above Gold Chest
      rect(ctx, cx - 3, badgeY - 3, 6, 6, '#713f12');
      rect(ctx, cx - 2, badgeY - 2, 4, 4, '#facc15');
      rect(ctx, cx - 1, badgeY - 1, 2, 2, '#fef9c3');
    } else {
      // Mini pixel sword tip above Weapon Chest in its rarity color
      rect(ctx, cx - 1, badgeY - 4, 2, 6, '#09080f');
      rect(ctx, cx - 3, badgeY, 6, 2, '#09080f');
      rect(ctx, cx - 1, badgeY - 3, 2, 4, pal.pillBorder);
      rect(ctx, cx - 2, badgeY, 4, 1, '#ffffff');
    }
  }
  } finally {
    ctx.restore();
  }

  if (nearPlayer && !opened) {
    drawInteractPill(ctx, cx, top - 6, interactLabel || chest.label, pal.pillBorder, pal.pillText, now);
  }
}

/**
 * Draws a White Palace gothic lantern checkpoint resting on `(cp.x, cp.y)`.
 * Ignites with a warm cyan-gold soul flame and floating embers when activated!
 */
export function drawParkourCheckpoint(
  ctx: CanvasRenderingContext2D,
  cp: ParkourCheckpoint,
  active: boolean,
  now: number
): void {
  const cx = Math.round(cp.x);
  const cy = Math.round(cp.y);

  ctx.fillStyle = 'rgba(10, 12, 22, 0.45)';
  ctx.fillRect(cx - 10, cy - 2, 20, 4);

  bevelRect(ctx, cx - 9, cy - 6, 18, 6, '#64748b', '#0f172a');
  bevelRect(ctx, cx - 6, cy - 11, 12, 6, '#94a3b8', '#0f172a');

  rect(ctx, cx - 2, cy - 30, 4, 19, '#1e293b');
  rect(ctx, cx - 1, cy - 30, 1, 19, '#64748b');

  bevelRect(ctx, cx - 6, cy - 42, 12, 13, '#334155', '#0f172a');
  rect(ctx, cx - 7, cy - 44, 14, 3, '#475569');
  rect(ctx, cx - 4, cy - 47, 8, 3, '#64748b');
  rect(ctx, cx - 1, cy - 50, 2, 3, '#cbd5e1');

  if (active) {
    const flicker = Math.sin(now * 0.014 + cx) * 1.5;

    ctx.save();
    try {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.beginPath();
      ctx.arc(cx, cy - 36, 22 + flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
      ctx.beginPath();
      ctx.arc(cx, cy - 36, 12 + flicker * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }

    rect(ctx, cx - 4, cy - 40, 8, 9, '#38bdf8');
    rect(ctx, cx - 3, cy - 39, 6, 7, '#fde047');
    rect(ctx, cx - 1, cy - 38 + Math.round(flicker * 0.4), 2, 4, '#ffffff');

    for (let i = 0; i < 3; i++) {
      const p = (now * 0.0024 + i * 0.33) % 1;
      const wx = cx + Math.sin(now * 0.005 + i * 2.4) * 5;
      const wy = cy - 42 - p * 18;
      rect(ctx, wx, wy, 2, 2, i === 0 ? '#fef08a' : '#7dd3fc');
    }
  } else {
    rect(ctx, cx - 4, cy - 40, 8, 9, '#1e293b');
    rect(ctx, cx - 3, cy - 39, 6, 7, '#475569');
    rect(ctx, cx - 2, cy - 38, 2, 3, '#94a3b8');
  }
}

/**
 * Draws a distinct pixel-art Soul Knight / Dead Cells Random Event Shrine
 * resting on `(shrine.x, shrine.y)`:
 * - `fountain`: Glowing Wishing Fountain with animated cyan water jets
 * - `blacksmith`: Glowing Forge Anvil & coal brazier with rising sparks
 * - `statue`: Crimson Hooded Abyssal Monolith with glowing runes & eyes
 * - `gacha`: Retro Colorful Pixel Capsule Gacha Machine with animated dome
 * - `instructor`: Furry Drill Instructor NPC with officer beret, red cape, golden baton & training dummy
 * - `tavern`: Cozy Wooden Bar Counter with glowing lantern, cocktail bottles, foam mug & bow-tie fox bartender
 * - `mercenary`: Crackling Campfire + Armored Wolf Mercenary with red scarf, glowing claymore & gold coin emblem
 */
export function drawEventShrine(
  ctx: CanvasRenderingContext2D,
  shrine: RoomEventShrine,
  used: boolean,
  nearPlayer: boolean,
  interactLabel: string,
  now: number
): void {
  const cx = Math.round(shrine.x);
  const cy = Math.round(shrine.y);
  const pulse = 0.72 + 0.28 * Math.sin(now * 0.005);

  // Ground shadow
  ctx.fillStyle = 'rgba(8, 10, 20, 0.5)';
  ctx.fillRect(cx - 22, cy - 2, 44, 5);

  let topY = cy - 48;
  let pillBorder = '#38bdf8';
  let pillText = '#e0f2fe';

  if (shrine.kind === 'fountain') {
    topY = cy - 46;
    pillBorder = '#38bdf8';
    pillText = '#e0f2fe';

    if (!used) {
      ctx.save();
      try {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(cx, cy - 24, 28, 0, Math.PI * 2);
        ctx.fill();
      } finally {
        ctx.restore();
      }
    }

    // Stepped stone basin
    bevelRect(ctx, cx - 18, cy - 7, 36, 7, '#64748b', '#0f172a');
    bevelRect(ctx, cx - 22, cy - 17, 44, 11, '#94a3b8', '#0f172a');
    // Glowing water pool inside basin
    const waterCol = used ? '#334155' : '#0ea5e9';
    const waterHi = used ? '#475569' : '#7dd3fc';
    rect(ctx, cx - 18, cy - 16, 36, 5, waterCol);
    const shimmerX = cx - 14 + Math.round(((now * 0.025) % 24));
    rect(ctx, shimmerX, cy - 15, 6, 2, waterHi);

    // Central carved stone spout pillar
    bevelRect(ctx, cx - 6, cy - 34, 12, 18, '#cbd5e1', '#1e293b');
    bevelRect(ctx, cx - 9, cy - 38, 18, 5, '#e2e8f0', '#1e293b');

    if (!used) {
      // Animated fountain water arc jets & sparkling droplets
      const jetH = 6 + Math.round(Math.sin(now * 0.012) * 2);
      rect(ctx, cx - 2, cy - 38 - jetH, 4, jetH, '#bae6fd');
      rect(ctx, cx - 1, cy - 40 - jetH, 2, 3, '#ffffff');
      for (let side = -1; side <= 1; side += 2) {
        const dropPhase = (now * 0.004 + (side > 0 ? 0.5 : 0)) % 1;
        const dx = cx + side * (4 + dropPhase * 11);
        const dy = cy - 38 - Math.sin(dropPhase * Math.PI) * 6 + dropPhase * 22;
        rect(ctx, dx - 1, dy, 3, 3, '#38bdf8');
        rect(ctx, dx, dy, 1, 1, '#ffffff');
      }
    }
  } else if (shrine.kind === 'blacksmith') {
    topY = cy - 44;
    pillBorder = '#fb923c';
    pillText = '#ffedd5';

    if (!used) {
      ctx.save();
      try {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.25)';
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(cx, cy - 22, 27, 0, Math.PI * 2);
        ctx.fill();
      } finally {
        ctx.restore();
      }
    }

    // Glowing Forge Brazier on left
    bevelRect(ctx, cx - 22, cy - 14, 14, 14, '#475569', '#0f172a');
    rect(ctx, cx - 20, cy - 15, 10, 4, used ? '#334155' : '#f97316');
    if (!used) {
      const f = Math.round(Math.sin(now * 0.018) * 2);
      rect(ctx, cx - 18, cy - 20 - Math.max(0, f), 6, 6, '#facc15');
      rect(ctx, cx - 16, cy - 18, 2, 4, '#ffffff');
    }

    // Iconic Heavy Iron Anvil on right-center
    bevelRect(ctx, cx - 5, cy - 6, 22, 6, '#334155', '#0f172a');
    bevelRect(ctx, cx, cy - 15, 12, 10, '#475569', '#0f172a');
    bevelRect(ctx, cx - 7, cy - 24, 28, 10, '#64748b', '#0f172a');
    // Pointed anvil horn
    rect(ctx, cx + 20, cy - 23, 6, 5, '#94a3b8');
    rect(ctx, cx + 25, cy - 23, 3, 3, '#cbd5e1');
    // Polished steel top face
    rect(ctx, cx - 5, cy - 23, 24, 2, '#e2e8f0');

    // Forging Hammer resting on top
    rect(ctx, cx + 2, cy - 32, 3, 9, '#92400e');
    bevelRect(ctx, cx - 2, cy - 36, 11, 5, '#94a3b8', '#0f172a');

    if (!used) {
      // Rising fiery forge sparks
      for (let i = 0; i < 5; i++) {
        const p = (now * 0.0028 + i * 0.21) % 1;
        const sx = cx - 14 + Math.sin(now * 0.006 + i * 1.9) * 14 + i * 4;
        const sy = cy - 18 - p * 26;
        rect(ctx, sx, sy, 2, 2, i % 2 === 0 ? '#fef08a' : '#fb923c');
      }
    }
  } else if (shrine.kind === 'statue') {
    topY = cy - 58;
    pillBorder = '#f43f5e';
    pillText = '#ffe4e6';

    if (!used) {
      ctx.save();
      try {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.24)';
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(cx, cy - 30, 28, 0, Math.PI * 2);
        ctx.fill();
      } finally {
        ctx.restore();
      }
    }

    // Stepped obsidian altar plinth
    bevelRect(ctx, cx - 18, cy - 7, 36, 7, '#334155', '#090d16');
    bevelRect(ctx, cx - 14, cy - 13, 28, 7, '#475569', '#090d16');
    // Tall hooded monolith statue
    bevelRect(ctx, cx - 11, cy - 42, 22, 30, '#3f3f46', '#090d16');
    bevelRect(ctx, cx - 9, cy - 52, 18, 12, '#52525b', '#090d16');
    rect(ctx, cx - 5, cy - 56, 10, 5, '#52525b');
    // Hood recess
    rect(ctx, cx - 5, cy - 48, 10, 7, '#090d16');

    if (!used) {
      // Glowing crimson eyes & carved chest sigil
      rect(ctx, cx - 3, cy - 46, 2, 2, '#fb7185');
      rect(ctx, cx + 1, cy - 46, 2, 2, '#fb7185');
      rect(ctx, cx - 2, cy - 34, 4, 10, '#f43f5e');
      rect(ctx, cx - 5, cy - 31, 10, 3, '#f43f5e');
      rect(ctx, cx - 1, cy - 31, 2, 4, '#fecdd3');

      for (let i = 0; i < 4; i++) {
        const p = (now * 0.002 + i * 0.26) % 1;
        const rx = cx + Math.cos(now * 0.003 + i * 1.6) * 16;
        const ry = cy - 16 - p * 38;
        rect(ctx, rx, ry, 2, 2, i % 2 === 0 ? '#fda4af' : '#f43f5e');
      }
    } else {
      rect(ctx, cx - 2, cy - 34, 4, 10, '#27272a');
    }
  } else if (shrine.kind === 'instructor') {
    // 'instructor': Furry Drill Instructor (Wolf/Lion Sergeant + Wooden Training Dummy)
    // Can be visited repeatedly, so always drawn cheerfully and vibrantly!
    topY = cy - 60;
    pillBorder = '#facc15';
    pillText = '#fef9c3';

    const bob = Math.round(Math.sin(now * 0.0045) * 1);
    const capeWave = Math.round(Math.sin(now * 0.007) * 1.5);
    const tailWag = Math.round(Math.sin(now * 0.009) * 2);
    const ix = cx - 8; // Instructor stands left-of-center
    const dx = cx + 16; // Wooden training dummy stands right-of-center

    // Warm golden-amber camp aura
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(cx, cy - 26, 30, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }

    // --- Wooden Training Dummy / Target Signpost (right side) ---
    bevelRect(ctx, dx - 6, cy - 5, 12, 5, '#78350f', '#0f172a');
    bevelRect(ctx, dx - 2, cy - 34, 4, 30, '#92400e', '#0f172a');
    // Wooden crossbar arms
    bevelRect(ctx, dx - 10, cy - 25, 20, 4, '#b45309', '#0f172a');
    // Round/square straw target torso with red-white bullseye
    bevelRect(ctx, dx - 7, cy - 33, 14, 14, '#d97706', '#0f172a');
    rect(ctx, dx - 5, cy - 31, 10, 10, '#f8fafc');
    rect(ctx, dx - 4, cy - 30, 8, 8, '#dc2626');
    rect(ctx, dx - 2, cy - 28, 4, 4, '#f8fafc');
    rect(ctx, dx - 1, cy - 27, 2, 2, '#facc15');
    // Little straw dummy head cap on top of post
    bevelRect(ctx, dx - 4, cy - 40, 8, 7, '#eab308', '#0f172a');
    rect(ctx, dx - 2, cy - 38, 4, 2, '#fef08a');

    // --- Furry Drill Instructor Sergeant (left-center) ---
    // Fluffy wagging golden wolf/lion tail
    bevelRect(ctx, ix - 14, cy - 15 + bob + tailWag, 8, 5, '#d97706', '#0f172a');
    rect(ctx, ix - 15, cy - 14 + bob + tailWag, 3, 3, '#fef3c7');

    // Fluttering red officer cape behind uniform
    bevelRect(ctx, ix - 11 - Math.max(0, capeWave), cy - 25 + bob, 10, 19, '#b91c1c', '#0f172a');
    rect(ctx, ix - 9 - Math.max(0, capeWave), cy - 23 + bob, 5, 14, '#ef4444');

    // Sturdy dark-navy tactical boots & trousers
    bevelRect(ctx, ix - 6, cy - 10, 5, 10, '#0f172a', '#090d16');
    bevelRect(ctx, ix + 1, cy - 10, 5, 10, '#0f172a', '#090d16');
    rect(ctx, ix - 5, cy - 10, 3, 4, '#1e3a5f');
    rect(ctx, ix + 2, cy - 10, 3, 4, '#1e3a5f');

    // Crisp dark-navy officer coat + gold epaulettes + diagonal tactical chest strap
    bevelRect(ctx, ix - 7, cy - 25 + bob, 14, 16, '#1e3a5f', '#0f172a');
    rect(ctx, ix - 6, cy - 24 + bob, 12, 3, '#2563eb');
    // Gold officer epaulettes
    bevelRect(ctx, ix - 9, cy - 26 + bob, 4, 4, '#facc15', '#0f172a');
    bevelRect(ctx, ix + 5, cy - 26 + bob, 4, 4, '#facc15', '#0f172a');
    // Diagonal leather tactical chest strap & golden belt buckle
    rect(ctx, ix - 5, cy - 23 + bob, 3, 3, '#78350f');
    rect(ctx, ix - 3, cy - 20 + bob, 3, 3, '#78350f');
    rect(ctx, ix - 1, cy - 17 + bob, 3, 3, '#78350f');
    rect(ctx, ix + 1, cy - 14 + bob, 3, 3, '#78350f');
    rect(ctx, ix - 6, cy - 13 + bob, 12, 2, '#78350f');
    rect(ctx, ix - 1, cy - 14 + bob, 3, 4, '#facc15');
    // Red officer scarf collar
    bevelRect(ctx, ix - 7, cy - 26 + bob, 14, 4, '#dc2626', '#0f172a');
    rect(ctx, ix - 5, cy - 25 + bob, 10, 2, '#f87171');

    // Wolf/lion furry ears peeking out + golden furry head & snout
    bevelRect(ctx, ix - 7, cy - 41 + bob, 4, 6, '#d97706', '#0f172a');
    rect(ctx, ix - 6, cy - 39 + bob, 2, 3, '#fef3c7');
    bevelRect(ctx, ix + 3, cy - 41 + bob, 4, 6, '#d97706', '#0f172a');
    rect(ctx, ix + 4, cy - 39 + bob, 2, 3, '#fef3c7');
    // Fluffy lion/wolf mane cheeks + face
    bevelRect(ctx, ix - 8, cy - 35 + bob, 16, 10, '#b45309', '#0f172a');
    bevelRect(ctx, ix - 6, cy - 36 + bob, 12, 11, '#f59e0b', '#0f172a');
    // Cream snout + cute dark nose + cheerful determined eyes
    rect(ctx, ix - 2, cy - 30 + bob, 6, 4, '#fef3c7');
    rect(ctx, ix + 2, cy - 30 + bob, 2, 2, '#0f172a');
    rect(ctx, ix - 3, cy - 33 + bob, 2, 2, '#0f172a');
    rect(ctx, ix + 2, cy - 33 + bob, 2, 2, '#0f172a');
    rect(ctx, ix - 3, cy - 33 + bob, 1, 1, '#fef08a');
    rect(ctx, ix + 2, cy - 33 + bob, 1, 1, '#fef08a');

    // Crisp Dark-Navy & Gold Officer Beret!
    bevelRect(ctx, ix - 8, cy - 42 + bob, 15, 6, '#1e3a5f', '#0f172a');
    rect(ctx, ix - 9, cy - 41 + bob, 4, 4, '#0f172a');
    rect(ctx, ix - 6, cy - 41 + bob, 12, 2, '#334155');
    // Gleaming gold officer badge & trim on beret
    rect(ctx, ix - 6, cy - 37 + bob, 12, 1, '#facc15');
    rect(ctx, ix + 2, cy - 40 + bob, 3, 3, '#facc15');
    rect(ctx, ix + 3, cy - 40 + bob, 1, 1, '#ffffff');

    // Raised paw holding a glowing golden training baton!
    const batonLift = Math.round(Math.sin(now * 0.008) * 1.5);
    bevelRect(ctx, ix + 6, cy - 22 + bob, 4, 5, '#f59e0b', '#0f172a');
    // Baton shaft angled upward
    rect(ctx, ix + 8, cy - 36 + bob + batonLift, 3, 16, '#facc15');
    rect(ctx, ix + 9, cy - 36 + bob + batonLift, 1, 14, '#fef9c3');
    // Glowing golden orb tip on training baton
    bevelRect(ctx, ix + 7, cy - 40 + bob + batonLift, 5, 5, '#fde047', '#78350f');
    rect(ctx, ix + 8, cy - 39 + bob + batonLift, 2, 2, '#ffffff');

    // Floating Golden '!' Indicator above Instructor's head (always ready!)
    const exBob = Math.round(Math.sin(now * 0.007) * 2.5);
    const exY = cy - 58 + exBob;
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
      ctx.beginPath();
      ctx.arc(ix, exY + 5, 8, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }
    bevelRect(ctx, ix - 2, exY - 1, 5, 9, '#facc15', '#0f172a');
    rect(ctx, ix - 1, exY, 2, 6, '#fef9c3');
    bevelRect(ctx, ix - 2, exY + 9, 5, 4, '#facc15', '#0f172a');
    rect(ctx, ix - 1, exY + 10, 2, 2, '#fef9c3');
  } else if (shrine.kind === 'tavern') {
    // 'tavern': Cozy Furry Tavern Bar Counter + Lantern + Bottle Shelf + Bow-Tie Fox Bartender
    topY = cy - 58;
    pillBorder = '#fb923c';
    pillText = '#ffedd5';

    const sway = Math.round(Math.sin(now * 0.0045) * 1);
    const flicker = Math.sin(now * 0.015) * 1.5;

    // Warm tavern lantern glow
    ctx.save();
    try {
      ctx.fillStyle = used ? 'rgba(251, 146, 60, 0.12)' : 'rgba(251, 191, 36, 0.24)';
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(cx, cy - 28, 32 + flicker * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }

    // Back wooden bottle shelf + colorful cocktail bottles
    bevelRect(ctx, cx - 23, cy - 48, 46, 28, '#451a03', '#0f172a');
    rect(ctx, cx - 21, cy - 46, 42, 24, '#291005');
    // Shelf plank
    rect(ctx, cx - 21, cy - 34, 42, 3, '#92400e');
    const bottleCols = ['#f43f5e', '#38bdf8', '#4ade80', '#c084fc', '#facc15', '#fb923c'];
    const bottleXs = [-18, -12, -6, 7, 13, 18];
    for (let i = 0; i < bottleXs.length; i++) {
      const bx = cx + bottleXs[i];
      const col = used ? '#475569' : bottleCols[i];
      rect(ctx, bx - 1, cy - 44, 2, 3, '#cbd5e1');
      rect(ctx, bx - 2, cy - 41, 4, 7, col);
      rect(ctx, bx - 1, cy - 40, 1, 4, '#ffffff');
    }

    // Cute Bow-Tie Fox/Cat Bartender standing behind the counter
    const bx = cx + 1;
    // Crisp white bartender shirt + dark vest + red bow-tie
    bevelRect(ctx, bx - 6, cy - 29 + sway, 12, 11, '#1e293b', '#0f172a');
    rect(ctx, bx - 3, cy - 28 + sway, 6, 8, '#f8fafc');
    // Crimson bow-tie!
    rect(ctx, bx - 3, cy - 27 + sway, 2, 2, '#e11d48');
    rect(ctx, bx + 1, cy - 27 + sway, 2, 2, '#e11d48');
    rect(ctx, bx - 1, cy - 27 + sway, 2, 2, '#fb7185');
    // Pointy fox ears
    bevelRect(ctx, bx - 7, cy - 44 + sway, 4, 6, '#f97316', '#0f172a');
    rect(ctx, bx - 6, cy - 42 + sway, 2, 3, '#fff7ed');
    bevelRect(ctx, bx + 3, cy - 44 + sway, 4, 6, '#f97316', '#0f172a');
    rect(ctx, bx + 4, cy - 42 + sway, 2, 3, '#fff7ed');
    // Fox head + fluffy cream cheeks + cheerful friendly eyes
    bevelRect(ctx, bx - 6, cy - 39 + sway, 12, 10, '#f97316', '#0f172a');
    rect(ctx, bx - 5, cy - 33 + sway, 10, 4, '#fff7ed');
    rect(ctx, bx - 1, cy - 33 + sway, 2, 2, '#0f172a');
    rect(ctx, bx - 4, cy - 36 + sway, 2, 2, '#0f172a');
    rect(ctx, bx + 2, cy - 36 + sway, 2, 2, '#0f172a');
    rect(ctx, bx - 4, cy - 36 + sway, 1, 1, '#ffffff');
    rect(ctx, bx + 2, cy - 36 + sway, 1, 1, '#ffffff');

    // Front Wooden Bar Counter
    bevelRect(ctx, cx - 24, cy - 17, 48, 17, '#78350f', '#0f172a');
    rect(ctx, cx - 21, cy - 14, 42, 11, '#92400e');
    // Vertical wood panel lines
    for (let px = cx - 15; px <= cx + 15; px += 10) {
      rect(ctx, px, cy - 14, 2, 11, '#5c2808');
    }
    // Polished wooden bar top ledge
    bevelRect(ctx, cx - 26, cy - 20, 52, 4, '#b45309', '#0f172a');
    rect(ctx, cx - 24, cy - 19, 48, 1, '#f59e0b');

    // Warm Glowing Amber Lantern on left side of counter
    bevelRect(ctx, cx - 21, cy - 29, 8, 9, '#334155', '#0f172a');
    rect(ctx, cx - 19, cy - 27, 4, 5, used ? '#475569' : '#facc15');
    if (!used) {
      rect(ctx, cx - 18, cy - 26, 2, 3, '#ffffff');
    }
    rect(ctx, cx - 20, cy - 31, 6, 2, '#64748b');

    // Frothy Foam Mug resting on right side of counter
    bevelRect(ctx, cx + 12, cy - 27, 7, 7, '#d97706', '#0f172a');
    rect(ctx, cx + 19, cy - 26, 2, 4, '#b45309');
    rect(ctx, cx + 11, cy - 29, 9, 3, '#ffffff');
    rect(ctx, cx + 12, cy - 30, 5, 2, '#fef3c7');
  } else if (shrine.kind === 'mercenary') {
    // 'mercenary': Campfire + Armored Wolf Furry Mercenary + Claymore + Gold Coin Emblem
    topY = cy - 58;
    pillBorder = '#facc15';
    pillText = '#fef9c3';

    const bob = Math.round(Math.sin(now * 0.0045) * 1);
    const tailWag = Math.round(Math.sin(now * 0.009) * 2);
    const flame = Math.floor(now / 85) % 2;
    const fx = cx - 17; // Campfire on left
    const mx = cx + 7;  // Wolf mercenary on right-center

    // Warm campfire radial glow
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.24)';
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(fx, cy - 12, 24, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }

    // --- Crackling Pixel Campfire (left) ---
    // Stone ring & crossed charred logs
    bevelRect(ctx, fx - 10, cy - 5, 20, 5, '#475569', '#0f172a');
    rect(ctx, fx - 7, cy - 8, 14, 4, '#78350f');
    rect(ctx, fx - 5, cy - 9, 10, 3, '#451a03');
    // Animated campfire flames
    rect(ctx, fx - 5, cy - 16 - flame * 2, 10, 8 + flame * 2, '#f97316');
    rect(ctx, fx - 3, cy - 18 - (1 - flame) * 2, 6, 8, '#facc15');
    rect(ctx, fx - 1, cy - 15, 3, 5, '#ffffff');
    // Rising embers
    for (let i = 0; i < 3; i++) {
      const p = (now * 0.0026 + i * 0.34) % 1;
      const ex = fx + Math.sin(now * 0.007 + i * 2.2) * 6;
      const ey = cy - 16 - p * 22;
      rect(ctx, ex, ey, 2, 2, i % 2 === 0 ? '#fef08a' : '#fb923c');
    }

    // --- Armored Wolf Furry Mercenary (right-center) ---
    // Fluffy wagging grey-silver wolf tail
    bevelRect(ctx, mx + 6, cy - 15 + bob + tailWag, 9, 5, '#64748b', '#0f172a');
    rect(ctx, mx + 11, cy - 14 + bob + tailWag, 4, 3, '#e2e8f0');

    // Glowing Claymore Sword resting across shoulder!
    bevelRect(ctx, mx + 4, cy - 44 + bob, 6, 26, used ? '#64748b' : '#cbd5e1', '#0f172a');
    rect(ctx, mx + 6, cy - 42 + bob, 2, 22, used ? '#94a3b8' : '#38bdf8');
    rect(ctx, mx + 7, cy - 42 + bob, 1, 18, '#ffffff');
    // Gold claymore crossguard & grip
    bevelRect(ctx, mx + 2, cy - 20 + bob, 10, 3, '#facc15', '#0f172a');
    rect(ctx, mx + 6, cy - 17 + bob, 2, 6, '#78350f');

    // Armored greaves & steel breastplate
    bevelRect(ctx, mx - 6, cy - 10, 5, 10, '#1e293b', '#0f172a');
    bevelRect(ctx, mx + 1, cy - 10, 5, 10, '#1e293b', '#0f172a');
    bevelRect(ctx, mx - 7, cy - 24 + bob, 14, 15, '#334155', '#0f172a');
    rect(ctx, mx - 5, cy - 22 + bob, 10, 4, '#64748b');
    rect(ctx, mx - 6, cy - 13 + bob, 12, 2, '#78350f');
    rect(ctx, mx - 1, cy - 14 + bob, 3, 4, '#facc15');
    // Armored pauldrons
    bevelRect(ctx, mx - 10, cy - 25 + bob, 5, 6, '#94a3b8', '#0f172a');
    bevelRect(ctx, mx + 5, cy - 25 + bob, 5, 6, '#94a3b8', '#0f172a');

    // Flowing red mercenary scarf
    bevelRect(ctx, mx - 7, cy - 26 + bob, 14, 4, '#dc2626', '#0f172a');
    rect(ctx, mx - 5, cy - 25 + bob, 10, 2, '#f87171');
    const scarfFlap = Math.round(Math.sin(now * 0.008) * 1.5);
    bevelRect(ctx, mx + 6, cy - 25 + bob + scarfFlap, 5, 9, '#b91c1c', '#0f172a');

    // Pointed wolf ears + wolf snout head + sharp amber eyes
    bevelRect(ctx, mx - 7, cy - 41 + bob, 4, 7, '#64748b', '#0f172a');
    rect(ctx, mx - 6, cy - 39 + bob, 2, 3, '#e2e8f0');
    bevelRect(ctx, mx + 3, cy - 41 + bob, 4, 7, '#64748b', '#0f172a');
    rect(ctx, mx + 4, cy - 39 + bob, 2, 3, '#e2e8f0');
    bevelRect(ctx, mx - 6, cy - 36 + bob, 12, 11, '#64748b', '#0f172a');
    // Wolf snout facing left toward campfire/player
    rect(ctx, mx - 6, cy - 31 + bob, 6, 4, '#e2e8f0');
    rect(ctx, mx - 6, cy - 31 + bob, 2, 2, '#0f172a');
    // Glowing determined eyes
    rect(ctx, mx - 4, cy - 34 + bob, 3, 2, '#facc15');
    rect(ctx, mx + 1, cy - 34 + bob, 2, 2, '#facc15');

    // Floating spinning gold coin emblem above mercenary when available!
    if (!used) {
      const coinBob = Math.round(Math.sin(now * 0.007) * 2.5);
      const coinW = Math.max(4, Math.round(Math.abs(Math.cos(now * 0.005)) * 10));
      const coinX = Math.round(mx - coinW / 2);
      const coinY = cy - 55 + coinBob;
      ctx.save();
      try {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
        ctx.beginPath();
        ctx.arc(mx, coinY + 5, 8, 0, Math.PI * 2);
        ctx.fill();
      } finally {
        ctx.restore();
      }
      bevelRect(ctx, coinX, coinY, coinW, 10, '#facc15', '#78350f');
      if (coinW >= 6) {
        rect(ctx, coinX + 2, coinY + 2, coinW - 4, 6, '#fef08a');
      }
    }
  } else {
    // 'gacha': Colorful Retro Pixel Capsule Gacha Machine!
    topY = cy - 52;
    pillBorder = '#f472b6';
    pillText = '#fdf2f8';

    if (!used) {
      ctx.save();
      try {
        ctx.fillStyle = 'rgba(244, 114, 182, 0.24)';
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(cx, cy - 28, 28, 0, Math.PI * 2);
        ctx.fill();
      } finally {
        ctx.restore();
      }
    }

    // Lower crimson-red arcade base cabinet
    bevelRect(ctx, cx - 14, cy - 22, 28, 22, used ? '#64748b' : '#e11d48', '#1e1024');
    // Gold trim & dispense chute
    rect(ctx, cx - 12, cy - 20, 24, 3, '#facc15');
    bevelRect(ctx, cx - 10, cy - 9, 10, 7, '#0f172a', '#94a3b8');
    // Silver turn-crank dial on right
    bevelRect(ctx, cx + 3, cy - 15, 7, 7, '#e2e8f0', '#0f172a');
    rect(ctx, cx + 4, cy - 12, 5, 2, '#475569');

    // Clear glass capsule globe
    bevelRect(ctx, cx - 13, cy - 42, 26, 20, '#1e293b', '#e2e8f0');
    rect(ctx, cx - 11, cy - 40, 22, 16, '#0f172a');

    // Colorful pixel capsules inside globe
    const capsuleCols = ['#38bdf8', '#f472b6', '#facc15', '#4ade80', '#c084fc', '#fb923c'];
    const capOffsets = [
      [-8, -29],
      [-2, -28],
      [4, -29],
      [-6, -34],
      [1, -35],
      [6, -33],
    ];
    for (let i = 0; i < capOffsets.length; i++) {
      const bounce = !used ? Math.round(Math.sin(now * 0.008 + i * 1.4) * 1.2) : 0;
      const [ox, oy] = capOffsets[i];
      const col = used ? '#475569' : capsuleCols[i % capsuleCols.length];
      rect(ctx, cx + ox, cy + oy + bounce, 5, 5, col);
      rect(ctx, cx + ox, cy + oy + bounce, 5, 2, '#ffffff');
    }

    // Glass highlight streak
    rect(ctx, cx - 10, cy - 39, 2, 10, 'rgba(255,255,255,0.45)');

    // Top crown dome + blinking arcade marquee lights
    bevelRect(ctx, cx - 11, cy - 47, 22, 6, used ? '#475569' : '#f43f5e', '#1e1024');
    rect(ctx, cx - 6, cy - 50, 12, 4, '#facc15');
    if (!used) {
      const blink = Math.floor(now / 220) % 2 === 0;
      rect(ctx, cx - 8, cy - 45, 2, 2, blink ? '#fef08a' : '#38bdf8');
      rect(ctx, cx - 1, cy - 45, 2, 2, blink ? '#38bdf8' : '#fef08a');
      rect(ctx, cx + 6, cy - 45, 2, 2, blink ? '#fef08a' : '#38bdf8');
    }
  }

  if (nearPlayer && (!used || shrine.kind === 'instructor')) {
    drawInteractPill(ctx, cx, topY, interactLabel || shrine.title, pillBorder, pillText, now);
  }
}

/**
 * Draws an ornate Soul Knight stone-and-gold weapon pedestal resting on `(x, y)`.
 * Radiates a shimmering upward light column & pulsing rarity aura when `!taken`,
 * dims cleanly once `taken`, and renders a crisp `[E]` prompt banner when `near && !taken`.
 */
const roguelikeGradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedRoguelikeGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  create: () => CanvasGradient
): CanvasGradient {
  let map = roguelikeGradCache.get(ctx);
  if (!map) {
    map = new Map();
    roguelikeGradCache.set(ctx, map);
  }
  let grad = map.get(key);
  if (!grad) {
    if (map.size >= 32) {
      map.clear();
    }
    grad = create();
    map.set(key, grad);
  }
  return grad;
}

export function drawWeaponPedestal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  taken: boolean,
  near: boolean,
  promptLabel: string,
  rarityHex: string,
  now: number
): void {
  const cx = Math.round(x);
  const cy = Math.round(y);
  const pulse = 0.7 + 0.3 * Math.sin(now * 0.006);

  // Ground contact shadow
  ctx.fillStyle = 'rgba(8, 10, 20, 0.5)';
  ctx.fillRect(cx - 20, cy - 2, 40, 4);

  if (!taken) {
    // Shimmering upward vertical light column!
    const colW = 24 + Math.round(Math.sin(now * 0.008) * 2);
    const colH = 66;
    ctx.save();
    try {
      const grad = getCachedRoguelikeGrad(ctx, `ped:${rarityHex}`, () => {
        const g = ctx.createLinearGradient(0, 0, 0, -colH);
        g.addColorStop(0, rarityHex);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        return g;
      });
      ctx.save();
      try {
        ctx.translate(cx, cy - 20);
        ctx.globalAlpha = 0.24 * pulse;
        ctx.fillStyle = grad;
        ctx.fillRect(Math.round(-colW / 2), -colH, colW, colH);
      } finally {
        ctx.restore();
      }

      // Brighter inner light core beam
      ctx.globalAlpha = 0.34 * pulse;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 4, cy - 20 - Math.round(colH * 0.72), 8, Math.round(colH * 0.72));

      // Pulsing rarity aura ring above the pedestal altar
      ctx.globalAlpha = 0.55 * pulse;
      ctx.strokeStyle = rarityHex;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 34, 15 + pulse * 3, 5 + pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }

    // Rising sparkling light motes
    for (let i = 0; i < 4; i++) {
      const p = (now * 0.0024 + i * 0.25) % 1;
      const mx = Math.round(cx + Math.sin(now * 0.005 + i * 2.1) * 11);
      const my = Math.round(cy - 22 - p * 46);
      rect(ctx, mx, my, 2, 2, i % 2 === 0 ? rarityHex : '#ffffff');
    }
  }

  // Stepped ornate stone-and-gold Soul Knight pedestal
  const stoneDark = taken ? '#1e293b' : '#334155';
  const stoneMid = taken ? '#334155' : '#475569';
  const stoneHi = taken ? '#475569' : '#94a3b8';
  const goldTrim = taken ? '#64748b' : '#facc15';
  const goldHi = taken ? '#94a3b8' : '#fef08a';

  // Wide lower plinth
  bevelRect(ctx, cx - 18, cy - 6, 36, 6, stoneDark, '#090d16');
  rect(ctx, cx - 16, cy - 5, 32, 1, stoneHi);
  // Fluted central pedestal column
  bevelRect(ctx, cx - 12, cy - 17, 24, 12, stoneMid, '#090d16');
  rect(ctx, cx - 9, cy - 15, 2, 8, stoneDark);
  rect(ctx, cx + 7, cy - 15, 2, 8, stoneDark);
  // Inlaid rarity gem in center of pedestal column
  bevelRect(ctx, cx - 4, cy - 15, 8, 8, goldTrim, '#090d16');
  rect(ctx, cx - 2, cy - 13, 4, 4, taken ? '#1e293b' : rarityHex);
  if (!taken) {
    rect(ctx, cx - 2, cy - 13, 2, 1, '#ffffff');
  }

  // Ornate upper gold-trimmed altar slab
  bevelRect(ctx, cx - 16, cy - 22, 32, 6, stoneMid, '#090d16');
  rect(ctx, cx - 15, cy - 21, 30, 2, goldTrim);
  rect(ctx, cx - 12, cy - 21, 24, 1, goldHi);

  // Crisp [E] interact prompt banner when near & available
  if (near && !taken) {
    const label = promptLabel
      ? promptLabel.includes('[E]')
        ? promptLabel
        : `[E] ${promptLabel}`
      : '[E] 拾取武器';
    drawInteractPill(ctx, cx, cy - 58, label, rarityHex, '#fef9c3', now);
  }
}

/**
 * Draws a swirling Soul Knight / Dead Cells Dimensional Floor Portal resting on `(portal.x, portal.y)`.
 * Locked state shows iron-barred dark arcane seal; unlocked state radiates a rotating cyan-gold
 * (or triumphant rainbow-gold for final victory) dimensional vortex!
 */
export function drawFloorPortal(
  ctx: CanvasRenderingContext2D,
  portal: FloorPortal,
  unlocked: boolean,
  nearPlayer: boolean,
  interactLabel: string,
  now: number
): void {
  const cx = Math.round(portal.x);
  const cy = Math.round(portal.y);
  const isFinal = Boolean(portal.isFinalVictory);

  // Ground shadow
  ctx.fillStyle = 'rgba(6, 8, 18, 0.55)';
  ctx.fillRect(cx - 26, cy - 2, 52, 5);

  // Outer radiant dimensional aura when unlocked
  if (unlocked) {
    const pulse = 0.72 + 0.28 * Math.sin(now * 0.0055);
    ctx.save();
    try {
      ctx.fillStyle = isFinal ? 'rgba(250, 204, 21, 0.26)' : 'rgba(56, 189, 248, 0.25)';
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(cx, cy - 30, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isFinal ? 'rgba(244, 114, 182, 0.22)' : 'rgba(168, 85, 247, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy - 30, 24, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }
  }

  // Stepped ancient portal dais
  bevelRect(ctx, cx - 24, cy - 6, 48, 6, '#475569', '#090d16');
  bevelRect(ctx, cx - 20, cy - 11, 40, 6, '#64748b', '#090d16');

  // Portal interior background recess
  rect(ctx, cx - 15, cy - 52, 30, 42, '#070a18');

  if (unlocked) {
    // Swirling vortex rings + rotating spiral pixel arms
    const spin = now * 0.005;
    const outerCol = isFinal ? '#f59e0b' : '#7c3aed';
    const midCol = isFinal ? '#f472b6' : '#0ea5e9';
    const coreCol = isFinal ? '#fef08a' : '#7dd3fc';

    ctx.save();
    try {
      ctx.translate(cx, cy - 31);

      ctx.fillStyle = outerCol;
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 19, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = midCol;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rotating vortex swirl specks
      for (let i = 0; i < 8; i++) {
        const a = spin + (i / 8) * Math.PI * 2;
        const rX = 5 + (i % 3) * 3;
        const rY = 7 + (i % 3) * 4;
        const px = Math.round(Math.cos(a) * rX);
        const py = Math.round(Math.sin(a) * rY);
        rect(ctx, px - 1, py - 1, 3, 3, i % 2 === 0 ? coreCol : '#ffffff');
      }

      // Pulsing white-gold core
      const coreScale = 4 + Math.sin(now * 0.01) * 1.4;
      ctx.fillStyle = coreCol;
      ctx.beginPath();
      ctx.ellipse(0, 0, coreScale, coreScale * 1.35, 0, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, -2, -3, 4, 6, '#ffffff');
    } finally {
      ctx.restore();
    }

    // Rising dimensional motes
    for (let i = 0; i < 6; i++) {
      const p = (now * 0.0022 + i * 0.17) % 1;
      const mx = cx + Math.sin(now * 0.004 + i * 2.1) * 18;
      const my = cy - 10 - p * 52;
      rect(ctx, mx, my, 2, 2, isFinal ? '#fef08a' : i % 2 === 0 ? '#7dd3fc' : '#d8b4fe');
    }
  } else {
    // Locked dim arcane seal + iron energy bars
    rect(ctx, cx - 13, cy - 50, 26, 38, '#17152b');
    for (let bx = cx - 10; bx <= cx + 8; bx += 6) {
      rect(ctx, bx, cy - 50, 2, 38, '#475569');
    }
    rect(ctx, cx - 13, cy - 33, 26, 3, '#64748b');
    // Dim crimson lock sigil
    bevelRect(ctx, cx - 5, cy - 36, 10, 9, '#7f1d1d', '#090d16');
    rect(ctx, cx - 2, cy - 33, 4, 3, '#f87171');
  }

  // Twin carved gothic stone pillars framing the portal
  bevelRect(ctx, cx - 22, cy - 54, 8, 44, '#475569', '#090d16');
  bevelRect(ctx, cx + 14, cy - 54, 8, 44, '#475569', '#090d16');
  // Rune inlays along pillars
  const runeCol = unlocked ? (isFinal ? '#fde047' : '#38bdf8') : '#334155';
  for (let ry = cy - 46; ry <= cy - 20; ry += 10) {
    rect(ctx, cx - 19, ry, 2, 5, runeCol);
    rect(ctx, cx + 17, ry, 2, 5, runeCol);
  }

  // Pointed gothic archway lintel + keystone gem
  bevelRect(ctx, cx - 24, cy - 60, 48, 8, '#64748b', '#090d16');
  bevelRect(ctx, cx - 16, cy - 65, 32, 6, '#94a3b8', '#090d16');
  bevelRect(ctx, cx - 5, cy - 68, 10, 10, '#cbd5e1', '#090d16');
  rect(
    ctx,
    cx - 2,
    cy - 65,
    4,
    4,
    unlocked ? (isFinal ? '#fef08a' : '#38bdf8') : '#ef4444'
  );

  // Interactive prompt pill
  if (nearPlayer) {
    if (unlocked) {
      drawInteractPill(
        ctx,
        cx,
        cy - 68,
        interactLabel || portal.label,
        isFinal ? '#facc15' : '#38bdf8',
        isFinal ? '#fef9c3' : '#e0f2fe',
        now
      );
    } else {
      drawInteractPill(ctx, cx, cy - 68, '击败首领后开启', '#f87171', '#fee2e2', now);
    }
  }
}

/**
 * Generates the bespoke 3-6 Victory Hall ("星穹荣耀殿堂") — a grand, peaceful marble sanctuary
 * with red triumph carpet, golden light pillars, and a radiant golden Champion Trophy pedestal
 * right in the center of the hall!
 */
export function generateVictoryHallFloor(biomeOverride?: BiomeDef): FloorMap {
  const biome = biomeOverride ?? getBiomeById('astral');
  const stageBoss = pickBiomeBoss(biome, 36000);
  const w = 720;
  const h = 420;
  const floorY = 356;
  const centerX = Math.round(w / 2);

  const hallRoom: RoguelikeRoomDef = {
    id: 'victory_hall_3_6',
    name: '星穹荣耀殿堂',
    subtitle: 'HALL OF CHAMPIONS — FLOOR 3-6',
    kind: 'treasure',
    theme: 'starSanctum',
    width: w,
    height: h,
    gridX: 0,
    gridY: 0,
    platforms: [
      // Solid grand hall floor
      { x: 0, y: floorY, w, h: h - floorY },
      // Left & right solid marble walls + ceiling
      { x: 0, y: 0, w: 28, h },
      { x: w - 28, y: 0, w: 28, h },
      { x: 0, y: 0, w, h: 24 },
      // Symmetrical ceremonial stepped side balconies (one-way)
      { x: 76, y: 278, w: 120, h: 14, oneWay: true },
      { x: w - 196, y: 278, w: 120, h: 14, oneWay: true },
    ],
    spikes: [],
    sawblades: [],
    traps: [],
    checkpoints: [],
    chests: [],
    victoryTrophy: {
      x: centerX,
      y: floorY,
      label: '举起星穹冠军奖杯 (通关结算)',
    },
    enemies: [],
    connections: {},
    exits: {},
  };

  return {
    stage: 3,
    subFloor: 5,
    floorDepth: 16,
    stageName: '星穹荣耀殿堂',
    floorCode: '3-6',
    biome,
    stageBoss,
    seed: 363636,
    gridW: 1,
    gridH: 1,
    startRoomId: hallRoom.id,
    bossOrPortalRoomId: hallRoom.id,
    rooms: { [hallRoom.id]: hallRoom },
    roomList: [hallRoom],
  };
}

/** Crisp pixel-art golden Champion Trophy drawn either on its 3-6 pedestal or held high above the hero! */
export function drawHeldVictoryTrophy(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  now: number,
  scale = 1
): void {
  const pulse = 0.72 + Math.sin(now * 0.008) * 0.28;
  ctx.save();
  try {
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(scale, scale);

    // Soft radiant golden aura rings (zero shadowBlur!)
    const auraGrad = getCachedRoguelikeGrad(ctx, 'trophy:aura', () => {
      const g = ctx.createRadialGradient(0, -10, 2, 0, -10, 32);
      g.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
      g.addColorStop(0.55, 'rgba(250, 204, 21, 0.18)');
      g.addColorStop(1, 'rgba(250, 204, 21, 0)');
      return g;
    });
    ctx.save();
    try {
      ctx.globalAlpha = pulse;
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, -10, 32, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }

    // Trophy dark walnut base & brass plaque
    bevelRect(ctx, -9, -4, 18, 5, '#78350f', '#090d16');
    rect(ctx, -6, -3, 12, 2, '#facc15');
    // Tapered stem
    bevelRect(ctx, -4, -9, 8, 5, '#d97706', '#090d16');
    rect(ctx, -2, -9, 3, 5, '#fde047');
    // Curved side handles
    rect(ctx, -14, -20, 4, 2, '#f59e0b');
    rect(ctx, -15, -18, 2, 6, '#d97706');
    rect(ctx, -13, -12, 4, 2, '#f59e0b');
    rect(ctx, 10, -20, 4, 2, '#f59e0b');
    rect(ctx, 13, -18, 2, 6, '#d97706');
    rect(ctx, 9, -12, 4, 2, '#f59e0b');
    // Main golden chalice cup
    bevelRect(ctx, -10, -22, 20, 13, '#eab308', '#090d16');
    rect(ctx, -8, -20, 16, 9, '#facc15');
    rect(ctx, -7, -19, 4, 7, '#fef9c3');
    rect(ctx, 4, -19, 2, 7, '#ca8a04');
    // Top rim
    bevelRect(ctx, -11, -24, 22, 3, '#fde047', '#090d16');
    // Center star gem
    rect(ctx, -2, -17, 4, 4, '#ffffff');
    rect(ctx, -1, -18, 2, 6, '#fef08a');
    rect(ctx, -3, -16, 6, 2, '#fef08a');

    // Floating starlight sparkles
    for (let i = 0; i < 4; i++) {
      const ang = now * 0.003 + i * (Math.PI / 2);
      const sx = Math.round(Math.cos(ang) * 16);
      const sy = Math.round(-13 + Math.sin(ang) * 12);
      rect(ctx, sx, sy, 2, 2, i % 2 === 0 ? '#ffffff' : '#fef08a');
    }
  } finally {
    ctx.restore();
  }
}

/** Draws the grand 3-6 Victory Hall ceremonial carpet, golden light shaft & central trophy pedestal */
export function drawVictoryTrophyPedestal(
  ctx: CanvasRenderingContext2D,
  trophy: { x: number; y: number; label: string },
  lifted: boolean,
  nearPlayer: boolean,
  interactLabel: string,
  now: number
): void {
  const cx = Math.round(trophy.x);
  const cy = Math.round(trophy.y);

  // Ceremonial royal red & gold carpet stretching left and right from the center pedestal
  rect(ctx, cx - 290, cy - 3, 580, 4, '#991b1b');
  rect(ctx, cx - 290, cy - 4, 580, 1, '#facc15');
  rect(ctx, cx - 290, cy + 1, 580, 1, '#facc15');

  // Vertical heavenly golden sunbeam illuminating the center pedestal
  const beamPulse = 0.8 + Math.sin(now * 0.004) * 0.2;
  const beamGrad = getCachedRoguelikeGrad(ctx, 'trophy:beam', () => {
    const g = ctx.createLinearGradient(0, -260, 0, 0);
    g.addColorStop(0, 'rgba(254, 240, 138, 0.03)');
    g.addColorStop(0.65, 'rgba(250, 204, 21, 0.14)');
    g.addColorStop(1, 'rgba(254, 249, 195, 0.28)');
    return g;
  });
  ctx.save();
  try {
    ctx.translate(cx, cy);
    ctx.globalAlpha = beamPulse;
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(-58, -260);
    ctx.lineTo(58, -260);
    ctx.lineTo(34, 0);
    ctx.lineTo(-34, 0);
    ctx.closePath();
    ctx.fill();
  } finally {
    ctx.restore();
  }

  // Flanked twin golden triumph braziers
  for (const dir of [-1, 1]) {
    const bx = cx + dir * 74;
    bevelRect(ctx, bx - 7, cy - 22, 14, 22, '#64748b', '#090d16');
    bevelRect(ctx, bx - 10, cy - 26, 20, 5, '#eab308', '#090d16');
    const flameH = 9 + Math.round(Math.sin(now * 0.014 + dir) * 2.5);
    rect(ctx, bx - 5, cy - 26 - flameH, 10, flameH, '#f59e0b');
    rect(ctx, bx - 3, cy - 26 - Math.max(4, flameH - 3), 6, Math.max(4, flameH - 3), '#fef08a');
  }

  // Tiered white-marble & gold victory dais
  bevelRect(ctx, cx - 34, cy - 8, 68, 8, '#cbd5e1', '#090d16');
  bevelRect(ctx, cx - 24, cy - 16, 48, 8, '#e2e8f0', '#090d16');
  rect(ctx, cx - 22, cy - 16, 44, 2, '#facc15');
  bevelRect(ctx, cx - 14, cy - 30, 28, 14, '#f8fafc', '#090d16');
  rect(ctx, cx - 4, cy - 26, 8, 6, '#facc15');
  rect(ctx, cx - 2, cy - 24, 4, 2, '#fef9c3');

  // Floating Golden Champion Trophy above pedestal (disappears from pedestal once lifted by player!)
  if (!lifted) {
    const bob = Math.sin(now * 0.0055) * 3.5;
    drawHeldVictoryTrophy(ctx, cx, cy - 32 + bob, now, 1.15);
    if (nearPlayer) {
      drawInteractPill(
        ctx,
        cx,
        cy - 76,
        interactLabel || trophy.label,
        '#facc15',
        '#fef9c3',
        now
      );
    }
  }
}
