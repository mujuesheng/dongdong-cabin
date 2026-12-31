import { bevelRect, rect } from './pixelRenderer';
import type { BossVariant, RoguelikeRoomDef, RoomTheme } from './roguelikeDungeon';
import { drawBiomeBoss, type BiomeBackdropStyle, type BiomeBossDef } from './dungeonBiomes';
import { EXTRA_ENEMY_META, updateExtraEnemyAI } from './dungeonEnemiesExtraAI';
import { drawExtraEnemy } from './dungeonEnemiesExtraArt';
import { drawModularBoss, drawModularMonster, type ModularKineticOpts } from './modularHdSprites';
import {
  BIOME_ENEMY_CATALOG,
  drawBiomeEliteAuraRing,
  drawBiomeEnemyBackLayer,
  drawBiomeEnemyFrontLayer,
  getBiomeEnemySpecById,
  getFloorDifficultyProfile,
  updateBiomeEnemySignatureSkill,
  type BiomeEnemySpec,
} from './biomeEnemyCatalog';
import { resolveBossAIScript } from './dungeonBossCatalog24';
import {
  drawBossOrbitShieldAndAura,
  ensureBossRuntime,
  updateCalamityBossAI,
  type BossArenaHazard,
  type BossRuntimeState,
} from './dungeonBossEngine';

const DASH_6_4: number[] = [6, 4];
const DASH_5_4: number[] = [5, 4];
const DASH_EMPTY: number[] = [];

export type FurryEnemySpecies =
  | 'wolf'
  | 'fox'
  | 'bear'
  | 'cat'
  | 'rabbit'
  | 'raccoon'
  | 'shiba'
  | 'dragon'
  | 'owl'
  | 'shark';

// ============================================================================
// Rich Biome Enemy & Boss Types
// ============================================================================
export type EnemyKind =
  | 'slime'          // 史莱姆: elastic jumping slime (forest green / fungal cyan / crystal pink)
  | 'crawler'        // 地底爬虫: armored multi-legged bug that charges or spits lobbed venom
  | 'goblin'         // 地牢哥布林: agile pointy-eared rogue throwing arcing bombs!
  | 'furryMerc'      // 福瑞剑刃雇佣兵: armored wolf/fox knight performing telegraphed sword-lunge slashes!
  | 'furryCrossbow'  // 福瑞弩手雇佣兵: hooded lynx/fox archer aiming with telegraph line & firing fast bolts!
  | 'fungalSpore'    // 幽光孢子飞蛾: glowing winged moth-fly releasing drifting spore orbs
  | 'crystalGolem'   // 紫晶傀儡卫士: heavy crystal guardian slamming shockwaves
  | 'astralMage'     // 星穹秘法学者: robed arcane caster firing 3-orb star bursts
  // --- 20 Brand-New Biome-Native Enemy Species (Total 28 + Boss!) ---
  | 'boarCharger'     // 狂暴野猪冲锋手: stamps hoofs -> unstoppable bull rush!
  | 'mantisAssassin'  // 螳螂暗影刺客: blinks behind player -> rapid X-claw dash!
  | 'shieldKnight'    // 重盾铁卫犬: blocks frontal shots + shield bash shockwave!
  | 'yetiCrusher'     // 雪原巨熊砸地手: leaps high -> ground slam twin shockwaves + falling ice/rock!
  | 'mimicBox'        // 伪装宝箱怪: springs open chomping + hop chase + tooth pellets!
  | 'sawDrone'        // 发条锯刃无人机: hovering lock-on -> spinning saw-charge dive!
  | 'skeletonWarrior' // 骸骨剑士: bone-blade lunge + returning boomerang bone!
  | 'candyBazooka'    // 糖果礼花炮手: giant cluster gumdrop bomb splitting into 6 radial pellets!
  | 'chalkSniper'     // 黑板粉笔狙击猫: laser aim -> 3-round bouncing chalk burst!
  | 'mortarTurtle'    // 重炮龟炮手: 3 high-arc parabolic artillery shells!
  | 'flamethrowerImp' // 喷火小恶魔: hovering 5-orb sweeping flame stream!
  | 'laserTurret'     // 悬浮激光浮游炮: aim line -> 4-bolt supersonic rail volley!
  | 'boomerangFox'    // 飞镖忍狐: agile hopper throwing curving boomerang shurikens!
  | 'spiralWeaver'    // 星环弹幕织法枭: floating 6-way rotating spiral bullet barrage!
  | 'frostWisp'       // 极寒冰霜灵: sine-weaving spirit firing 8-way diamond frost rings!
  | 'thunderHawk'     // 雷鸣猎鹰: swoops aloft dropping vertical thunder strikes!
  | 'acidPuffer'      // 深海剧毒河豚: inflates huge -> 8-direction radial venom nova!
  | 'necroAcolyte'    // 幽冥唤灵巫师: teleports & fires gentle homing spirit skulls!
  | 'magmaElemental'  // 熔岩震荡巨灵: triple staggered ground shockwaves + volcanic fountain!
  | 'cyberHacker'     // 赛博霓虹黑客猫: digital glitch blink + twin sine-wave plasma helix!
  | 'boss';           // Stage Bosses: 24 Biome Bosses!

export interface ActiveEnemy {
  id: string;
  kind: EnemyKind;
  displayName: string;
  variant: number;
  furrySpecies?: FurryEnemySpecies;
  bossVariant?: BossVariant;
  biomeBoss?: BiomeBossDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  patrolMin: number;
  patrolMax: number;
  homeFloorY: number;
  facing: -1 | 1;
  hurtFlash: number;
  burnMs: number;
  aiTimer: number;
  aiState: 'patrol' | 'telegraph' | 'attack' | 'recover' | 'jump' | 'orbCast';
  aimAngle?: number;
  grounded?: boolean;
  poisonMs?: number;
  slowMs?: number;
  frostRelicSlowMs?: number;
  stunMs?: number;
  vulnMs?: number;
  whipTagMs?: number;
  whipTagBonus?: number;
  whipTagEffect?: string;
  whipTagColor?: string;
  firecrackerReady?: boolean;
  darkHarvestReady?: boolean;
  prismCrit?: boolean;
  isElite?: boolean;
  shieldFront?: boolean;
  shieldFrontTimerMs?: number;
  skillLeapTimerMs?: number;
  specialPhase?: number;
  /** Exact 24×20 biome-native enemy catalog ID (e.g. 'school_03') */
  biomeSpecId?: string;
  /** Independent cooldown timer for this biome enemy's unique signature combat module */
  biomeSkillTimer?: number;
  /** Fairness rule: enemy's very first volley deflects slightly past the player as a readable warning shot! */
  firstShotFired?: boolean;
  firstVolleyUntilMs?: number;
  /** Indestructible Corgi Scarecrow Training Dummy (Training Range mode) */
  isTrainingDummy?: boolean;
  dummyAnchorX?: number;
  dummyWobble?: number;
  dummyWobbleVel?: number;
  /** Calamity-Grade 24-Boss independent runtime state (3 phases, orbit shield, stagger, desperation cycle) */
  bossRuntime?: BossRuntimeState;
}

export interface EnemyProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife?: number;
  color: string;
  kind?: 'orb' | 'bolt' | 'bomb' | 'venom' | 'wave';
  gravity?: number;
  radius?: number;
  homing?: boolean;
  boomerang?: boolean;
  originX?: number;
  originY?: number;
  ageMs?: number;
  splitOnExpire?: boolean;
  splitCount?: number;
  sineWave?: boolean;
  waveAmp?: number;
  wavePhase?: number;
  bouncesLeft?: number;
  // ---- 5 Exotic Calamity Projectile Trajectory Modifiers ----
  /** 1) Empress of Light Delayed Lock-On Spear: hovers with laser sight until delayedLockMs, then dashes at lockSpeed! */
  delayedLockMs?: number;
  lockSpeed?: number;
  lockAngle?: number;
  lockedFired?: boolean;
  /** Only live-retarget lockAngle during hover when explicitly enabled (e.g., spear_array, not time_stop_barrage). */
  trackUntilLock?: boolean;
  /** 2) Archimedean Spiral / Vortex Orbit: orbits around (vortexCx, vortexCy) while expanding/contracting! */
  vortexCx?: number;
  vortexCy?: number;
  vortexAng?: number;
  vortexRadius?: number;
  vortexAngVel?: number;
  vortexRadVel?: number;
  /** 3) 90° Right-Angle Glitch Turn: snaps perpendicular toward player at turnAtMs! */
  turnAtMs?: number;
  turnSpeed?: number;
  turned?: boolean;
  /** 4) Decel Hover Minefield: brakes quickly to hover midair, then detonates into radial burst at decelMineMs! */
  decelMineMs?: number;
  mineBurstCount?: number;
  /** 5) Mid-Flight Petal Bloom: blooms into a counter-rotating flower ring at bloomAtMs! */
  bloomAtMs?: number;
  bloomCount?: number;
  bloomed?: boolean;
  bloomAccent?: string;
}

// ============================================================================
// Deterministic Seeded PRNG & Constants
// ============================================================================
function createLocalRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)];
  return { next, pick };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const GROUNDED_KINDS = new Set<EnemyKind>([
  'slime',
  'crawler',
  'goblin',
  'furryMerc',
  'furryCrossbow',
  'crystalGolem',
  'boss',
  'boarCharger',
  'mantisAssassin',
  'shieldKnight',
  'yetiCrusher',
  'mimicBox',
  'skeletonWarrior',
  'candyBazooka',
  'chalkSniper',
  'mortarTurtle',
  'boomerangFox',
  'magmaElemental',
  'cyberHacker',
]);

const BOSS_NAMES: Record<BossVariant, string> = {
  forestWolf: '森林狼王 · 古藤守卫',
  crystalQueen: '晶翼女皇 · 棱镜织者',
  abyssOverlord: '终焉深渊守望者',
};

const CORE_ENEMY_DIMENSIONS: Partial<Record<EnemyKind, { w: number; h: number }>> = {
  slime: { w: 22, h: 16 },
  crawler: { w: 26, h: 16 },
  goblin: { w: 20, h: 24 },
  furryMerc: { w: 24, h: 32 },
  furryCrossbow: { w: 22, h: 30 },
  fungalSpore: { w: 22, h: 20 },
  crystalGolem: { w: 30, h: 38 },
  astralMage: { w: 24, h: 32 },
  boss: { w: 44, h: 52 },
};

function getEnemyDimensions(kind: EnemyKind, scale = 1): { w: number; h: number } {
  const extra = Object.prototype.hasOwnProperty.call(EXTRA_ENEMY_META, kind)
    ? EXTRA_ENEMY_META[kind]
    : undefined;
  const coreDim = Object.prototype.hasOwnProperty.call(CORE_ENEMY_DIMENSIONS, kind)
    ? CORE_ENEMY_DIMENSIONS[kind]
    : undefined;
  const base = extra ? { w: extra.w, h: extra.h } : coreDim ?? { w: 24, h: 28 };
  return {
    w: Math.max(16, Math.round(base.w * scale)),
    h: Math.max(16, Math.round(base.h * scale)),
  };
}

function getDisplayName(kind: EnemyKind, variant: number, bossVariant?: BossVariant): string {
  const extra = Object.prototype.hasOwnProperty.call(EXTRA_ENEMY_META, kind)
    ? EXTRA_ENEMY_META[kind]
    : undefined;
  if (extra) {
    return extra.names[Math.abs(variant) % extra.names.length];
  }
  switch (kind) {
    case 'slime':
      return variant === 1 ? '毒雾史莱姆' : variant === 2 ? '水晶史莱姆' : '森林史莱姆';
    case 'crawler':
      return variant === 1 ? '毒牙爬虫' : '地底爬虫';
    case 'goblin':
      return variant === 1 ? '晶窟哥布林' : '地牢哥布林';
    case 'furryMerc':
      return variant === 2 ? '星穹剑刃雇佣兵' : '福瑞剑刃雇佣兵';
    case 'furryCrossbow':
      return '福瑞弩手雇佣兵';
    case 'fungalSpore':
      return variant === 2 ? '晶辉孢子飞蛾' : '幽光孢子飞蛾';
    case 'crystalGolem':
      return '紫晶傀儡卫士';
    case 'astralMage':
      return '星穹秘法学者';
    case 'boss':
      return bossVariant && Object.prototype.hasOwnProperty.call(BOSS_NAMES, bossVariant)
        ? BOSS_NAMES[bossVariant]
        : BOSS_NAMES.abyssOverlord;
    default:
      return '地牢魔物';
  }
}

function computeEnemyHp(kind: EnemyKind, floorDepth: number, isElite: boolean, specHpMult = 1): number {
  const safeDepth = Number.isFinite(floorDepth) ? Math.max(1, Math.min(15, Math.round(floorDepth))) : 1;
  const stage = safeDepth <= 5 ? 1 : safeDepth <= 10 ? 2 : 3;
  const sub = ((safeDepth - 1) % 5) / 4; // 0..1 within the current stage

  if (kind === 'boss') {
    // Calamity 5x Death-Mode Boss HP Pool (scaled further by per-biome hpMult 1.25–1.65)
    return stage === 1 ? 800 : stage === 2 ? 1700 : 3000;
  }

  const stageMult =
    stage === 1
      ? 1.0 + sub * 0.45
      : stage === 2
      ? 2.1 + sub * 0.9
      : 3.9 + sub * 1.5;

  const coreBaseHpMap: Partial<Record<EnemyKind, number>> = {
    slime: 15,
    fungalSpore: 14,
    crawler: 19,
    goblin: 18,
    furryCrossbow: 20,
    furryMerc: 25,
    astralMage: 22,
    crystalGolem: 34,
  };

  const extra = Object.prototype.hasOwnProperty.call(EXTRA_ENEMY_META, kind)
    ? EXTRA_ENEMY_META[kind]
    : undefined;
  const coreBaseHp = Object.prototype.hasOwnProperty.call(coreBaseHpMap, kind)
    ? coreBaseHpMap[kind]
    : undefined;
  const baseHp = extra ? Math.round(21 * extra.hpMult) : coreBaseHp ?? 20;
  const eliteMult = isElite ? 1.65 : 1.0;
  return Math.max(1, Math.round(baseHp * stageMult * eliteMult * specHpMult));
}

export function getEnemySpawnMetadata(
  kind: EnemyKind,
  stage: 1 | 2 | 3,
  isElite: boolean,
  biomeSpecId?: string
): {
  kind: EnemyKind;
  w: number;
  h: number;
  hp: number;
  grounded: boolean;
  displayName: string;
  biomeSpec?: BiomeEnemySpec;
} {
  const spec = getBiomeEnemySpecById(biomeSpecId);
  const resolvedKind: EnemyKind = spec ? spec.archetype : kind;
  const dims = getEnemyDimensions(resolvedKind, spec?.skin.scale ?? 1);
  const floorDepth = stage === 1 ? 2 : stage === 2 ? 7 : 12;
  const hp = computeEnemyHp(resolvedKind, floorDepth, isElite, spec?.combat.hpMult ?? 1);
  return {
    kind: resolvedKind,
    w: dims.w,
    h: dims.h,
    hp,
    grounded: GROUNDED_KINDS.has(resolvedKind),
    displayName: spec ? spec.name : getDisplayName(resolvedKind, 0),
    biomeSpec: spec,
  };
}

interface FloorSnapResult {
  x: number;
  floorY: number;
  patrolMin: number;
  patrolMax: number;
  onSafeFloor: boolean;
}

/**
 * Checks whether an enemy body box `[x - halfW, feetY - enemyH, halfW*2, enemyH]`
 * overlaps any solid (`!oneWay && !bounce`) brick platform/wall in the room.
 * Standing cleanly ON TOP of a solid surface (`p.y >= feetY - 1`) is NOT an overlap.
 */
function enemyOverlapsSolidBrick(
  x: number,
  feetY: number,
  halfW: number,
  enemyH: number,
  solids: readonly { x: number; y: number; w: number; h: number }[],
  pad = 2
): boolean {
  const left = x - halfW - pad;
  const right = x + halfW + pad;
  const top = feetY - enemyH - pad;
  const bottom = feetY - 1; // allow standing flush on top of p.y === feetY
  for (const s of solids) {
    if (right > s.x && left < s.x + s.w && bottom > s.y && top < s.y + s.h) {
      return true;
    }
  }
  return false;
}

/**
 * Clamps horizontal patrol range `[pMin, pMax]` so the enemy never patrols into
 * adjacent solid bricks overlapping its vertical body band `[feetY - enemyH, feetY]`.
 */
function trimPatrolAgainstSolids(
  x: number,
  feetY: number,
  halfW: number,
  enemyH: number,
  pMin: number,
  pMax: number,
  solids: readonly { x: number; y: number; w: number; h: number }[]
): { patrolMin: number; patrolMax: number } {
  let leftBound = pMin;
  let rightBound = pMax;
  const top = feetY - enemyH + 2;
  const bottom = feetY - 2;
  for (const s of solids) {
    if (bottom <= s.y || top >= s.y + s.h) continue;
    // Solid brick sits strictly left of enemy center
    if (s.x + s.w <= x) {
      leftBound = Math.max(leftBound, s.x + s.w + halfW + 4);
    } else if (s.x >= x) {
      // Solid brick sits strictly right of enemy center
      rightBound = Math.min(rightBound, s.x - halfW - 4);
    }
  }
  if (leftBound > rightBound) {
    leftBound = x;
    rightBound = x;
  }
  return { patrolMin: Math.round(leftBound), patrolMax: Math.round(rightBound) };
}

/**
 * Scans `room.platforms` to snap a grounded enemy cleanly onto an open, reachable
 * floor/platform surface WITHOUT EVER overlapping solid brick terraces, pillars, or walls,
 * and trims its patrol bounds against adjacent solid bricks.
 */
function snapToFloorBelow(
  room: RoguelikeRoomDef,
  spawnX: number,
  spawnY: number,
  patrolMin: number,
  patrolMax: number,
  halfW: number,
  enemyH = 26
): FloorSnapResult {
  const solids = room.platforms.filter((p) => !p.oneWay && !p.bounce);
  const usableSurfaces = room.platforms.filter(
    (p) => !p.bounce && p.y > 42 && p.y <= room.height - 20 && p.w >= Math.max(44, halfW * 2 + 12)
  );

  const hitsSpikeAt = (cx: number, fy: number) =>
    room.spikes.some(
      (sp) =>
        cx + halfW > sp.x &&
        cx - halfW < sp.x + sp.w &&
        Math.abs(fy - (sp.y + sp.h)) < 16
    );

  const isValidStand = (cx: number, fy: number, plat: { x: number; y: number; w: number; h: number }) => {
    if (cx < Math.max(28 + halfW, plat.x + halfW + 4)) return false;
    if (cx > Math.min(room.width - 28 - halfW, plat.x + plat.w - halfW - 4)) return false;
    if (fy - enemyH < 30) return false;
    if (enemyOverlapsSolidBrick(cx, fy, halfW, enemyH, solids, 2)) return false;
    return true;
  };

  // 1. Check surfaces directly covering spawnX (including solid terraces whose top lifts the enemy OUT of the brick!)
  const columnSurfaces = usableSurfaces
    .filter((p) => spawnX >= p.x + halfW + 4 && spawnX <= p.x + p.w - halfW - 4)
    .sort((a, b) => {
      // Prefer surfaces at or near spawnY; if spawnY is inside a terrace (p.y < spawnY <= p.y + p.h), prioritize its top!
      const aEncloses = a.y <= spawnY && a.y + a.h >= spawnY - 4 ? -1000 : 0;
      const bEncloses = b.y <= spawnY && b.y + b.h >= spawnY - 4 ? -1000 : 0;
      return aEncloses + Math.abs(a.y - spawnY) - (bEncloses + Math.abs(b.y - spawnY));
    });

  let chosen: (typeof usableSurfaces)[number] | null = null;
  let snappedX = spawnX;
  let bestSpikeFree = false;

  for (const plat of columnSurfaces) {
    if (isValidStand(spawnX, plat.y, plat)) {
      const noSpike = !hitsSpikeAt(spawnX, plat.y);
      if (noSpike || !chosen) {
        chosen = plat;
        snappedX = spawnX;
        bestSpikeFree = noSpike;
        if (noSpike) break;
      }
    }
  }

  // 2. If spawnX is blocked by a solid brick/wall/pillar, scan all usable surfaces for the nearest 100% clear standing spot!
  if (!chosen || !bestSpikeFree) {
    let bestScore = Number.POSITIVE_INFINITY;
    for (const plat of usableSurfaces) {
      const minX = Math.max(28 + halfW, plat.x + halfW + 6);
      const maxX = Math.min(room.width - 28 - halfW, plat.x + plat.w - halfW - 6);
      if (minX > maxX) continue;
      // Sample candidate X points across this surface (clamped spawnX + evenly spaced points)
      const samples: number[] = [Math.max(minX, Math.min(maxX, spawnX))];
      const step = Math.max(20, Math.floor((maxX - minX) / 8));
      for (let sx = minX; sx <= maxX; sx += step) {
        samples.push(sx);
      }
      samples.push(maxX);
      for (const cx of samples) {
        if (!isValidStand(cx, plat.y, plat)) continue;
        const noSpike = !hitsSpikeAt(cx, plat.y);
        const dist = Math.abs(cx - spawnX) + Math.abs(plat.y - spawnY) * 1.4 + (noSpike ? 0 : 900);
        if (dist < bestScore) {
          bestScore = dist;
          chosen = plat;
          snappedX = cx;
          bestSpikeFree = noSpike;
        }
      }
    }
  }

  const floorY = chosen ? chosen.y : room.height - 48;
  const platLeft = chosen ? Math.max(28 + halfW, chosen.x + halfW + 6) : 36;
  const platRight = chosen ? Math.min(room.width - 28 - halfW, chosen.x + chosen.w - halfW - 6) : room.width - 36;

  // Keep patrol strictly on the platform and clear of any solid brick walls/terraces
  let pMin = Math.max(platLeft, Math.min(patrolMin, platRight));
  let pMax = Math.min(platRight, Math.max(patrolMax, pMin));
  if (snappedX < pMin) pMin = Math.max(platLeft, snappedX - 24);
  if (snappedX > pMax) pMax = Math.min(platRight, snappedX + 24);
  const trimmed = trimPatrolAgainstSolids(snappedX, floorY, halfW, enemyH, pMin, pMax, solids);
  snappedX = Math.max(trimmed.patrolMin, Math.min(trimmed.patrolMax, snappedX));

  return {
    x: Math.round(snappedX),
    floorY: Math.round(floorY),
    patrolMin: trimmed.patrolMin,
    patrolMax: trimmed.patrolMax,
    onSafeFloor: Boolean(chosen) && bestSpikeFree,
  };
}

