import type { BiomeDef, DungeonStage } from './dungeonBiomes';
import type { BiomeTrap, SafeZoneRect } from './dungeonTraps';
import { filterTrapsSafe, isHazardSafeFromZones } from './dungeonTraps';

// ============================================================================
// Public Interfaces & Combinatorial Variant Pool Metadata
// ============================================================================

export type LayoutRoomKind =
  | 'start'
  | 'combat'
  | 'elite'
  | 'treasure'
  | 'event'
  | 'portal'
  | 'boss';

export interface LayoutPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
  oneWay?: boolean;
  bounce?: boolean;
}

export interface LayoutSpike {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutChestSlot {
  x: number;
  y: number;
}

export interface LayoutEnemyPerch {
  x: number;
  y: number;
  minX: number;
  maxX: number;
}

export interface RoomLayoutInput {
  roomId: string;
  kind: LayoutRoomKind;
  width: number;
  height: number;
  floorY: number;
  stage: DungeonStage;
  biome: BiomeDef;
  hasLeft: boolean;
  hasRight: boolean;
  hasUp: boolean;
  hasDown: boolean;
  shafts: Array<{ minX: number; maxX: number }>;
  protectedPoints?: Array<{ x: number; y: number; padX?: number; padY?: number }>;
  rng: {
    next: () => number;
    int: (min: number, max: number) => number;
    pick: <T>(arr: readonly T[]) => T;
  };
}

export interface RoomLayoutOutput {
  archetypeName: string;
  platforms: LayoutPlatform[];
  spikes: LayoutSpike[];
  traps: BiomeTrap[];
  chestSlots: LayoutChestSlot[];
  enemyPerches: LayoutEnemyPerch[];
}

export const COMBAT_ARCHETYPE_NAMES = [
  'hangingBridges',
  'spiralBellTower',
  'sunkenColiseum',
  'zigzagAscent',
  'floatingArchipelago',
  'cathedralPillars',
  'splitLevelBunker',
  'waterfallTerraces',
  'clockworkGallery',
  'mirrorBalconies',
  'chandelierVault',
  'minecartShafts',
  'amphitheaterBowl',
  'labyrinthShelves',
  'skywalkAtrium',
  'pendulumHall',
  'crusherCorridor',
  'geyserCavern',
  'prismSanctuary',
  'overpassViaduct',
  'steppedPyramid',
  'twinChasmBridges',
  'cagedArena',
  'rooftopParapet',
] as const;

export type CombatArchetypeName = (typeof COMBAT_ARCHETYPE_NAMES)[number];

const BOSS_FORMATION_NAMES = [
  'twinBalconies',
  'highTrinity',
  'steppedAmphitheater',
  'chandelierPerches',
  'wideCatwalk',
  'cornerSniperTowers',
  'lowDodgeRails',
  'crownVault',
  'twinColonnade',
  'pyramidSummit',
  'splitWings',
  'diamondConstellation',
  'crescentArch',
  'royalGallery',
  'duelistsBridge',
  'citadelBattlements',
] as const;

const PORTAL_FORMATION_NAMES = [
  'guardianBridges',
  'terracedShrine',
  'pendulumGauntletApproach',
  'twinTowers',
  'viaductSanctum',
  'floatingStepsSanctuary',
  'cathedralNave',
  'starlightAmphitheater',
  'clockworkThreshold',
  'hangingCloister',
  'prismWaygate',
  'spiralObservatory',
  'overpassWaygate',
  'archipelagoApproach',
  'royalBalconyHall',
  'rampartGatehouse',
] as const;

const TREASURE_FORMATION_NAMES = [
  'grandVaultDais',
  'twinTreasuryBalconies',
  'hangingRelicGallery',
  'steppedAltarChamber',
  'floatingRelicIsles',
  'cathedralReliquary',
  'skywalkTreasury',
  'amphitheaterVault',
  'pyramidRelicShrine',
  'chandelierTreasury',
  'cloisterAlcoves',
  'citadelVaultRoom',
] as const;

const EVENT_FORMATION_NAMES = [
  'ceremonialFlanks',
  'gardenTerraces',
  'sanctumBalconies',
  'lanternGallery',
  'cloisterArches',
  'floatingShrineSteps',
  'belltowerCourtyard',
  'amphitheaterShrine',
  'pavilionCanopy',
  'bridgeOverlook',
  'tierShelvesParlor',
  'rooftopSanctuary',
] as const;

const START_FORMATION_NAMES = [
  'campLookoutWings',
  'ruinsTerraceCamp',
  'hangingLanternEntry',
  'watchtowerFoyer',
  'steppedCourtyard',
  'archipelagoLanding',
  'cloisterVestibule',
  'skywalkBasecamp',
  'twinBalconyCamp',
  'viaductEntryHall',
  'pyramidFoyer',
  'rampartOutpost',
] as const;

/**
 * Combinatorial variety dimensions:
 * - Combat / Elite: 24 archetypes × 2 mirrors × 4 elevation profiles × 4 sub-structures × 4 trap packs = 3,072 each
 * - Boss:           16 formations × 2 mirrors × 4 elevation profiles × 2 flank accents = 256
 * - Portal:         16 formations × 2 mirrors × 4 elevation profiles × 2 approach variants = 256
 * - Treasure:       12 formations × 2 mirrors × 4 elevation profiles × 2 dais variants = 192
 * - Event:          12 formations × 2 mirrors × 4 elevation profiles × 2 gallery variants = 192
 * - Start:          12 formations × 4 elevation profiles × 4 east-wing accents = 192
 */
export const LAYOUT_VARIANT_COUNT: Record<LayoutRoomKind, number> & { total: number } = {
  combat: COMBAT_ARCHETYPE_NAMES.length * 2 * 4 * 4 * 4,
  elite: COMBAT_ARCHETYPE_NAMES.length * 2 * 4 * 4 * 4,
  boss: BOSS_FORMATION_NAMES.length * 2 * 4 * 2,
  portal: PORTAL_FORMATION_NAMES.length * 2 * 4 * 2,
  treasure: TREASURE_FORMATION_NAMES.length * 2 * 4 * 2,
  event: EVENT_FORMATION_NAMES.length * 2 * 4 * 2,
  start: START_FORMATION_NAMES.length * 4 * 4,
  total:
    COMBAT_ARCHETYPE_NAMES.length * 2 * 4 * 4 * 4 * 2 +
    BOSS_FORMATION_NAMES.length * 2 * 4 * 2 +
    PORTAL_FORMATION_NAMES.length * 2 * 4 * 2 +
    TREASURE_FORMATION_NAMES.length * 2 * 4 * 2 +
    EVENT_FORMATION_NAMES.length * 2 * 4 * 2 +
    START_FORMATION_NAMES.length * 4 * 4,
};

// ============================================================================
// Internal Coordinate, Profile & Builder Helpers
// ============================================================================

const WALL_MARGIN = 36;
const TOP_CEILING_CLEARANCE = 104;
const MIN_FLOOR_CLEARANCE = 54;
const SHAFT_BOUNCE_BUFFER = 88;
const SHAFT_SOLID_BUFFER = 30;

interface ElevationProfile {
  name: 'grounded' | 'balanced' | 'lofty' | 'dramatic';
  /** Vertical delta per tier (strictly <= 76px so single-jump 82px always clears!) */
  step: number;
  /** Initial lift off floorY for tier 1 (step + lift <= 80px) */
  baseLift: number;
}

const ELEVATION_PROFILES: readonly ElevationProfile[] = [
  { name: 'grounded', step: 64, baseLift: 0 },
  { name: 'balanced', step: 68, baseLift: 4 },
  { name: 'lofty', step: 72, baseLift: 6 },
  { name: 'dramatic', step: 75, baseLift: 4 },
] as const;

type SubStructureKind = 'none' | 'chandelierPerches' | 'flankBunkers' | 'steppingSpurs';
const SUB_STRUCTURES: readonly SubStructureKind[] = [
  'none',
  'chandelierPerches',
  'flankBunkers',
  'steppingSpurs',
] as const;

type TrapPackKind = 'signature' | 'aerialPendulum' | 'elementalVents' | 'tacticalGauntlet';
const TRAP_PACKS: readonly TrapPackKind[] = [
  'signature',
  'aerialPendulum',
  'elementalVents',
  'tacticalGauntlet',
] as const;

interface BuildCtx {
  input: RoomLayoutInput;
  profile: ElevationProfile;
  innerL: number;
  innerR: number;
  span: number;
  platforms: LayoutPlatform[];
  spikes: LayoutSpike[];
  traps: BiomeTrap[];
  chestSlots: LayoutChestSlot[];
  trapSeq: number;
  /** Convert normalized [0..1] horizontal position into world X */
  fx: (f: number) => number;
  /** Convert normalized [0..1] width fraction into world width */
  fw: (f: number) => number;
  /** Compute world Y for tier >= 1 (tier 1 <= 80px above floor; step <= 75px) */
  ty: (tier: number) => number;
  /** Add a one-way ledge defined by fractional [f0..f1] at `tier` */
  ledge: (f0: number, f1: number, tier: number, opts?: { h?: number; bounce?: boolean; solid?: boolean }) => LayoutPlatform;
  /** Add a solid architectural deck or column */
  solid: (x: number, y: number, w: number, h: number) => LayoutPlatform;
  /** Add a solid floor-anchored stepped terrain terrace flush with floorY (height 44..74px, effortless single-jump) */
  floorTerrace: (f0: number, f1: number, heightPx: number) => LayoutPlatform;
  /** Add a solid ceiling-anchored masonry arch/buttress hanging cleanly from y=26 (drop 48..128px) */
  ceilingVault: (f0: number, f1: number, dropPx: number) => LayoutPlatform;
  /** Add a 2-tier or 3-tier sculpted solid hillside/ziggurat resting cleanly on floorY; returns top plinth */
  steppedHill: (f0: number, f1: number, peakH: number) => LayoutPlatform;
  /** Add a floor spike strip at fractional [f0..f1] */
  floorSpike: (f0: number, f1: number) => void;
  /** Add a pendulum anchored near ceiling at normalized X `f` */
  pendulum: (f: number, armFrac: number, opts?: { maxAngle?: number; speed?: number; phase?: number; ballRadius?: number; pivotY?: number }) => void;
  /** Add a floor/ceiling flame vent at normalized X `f` */
  flameVent: (f: number, opts?: { width?: number; jetHeight?: number; dir?: 'up' | 'down'; y?: number; periodMs?: number; activeMs?: number; phaseMs?: number }) => void;
  /** Add a timed laser gate */
  laserGate: (f1: number, y1: number, f2: number, y2: number, opts?: { periodMs?: number; activeMs?: number; phaseMs?: number }) => void;
  /** Add a vertical crusher block */
  crusher: (f: number, opts?: { w?: number; h?: number; topY?: number; bottomY?: number; periodMs?: number; phaseMs?: number }) => void;
  /** Register an elevated or floor chest candidate slot */
  chestAt: (x: number, y: number) => void;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function sanitizeRoomDimensions(input: RoomLayoutInput): RoomLayoutInput {
  const safeWidth = Number.isFinite(input.width) && input.width > 0 ? input.width : 1280;
  const safeHeight = Number.isFinite(input.height) && input.height > 0 ? input.height : 640;
  const minFloorY = TOP_CEILING_CLEARANCE + MIN_FLOOR_CLEARANCE + 24;
  const safeFloorY =
    Number.isFinite(input.floorY) && input.floorY >= minFloorY
      ? input.floorY
      : Math.max(minFloorY, safeHeight - 60);
  if (
    safeWidth === input.width &&
    safeHeight === input.height &&
    safeFloorY === input.floorY
  ) {
    return input;
  }
  return {
    ...input,
    width: safeWidth,
    height: safeHeight,
    floorY: safeFloorY,
  };
}

function rangesOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && a1 > b0;
}

function createBuildCtx(input: RoomLayoutInput, profile: ElevationProfile): BuildCtx {
  const innerL = WALL_MARGIN;
  const innerR = input.width - WALL_MARGIN;
  const span = Math.max(400, innerR - innerL);
  const stageScale = input.stage === 1 ? 0.9 : input.stage === 2 ? 1.0 : 1.12;

  const ctx: BuildCtx = {
    input,
    profile,
    innerL,
    innerR,
    span,
    platforms: [],
    spikes: [],
    traps: [],
    chestSlots: [],
    trapSeq: 0,
    fx(f: number): number {
      return Math.round(innerL + clamp(f, 0, 1) * span);
    },
    fw(f: number): number {
      return Math.max(48, Math.round(f * span));
    },
    ty(tier: number): number {
      const raw = input.floorY - (profile.baseLift + tier * profile.step);
      return Math.round(clamp(raw, TOP_CEILING_CLEARANCE, input.floorY - MIN_FLOOR_CLEARANCE));
    },
    ledge(f0, f1, tier, opts) {
      const x0 = ctx.fx(Math.min(f0, f1));
      const x1 = ctx.fx(Math.max(f0, f1));
      const w = Math.max(58, x1 - x0);
      const y = ctx.ty(tier);
      const p: LayoutPlatform = {
        x: x0,
        y,
        w,
        h: opts?.h ?? (opts?.solid ? 22 : 14),
        oneWay: opts?.solid ? false : true,
        ...(opts?.bounce ? { bounce: true } : {}),
      };
      ctx.platforms.push(p);
      return p;
    },
    solid(x, y, w, h) {
      const p: LayoutPlatform = {
        x: Math.round(x),
        y: Math.round(y),
        w: Math.max(24, Math.round(w)),
        h: Math.max(16, Math.round(h)),
        oneWay: false,
      };
      ctx.platforms.push(p);
      return p;
    },
    floorTerrace(f0, f1, heightPx) {
      const x0 = ctx.fx(Math.min(f0, f1));
      const x1 = ctx.fx(Math.max(f0, f1));
      const w = Math.max(60, x1 - x0);
      const h = Math.round(clamp(heightPx, 44, 74));
      const y = Math.round(input.floorY - h);
      return ctx.solid(x0, y, w, h);
    },
    ceilingVault(f0, f1, dropPx) {
      const x0 = ctx.fx(Math.min(f0, f1));
      const x1 = ctx.fx(Math.max(f0, f1));
      const w = Math.max(56, x1 - x0);
      const h = Math.round(clamp(dropPx, 48, 128));
      return ctx.solid(x0, 26, w, h);
    },
    steppedHill(f0, f1, peakH) {
      const x0 = ctx.fx(Math.min(f0, f1));
      const x1 = ctx.fx(Math.max(f0, f1));
      const totalW = Math.max(168, x1 - x0);
      const peak = Math.round(clamp(peakH, 76, 110));

      if (peak >= 100 && totalW >= 260) {
        // 3-tier sculpted hillside / ziggurat (outer 44px -> mid ~74px -> inner crown 100..110px)
        const h1 = 44;
        const h2 = Math.round(clamp(peak * 0.7, 70, 78));
        const h3 = peak;
        const step1 = Math.max(40, Math.round(totalW * 0.16));
        const step2 = Math.max(40, Math.round(totalW * 0.16));
        const midW = Math.max(120, totalW - step1 * 2);
        const crownW = Math.max(68, midW - step2 * 2);
        const midX = Math.round(x0 + (totalW - midW) * 0.5);
        const crownX = Math.round(x0 + (totalW - crownW) * 0.5);

        ctx.solid(x0, input.floorY - h1, totalW, h1);
        ctx.solid(midX, input.floorY - h2, midW, h2);
        return ctx.solid(crownX, input.floorY - h3, crownW, h3);
      }

      // 2-tier sculpted hillside (outer low step 44..56px + inner high plinth 76..104px)
      const h1 = Math.round(clamp(peak * 0.5, 44, 56));
      const h2 = peak;
      const inset = Math.max(40, Math.round(totalW * 0.22));
      const peakW = Math.max(68, totalW - inset * 2);
      const peakX = Math.round(x0 + (totalW - peakW) * 0.5);

      ctx.solid(x0, input.floorY - h1, totalW, h1);
      return ctx.solid(peakX, input.floorY - h2, peakW, h2);
    },
    floorSpike(f0, f1) {
      const x0 = ctx.fx(Math.min(f0, f1));
      const x1 = ctx.fx(Math.max(f0, f1));
      const w = Math.max(44, x1 - x0);
      ctx.spikes.push({
        x: x0,
        y: input.floorY - 12,
        w,
        h: 12,
      });
    },
    pendulum(f, armFrac, opts) {
      const pivotY = opts?.pivotY ?? 30;
      const maxArm = Math.max(110, input.floorY - pivotY - 72);
      const armLength = Math.round(clamp(armFrac * (input.floorY - pivotY), 108, maxArm));
      ctx.traps.push({
        id: `${input.roomId}_pend_${++ctx.trapSeq}`,
        kind: 'pendulum',
        pivotX: ctx.fx(f),
        pivotY,
        armLength,
        maxAngle: opts?.maxAngle ?? (input.stage === 1 ? 0.62 : 0.74),
        speed: Number(((opts?.speed ?? 1.55) * stageScale).toFixed(2)),
        phase: opts?.phase ?? Number((ctx.trapSeq * 1.45).toFixed(2)),
        ballRadius: opts?.ballRadius ?? (input.stage === 3 ? 21 : 18),
      });
    },
    flameVent(f, opts) {
      const width = opts?.width ?? 42;
      const dir = opts?.dir ?? 'up';
      const y = opts?.y ?? (dir === 'up' ? input.floorY : 26);
      const periodMs = opts?.periodMs ?? (input.stage === 1 ? 3000 : input.stage === 2 ? 2700 : 2400);
      const activeMs = opts?.activeMs ?? Math.round(periodMs * (input.stage === 1 ? 0.36 : 0.42));
      ctx.traps.push({
        id: `${input.roomId}_vent_${++ctx.trapSeq}`,
        kind: 'flameVent',
        x: Math.round(ctx.fx(f) - width * 0.5),
        y: Math.round(y),
        width,
        jetHeight: opts?.jetHeight ?? (input.stage === 1 ? 116 : 136),
        dir,
        periodMs,
        activeMs,
        phaseMs: opts?.phaseMs ?? (ctx.trapSeq * 650) % periodMs,
      });
    },
    laserGate(f1, y1, f2, y2, opts) {
      const periodMs = opts?.periodMs ?? (input.stage === 1 ? 3200 : input.stage === 2 ? 2800 : 2500);
      const activeMs = opts?.activeMs ?? Math.round(periodMs * 0.42);
      ctx.traps.push({
        id: `${input.roomId}_laser_${++ctx.trapSeq}`,
        kind: 'laserGate',
        x1: ctx.fx(f1),
        y1: Math.round(clamp(y1, 34, input.floorY - 12)),
        x2: ctx.fx(f2),
        y2: Math.round(clamp(y2, 34, input.floorY - 12)),
        periodMs,
        activeMs,
        phaseMs: opts?.phaseMs ?? (ctx.trapSeq * 720) % periodMs,
      });
    },
    crusher(f, opts) {
      const w = opts?.w ?? 52;
      const h = opts?.h ?? 40;
      const surfaceY = opts?.bottomY ?? input.floorY;
      const bottomY = Math.round(surfaceY - h - 7);
      const rawTopY = opts?.topY ?? Math.round(clamp(surfaceY - 210, 64, surfaceY - 132));
      if (bottomY - rawTopY < 48) return;
      const topY = Math.round(rawTopY);
      const periodMs = opts?.periodMs ?? (input.stage === 1 ? 3000 : input.stage === 2 ? 2650 : 2350);
      ctx.traps.push({
        id: `${input.roomId}_crush_${++ctx.trapSeq}`,
        kind: 'crusher',
        x: Math.round(ctx.fx(f) - w * 0.5),
        topY,
        bottomY,
        w,
        h,
        periodMs,
        phaseMs: opts?.phaseMs ?? (ctx.trapSeq * 800) % periodMs,
      });
    },
    chestAt(x, y) {
      ctx.chestSlots.push({ x: Math.round(x), y: Math.round(y) });
    },
  };

  return ctx;
}

function chestOn(ctx: BuildCtx, p: LayoutPlatform): void {
  ctx.chestAt(p.x + p.w * 0.5, p.y);
}

// ============================================================================
// 24 Distinct Architectural Archetypes (Combat & Elite Rooms)
// ============================================================================

type CombatBuilderFn = (ctx: BuildCtx) => void;

const COMBAT_ARCHETYPES: Record<CombatArchetypeName, CombatBuilderFn> = {
  // 1. Hanging aqueducts with overhead stone buttresses, floor piers & suspension timber walkways
  hangingBridges(ctx) {
    // Vaulted aqueduct ceiling arches & flanking floor stone piers
    ctx.ceilingVault(0.15, 0.27, 98);
    ctx.ceilingVault(0.45, 0.55, 62);
    ctx.ceilingVault(0.73, 0.85, 98);
    const pierL = ctx.floorTerrace(0.14, 0.28, 56);
    const pierR = ctx.floorTerrace(0.72, 0.86, 56);

    // Sweeping timber walkways bridging between the solid aqueduct piers
    const mid = ctx.ledge(0.27, 0.73, 2.0);
    const b3L = ctx.ledge(0.12, 0.38, 3.1);
    const b3R = ctx.ledge(0.62, 0.88, 3.1);
    const sky = ctx.ledge(0.36, 0.64, 4.1);

    chestOn(ctx, sky);
    chestOn(ctx, mid);
    chestOn(ctx, b3L);
    chestOn(ctx, pierR);
    void pierL;
    void b3R;

    ctx.pendulum(0.40, 0.44, { phase: 0.2 });
    ctx.pendulum(0.60, 0.44, { phase: 2.1 });
    ctx.flameVent(0.50, { jetHeight: 118 });
  },

  // 2. Central belfry tower rising from a stepped stone pedestal under vaulted eaves
  spiralBellTower(ctx) {
    // Vaulted belfry eaves & sculpted central stone bell-tower base
    ctx.ceilingVault(0.14, 0.27, 108);
    ctx.ceilingVault(0.73, 0.86, 108);
    const basePlinth = ctx.steppedHill(0.36, 0.64, 94);

    // Ascending bell-tower core above the solid stone pedestal
    ctx.ledge(0.37, 0.51, 2.2);
    ctx.ledge(0.49, 0.63, 3.2);
    const crown = ctx.ledge(0.38, 0.62, 4.3);

    // Flanking bell-ringer wing balconies
    ctx.ledge(0.08, 0.22, 1.1);
    const wingL = ctx.ledge(0.13, 0.30, 2.2);
    ctx.ledge(0.08, 0.24, 3.3);

    ctx.ledge(0.78, 0.92, 1.1);
    const wingR = ctx.ledge(0.70, 0.87, 2.2);
    ctx.ledge(0.76, 0.92, 3.3);

    chestOn(ctx, crown);
    chestOn(ctx, basePlinth);
    chestOn(ctx, wingL);
    chestOn(ctx, wingR);

    ctx.pendulum(0.31, 0.50, { phase: 0.4 });
    ctx.pendulum(0.69, 0.50, { phase: 2.5 });
    ctx.flameVent(0.32, { jetHeight: 122 });
    ctx.flameVent(0.68, { jetHeight: 122 });
  },

  // 3. Sunken coliseum with solid flanking spectator plinths, ceiling arches & pit bridge
  sunkenColiseum(ctx) {
    // Framing coliseum ceiling arches & solid raised flanking stone plinths
    ctx.ceilingVault(0.14, 0.29, 92);
    ctx.ceilingVault(0.71, 0.86, 92);
    const deckL = ctx.floorTerrace(0.13, 0.32, 66);
    const deckR = ctx.floorTerrace(0.68, 0.87, 66);

    // Upper spectator tiers overlooking the sunken pit
    const specL = ctx.ledge(0.09, 0.26, 2.1);
    const specR = ctx.ledge(0.74, 0.91, 2.1);
    ctx.ledge(0.15, 0.31, 3.2);
    ctx.ledge(0.69, 0.85, 3.2);

    // Central suspended combat bridge + imperial laurel box
    const pitBridge = ctx.ledge(0.36, 0.64, 1.9);
    const laurel = ctx.ledge(0.41, 0.59, 3.1);

    chestOn(ctx, laurel);
    chestOn(ctx, pitBridge);
    chestOn(ctx, specL);
    chestOn(ctx, deckR);
    void deckL;
    void specR;

    ctx.flameVent(0.42, { jetHeight: 114 });
    ctx.flameVent(0.58, { jetHeight: 114, phaseMs: 1200 });
    ctx.pendulum(0.50, 0.38, { maxAngle: 0.72 });
    ctx.floorSpike(0.46, 0.54);
  },

  // 4. Hollow Knight Terraced Cliffside & Ravine Bridge (replaces old cookie-cutter zig-zag!)
  zigzagAscent(ctx) {
    // Hanging cavern ceiling stalactites / rock arches
    ctx.ceilingVault(0.25, 0.37, 112);
    ctx.ceilingVault(0.61, 0.74, 86);

    // Sculpted solid west rock cliffside + east ravine crag outcrop
    const westCliff = ctx.steppedHill(0.13, 0.38, 96);
    const eastCrag = ctx.floorTerrace(0.66, 0.86, 62);

    // Diagonal ravine rope-bridges & overhanging cavern shelves
    const ravineLow = ctx.ledge(0.38, 0.54, 1.6);
    const ravineBridge = ctx.ledge(0.46, 0.66, 2.6);
    const westOverlook = ctx.ledge(0.14, 0.34, 3.2);
    const eastRidge = ctx.ledge(0.67, 0.87, 2.9);
    const canopySpan = ctx.ledge(0.37, 0.60, 3.9);

    chestOn(ctx, canopySpan);
    chestOn(ctx, westCliff);
    chestOn(ctx, ravineBridge);
    chestOn(ctx, eastCrag);
    void ravineLow;
    void westOverlook;
    void eastRidge;

    ctx.laserGate(0.43, ctx.ty(2.6), 0.43, ctx.input.floorY - 10);
    ctx.laserGate(0.64, ctx.ty(1.4), 0.64, ctx.ty(2.9), { phaseMs: 1150 });
    ctx.flameVent(0.56, { jetHeight: 128 });
  },

  // 5. Cavern outcrops anchoring asymmetric floating stone islands across 4 elevation bands
  floatingArchipelago(ctx) {
    // Natural solid rock outcrops + asymmetric cavern ceiling overhangs
    ctx.ceilingVault(0.34, 0.46, 98);
    ctx.ceilingVault(0.74, 0.86, 76);
    const rockL = ctx.floorTerrace(0.15, 0.30, 52);
    const rockR = ctx.floorTerrace(0.57, 0.72, 66);

    const isle2 = ctx.ledge(0.26, 0.39, 1.9);
    const isle4 = ctx.ledge(0.53, 0.66, 2.3);
    ctx.ledge(0.75, 0.88, 1.8);

    const high1 = ctx.ledge(0.14, 0.28, 3.0);
    const high2 = ctx.ledge(0.43, 0.57, 3.3);
    const high3 = ctx.ledge(0.69, 0.82, 3.4);
    const apex = ctx.ledge(0.29, 0.43, 4.1);

    chestOn(ctx, apex);
    chestOn(ctx, high2);
    chestOn(ctx, rockR);
    chestOn(ctx, isle4);
    void rockL;
    void isle2;
    void high1;
    void high3;

    ctx.pendulum(0.40, 0.46, { phase: 0.1 });
    ctx.pendulum(0.67, 0.44, { phase: 1.9 });
    ctx.flameVent(0.42, { jetHeight: 122 });
  },

  // 6. Grand cathedral nave with vaulted ceiling arches, hanging nave columns & choir balconies
  cathedralPillars(ctx) {
    // Soaring cathedral ceiling vaults + outer aisle stone plinths
    ctx.ceilingVault(0.14, 0.28, 108);
    ctx.ceilingVault(0.44, 0.56, 80);
    ctx.ceilingVault(0.72, 0.86, 108);
    const aisleL = ctx.floorTerrace(0.13, 0.26, 56);
    const aisleR = ctx.floorTerrace(0.74, 0.87, 56);

    // Tall hanging stone nave columns with clean 128px archway headroom underneath
    const colTop = 76;
    const colBottom = ctx.input.floorY - 128;
    const colH = Math.max(80, colBottom - colTop);
    ctx.solid(ctx.fx(0.31) - 20, colTop, 40, colH);
    ctx.solid(ctx.fx(0.69) - 20, colTop, 40, colH);

    // Choir balconies & high vaulted clerestory catwalk
    const bayMid = ctx.ledge(0.38, 0.62, 1.3);
    const archL = ctx.ledge(0.12, 0.27, 2.3);
    const archC = ctx.ledge(0.36, 0.64, 2.5);
    const archR = ctx.ledge(0.73, 0.88, 2.3);
    const gallery = ctx.ledge(0.34, 0.66, 3.6);

    chestOn(ctx, gallery);
    chestOn(ctx, archC);
    chestOn(ctx, aisleL);
    chestOn(ctx, aisleR);
    void bayMid;
    void archL;
    void archR;

    ctx.pendulum(0.50, 0.44, { maxAngle: 0.64 });
    ctx.laserGate(0.31, colBottom, 0.31, ctx.input.floorY - 8);
    ctx.laserGate(0.69, colBottom, 0.69, ctx.input.floorY - 8, { phaseMs: 1300 });
  },

  // 7. Solid two-tier fortified bunker with mezzanine deck, underpass tunnel & ceiling lintels
  splitLevelBunker(ctx) {
    // Heavy overhead bunker ceiling lintels + low central underpass cover plinth
    ctx.ceilingVault(0.14, 0.30, 76);
    ctx.ceilingVault(0.70, 0.86, 76);
    const bunkerCover = ctx.floorTerrace(0.43, 0.57, 48);

    const slabY = ctx.input.floorY - 148; // Generous 148px tunnel height below!
    // Three armored slab sections leaving wide >=115px drop-through shafts
    ctx.solid(ctx.fx(0.14), slabY, ctx.fw(0.18), 26);
    ctx.solid(ctx.fx(0.42), slabY, ctx.fw(0.16), 26);
    ctx.solid(ctx.fx(0.68), slabY, ctx.fw(0.18), 26);

    // One-way hatch ledges inside vertical openings for effortless up/down transit
    ctx.ledge(0.32, 0.42, 1.1);
    ctx.ledge(0.58, 0.68, 1.1);
    ctx.ledge(0.06, 0.14, 1.1);
    ctx.ledge(0.86, 0.94, 1.1);

    // Upper bunker command gallery shelves
    const upL = ctx.ledge(0.16, 0.32, 3.2);
    const upC = ctx.ledge(0.41, 0.59, 3.5);
    const upR = ctx.ledge(0.68, 0.84, 3.2);

    chestOn(ctx, upC);
    chestOn(ctx, upL);
    chestOn(ctx, upR);
    ctx.chestAt(ctx.fx(0.50), slabY);
    void bunkerCover;

    // Lower tunnel crushers & upper laser
    ctx.crusher(0.24, { topY: slabY + 26, bottomY: ctx.input.floorY, w: 46, h: 32 });
    ctx.crusher(0.76, { topY: slabY + 26, bottomY: ctx.input.floorY, w: 46, h: 32, phaseMs: 1250 });
    ctx.laserGate(0.50, 44, 0.50, slabY - 4);
  },

  // 8. Cavern waterfall cliffside with stepped rock headland, mid-stream shelf & cascading ledges
  waterfallTerraces(ctx) {
    // Mossy cavern ceiling ledges + sculpted west cliffside hill + mid-stream rock shelf
    ctx.ceilingVault(0.14, 0.30, 90);
    ctx.ceilingVault(0.72, 0.86, 70);
    const headland = ctx.steppedHill(0.13, 0.37, 98);
    const streamRock = ctx.floorTerrace(0.45, 0.58, 52);

    // High west cliff overlook + cascading waterfall ledges sweeping east
    const cliffTop = ctx.ledge(0.12, 0.28, 3.5);
    const t3 = ctx.ledge(0.26, 0.44, 2.9);
    const t2 = ctx.ledge(0.41, 0.59, 2.1);

    // East splash basin rebound terraces
    const e2 = ctx.ledge(0.73, 0.89, 1.9);
    const e3 = ctx.ledge(0.63, 0.80, 3.0);

    chestOn(ctx, cliffTop);
    chestOn(ctx, headland);
    chestOn(ctx, e3);
    chestOn(ctx, streamRock);
    void t3;
    void t2;
    void e2;

    ctx.flameVent(0.64, { jetHeight: 128 });
    ctx.flameVent(0.76, { jetHeight: 120, phaseMs: 1100 });
    ctx.laserGate(0.42, ctx.ty(2.1), 0.42, ctx.input.floorY - 8);
  },

  // 9. Vaulted clockwork escapement gallery with solid gear-housing plinths & twin pendulums
  clockworkGallery(ctx) {
    // Vaulted clock-tower ceiling trusses & solid flanking clock-housing pedestals
    ctx.ceilingVault(0.15, 0.27, 96);
    ctx.ceilingVault(0.73, 0.85, 96);
    const housingL = ctx.floorTerrace(0.14, 0.28, 62);
    const housingR = ctx.floorTerrace(0.72, 0.86, 62);

    // West & east gear balcony stacks
    const gearL = ctx.ledge(0.18, 0.34, 2.0);
    const topL = ctx.ledge(0.10, 0.27, 3.1);
    const gearR = ctx.ledge(0.66, 0.82, 2.0);
    const topR = ctx.ledge(0.73, 0.90, 3.1);

    // Central clockwork escapement hubs
    const hubLow = ctx.ledge(0.43, 0.57, 1.7);
    const hubHigh = ctx.ledge(0.38, 0.62, 3.4);

    chestOn(ctx, hubHigh);
    chestOn(ctx, topL);
    chestOn(ctx, topR);
    chestOn(ctx, housingL);
    void housingR;
    void gearL;
    void gearR;
    void hubLow;

    ctx.pendulum(0.41, 0.52, { phase: 0.0, speed: 1.6 });
    ctx.pendulum(0.59, 0.52, { phase: Math.PI, speed: 1.6 });
    ctx.crusher(0.50, { topY: ctx.ty(3.4) + 14, bottomY: ctx.ty(1.7) - 6, w: 48, h: 34 });
  },

  // 10. Ornate manor hall with central stepped dais, cornice ceiling arches & dual-tier balconies
  mirrorBalconies(ctx) {
    ctx.ceilingVault(0.14, 0.26, 104);
    ctx.ceilingVault(0.74, 0.86, 104);
    const manorDais = ctx.steppedHill(0.38, 0.62, 88);

    ctx.ledge(0.08, 0.27, 1.1);
    const balL2 = ctx.ledge(0.14, 0.34, 2.2);
    const balL3 = ctx.ledge(0.08, 0.25, 3.3);

    ctx.ledge(0.73, 0.92, 1.1);
    const balR2 = ctx.ledge(0.66, 0.86, 2.2);
    const balR3 = ctx.ledge(0.75, 0.92, 3.3);

    // High grand chandelier gallery above the stepped manor dais
    const chand = ctx.ledge(0.39, 0.61, 3.1);

    chestOn(ctx, chand);
    chestOn(ctx, manorDais);
    chestOn(ctx, balL3);
    chestOn(ctx, balR3);
    void balL2;
    void balR2;

    ctx.pendulum(0.50, 0.40, { maxAngle: 0.68 });
    ctx.flameVent(0.33, { jetHeight: 120 });
    ctx.flameVent(0.67, { jetHeight: 120, phaseMs: 1100 });
  },

  // 11. Domed basilica vault with massive ceiling piers, floor launch plinths & chandelier ring
  chandelierVault(ctx) {
    // Deep domed ceiling piers framing the soaring central aerial bay
    ctx.ceilingVault(0.14, 0.29, 120);
    ctx.ceilingVault(0.71, 0.86, 120);
    const launchL = ctx.floorTerrace(0.15, 0.28, 56);
    const launchR = ctx.floorTerrace(0.72, 0.85, 56);

    // Mid chandelier ring
    const chL = ctx.ledge(0.25, 0.39, 2.0);
    const chR = ctx.ledge(0.61, 0.75, 2.0);
    const chCenter = ctx.ledge(0.41, 0.59, 2.7);

    // Upper vaulted sconces
    const scL = ctx.ledge(0.18, 0.33, 3.5);
    const scR = ctx.ledge(0.67, 0.82, 3.5);
    const crown = ctx.ledge(0.42, 0.58, 4.2);

    chestOn(ctx, crown);
    chestOn(ctx, chCenter);
    chestOn(ctx, scL);
    chestOn(ctx, launchR);
    void launchL;
    void chL;
    void chR;
    void scR;

    ctx.pendulum(0.36, 0.46, { phase: 0.3 });
    ctx.pendulum(0.64, 0.46, { phase: 2.3 });
    ctx.laserGate(0.50, ctx.ty(2.7) + 14, 0.50, ctx.input.floorY - 10);
  },

  // 12. Quarry minecart decks anchored to a solid stepped rock bench & hanging ceiling bulkhead
  minecartShafts(ctx) {
    // Hanging stone quarry ceiling beam & solid stepped quarry rock bench on east
    ctx.ceilingVault(0.15, 0.33, 86);
    const quarryBench = ctx.steppedHill(0.64, 0.87, 92);

    // Story 1 (shaft opening at 0.26..0.37)
    ctx.ledge(0.08, 0.25, 1.1);
    ctx.ledge(0.37, 0.63, 1.1);

    // Story 2 (shaft opening at 0.62..0.73)
    const s2L = ctx.ledge(0.10, 0.61, 2.2);
    ctx.ledge(0.73, 0.91, 2.2);

    // Story 3 (shaft opening at 0.39..0.51)
    const s3L = ctx.ledge(0.12, 0.38, 3.3);
    const s3R = ctx.ledge(0.51, 0.86, 3.3);

    // Elevator lift platforms inside staggered openings
    ctx.ledge(0.27, 0.35, 1.6);
    ctx.ledge(0.63, 0.71, 2.7);

    chestOn(ctx, s3R);
    chestOn(ctx, quarryBench);
    chestOn(ctx, s3L);
    chestOn(ctx, s2L);

    ctx.crusher(0.45, { topY: 56, bottomY: ctx.ty(2.2) - 4, w: 48, h: 32 });
    ctx.flameVent(0.32, { jetHeight: 112 });
    ctx.flameVent(0.56, { jetHeight: 112, phaseMs: 1300 });
  },

  // 13. Sculpted stone amphitheater bowl rising cleanly toward both outer walls
  amphitheaterBowl(ctx) {
    // Proscenium ceiling arches & solid stepped stone bowl tiers on both flanks
    ctx.ceilingVault(0.15, 0.27, 74);
    ctx.ceilingVault(0.73, 0.85, 74);
    const bowlL = ctx.steppedHill(0.13, 0.36, 94);
    const bowlR = ctx.steppedHill(0.64, 0.87, 94);

    // High outer spectator rim balconies
    const rimL = ctx.ledge(0.08, 0.23, 3.0);
    const rimR = ctx.ledge(0.77, 0.92, 3.0);

    // Suspended central arena rings overlooking the sunken pit
    const ring = ctx.ledge(0.41, 0.59, 2.2);
    const highRing = ctx.ledge(0.42, 0.58, 3.4);

    chestOn(ctx, highRing);
    chestOn(ctx, rimL);
    chestOn(ctx, rimR);
    chestOn(ctx, bowlL);
    void bowlR;
    void ring;

    ctx.flameVent(0.45, { jetHeight: 118 });
    ctx.flameVent(0.55, { jetHeight: 118, phaseMs: 1150 });
    ctx.pendulum(0.50, 0.39, { maxAngle: 0.74 });
    ctx.floorSpike(0.47, 0.53);
  },

  // 14. Vaulted stone archive with ceiling baffles, floor reading plinths & partition stacks
  labyrinthShelves(ctx) {
    // Archive ceiling baffles & solid flanking floor plinths
    ctx.ceilingVault(0.28, 0.38, 104);
    ctx.ceilingVault(0.62, 0.72, 104);
    const plinthL = ctx.floorTerrace(0.14, 0.27, 54);
    const plinthR = ctx.floorTerrace(0.73, 0.86, 54);

    // Vertical shelf divider fins (elevated above floor for clean walking lane)
    const finTop = ctx.ty(3.6);
    const finBot = ctx.input.floorY - 124;
    const finH = Math.max(76, finBot - finTop);
    ctx.solid(ctx.fx(0.35) - 16, finTop, 32, finH);
    ctx.solid(ctx.fx(0.65) - 16, finTop, 32, finH);

    // Staggered archive shelves
    ctx.ledge(0.20, 0.33, 2.0);
    const shL3 = ctx.ledge(0.09, 0.24, 3.0);

    ctx.ledge(0.39, 0.53, 1.2);
    const shC2 = ctx.ledge(0.47, 0.61, 2.3);
    const shC3 = ctx.ledge(0.39, 0.55, 3.4);

    ctx.ledge(0.67, 0.80, 2.0);
    const shR3 = ctx.ledge(0.76, 0.90, 3.0);

    chestOn(ctx, shC3);
    chestOn(ctx, shL3);
    chestOn(ctx, shR3);
    chestOn(ctx, plinthL);
    void plinthR;
    void shC2;

    ctx.laserGate(0.35, finBot, 0.35, ctx.input.floorY - 8);
    ctx.laserGate(0.65, finBot, 0.65, ctx.input.floorY - 8, { phaseMs: 1200 });
    ctx.flameVent(0.50, { jetHeight: 116 });
  },

  // 15. Grand vaulted atrium with solid pier bases, low cover plinths & high skywalk expressway
  skywalkAtrium(ctx) {
    // Vaulted skylight framing & solid stone atrium piers + low ambush cover plinths
    ctx.ceilingVault(0.15, 0.30, 86);
    ctx.ceilingVault(0.70, 0.85, 86);
    ctx.floorTerrace(0.14, 0.26, 58);
    ctx.floorTerrace(0.74, 0.86, 58);
    const coverL = ctx.floorTerrace(0.32, 0.43, 46);
    const coverR = ctx.floorTerrace(0.57, 0.68, 46);

    // Continuous high expressway skywalk (oneWay so players drop/climb freely)
    const skywalkL = ctx.ledge(0.18, 0.48, 2.8);
    const skywalkR = ctx.ledge(0.52, 0.82, 2.8);

    // Flanking ascent steps
    ctx.ledge(0.11, 0.23, 1.9);
    ctx.ledge(0.77, 0.89, 1.9);

    // Top atrium skylight perch
    const skylight = ctx.ledge(0.40, 0.60, 3.9);

    chestOn(ctx, skylight);
    chestOn(ctx, skywalkL);
    chestOn(ctx, skywalkR);
    chestOn(ctx, coverL);
    void coverR;

    ctx.crusher(0.37, { topY: ctx.ty(2.8) + 14, bottomY: ctx.input.floorY, w: 46, h: 32 });
    ctx.crusher(0.63, { topY: ctx.ty(2.8) + 14, bottomY: ctx.input.floorY, w: 46, h: 32, phaseMs: 1300 });
    ctx.pendulum(0.50, 0.34, { maxAngle: 0.68 });
  },

  // 16. Gothic pendulum cloister with vaulted arches & safe stone sanctuary blocks between swing arcs
  pendulumHall(ctx) {
    // Tall gothic ceiling cloister vaults & solid stone floor sanctuary blocks between swing bays
    ctx.ceilingVault(0.14, 0.24, 110);
    ctx.ceilingVault(0.76, 0.86, 110);
    const sancL = ctx.floorTerrace(0.14, 0.24, 58);
    const sancC = ctx.floorTerrace(0.44, 0.56, 62);
    const sancR = ctx.floorTerrace(0.76, 0.86, 58);

    // Upper bypass catwalks
    const highL = ctx.ledge(0.24, 0.38, 2.6);
    const highR = ctx.ledge(0.62, 0.76, 2.6);
    const apex = ctx.ledge(0.42, 0.58, 3.7);

    chestOn(ctx, apex);
    chestOn(ctx, highL);
    chestOn(ctx, highR);
    chestOn(ctx, sancC);
    void sancL;
    void sancR;

    // 3 synchronized swinging pendulums across the open vault bays
    ctx.pendulum(0.32, 0.54, { phase: 0.0, speed: 1.5, ballRadius: 20 });
    ctx.pendulum(0.50, 0.42, { phase: 1.6, speed: 1.5, ballRadius: 20 });
    ctx.pendulum(0.68, 0.54, { phase: 3.1, speed: 1.5, ballRadius: 20 });
  },

  // 17. Armored forge press hall with solid floor anvil cover blocks & upper bypass catwalks
  crusherCorridor(ctx) {
    // Heavy forge ceiling beams & solid floor anvil cover plinths between crusher lanes
    ctx.ceilingVault(0.15, 0.27, 84);
    ctx.ceilingVault(0.73, 0.85, 84);
    const cov1 = ctx.floorTerrace(0.18, 0.30, 56);
    const cov2 = ctx.floorTerrace(0.45, 0.55, 56);
    const cov3 = ctx.floorTerrace(0.70, 0.82, 56);

    // Upper bypass catwalks
    const bypL = ctx.ledge(0.11, 0.25, 2.4);
    const bypC = ctx.ledge(0.36, 0.64, 2.4);
    const bypR = ctx.ledge(0.75, 0.89, 2.4);

    // High sentry perches
    const senL = ctx.ledge(0.26, 0.40, 3.5);
    const senR = ctx.ledge(0.60, 0.74, 3.5);

    chestOn(ctx, senL);
    chestOn(ctx, senR);
    chestOn(ctx, bypC);
    chestOn(ctx, cov2);
    void cov1;
    void cov3;
    void bypL;
    void bypR;

    // Rhythmic vertical crushers dropping into open bays between solid anvil blocks
    ctx.crusher(0.37, { topY: ctx.ty(2.4) + 14, bottomY: ctx.input.floorY, w: 50, h: 36, phaseMs: 0 });
    ctx.crusher(0.63, { topY: ctx.ty(2.4) + 14, bottomY: ctx.input.floorY, w: 50, h: 36, phaseMs: 1100 });
    ctx.crusher(0.50, { topY: 56, bottomY: ctx.ty(2.4) - 4, w: 46, h: 32, phaseMs: 600 });
  },

  // 18. Volcanic basalt cavern with solid rock outcrops, hanging stalactites & thermal geyser pits
  geyserCavern(ctx) {
    // Jagged hanging cavern stalactites & natural solid basalt rock outcrops on the floor
    ctx.ceilingVault(0.22, 0.34, 114);
    ctx.ceilingVault(0.66, 0.78, 102);
    const rock1 = ctx.floorTerrace(0.14, 0.25, 58);
    const rock3 = ctx.floorTerrace(0.47, 0.58, 66);
    const rock5 = ctx.floorTerrace(0.78, 0.87, 54);

    // Hovering mid-air basalt stepping stones & high cavern arches
    const i2 = ctx.ledge(0.31, 0.43, 1.9);
    const i4 = ctx.ledge(0.63, 0.75, 2.0);
    const archL = ctx.ledge(0.21, 0.36, 3.1);
    const archR = ctx.ledge(0.61, 0.76, 3.1);
    const crown = ctx.ledge(0.41, 0.57, 4.0);

    chestOn(ctx, crown);
    chestOn(ctx, archL);
    chestOn(ctx, archR);
    chestOn(ctx, rock3);
    void rock1;
    void rock5;
    void i2;
    void i4;

    // Alternating geyser vents erupting cleanly from open gaps between basalt outcrops
    ctx.flameVent(0.29, { jetHeight: 146, phaseMs: 0 });
    ctx.flameVent(0.43, { jetHeight: 146, phaseMs: 850 });
    ctx.flameVent(0.62, { jetHeight: 146, phaseMs: 1700 });
    ctx.flameVent(0.75, { jetHeight: 136, phaseMs: 400 });
  },

  // 19. Crystal monolith sanctuary with sculpted central stepped altar & inverted ceiling prism
  prismSanctuary(ctx) {
    // Inverted crystal ceiling monolith mirrored by a solid sculpted central crystal altar
    ctx.ceilingVault(0.42, 0.58, 86);
    const crystalAltar = ctx.steppedHill(0.38, 0.62, 92);

    const wingL = ctx.ledge(0.08, 0.20, 1.3);
    const wingR = ctx.ledge(0.80, 0.92, 1.3);

    const midL = ctx.ledge(0.22, 0.36, 2.1);
    const midR = ctx.ledge(0.64, 0.78, 2.1);

    const upL = ctx.ledge(0.30, 0.44, 3.1);
    const upR = ctx.ledge(0.56, 0.70, 3.1);

    const topApex = ctx.ledge(0.42, 0.58, 4.1);

    chestOn(ctx, topApex);
    chestOn(ctx, upL);
    chestOn(ctx, upR);
    chestOn(ctx, crystalAltar);
    void wingL;
    void wingR;
    void midL;
    void midR;

    // Prism laser chokepoints framing the diamond facets
    ctx.laserGate(0.36, ctx.ty(2.1), 0.36, ctx.ty(3.2), { phaseMs: 0 });
    ctx.laserGate(0.64, ctx.ty(2.1), 0.64, ctx.ty(3.2), { phaseMs: 1100 });
    ctx.laserGate(0.28, ctx.ty(2.1) + 14, 0.28, ctx.input.floorY - 8, { phaseMs: 550 });
  },

  // 20. Grand stone overpass viaduct with spandrel ceiling arches, abutment plinths & underpass lane
  overpassViaduct(ctx) {
    // Overhead viaduct spandrel arches & solid flanking abutment plinths
    ctx.ceilingVault(0.16, 0.30, 74);
    ctx.ceilingVault(0.70, 0.84, 74);
    ctx.floorTerrace(0.13, 0.22, 58);
    ctx.floorTerrace(0.78, 0.87, 58);

    const deckY = ctx.input.floorY - 148;
    // Solid viaduct left & right spans, linked by a one-way central drawbridge
    ctx.solid(ctx.fx(0.18), deckY, ctx.fw(0.24), 26);
    ctx.solid(ctx.fx(0.58), deckY, ctx.fw(0.24), 26);
    const drawbridge = ctx.ledge(0.42, 0.58, 2.2);
    drawbridge.y = deckY;

    // Outer step-up ledges
    ctx.ledge(0.06, 0.15, 1.2);
    ctx.ledge(0.85, 0.94, 1.2);

    // Upper viaduct battlements
    const batL = ctx.ledge(0.24, 0.39, 3.3);
    const batR = ctx.ledge(0.61, 0.76, 3.3);
    const spire = ctx.ledge(0.43, 0.57, 4.2);

    chestOn(ctx, spire);
    chestOn(ctx, batL);
    chestOn(ctx, batR);
    ctx.chestAt(ctx.fx(0.30), deckY);

    ctx.flameVent(0.34, { jetHeight: 114 });
    ctx.flameVent(0.66, { jetHeight: 114, phaseMs: 1100 });
    ctx.pendulum(0.50, 0.35, { maxAngle: 0.7 });
  },

  // 21. Grand 3-tier sculpted solid temple ziggurat with flanking ceiling buttresses & summit altar
  steppedPyramid(ctx) {
    // Temple ceiling buttresses & monumental 3-tier sculpted solid ziggurat on floorY
    ctx.ceilingVault(0.14, 0.28, 96);
    ctx.ceilingVault(0.72, 0.86, 96);
    const zigguratCore = ctx.steppedHill(0.24, 0.76, 108);

    // Upper floating sanctuary canopy & summit altar above the solid stone pyramid
    const z3 = ctx.ledge(0.33, 0.67, 2.9);
    const summit = ctx.ledge(0.42, 0.58, 4.0);

    // Outer flanking temple sniper balconies
    const flL = ctx.ledge(0.08, 0.22, 2.0);
    const flR = ctx.ledge(0.78, 0.92, 2.0);
    ctx.ledge(0.12, 0.25, 3.1);
    ctx.ledge(0.75, 0.88, 3.1);

    chestOn(ctx, summit);
    chestOn(ctx, zigguratCore);
    chestOn(ctx, z3);
    chestOn(ctx, flL);
    void flR;

    ctx.pendulum(0.28, 0.44, { phase: 0.2 });
    ctx.pendulum(0.72, 0.44, { phase: 2.2 });
  },

  // 22. Twin watchtowers with solid masonry bases, gatehouse arches & high connecting skybridges
  twinChasmBridges(ctx) {
    // Twin overhead tower gatehouse arches & twin solid stepped masonry watchtower bases
    ctx.ceilingVault(0.15, 0.28, 84);
    ctx.ceilingVault(0.72, 0.85, 84);
    const towerL = ctx.steppedHill(0.13, 0.34, 96);
    const towerR = ctx.steppedHill(0.66, 0.87, 96);

    // Rhythmic stepping stones across the central spiked chasm
    ctx.ledge(0.35, 0.43, 2.1);
    const midStone = ctx.ledge(0.46, 0.54, 2.5);
    ctx.ledge(0.57, 0.65, 2.1);

    // High watchtower parapets & connecting skybridge
    const parL = ctx.ledge(0.12, 0.28, 2.9);
    const parR = ctx.ledge(0.72, 0.88, 2.9);
    const skyBridge = ctx.ledge(0.37, 0.63, 3.7);

    chestOn(ctx, skyBridge);
    chestOn(ctx, parL);
    chestOn(ctx, parR);
    chestOn(ctx, towerL);
    void towerR;
    void midStone;

    ctx.floorSpike(0.41, 0.59);
    ctx.pendulum(0.50, 0.44, { maxAngle: 0.72 });
    ctx.flameVent(0.38, { jetHeight: 118 });
    ctx.flameVent(0.62, { jetHeight: 118, phaseMs: 1150 });
  },

  // 23. Fortified fighting ring framed by solid flank bastions & heavy ceiling cage anchors
  cagedArena(ctx) {
    // Heavy vaulted cage ceiling anchors & solid flanking stone bastions
    ctx.ceilingVault(0.32, 0.42, 82);
    ctx.ceilingVault(0.58, 0.68, 82);
    const bastL = ctx.floorTerrace(0.14, 0.27, 64);
    const bastR = ctx.floorTerrace(0.73, 0.86, 64);

    // Central mid-air fighting ring floor & canopy roof
    const ringFloor = ctx.ledge(0.30, 0.70, 1.8);
    const ringRoof = ctx.ledge(0.34, 0.66, 3.6);

    // Flanking elevated sniper perches
    const snipeL = ctx.ledge(0.09, 0.23, 2.7);
    const snipeR = ctx.ledge(0.77, 0.91, 2.7);

    // Top watchtower crown
    const crown = ctx.ledge(0.43, 0.57, 4.4);

    chestOn(ctx, crown);
    chestOn(ctx, ringRoof);
    chestOn(ctx, bastL);
    chestOn(ctx, bastR);
    void ringFloor;
    void snipeL;
    void snipeR;

    ctx.laserGate(0.30, ctx.ty(3.6), 0.30, ctx.ty(1.8), { phaseMs: 0 });
    ctx.laserGate(0.70, ctx.ty(3.6), 0.70, ctx.ty(1.8), { phaseMs: 1300 });
    ctx.flameVent(0.50, { jetHeight: 112 });
  },

  // 24. Crenellated Dead Cells rampart battlements with alternating solid stone parapets & roof gables
  rooftopParapet(ctx) {
    // Asymmetric castle ceiling gables & crenellated solid stone floor battlements (all <= 70px!)
    ctx.ceilingVault(0.24, 0.38, 94);
    ctx.ceilingVault(0.64, 0.78, 76);
    const wall1 = ctx.floorTerrace(0.14, 0.26, 66);
    const wall2 = ctx.floorTerrace(0.38, 0.50, 50);
    const wall3 = ctx.floorTerrace(0.62, 0.74, 70);
    ctx.floorTerrace(0.77, 0.87, 48);

    // Elevated merlon walkways & high bell-gable ledges
    const merlon2 = ctx.ledge(0.22, 0.36, 2.1);
    const merlon4 = ctx.ledge(0.49, 0.62, 2.5);
    const gableL = ctx.ledge(0.25, 0.40, 3.4);
    const gableR = ctx.ledge(0.56, 0.72, 3.6);

    chestOn(ctx, gableR);
    chestOn(ctx, gableL);
    chestOn(ctx, wall3);
    chestOn(ctx, merlon2);
    void wall1;
    void wall2;
    void merlon4;

    ctx.pendulum(0.44, 0.46, { phase: 0.4 });
    ctx.flameVent(0.56, { jetHeight: 126 });
    ctx.laserGate(0.33, ctx.ty(2.1), 0.33, ctx.input.floorY - 8);
  },
};

// ============================================================================
// Secondary Sub-Structures & Trap-Pack Modifiers (Combinatorial Multipliers!)
// ============================================================================

function applySecondarySubStructure(ctx: BuildCtx, kind: SubStructureKind): void {
  if (kind === 'none') return;

  if (kind === 'chandelierPerches') {
    // High aerial perches tucked into upper corners & skylight
    ctx.ledge(0.12, 0.23, 3.8);
    ctx.ledge(0.77, 0.88, 3.8);
    if (ctx.input.rng.next() > 0.4) {
      const p = ctx.ledge(0.44, 0.56, 4.5);
      chestOn(ctx, p);
    }
  } else if (kind === 'flankBunkers') {
    // Cozy low-mid corner cover shelves for ranged dodging
    ctx.ledge(0.05, 0.14, 1.6);
    ctx.ledge(0.86, 0.95, 1.6);
  } else if (kind === 'steppingSpurs') {
    // Rhythmic mid-air stepping spurs linking outer lanes to center
    ctx.ledge(0.26, 0.34, 2.7);
    ctx.ledge(0.66, 0.74, 2.7);
  }
}

function applyTrapPackVariation(ctx: BuildCtx, pack: TrapPackKind): void {
  // 'signature' keeps the archetype's curated traps as-is.
  if (pack === 'signature') return;

  // Replace or augment traps for genuine tactical replayability on the same architecture!
  if (pack === 'aerialPendulum') {
    ctx.traps = ctx.traps.filter((t) => t.kind === 'pendulum');
    if (ctx.traps.length < 2) {
      ctx.pendulum(0.36, 0.48, { phase: 0.3 });
      ctx.pendulum(0.64, 0.48, { phase: 2.3 });
    }
    if (ctx.input.stage >= 3) {
      ctx.pendulum(0.50, 0.39, { phase: 1.2, maxAngle: 0.74 });
    }
  } else if (pack === 'elementalVents') {
    ctx.traps = ctx.traps.filter((t) => t.kind === 'flameVent');
    const positions = [0.32, 0.50, 0.68];
    for (let i = 0; i < positions.length; i++) {
      ctx.flameVent(positions[i], {
        jetHeight: 120 + (i % 2) * 16,
        phaseMs: i * 800,
      });
    }
    if (ctx.input.stage >= 2) {
      ctx.flameVent(0.50, { dir: 'down', y: 26, jetHeight: 132, phaseMs: 450 });
    }
  } else if (pack === 'tacticalGauntlet') {
    // Blended mix of laser gates + crusher + pendulum
    ctx.traps = [];
    ctx.laserGate(0.35, ctx.ty(2.8), 0.35, ctx.input.floorY - 12, { phaseMs: 0 });
    ctx.crusher(0.50, {
      topY: Math.round(clamp(ctx.input.floorY - 210, 68, ctx.input.floorY - 140)),
      bottomY: ctx.input.floorY,
      w: 48,
      h: 34,
      phaseMs: 700,
    });
    ctx.laserGate(0.65, ctx.ty(2.8), 0.65, ctx.input.floorY - 12, { phaseMs: 1350 });
    if (ctx.input.stage >= 2) {
      ctx.pendulum(0.50, 0.36, { phase: 0.6 });
    }
  }
}

// ============================================================================
// 16 Boss Arena Formations (ZERO Unfair Traps!)
// ============================================================================

function buildBossFormation(ctx: BuildCtx, formationIdx: number, accentVariant: number): string {
  const name = BOSS_FORMATION_NAMES[formationIdx % BOSS_FORMATION_NAMES.length];

  switch (name) {
    case 'twinBalconies':
      ctx.ceilingVault(0.15, 0.27, 88);
      ctx.ceilingVault(0.73, 0.85, 88);
      ctx.floorTerrace(0.14, 0.26, 50);
      ctx.ledge(0.11, 0.29, 1.4);
      ctx.ledge(0.71, 0.89, 1.4);
      ctx.ledge(0.15, 0.30, 2.6);
      ctx.ledge(0.70, 0.85, 2.6);
      break;
    case 'highTrinity':
      ctx.ceilingVault(0.43, 0.57, 74);
      ctx.ledge(0.14, 0.30, 1.2);
      ctx.ledge(0.70, 0.86, 1.2);
      ctx.ledge(0.40, 0.60, 2.3);
      break;
    case 'steppedAmphitheater':
      ctx.ceilingVault(0.16, 0.28, 76);
      ctx.ceilingVault(0.72, 0.84, 76);
      ctx.floorTerrace(0.14, 0.27, 54);
      ctx.floorTerrace(0.58, 0.69, 48);
      ctx.ledge(0.24, 0.38, 1.2);
      ctx.ledge(0.62, 0.76, 1.2);
      ctx.ledge(0.11, 0.25, 2.2);
      ctx.ledge(0.75, 0.89, 2.2);
      break;
    case 'chandelierPerches':
      ctx.ceilingVault(0.15, 0.26, 102);
      ctx.ceilingVault(0.74, 0.85, 102);
      ctx.ledge(0.16, 0.27, 1.1);
      ctx.ledge(0.44, 0.56, 1.8);
      ctx.ledge(0.73, 0.84, 1.1);
      ctx.ledge(0.27, 0.39, 2.7);
      ctx.ledge(0.61, 0.73, 2.7);
      break;
    case 'wideCatwalk':
      ctx.ceilingVault(0.15, 0.26, 80);
      ctx.ceilingVault(0.74, 0.85, 80);
      ctx.floorTerrace(0.14, 0.25, 52);
      ctx.ledge(0.78, 0.90, 1.0);
      ctx.ledge(0.28, 0.72, 2.1);
      break;
    case 'cornerSniperTowers':
      ctx.ceilingVault(0.14, 0.25, 92);
      ctx.ceilingVault(0.75, 0.86, 92);
      ctx.floorTerrace(0.14, 0.25, 56);
      ctx.ledge(0.11, 0.24, 2.2);
      ctx.ledge(0.08, 0.20, 3.3);
      ctx.ledge(0.79, 0.92, 1.1);
      ctx.ledge(0.76, 0.89, 2.2);
      ctx.ledge(0.80, 0.92, 3.3);
      break;
    case 'lowDodgeRails':
      ctx.ceilingVault(0.42, 0.58, 66);
      ctx.floorTerrace(0.44, 0.56, 46);
      ctx.ledge(0.15, 0.31, 1.1);
      ctx.ledge(0.69, 0.85, 1.1);
      ctx.ledge(0.29, 0.43, 2.2);
      ctx.ledge(0.57, 0.71, 2.2);
      break;
    case 'crownVault':
      ctx.ceilingVault(0.14, 0.28, 108);
      ctx.ceilingVault(0.72, 0.86, 108);
      ctx.floorTerrace(0.16, 0.28, 52);
      ctx.ledge(0.70, 0.84, 1.0);
      ctx.ledge(0.26, 0.40, 2.0);
      ctx.ledge(0.60, 0.74, 2.0);
      ctx.ledge(0.40, 0.60, 3.0);
      break;
    case 'twinColonnade':
      ctx.ceilingVault(0.20, 0.32, 94);
      ctx.ceilingVault(0.68, 0.80, 94);
      ctx.floorTerrace(0.19, 0.33, 54);
      ctx.ledge(0.62, 0.82, 1.5);
      ctx.ledge(0.22, 0.36, 2.7);
      ctx.ledge(0.64, 0.78, 2.7);
      break;
    case 'pyramidSummit':
      ctx.ceilingVault(0.15, 0.26, 86);
      ctx.ceilingVault(0.74, 0.85, 86);
      ctx.steppedHill(0.36, 0.64, 86);
      ctx.ledge(0.32, 0.68, 2.1);
      ctx.ledge(0.42, 0.58, 3.2);
      break;
    case 'splitWings':
      ctx.ceilingVault(0.43, 0.57, 80);
      ctx.ledge(0.09, 0.34, 1.4);
      ctx.ledge(0.66, 0.91, 1.4);
      ctx.ledge(0.38, 0.62, 2.6);
      break;
    case 'diamondConstellation':
      ctx.ceilingVault(0.15, 0.25, 88);
      ctx.ceilingVault(0.75, 0.85, 88);
      ctx.floorTerrace(0.43, 0.57, 50);
      ctx.ledge(0.22, 0.36, 2.0);
      ctx.ledge(0.64, 0.78, 2.0);
      ctx.ledge(0.41, 0.59, 3.0);
      break;
    case 'crescentArch':
      ctx.ceilingVault(0.14, 0.27, 98);
      ctx.ceilingVault(0.73, 0.86, 98);
      ctx.ledge(0.11, 0.23, 1.0);
      ctx.ledge(0.26, 0.39, 1.9);
      ctx.ledge(0.43, 0.57, 2.6);
      ctx.ledge(0.61, 0.74, 1.9);
      ctx.ledge(0.77, 0.89, 1.0);
      break;
    case 'royalGallery':
      ctx.ceilingVault(0.14, 0.29, 102);
      ctx.ceilingVault(0.71, 0.86, 102);
      ctx.floorTerrace(0.14, 0.28, 56);
      ctx.ledge(0.69, 0.91, 1.2);
      ctx.ledge(0.18, 0.36, 2.4);
      ctx.ledge(0.64, 0.82, 2.4);
      ctx.ledge(0.42, 0.58, 3.3);
      break;
    case 'duelistsBridge':
      ctx.ceilingVault(0.42, 0.58, 72);
      ctx.ledge(0.20, 0.45, 1.6);
      ctx.ledge(0.55, 0.80, 1.6);
      ctx.ledge(0.10, 0.22, 2.7);
      ctx.ledge(0.78, 0.90, 2.7);
      break;
    case 'citadelBattlements':
      ctx.ceilingVault(0.24, 0.36, 86);
      ctx.ceilingVault(0.64, 0.76, 86);
      ctx.floorTerrace(0.14, 0.24, 54);
      ctx.floorTerrace(0.44, 0.56, 50);
      ctx.ledge(0.27, 0.40, 2.1);
      ctx.ledge(0.60, 0.73, 2.1);
      ctx.ledge(0.77, 0.90, 1.2);
      break;
  }

  if (accentVariant === 1) {
    // High escape corner perches
    ctx.ledge(0.06, 0.16, 3.2);
    ctx.ledge(0.84, 0.94, 3.2);
  }

  // Boss reward chest slot near center floor or raised dais
  ctx.chestAt(ctx.fx(0.50), ctx.input.floorY);
  return `boss:${name}`;
}

// ============================================================================
// 16 Portal Hall Formations (Guaranteed ±160px Portal Safety Halo!)
// ============================================================================

function buildPortalFormation(ctx: BuildCtx, formationIdx: number, approachVariant: number): string {
  const name = PORTAL_FORMATION_NAMES[formationIdx % PORTAL_FORMATION_NAMES.length];

  switch (name) {
    case 'guardianBridges':
      ctx.ceilingVault(0.14, 0.28, 92);
      ctx.ceilingVault(0.72, 0.86, 92);
      ctx.floorTerrace(0.14, 0.30, 56);
      ctx.floorTerrace(0.70, 0.86, 56);
      ctx.ledge(0.22, 0.42, 2.2);
      ctx.ledge(0.58, 0.78, 2.2);
      ctx.ledge(0.38, 0.62, 3.2);
      break;
    case 'terracedShrine':
      ctx.ceilingVault(0.15, 0.27, 84);
      ctx.ceilingVault(0.73, 0.85, 84);
      ctx.steppedHill(0.13, 0.33, 88);
      ctx.steppedHill(0.67, 0.87, 88);
      ctx.ledge(0.20, 0.36, 2.2);
      ctx.ledge(0.64, 0.80, 2.2);
      ctx.ledge(0.38, 0.62, 3.1);
      break;
    case 'pendulumGauntletApproach':
      ctx.ceilingVault(0.14, 0.24, 96);
      ctx.ceilingVault(0.76, 0.86, 96);
      ctx.floorTerrace(0.14, 0.26, 54);
      ctx.floorTerrace(0.74, 0.86, 54);
      ctx.ledge(0.26, 0.40, 2.3);
      ctx.ledge(0.60, 0.74, 2.3);
      ctx.pendulum(0.24, 0.46, { phase: 0.2 });
      ctx.pendulum(0.76, 0.46, { phase: 2.2 });
      break;
    case 'twinTowers':
      ctx.ceilingVault(0.15, 0.28, 86);
      ctx.ceilingVault(0.72, 0.85, 86);
      ctx.steppedHill(0.13, 0.32, 92);
      ctx.steppedHill(0.68, 0.87, 92);
      ctx.ledge(0.14, 0.29, 2.2);
      ctx.ledge(0.12, 0.27, 3.3);
      ctx.ledge(0.71, 0.86, 2.2);
      ctx.ledge(0.73, 0.88, 3.3);
      break;
    case 'viaductSanctum':
      ctx.ceilingVault(0.15, 0.29, 78);
      ctx.ceilingVault(0.71, 0.85, 78);
      ctx.ledge(0.12, 0.34, 1.8, { solid: true, h: 22 });
      ctx.ledge(0.66, 0.88, 1.8, { solid: true, h: 22 });
      ctx.ledge(0.06, 0.16, 1.0);
      ctx.ledge(0.84, 0.94, 1.0);
      ctx.ledge(0.36, 0.64, 2.9);
      break;
    case 'floatingStepsSanctuary':
      ctx.ceilingVault(0.42, 0.58, 72);
      ctx.floorTerrace(0.14, 0.26, 50);
      ctx.floorTerrace(0.74, 0.86, 50);
      ctx.ledge(0.27, 0.38, 1.9);
      ctx.ledge(0.62, 0.73, 1.9);
      ctx.ledge(0.41, 0.59, 3.0);
      break;
    case 'cathedralNave':
      ctx.ceilingVault(0.14, 0.28, 108);
      ctx.ceilingVault(0.44, 0.56, 76);
      ctx.ceilingVault(0.72, 0.86, 108);
      ctx.floorTerrace(0.14, 0.26, 58);
      ctx.floorTerrace(0.74, 0.86, 58);
      ctx.ledge(0.20, 0.37, 2.3);
      ctx.ledge(0.63, 0.80, 2.3);
      ctx.ledge(0.34, 0.66, 3.4);
      break;
    case 'starlightAmphitheater':
      ctx.ceilingVault(0.15, 0.26, 84);
      ctx.ceilingVault(0.74, 0.85, 84);
      ctx.floorTerrace(0.15, 0.31, 60);
      ctx.floorTerrace(0.69, 0.85, 60);
      ctx.ledge(0.14, 0.27, 2.1);
      ctx.ledge(0.73, 0.86, 2.1);
      ctx.ledge(0.08, 0.20, 3.1);
      ctx.ledge(0.80, 0.92, 3.1);
      break;
    case 'clockworkThreshold':
      ctx.ceilingVault(0.14, 0.26, 94);
      ctx.ceilingVault(0.74, 0.86, 94);
      ctx.floorTerrace(0.14, 0.28, 56);
      ctx.floorTerrace(0.72, 0.86, 56);
      ctx.ledge(0.21, 0.36, 2.2);
      ctx.ledge(0.64, 0.79, 2.2);
      ctx.ledge(0.39, 0.61, 3.2);
      ctx.pendulum(0.26, 0.44, { phase: 0.5 });
      break;
    case 'hangingCloister':
      ctx.ceilingVault(0.15, 0.29, 98);
      ctx.ceilingVault(0.71, 0.85, 98);
      ctx.floorTerrace(0.14, 0.31, 52);
      ctx.floorTerrace(0.69, 0.86, 52);
      ctx.ledge(0.24, 0.76, 2.7);
      break;
    case 'prismWaygate':
      ctx.ceilingVault(0.43, 0.57, 82);
      ctx.floorTerrace(0.14, 0.26, 54);
      ctx.floorTerrace(0.74, 0.86, 54);
      ctx.ledge(0.25, 0.39, 2.2);
      ctx.ledge(0.61, 0.75, 2.2);
      ctx.ledge(0.41, 0.59, 3.3);
      ctx.laserGate(0.28, ctx.ty(2.2) + 14, 0.28, ctx.input.floorY - 8);
      break;
    case 'spiralObservatory':
      ctx.ceilingVault(0.15, 0.27, 90);
      ctx.ceilingVault(0.73, 0.85, 90);
      ctx.floorTerrace(0.15, 0.30, 52);
      ctx.floorTerrace(0.70, 0.85, 52);
      ctx.ledge(0.25, 0.40, 2.0);
      ctx.ledge(0.16, 0.32, 3.0);
      ctx.ledge(0.60, 0.75, 2.0);
      ctx.ledge(0.68, 0.84, 3.0);
      break;
    case 'overpassWaygate':
      ctx.ceilingVault(0.16, 0.30, 74);
      ctx.ceilingVault(0.70, 0.84, 74);
      ctx.ledge(0.14, 0.36, 1.5);
      ctx.ledge(0.64, 0.86, 1.5);
      ctx.ledge(0.30, 0.70, 2.8);
      break;
    case 'archipelagoApproach':
      ctx.ceilingVault(0.26, 0.38, 84);
      ctx.ceilingVault(0.62, 0.74, 84);
      ctx.floorTerrace(0.14, 0.26, 52);
      ctx.floorTerrace(0.74, 0.86, 52);
      ctx.ledge(0.25, 0.36, 1.8);
      ctx.ledge(0.14, 0.27, 2.8);
      ctx.ledge(0.64, 0.75, 1.8);
      ctx.ledge(0.73, 0.86, 2.8);
      break;
    case 'royalBalconyHall':
      ctx.ceilingVault(0.14, 0.28, 102);
      ctx.ceilingVault(0.72, 0.86, 102);
      ctx.floorTerrace(0.14, 0.28, 60);
      ctx.floorTerrace(0.72, 0.86, 60);
      ctx.ledge(0.14, 0.32, 2.4);
      ctx.ledge(0.68, 0.86, 2.4);
      ctx.ledge(0.38, 0.62, 3.4);
      break;
    case 'rampartGatehouse':
      ctx.ceilingVault(0.15, 0.28, 86);
      ctx.ceilingVault(0.72, 0.85, 86);
      ctx.steppedHill(0.13, 0.32, 90);
      ctx.steppedHill(0.68, 0.87, 90);
      ctx.ledge(0.25, 0.37, 2.2);
      ctx.ledge(0.63, 0.75, 2.2);
      ctx.ledge(0.40, 0.60, 3.1);
      break;
  }

  if (approachVariant === 1 && ctx.traps.length === 0) {
    // Distant flanking vent strictly outside the portal safety halo (filtered by safeZones!)
    ctx.flameVent(0.25, { jetHeight: 112 });
    ctx.flameVent(0.75, { jetHeight: 112, phaseMs: 1200 });
  }

  for (const p of ctx.platforms) {
    if (p.w >= 110 && Math.abs(p.x + p.w * 0.5 - ctx.input.width * 0.5) > 170) {
      chestOn(ctx, p);
    }
  }
  return `portal:${name}`;
}

// ============================================================================
// 12 Treasure, 12 Event, and 12 Start Sanctuary Formations (ZERO Traps!)
// ============================================================================

function buildTreasureFormation(ctx: BuildCtx, formationIdx: number, daisVariant: number): string {
  const name = TREASURE_FORMATION_NAMES[formationIdx % TREASURE_FORMATION_NAMES.length];
  let primaryDais: LayoutPlatform;
  let altL: LayoutPlatform;
  let altR: LayoutPlatform;

  switch (name) {
    case 'grandVaultDais':
      ctx.ceilingVault(0.15, 0.28, 96);
      ctx.ceilingVault(0.72, 0.85, 96);
      ctx.floorTerrace(0.14, 0.28, 56);
      ctx.floorTerrace(0.72, 0.86, 56);
      altL = ctx.ledge(0.20, 0.37, 2.0);
      altR = ctx.ledge(0.63, 0.80, 2.0);
      primaryDais = ctx.ledge(0.39, 0.61, 3.1);
      break;
    case 'twinTreasuryBalconies':
      ctx.ceilingVault(0.14, 0.27, 102);
      ctx.ceilingVault(0.73, 0.86, 102);
      ctx.floorTerrace(0.14, 0.30, 60);
      ctx.floorTerrace(0.70, 0.86, 60);
      altL = ctx.ledge(0.14, 0.34, 2.1);
      altR = ctx.ledge(0.66, 0.86, 2.1);
      primaryDais = ctx.ledge(0.38, 0.62, 3.2);
      break;
    case 'hangingRelicGallery':
      ctx.ceilingVault(0.42, 0.58, 76);
      altL = ctx.floorTerrace(0.15, 0.32, 58);
      altR = ctx.floorTerrace(0.68, 0.85, 58);
      primaryDais = ctx.ledge(0.32, 0.68, 2.6);
      break;
    case 'steppedAltarChamber':
      ctx.ceilingVault(0.15, 0.28, 86);
      ctx.ceilingVault(0.72, 0.85, 86);
      ctx.steppedHill(0.13, 0.32, 88);
      ctx.steppedHill(0.68, 0.87, 88);
      altL = ctx.ledge(0.25, 0.42, 2.1);
      altR = ctx.ledge(0.58, 0.75, 2.1);
      primaryDais = ctx.ledge(0.40, 0.60, 3.0);
      break;
    case 'floatingRelicIsles':
      ctx.ceilingVault(0.26, 0.38, 84);
      ctx.ceilingVault(0.62, 0.74, 84);
      ctx.floorTerrace(0.14, 0.26, 50);
      altL = ctx.ledge(0.24, 0.38, 1.9);
      primaryDais = ctx.ledge(0.42, 0.58, 2.8);
      altR = ctx.ledge(0.62, 0.76, 1.9);
      ctx.floorTerrace(0.74, 0.86, 50);
      break;
    case 'cathedralReliquary':
      ctx.ceilingVault(0.14, 0.28, 108);
      ctx.ceilingVault(0.44, 0.56, 74);
      ctx.ceilingVault(0.72, 0.86, 108);
      altL = ctx.floorTerrace(0.14, 0.29, 58);
      altR = ctx.floorTerrace(0.71, 0.86, 58);
      ctx.ledge(0.24, 0.40, 2.4);
      ctx.ledge(0.60, 0.76, 2.4);
      primaryDais = ctx.ledge(0.39, 0.61, 3.4);
      break;
    case 'skywalkTreasury':
      ctx.ceilingVault(0.15, 0.27, 82);
      ctx.ceilingVault(0.73, 0.85, 82);
      ctx.floorTerrace(0.14, 0.26, 52);
      ctx.floorTerrace(0.74, 0.86, 52);
      altL = ctx.ledge(0.16, 0.34, 2.0);
      altR = ctx.ledge(0.66, 0.84, 2.0);
      primaryDais = ctx.ledge(0.28, 0.72, 3.0);
      break;
    case 'amphitheaterVault':
      ctx.ceilingVault(0.16, 0.28, 78);
      ctx.ceilingVault(0.72, 0.84, 78);
      ctx.steppedHill(0.13, 0.32, 86);
      ctx.steppedHill(0.68, 0.87, 86);
      altL = ctx.ledge(0.14, 0.29, 2.1);
      altR = ctx.ledge(0.71, 0.86, 2.1);
      primaryDais = ctx.ledge(0.40, 0.60, 2.6);
      break;
    case 'pyramidRelicShrine':
      ctx.ceilingVault(0.15, 0.27, 92);
      ctx.ceilingVault(0.73, 0.85, 92);
      ctx.floorTerrace(0.16, 0.32, 54);
      ctx.floorTerrace(0.68, 0.84, 54);
      altL = ctx.ledge(0.28, 0.45, 2.0);
      altR = ctx.ledge(0.55, 0.72, 2.0);
      primaryDais = ctx.ledge(0.41, 0.59, 3.0);
      break;
    case 'chandelierTreasury':
      ctx.ceilingVault(0.14, 0.26, 110);
      ctx.ceilingVault(0.74, 0.86, 110);
      ctx.floorTerrace(0.16, 0.28, 52);
      ctx.floorTerrace(0.72, 0.84, 52);
      altL = ctx.ledge(0.26, 0.40, 2.1);
      altR = ctx.ledge(0.60, 0.74, 2.1);
      primaryDais = ctx.ledge(0.41, 0.59, 3.2);
      break;
    case 'cloisterAlcoves':
      ctx.ceilingVault(0.14, 0.28, 98);
      ctx.ceilingVault(0.72, 0.86, 98);
      altL = ctx.floorTerrace(0.14, 0.28, 56);
      altR = ctx.floorTerrace(0.72, 0.86, 56);
      ctx.ledge(0.22, 0.38, 2.3);
      ctx.ledge(0.62, 0.78, 2.3);
      primaryDais = ctx.ledge(0.38, 0.62, 3.3);
      break;
    case 'citadelVaultRoom':
    default:
      ctx.ceilingVault(0.15, 0.27, 88);
      ctx.ceilingVault(0.73, 0.85, 88);
      ctx.floorTerrace(0.14, 0.28, 58);
      altL = ctx.ledge(0.22, 0.37, 2.1);
      primaryDais = ctx.ledge(0.41, 0.59, 2.9);
      altR = ctx.ledge(0.63, 0.78, 2.1);
      ctx.floorTerrace(0.72, 0.86, 58);
      break;
  }

  if (daisVariant === 1) {
    ctx.ledge(0.10, 0.22, 3.2);
    ctx.ledge(0.78, 0.90, 3.2);
  }

  chestOn(ctx, primaryDais);
  chestOn(ctx, altL);
  chestOn(ctx, altR);
  return `treasure:${name}`;
}

function buildEventFormation(ctx: BuildCtx, formationIdx: number, galleryVariant: number): string {
  const name = EVENT_FORMATION_NAMES[formationIdx % EVENT_FORMATION_NAMES.length];

  switch (name) {
    case 'ceremonialFlanks':
      ctx.ceilingVault(0.14, 0.26, 94);
      ctx.ceilingVault(0.74, 0.86, 94);
      ctx.floorTerrace(0.14, 0.27, 54);
      ctx.floorTerrace(0.73, 0.86, 54);
      ctx.ledge(0.22, 0.37, 2.2);
      ctx.ledge(0.63, 0.78, 2.2);
      break;
    case 'gardenTerraces':
      ctx.ceilingVault(0.15, 0.28, 84);
      ctx.ceilingVault(0.72, 0.85, 84);
      ctx.steppedHill(0.13, 0.32, 86);
      ctx.steppedHill(0.68, 0.87, 86);
      ctx.ledge(0.18, 0.34, 2.1);
      ctx.ledge(0.10, 0.26, 3.1);
      ctx.ledge(0.66, 0.82, 2.1);
      ctx.ledge(0.74, 0.90, 3.1);
      break;
    case 'sanctumBalconies':
      ctx.ceilingVault(0.43, 0.57, 74);
      ctx.floorTerrace(0.14, 0.30, 56);
      ctx.floorTerrace(0.70, 0.86, 56);
      ctx.ledge(0.36, 0.64, 2.7);
      break;
    case 'lanternGallery':
      ctx.ceilingVault(0.15, 0.26, 100);
      ctx.ceilingVault(0.74, 0.85, 100);
      ctx.floorTerrace(0.14, 0.26, 50);
      ctx.floorTerrace(0.74, 0.86, 50);
      ctx.ledge(0.28, 0.42, 2.1);
      ctx.ledge(0.58, 0.72, 2.1);
      ctx.ledge(0.41, 0.59, 3.1);
      break;
    case 'cloisterArches':
      ctx.ceilingVault(0.14, 0.28, 106);
      ctx.ceilingVault(0.44, 0.56, 72);
      ctx.ceilingVault(0.72, 0.86, 106);
      ctx.floorTerrace(0.14, 0.27, 54);
      ctx.floorTerrace(0.73, 0.86, 54);
      ctx.ledge(0.20, 0.38, 2.3);
      ctx.ledge(0.62, 0.80, 2.3);
      break;
    case 'floatingShrineSteps':
      ctx.ceilingVault(0.24, 0.36, 82);
      ctx.ceilingVault(0.64, 0.76, 82);
      ctx.floorTerrace(0.14, 0.25, 48);
      ctx.ledge(0.25, 0.36, 1.8);
      ctx.ledge(0.64, 0.75, 1.8);
      ctx.floorTerrace(0.75, 0.86, 48);
      ctx.ledge(0.39, 0.61, 2.8);
      break;
    case 'belltowerCourtyard':
      ctx.ceilingVault(0.14, 0.26, 98);
      ctx.ceilingVault(0.74, 0.86, 98);
      ctx.floorTerrace(0.14, 0.26, 56);
      ctx.floorTerrace(0.74, 0.86, 56);
      ctx.ledge(0.14, 0.28, 2.1);
      ctx.ledge(0.10, 0.24, 3.1);
      ctx.ledge(0.72, 0.86, 2.1);
      ctx.ledge(0.76, 0.90, 3.1);
      break;
    case 'amphitheaterShrine':
      ctx.ceilingVault(0.16, 0.28, 76);
      ctx.ceilingVault(0.72, 0.84, 76);
      ctx.steppedHill(0.13, 0.32, 86);
      ctx.steppedHill(0.68, 0.87, 86);
      ctx.ledge(0.12, 0.26, 2.2);
      ctx.ledge(0.74, 0.88, 2.2);
      break;
    case 'pavilionCanopy':
      ctx.ceilingVault(0.15, 0.27, 92);
      ctx.ceilingVault(0.73, 0.85, 92);
      ctx.floorTerrace(0.14, 0.29, 54);
      ctx.floorTerrace(0.71, 0.86, 54);
      ctx.ledge(0.30, 0.70, 2.6);
      break;
    case 'bridgeOverlook':
      ctx.ceilingVault(0.42, 0.58, 74);
      ctx.floorTerrace(0.14, 0.26, 50);
      ctx.floorTerrace(0.74, 0.86, 50);
      ctx.ledge(0.20, 0.44, 2.1);
      ctx.ledge(0.56, 0.80, 2.1);
      break;
    case 'tierShelvesParlor':
      ctx.ceilingVault(0.14, 0.27, 96);
      ctx.ceilingVault(0.73, 0.86, 96);
      ctx.floorTerrace(0.14, 0.27, 52);
      ctx.floorTerrace(0.73, 0.86, 52);
      ctx.ledge(0.20, 0.36, 2.3);
      ctx.ledge(0.64, 0.80, 2.3);
      ctx.ledge(0.38, 0.62, 3.3);
      break;
    case 'rooftopSanctuary':
      ctx.ceilingVault(0.22, 0.34, 86);
      ctx.ceilingVault(0.66, 0.78, 86);
      ctx.floorTerrace(0.14, 0.26, 58);
      ctx.floorTerrace(0.74, 0.86, 58);
      ctx.ledge(0.25, 0.38, 2.0);
      ctx.ledge(0.62, 0.75, 2.0);
      break;
  }

  if (galleryVariant === 1) {
    ctx.ledge(0.40, 0.60, 3.2);
  }

  for (const p of ctx.platforms) {
    if (p.w >= 110 && (p.oneWay || p.y >= 160)) chestOn(ctx, p);
  }
  return `event:${name}`;
}

function buildStartFormation(ctx: BuildCtx, formationIdx: number, lookoutVariant: number): string {
  const name = START_FORMATION_NAMES[formationIdx % START_FORMATION_NAMES.length];

  // Always include an inviting west-ish starter chest ledge easily reachable from camp bench!
  const starterLedge = ctx.ledge(0.20, 0.33, 1.0);
  chestOn(ctx, starterLedge);

  switch (name) {
    case 'campLookoutWings':
      ctx.ceilingVault(0.42, 0.56, 78);
      ctx.ceilingVault(0.73, 0.86, 92);
      ctx.floorTerrace(0.64, 0.80, 54);
      ctx.ledge(0.10, 0.21, 2.0);
      ctx.ledge(0.24, 0.36, 3.0);
      ctx.ledge(0.75, 0.89, 2.1);
      ctx.ledge(0.64, 0.77, 3.1);
      break;
    case 'ruinsTerraceCamp':
      ctx.ceilingVault(0.18, 0.30, 84);
      ctx.ceilingVault(0.70, 0.84, 96);
      ctx.steppedHill(0.56, 0.82, 88);
      ctx.ledge(0.11, 0.24, 2.1);
      ctx.ledge(0.34, 0.48, 2.1);
      ctx.ledge(0.72, 0.88, 2.4);
      break;
    case 'hangingLanternEntry':
      ctx.ceilingVault(0.16, 0.28, 90);
      ctx.ceilingVault(0.72, 0.85, 90);
      ctx.floorTerrace(0.66, 0.83, 56);
      ctx.ledge(0.14, 0.29, 2.0);
      ctx.ledge(0.36, 0.64, 2.9);
      ctx.ledge(0.74, 0.89, 2.4);
      break;
    case 'watchtowerFoyer':
      ctx.ceilingVault(0.71, 0.85, 86);
      ctx.steppedHill(0.64, 0.85, 92);
      ctx.ledge(0.12, 0.25, 2.0);
      ctx.ledge(0.16, 0.29, 3.1);
      ctx.ledge(0.73, 0.88, 2.3);
      ctx.ledge(0.70, 0.84, 3.3);
      break;
    case 'steppedCourtyard':
      ctx.ceilingVault(0.43, 0.57, 74);
      ctx.floorTerrace(0.50, 0.65, 50);
      ctx.floorTerrace(0.69, 0.84, 62);
      ctx.ledge(0.34, 0.47, 1.9);
      ctx.ledge(0.56, 0.70, 2.1);
      ctx.ledge(0.41, 0.59, 3.0);
      break;
    case 'archipelagoLanding':
      ctx.ceilingVault(0.34, 0.46, 84);
      ctx.ceilingVault(0.73, 0.85, 76);
      ctx.floorTerrace(0.58, 0.73, 54);
      ctx.ledge(0.11, 0.22, 2.0);
      ctx.ledge(0.36, 0.48, 2.2);
      ctx.ledge(0.76, 0.88, 2.3);
      ctx.ledge(0.24, 0.37, 3.1);
      break;
    case 'cloisterVestibule':
      ctx.ceilingVault(0.16, 0.28, 98);
      ctx.ceilingVault(0.45, 0.57, 72);
      ctx.ceilingVault(0.72, 0.86, 98);
      ctx.floorTerrace(0.66, 0.85, 56);
      ctx.ledge(0.12, 0.30, 2.1);
      ctx.ledge(0.70, 0.88, 2.3);
      ctx.ledge(0.38, 0.62, 3.2);
      break;
    case 'skywalkBasecamp':
      ctx.ceilingVault(0.16, 0.28, 80);
      ctx.ceilingVault(0.72, 0.85, 80);
      ctx.floorTerrace(0.70, 0.85, 54);
      ctx.ledge(0.14, 0.26, 2.0);
      ctx.ledge(0.28, 0.72, 2.8);
      ctx.ledge(0.76, 0.89, 2.2);
      break;
    case 'twinBalconyCamp':
      ctx.ceilingVault(0.15, 0.27, 94);
      ctx.ceilingVault(0.73, 0.85, 94);
      ctx.floorTerrace(0.68, 0.85, 58);
      ctx.ledge(0.10, 0.26, 2.1);
      ctx.ledge(0.16, 0.32, 3.2);
      ctx.ledge(0.74, 0.90, 2.2);
      ctx.ledge(0.68, 0.84, 3.2);
      break;
    case 'viaductEntryHall':
      ctx.ceilingVault(0.43, 0.57, 76);
      ctx.floorTerrace(0.62, 0.83, 60);
      ctx.ledge(0.14, 0.32, 2.0);
      ctx.ledge(0.40, 0.60, 2.6);
      break;
    case 'pyramidFoyer':
      ctx.ceilingVault(0.16, 0.28, 86);
      ctx.ceilingVault(0.72, 0.84, 86);
      ctx.steppedHill(0.55, 0.83, 90);
      ctx.ledge(0.28, 0.44, 2.0);
      ctx.ledge(0.56, 0.72, 2.2);
      ctx.ledge(0.40, 0.60, 3.1);
      break;
    case 'rampartOutpost':
      ctx.ceilingVault(0.26, 0.38, 82);
      ctx.ceilingVault(0.70, 0.84, 88);
      ctx.floorTerrace(0.52, 0.64, 52);
      ctx.floorTerrace(0.70, 0.85, 64);
      ctx.ledge(0.10, 0.22, 2.0);
      ctx.ledge(0.34, 0.46, 1.7);
      ctx.ledge(0.58, 0.71, 2.3);
      ctx.ledge(0.42, 0.57, 3.2);
      break;
  }

  if (lookoutVariant === 1) {
    const eastLookout = ctx.ledge(0.78, 0.90, 3.3);
    chestOn(ctx, eastLookout);
  } else if (lookoutVariant === 2) {
    const midBalcony = ctx.ledge(0.42, 0.58, 2.2);
    chestOn(ctx, midBalcony);
  } else if (lookoutVariant === 3) {
    ctx.ledge(0.80, 0.92, 1.5);
    const highSpur = ctx.ledge(0.68, 0.80, 3.4);
    chestOn(ctx, highSpur);
  }

  return `start:${name}:a${lookoutVariant}`;
}

// ============================================================================
// Horizontal Mirroring & Post-Processing Invariant Guards
// ============================================================================

function mirrorLayoutInPlace(ctx: BuildCtx): void {
  const W = ctx.input.width;

  ctx.platforms = ctx.platforms.map((p) => ({
    ...p,
    x: Math.round(W - (p.x + p.w)),
  }));

  ctx.spikes = ctx.spikes.map((sp) => ({
    ...sp,
    x: Math.round(W - (sp.x + sp.w)),
  }));

  ctx.chestSlots = ctx.chestSlots.map((c) => ({
    x: Math.round(W - c.x),
    y: c.y,
  }));

  ctx.traps = ctx.traps.map((t): BiomeTrap => {
    if (t.kind === 'pendulum') {
      return {
        ...t,
        pivotX: Math.round(W - t.pivotX),
        phase: Number((Math.PI - t.phase).toFixed(2)),
      };
    }
    if (t.kind === 'flameVent') {
      return {
        ...t,
        x: Math.round(W - (t.x + t.width)),
      };
    }
    if (t.kind === 'laserGate') {
      return {
        ...t,
        x1: Math.round(W - t.x2),
        y1: t.y2,
        x2: Math.round(W - t.x1),
        y2: t.y1,
      };
    }
    // crusher
    return {
      ...t,
      x: Math.round(W - (t.x + t.w)),
    };
  });
}

function sanitizePlatforms(
  raw: LayoutPlatform[],
  input: RoomLayoutInput
): LayoutPlatform[] {
  const { width, floorY, shafts, hasUp, protectedPoints, kind } = input;
  const out: LayoutPlatform[] = [];

  for (const p0 of raw) {
    const isFloorTerrace =
      !p0.oneWay && Math.abs(p0.y + p0.h - floorY) <= 4 && p0.h <= 112;
    const isCeilingVault =
      !p0.oneWay && p0.y <= 32 && p0.y + p0.h <= 176;
    const isTallColumn =
      !p0.oneWay && !isFloorTerrace && !isCeilingVault && p0.h > 40;

    const minW = isTallColumn ? 28 : 48;
    const x = Math.round(clamp(p0.x, WALL_MARGIN, width - WALL_MARGIN - minW));
    const w = Math.round(Math.min(p0.w, width - WALL_MARGIN - x));
    if (w < minW) continue;

    // A. Sculpted floor-anchored solid terraces & stepped hills
    if (isFloorTerrace) {
      // Strictly clear of left/right entry doorway corridors
      if (x < 170 || x + w > width - 170) continue;

      let h = Math.round(clamp(p0.h, 36, 112));
      let y = Math.round(floorY - h);

      // Strictly clear of every vertical shaft
      if (shafts.some((s) => rangesOverlap(x, x + w, s.minX - 68, s.maxX + 68))) {
        continue;
      }

      // Strictly clear of protectedPoints (benches, starter chests, shrines, portals)
      if (
        protectedPoints?.some((pt) => {
          const padX = pt.padX ?? 140;
          const padY = pt.padY ?? 120;
          return (
            rangesOverlap(x, x + w, pt.x - padX, pt.x + padX) &&
            rangesOverlap(y, y + h, pt.y - padY, pt.y + padY)
          );
        })
      ) {
        continue;
      }

      // Portal center halo guarantee even when protectedPoints is omitted
      if (kind === 'portal') {
        const cx = Math.round(width * 0.5);
        if (rangesOverlap(x, x + w, cx - 160, cx + 160)) continue;
      }

      // Impassable-wall guarantee: any floor terrace taller than 74px MUST sit on a
      // surviving lower floor-anchored stepping terrace already in `out` with >=28px
      // climbable footholds on both sides and <=74px vertical step; otherwise clamp to 72px!
      if (h > 74) {
        const hasStepBase = out.some(
          (other) =>
            !other.oneWay &&
            Math.abs(other.y + other.h - floorY) <= 4 &&
            other.y - y <= 74 &&
            other.x <= x - 28 &&
            other.x + other.w >= x + w + 28
        );
        if (!hasStepBase) {
          h = 72;
          y = Math.round(floorY - h);
        }
      }

      // Deduplicate only near-identical terrace tops (steppedHill tiers differ by >= 30px)
      const duplicate = out.some((other) => {
        if (Math.abs(other.y - y) >= 24) return false;
        const ov = Math.min(other.x + other.w, x + w) - Math.max(other.x, x);
        const minSpan = Math.min(other.w, w);
        return ov > minSpan * 0.45;
      });
      if (duplicate) continue;

      out.push({ x, y, w, h, oneWay: false });
      continue;
    }

    // B. Sculpted ceiling-anchored masonry vaults & arches
    if (isCeilingVault) {
      // Strictly clear of left/right entry doorway corridors
      if (x < 170 || x + w > width - 170) continue;

      const y = 26;
      const h = Math.round(clamp(p0.y + p0.h - y, 48, 128));
      if (y + h > 176) continue;

      // Strictly clear of all vertical shafts & top catch-deck clearance zone
      if (shafts.some((s) => rangesOverlap(x, x + w, s.minX - 68, s.maxX + 68))) {
        continue;
      }
      if (hasUp && shafts.some((s) => rangesOverlap(x, x + w, s.minX - 44, s.maxX + 44))) {
        continue;
      }

      // Strictly clear of protectedPoints
      if (
        protectedPoints?.some((pt) => {
          const padX = pt.padX ?? 140;
          const padY = pt.padY ?? 120;
          return (
            rangesOverlap(x, x + w, pt.x - padX, pt.x + padX) &&
            rangesOverlap(y, y + h, pt.y - padY, pt.y + padY)
          );
        })
      ) {
        continue;
      }

      // Deduplicate overlapping ceiling vaults
      const duplicate = out.some((other) => {
        if (!other.oneWay && other.y <= 32) {
          const ov = Math.min(other.x + other.w, x + w) - Math.max(other.x, x);
          return ov > Math.min(other.w, w) * 0.35;
        }
        return false;
      });
      if (duplicate) continue;

      out.push({ x, y, w, h, oneWay: false });
      continue;
    }

    // C. Elevated platforms, solid slabs, and hanging nave columns
    const minY = isTallColumn ? 56 : TOP_CEILING_CLEARANCE;
    const maxY = isTallColumn ? floorY - 110 : floorY - MIN_FLOOR_CLEARANCE;
    const y = Math.round(clamp(p0.y, minY, maxY));
    const h = isTallColumn ? Math.round(Math.min(p0.h, floorY - 116 - y)) : p0.h;
    if (h < 12) continue;

    let oneWay = p0.oneWay ?? false;
    let bounce = p0.bounce ?? false;

    // 1. Never block horizontal entry doorways with a solid wall/slab
    if (!oneWay && y + h > floorY - 122) {
      if (x < 170 || x + w > width - 170) {
        if (isTallColumn) continue;
        oneWay = true;
      }
    }

    // 2. Respect vertical shafts & hasUp top catch-deck zone:
    //    - NEVER leave bounce: true within ±88px of any shaft
    //    - NEVER leave solid (!oneWay) blocks overlapping [shaft.minX - 30, shaft.maxX + 30]
    //    - Keep hasUp top catch-deck zone (y < 168 over [s.minX - 44, s.maxX + 44]) clear
    let skip = false;
    for (const s of shafts) {
      if (bounce && rangesOverlap(x, x + w, s.minX - SHAFT_BOUNCE_BUFFER, s.maxX + SHAFT_BOUNCE_BUFFER)) {
        bounce = false;
        oneWay = true;
      }
      if (hasUp && y < 168 && rangesOverlap(x, x + w, s.minX - 44, s.maxX + 44)) {
        skip = true;
        break;
      }
      if (!oneWay && rangesOverlap(x, x + w, s.minX - SHAFT_SOLID_BUFFER, s.maxX + SHAFT_SOLID_BUFFER)) {
        if (isTallColumn) {
          skip = true;
          break;
        }
        // Convert solid slab crossing a vertical shaft into clean one-way deck so jumping/dropping never blocks!
        oneWay = true;
      }
    }
    if (skip) continue;

    // 3. Drop elevated ledges that clip inside an already-accepted ceiling vault or solid terrace
    const buriedInSolid = out.some((other) => {
      if (other.oneWay) return false;
      const horizOv = Math.min(other.x + other.w, x + w) - Math.max(other.x, x);
      if (horizOv <= Math.min(other.w, w) * 0.45) return false;
      return y >= other.y - 10 && y <= other.y + other.h + 12;
    });
    if (buriedInSolid) continue;

    // 4. Deduplicate overly tight vertical overlaps with already accepted platforms
    const duplicate = out.some((other) => {
      if (Math.abs(other.y - y) >= 28) return false;
      const ov = Math.min(other.x + other.w, x + w) - Math.max(other.x, x);
      const minSpan = Math.min(other.w, w);
      return ov > minSpan * 0.45;
    });
    if (duplicate) continue;

    out.push({
      x,
      y,
      w,
      h,
      oneWay,
      ...(bounce ? { bounce: true } : {}),
    });
  }

  return out;
}

function buildSafeZones(input: RoomLayoutInput): SafeZoneRect[] {
  const { width, height, floorY, shafts, protectedPoints, kind } = input;
  const zones: SafeZoneRect[] = [
    // Left door entry corridor (generous 200px wide × 210px tall trap-free shield)
    { x: 0, y: floorY - 190, w: 200, h: 210 },
    // Right door entry corridor
    { x: width - 200, y: floorY - 190, w: 200, h: 210 },
  ];

  // Every vertical shaft column (up or down) gets full-height ±110px trap-free shield
  for (const s of shafts) {
    zones.push({
      x: s.minX - 110,
      y: 0,
      w: s.maxX - s.minX + 220,
      h: height,
    });
  }

  // Explicit protected points (bench, portal, chests, eventShrine, pedestals, etc.)
  if (protectedPoints) {
    for (const pt of protectedPoints) {
      const padX = pt.padX ?? 150;
      const padY = pt.padY ?? 120;
      zones.push({
        x: Math.round(pt.x - padX),
        y: Math.round(pt.y - padY),
        w: Math.round(padX * 2),
        h: Math.round(padY * 2),
      });
    }
  }

  // Portal rooms always get a guaranteed ±160px safety halo around the central portal zone
  if (kind === 'portal') {
    const cx = Math.round(width * 0.5);
    zones.push({
      x: cx - 160,
      y: floorY - 220,
      w: 320,
      h: 240,
    });
  }

  return zones;
}

function getTrapBudget(kind: LayoutRoomKind, stage: DungeonStage): { maxTraps: number; maxSpikes: number } {
  if (kind === 'start' || kind === 'treasure' || kind === 'event' || kind === 'boss') {
    return { maxTraps: 0, maxSpikes: 0 };
  }
  if (kind === 'portal') {
    return { maxTraps: stage === 1 ? 1 : 2, maxSpikes: 1 };
  }
  if (kind === 'elite') {
    return {
      maxTraps: stage === 1 ? 2 : stage === 2 ? 3 : 4,
      maxSpikes: stage === 1 ? 1 : 2,
    };
  }
  // Combat room: gentle stage ramp (Stage 1: 1-2, Stage 2: 2-3, Stage 3: 3-4)
  return {
    maxTraps: stage === 1 ? 2 : stage === 2 ? 3 : 4,
    maxSpikes: stage === 1 ? 1 : 2,
  };
}

function isUsableSolidSurface(
  p: LayoutPlatform,
  allPlatforms: LayoutPlatform[],
  minSolidWidth: number
): boolean {
  if (p.oneWay) return true;
  if (p.y <= 32) return false; // skip ceiling-anchored vaults
  if (p.w < 72 && p.h > 48) return false; // skip narrow tall vertical pillars
  if (p.w < minSolidWidth || p.y < 160) return false;
  // Ensure no taller solid block sits directly on top of the center of this terrace (e.g. steppedHill base)
  const cx = p.x + p.w * 0.5;
  const obscured = allPlatforms.some(
    (other) =>
      other !== p &&
      !other.oneWay &&
      other.y < p.y &&
      other.y + other.h >= p.y - 24 &&
      cx >= other.x - 16 &&
      cx <= other.x + other.w + 16
  );
  return !obscured;
}

function buildEnemyPerches(
  platforms: LayoutPlatform[],
  spikes: LayoutSpike[],
  input: RoomLayoutInput
): LayoutEnemyPerch[] {
  const { width, floorY, shafts } = input;
  const perches: LayoutEnemyPerch[] = [];

  // 1. Elevated platform & wide floor-anchored solid terrace perches
  for (const p of platforms) {
    if (p.bounce) continue;
    if (!p.oneWay) {
      if (!isUsableSolidSurface(p, platforms, 96)) continue;
    } else {
      if (p.w < 82) continue;
    }
    if (p.y < TOP_CEILING_CLEARANCE + 8) continue;

    const minX = Math.round(p.x + 14);
    const maxX = Math.round(p.x + p.w - 14);
    if (maxX - minX < 52) continue;

    perches.push({
      x: Math.round((minX + maxX) * 0.5),
      y: p.y,
      minX,
      maxX,
    });
  }

  // 2. Safe ground floor patrol lanes (away from door spawns, down-shafts, spikes, and solid floor terraces)
  const blocked: Array<[number, number]> = [
    [0, 210],
    [width - 210, width],
  ];
  for (const s of shafts) {
    blocked.push([s.minX - 64, s.maxX + 64]);
  }
  for (const sp of spikes) {
    if (sp.y >= floorY - 24) {
      blocked.push([sp.x - 24, sp.x + sp.w + 24]);
    }
  }
  for (const p of platforms) {
    if (!p.oneWay && p.y + p.h > floorY - 56) {
      blocked.push([p.x - 18, p.x + p.w + 18]);
    }
  }
  blocked.sort((a, b) => a[0] - b[0]);

  let cursor = 210;
  const endLimit = width - 210;
  for (const [b0, b1] of blocked) {
    if (b0 > cursor + 130) {
      const segStart = Math.round(cursor + 12);
      const segEnd = Math.round(Math.min(b0 - 12, endLimit));
      if (segEnd - segStart >= 110) {
        perches.push({
          x: Math.round((segStart + segEnd) * 0.5),
          y: floorY,
          minX: segStart,
          maxX: segEnd,
        });
      }
    }
    cursor = Math.max(cursor, b1);
  }
  if (endLimit > cursor + 130) {
    const segStart = Math.round(cursor + 12);
    const segEnd = Math.round(endLimit - 12);
    if (segEnd - segStart >= 110) {
      perches.push({
        x: Math.round((segStart + segEnd) * 0.5),
        y: floorY,
        minX: segStart,
        maxX: segEnd,
      });
    }
  }

  return perches;
}

function sanitizeChestSlots(
  rawSlots: LayoutChestSlot[],
  platforms: LayoutPlatform[],
  input: RoomLayoutInput
): LayoutChestSlot[] {
  const { width, floorY, shafts } = input;
  const clean: LayoutChestSlot[] = [];

  for (const slot of rawSlots) {
    const x = Math.round(clamp(slot.x, 120, width - 120));
    const y = Math.round(clamp(slot.y, TOP_CEILING_CLEARANCE, floorY));

    // Never drop a chest directly over a down-shaft opening on the floor
    if (y >= floorY - 8 && shafts.some((s) => x >= s.minX - 42 && x <= s.maxX + 42)) {
      continue;
    }

    // Never bury a chest inside a solid floor terrace or stepped hill
    const buried = platforms.some(
      (p) =>
        !p.oneWay &&
        x >= p.x - 16 &&
        x <= p.x + p.w + 16 &&
        y > p.y + 4 &&
        y <= p.y + p.h + 4
    );
    if (buried) continue;

    // Snap elevated chest slots onto an actual surviving platform or wide solid terrace
    let valid = y >= floorY - 8;
    if (!valid) {
      const support = platforms.find(
        (p) =>
          !p.bounce &&
          (p.oneWay || (p.y >= 160 && !(p.w < 72 && p.h > 48))) &&
          Math.abs(p.y - y) <= 18 &&
          x >= p.x + 18 &&
          x <= p.x + p.w - 18
      );
      if (support) {
        valid = true;
      }
    }
    if (!valid) continue;

    if (!clean.some((c) => Math.abs(c.x - x) < 70 && Math.abs(c.y - y) < 40)) {
      clean.push({ x, y });
    }
  }

  // Guarantee at least 2 clean chest slots in every room (recognizing wide solid terraces!)
  if (clean.length < 2) {
    for (const p of platforms) {
      if (p.bounce || p.w < 96) continue;
      if (!p.oneWay && !isUsableSolidSurface(p, platforms, 96)) continue;
      const cx = Math.round(p.x + p.w * 0.5);
      if (cx < 120 || cx > width - 120) continue;
      if (!clean.some((c) => Math.abs(c.x - cx) < 70 && Math.abs(c.y - p.y) < 40)) {
        clean.push({ x: cx, y: p.y });
      }
      if (clean.length >= 3) break;
    }
  }

  if (clean.length === 0) {
    const fallbackX = shafts.length > 0 ? Math.round(width * 0.28) : Math.round(width * 0.5);
    clean.push({ x: fallbackX, y: floorY });
  }

  return clean;
}

// ============================================================================
// Public Entry Point: generateVariedRoomLayout
// ============================================================================

export function generateVariedRoomLayout(rawInput: RoomLayoutInput): RoomLayoutOutput {
  const input = sanitizeRoomDimensions(rawInput);
  const { kind, rng, stage } = input;
  const profile = rng.pick(ELEVATION_PROFILES);
  const ctx = createBuildCtx(input, profile);

  let archetypeName: string;
  let allowMirror = rng.next() < 0.5;

  if (kind === 'combat' || kind === 'elite') {
    const arch = rng.pick(COMBAT_ARCHETYPE_NAMES);
    const sub = rng.pick(SUB_STRUCTURES);
    const trapPack = rng.pick(TRAP_PACKS);

    COMBAT_ARCHETYPES[arch](ctx);
    applySecondarySubStructure(ctx, sub);
    applyTrapPackVariation(ctx, trapPack);

    archetypeName = `${arch}:${profile.name}:${sub}:${trapPack}${allowMirror ? ':mirrored' : ''}`;
  } else if (kind === 'boss') {
    const fIdx = rng.int(0, BOSS_FORMATION_NAMES.length - 1);
    const accent = rng.int(0, 1);
    const base = buildBossFormation(ctx, fIdx, accent);
    archetypeName = `${base}:${profile.name}${allowMirror ? ':mirrored' : ''}`;
  } else if (kind === 'portal') {
    const fIdx = rng.int(0, PORTAL_FORMATION_NAMES.length - 1);
    const variant = rng.int(0, 1);
    const base = buildPortalFormation(ctx, fIdx, variant);
    archetypeName = `${base}:${profile.name}${allowMirror ? ':mirrored' : ''}`;
  } else if (kind === 'treasure') {
    const fIdx = rng.int(0, TREASURE_FORMATION_NAMES.length - 1);
    const variant = rng.int(0, 1);
    const base = buildTreasureFormation(ctx, fIdx, variant);
    archetypeName = `${base}:${profile.name}${allowMirror ? ':mirrored' : ''}`;
  } else if (kind === 'event') {
    const fIdx = rng.int(0, EVENT_FORMATION_NAMES.length - 1);
    const variant = rng.int(0, 1);
    const base = buildEventFormation(ctx, fIdx, variant);
    archetypeName = `${base}:${profile.name}${allowMirror ? ':mirrored' : ''}`;
  } else {
    // start room: keep west-side bench & starter ledge intuitive; vary east-wing accents (0..3)
    allowMirror = false;
    const fIdx = rng.int(0, START_FORMATION_NAMES.length - 1);
    const variant = rng.int(0, 3);
    const base = buildStartFormation(ctx, fIdx, variant);
    archetypeName = `${base}:${profile.name}`;
  }

  // Apply horizontal mirroring for double architectural variety
  if (allowMirror) {
    mirrorLayoutInPlace(ctx);
  }

  // Enforce strict playability & clearance invariants on all platforms
  const platforms = sanitizePlatforms(ctx.platforms, input);

  // Build comprehensive anti-spawn-trap safe zones
  const safeZones = buildSafeZones(input);
  const budget = getTrapBudget(kind, stage);
  const floorTerraces = platforms.filter((p) => !p.oneWay && p.y + p.h > input.floorY - 36);
  const ceilingVaults = platforms.filter((p) => !p.oneWay && p.y <= 32);

  // Filter spikes strictly through safe zones, solid floor terraces & stage budget
  let spikes: LayoutSpike[] = [];
  if (budget.maxSpikes > 0) {
    spikes = ctx.spikes
      .filter(
        (sp) =>
          isHazardSafeFromZones(sp.x, sp.y, sp.w, sp.h, safeZones) &&
          !floorTerraces.some((ft) => rangesOverlap(sp.x, sp.x + sp.w, ft.x - 10, ft.x + ft.w + 10))
      )
      .slice(0, budget.maxSpikes);
  }

  // Filter all biome traps strictly through filterTrapsSafe, sculpted solid terrain & stage budget
  let traps: BiomeTrap[] = [];
  if (budget.maxTraps > 0) {
    const terrainAdjustedTraps: BiomeTrap[] = [];
    for (const t of ctx.traps) {
      if (t.kind === 'flameVent' && t.dir === 'up' && t.y >= input.floorY - 12) {
        const overlapping = floorTerraces.filter((ft) =>
          rangesOverlap(t.x, t.x + t.width, ft.x - 6, ft.x + ft.w + 6)
        );
        if (overlapping.length > 0) {
          const topY = Math.min(...overlapping.map((ft) => ft.y));
          terrainAdjustedTraps.push({ ...t, y: topY });
        } else {
          terrainAdjustedTraps.push(t);
        }
      } else if (t.kind === 'flameVent' && t.dir === 'down' && t.y <= 36) {
        const overlapping = ceilingVaults.filter((cv) =>
          rangesOverlap(t.x, t.x + t.width, cv.x - 6, cv.x + cv.w + 6)
        );
        if (overlapping.length > 0) {
          const botY = Math.max(...overlapping.map((cv) => cv.y + cv.h));
          terrainAdjustedTraps.push({ ...t, y: botY });
        } else {
          terrainAdjustedTraps.push(t);
        }
      } else if (t.kind === 'pendulum' && t.pivotY <= 36) {
        const overlapping = ceilingVaults.filter((cv) =>
          rangesOverlap(t.pivotX - 12, t.pivotX + 12, cv.x, cv.x + cv.w)
        );
        if (overlapping.length > 0) {
          const botY = Math.max(...overlapping.map((cv) => cv.y + cv.h));
          const clampedArm = Math.min(t.armLength, input.floorY - botY - 72);
          if (clampedArm >= 108) {
            terrainAdjustedTraps.push({ ...t, pivotY: botY, armLength: clampedArm });
          }
        } else {
          terrainAdjustedTraps.push(t);
        }
      } else if (t.kind === 'crusher') {
        const overlapping = floorTerraces.filter((ft) =>
          rangesOverlap(t.x, t.x + t.w, ft.x - 4, ft.x + ft.w + 4)
        );
        if (overlapping.length > 0) {
          const minTopY = Math.min(...overlapping.map((ft) => ft.y));
          const clampedBottomY = Math.min(t.bottomY, minTopY - t.h - 7);
          if (clampedBottomY - t.topY >= 48) {
            terrainAdjustedTraps.push({ ...t, bottomY: clampedBottomY });
          }
        } else {
          terrainAdjustedTraps.push(t);
        }
      } else {
        terrainAdjustedTraps.push(t);
      }
    }

    const safeTraps = filterTrapsSafe(terrainAdjustedTraps, safeZones);
    const targetMax =
      kind === 'combat' && stage === 1
        ? rng.int(1, 2)
        : kind === 'combat' && stage === 2
        ? rng.int(2, 3)
        : budget.maxTraps;
    traps = safeTraps.slice(0, Math.min(targetMax, budget.maxTraps));
  }

  // Sanitize chest slots AND ensure every returned chest slot stays clear of surviving traps & spikes
  const rawSafeChests = sanitizeChestSlots(ctx.chestSlots, platforms, input);
  const hazardSafeChests = rawSafeChests.filter((cs) => {
    const chestZone: SafeZoneRect[] = [{ x: cs.x - 72, y: cs.y - 72, w: 144, h: 100 }];
    const spikeSafe = spikes.every((sp) => isHazardSafeFromZones(sp.x, sp.y, sp.w, sp.h, chestZone));
    const trapSafe = filterTrapsSafe(traps, chestZone).length === traps.length;
    return spikeSafe && trapSafe;
  });
  const chestSlots = hazardSafeChests.length > 0 ? hazardSafeChests : rawSafeChests;

  // Build validated enemy perches from surviving platforms + safe floor lanes
  const enemyPerches = buildEnemyPerches(platforms, spikes, input);

  return {
    archetypeName,
    platforms,
    spikes,
    traps,
    chestSlots,
    enemyPerches,
  };
}