/**
 * Guarantees a flying/aerial enemy NEVER spawns inside a solid brick wall, ceiling vault,
 * or thick interior masonry block, and trims its horizontal patrol bounds against solid bricks.
 */
function findSafeAerialSpawn(
  room: RoguelikeRoomDef,
  spawnX: number,
  spawnY: number,
  patrolMin: number,
  patrolMax: number,
  halfW: number,
  enemyH: number
): { x: number; y: number; patrolMin: number; patrolMax: number } {
  const solids = room.platforms.filter((p) => !p.oneWay && !p.bounce);
  const minX = 36 + halfW;
  const maxX = room.width - 36 - halfW;
  const minY = 44 + enemyH;
  const maxY = room.height - 64;

  let bestX = Math.max(minX, Math.min(maxX, spawnX));
  let bestY = Math.max(minY, Math.min(maxY, spawnY));

  if (enemyOverlapsSolidBrick(bestX, bestY, halfW, enemyH, solids, 5)) {
    // Expanding ring search for the closest open air pocket clear of all solid bricks
    let found = false;
    for (let radius = 24; radius <= 360 && !found; radius += 24) {
      const dirs: Array<[number, number]> = [
        [0, radius],
        [0, -radius],
        [radius, 0],
        [-radius, 0],
        [radius, radius],
        [-radius, radius],
        [radius, -radius],
        [-radius, -radius],
        [Math.round(radius * 0.5), radius],
        [-Math.round(radius * 0.5), radius],
        [radius, Math.round(radius * 0.5)],
        [-radius, Math.round(radius * 0.5)],
      ];
      for (const [dx, dy] of dirs) {
        const cx = Math.max(minX, Math.min(maxX, spawnX + dx));
        const cy = Math.max(minY, Math.min(maxY, spawnY + dy));
        if (!enemyOverlapsSolidBrick(cx, cy, halfW, enemyH, solids, 5)) {
          bestX = cx;
          bestY = cy;
          found = true;
          break;
        }
      }
    }
    // Exhaustive grid fallback if room is very dense
    if (!found) {
      let bestDist = Number.POSITIVE_INFINITY;
      for (let cy = minY; cy <= maxY; cy += 28) {
        for (let cx = minX; cx <= maxX; cx += 36) {
          if (enemyOverlapsSolidBrick(cx, cy, halfW, enemyH, solids, 4)) continue;
          const d = Math.hypot(cx - spawnX, cy - spawnY);
          if (d < bestDist) {
            bestDist = d;
            bestX = cx;
            bestY = cy;
          }
        }
      }
    }
  }

  let pMin = Math.max(minX, Math.min(patrolMin, bestX));
  let pMax = Math.min(maxX, Math.max(patrolMax, bestX));
  if (pMax - pMin < 60) {
    pMin = Math.max(minX, bestX - 90);
    pMax = Math.min(maxX, bestX + 90);
  }
  const trimmed = trimPatrolAgainstSolids(bestX, bestY, halfW, enemyH, pMin, pMax, solids);
  return {
    x: Math.round(Math.max(trimmed.patrolMin, Math.min(trimmed.patrolMax, bestX))),
    y: Math.round(bestY),
    patrolMin: trimmed.patrolMin,
    patrolMax: trimmed.patrolMax,
  };
}

/**
 * Per-frame solid-brick safety resolver: guarantees NO enemy can ever get pushed, dashed,
 * or float inside a solid (`!oneWay && !bounce`) brick wall or terrace during combat.
 */
export function resolveEnemyOutOfSolidBricks(en: ActiveEnemy, room: RoguelikeRoomDef): void {
  const halfW = en.w * 0.5;
  const minX = 24 + halfW;
  const maxX = Math.max(minX, room.width - 24 - halfW);
  const minY = 26 + en.h;
  const maxY = Math.max(minY, room.height - 24);

  if (!Number.isFinite(en.x)) en.x = (minX + maxX) * 0.5;
  if (!Number.isFinite(en.y)) {
    const fallbackY = Number.isFinite(en.homeFloorY) ? en.homeFloorY : maxY;
    en.y = Math.max(minY, Math.min(maxY, fallbackY));
  }
  if (!Number.isFinite(en.vx)) en.vx = 0;
  if (!Number.isFinite(en.vy)) en.vy = 0;

  if (en.x < minX) {
    en.x = minX;
    if (en.vx < 0) en.vx = 0;
  } else if (en.x > maxX) {
    en.x = maxX;
    if (en.vx > 0) en.vx = 0;
  }
  if (en.y < minY) {
    en.y = minY;
    if (en.vy < 0) en.vy = 0;
  } else if (en.y > maxY) {
    en.y = maxY;
    if (en.vy > 0) en.vy = 0;
  }

  for (let iter = 0; iter < 3; iter++) {
    let pushed = false;
    for (const p of room.platforms) {
      if (p.oneWay || p.bounce) continue;
      const left = en.x - halfW;
      const right = en.x + halfW;
      const top = en.y - en.h;
      const bottom = en.y;
      // Ignore flush contact on top of platform
      if (right <= p.x || left >= p.x + p.w || bottom <= p.y + 1 || top >= p.y + p.h) {
        continue;
      }
      const penLeft = right - p.x;
      const penRight = p.x + p.w - left;
      const penTop = p.y >= minY ? bottom - p.y : Infinity;
      const penBottom =
        p.y + p.h + en.h >= maxY || p.y + p.h >= room.height - 52 ? Infinity : p.y + p.h - top;
      const minPen = Math.min(penLeft, penRight, penTop, penBottom);

      if (minPen === penTop) {
        en.y = p.y;
        if (en.vy >= 0) {
          en.vy = 0;
          en.grounded = true;
        }
      } else if (minPen === penLeft) {
        en.x = p.x - halfW - 0.5;
        if (en.vx > 0) en.vx = -Math.abs(en.vx) * 0.5;
      } else if (minPen === penRight) {
        en.x = p.x + p.w + halfW + 0.5;
        if (en.vx < 0) en.vx = Math.abs(en.vx) * 0.5;
      } else {
        en.y = p.y + p.h + en.h + 0.5;
        if (en.vy < 0) en.vy = 0;
      }
      pushed = true;
    }
    if (!pushed) break;
  }

  // Final post-push room clamp: guarantees solid-brick resolution can NEVER push an enemy outside the arena
  if (en.x < minX) {
    en.x = minX;
    if (en.vx < 0) en.vx = 0;
  } else if (en.x > maxX) {
    en.x = maxX;
    if (en.vx > 0) en.vx = 0;
  }
  if (en.y < minY) {
    en.y = minY;
    if (en.vy < 0) en.vy = 0;
  } else if (en.y > maxY) {
    en.y = maxY;
    if (en.vy > 0) en.vy = 0;
  }
}

interface BiomePick {
  kind: EnemyKind;
  variant: number;
}

function pickBiomeEnemy(
  theme: RoomTheme,
  spawnKind: 'beetle' | 'fly' | 'knight' | 'mageBug',
  index: number,
  usedKinds: Set<EnemyKind>,
  rng: { next: () => number; pick: <T>(arr: readonly T[]) => T }
): BiomePick {
  const chooseWithVariety = (pool: readonly BiomePick[]): BiomePick => {
    const fresh = pool.filter((p) => !usedKinds.has(p.kind));
    if (fresh.length > 0) return rng.pick(fresh);
    return pool[index % pool.length];
  };

  if (theme === 'forestRuins') {
    if (spawnKind === 'beetle') {
      return chooseWithVariety([
        { kind: 'slime', variant: 0 },
        { kind: 'crawler', variant: 0 },
        { kind: 'goblin', variant: 0 },
      ]);
    }
    if (spawnKind === 'knight') {
      return chooseWithVariety([
        { kind: 'furryMerc', variant: 0 },
        { kind: 'goblin', variant: 0 },
        { kind: 'crawler', variant: 0 },
      ]);
    }
    // fly / mageBug
    return { kind: 'fungalSpore', variant: spawnKind === 'mageBug' ? 1 : 0 };
  }

  if (theme === 'fungal') {
    if (spawnKind === 'beetle') {
      return chooseWithVariety([
        { kind: 'slime', variant: 1 },
        { kind: 'crawler', variant: 1 },
      ]);
    }
    if (spawnKind === 'knight') {
      return chooseWithVariety([
        { kind: 'furryMerc', variant: 1 },
        { kind: 'crawler', variant: 1 },
        { kind: 'slime', variant: 1 },
      ]);
    }
    return { kind: 'fungalSpore', variant: spawnKind === 'mageBug' ? 1 : 0 };
  }

  if (theme === 'crystal') {
    if (spawnKind === 'beetle') {
      return chooseWithVariety([
        { kind: 'slime', variant: 2 },
        { kind: 'goblin', variant: 1 },
        { kind: 'furryCrossbow', variant: 0 },
      ]);
    }
    if (spawnKind === 'knight') {
      return chooseWithVariety([
        { kind: 'crystalGolem', variant: 0 },
        { kind: 'furryMerc', variant: 1 },
        { kind: 'furryCrossbow', variant: 0 },
      ]);
    }
    if (spawnKind === 'mageBug') {
      return chooseWithVariety([
        { kind: 'furryCrossbow', variant: 0 },
        { kind: 'astralMage', variant: 0 },
        { kind: 'fungalSpore', variant: 2 },
      ]);
    }
    return { kind: 'fungalSpore', variant: 2 };
  }

  // starSanctum & pathOfPain
  if (spawnKind === 'beetle') {
    return chooseWithVariety([
      { kind: 'furryCrossbow', variant: 1 },
      { kind: 'furryMerc', variant: 2 },
    ]);
  }
  if (spawnKind === 'knight') {
    return chooseWithVariety([
      { kind: 'furryMerc', variant: 2 },
      { kind: 'crystalGolem', variant: 1 },
      { kind: 'furryCrossbow', variant: 1 },
    ]);
  }
  return { kind: 'astralMage', variant: theme === 'starSanctum' ? 0 : 1 };
}

// ============================================================================
// 1. Biome Enemy Spawner (Grounded Platform Snapping + Variety)
// ============================================================================
export function spawnBiomeEnemies(
  room: RoguelikeRoomDef,
  floorDepth: number,
  bossAlreadyDead: boolean,
  seed: number,
  biomeBoss?: BiomeBossDef,
  biomeStyle?: BiomeBackdropStyle
): ActiveEnemy[] {
  const safeDepth = Number.isFinite(floorDepth) ? Math.max(1, Math.min(15, Math.round(floorDepth))) : 1;
  const rng = createLocalRng((seed ^ hashString(room.id) ^ Math.imul(safeDepth, 2654435761)) >>> 0);
  const diff = getFloorDifficultyProfile(safeDepth);
  const result: ActiveEnemy[] = [];
  const usedKinds = new Set<EnemyKind>();
  const usedSpecIds = new Set<string>();
  const isEliteRoom = room.kind === 'elite';
  const mercSpecies: readonly FurryEnemySpecies[] = ['wolf', 'fox', 'bear', 'cat', 'dragon'];
  const crossSpecies: readonly FurryEnemySpecies[] = ['rabbit', 'raccoon', 'shiba', 'shark'];
  const biomeCatalog = biomeStyle ? BIOME_ENEMY_CATALOG[biomeStyle] : undefined;
  const biomeGroundPool = biomeCatalog
    ? biomeCatalog.filter((s) => GROUNDED_KINDS.has(s.archetype))
    : [];
  const biomeAerialPool = biomeCatalog
    ? biomeCatalog.filter((s) => !GROUNDED_KINDS.has(s.archetype))
    : [];

  let spawnedNonBossCount = 0;

  room.enemies.forEach((sp, idx) => {
    if (sp.kind === 'boss') {
      if (bossAlreadyDead) return;
      const bossVariant: BossVariant = room.bossVariant ?? 'abyssOverlord';
      const dims = getEnemyDimensions('boss');
      const snap = snapToFloorBelow(room, sp.x, sp.y, sp.patrolMin, sp.patrolMax, dims.w * 0.5, dims.h);
      const bossScript = resolveBossAIScript(biomeBoss?.id, bossVariant);
      const baseBossHp =
        computeEnemyHp('boss', safeDepth, false) + Math.round((biomeBoss?.hpBonus ?? 0) * 2.5);
      const bossHp = Math.round(baseBossHp * bossScript.hpMult);
      const bossEnemy: ActiveEnemy = {
        id: sp.id,
        kind: 'boss',
        displayName: biomeBoss?.name ?? getDisplayName('boss', 0, bossVariant),
        variant: bossVariant === 'forestWolf' ? 0 : bossVariant === 'crystalQueen' ? 1 : 2,
        bossVariant,
        biomeBoss,
        x: snap.x,
        y: snap.floorY,
        vx: 0,
        vy: 0,
        w: dims.w,
        h: dims.h,
        hp: bossHp,
        maxHp: bossHp,
        patrolMin: 36,
        patrolMax: Math.max(320, room.width - 36),
        homeFloorY: snap.floorY,
        facing: -1,
        hurtFlash: 0,
        burnMs: 0,
        aiTimer: 920,
        aiState: 'patrol',
        grounded: true,
      };
      ensureBossRuntime(bossEnemy);
      result.push(bossEnemy);
      return;
    }

    // Progressive early-floor pacing: keep 1-1 (max 3 mobs) and 1-2 (max 4 mobs) welcoming!
    if (
      !isEliteRoom &&
      diff.maxCombatRoomEnemies !== null &&
      spawnedNonBossCount >= diff.maxCombatRoomEnemies
    ) {
      return;
    }
    spawnedNonBossCount += 1;

    let pickedSpec: BiomeEnemySpec | undefined;
    let picked: BiomePick;

    if (biomeCatalog && biomeCatalog.length > 0) {
      const wantsAerial = sp.kind === 'fly' || sp.kind === 'mageBug';
      const primaryPool = wantsAerial ? biomeAerialPool : biomeGroundPool;
      const pool = primaryPool.length > 0 ? primaryPool : biomeCatalog;
      const fresh = pool.filter((s) => !usedSpecIds.has(s.id));
      pickedSpec = fresh.length > 0 ? rng.pick(fresh) : rng.pick(pool);
      picked = { kind: pickedSpec.archetype, variant: idx % 3 };
    } else {
      picked = pickBiomeEnemy(room.theme, sp.kind, idx, usedKinds, rng);
      if (picked.kind === 'crawler' && idx % 2 === 1 && rng.next() < 0.45) {
        picked = { kind: 'furryMerc', variant: picked.variant };
      } else if (picked.kind === 'goblin' && rng.next() < 0.35) {
        picked = { kind: 'furryCrossbow', variant: picked.variant };
      }
    }

    if (GROUNDED_KINDS.has(picked.kind) && (sp.kind === 'fly' || sp.kind === 'mageBug')) {
      const testSnap = snapToFloorBelow(room, sp.x, sp.y, sp.patrolMin, sp.patrolMax, 12);
      if (!testSnap.onSafeFloor) {
        if (biomeAerialPool.length > 0) {
          pickedSpec = rng.pick(biomeAerialPool);
          picked = { kind: pickedSpec.archetype, variant: idx % 3 };
        } else {
          picked =
            room.theme === 'crystal'
              ? { kind: 'fungalSpore', variant: 2 }
              : { kind: 'astralMage', variant: 0 };
        }
      }
    }

    const species: FurryEnemySpecies | undefined =
      picked.kind === 'furryMerc'
        ? rng.pick(mercSpecies)
        : picked.kind === 'furryCrossbow'
        ? rng.pick(crossSpecies)
        : picked.kind === 'slime'
        ? rng.next() < 0.5
          ? 'cat'
          : 'rabbit'
        : picked.kind === 'astralMage'
        ? rng.next() < 0.5
          ? 'owl'
          : 'fox'
        : undefined;

    usedKinds.add(picked.kind);
    if (pickedSpec) usedSpecIds.add(pickedSpec.id);
    const dims = getEnemyDimensions(picked.kind, pickedSpec?.skin.scale ?? 1);
    const hp = computeEnemyHp(picked.kind, safeDepth, isEliteRoom, pickedSpec?.combat.hpMult ?? 1);
    const isGrounded = GROUNDED_KINDS.has(picked.kind);
    const displayName = pickedSpec ? pickedSpec.name : getDisplayName(picked.kind, picked.variant);
    const entryGraceMs = diff.stage === 1 ? Math.round(550 + (5 - Math.min(5, diff.floorDepth)) * 120) : 0;
    const initialBiomeSkillTimer = pickedSpec
      ? Math.round(
          pickedSpec.combat.cooldownMs * diff.signatureCooldownMult * (0.72 + rng.next() * 0.45) +
            entryGraceMs
        )
      : undefined;

    if (isGrounded) {
      const snap = snapToFloorBelow(room, sp.x, sp.y, sp.patrolMin, sp.patrolMax, dims.w * 0.5, dims.h);
      result.push({
        id: sp.id,
        kind: picked.kind,
        displayName,
        variant: picked.variant,
        furrySpecies: species,
        biomeSpecId: pickedSpec?.id,
        biomeSkillTimer: initialBiomeSkillTimer,
        x: snap.x,
        y: snap.floorY,
        vx: 0,
        vy: 0,
        w: dims.w,
        h: dims.h,
        hp,
        maxHp: hp,
        patrolMin: snap.patrolMin,
        patrolMax: snap.patrolMax,
        homeFloorY: snap.floorY,
        facing: rng.next() > 0.5 ? 1 : -1,
        hurtFlash: 0,
        burnMs: 0,
        aiTimer: Math.round(520 + entryGraceMs + rng.next() * 620),
        aiState: 'patrol',
        grounded: true,
        isElite: isEliteRoom,
      });
    } else {
      const safeAir = findSafeAerialSpawn(
        room,
        sp.x,
        sp.y,
        sp.patrolMin,
        sp.patrolMax,
        dims.w * 0.5,
        dims.h
      );
      result.push({
        id: sp.id,
        kind: picked.kind,
        displayName,
        variant: picked.variant,
        furrySpecies: species,
        biomeSpecId: pickedSpec?.id,
        biomeSkillTimer: initialBiomeSkillTimer,
        x: safeAir.x,
        y: safeAir.y,
        vx: 0,
        vy: 0,
        w: dims.w,
        h: dims.h,
        hp,
        maxHp: hp,
        patrolMin: safeAir.patrolMin,
        patrolMax: safeAir.patrolMax,
        homeFloorY: safeAir.y,
        facing: rng.next() > 0.5 ? 1 : -1,
        hurtFlash: 0,
        burnMs: 0,
        aiTimer: Math.round(720 + entryGraceMs + rng.next() * 760),
        aiState: 'patrol',
        grounded: false,
        isElite: isEliteRoom,
      });
    }
  });

  return result;
}

// ============================================================================
// 2. Dead Cells / Hollow Knight Telegraphed Enemy & Boss AI
// ============================================================================
function clampPatrolX(en: ActiveEnemy) {
  if (en.x < en.patrolMin) {
    en.x = en.patrolMin;
    if (en.vx < 0) en.vx = 0;
  } else if (en.x > en.patrolMax) {
    en.x = en.patrolMax;
    if (en.vx > 0) en.vx = 0;
  }
}

export function updateEnemyAI(params: {
  en: ActiveEnemy;
  room: RoguelikeRoomDef;
  px: number;
  py: number;
  dt: number;
  step: number;
  now: number;
  floorDepth?: number;
  activeRoomProjCount?: number;
  cutscenePlaying: boolean;
  bossHazards?: BossArenaHazard[];
  activeNonBossCount?: number;
  summonEscort?: (kind: EnemyKind, x: number, y: number) => void;
  spawnProjectile: (p: EnemyProjectile) => void;
  spawnRing: (x: number, y: number, r: number, color: string, life?: number) => void;
  spawnAfterimage: (x: number, y: number, color: string) => void;
  addCameraShake: (power: number, ms: number) => void;
  playDash: () => void;
  playSlash: () => void;
  playHit: () => void;
}): void {
  if (!params.en.isTrainingDummy && (!Number.isFinite(params.en.hp) || params.en.hp <= 0)) return;
  updateEnemyAICore(params);
  // Strictly keep every enemy out of solid brick walls/terraces after every AI step!
  resolveEnemyOutOfSolidBricks(params.en, params.room);
}

function updateEnemyAICore(params: {
  en: ActiveEnemy;
  room: RoguelikeRoomDef;
  px: number;
  py: number;
  dt: number;
  step: number;
  now: number;
  floorDepth?: number;
  activeRoomProjCount?: number;
  cutscenePlaying: boolean;
  bossHazards?: BossArenaHazard[];
  activeNonBossCount?: number;
  summonEscort?: (kind: EnemyKind, x: number, y: number) => void;
  spawnProjectile: (p: EnemyProjectile) => void;
  spawnRing: (x: number, y: number, r: number, color: string, life?: number) => void;
  spawnAfterimage: (x: number, y: number, color: string) => void;
  addCameraShake: (power: number, ms: number) => void;
  playDash: () => void;
  playSlash: () => void;
  playHit: () => void;
}): void {
  const {
    en,
    px,
    py,
    dt: inRawDt,
    step: inRawStep,
    now,
    floorDepth = 1,
    activeRoomProjCount = 0,
    cutscenePlaying,
    spawnProjectile: rawSpawnProjectile,
    spawnRing,
    spawnAfterimage,
    addCameraShake,
    playDash,
    playSlash,
    playHit,
  } = params;

  if (!en.isTrainingDummy && (!Number.isFinite(en.hp) || en.hp <= 0)) return;
  const fallbackX = Number.isFinite(en.patrolMin)
    ? en.patrolMin
    : Number.isFinite(params.room.width)
      ? params.room.width * 0.5
      : 0;
  const fallbackY = Number.isFinite(en.homeFloorY)
    ? en.homeFloorY
    : Number.isFinite(params.room.height)
      ? params.room.height - 32
      : 0;
  if (!Number.isFinite(en.homeFloorY)) en.homeFloorY = fallbackY;
  if (!Number.isFinite(en.x)) en.x = fallbackX;
  if (!Number.isFinite(en.y)) en.y = fallbackY;
  if (!Number.isFinite(en.vx)) en.vx = 0;
  if (!Number.isFinite(en.vy)) en.vy = 0;
  if (en.aimAngle !== undefined && !Number.isFinite(en.aimAngle)) {
    en.aimAngle = undefined;
  }
  if (!Number.isFinite(px) || !Number.isFinite(py)) return;
  const rawDt = Number.isFinite(inRawDt) && inRawDt > 0 ? Math.min(inRawDt, 100) : 0;
  const rawStep =
    Number.isFinite(inRawStep) && inRawStep >= 0
      ? Math.min(inRawStep, 6)
      : rawDt / 16.667;

  const isBoss = en.kind === 'boss';
  const diff = getFloorDifficultyProfile(floorDepth);
  // Progressive AI attack cadence: Stage 1 mobs telegraph & breathe slower, Stage 3 runs at full tempo
  const dt = isBoss ? rawDt * (diff.stage === 1 ? 0.98 : diff.stage === 2 ? 1.06 : 1.14) : rawDt * diff.cadenceScale;

  // Biome-native enemy speed modifier + Frost Whip chill + floor difficulty curve
  const biomeSpec = getBiomeEnemySpecById(en.biomeSpecId);
  const specSpeedMult = biomeSpec?.combat.speedMult ?? 1;
  const floorMoveMult = isBoss
    ? diff.stage === 1
      ? 1.04
      : diff.stage === 2
      ? 1.12
      : 1.2
    : diff.moveSpeedMult;
  const slowFactor = isBoss
    ? (en.slowMs ?? 0) > 0 || (en.frostRelicSlowMs ?? 0) > 0
      ? 0.88
      : 1
    : (en.slowMs ?? 0) > 0
      ? 0.55
      : (en.frostRelicSlowMs ?? 0) > 0
      ? 0.7
      : 1;
  const moveStep = rawStep * slowFactor * specSpeedMult * floorMoveMult;
  const step = moveStep;

  // Fairness feel rule: EVERY enemy's very first projectile volley visibly whistles past the player
  // as a dramatic warning shot (never unfair instant off-screen sniping on room entry!).
  // Multi-shot opening bursts within 220ms all share this grace window; 2nd volley onward aims true!
  const applyFirstShotWarningMiss = (p: EnemyProjectile): EnemyProjectile => {
    const isOpeningShot = !en.firstShotFired || (en.firstVolleyUntilMs !== undefined && now <= en.firstVolleyUntilMs);
    if (!isOpeningShot) return p;
    if (!en.firstShotFired) {
      en.firstShotFired = true;
      en.firstVolleyUntilMs = now + 220;
    }
    const spd = Math.hypot(p.vx, p.vy);
    if (spd < 0.25) return p;
    const toPlayerAng = Math.atan2(py - 18 - p.y, px - p.x);
    const shotAng = Math.atan2(p.vy, p.vx);
    // Shortest signed angle difference in [-PI, PI]
    let diffAng = shotAng - toPlayerAng;
    while (diffAng > Math.PI) diffAng -= Math.PI * 2;
    while (diffAng < -Math.PI) diffAng += Math.PI * 2;

    // Only deflect shots that are actually aimed straight at the player (within ±19°);
    // radial spread bullets already going wide stay untouched!
    if (Math.abs(diffAng) < 0.34) {
      // Deflect cleanly by ~19.5° (0.34 rad), preferring slightly upward over the player's head
      // so the player clearly sees the tracer whizz past and reacts!
      const preferUpSign = Math.cos(toPlayerAng) >= 0 ? -1 : 1;
      const deflectSign = Math.abs(diffAng) > 0.04 ? Math.sign(diffAng) : preferUpSign;
      const safeAng = toPlayerAng + deflectSign * 0.34;
      return {
        ...p,
        vx: Math.cos(safeAng) * spd,
        vy: Math.sin(safeAng) * spd,
        homing: undefined,
      };
    }
    return { ...p, homing: undefined };
  };

  // Centralized floor-scaled projectile gate for all 28 normal enemy chassis AIs
  let waveEmitted = 0;
  let roomProjCount = activeRoomProjCount;
  const spawnProjectile = (rawP: EnemyProjectile): void => {
    if (
      !Number.isFinite(rawP.x) ||
      !Number.isFinite(rawP.y) ||
      !Number.isFinite(rawP.vx) ||
      !Number.isFinite(rawP.vy)
    ) {
      return;
    }
    const p = applyFirstShotWarningMiss(rawP);
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      !Number.isFinite(p.vx) ||
      !Number.isFinite(p.vy)
    ) {
      return;
    }
    if (isBoss) {
      const bossSpd = diff.stage === 1 ? 0.98 : diff.stage === 2 ? 1.06 : 1.14;
      const vx = p.vx * bossSpd;
      const vy = p.vy * bossSpd;
      if (!Number.isFinite(vx) || !Number.isFinite(vy)) return;
      rawSpawnProjectile({
        ...p,
        vx,
        vy,
      });
      return;
    }
    if (waveEmitted >= diff.maxBulletsPerWave || roomProjCount >= diff.maxRoomProjectiles) {
      return;
    }
    const vx = p.vx * diff.projSpeedMult;
    const vy = p.vy * diff.projSpeedMult;
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) return;
    waveEmitted += 1;
    roomProjCount += 1;
    // Push biome signature skill back slightly when base chassis fires so two volleys never overlap!
    if (en.biomeSkillTimer !== undefined) {
      en.biomeSkillTimer = Math.max(en.biomeSkillTimer, Math.round(950 * diff.signatureCooldownMult * 0.55));
    }
    rawSpawnProjectile({
      ...p,
      vx,
      vy,
      homing: p.homing ? diff.allowHoming : undefined,
      splitCount: p.splitOnExpire
        ? Math.min(p.splitCount ?? diff.maxSplitCount, diff.maxSplitCount)
        : p.splitCount,
    });
  };

  // Indestructible Corgi Scarecrow Training Dummy: spring-damped knockback & tilt wobble, never attacks!
  if (en.isTrainingDummy) {
    if ((en.stunMs ?? 0) > 0) {
      en.stunMs = Math.max(0, (en.stunMs ?? 0) - rawDt);
    }
    const anchorX = en.dummyAnchorX ?? en.x;
    const dxAnchor = anchorX - en.x;
    // Spring-damper horizontal recoil back to wooden base stake
    en.vx = (en.vx + dxAnchor * 0.14 * rawStep) * Math.pow(0.78, rawStep);
    en.x = Math.max(anchorX - 24, Math.min(anchorX + 24, en.x + en.vx * rawStep));
    if (Math.abs(dxAnchor) < 0.25 && Math.abs(en.vx) < 0.08) {
      en.x = anchorX;
      en.vx = 0;
    }
    en.y = en.homeFloorY;
    en.vy = 0;
    // Spring-damper tilt wobble for super juicy hit feedback
    const wobble = en.dummyWobble ?? 0;
    let wVel = en.dummyWobbleVel ?? 0;
    wVel = (wVel - wobble * 0.24 * rawStep) * Math.pow(0.84, rawStep);
    const nextWobble = Math.max(-0.42, Math.min(0.42, wobble + wVel * rawStep));
    en.dummyWobble = Math.abs(nextWobble) < 0.004 && Math.abs(wVel) < 0.004 ? 0 : nextWobble;
    en.dummyWobbleVel = Math.abs(nextWobble) < 0.004 && Math.abs(wVel) < 0.004 ? 0 : wVel;
    en.facing = px < en.x ? -1 : 1;
    return;
  }

  // Camera Flash Snapshot Stun: freeze normal enemies in place (Bosses have True Super Armor!)
  if ((en.stunMs ?? 0) > 0) {
    en.stunMs = Math.max(0, (en.stunMs ?? 0) - rawDt);
    if (!isBoss) {
      en.vx *= Math.pow(0.75, rawStep);
      en.x = Math.max(28, Math.min(params.room.width - 28, en.x + en.vx * rawStep));
      return;
    }
    en.stunMs = 0;
  }

  const dx = px - en.x;
  const dy = py - en.y;
  const targetY = py - 18;
  const bodyY = en.y - en.h * 0.5;
  const dist = Math.hypot(dx, targetY - bodyY);
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  en.aiTimer -= dt;

  // Execute this biome enemy's unique signature skill module (scaled progressively by floorDepth!)
  if (biomeSpec) {
    updateBiomeEnemySignatureSkill({
      en,
      spec: biomeSpec,
      room: params.room,
      px,
      py,
      dt: rawDt,
      now,
      floorDepth,
      activeRoomProjCount: roomProjCount,
      cutscenePlaying,
      spawnProjectile: (p) => {
        if (
          !Number.isFinite(p.x) ||
          !Number.isFinite(p.y) ||
          !Number.isFinite(p.vx) ||
          !Number.isFinite(p.vy)
        ) {
          return;
        }
        if (roomProjCount >= diff.maxRoomProjectiles) return;
        const out = applyFirstShotWarningMiss(p);
        if (
          !Number.isFinite(out.x) ||
          !Number.isFinite(out.y) ||
          !Number.isFinite(out.vx) ||
          !Number.isFinite(out.vy)
        ) {
          return;
        }
        roomProjCount += 1;
        rawSpawnProjectile(out);
      },
      spawnRing,
      spawnAfterimage,
      addCameraShake,
      playDash,
      playSlash,
      playHit,
    });
  }

  // Active `leapQuake` airborne hop arc: integrate gravity cleanly back to `homeFloorY`
  // before flat-ground chassis AIs re-clamp `en.y = homeFloorY; en.vy = 0; en.grounded = true;`
  if ((en.skillLeapTimerMs ?? 0) > 0 && !isBoss) {
    if (en.aiState === 'jump' && (en.kind === 'slime' || en.kind === 'yetiCrusher')) {
      en.skillLeapTimerMs = 0;
    } else {
      en.skillLeapTimerMs = Math.max(0, (en.skillLeapTimerMs ?? 0) - rawDt);
      en.grounded = false;
      en.vy = (Number.isFinite(en.vy) ? en.vy : 0) + 0.28 * step;
      en.x += (Number.isFinite(en.vx) ? en.vx : 0) * step;
      en.y += en.vy * step;
      const minX = Math.max(28, Number.isFinite(en.patrolMin) ? en.patrolMin : 28);
      const maxX = Math.min(
        params.room.width - 28,
        Number.isFinite(en.patrolMax) ? en.patrolMax : params.room.width - 28
      );
      if (en.x < minX) {
        en.x = minX;
        en.vx = Math.abs(en.vx) * 0.4;
        en.facing = 1;
      } else if (en.x > maxX) {
        en.x = maxX;
        en.vx = -Math.abs(en.vx) * 0.4;
        en.facing = -1;
      }
      const minY = 56;
      if (en.y < minY) {
        en.y = minY;
        if (en.vy < 0) en.vy = 0;
      }
      const homeY = Math.max(
        minY,
        Math.min(
          params.room.height - 48,
          Number.isFinite(en.homeFloorY) ? en.homeFloorY : params.room.height - 48
        )
      );
      if ((en.vy >= 0 && en.y >= homeY) || (en.skillLeapTimerMs ?? 0) <= 0) {
        en.y = homeY;
        en.vy = 0;
        en.vx *= 0.25;
        en.grounded = true;
        en.skillLeapTimerMs = 0;
        spawnRing(en.x, homeY - 2, 18, biomeSpec?.skin.accent ?? '#f59e0b', 180);
      }
      return;
    }
  }

  // Dispatch the 20 extra enemy chassis AIs
  if (
    updateExtraEnemyAI({
      en,
      room: params.room,
      px,
      py,
      dt,
      step,
      now,
      cutscenePlaying,
      spawnProjectile,
      spawnRing,
      spawnAfterimage,
      addCameraShake,
      playDash,
      playSlash,
      playHit,
    })
  ) {
    return;
  }

  // --------------------------------------------------------------------------
  // 1. SLIME: Elastic squash telegraph -> parabolic jump arc -> bouncy landing
  // --------------------------------------------------------------------------
  if (en.kind === 'slime') {
    const slimeColor =
      en.variant === 1 ? '#2dd4bf' : en.variant === 2 ? '#f472b6' : '#4ade80';

    if (en.aiState === 'patrol') {
      en.y = en.homeFloorY;
      en.vy = 0;
      en.grounded = true;
      en.vx *= Math.pow(0.84, step);
      en.x += en.vx * step;
      clampPatrolX(en);

      if (en.aiTimer <= 0 && !cutscenePlaying) {
        if (dist < 320) {
          en.facing = dx < 0 ? -1 : 1;
        } else if (en.x <= en.patrolMin + 14) {
          en.facing = 1;
        } else if (en.x >= en.patrolMax - 14) {
          en.facing = -1;
        }
        en.aiState = 'telegraph';
        en.aiTimer = 300;
      }
    } else if (en.aiState === 'telegraph') {
      en.y = en.homeFloorY;
      en.vx *= Math.pow(0.78, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'jump';
        en.grounded = false;
        const chaseSpeed = dist < 280 ? 2.85 : 2.1;
        en.vx = en.facing * chaseSpeed;
        en.vy = -(5.6 + en.variant * 0.35);
        en.aiTimer = 1400;
        playDash();
      }
    } else if (en.aiState === 'jump') {
      const landedOnTerrace =
        Boolean(en.grounded) && en.y < en.homeFloorY && en.aiTimer < 1400 - 120;
      if (!landedOnTerrace) {
        en.vy += 0.27 * step;
        en.x += en.vx * step;
        en.y += en.vy * step;
        if (en.x <= en.patrolMin || en.x >= en.patrolMax) {
          en.x = Math.max(en.patrolMin, Math.min(en.patrolMax, en.x));
          en.vx = -en.vx * 0.45;
          en.facing = en.vx >= 0 ? 1 : -1;
        }
      }
      if ((en.vy >= 0 && en.y >= en.homeFloorY) || en.aiTimer <= 0 || landedOnTerrace) {
        if (en.grounded && en.y < en.homeFloorY) {
          const support = params.room.platforms.find(
            (p) =>
              !p.oneWay &&
              !p.bounce &&
              Math.abs(p.y - en.y) <= 2 &&
              en.x >= p.x &&
              en.x <= p.x + p.w
          );
          if (support) {
            en.homeFloorY = en.y;
            const platMin = support.x + en.w * 0.5 + 4;
            const platMax = support.x + support.w - en.w * 0.5 - 4;
            const nextMin = Math.max(en.patrolMin, platMin);
            const nextMax = Math.min(en.patrolMax, platMax);
            if (nextMin <= nextMax) {
              en.patrolMin = nextMin;
              en.patrolMax = nextMax;
            } else {
              const fallbackX =
                platMin <= platMax
                  ? Math.max(platMin, Math.min(platMax, en.x))
                  : support.x + support.w * 0.5;
              en.patrolMin = fallbackX;
              en.patrolMax = fallbackX;
            }
          } else {
            en.y = en.homeFloorY;
          }
        } else {
          en.y = en.homeFloorY;
        }
        en.vy = 0;
        en.vx *= 0.25;
        en.grounded = true;
        spawnRing(en.x, en.homeFloorY - 2, 16, slimeColor, 180);
        en.aiState = 'recover';
        en.aiTimer = 640 + en.variant * 70;
      }
    } else {
      // recover
      en.y = en.homeFloorY;
      en.vx *= Math.pow(0.82, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'patrol';
        en.aiTimer = 380;
      }
    }
    return;
  }

  // --------------------------------------------------------------------------
  // 2. CRAWLER: Brisk scuttle -> red telegraph -> fast charge OR lobbed venom
  // --------------------------------------------------------------------------
  if (en.kind === 'crawler') {
    en.y = en.homeFloorY;
    en.grounded = true;
    const venomCol = en.variant === 1 ? '#2dd4bf' : '#84cc16';

    if (en.aiState === 'patrol') {
      const patrolSpd = 1.38;
      if (Math.abs(en.vx) > patrolSpd + 0.4) en.vx *= Math.pow(0.86, step);
      else en.vx = en.facing * patrolSpd;
      en.x += en.vx * step;
      if (en.x <= en.patrolMin) {
        en.x = en.patrolMin;
        en.facing = 1;
      } else if (en.x >= en.patrolMax) {
        en.x = en.patrolMax;
        en.facing = -1;
      }

      if (!cutscenePlaying && en.aiTimer <= 0 && absDx < 240 && absDy < 88) {
        en.facing = dx < 0 ? -1 : 1;
        en.aiState = 'telegraph';
        en.aiTimer = 380;
        // Charge when close & level; lob venom when slightly farther or elevated!
        const shouldVenom = absDx > 132 || absDy > 36 || Math.sin(now * 0.017) > 0.35;
        en.aimAngle = shouldVenom ? 1 : undefined;
        spawnRing(
          en.x + en.facing * 8,
          en.y - 10,
          18,
          shouldVenom ? venomCol : '#f43f5e',
          260
        );
      }
    } else if (en.aiState === 'telegraph') {
      en.vx *= Math.pow(0.76, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        if (en.aimAngle !== undefined) {
          // Lob gravity-affected venom glob
          const flight = Math.max(24, Math.min(48, absDx / 4.4 + 16));
          const g = 0.16;
          const bvx = Math.max(-5.0, Math.min(5.0, dx / flight));
          const bvy = Math.max(-6.8, Math.min(-2.2, (targetY - (en.y - 12) - 0.5 * g * flight * flight) / flight));
          spawnProjectile({
            x: en.x + en.facing * 10,
            y: en.y - 12,
            vx: bvx,
            vy: bvy,
            life: 2200,
            color: venomCol,
            kind: 'venom',
            gravity: g,
            radius: 5,
          });
          playDash();
          en.aimAngle = undefined;
          en.aiState = 'recover';
          en.aiTimer = 980;
        } else {
          // Fast armored charge!
          en.vx = en.facing * 4.8;
          en.aiState = 'attack';
          en.aiTimer = 420;
          playSlash();
        }
      }
    } else if (en.aiState === 'attack') {
      en.x += en.vx * step;
      if (Math.floor(now / 55) % 2 === 0) {
        spawnAfterimage(en.x, en.y, '#ef4444');
      }
      if (en.x <= en.patrolMin || en.x >= en.patrolMax || en.aiTimer <= 0) {
        clampPatrolX(en);
        en.vx *= 0.25;
        en.aiState = 'recover';
        en.aiTimer = 760;
      }
    } else {
      en.vx *= Math.pow(0.84, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'patrol';
        en.aiTimer = 460;
      }
    }
    return;
  }

  // --------------------------------------------------------------------------
  // 3. GOBLIN: Agile footwork (backs up when close) + arcing bombs!
  // --------------------------------------------------------------------------
  if (en.kind === 'goblin') {
    en.y = en.homeFloorY;
    en.grounded = true;

    if (en.aiState === 'patrol') {
      if (!cutscenePlaying && dist < 330 && absDy < 140) {
        en.facing = dx < 0 ? -1 : 1;
        if (absDx < 96) {
          // Agile backstep away from player
          en.vx = -en.facing * 1.95;
        } else if (absDx > 225) {
          en.vx = en.facing * 1.55;
        } else {
          en.vx *= Math.pow(0.82, step);
        }
        en.x += en.vx * step;
        clampPatrolX(en);

        if (en.aiTimer <= 0) {
          en.aiState = 'telegraph';
          en.aiTimer = 360;
          spawnRing(en.x + en.facing * 6, en.y - 22, 16, '#fb923c', 240);
        }
      } else {
        const patrolSpd = 1.45;
        if (Math.abs(en.vx) > patrolSpd + 0.5) en.vx *= Math.pow(0.85, step);
        else en.vx = en.facing * patrolSpd;
        en.x += en.vx * step;
        if (en.x <= en.patrolMin) {
          en.x = en.patrolMin;
          en.facing = 1;
        } else if (en.x >= en.patrolMax) {
          en.x = en.patrolMax;
          en.facing = -1;
        }
      }
    } else if (en.aiState === 'telegraph') {
      en.facing = dx < 0 ? -1 : 1;
      en.vx *= Math.pow(0.78, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        const g = 0.16;
        const flight = Math.max(28, Math.min(54, absDx / 4.1 + 18));
        const bvx = Math.max(-5.2, Math.min(5.2, dx / flight));
        const bvy = Math.max(-7.2, Math.min(-2.8, (targetY - (en.y - 20) - 0.5 * g * flight * flight) / flight));
        spawnProjectile({
          x: en.x + en.facing * 8,
          y: en.y - 20,
          vx: bvx,
          vy: bvy,
          life: 2400,
          color: '#f97316',
          kind: 'bomb',
          gravity: g,
          radius: 6,
        });
        playDash();
        en.vx = -en.facing * 1.3;
        en.aiState = 'recover';
        en.aiTimer = 1120;
      }
    } else {
      // recover (still backs up slightly if player rushes in!)
      if (!cutscenePlaying && absDx < 78) {
        en.vx = -(dx < 0 ? -1 : 1) * 1.4;
      } else {
        en.vx *= Math.pow(0.84, step);
      }
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'patrol';
        en.aiTimer = 420;
      }
    }
    return;
  }

  // --------------------------------------------------------------------------
  // 4. FURRY MERC: Steady advance -> 360ms glowing sword telegraph -> fast lunge!
  // --------------------------------------------------------------------------
  if (en.kind === 'furryMerc') {
    en.y = en.homeFloorY;
    en.grounded = true;
    const trailCol = en.variant === 2 ? '#c084fc' : en.variant === 1 ? '#2dd4bf' : '#f43f5e';

    if (en.aiState === 'patrol') {
      const walkSpd = 1.45;
      if (!cutscenePlaying && absDx < 270 && absDy < 96) {
        en.facing = dx < 0 ? -1 : 1;
        if (absDx > 52) {
          if (Math.abs(en.vx) > walkSpd + 0.5) en.vx *= Math.pow(0.86, step);
          else en.vx = en.facing * walkSpd;
        } else {
          en.vx *= Math.pow(0.8, step);
        }
        en.x += en.vx * step;
        clampPatrolX(en);

        if (absDx <= 130 && absDy < 64 && en.aiTimer <= 0) {
          en.aiState = 'telegraph';
          en.aiTimer = 360;
          en.vx = -en.facing * 0.9; // Crisp wind-up pullback
          spawnRing(en.x + en.facing * 6, en.y - 20, 22, '#fde047', 280);
        }
      } else {
        if (Math.abs(en.vx) > walkSpd + 0.4) en.vx *= Math.pow(0.86, step);
        else en.vx = en.facing * walkSpd;
        en.x += en.vx * step;
        if (en.x <= en.patrolMin) {
          en.x = en.patrolMin;
          en.facing = 1;
        } else if (en.x >= en.patrolMax) {
          en.x = en.patrolMax;
          en.facing = -1;
        }
      }
    } else if (en.aiState === 'telegraph') {
      en.vx *= Math.pow(0.8, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'attack';
        en.aiTimer = 260;
        en.vx = en.facing * 6.8;
        playSlash();
        spawnRing(en.x + en.facing * 14, en.y - 16, 26, trailCol, 190);
      }
    } else if (en.aiState === 'attack') {
      en.x += en.vx * step;
      if (Math.floor(now / 36) % 2 === 0) {
        spawnAfterimage(en.x, en.y, trailCol);
      }
      if (en.x <= en.patrolMin || en.x >= en.patrolMax || en.aiTimer <= 0) {
        clampPatrolX(en);
        en.vx *= 0.2;
        en.aiState = 'recover';
        en.aiTimer = 760;
      }
    } else {
      en.vx *= Math.pow(0.8, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'patrol';
        en.aiTimer = 360;
      }
    }
    return;
  }

  // --------------------------------------------------------------------------
  // 5. FURRY CROSSBOW: Mid-long range (100..320px) + 500ms laser sightline -> fast bolt!
  // --------------------------------------------------------------------------
  if (en.kind === 'furryCrossbow') {
    en.y = en.homeFloorY;
    en.grounded = true;
    const muzzleY = en.y - 18;

    if (en.aiState === 'patrol') {
      if (!cutscenePlaying && dist < 360 && absDy < 170) {
        en.facing = dx < 0 ? -1 : 1;
        if (absDx < 100) {
          en.vx = -en.facing * 1.5;
        } else if (absDx > 300) {
          en.vx = en.facing * 1.3;
        } else {
          en.vx *= Math.pow(0.8, step);
        }
        en.x += en.vx * step;
        clampPatrolX(en);

        if (en.aiTimer <= 0 && absDx <= 320) {
          en.aiState = 'telegraph';
          en.aiTimer = 500;
          en.aimAngle = Math.atan2(targetY - muzzleY, px - en.x);
          spawnRing(en.x + en.facing * 8, muzzleY, 16, '#f43f5e', 260);
        }
      } else {
        const patrolSpd = 1.15;
        if (Math.abs(en.vx) > patrolSpd + 0.4) en.vx *= Math.pow(0.86, step);
        else en.vx = en.facing * patrolSpd;
        en.x += en.vx * step;
        if (en.x <= en.patrolMin) {
          en.x = en.patrolMin;
          en.facing = 1;
        } else if (en.x >= en.patrolMax) {
          en.x = en.patrolMax;
          en.facing = -1;
        }
      }
    } else if (en.aiState === 'telegraph') {
      en.vx *= Math.pow(0.76, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      // Track player during first 320ms, then lock aim for final 180ms so dodge rolls feel awesome!
      if (en.aiTimer > 180) {
        en.facing = dx < 0 ? -1 : 1;
        en.aimAngle = Math.atan2(targetY - muzzleY, px - en.x);
      }
      if (en.aiTimer <= 0) {
        const ang = en.aimAngle ?? (en.facing === 1 ? 0 : Math.PI);
        const speed = 7.4;
        spawnProjectile({
          x: en.x + Math.cos(ang) * 14,
          y: muzzleY + Math.sin(ang) * 10,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          life: 1900,
          color: en.variant === 1 ? '#e879f9' : '#fb7185',
          kind: 'bolt',
          gravity: 0,
          radius: 4,
        });
        playSlash();
        en.vx = -Math.cos(ang) * 1.4;
        en.aiState = 'recover';
        en.aiTimer = 1150;
      }
    } else {
      en.vx *= Math.pow(0.84, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'patrol';
        en.aiTimer = 380;
      }
    }
    return;
  }

  // --------------------------------------------------------------------------
  // 6. FUNGAL SPORE: Smooth sine-wave flight + drifting glowing spore orbs
  // --------------------------------------------------------------------------
  if (en.kind === 'fungalSpore') {
    en.grounded = false;
    const sporeCol = en.variant === 2 ? '#e879f9' : en.variant === 1 ? '#2dd4bf' : '#86efac';
    en.y = en.homeFloorY + Math.sin(now / 360 + en.x * 0.024) * 14;

    if (en.aiState === 'patrol') {
      const spd = 1.05;
      if (Math.abs(en.vx) > spd + 0.4) en.vx *= Math.pow(0.88, step);
      else en.vx = en.facing * spd;
      en.x += en.vx * step;
      if (en.x <= en.patrolMin) {
        en.x = en.patrolMin;
        en.facing = 1;
      } else if (en.x >= en.patrolMax) {
        en.x = en.patrolMax;
        en.facing = -1;
      }

      if (!cutscenePlaying && en.aiTimer <= 0 && dist < 330) {
        en.facing = dx < 0 ? -1 : 1;
        en.aiState = 'telegraph';
        en.aiTimer = 420;
        spawnRing(en.x, en.y - 10, 20, sporeCol, 300);
      }
    } else if (en.aiState === 'telegraph') {
      en.vx *= Math.pow(0.86, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        const ang = Math.atan2(targetY - (en.y - 10), px - en.x);
        const count = en.variant === 1 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const offset = count === 2 ? (i === 0 ? -0.14 : 0.14) : 0;
          spawnProjectile({
            x: en.x,
            y: en.y - 10,
            vx: Math.cos(ang + offset) * 2.45,
            vy: Math.sin(ang + offset) * 2.45,
            life: 2700,
            color: sporeCol,
            kind: 'orb',
            gravity: 0,
            radius: 5,
          });
        }
        playDash();
        en.aiState = 'recover';
        en.aiTimer = 1400;
      }
    } else {
      en.vx = en.facing * 0.7;
      en.x += en.vx * step;
      if (en.x <= en.patrolMin) {
        en.x = en.patrolMin;
        en.facing = 1;
      } else if (en.x >= en.patrolMax) {
        en.x = en.patrolMax;
        en.facing = -1;
      }
      if (en.aiTimer <= 0) {
        en.aiState = 'patrol';
        en.aiTimer = 460;
      }
    }
    return;
  }

  // --------------------------------------------------------------------------
  // 7. CRYSTAL GOLEM: Heavy march -> 450ms violet slam telegraph -> twin ground waves!
  // --------------------------------------------------------------------------
  if (en.kind === 'crystalGolem') {
    en.y = en.homeFloorY;
    en.grounded = true;
    const waveCol = en.variant === 1 ? '#a78bfa' : '#e879f9';

    if (en.aiState === 'patrol') {
      const marchSpd = 0.85;
      if (!cutscenePlaying && absDx < 300 && absDy < 100) {
        en.facing = dx < 0 ? -1 : 1;
        en.vx = absDx > 60 ? en.facing * marchSpd : 0;
        en.x += en.vx * step;
        clampPatrolX(en);

        if (en.aiTimer <= 0 && absDx < 220) {
          en.aiState = 'telegraph';
          en.aiTimer = 450;
          spawnRing(en.x, en.y - 24, 30, waveCol, 360);
        }
      } else {
        if (Math.abs(en.vx) > marchSpd + 0.3) en.vx *= Math.pow(0.84, step);
        else en.vx = en.facing * marchSpd;
        en.x += en.vx * step;
        if (en.x <= en.patrolMin) {
          en.x = en.patrolMin;
          en.facing = 1;
        } else if (en.x >= en.patrolMax) {
          en.x = en.patrolMax;
          en.facing = -1;
        }
      }
    } else if (en.aiState === 'telegraph') {
      en.vx *= Math.pow(0.72, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        addCameraShake(4.8, 180);
        playHit();
        spawnRing(en.x, en.homeFloorY - 2, 46, waveCol, 300);
        spawnProjectile({
          x: en.x - 16,
          y: en.homeFloorY - 10,
          vx: -3.6,
          vy: 0,
          life: 1900,
          color: waveCol,
          kind: 'wave',
          gravity: 0,
          radius: 9,
        });
        spawnProjectile({
          x: en.x + 16,
          y: en.homeFloorY - 10,
          vx: 3.6,
          vy: 0,
          life: 1900,
          color: waveCol,
          kind: 'wave',
          gravity: 0,
          radius: 9,
        });
        en.aiState = 'recover';
        en.aiTimer = 1350;
      }
    } else {
      en.vx *= Math.pow(0.8, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'patrol';
        en.aiTimer = 500;
      }
    }
    return;
  }

  // --------------------------------------------------------------------------
  // 8. ASTRAL MAGE: Graceful hover -> golden rune telegraph -> 3-way star burst!
  // --------------------------------------------------------------------------
  if (en.kind === 'astralMage') {
    en.grounded = false;
    en.y = en.homeFloorY + Math.sin(now / 420 + en.x * 0.02) * 10;

    if (en.aiState === 'patrol') {
      if (!cutscenePlaying && dist < 380) {
        en.facing = dx < 0 ? -1 : 1;
        if (absDx < 110) en.vx = -en.facing * 1.15;
        else if (absDx > 270) en.vx = en.facing * 1.05;
        else en.vx *= Math.pow(0.86, step);
        en.x += en.vx * step;
        clampPatrolX(en);

        if (en.aiTimer <= 0) {
          en.aiState = 'telegraph';
          en.aiTimer = 480;
          en.aimAngle = Math.atan2(targetY - (en.y - 18), px - en.x);
          spawnRing(en.x, en.y - 20, 28, '#fde047', 380);
        }
      } else {
        en.vx = en.facing * 0.95;
        en.x += en.vx * step;
        if (en.x <= en.patrolMin) {
          en.x = en.patrolMin;
          en.facing = 1;
        } else if (en.x >= en.patrolMax) {
          en.x = en.patrolMax;
          en.facing = -1;
        }
      }
    } else if (en.aiState === 'telegraph') {
      en.vx *= Math.pow(0.82, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        const baseAng = Math.atan2(targetY - (en.y - 18), px - en.x);
        for (let k = -1; k <= 1; k++) {
          const ang = baseAng + k * 0.26;
          spawnProjectile({
            x: en.x + Math.cos(ang) * 10,
            y: en.y - 18 + Math.sin(ang) * 10,
            vx: Math.cos(ang) * 3.35,
            vy: Math.sin(ang) * 3.35,
            life: 2500,
            color: k === 0 ? '#fde047' : '#c084fc',
            kind: 'orb',
            gravity: 0,
            radius: 5,
          });
        }
        playDash();
        en.aiState = 'orbCast';
        en.aiTimer = 360;
      }
    } else if (en.aiState === 'orbCast') {
      en.vx *= Math.pow(0.88, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'recover';
        en.aiTimer = 1320;
      }
    } else {
      en.vx *= Math.pow(0.88, step);
      en.x += en.vx * step;
      clampPatrolX(en);
      if (en.aiTimer <= 0) {
        en.aiState = 'patrol';
        en.aiTimer = 420;
      }
    }
    return;
  }

  // --------------------------------------------------------------------------
  // 9. CALAMITY-GRADE 24 INDEPENDENT BIOME BOSS AIs (All 55 Named Bosses!)
  // --------------------------------------------------------------------------
  if (en.kind === 'boss') {
    updateCalamityBossAI({
      en,
      room: params.room,
      px,
      py,
      dt,
      step,
      now,
      cutscenePlaying,
      hazards: params.bossHazards ?? [],
      activeNonBossCount: params.activeNonBossCount ?? 0,
      spawnProjectile,
      spawnRing,
      spawnAfterimage,
      addCameraShake,
      playDash,
      playSlash,
      playHit,
      summonEscort: params.summonEscort,
    });
  }
}

// ============================================================================
// 3. High-Detail Terraria / Dead Cells Outlined Pixel Art Enemy Renderer
// ============================================================================
const INK = '#0d0a14';

// Pre-allocated lookup tables for zero-allocation 60 FPS enemy telegraphs & animations
const STRIDE_LEG_TABLE: readonly number[] = [-2, -1, 0, 1, 2, 1, 0, -1];
const RAINBOW_TAG_COLS: readonly string[] = ['#f472b6', '#facc15', '#4ade80', '#38bdf8', '#c084fc'];
const TEL_STAR_PULSE: readonly number[] = [0, 1, 2, 1, 0, 1, 2, 1];
const TEL_EXCL_BOUNCE: readonly number[] = [0, 1, 2, 1, 0, 0, 1, 2];
const ELITE_CROWN_BOB: readonly number[] = [0, 0, -1, -1, 0, 0, 1, 0];
const ELITE_RIM_SHIFT: readonly number[] = [0, 1, 1, 0, 0, -1, -1, 0];
const BOSS_FALLBACK_PULSE: readonly number[] = [0, -1, -2, -1, 0, 1, 2, 1];

/**
 * Pure-integer-pixel (zero shadowBlur, zero per-frame allocations) Attack Wind-Up
 * Telegraph Glint for Hollow Knight-style 50ms combat readability:
 * 1) High-contrast 4-point crimson-gold pixel star glint snapped to weapon tip / attack focus.
 * 2) Crisp dark-ink-outlined `!` pixel indicator above enemy (or above weapon tip when
 *    biome front rune already renders the overhead chevron marker).
 */
export function drawEnemyTelegraphGlint(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  now: number,
  includeHeadMarker = true
): void {
  if (en.isTrainingDummy || en.hp <= 0) return;
  const isWindUp =
    en.aiState === 'telegraph' ||
    (en.kind === 'spiralWeaver' && en.aiState === 'orbCast');
  if (!isWindUp) return;

  const ix = Math.round(en.x);
  const iy = Math.round(en.y);
  const f = en.facing;
  const seed = en.id.length > 0 ? en.id.charCodeAt(en.id.length - 1) & 7 : 0;
  const tick = (Math.floor(now / 48) + seed) & 7;
  const urgent = en.aiTimer <= 170;
  const flashWhite = urgent && (tick & 1) === 0;
  const isBoss = en.kind === 'boss';

  // Resolve exact integer weapon-tip / attack focal point (zero object allocations)
  let gx: number;
  let gy: number;

  if (
    en.aimAngle !== undefined &&
    (en.kind === 'furryCrossbow' ||
      en.kind === 'chalkSniper' ||
      en.kind === 'laserTurret' ||
      en.kind === 'candyBazooka' ||
      en.kind === 'flamethrowerImp' ||
      en.kind === 'sawDrone')
  ) {
    const ang = en.aimAngle;
    const muzzleDist =
      en.kind === 'chalkSniper'
        ? 20
        : en.kind === 'candyBazooka'
        ? 18
        : en.kind === 'furryCrossbow'
        ? 16
        : 14;
    const muzzleBaseY =
      en.kind === 'furryCrossbow' ||
      en.kind === 'chalkSniper' ||
      en.kind === 'candyBazooka'
        ? iy - 18
        : iy - Math.round(en.h * 0.54);
    gx = Math.round(ix + Math.cos(ang) * muzzleDist);
    gy = Math.round(muzzleBaseY + Math.sin(ang) * muzzleDist);
  } else {
    switch (en.kind) {
      case 'furryMerc':
      case 'skeletonWarrior':
        gx = ix - f * 10;
        gy = iy - Math.round(en.h) - 5;
        break;
      case 'mantisAssassin':
        gx = ix + f * 9;
        gy = iy - Math.round(en.h) - 2;
        break;
      case 'shieldKnight':
        gx = ix + f * 14;
        gy = iy - Math.round(en.h * 0.54);
        break;
      case 'boarCharger':
        gx = ix + f * 18;
        gy = iy - 13;
        break;
      case 'crawler':
        gx = ix + f * 13;
        gy = iy - 9;
        break;
      case 'goblin':
        gx = ix + f * 9;
        gy = iy - 28;
        break;
      case 'boomerangFox':
        gx = ix - f * 9;
        gy = iy - 23;
        break;
      case 'yetiCrusher':
      case 'crystalGolem':
      case 'magmaElemental':
        gx = ix + f * 14;
        gy = iy - Math.round(en.h) - 4;
        break;
      case 'mortarTurtle':
        gx = ix + f * 7;
        gy = iy - 29;
        break;
      case 'necroAcolyte':
      case 'astralMage':
        gx = ix + f * 12;
        gy = iy - Math.round(en.h * 0.65);
        break;
      case 'mimicBox':
        gx = ix;
        gy = iy - Math.round(en.h) - 8;
        break;
      case 'boss':
        gx = ix + f * 22;
        gy = iy - Math.round(en.h * 0.78);
        break;
      default:
        gx = ix + f * Math.round(en.w * 0.42);
        gy = iy - Math.round(en.h * 0.72);
        break;
    }
  }

  const baseR = isBoss ? 9 : 6;
  const r = baseR + (urgent ? 2 + (tick & 1) : TEL_STAR_PULSE[tick]);
  const innerR = Math.max(2, Math.round(r * 0.52));
  const outerCol = flashWhite ? '#fef08a' : '#ff2e55';
  const midCol = flashWhite ? '#ff2e55' : '#facc15';

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1) Sharp high-contrast 4-point crimson-gold pixel star glint at weapon tip
  // Dark ink backing guarantees 50ms readability over snow/candy/sakura & dark caves alike
  ctx.fillStyle = '#090d16';
  ctx.fillRect(gx - r - 1, gy - 1, r * 2 + 3, 3);
  ctx.fillRect(gx - 1, gy - r - 1, 3, r * 2 + 3);
  ctx.fillRect(gx - 2, gy - 2, 5, 5);

  // Crimson outer 1px needle rays
  ctx.fillStyle = outerCol;
  ctx.fillRect(gx - r, gy, r * 2 + 1, 1);
  ctx.fillRect(gx, gy - r, 1, r * 2 + 1);

  // Gold tapered inner rays & cross shoulders
  ctx.fillStyle = midCol;
  ctx.fillRect(gx - innerR, gy, innerR * 2 + 1, 1);
  ctx.fillRect(gx, gy - innerR, 1, innerR * 2 + 1);
  ctx.fillRect(gx - 2, gy - 1, 5, 3);
  ctx.fillRect(gx - 1, gy - 2, 3, 5);

  // Blazing pure-white core cross
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(gx - 1, gy, 3, 1);
  ctx.fillRect(gx, gy - 1, 1, 3);

  // Four dark-backed diagonal crimson-gold pixel sparks
  const diag = urgent ? 3 + (tick & 1) : 2 + ((tick >> 1) & 1);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(gx - diag - 1, gy - diag - 1, 3, 3);
  ctx.fillRect(gx + diag - 1, gy - diag - 1, 3, 3);
  ctx.fillRect(gx - diag - 1, gy + diag - 1, 3, 3);
  ctx.fillRect(gx + diag - 1, gy + diag - 1, 3, 3);
  ctx.fillStyle = urgent ? '#fef08a' : '#f43f5e';
  ctx.fillRect(gx - diag, gy - diag, 1, 1);
  ctx.fillRect(gx + diag, gy - diag, 1, 1);
  ctx.fillRect(gx - diag, gy + diag, 1, 1);
  ctx.fillRect(gx + diag, gy + diag, 1, 1);

  // 2) Crisp high-contrast `!` pixel indicator above enemy or weapon tip
  if (includeHeadMarker) {
    const hasHpBar = !isBoss && en.hp < en.maxHp;
    const hasEliteCrown = Boolean(en.isElite && !isBoss);
    const hasTopBadge = (en.vulnMs ?? 0) > 0 || (en.whipTagMs ?? 0) > 0;
    const stackOffset =
      (isBoss ? 18 : 13) +
      (hasHpBar ? 8 : 0) +
      (hasEliteCrown ? 9 : 0) +
      (hasTopBadge ? 10 : 0);
    const ex = ix;
    const ey = Math.round(en.y - en.h - stackOffset) - TEL_EXCL_BOUNCE[tick];
    const stemCol = flashWhite ? '#ffffff' : urgent ? '#ff2e55' : '#facc15';
    const dotCol = flashWhite ? '#fef08a' : '#ff2e55';
    const chevCol = urgent ? '#ff2e55' : '#facc15';
    const chevGap = urgent ? 5 + (tick & 1) : 7 - ((tick >> 1) & 1);

    // Dark ink outline around `!` stem & dot
    ctx.fillStyle = '#090d16';
    ctx.fillRect(ex - 2, ey - 7, 4, 8);
    ctx.fillRect(ex - 2, ey + 2, 4, 4);

    // Crimson-gold `!` stem with crisp white top glint + dot
    ctx.fillStyle = stemCol;
    ctx.fillRect(ex - 1, ey - 6, 2, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ex - 1, ey - 6, 1, 2);
    ctx.fillStyle = dotCol;
    ctx.fillRect(ex - 1, ey + 3, 2, 2);

    // Converging integer pixel `<` and `>` danger chevrons
    const lx = ex - chevGap;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(lx - 1, ey - 4, 4, 7);
    ctx.fillStyle = chevCol;
    ctx.fillRect(lx, ey - 2, 1, 3);
    ctx.fillRect(lx + 1, ey - 3, 1, 1);
    ctx.fillRect(lx + 1, ey + 1, 1, 1);

    const rx = ex + chevGap - 2;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(rx - 1, ey - 4, 4, 7);
    ctx.fillStyle = chevCol;
    ctx.fillRect(rx + 1, ey - 2, 1, 3);
    ctx.fillRect(rx, ey - 3, 1, 1);
    ctx.fillRect(rx, ey + 1, 1, 1);
  } else if (Math.abs(gx - ix) >= 6) {
    // Compact crisp `!` pixel badge above weapon tip when biome front rune already occupies overhead center
    const wx = gx;
    const wy = gy - r - 5 - (tick & 1);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(wx - 2, wy - 5, 4, 6);
    ctx.fillRect(wx - 2, wy + 2, 4, 3);
    ctx.fillStyle = flashWhite ? '#ffffff' : urgent ? '#ff2e55' : '#facc15';
    ctx.fillRect(wx - 1, wy - 4, 2, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(wx - 1, wy - 4, 1, 1);
    ctx.fillStyle = '#ff2e55';
    ctx.fillRect(wx - 1, wy + 2, 2, 2);
  }
  } finally {
    ctx.restore();
  }
}

function drawMiniHpBar(ctx: CanvasRenderingContext2D, en: ActiveEnemy) {
  if (en.isTrainingDummy || en.kind === 'boss' || en.hp >= en.maxHp || en.hp <= 0) return;
  const barW = Math.max(20, Math.min(34, en.w + 4));
  const bx = Math.round(en.x - barW / 2);
  const by = Math.round(en.y - en.h - 10);
  const ratio = Math.max(0, Math.min(1, en.hp / en.maxHp));
  const fillW = Math.max(1, Math.round((barW - 2) * ratio));
  rect(ctx, bx, by, barW, 5, en.isElite ? '#581c87' : '#090d16');
  rect(ctx, bx + 1, by + 1, barW - 2, 3, '#1e293b');
  rect(ctx, bx + 1, by + 1, fillW, 3, en.isElite ? '#f59e0b' : '#ef4444');
  rect(ctx, bx + 1, by + 1, fillW, 1, en.isElite ? '#fef08a' : '#fca5a5');
}

function drawFallbackContactShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  floorY: number,
  baseWidthPx: number,
  altitudePx: number,
  accentColor?: string,
  highlightPulse = false
) {
  const alt = Math.max(0, altitudePx);
  const scale = Math.max(0.38, 1 - alt / 150);
  const rw = Math.max(10, Math.round(baseWidthPx * scale));
  const halfW = Math.round(rw / 2);
  const rx = Math.round(cx);
  const ry = Math.round(floorY);

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = 'rgba(8, 6, 16, 0.24)';
    ctx.fillRect(rx - halfW, ry - 2, rw, 2);
    ctx.fillStyle = 'rgba(8, 6, 16, 0.42)';
    const midW = Math.max(6, rw - 4);
    ctx.fillRect(rx - Math.round(midW / 2), ry - 3, midW, 4);
    if (rw >= 16) {
      ctx.fillStyle = 'rgba(8, 6, 16, 0.26)';
      const coreW = Math.max(4, rw - 10);
      ctx.fillRect(rx - Math.round(coreW / 2), ry - 2, coreW, 2);
    }
    if (highlightPulse && accentColor) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = accentColor;
      ctx.fillRect(rx - Math.round(midW / 2), ry - 4, midW, 1);
      ctx.fillRect(rx - Math.round(midW / 2), ry + 1, midW, 1);
    }
  } finally {
    ctx.restore();
  }
}

function drawEliteAura(ctx: CanvasRenderingContext2D, en: ActiveEnemy, now: number) {
  if (!en.isElite || en.kind === 'boss') return;
  const biomeSpec = getBiomeEnemySpecById(en.biomeSpecId);
  const accentColor = biomeSpec?.skin.accent ?? biomeSpec?.skin.glow ?? '#facc15';
  drawBiomeEliteAuraRing(ctx, en, now, accentColor);

  // Subtle crisp pixel elite aura silhouette rim (integer fillRect, zero shadowBlur, zero allocations)
  const cx = Math.round(en.x);
  const iy = Math.round(en.y);
  const hw = Math.max(9, Math.round(en.w * 0.5) + 2);
  const topY = iy - Math.round(en.h) - 1;
  const botY = iy - 3;
  const step8 = Math.floor(now / 96) & 7;
  const rimShift = ELITE_RIM_SHIFT[step8];
  const rimPrimary = (step8 & 1) === 0 ? '#facc15' : '#c084fc';
  const rimBright = (step8 & 2) === 0 ? '#fef08a' : '#e879f9';

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 4 subtle crisp pixel corner rim ticks with dark-ink backing framing the elite silhouette
    const leftX = cx - hw;
    const rightX = cx + hw - 1;

    // Top-left & top-right shoulder rim corners
    ctx.fillStyle = '#090d16';
    ctx.fillRect(leftX - 1, topY - 1, 5, 2);
    ctx.fillRect(leftX - 1, topY - 1, 2, 5);
    ctx.fillRect(rightX - 3, topY - 1, 5, 2);
    ctx.fillRect(rightX, topY - 1, 2, 5);

    ctx.fillStyle = rimPrimary;
    ctx.fillRect(leftX, topY, 3, 1);
    ctx.fillRect(leftX, topY, 1, 3);
    ctx.fillRect(rightX - 2, topY, 3, 1);
    ctx.fillRect(rightX, topY, 1, 3);

    // Subtle vertical shimmering mid-flank rim pips
    const midY = Math.round((topY + botY) * 0.5) + rimShift;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(leftX - 1, midY - 3, 2, 6);
    ctx.fillRect(rightX, midY - 3, 2, 6);
    ctx.fillStyle = rimBright;
    ctx.fillRect(leftX, midY - 2, 1, 4);
    ctx.fillRect(rightX, midY - 2, 1, 4);

    // Bottom-left & bottom-right anchor ticks
    ctx.fillStyle = rimPrimary;
    ctx.fillRect(leftX, botY - 2, 1, 3);
    ctx.fillRect(leftX, botY, 3, 1);
    ctx.fillRect(rightX, botY - 2, 1, 3);
    ctx.fillRect(rightX - 2, botY, 3, 1);
  } finally {
    ctx.restore();
  }

  // Rising 8-step purple/amber elite aura pixel sparkles (strictly zero shadowBlur)
  for (let i = 0; i < 3; i++) {
    const phase = (step8 / 8 + i * 0.34) % 1;
    const sx = Math.round(cx + Math.sin(step8 * 0.785 + i * 2.1) * (en.w * 0.52));
    const sy = Math.round(en.y - 2 - phase * (en.h + 10));
    rect(ctx, sx, sy, 2, 2, i % 2 === 0 ? '#facc15' : '#c084fc');
  }
}

/** Pure-integer-pixel Whip Tag status badge (replaces raw OS emoji fillText). */
function drawWhipTagPixelBadge(
  ctx: CanvasRenderingContext2D,
  kind: 'prism' | 'fire' | 'dark',
  bx: number,
  by: number,
  now: number
): void {
  const ix = Math.round(bx);
  const iy = Math.round(by);
  const tick = Math.floor(now / 100) & 3;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // Crisp 9x9 octagonal dark-ink pixel medallion backing
    ctx.fillStyle = '#090d16';
    ctx.fillRect(ix - 3, iy - 4, 7, 9);
    ctx.fillRect(ix - 4, iy - 3, 9, 7);
    ctx.fillStyle = '#111827';
    ctx.fillRect(ix - 2, iy - 3, 5, 7);
    ctx.fillRect(ix - 3, iy - 2, 7, 5);

    if (kind === 'prism') {
      // Crisp 5-color rainbow prism crystal diamond
      ctx.fillStyle = RAINBOW_TAG_COLS[tick % RAINBOW_TAG_COLS.length];
      ctx.fillRect(ix - 2, iy - 1, 5, 1);
      ctx.fillStyle = RAINBOW_TAG_COLS[(tick + 1) % RAINBOW_TAG_COLS.length];
      ctx.fillRect(ix - 2, iy, 5, 1);
      ctx.fillStyle = RAINBOW_TAG_COLS[(tick + 2) % RAINBOW_TAG_COLS.length];
      ctx.fillRect(ix - 1, iy + 1, 3, 1);
      ctx.fillStyle = RAINBOW_TAG_COLS[(tick + 3) % RAINBOW_TAG_COLS.length];
      ctx.fillRect(ix - 1, iy - 2, 3, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix, iy - 1, 1, 2);
    } else if (kind === 'fire') {
      // Crisp flickering pixel flame icon
      const tipShift = (tick & 1) === 0 ? 0 : -1;
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(ix - 2, iy - 1, 5, 3);
      ctx.fillRect(ix - 1, iy - 3 + tipShift, 3, 2);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(ix - 1, iy - 2 + tipShift, 3, 3);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(ix, iy - 1, 1, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix, iy + 1, 1, 1);
    } else {
      // Crisp violet-gold eclipse crescent moon icon
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(ix - 2, iy - 2, 4, 5);
      ctx.fillStyle = '#e879f9';
      ctx.fillRect(ix - 2, iy - 1, 2, 3);
      ctx.fillRect(ix - 1, iy - 2, 2, 1);
      ctx.fillRect(ix - 1, iy + 2, 2, 1);
      // Dark inner eclipse bite
      ctx.fillStyle = '#111827';
      ctx.fillRect(ix, iy - 1, 2, 3);
      // Tiny gleaming star pip
      ctx.fillStyle = (tick & 1) === 0 ? '#fef08a' : '#ffffff';
      ctx.fillRect(ix + 2, iy - 2, 1, 1);
    }
  } finally {
    ctx.restore();
  }
}

function drawBurnFlames(ctx: CanvasRenderingContext2D, en: ActiveEnemy, now: number) {
  if (en.burnMs <= 0) return;
  const flicker = Math.floor(now / 70) % 2;
  rect(ctx, en.x - 6, en.y - en.h - 2 - flicker * 2, 3, 4, '#f97316');
  rect(ctx, en.x - 5, en.y - en.h - 1 - flicker * 2, 2, 2, '#fde047');
  rect(ctx, en.x + 3, en.y - en.h * 0.65 - (1 - flicker) * 2, 3, 4, '#ef4444');
  rect(ctx, en.x + 4, en.y - en.h * 0.65 - (1 - flicker) * 2, 1, 2, '#fef08a');
}

function drawEnemyStatusEffects(ctx: CanvasRenderingContext2D, en: ActiveEnemy, now: number) {
  const x = Math.round(en.x);
  const y = Math.round(en.y);
  const cy = Math.round(en.y - en.h * 0.5);
  const hasHpBar = en.kind !== 'boss' && en.hp < en.maxHp && en.hp > 0;
  const topAnchorY = hasHpBar ? Math.round(en.y - en.h - 13) : Math.round(en.y - en.h - 6);

  // Crisp outlined pixel Elite Crown shimmer above enemy (integer fillRect, zero shadowBlur)
  if (en.isElite && en.kind !== 'boss') {
    const crownStep = Math.floor(now / 110) & 7;
    const crownY = topAnchorY - 6 + ELITE_CROWN_BOB[crownStep];
    // Dark ink 1px outline backing so crown pops cleanly over bright biomes
    rect(ctx, x - 6, crownY + 1, 12, 5, '#090d16');
    rect(ctx, x - 5, crownY - 1, 4, 3, '#090d16');
    rect(ctx, x - 2, crownY - 2, 4, 4, '#090d16');
    rect(ctx, x + 1, crownY - 1, 4, 3, '#090d16');
    // Royal violet-gold crown base band
    rect(ctx, x - 5, crownY + 2, 10, 3, '#a855f7');
    rect(ctx, x - 4, crownY + 3, 8, 2, '#facc15');
    // Three golden royal prongs with gleaming highlight tips
    rect(ctx, x - 4, crownY, 2, 3, '#facc15');
    rect(ctx, x - 1, crownY - 1, 2, 4, '#fef08a');
    rect(ctx, x + 2, crownY, 2, 3, '#facc15');
    // Central sparkling ruby-white crown jewel
    rect(ctx, x - 1, crownY + 3, 2, 1, (crownStep & 1) === 0 ? '#ff2e55' : '#ffffff');
  }

  // Slow (Frost Whip chill or Frost Ring relic): subtle cyan ice crystal glint at feet
  if ((en.slowMs ?? 0) > 0 || (en.frostRelicSlowMs ?? 0) > 0) {
    const glint = Math.floor(now / 140) % 2;
    const hw = Math.max(7, Math.round(en.w * 0.42));
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
      ctx.fillRect(x - hw, y - 3, hw * 2, 3);
    } finally {
      ctx.restore();
    }
    // Left & right ice crystal shards
    rect(ctx, x - hw - 1, y - 5 - glint, 2, 4, '#38bdf8');
    rect(ctx, x - hw, y - 6 - glint, 1, 2, '#e0f2fe');
    rect(ctx, x + hw - 1, y - 4 - (1 - glint), 2, 4, '#7dd3fc');
    rect(ctx, x + hw, y - 5 - (1 - glint), 1, 2, '#ffffff');
    rect(ctx, x - 1, y - 3, 3, 2, '#bae6fd');
  }

  // Camera Flash Snapshot Stun: crisp Polaroid photo frame & frozen shutter brackets around enemy!
  if ((en.stunMs ?? 0) > 0) {
    const fw = Math.max(16, Math.round(en.w * 0.65));
    const fh = Math.max(18, Math.round(en.h * 0.58));
    const pulse = Math.floor(now / 120) % 2 === 0;
    const frameCol = pulse ? '#fef08a' : '#f8fafc';
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(x - fw, cy - fh, fw * 2, fh * 2);
    } finally {
      ctx.restore();
    }
    // 4 crisp Polaroid viewfinder corners
    rect(ctx, x - fw - 1, cy - fh - 1, 6, 2, frameCol);
    rect(ctx, x - fw - 1, cy - fh - 1, 2, 6, frameCol);
    rect(ctx, x + fw - 5, cy - fh - 1, 6, 2, frameCol);
    rect(ctx, x + fw - 1, cy - fh - 1, 2, 6, frameCol);
    rect(ctx, x - fw - 1, cy + fh - 1, 6, 2, frameCol);
    rect(ctx, x - fw - 1, cy + fh - 5, 2, 6, frameCol);
    rect(ctx, x + fw - 5, cy + fh - 1, 6, 2, frameCol);
    rect(ctx, x + fw - 1, cy + fh - 5, 2, 6, frameCol);
    // Tiny shutter glint star above head
    rect(ctx, x - 4, y - en.h - 14, 8, 2, '#fef08a');
    rect(ctx, x - 1, y - en.h - 17, 2, 8, '#ffffff');
  }

  // Poison: tiny emerald toxic bubble pixels rising
  if ((en.poisonMs ?? 0) > 0) {
    for (let i = 0; i < 3; i++) {
      const p = (now * 0.0022 + i * 0.33) % 1;
      const bx = Math.round(x + Math.sin(now * 0.006 + i * 2.4) * Math.max(5, en.w * 0.34));
      const by = Math.round(y - 4 - p * (en.h + 4));
      rect(ctx, bx - 1, by - 1, 3, 3, '#15803d');
      rect(ctx, bx, by, 2, 2, '#4ade80');
      rect(ctx, bx, by, 1, 1, '#dcfce7');
    }
  }

  // Whip Tag: glowing pulsing crosshair / claw target mark centered on enemy
  const hasWhipTag = (en.whipTagMs ?? 0) > 0;
  const whipBadgeKind: 'prism' | 'fire' | 'dark' | null = en.prismCrit
    ? 'prism'
    : en.firecrackerReady
    ? 'fire'
    : en.darkHarvestReady
    ? 'dark'
    : null;
  if (hasWhipTag) {
    const tagCol = en.prismCrit
      ? RAINBOW_TAG_COLS[Math.floor(now / 110) % RAINBOW_TAG_COLS.length]
      : en.whipTagColor || '#facc15';
    const pulse = Math.sin(now * 0.012);
    const r = Math.max(8, Math.min(20, Math.round(en.w * 0.46))) + pulse * 1.6;

    ctx.save();
    try {
      ctx.strokeStyle = tagCol;
      ctx.globalAlpha = 0.88;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // 4 crisp crosshair ticks
      const tickIn = Math.max(3, r - 4);
      const tickOut = r + 3.5;
      ctx.beginPath();
      ctx.moveTo(x - tickOut, cy);
      ctx.lineTo(x - tickIn, cy);
      ctx.moveTo(x + tickIn, cy);
      ctx.lineTo(x + tickOut, cy);
      ctx.moveTo(x, cy - tickOut);
      ctx.lineTo(x, cy - tickIn);
      ctx.moveTo(x, cy + tickIn);
      ctx.lineTo(x, cy + tickOut);
      ctx.stroke();

      // Diagonal claw glint accents
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1;
      const d = r * 0.62;
      ctx.beginPath();
      ctx.moveTo(x - d - 2, cy - d + 1);
      ctx.lineTo(x - d + 3, cy - d - 3);
      ctx.moveTo(x + d - 3, cy + d + 3);
      ctx.lineTo(x + d + 2, cy + d - 1);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  // Top compact status row above HP bar: Cracked orange shield (vulnMs) + Whip tag pixel badge
  const hasVuln = (en.vulnMs ?? 0) > 0;
  const badgeY = (en.isElite && en.kind !== 'boss' ? topAnchorY - 9 : topAnchorY) - 2;
  if (hasVuln) {
    const sx = hasWhipTag && whipBadgeKind ? x - 10 : x - 4;
    const sy = badgeY - 8;
    // Tiny cracked orange shield
    rect(ctx, sx, sy, 9, 7, '#090d16');
    rect(ctx, sx + 1, sy + 7, 7, 2, '#090d16');
    rect(ctx, sx + 3, sy + 9, 3, 1, '#090d16');
    rect(ctx, sx + 1, sy + 1, 7, 6, '#f97316');
    rect(ctx, sx + 2, sy + 7, 5, 1, '#ea580c');
    rect(ctx, sx + 1, sy + 1, 3, 2, '#fed7aa');
    // Dark diagonal crack splitting the shield
    rect(ctx, sx + 5, sy + 1, 1, 2, '#090d16');
    rect(ctx, sx + 4, sy + 3, 1, 2, '#090d16');
    rect(ctx, sx + 3, sy + 5, 1, 2, '#090d16');
  }

  if (hasWhipTag && whipBadgeKind) {
    const bx = hasVuln ? x + 6 : x;
    const by = badgeY - 3 + ELITE_CROWN_BOB[Math.floor(now / 100) & 7];
    drawWhipTagPixelBadge(ctx, whipBadgeKind, bx, by, now);
  }
}

function drawEnemyOverlays(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  now: number,
  skipBiomeFrontProps = false
) {
  const biomeSpec = getBiomeEnemySpecById(en.biomeSpecId);
  const drewBiomeFront = Boolean(!skipBiomeFrontProps && biomeSpec);
  if (drewBiomeFront && biomeSpec) {
    drawBiomeEnemyFrontLayer(ctx, en, biomeSpec, now);
  }
  drawBurnFlames(ctx, en, now);
  drawMiniHpBar(ctx, en);
  drawEnemyStatusEffects(ctx, en, now);
  drawEnemyTelegraphGlint(ctx, en, now, !drewBiomeFront);
}

export function drawEnemy(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  _theme: RoomTheme,
  now: number
): void {
  ctx.save();
  try {
    const flash = en.hurtFlash > 0;
    const f = en.facing;
    const x = Math.round(en.x);
    const y = Math.round(en.y);
    const speedScale = Math.max(0.7, Math.min(2.0, Math.abs(en.vx) / 1.35));
    const walkStep8 = Math.floor(now / Math.round(95 / speedScale)) & 7;
    const walkStep = walkStep8 >> 1;
    const legA = Math.abs(en.vx) > 0.2 ? STRIDE_LEG_TABLE[walkStep8] : 0;
    const legB = -legA;

    // --------------------------------------------------------------------------
    // 0. TRAINING DUMMY: Cute Pixel-Art Corgi Scarecrow 柯基稻草人木桩 (Zero shadowBlur!)
    // --------------------------------------------------------------------------
    if (en.isTrainingDummy) {
      drawFallbackContactShadow(
        ctx,
        x,
        en.homeFloorY,
        en.w * 0.96,
        Math.max(0, en.homeFloorY - en.y)
      );
      const baseAnchorX = Math.round(en.dummyAnchorX ?? x);
      const wobbleAng = (en.dummyWobble ?? 0) + (en.x - baseAnchorX) * 0.012;
      const isHit = flash;

      // Stationary wooden tripod stake base anchored to floor/platform
      bevelRect(ctx, baseAnchorX - 11, y - 4, 22, 4, '#78350f', INK);
      rect(ctx, baseAnchorX - 9, y - 3, 18, 1, '#b45309');
      bevelRect(ctx, baseAnchorX - 3, y - 12, 6, 9, '#92400e', INK);
      rect(ctx, baseAnchorX - 1, y - 11, 2, 7, '#d97706');

      ctx.save();
      try {
        ctx.translate(x, y - 4);
        ctx.rotate(wobbleAng);

        // Central wooden support post
        bevelRect(ctx, -3, -34, 6, 30, isHit ? '#fef3c7' : '#92400e', INK);
        rect(ctx, -1, -33, 2, 26, isHit ? '#ffffff' : '#b45309');

        // Horizontal scarecrow crossbar arms + yellow straw tufts
        bevelRect(ctx, -17, -24, 34, 5, isHit ? '#fef3c7' : '#78350f', INK);
        rect(ctx, -16, -23, 32, 2, isHit ? '#ffffff' : '#b45309');
        // Left straw tuft
        rect(ctx, -20, -25, 4, 2, '#facc15');
        rect(ctx, -21, -22, 5, 2, '#eab308');
        rect(ctx, -19, -20, 3, 2, '#fde047');
        // Right straw tuft
        rect(ctx, 16, -25, 4, 2, '#facc15');
        rect(ctx, 16, -22, 5, 2, '#eab308');
        rect(ctx, 16, -20, 3, 2, '#fde047');

        // Plump stitched burlap-straw torso
        bevelRect(ctx, -11, -28, 22, 18, isHit ? '#ffffff' : '#d6b482', INK);
        rect(ctx, -9, -27, 18, 3, isHit ? '#ffffff' : '#ebd3a7');
        rect(ctx, -10, -13, 20, 3, isHit ? '#fef3c7' : '#b08956');
        // Rope belt + bottom straw fringe
        rect(ctx, -11, -14, 22, 2, '#78350f');
        rect(ctx, -8, -10, 3, 3, '#facc15');
        rect(ctx, -2, -10, 4, 4, '#eab308');
        rect(ctx, 5, -10, 3, 3, '#fde047');

        // Crisp concentric red/white/gold bullseye target on chest!
        rect(ctx, -6, -25, 12, 10, '#ffffff');
        rect(ctx, -5, -24, 10, 8, '#ef4444');
        rect(ctx, -3, -22, 6, 4, '#ffffff');
        rect(ctx, -1, -21, 2, 2, '#facc15');

        // Red instructor bandana around neck
        bevelRect(ctx, -8, -30, 16, 4, isHit ? '#fecaca' : '#ef4444', INK);
        rect(ctx, -2, -27, 4, 3, '#dc2626');

        // Adorable stitched Corgi Head on top!
        // Perky left & right corgi ears
        bevelRect(ctx, -11, -47, 7, 9, isHit ? '#ffffff' : '#f59e0b', INK);
        rect(ctx, -9, -45, 3, 5, '#fda4af');
        bevelRect(ctx, 4, -47, 7, 9, isHit ? '#ffffff' : '#f59e0b', INK);
        rect(ctx, 6, -45, 3, 5, '#fda4af');

        // Round corgi head base
        bevelRect(ctx, -10, -41, 20, 13, isHit ? '#ffffff' : '#f59e0b', INK);
        // Warm golden forehead highlight
        rect(ctx, -8, -40, 16, 4, isHit ? '#ffffff' : '#fbbf24');
        // Creamy white corgi cheeks & snout blaze
        rect(ctx, -2, -39, 4, 4, '#fffbeb');
        rect(ctx, -8, -35, 16, 6, '#fffbeb');
        rect(ctx, -6, -34, 12, 4, '#fef3c7');

        // Cute stitched eyes (turn into dizzy > < on impact!)
        if (isHit) {
          rect(ctx, -6, -37, 2, 1, INK);
          rect(ctx, -5, -36, 2, 1, INK);
          rect(ctx, -6, -35, 2, 1, INK);
          rect(ctx, 4, -37, 2, 1, INK);
          rect(ctx, 3, -36, 2, 1, INK);
          rect(ctx, 4, -35, 2, 1, INK);
        } else {
          // Stitched X button left eye & O button right eye
          rect(ctx, -6, -37, 3, 3, INK);
          rect(ctx, -5, -36, 1, 1, '#fef08a');
          rect(ctx, 3, -37, 3, 3, INK);
          rect(ctx, 4, -36, 1, 1, '#ffffff');
        }
        // Rosy cheeks & boopable black corgi nose
        rect(ctx, -8, -33, 2, 2, '#fda4af');
        rect(ctx, 6, -33, 2, 2, '#fda4af');
        rect(ctx, -2, -34, 4, 2, INK);
        rect(ctx, -1, -34, 1, 1, '#94a3b8');
        // Cute stitched smile
        rect(ctx, -2, -31, 4, 1, '#78350f');
      } finally {
        ctx.restore();
      }

      // Subtle crisp target label above dummy
      const labelY = Math.round(y - en.h - 8);
      ctx.save();
      try {
        ctx.font = 'bold 10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#090d16';
        ctx.fillText(en.displayName, x + 1, labelY + 1);
        ctx.fillStyle = '#6ee7b7';
        ctx.fillText(en.displayName, x, labelY);
      } finally {
        ctx.restore();
      }

      drawEnemyOverlays(ctx, en, now);
      return;
    }

  // Crisp stepped pixel Elite Aura Ring behind elite enemies
  drawEliteAura(ctx, en, now);

  // Modular HD 8-Frame Kinetic Monster Sprites (28 species + True 8F Sheet Hot-Swap!)
  // Drawn BEFORE procedural biome back/front layers so old pixel hats/capes/masks NEVER overlap HD sprites!
  if (en.kind !== 'boss') {
    const biomeSpec = getBiomeEnemySpecById(en.biomeSpecId);
    const mobFrame: 0 | 1 | 2 | 3 = flash
      ? 3
      : en.aiState === 'telegraph'
      ? 1
      : en.aiState === 'attack' || en.aiState === 'orbCast' || en.aiState === 'jump'
      ? 2
      : 0;
    const accentColor =
      biomeSpec?.skin.accent ??
      biomeSpec?.skin.glow ??
      (en.isElite ? '#facc15' : '#38bdf8');
    const phaseSeed = hashString(en.id) & 0x3ff;
    const monsterKinetic: ModularKineticOpts = {
      timeMs: now,
      aiState: en.aiState,
      vx: en.vx,
      vy: en.vy,
      grounded: Boolean(en.grounded),
      hurtFlash: en.hurtFlash,
      accentColor,
      altitudePx: Math.max(0, en.homeFloorY - en.y),
      phaseSeed,
      aiTimerMs: en.aiTimer,
    };
    if (drawModularMonster(ctx, en.kind, x, y, Math.max(22, en.h), mobFrame, f, flash, 0, monsterKinetic)) {
      drawEnemyOverlays(ctx, en, now, true);
      return;
    }

    // Fallback procedural monster (while modular image loads): crisp stepped contact shadow + lagged biome layers
    const fallbackAlt = Math.max(0, en.homeFloorY - en.y);
    drawFallbackContactShadow(
      ctx,
      x,
      GROUNDED_KINDS.has(en.kind) ? en.homeFloorY : en.y + Math.max(8, fallbackAlt),
      en.w * 0.96,
      GROUNDED_KINDS.has(en.kind) ? fallbackAlt : Math.max(8, fallbackAlt),
      accentColor,
      en.aiState === 'telegraph'
    );
    if (biomeSpec) {
      drawBiomeEnemyBackLayer(ctx, en, biomeSpec, now, true);
    }
  }

  // Dispatch the 20 high-res extra enemy chassis renderers
  if (drawExtraEnemy(ctx, en, now)) {
    drawEnemyOverlays(ctx, en, now);
    return;
  }

  // --------------------------------------------------------------------------
  // 1. SLIME: Translucent jelly dome + specular highlight + squash/stretch!
  // --------------------------------------------------------------------------
  if (en.kind === 'slime') {
    const pal =
      en.variant === 1
        ? { body: '#14b8a6', hi: '#99f6e4', dark: '#0f766e', outline: '#042f2e' }
        : en.variant === 2
        ? { body: '#ec4899', hi: '#fbcfe8', dark: '#9d174d', outline: '#3b0764' }
        : { body: '#22c55e', hi: '#bbf7d0', dark: '#15803d', outline: '#052e16' };

    let sx = 1.0;
    let sy = 1.0;
    if (en.aiState === 'telegraph') {
      sx = 1.28;
      sy = 0.68;
    } else if (en.aiState === 'jump') {
      sx = 0.84;
      sy = 1.24;
    } else if (en.aiState === 'recover' && en.aiTimer > 460) {
      sx = 1.18;
      sy = 0.8;
    } else {
      const pulse = Math.sin(now / 190 + x * 0.05) * 0.07;
      sx = 1 + pulse;
      sy = 1 - pulse;
    }

    const w = Math.round(22 * sx);
    const h = Math.round(16 * sy);
    const lx = Math.round(x - w / 2);
    const ty = Math.round(y - h);

    ctx.save();
    try {
      ctx.globalAlpha = flash ? 1 : 0.9;
      // Cute Furry Jelly Ears (Cat-Ear or Tall Bunny-Ear Slime!)
      if (en.furrySpecies === 'rabbit') {
        bevelRect(ctx, lx + 4, ty - 7, 4, 8, flash ? '#ffffff' : pal.body, pal.outline);
        rect(ctx, lx + 5, ty - 5, 2, 5, pal.hi);
        bevelRect(ctx, lx + w - 8, ty - 7, 4, 8, flash ? '#ffffff' : pal.body, pal.outline);
        rect(ctx, lx + w - 7, ty - 5, 2, 5, pal.hi);
      } else {
        bevelRect(ctx, lx + 3, ty - 4, 5, 5, flash ? '#ffffff' : pal.body, pal.outline);
        rect(ctx, lx + 4, ty - 2, 2, 2, pal.hi);
        bevelRect(ctx, lx + w - 8, ty - 4, 5, 5, flash ? '#ffffff' : pal.body, pal.outline);
        rect(ctx, lx + w - 6, ty - 2, 2, 2, pal.hi);
      }
      // Rounded pixel jelly dome outline + fill
      bevelRect(ctx, lx, ty + 3, w, h - 3, flash ? '#ffffff' : pal.body, pal.outline);
      bevelRect(ctx, lx + 3, ty, w - 6, 5, flash ? '#ffffff' : pal.body, pal.outline);
      // Seam cover inside dome
      rect(ctx, lx + 3, ty + 2, w - 6, h - 5, flash ? '#ffffff' : pal.body);
      // Deep jelly bottom rim
      rect(ctx, lx + 2, y - 4, w - 4, 3, flash ? '#ffffff' : pal.dark);
      // Glossy white specular highlight arcs
      rect(ctx, lx + 4, ty + 2, Math.max(4, Math.round(w * 0.3)), 2, '#ffffff');
      rect(ctx, lx + 3, ty + 4, 2, 2, pal.hi);
    } finally {
      ctx.restore();
    }

    // Cute angry pixel eyes!
    const eyeBaseX = x + f * 3;
    const eyeY = ty + Math.max(5, Math.round(h * 0.44));
    rect(ctx, eyeBaseX - 5, eyeY, 3, 3, INK);
    rect(ctx, eyeBaseX + 2, eyeY, 3, 3, INK);
    rect(ctx, eyeBaseX - 5, eyeY, 1, 1, '#ffffff');
    rect(ctx, eyeBaseX + 2, eyeY, 1, 1, '#ffffff');
    // Tiny angry brow pixels
    rect(ctx, eyeBaseX - 4, eyeY - 1, 2, 1, pal.outline);
    rect(ctx, eyeBaseX + 2, eyeY - 1, 2, 1, pal.outline);

    drawEnemyOverlays(ctx, en, now);
    return;
  }

  // --------------------------------------------------------------------------
  // 2. CRAWLER: Segmented armored beetle-centipede + scuttling legs + mandibles
  // --------------------------------------------------------------------------
  if (en.kind === 'crawler') {
    const isVenom = en.variant === 1;
    const shell = flash
      ? '#ffffff'
      : en.aiState === 'telegraph' && Math.floor(now / 60) % 2 === 0
      ? '#ef4444'
      : isVenom
      ? '#115e59'
      : '#334155';
    const spotCol = flash ? '#ffffff' : isVenom ? '#2dd4bf' : '#a3e635';

    // Animated scuttling legs (4 pairs!)
    for (let i = 0; i < 4; i++) {
      const lx = x - 11 + i * 7;
      const sc = Math.floor(now / 65 + i) % 2 === 0 ? 0 : -2;
      rect(ctx, lx, y - 5 + sc, 2, 5 - sc, INK);
      rect(ctx, lx, y - 4 + sc, 1, 3, '#64748b');
    }

    // 3 segmented armored carapace plates
    bevelRect(ctx, x - 13, y - 13, 9, 9, shell, INK);
    bevelRect(ctx, x - 5, y - 16, 10, 12, shell, INK);
    bevelRect(ctx, x + 4, y - 14, 9, 10, shell, INK);

    // Glowing dorsal spots
    rect(ctx, x - 10, y - 11, 3, 2, spotCol);
    rect(ctx, x - 2, y - 14, 4, 2, spotCol);
    rect(ctx, x + 6, y - 12, 3, 2, spotCol);

    // Glowing eyes + chomping mandibles on facing end
    const headX = f === 1 ? x + 10 : x - 13;
    const jawAnim = Math.floor(now / 90) % 2;
    rect(ctx, headX, y - 10, 3, 3, '#fb923c');
    rect(ctx, headX + (f === 1 ? 1 : 0), y - 10, 1, 1, '#fef08a');
    rect(ctx, headX + f * 3, y - 7 - jawAnim, 3, 2, '#f8fafc');
    rect(ctx, headX + f * 3, y - 5 + jawAnim, 3, 2, '#cbd5e1');

    drawEnemyOverlays(ctx, en, now);
    return;
  }

  // --------------------------------------------------------------------------
  // 3. GOBLIN: Pointy-eared green rogue + ragged vest + headband + lit bomb!
  // --------------------------------------------------------------------------
  if (en.kind === 'goblin') {
    const skin = flash ? '#ffffff' : en.variant === 1 ? '#4ade80' : '#65a30d';
    const vest = flash ? '#ffffff' : '#78350f';
    const band = flash ? '#ffffff' : '#dc2626';
    const bob = en.aiState === 'telegraph' ? -2 : Math.abs(en.vx) > 0.2 ? (walkStep % 2 === 0 ? -1 : 0) : 0;

    // Nimble legs
    rect(ctx, x - 5, y - 6 + (legA > 0 ? -1 : 0), 3, 6, '#3f6212');
    rect(ctx, x + 2, y - 6 + (legB > 0 ? -1 : 0), 3, 6, '#3f6212');
    rect(ctx, x - 6, y - 2, 4, 2, '#451a03');
    rect(ctx, x + 2, y - 2, 4, 2, '#451a03');

    // Ragged brown leather vest torso
    bevelRect(ctx, x - 6, y - 15 + bob, 12, 10, vest, INK);
    rect(ctx, x - 5, y - 8 + bob, 10, 2, '#451a03');
    rect(ctx, x - 1, y - 8 + bob, 2, 2, '#facc15');

    // Pointy goblin ears sticking out both sides!
    rect(ctx, x - 11, y - 22 + bob, 5, 3, skin);
    rect(ctx, x - 12, y - 23 + bob, 3, 2, INK);
    rect(ctx, x + 6, y - 22 + bob, 5, 3, skin);
    rect(ctx, x + 9, y - 23 + bob, 3, 2, INK);

    // Goblin head + crimson headband + glowing yellow eyes
    bevelRect(ctx, x - 6, y - 24 + bob, 12, 10, skin, INK);
    rect(ctx, x - 6, y - 23 + bob, 12, 2, band);
    // Trailing headband tail
    rect(ctx, x - f * 8, y - 22 + bob, 3, 2, band);
    // Glowing mischievous yellow eyes + pointy nose
    rect(ctx, x + f * 1 - 3, y - 20 + bob, 2, 2, '#fde047');
    rect(ctx, x + f * 1 + 2, y - 20 + bob, 2, 2, '#fde047');
    rect(ctx, x + f * 4, y - 18 + bob, 2, 2, '#4d7c0f');

    // Lit pixel bomb held in hand (raised high during telegraph!)
    const bombX = x + f * 9;
    const bombY = en.aiState === 'telegraph' ? y - 28 + bob : y - 14 + bob;
    bevelRect(ctx, bombX - 3, bombY - 3, 7, 7, '#1e293b', INK);
    rect(ctx, bombX - 2, bombY - 2, 2, 2, '#64748b');
    rect(ctx, bombX, bombY - 5, 1, 2, '#d97706');
    const spark = Math.floor(now / 60) % 2 === 0 ? '#fef08a' : '#f97316';
    rect(ctx, bombX - 1, bombY - 7, 3, 2, spark);

    drawEnemyOverlays(ctx, en, now);
    return;
  }

  // --------------------------------------------------------------------------
  // 4. FURRY MERC: Multi-Species Animal Warriors (Wolf / Fox / Bear / Cat / Dragon)!
  // --------------------------------------------------------------------------
  if (en.kind === 'furryMerc') {
    const sp = en.furrySpecies ?? 'wolf';
    const spPal =
      sp === 'fox'
        ? { fur: '#f97316', inner: '#fff7ed', cloak: '#991b1b', eye: '#fef08a' }
        : sp === 'bear'
        ? { fur: '#78350f', inner: '#fde68a', cloak: '#14532d', eye: '#fb923c' }
        : sp === 'cat'
        ? { fur: '#1e1b4b', inner: '#f9a8d4', cloak: '#6b21a8', eye: '#38bdf8' }
        : sp === 'dragon'
        ? { fur: '#0f766e', inner: '#99f6e4', cloak: '#312e81', eye: '#facc15' }
        : { fur: '#64748b', inner: '#e2e8f0', cloak: '#7f1d1d', eye: '#f43f5e' };
    const fur = flash ? '#ffffff' : spPal.fur;
    const furInner = flash ? '#ffffff' : spPal.inner;
    const armor = flash ? '#ffffff' : en.variant === 2 ? '#4c1d95' : '#334155';
    const cloak = flash ? '#ffffff' : spPal.cloak;
    const eyeCol = spPal.eye;
    const bob = en.aiState === 'attack' ? -1 : Math.abs(en.vx) > 0.2 ? (walkStep % 2 === 0 ? -1 : 0) : 0;
    const tailWag = Math.round(Math.sin(now / 160 + x) * 2);

    // Fluffy Animal Tail wagging behind cloak!
    bevelRect(ctx, x - f * 13 - 2, y - 14 + bob + tailWag, 7, 5, fur, INK);
    rect(ctx, x - f * 15 - 1, y - 13 + bob + tailWag, 3, 3, furInner);

    // Flowing mercenary cloak behind body
    bevelRect(ctx, x - f * 9 - 4, y - 22 + bob, 11, 18, cloak, INK);

    // Armored boots & greaves
    bevelRect(ctx, x - 6, y - 9 + (legA > 0 ? -1 : 0), 5, 9, '#1e293b', INK);
    bevelRect(ctx, x + 1, y - 9 + (legB > 0 ? -1 : 0), 5, 9, '#1e293b', INK);

    // Steel breastplate + pauldrons
    bevelRect(ctx, x - 7, y - 22 + bob, 14, 14, armor, INK);
    rect(ctx, x - 5, y - 20 + bob, 10, 3, '#94a3b8');
    rect(ctx, x - 7, y - 12 + bob, 14, 2, '#facc15');
    bevelRect(ctx, x - 10, y - 23 + bob, 5, 6, '#94a3b8', INK);
    bevelRect(ctx, x + 5, y - 23 + bob, 5, 6, '#94a3b8', INK);

    // Species-specific Animal Ears / Horns!
    if (sp === 'bear') {
      bevelRect(ctx, x - 8, y - 34 + bob, 5, 5, fur, INK);
      rect(ctx, x - 7, y - 33 + bob, 2, 2, furInner);
      bevelRect(ctx, x + 3, y - 34 + bob, 5, 5, fur, INK);
      rect(ctx, x + 4, y - 33 + bob, 2, 2, furInner);
    } else if (sp === 'dragon') {
      bevelRect(ctx, x - 8, y - 37 + bob, 4, 8, '#facc15', INK);
      bevelRect(ctx, x + 4, y - 37 + bob, 4, 8, '#facc15', INK);
    } else {
      bevelRect(ctx, x - 7, y - 36 + bob, 4, 7, fur, INK);
      rect(ctx, x - 6, y - 34 + bob, 2, 3, furInner);
      bevelRect(ctx, x + 3, y - 36 + bob, 4, 7, fur, INK);
      rect(ctx, x + 4, y - 34 + bob, 2, 3, furInner);
    }

    // Furry snout head + glowing eyes
    bevelRect(ctx, x - 6, y - 31 + bob, 12, 10, fur, INK);
    rect(ctx, x + (f === 1 ? 1 : -6), y - 26 + bob, 5, 4, furInner);
    rect(ctx, x + (f === 1 ? 5 : -6), y - 26 + bob, 2, 2, INK);
    rect(ctx, x + (f === 1 ? 1 : -4), y - 29 + bob, 3, 2, eyeCol);

    // Pixel Broadsword (pulled back & glowing bright white-red on telegraph, thrust forward on attack!)
    const isGlint = en.aiState === 'telegraph' || en.aiState === 'attack';
    const bladeCol = isGlint
      ? Math.floor(now / 45) % 2 === 0
        ? '#ffffff'
        : '#f43f5e'
      : '#cbd5e1';

    if (en.aiState === 'attack') {
      // Forward horizontal lunge thrust!
      bevelRect(ctx, x + f * 6 - (f === -1 ? 22 : 0), y - 19 + bob, 22, 5, bladeCol, INK);
      rect(ctx, x + f * 4, y - 22 + bob, 3, 11, '#facc15');
    } else if (en.aiState === 'telegraph') {
      // Sword cocked back behind shoulder with bright glint star!
      const sx = x - f * 10;
      bevelRect(ctx, sx - 2, y - 36 + bob, 5, 19, bladeCol, INK);
      rect(ctx, sx - 4, y - 19 + bob, 9, 3, '#facc15');
      // Bright telegraph sparkle at blade tip
      rect(ctx, sx - 4, y - 37 + bob, 9, 2, '#fef08a');
      rect(ctx, sx, y - 41 + bob, 2, 10, '#ffffff');
    } else {
      // Guard stance: diagonal/upright broadsword in front
      const sx = x + f * 9;
      bevelRect(ctx, sx - 2, y - 30 + bob, 4, 16, bladeCol, INK);
      rect(ctx, sx - 3, y - 16 + bob, 7, 2, '#facc15');
    }

    drawEnemyOverlays(ctx, en, now);
    return;
  }

  // --------------------------------------------------------------------------
  // 5. FURRY CROSSBOW: Hooded lynx/fox archer + heavy crossbow + crimson aim laser!
  // --------------------------------------------------------------------------
  if (en.kind === 'furryCrossbow') {
    const hood = flash ? '#ffffff' : en.variant === 1 ? '#312e81' : '#3f2e26';
    const cape = flash ? '#ffffff' : en.variant === 1 ? '#4c1d95' : '#14532d';
    const bob = Math.abs(en.vx) > 0.2 ? (walkStep % 2 === 0 ? -1 : 0) : 0;
    const aimAng = en.aimAngle ?? (f === 1 ? 0 : Math.PI);

    // Crisp dashed crimson laser-aim telegraph sightline during telegraph!
    if (en.aiState === 'telegraph') {
      const mx = x + Math.cos(aimAng) * 14;
      const my = y - 18 + Math.sin(aimAng) * 10;
      const pulse = 0.55 + 0.4 * Math.sin(now / 38);
      ctx.save();
      try {
        ctx.strokeStyle = en.aiTimer < 180 ? `rgba(255, 255, 255, ${pulse})` : `rgba(244, 63, 94, ${pulse})`;
        ctx.lineWidth = en.aiTimer < 180 ? 2 : 1.5;
        ctx.setLineDash(DASH_6_4);
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(aimAng) * 260, my + Math.sin(aimAng) * 260);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
    }

    // Ranger cape + legs
    bevelRect(ctx, x - f * 7 - 4, y - 20 + bob, 9, 15, cape, INK);
    rect(ctx, x - 5, y - 8 + (legA > 0 ? -1 : 0), 4, 8, '#1e293b');
    rect(ctx, x + 1, y - 8 + (legB > 0 ? -1 : 0), 4, 8, '#1e293b');

    // Leather tunic
    bevelRect(ctx, x - 6, y - 20 + bob, 12, 13, cape, INK);
    rect(ctx, x - 5, y - 13 + bob, 10, 2, '#92400e');

    // Species-specific Animal Ears / Fin & Tail on Furry Crossbow Marksman!
    const csp = en.furrySpecies ?? 'shiba';
    const cFur =
      flash
        ? '#ffffff'
        : csp === 'rabbit'
        ? '#f8fafc'
        : csp === 'raccoon'
        ? '#94a3b8'
        : csp === 'shark'
        ? '#38bdf8'
        : '#f59e0b';
    // Tail behind cape
    bevelRect(ctx, x - f * 11 - 2, y - 13 + bob, 6, 5, cFur, INK);
    if (csp === 'rabbit') {
      // Tall cute bunny ears!
      bevelRect(ctx, x - 6, y - 40 + bob, 4, 11, cFur, INK);
      rect(ctx, x - 5, y - 38 + bob, 2, 7, '#f9a8d4');
      bevelRect(ctx, x + 2, y - 40 + bob, 4, 11, cFur, INK);
      rect(ctx, x + 3, y - 38 + bob, 2, 7, '#f9a8d4');
    } else if (csp === 'shark') {
      // Cool neon shark dorsal fin on hood!
      bevelRect(ctx, x - 3, y - 37 + bob, 6, 8, cFur, INK);
    } else {
      bevelRect(ctx, x - 6, y - 35 + bob, 4, 6, cFur, INK);
      rect(ctx, x - 5, y - 35 + bob, 2, 2, INK);
      bevelRect(ctx, x + 2, y - 35 + bob, 4, 6, cFur, INK);
      rect(ctx, x + 3, y - 35 + bob, 2, 2, INK);
    }

    // Ranger hood + glowing amber/rose eyes
    bevelRect(ctx, x - 7, y - 30 + bob, 14, 11, hood, INK);
    rect(ctx, x - 4, y - 27 + bob, 8, 6, '#1c1917');
    rect(ctx, x + (f === 1 ? 0 : -3), y - 26 + bob, 3, 2, en.aiState === 'telegraph' ? '#f43f5e' : '#fbbf24');

    // Rotated Heavy Pixel Crossbow
    ctx.save();
    try {
      ctx.translate(x, y - 18 + bob);
      ctx.rotate(aimAng);
      bevelRect(ctx, 2, -3, 14, 5, '#78350f', INK);
      rect(ctx, 10, -7, 3, 13, '#94a3b8');
      // Glowing loaded bolt tip!
      rect(ctx, 13, -1, 5, 2, en.aiState === 'telegraph' ? '#ffffff' : '#fb7185');
    } finally {
      ctx.restore();
    }

    drawEnemyOverlays(ctx, en, now);
    return;
  }

  // --------------------------------------------------------------------------
  // 6. FUNGAL SPORE: Translucent flapping moth wings + bioluminescent belly
  // --------------------------------------------------------------------------
  if (en.kind === 'fungalSpore') {
    const glowCol = en.variant === 2 ? '#e879f9' : en.variant === 1 ? '#2dd4bf' : '#86efac';
    const wingCol = flash ? '#ffffff' : en.variant === 2 ? '#f5d0fe' : '#ccfbf1';
    const bodyCol = flash ? '#ffffff' : en.variant === 2 ? '#701a75' : '#134e4a';
    const flap = Math.sin(now / 48) * 5;

    // Soft bioluminescent aura
    ctx.save();
    try {
      ctx.fillStyle = en.variant === 2 ? 'rgba(232, 121, 249, 0.2)' : 'rgba(45, 212, 191, 0.2)';
      ctx.beginPath();
      ctx.arc(x, y - 10, 16, 0, Math.PI * 2);
      ctx.fill();

      // Translucent flapping pixel moth wings
      ctx.globalAlpha = 0.82;
      bevelRect(ctx, x - 16, y - 18 + Math.round(flap), 11, 8, wingCol, INK);
      bevelRect(ctx, x + 5, y - 18 + Math.round(flap), 11, 8, wingCol, INK);
      rect(ctx, x - 14, y - 11 - Math.round(flap * 0.5), 7, 5, glowCol);
      rect(ctx, x + 7, y - 11 - Math.round(flap * 0.5), 7, 5, glowCol);
    } finally {
      ctx.restore();
    }

    // Moth body + glowing belly + antennae
    bevelRect(ctx, x - 6, y - 18, 12, 14, bodyCol, INK);
    rect(ctx, x - 4, y - 9, 8, 4, flash ? '#ffffff' : glowCol);
    rect(ctx, x - 4, y - 22, 2, 4, glowCol);
    rect(ctx, x + 2, y - 22, 2, 4, glowCol);
    rect(ctx, x - 3, y - 15, 2, 2, '#fef08a');
    rect(ctx, x + 1, y - 15, 2, 2, '#fef08a');

    drawEnemyOverlays(ctx, en, now);
    return;
  }

  // --------------------------------------------------------------------------
  // 7. CRYSTAL GOLEM: Jagged amethyst torso + glowing eye + orbiting pauldrons!
  // --------------------------------------------------------------------------
  if (en.kind === 'crystalGolem') {
    const cBase = flash ? '#ffffff' : en.variant === 1 ? '#7c3aed' : '#9333ea';
    const cHi = flash ? '#ffffff' : '#f0abfc';
    const cDark = flash ? '#ffffff' : '#3b0764';
    const bob = en.aiState === 'telegraph' ? -4 + Math.sin(now / 28) * 2 : Math.sin(now / 220) * 2;
    const armRaise = en.aiState === 'telegraph' ? -10 : Math.sin(now / 260) * 3;

    // Heavy stone-crystal legs
    bevelRect(ctx, x - 10, y - 11 + (legA > 0 ? -1 : 0), 7, 11, cDark, INK);
    bevelRect(ctx, x + 3, y - 11 + (legB > 0 ? -1 : 0), 7, 11, cDark, INK);

    // Jagged multi-block amethyst crystal torso
    bevelRect(ctx, x - 12, y - 32 + bob, 24, 22, cBase, INK);
    bevelRect(ctx, x - 8, y - 38 + bob, 16, 8, cBase, INK);
    // Jagged crystal crown spikes
    rect(ctx, x - 9, y - 41 + bob, 4, 5, cHi);
    rect(ctx, x - 2, y - 43 + bob, 5, 7, cHi);
    rect(ctx, x + 5, y - 40 + bob, 4, 4, cHi);
    // Diagonal facet sheen
    rect(ctx, x - 9, y - 29 + bob, 4, 14, cHi);

    // Glowing core eye
    const eyeCol = en.aiState === 'telegraph' ? '#ffffff' : '#fef08a';
    rect(ctx, x - 4, y - 27 + bob, 8, 5, INK);
    rect(ctx, x - 3, y - 26 + bob, 6, 3, eyeCol);

    // 2 Orbiting floating crystal pauldrons / fists!
    const orbit = Math.sin(now / 300) * 3;
    bevelRect(ctx, x - 20 + Math.round(orbit), y - 26 + bob + armRaise, 8, 12, cBase, INK);
    rect(ctx, x - 18 + Math.round(orbit), y - 24 + bob + armRaise, 3, 6, cHi);
    bevelRect(ctx, x + 12 - Math.round(orbit), y - 26 + bob + armRaise, 8, 12, cBase, INK);
    rect(ctx, x + 14 - Math.round(orbit), y - 24 + bob + armRaise, 3, 6, cHi);

    drawEnemyOverlays(ctx, en, now);
    return;
  }

  // --------------------------------------------------------------------------
  // 8. ASTRAL MAGE: Deep-indigo hooded owl/furry robe + rotating golden star halo!
  // --------------------------------------------------------------------------
  if (en.kind === 'astralMage') {
    const robe = flash ? '#ffffff' : '#312e81';
    const trim = flash ? '#ffffff' : '#facc15';
    const mask = flash ? '#ffffff' : '#f8fafc';

    // Rotating golden star halo behind head!
    ctx.save();
    try {
      ctx.translate(x, y - 24);
      ctx.rotate(now / 700);
      const haloR = en.aiState === 'telegraph' ? 16 : 12;
      ctx.strokeStyle = en.aiState === 'telegraph' ? '#fef08a' : 'rgba(250, 204, 21, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        rect(ctx, Math.cos(a) * haloR - 1.5, Math.sin(a) * haloR - 1.5, 3, 3, '#fde047');
      }
    } finally {
      ctx.restore();
    }

    // Flowing floating indigo robe with jagged hem
    bevelRect(ctx, x - 9, y - 20, 18, 16, robe, INK);
    rect(ctx, x - 10, y - 5, 5, 4, robe);
    rect(ctx, x - 2, y - 4, 4, 4, robe);
    rect(ctx, x + 5, y - 5, 5, 4, robe);
    // Golden rune sash
    rect(ctx, x - 2, y - 19, 4, 14, trim);

    // Pointed owl-ear hood + pale furry/owl mask
    bevelRect(ctx, x - 8, y - 32, 16, 13, '#1e1b4b', INK);
    rect(ctx, x - 8, y - 35, 4, 4, '#1e1b4b');
    rect(ctx, x + 4, y - 35, 4, 4, '#1e1b4b');
    bevelRect(ctx, x - 5, y - 29, 10, 8, mask, INK);
    rect(ctx, x - 4, y - 26, 2, 3, '#a855f7');
    rect(ctx, x + 2, y - 26, 2, 3, '#a855f7');

    // Floating arcane orb in hand during telegraph/cast
    if (en.aiState === 'telegraph' || en.aiState === 'orbCast') {
      const ox = x + f * 12;
      const oy = y - 18;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.beginPath();
      ctx.arc(ox, oy, 8, 0, Math.PI * 2);
      ctx.fill();
      rect(ctx, ox - 2, oy - 2, 5, 5, '#ffffff');
    }

    drawEnemyOverlays(ctx, en, now);
    return;
  }

  // --------------------------------------------------------------------------
  // 9. STAGE BOSSES: 55-Boss 8-Frame Kinetic HD Renderer OR Fallback 3 Classic Bosses
  // --------------------------------------------------------------------------
  if (en.kind === 'boss') {
    const rawPhase = en.bossRuntime?.phase ?? (en.hp <= en.maxHp * 0.55 ? 2 : 1);
    const enragedPhase: 1 | 2 | 3 = rawPhase >= 3 ? 3 : rawPhase === 2 ? 2 : 1;
    const bossEnraged = enragedPhase >= 2 || en.hp <= en.maxHp * 0.55;
    const bossFrame: 0 | 1 | 2 | 3 =
      en.aiState === 'telegraph'
        ? 1
        : en.aiState === 'attack' || en.aiState === 'orbCast'
        ? 2
        : bossEnraged
        ? 3
        : 0;
    const bossAltPx = Math.max(0, en.homeFloorY - en.y);

    if (en.biomeBoss) {
      const bossSeed = hashString(en.id) & 0x3ff;
      const biomeBossKinetic: ModularKineticOpts = {
        timeMs: now,
        aiState: en.aiState,
        vx: en.vx,
        vy: en.vy,
        grounded: Boolean(en.grounded),
        hurtFlash: en.hurtFlash,
        enragedPhase,
        accentColor: en.biomeBoss.accentColor || en.biomeBoss.projectileColor || '#f59e0b',
        altitudePx: bossAltPx,
        phaseSeed: bossSeed,
        aiTimerMs: en.aiTimer,
      };
      if (drawModularBoss(ctx, en.biomeBoss.id, x, y, 58, bossFrame, f, flash, 0, biomeBossKinetic)) {
        drawBossOrbitShieldAndAura(ctx, en, now);
        drawEnemyOverlays(ctx, en, now, true);
        return;
      }
      // Fallback procedural biome boss while modular asset loads
      drawFallbackContactShadow(
        ctx,
        x,
        en.homeFloorY,
        Math.max(38, en.w * 1.05),
        bossAltPx,
        en.biomeBoss.accentColor || '#f43f5e',
        en.aiState === 'telegraph'
      );
      drawBiomeBoss(ctx, x, y, f, en.biomeBoss, en.aiState, flash, now, bossEnraged);
      drawBossOrbitShieldAndAura(ctx, en, now);
      drawEnemyOverlays(ctx, en, now, true);
      return;
    }

    const bv: BossVariant = en.bossVariant ?? 'abyssOverlord';
    const fallbackBossId =
      bv === 'forestWolf'
        ? 'forest_wolf_king'
        : bv === 'crystalQueen'
        ? 'crystal_wing_queen'
        : 'final_abyss_watcher';
    const fallbackAccent =
      bv === 'forestWolf' ? '#4ade80' : bv === 'crystalQueen' ? '#f472b6' : '#38bdf8';
    const fallbackBossSeed = hashString(en.id) & 0x3ff;
    const fallbackBossKinetic: ModularKineticOpts = {
      timeMs: now,
      aiState: en.aiState,
      vx: en.vx,
      vy: en.vy,
      grounded: Boolean(en.grounded),
      hurtFlash: en.hurtFlash,
      enragedPhase,
      accentColor: fallbackAccent,
      altitudePx: bossAltPx,
      phaseSeed: fallbackBossSeed,
      aiTimerMs: en.aiTimer,
    };
    if (drawModularBoss(ctx, fallbackBossId, x, y, 58, bossFrame, f, flash, 0, fallbackBossKinetic)) {
      drawBossOrbitShieldAndAura(ctx, en, now);
      drawEnemyOverlays(ctx, en, now, true);
      return;
    }
    // Fallback procedural classic boss contact shadow
    drawFallbackContactShadow(
      ctx,
      x,
      en.homeFloorY,
      Math.max(38, en.w * 1.05),
      bossAltPx,
      fallbackAccent,
      en.aiState === 'telegraph'
    );
    const pulse = BOSS_FALLBACK_PULSE[Math.floor(now / 110) & 7];
    const isTel = en.aiState === 'telegraph';

    if (bv === 'forestWolf') {
      // Horned wolf-eared forest champion + emerald greataxe!
      const fur = flash ? '#ffffff' : '#14532d';
      const armor = flash ? '#ffffff' : '#166534';
      const glow = isTel ? '#f43f5e' : '#4ade80';

      // Flowing vine cloak
      bevelRect(ctx, x - 20, y - 34, 40, 28, flash ? '#ffffff' : '#052e16', INK);
      // Heavy boots
      bevelRect(ctx, x - 14, y - 12, 10, 12, '#1e293b', INK);
      bevelRect(ctx, x + 4, y - 12, 10, 12, '#1e293b', INK);
      // Armored wolf torso + emerald rune core
      bevelRect(ctx, x - 16, y - 36, 32, 26, armor, INK);
      rect(ctx, x - 5, y - 28, 10, 10, glow);
      rect(ctx, x - 3, y - 26, 6, 6, '#ffffff');
      // Wolf head + pointed furry ears + curved ancient antlers/horns!
      bevelRect(ctx, x - 12, y - 50, 24, 16, fur, INK);
      bevelRect(ctx, x - 13, y - 58, 6, 9, fur, INK);
      bevelRect(ctx, x + 7, y - 58, 6, 9, fur, INK);
      // Golden/emerald antlers
      rect(ctx, x - 18, y - 62, 6, 3, '#a3e635');
      rect(ctx, x - 18, y - 66, 3, 6, '#bef264');
      rect(ctx, x + 12, y - 62, 6, 3, '#a3e635');
      rect(ctx, x + 15, y - 66, 3, 6, '#bef264');
      // Glowing wolf eyes
      rect(ctx, x - 7, y - 45, 5, 3, glow);
      rect(ctx, x + 2, y - 45, 5, 3, glow);
      // Towering Emerald Greataxe
      const ax = x + f * 22;
      rect(ctx, ax - 2, y - 54, 4, 44, '#78350f');
      bevelRect(ctx, ax - 9, y - 52, 18, 14, isTel ? '#ffffff' : '#4ade80', INK);
      rect(ctx, ax - 7, y - 50, 14, 4, '#bbf7d0');
    } else if (bv === 'crystalQueen') {
      // Animated translucent rainbow-magenta crystal wings + crown + prism staff!
      const wingFlap = Math.sin(now / 95) * 6;
      const robe = flash ? '#ffffff' : '#581c87';
      const crystal = flash ? '#ffffff' : '#f472b6';

      // Translucent multi-layered rainbow-magenta crystal wings
      ctx.save();
      try {
        ctx.globalAlpha = 0.78;
        bevelRect(ctx, x - 44, y - 48 + Math.round(wingFlap), 28, 18, '#f472b6', '#3b0764');
        bevelRect(ctx, x + 16, y - 48 + Math.round(wingFlap), 28, 18, '#f472b6', '#3b0764');
        bevelRect(ctx, x - 36, y - 32 - Math.round(wingFlap * 0.5), 22, 14, '#c084fc', '#3b0764');
        bevelRect(ctx, x + 14, y - 32 - Math.round(wingFlap * 0.5), 22, 14, '#c084fc', '#3b0764');
        rect(ctx, x - 38, y - 44 + Math.round(wingFlap), 14, 5, '#38bdf8');
        rect(ctx, x + 24, y - 44 + Math.round(wingFlap), 14, 5, '#38bdf8');
      } finally {
        ctx.restore();
      }

      // Royal prism gown
      bevelRect(ctx, x - 16, y - 36 + pulse, 32, 34, robe, INK);
      rect(ctx, x - 6, y - 34 + pulse, 12, 28, '#a855f7');
      rect(ctx, x - 2, y - 32 + pulse, 4, 24, '#f5d0fe');

      // Pale crystal visage + golden crown!
      bevelRect(ctx, x - 11, y - 50 + pulse, 22, 15, flash ? '#ffffff' : '#fdf4ff', INK);
      rect(ctx, x - 7, y - 45 + pulse, 4, 3, '#ec4899');
      rect(ctx, x + 3, y - 45 + pulse, 4, 3, '#ec4899');
      // Crown
      bevelRect(ctx, x - 10, y - 57 + pulse, 20, 7, '#facc15', INK);
      rect(ctx, x - 8, y - 61 + pulse, 3, 5, '#fde047');
      rect(ctx, x - 2, y - 63 + pulse, 4, 7, '#f472b6');
      rect(ctx, x + 5, y - 61 + pulse, 3, 5, '#fde047');

      // Prism Scepter Staff
      const sx = x + f * 20;
      rect(ctx, sx - 1, y - 50 + pulse, 3, 42, '#facc15');
      bevelRect(ctx, sx - 5, y - 58 + pulse, 11, 11, isTel ? '#ffffff' : crystal, INK);
      rect(ctx, sx - 2, y - 55 + pulse, 5, 5, '#38bdf8');
    } else {
      // abyssOverlord: Pale horned hollow mask + flowing void cloak + glowing greatsword!
      const cloak = flash ? '#ffffff' : '#0f172a';
      const trim = flash ? '#ffffff' : '#38bdf8';

      // Flowing void tendrils & royal abyssal cloak
      bevelRect(ctx, x - 20, y - 36, 40, 34, cloak, '#020617');
      rect(ctx, x - 18, y - 8, 8, 8, '#1e1b4b');
      rect(ctx, x - 4, y - 6, 8, 6, '#1e1b4b');
      rect(ctx, x + 10, y - 8, 8, 8, '#1e1b4b');
      // Void rib-plate glow
      rect(ctx, x - 7, y - 28, 14, 3, trim);
      rect(ctx, x - 5, y - 22, 10, 3, trim);
      rect(ctx, x - 3, y - 16, 6, 3, '#a78bfa');

      // Iconic Pale Horned Hollow Mask!
      bevelRect(ctx, x - 13, y - 52, 26, 18, flash ? '#ffffff' : '#f8fafc', INK);
      // Curved pale horns sweeping upward
      bevelRect(ctx, x - 15, y - 64, 6, 13, flash ? '#ffffff' : '#e2e8f0', INK);
      rect(ctx, x - 18, y - 68, 5, 6, '#cbd5e1');
      bevelRect(ctx, x + 9, y - 64, 6, 13, flash ? '#ffffff' : '#e2e8f0', INK);
      rect(ctx, x + 13, y - 68, 5, 6, '#cbd5e1');
      // Hollow abyssal eyes with cyan/crimson core
      rect(ctx, x - 8, y - 46, 5, 6, INK);
      rect(ctx, x + 3, y - 46, 5, 6, INK);
      rect(ctx, x - 6, y - 44, 2, 2, isTel ? '#f43f5e' : '#38bdf8');
      rect(ctx, x + 4, y - 44, 2, 2, isTel ? '#f43f5e' : '#38bdf8');

      // Glowing Void Greatsword
      const sx = x + f * 22;
      const bladeCol = isTel
        ? Math.floor(now / 45) % 2 === 0
          ? '#ffffff'
          : '#f43f5e'
        : '#e0f2fe';
      bevelRect(ctx, sx - 3, y - 58, 6, 36, bladeCol, INK);
      rect(ctx, sx - 7, y - 24, 14, 4, '#a78bfa');
      rect(ctx, sx - 2, y - 20, 4, 8, '#334155');
    }

    drawBossOrbitShieldAndAura(ctx, en, now);
    drawEnemyOverlays(ctx, en, now);
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 4. Distinct Outlined Pixel Art Enemy Projectiles
// ============================================================================
export function drawEnemyProjectile(
  ctx: CanvasRenderingContext2D,
  pr: EnemyProjectile,
  now: number
): void {
  const kind = pr.kind ?? 'orb';
  const x = Math.round(pr.x);
  const y = Math.round(pr.y);
  const warnPulse = 1 + Math.sin(now / 55 + x * 0.05) * 0.14;
  const warnBright = Math.floor(now / 90) % 2 === 0;

  // 1) Delayed Lock-On Prism Spear (Empress of Light / Time-Stop Blade): pulsing aim line while hovering!
  if (pr.delayedLockMs !== undefined) {
    const isHovering = !pr.lockedFired;
    const ang = pr.lockAngle ?? Math.atan2(pr.vy, pr.vx);
    ctx.save();
    try {
      if (isHovering) {
        const aimX = Math.round(x + Math.cos(ang) * 280);
        const aimY = Math.round(y + Math.sin(ang) * 280);
        ctx.globalAlpha = warnBright ? 0.65 : 0.3;
        ctx.strokeStyle = '#09080f';
        ctx.lineWidth = 3;
        ctx.setLineDash(DASH_5_4);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(aimX, aimY);
        ctx.stroke();

        ctx.globalAlpha = warnBright ? 0.78 : 0.38;
        ctx.strokeStyle = pr.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(aimX, aimY);
        ctx.stroke();
        ctx.setLineDash(DASH_EMPTY);
      }
      ctx.globalAlpha = 1;
      ctx.translate(x, y);
      ctx.rotate(ang);
      if (!isHovering) {
        // Crisp crimson danger halo + dark #09080f outer edge for unmistakable hostile silhouette
        ctx.fillStyle = 'rgba(255, 46, 85, 0.36)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 16 * warnPulse, 7.5 * warnPulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#09080f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 14.5, 6.2, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = warnBright ? '#ff2e55' : '#ef4444';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, 14.5, 6.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
        ctx.fillRect(-14, -5, 28, 10);
      }
      // Crisp glowing pixel spear / lance blade
      bevelRect(ctx, -11, -3, 18, 6, pr.color, INK);
      bevelRect(ctx, 5, -4, 9, 8, '#fef08a', INK);
      rect(ctx, -8, -1, 18, 2, '#ffffff');
    } finally {
      ctx.restore();
    }
    return;
  }

  // 2) Decel Hover Minefield: pulsing spiked star-mine!
  if (pr.decelMineMs !== undefined) {
    const armed = (pr.ageMs ?? 0) > pr.decelMineMs * 0.45;
    const blink = Math.floor(now / (armed ? 48 : 110)) % 2 === 0;
    const r = pr.radius ?? 6;
    ctx.save();
    try {
      ctx.strokeStyle = blink ? '#fef08a' : '#f43f5e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
    // 4 pixel mine spikes
    rect(ctx, x - r - 4, y - 1, (r + 4) * 2, 2, blink ? '#ffffff' : pr.color);
    rect(ctx, x - 1, y - r - 4, 2, (r + 4) * 2, blink ? '#ffffff' : pr.color);
    bevelRect(ctx, x - r, y - r, r * 2, r * 2, blink ? '#fef08a' : pr.color, INK);
    rect(ctx, x - 2, y - 2, 4, 4, '#ffffff');
    return;
  }

  // 3) 90° Right-Angle Glitch Turn Bolt: crisp neon cyber diamond with crimson danger halo!
  if (pr.turnAtMs !== undefined) {
    const r = (pr.radius ?? 6) + 1;
    const haloR = (r + 3) * warnPulse;
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.rotate(Math.PI * 0.25);
      // Universal crimson danger halo + dark #09080f backing edge
      ctx.fillStyle = 'rgba(255, 46, 85, 0.34)';
      ctx.fillRect(-haloR, -haloR, haloR * 2, haloR * 2);
      const ir = Math.round(r);
      const outerOff = ir + 3;
      const outerSpan = outerOff * 2;
      ctx.fillStyle = '#09080f';
      ctx.fillRect(-outerOff, -outerOff, outerSpan, 3);
      ctx.fillRect(-outerOff, outerOff - 3, outerSpan, 3);
      ctx.fillRect(-outerOff, -outerOff + 3, 3, outerSpan - 6);
      ctx.fillRect(outerOff - 3, -outerOff + 3, 3, outerSpan - 6);
      const innerOff = ir + 2;
      const innerSpan = innerOff * 2;
      ctx.fillStyle = warnBright ? '#ff2e55' : '#ef4444';
      ctx.fillRect(-innerOff, -innerOff, innerSpan, 1);
      ctx.fillRect(-innerOff, innerOff - 1, innerSpan, 1);
      ctx.fillRect(-innerOff, -innerOff + 1, 1, innerSpan - 2);
      ctx.fillRect(innerOff - 1, -innerOff + 1, 1, innerSpan - 2);
      bevelRect(ctx, -r, -r, r * 2, r * 2, pr.turned ? '#fef08a' : pr.color, INK);
      rect(ctx, -2, -2, 4, 4, '#ffffff');
    } finally {
      ctx.restore();
    }
    if (!pr.turned && (pr.ageMs ?? 0) > pr.turnAtMs * 0.65) {
      rect(ctx, x - r - 3, y - 1, (r + 3) * 2, 2, '#ffffff');
    }
    return;
  }

  if (kind === 'bolt') {
    const ang = Math.atan2(pr.vy, pr.vx);
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.rotate(ang);
      // Universal Enemy Projectile Red Danger Warning Halo (红光示警)!
      ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14 * warnPulse, 7.5 * warnPulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = warnBright ? '#ff3b5c' : '#ef4444';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12.5, 6.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Faint speed streak behind bolt
      ctx.fillStyle = 'rgba(251, 113, 133, 0.48)';
      ctx.fillRect(-16, -1, 10, 2);
      // Fletching + shaft + glowing arrowhead
      rect(ctx, -9, -3, 4, 6, '#475569');
      bevelRect(ctx, -6, -2, 12, 4, '#cbd5e1', INK);
      bevelRect(ctx, 4, -3, 7, 6, pr.color, INK);
      rect(ctx, 7, -1, 3, 2, '#ffffff');
    } finally {
      ctx.restore();
    }
    return;
  }

  if (kind === 'bomb') {
    const blink = Math.floor(now / 65) % 2 === 0;
    // Universal Red Danger Warning Ring around enemy bomb!
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.beginPath();
      ctx.arc(x, y, 12.5 * warnPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = blink ? '#ff3b5c' : '#ef4444';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x, y, 10.5 * warnPulse, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
    // Round dark-iron bomb with pixel outline + specular + sparking fuse!
    bevelRect(ctx, x - 5, y - 5, 11, 11, blink ? '#334155' : '#1e293b', INK);
    rect(ctx, x - 3, y - 3, 3, 2, '#94a3b8');
    rect(ctx, x - 1, y - 7, 3, 2, '#78350f');
    // Sparking fuse!
    const sparkCol = blink ? '#fef08a' : '#f97316';
    rect(ctx, x, y - 10, 2, 3, '#d97706');
    rect(ctx, x - 2, y - 12, 5, 3, sparkCol);
    rect(ctx, x, y - 13, 2, 2, '#ffffff');
    return;
  }

  if (kind === 'venom') {
    // Dripping toxic acid drop with red danger warning ring!
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
      ctx.beginPath();
      ctx.arc(x, y, 11 * warnPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = warnBright ? '#ff3b5c' : '#ef4444';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 9.2, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
    bevelRect(ctx, x - 4, y - 4, 9, 9, pr.color, '#052e16');
    rect(ctx, x - 2, y - 2, 3, 3, '#ecfccb');
    // Trailing drip opposite velocity
    const tx = Math.round(x - pr.vx * 1.4);
    const ty = Math.round(y - pr.vy * 1.4);
    rect(ctx, tx - 1, ty - 1, 3, 3, pr.color);
    return;
  }

  if (kind === 'wave') {
    // Rising jagged crystal / emerald / void ground shockwave with crimson warning glow!
    const dir = pr.vx >= 0 ? 1 : -1;
    const pulseH = 14 + Math.round(Math.sin(now / 45) * 3);
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.fillRect(x - 13, y - pulseH + 1, 26, pulseH + 7);
      const wx0 = x - 12;
      const wy0 = y - pulseH + 1;
      const ww = 24;
      const wh = pulseH + 7;
      ctx.fillStyle = warnBright ? '#ff3b5c' : '#ef4444';
      ctx.fillRect(wx0, wy0, ww, 2);
      ctx.fillRect(wx0, wy0 + wh - 2, ww, 2);
      ctx.fillRect(wx0, wy0 + 2, 2, wh - 4);
      ctx.fillRect(wx0 + ww - 2, wy0 + 2, 2, wh - 4);
    } finally {
      ctx.restore();
    }

    bevelRect(ctx, x - 7, y - pulseH + 6, 14, pulseH, pr.color, INK);
    bevelRect(ctx, x + dir * 2 - 4, y - pulseH, 8, pulseH + 6, pr.color, INK);
    rect(ctx, x + dir * 2 - 2, y - pulseH + 2, 4, pulseH - 2, '#ffffff');
    // Ground sparks
    rect(ctx, x - dir * 8, y + 3, 4, 3, pr.color);
    return;
  }

  // Default: glowing arcane / spore orb with crisp crimson danger halo & warning ring!
  const r = pr.radius ?? 5;
  ctx.save();
  try {
    // Outer soft red danger glow
    ctx.fillStyle = 'rgba(239, 68, 68, 0.36)';
    ctx.beginPath();
    ctx.arc(x, y, (r + 5.5) * warnPulse, 0, Math.PI * 2);
    ctx.fill();
    // Crisp crimson warning outline ring
    ctx.strokeStyle = warnBright ? '#ff3b5c' : '#ef4444';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y, r + 3.6, 0, Math.PI * 2);
    ctx.stroke();
    // Dark inner contrast ring so bright cores still pop cleanly
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, r + 1.5, 0, Math.PI * 2);
    ctx.stroke();
  } finally {
    ctx.restore();
  }

  bevelRect(ctx, x - r, y - r, r * 2, r * 2, pr.color, INK);
  rect(ctx, x - Math.max(1, Math.floor(r * 0.5)), y - Math.max(1, Math.floor(r * 0.5)), Math.max(2, r), Math.max(2, r), '#ffffff');
}
