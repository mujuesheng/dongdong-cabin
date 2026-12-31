import { rect, bevelRect } from './pixelRenderer';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';
import type { BiomeDef, BiomeBackdropStyle } from './dungeonBiomes';

// ============================================================================
// 1. Multi-Trap Types & Deterministic State Evaluators
// ============================================================================

export interface PendulumTrap {
  id: string;
  kind: 'pendulum';
  pivotX: number;
  pivotY: number;
  armLength: number;
  maxAngle: number;
  speed: number;
  phase: number;
  ballRadius: number;
}

export interface FlameVentTrap {
  id: string;
  kind: 'flameVent';
  x: number;
  y: number;
  width: number;
  jetHeight: number;
  dir: 'up' | 'down';
  periodMs: number;
  activeMs: number;
  phaseMs: number;
}

export interface LaserGateTrap {
  id: string;
  kind: 'laserGate';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  periodMs: number;
  activeMs: number;
  phaseMs: number;
}

export interface CrusherTrap {
  id: string;
  kind: 'crusher';
  x: number;
  topY: number;
  bottomY: number;
  w: number;
  h: number;
  periodMs: number;
  phaseMs: number;
}

export type BiomeTrap = PendulumTrap | FlameVentTrap | LaserGateTrap | CrusherTrap;

/**
 * Computes current world position & swing angle (0 = straight down) of a swinging pendulum wrecking ball.
 */
export function getPendulumBallPos(
  trap: PendulumTrap,
  now: number
): { x: number; y: number; angle: number } {
  const safeNow = Number.isFinite(now) ? now : 0;
  const speed = Number.isFinite(trap.speed) ? trap.speed : 0;
  const phase = Number.isFinite(trap.phase) ? trap.phase : 0;
  const maxAngle = Number.isFinite(trap.maxAngle) ? trap.maxAngle : 0;
  const pivotX = Number.isFinite(trap.pivotX) ? trap.pivotX : 0;
  const pivotY = Number.isFinite(trap.pivotY) ? trap.pivotY : 0;
  const armLength = Number.isFinite(trap.armLength) ? trap.armLength : 0;
  const t = safeNow * 0.001;
  const angle = Math.sin(t * speed + phase) * maxAngle;
  return {
    x: pivotX + Math.sin(angle) * armLength,
    y: pivotY + Math.cos(angle) * armLength,
    angle,
  };
}

/**
 * Evaluates timed elemental flame/frost/poison/steam vent state with a 550ms pre-eruption telegraph.
 */
export function getFlameVentState(
  trap: FlameVentTrap,
  now: number
): { active: boolean; telegraph: boolean; ratio: number } {
  const safeNow = Number.isFinite(now) ? now : 0;
  const safePhase = Number.isFinite(trap.phaseMs) ? trap.phaseMs : 0;
  const period = Math.max(200, Number.isFinite(trap.periodMs) ? trap.periodMs : 2000);
  const rawActive = Number.isFinite(trap.activeMs) ? trap.activeMs : 600;
  const activeMs = Math.min(Math.max(80, rawActive), period - 120);
  const telegraphMs = Math.min(550, Math.max(80, period - activeMs));
  const cycle = (((safeNow + safePhase) % period) + period) % period;

  if (cycle < activeMs) {
    const rampIn = Math.min(1, cycle / 90);
    const rampOut = Math.min(1, (activeMs - cycle) / 110);
    return {
      active: true,
      telegraph: false,
      ratio: Math.max(0.25, Math.min(rampIn, rampOut)),
    };
  }

  const telegraphStart = period - telegraphMs;
  if (cycle >= telegraphStart) {
    return {
      active: false,
      telegraph: true,
      ratio: Math.max(0, Math.min(1, (cycle - telegraphStart) / telegraphMs)),
    };
  }

  return { active: false, telegraph: false, ratio: 0 };
}

export interface FlameVentHitbox {
  x: number;
  y: number;
  w: number;
  h: number;
  mouthY: number;
}

/**
 * Returns the active lethal AABB of a FlameVentTrap anchored at its nozzle mouth
 * (`mouthY = trap.dir === 'up' ? trap.y - 6 : trap.y + 6`) and matching the rendered
 * flame column height, or `null` when the vent is inactive.
 */
export function getFlameVentHitbox(
  trap: FlameVentTrap,
  now: number
): FlameVentHitbox | null {
  const st = getFlameVentState(trap, now);
  if (!st.active) return null;
  const x = Math.round(Number.isFinite(trap.x) ? trap.x : 0);
  const y = Math.round(Number.isFinite(trap.y) ? trap.y : 0);
  const w = Math.max(10, Math.round(Number.isFinite(trap.width) ? trap.width : 16));
  const mouthY = trap.dir === 'up' ? y - 6 : y + 6;
  const safeJetH = Number.isFinite(trap.jetHeight) ? trap.jetHeight : 48;
  const colH = Math.max(8, Math.round(safeJetH * st.ratio));
  return {
    x: x + 3,
    y: trap.dir === 'up' ? mouthY - colH : mouthY,
    w: Math.max(6, w - 6),
    h: colH,
    mouthY,
  };
}

/**
 * Evaluates twin-emitter laser gate state with a crisp 600ms dotted warning telegraph line.
 */
export function getLaserGateState(
  trap: LaserGateTrap,
  now: number
): { active: boolean; telegraph: boolean; ratio: number } {
  const safeNow = Number.isFinite(now) ? now : 0;
  const safePhase = Number.isFinite(trap.phaseMs) ? trap.phaseMs : 0;
  const period = Math.max(200, Number.isFinite(trap.periodMs) ? trap.periodMs : 2000);
  const rawActive = Number.isFinite(trap.activeMs) ? trap.activeMs : 600;
  const activeMs = Math.min(Math.max(80, rawActive), period - 120);
  const telegraphMs = Math.min(600, Math.max(80, period - activeMs));
  const cycle = (((safeNow + safePhase) % period) + period) % period;

  if (cycle < activeMs) {
    const rampIn = Math.min(1, cycle / 70);
    const rampOut = Math.min(1, (activeMs - cycle) / 90);
    return {
      active: true,
      telegraph: false,
      ratio: Math.max(0.3, Math.min(rampIn, rampOut)),
    };
  }

  const telegraphStart = period - telegraphMs;
  if (cycle >= telegraphStart) {
    return {
      active: false,
      telegraph: true,
      ratio: Math.max(0, Math.min(1, (cycle - telegraphStart) / telegraphMs)),
    };
  }

  return { active: false, telegraph: false, ratio: 0 };
}

/**
 * Evaluates overhead spiked crusher block position & phase flags:
 * poised idle -> brief shudder telegraph -> rapid slam -> brief ground rest -> smooth winch return.
 */
export function getCrusherRect(
  trap: CrusherTrap,
  now: number
): { x: number; y: number; w: number; h: number; slamming: boolean; shudder: boolean } {
  const safeNow = Number.isFinite(now) ? now : 0;
  const safePhase = Number.isFinite(trap.phaseMs) ? trap.phaseMs : 0;
  const period = Math.max(600, Number.isFinite(trap.periodMs) ? trap.periodMs : 2000);
  const cycle = (((safeNow + safePhase) % period) + period) % period;
  const t = cycle / period;
  const topY = Number.isFinite(trap.topY) ? trap.topY : 0;
  const bottomY = Number.isFinite(trap.bottomY) ? trap.bottomY : topY;
  const tx = Number.isFinite(trap.x) ? trap.x : 0;
  const tw = Number.isFinite(trap.w) ? trap.w : 0;
  const th = Number.isFinite(trap.h) ? trap.h : 0;

  let y = topY;
  let slamming = false;
  let shudder = false;

  if (t < 0.30) {
    // Poised at top
    y = topY;
  } else if (t < 0.44) {
    // Warning shudder before drop
    y = topY;
    shudder = true;
  } else if (t < 0.56) {
    // Rapid gravity-accelerated slam down
    const p = (t - 0.44) / 0.12;
    const eased = p * p;
    y = topY + (bottomY - topY) * eased;
    slamming = true;
  } else if (t < 0.72) {
    // Brief rest at impact floor
    y = bottomY;
  } else {
    // Smooth winch back up
    const p = (t - 0.72) / 0.28;
    const smooth = p * p * (3 - 2 * p);
    y = bottomY - (bottomY - topY) * smooth;
  }

  return {
    x: tx,
    y,
    w: tw,
    h: th,
    slamming,
    shudder,
  };
}

// ============================================================================
// 2. Safe-Zone Protection (Portals, Doors, Benches, Chests, Shaft Landings)
// ============================================================================

export interface SafeZoneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Returns true if the hazard bounding box does NOT overlap any protected SafeZoneRect.
 */
export function isHazardSafeFromZones(
  bx: number,
  by: number,
  bw: number,
  bh: number,
  safeZones: SafeZoneRect[]
): boolean {
  if (
    !Number.isFinite(bx) ||
    !Number.isFinite(by) ||
    !Number.isFinite(bw) ||
    !Number.isFinite(bh) ||
    bw < 0 ||
    bh < 0
  ) {
    return false;
  }
  for (let i = 0; i < safeZones.length; i++) {
    const z = safeZones[i];
    if (
      !z ||
      !Number.isFinite(z.x) ||
      !Number.isFinite(z.y) ||
      !Number.isFinite(z.w) ||
      !Number.isFinite(z.h)
    ) {
      continue;
    }
    if (bx < z.x + z.w && bx + bw > z.x && by < z.y + z.h && by + bh > z.y) {
      return false;
    }
  }
  return true;
}

function getTrapFullBounds(trap: BiomeTrap): { x: number; y: number; w: number; h: number } | null {
  if (!trap || typeof trap !== 'object') return null;
  let bounds: { x: number; y: number; w: number; h: number } | null = null;
  switch (trap.kind) {
    case 'pendulum': {
      if (
        !Number.isFinite(trap.pivotX) ||
        !Number.isFinite(trap.pivotY) ||
        !Number.isFinite(trap.armLength) ||
        !Number.isFinite(trap.ballRadius) ||
        trap.armLength < 0 ||
        trap.ballRadius < 0
      ) {
        return null;
      }
      const reach = trap.armLength + trap.ballRadius;
      bounds = {
        x: trap.pivotX - reach,
        y: trap.pivotY,
        w: 2 * reach,
        h: reach + 12,
      };
      break;
    }
    case 'flameVent': {
      if (
        !Number.isFinite(trap.x) ||
        !Number.isFinite(trap.y) ||
        !Number.isFinite(trap.width) ||
        !Number.isFinite(trap.jetHeight) ||
        trap.width < 0 ||
        trap.jetHeight < 0
      ) {
        return null;
      }
      if (trap.dir === 'up') {
        bounds = {
          x: trap.x - 4,
          y: trap.y - 6 - trap.jetHeight,
          w: trap.width + 8,
          h: trap.jetHeight + 12,
        };
      } else {
        bounds = {
          x: trap.x - 4,
          y: trap.y - 6,
          w: trap.width + 8,
          h: trap.jetHeight + 12,
        };
      }
      break;
    }
    case 'laserGate': {
      if (
        !Number.isFinite(trap.x1) ||
        !Number.isFinite(trap.y1) ||
        !Number.isFinite(trap.x2) ||
        !Number.isFinite(trap.y2)
      ) {
        return null;
      }
      const minX = Math.min(trap.x1, trap.x2) - 16;
      const minY = Math.min(trap.y1, trap.y2) - 16;
      const maxX = Math.max(trap.x1, trap.x2) + 16;
      const maxY = Math.max(trap.y1, trap.y2) + 16;
      bounds = {
        x: minX,
        y: minY,
        w: maxX - minX,
        h: maxY - minY,
      };
      break;
    }
    case 'crusher': {
      if (
        !Number.isFinite(trap.x) ||
        !Number.isFinite(trap.topY) ||
        !Number.isFinite(trap.bottomY) ||
        !Number.isFinite(trap.w) ||
        !Number.isFinite(trap.h) ||
        trap.w < 0 ||
        trap.h < 0
      ) {
        return null;
      }
      bounds = {
        x: trap.x - 8,
        y: trap.topY,
        w: trap.w + 16,
        h: trap.bottomY - trap.topY + trap.h + 7,
      };
      break;
    }
    default:
      return null;
  }
  if (
    !bounds ||
    !Number.isFinite(bounds.x) ||
    !Number.isFinite(bounds.y) ||
    !Number.isFinite(bounds.w) ||
    !Number.isFinite(bounds.h) ||
    bounds.w < 0 ||
    bounds.h < 0
  ) {
    return null;
  }
  return bounds;
}

/**
 * Filters out any BiomeTrap whose full motion envelope or active area intersects a SafeZoneRect.
 */
export function filterTrapsSafe(traps: BiomeTrap[], safeZones: SafeZoneRect[]): BiomeTrap[] {
  return traps.filter((trap) => {
    const b = getTrapFullBounds(trap);
    if (!b) return false;
    return isHazardSafeFromZones(b.x, b.y, b.w, b.h, safeZones);
  });
}

/**
 * Convenience helper that filters both spikes and traps against protected safe zones in one call.
 */
export function filterSpikesAndTrapsSafe<T extends { x: number; y: number; w: number; h: number }>(
  spikes: T[],
  traps: BiomeTrap[],
  safeZones: SafeZoneRect[]
): { spikes: T[]; traps: BiomeTrap[] } {
  return {
    spikes: spikes.filter((sp) => isHazardSafeFromZones(sp.x, sp.y, sp.w, sp.h, safeZones)),
    traps: filterTrapsSafe(traps, safeZones),
  };
}

// ============================================================================
// 3. 24-Biome Trap Skin Palette Resolver
// ============================================================================

export type SpikeSkinStyle =
  | 'vineThorn'
  | 'icicle'
  | 'candy'
  | 'neonPlasma'
  | 'steelBarbed'
  | 'pencilTips'
  | 'obsidianLava'
  | 'coral'
  | 'goldenSpear'
  | 'crystalShard'
  | 'boneFang'
  | 'paleThorn';

export type PendulumSkinStyle =
  | 'ironSpiked'
  | 'candyCane'
  | 'lavaCore'
  | 'crystalMace'
  | 'schoolBell'
  | 'brassGear'
  | 'neonOrb'
  | 'seaUrchin'
  | 'boneSkull'
  | 'toyBlock'
  | 'royalMace';

export type JetSkinStyle =
  | 'fire'
  | 'frost'
  | 'poison'
  | 'steam'
  | 'plasma'
  | 'cream'
  | 'sakuraWind'
  | 'voidMist';

export interface BiomeTrapSkin {
  spikeStyle: SpikeSkinStyle;
  pendulumStyle: PendulumSkinStyle;
  jetStyle: JetSkinStyle;
  metalDark: string;
  metalMid: string;
  metalHi: string;
  accent: string;
  glow: string;
  chainCol: string;
}

const BIOME_TRAP_SKINS: Record<BiomeBackdropStyle, BiomeTrapSkin> = {
  forest: {
    spikeStyle: 'vineThorn',
    pendulumStyle: 'ironSpiked',
    jetStyle: 'poison',
    metalDark: '#172920',
    metalMid: '#2d523e',
    metalHi: '#6ee7b7',
    accent: '#34d399',
    glow: '#a7f3d0',
    chainCol: '#476b56',
  },
  temple: {
    spikeStyle: 'goldenSpear',
    pendulumStyle: 'royalMace',
    jetStyle: 'fire',
    metalDark: '#3f2710',
    metalMid: '#9a6522',
    metalHi: '#fde047',
    accent: '#f59e0b',
    glow: '#fef08a',
    chainCol: '#785020',
  },
  snow: {
    spikeStyle: 'icicle',
    pendulumStyle: 'crystalMace',
    jetStyle: 'frost',
    metalDark: '#1e3a5f',
    metalMid: '#60a5fa',
    metalHi: '#e0f2fe',
    accent: '#38bdf8',
    glow: '#bae6fd',
    chainCol: '#7dd3fc',
  },
  fungal: {
    spikeStyle: 'vineThorn',
    pendulumStyle: 'ironSpiked',
    jetStyle: 'poison',
    metalDark: '#1e1b4b',
    metalMid: '#4c1d95',
    metalHi: '#2dd4bf',
    accent: '#a855f7',
    glow: '#5eead4',
    chainCol: '#6d28d9',
  },
  swamp: {
    spikeStyle: 'vineThorn',
    pendulumStyle: 'boneSkull',
    jetStyle: 'poison',
    metalDark: '#1a2e12',
    metalMid: '#3f6212',
    metalHi: '#bef264',
    accent: '#84cc16',
    glow: '#d9f99d',
    chainCol: '#4d6b2a',
  },
  candy: {
    spikeStyle: 'candy',
    pendulumStyle: 'candyCane',
    jetStyle: 'cream',
    metalDark: '#831843',
    metalMid: '#ec4899',
    metalHi: '#fff1f2',
    accent: '#f43f5e',
    glow: '#fbcfe8',
    chainCol: '#f9a8d4',
  },
  sakura: {
    spikeStyle: 'paleThorn',
    pendulumStyle: 'royalMace',
    jetStyle: 'sakuraWind',
    metalDark: '#3b1025',
    metalMid: '#be185d',
    metalHi: '#fce7f3',
    accent: '#f472b6',
    glow: '#fbcfe8',
    chainCol: '#9d174d',
  },
  toybox: {
    spikeStyle: 'candy',
    pendulumStyle: 'toyBlock',
    jetStyle: 'cream',
    metalDark: '#1d4ed8',
    metalMid: '#ef4444',
    metalHi: '#fde047',
    accent: '#facc15',
    glow: '#fef08a',
    chainCol: '#3b82f6',
  },
  castle: {
    spikeStyle: 'steelBarbed',
    pendulumStyle: 'ironSpiked',
    jetStyle: 'fire',
    metalDark: '#18181b',
    metalMid: '#52525b',
    metalHi: '#e4e4e7',
    accent: '#dc2626',
    glow: '#fca5a5',
    chainCol: '#71717a',
  },
  crystal: {
    spikeStyle: 'crystalShard',
    pendulumStyle: 'crystalMace',
    jetStyle: 'plasma',
    metalDark: '#3b0764',
    metalMid: '#9333ea',
    metalHi: '#f5d0fe',
    accent: '#e879f9',
    glow: '#f0abfc',
    chainCol: '#a855f7',
  },
  school: {
    spikeStyle: 'pencilTips',
    pendulumStyle: 'schoolBell',
    jetStyle: 'steam',
    metalDark: '#713f12',
    metalMid: '#eab308',
    metalHi: '#fef9c3',
    accent: '#f43f5e',
    glow: '#fde047',
    chainCol: '#a16207',
  },
  office: {
    spikeStyle: 'pencilTips',
    pendulumStyle: 'brassGear',
    jetStyle: 'steam',
    metalDark: '#1e293b',
    metalMid: '#64748b',
    metalHi: '#f1f5f9',
    accent: '#0ea5e9',
    glow: '#7dd3fc',
    chainCol: '#94a3b8',
  },
  prison: {
    spikeStyle: 'steelBarbed',
    pendulumStyle: 'ironSpiked',
    jetStyle: 'steam',
    metalDark: '#111827',
    metalMid: '#374151',
    metalHi: '#9ca3af',
    accent: '#f97316',
    glow: '#fdba74',
    chainCol: '#4b5563',
  },
  pyramid: {
    spikeStyle: 'goldenSpear',
    pendulumStyle: 'royalMace',
    jetStyle: 'fire',
    metalDark: '#451a03',
    metalMid: '#d97706',
    metalHi: '#fef08a',
    accent: '#06b6d4',
    glow: '#fde047',
    chainCol: '#b45309',
  },
  steampunk: {
    spikeStyle: 'steelBarbed',
    pendulumStyle: 'brassGear',
    jetStyle: 'steam',
    metalDark: '#431407',
    metalMid: '#b45309',
    metalHi: '#fcd34d',
    accent: '#ea580c',
    glow: '#fed7aa',
    chainCol: '#92400e',
  },
  library: {
    spikeStyle: 'goldenSpear',
    pendulumStyle: 'schoolBell',
    jetStyle: 'voidMist',
    metalDark: '#2e1065',
    metalMid: '#7e22ce',
    metalHi: '#fde68a',
    accent: '#c084fc',
    glow: '#e9d5ff',
    chainCol: '#a16207',
  },
  volcano: {
    spikeStyle: 'obsidianLava',
    pendulumStyle: 'lavaCore',
    jetStyle: 'fire',
    metalDark: '#1c1917',
    metalMid: '#44403c',
    metalHi: '#fb923c',
    accent: '#ef4444',
    glow: '#fde047',
    chainCol: '#57534e',
  },
  alien: {
    spikeStyle: 'neonPlasma',
    pendulumStyle: 'neonOrb',
    jetStyle: 'plasma',
    metalDark: '#064e3b',
    metalMid: '#10b981',
    metalHi: '#bef264',
    accent: '#a3e635',
    glow: '#d9f99d',
    chainCol: '#047857',
  },
  cyber: {
    spikeStyle: 'neonPlasma',
    pendulumStyle: 'neonOrb',
    jetStyle: 'plasma',
    metalDark: '#0f172a',
    metalMid: '#1e293b',
    metalHi: '#22d3ee',
    accent: '#ec4899',
    glow: '#67e8f9',
    chainCol: '#0891b2',
  },
  ocean: {
    spikeStyle: 'coral',
    pendulumStyle: 'seaUrchin',
    jetStyle: 'frost',
    metalDark: '#082f49',
    metalMid: '#0284c7',
    metalHi: '#67e8f9',
    accent: '#fb7185',
    glow: '#a5f3fc',
    chainCol: '#0369a1',
  },
  astral: {
    spikeStyle: 'crystalShard',
    pendulumStyle: 'neonOrb',
    jetStyle: 'voidMist',
    metalDark: '#17123b',
    metalMid: '#4338ca',
    metalHi: '#e0e7ff',
    accent: '#facc15',
    glow: '#c7d2fe',
    chainCol: '#6366f1',
  },
  graveyard: {
    spikeStyle: 'boneFang',
    pendulumStyle: 'boneSkull',
    jetStyle: 'voidMist',
    metalDark: '#1f2421',
    metalMid: '#64748b',
    metalHi: '#e2e8f0',
    accent: '#34d399',
    glow: '#a7f3d0',
    chainCol: '#475569',
  },
  palace: {
    spikeStyle: 'paleThorn',
    pendulumStyle: 'royalMace',
    jetStyle: 'voidMist',
    metalDark: '#334155',
    metalMid: '#cbd5e1',
    metalHi: '#ffffff',
    accent: '#f8fafc',
    glow: '#e2e8f0',
    chainCol: '#94a3b8',
  },
  matrix: {
    spikeStyle: 'neonPlasma',
    pendulumStyle: 'neonOrb',
    jetStyle: 'plasma',
    metalDark: '#052e16',
    metalMid: '#15803d',
    metalHi: '#86efac',
    accent: '#22c55e',
    glow: '#bbf7d0',
    chainCol: '#16a34a',
  },
};

export function getBiomeTrapSkin(biome: BiomeDef): BiomeTrapSkin {
  const style = biome?.backdropStyle;
  const skin =
    style && Object.prototype.hasOwnProperty.call(BIOME_TRAP_SKINS, style)
      ? BIOME_TRAP_SKINS[style]
      : undefined;
  if (skin) return skin;
  return {
    spikeStyle: 'steelBarbed',
    pendulumStyle: 'ironSpiked',
    jetStyle: 'fire',
    metalDark: biome.palette.rockDark,
    metalMid: biome.palette.rock,
    metalHi: biome.palette.rockTrim,
    accent: biome.palette.midAccent,
    glow: biome.palette.sporeA,
    chainCol: biome.palette.rock,
  };
}

// ============================================================================
// 4. Crisp 60-FPS Pixel-Art Renderers
// ============================================================================

const OUTLINE = '#130d14';

interface JetColorPalette {
  outer: string;
  mid: string;
  core: string;
  spark: string;
}

const JET_PALETTES: Record<JetSkinStyle, JetColorPalette> = {
  fire: { outer: '#dc2626', mid: '#f97316', core: '#fef08a', spark: '#ffffff' },
  frost: { outer: '#0284c7', mid: '#38bdf8', core: '#e0f2fe', spark: '#ffffff' },
  poison: { outer: '#15803d', mid: '#84cc16', core: '#ecfccb', spark: '#fef08a' },
  steam: { outer: '#64748b', mid: '#cbd5e1', core: '#f8fafc', spark: '#ffffff' },
  plasma: { outer: '#9333ea', mid: '#22d3ee', core: '#ecfeff', spark: '#ffffff' },
  cream: { outer: '#ec4899', mid: '#f9a8d4', core: '#fff1f2', spark: '#fde047' },
  sakuraWind: { outer: '#be185d', mid: '#f472b6', core: '#fce7f3', spark: '#ffffff' },
  voidMist: { outer: '#312e81', mid: '#818cf8', core: '#e0e7ff', spark: '#c4b5fd' },
};

function drawTriangle(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  fill: string
) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
  ctx.fill();
}

function drawCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string
) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draws a crisp pure-integer-pixel 1px high-contrast warning rim (full or corner brackets).
 * Zero shadowBlur, zero per-frame allocations.
 */
function drawPixelWarningRim(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  cornerLen = 0
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(2, Math.round(w));
  const rh = Math.max(2, Math.round(h));
  ctx.fillStyle = color;
  if (cornerLen <= 0 || cornerLen * 2 >= Math.min(rw, rh)) {
    ctx.fillRect(rx, ry, rw, 1);
    ctx.fillRect(rx, ry + rh - 1, rw, 1);
    ctx.fillRect(rx, ry, 1, rh);
    ctx.fillRect(rx + rw - 1, ry, 1, rh);
    return;
  }
  const c = Math.max(2, Math.round(cornerLen));
  // Top-left
  ctx.fillRect(rx, ry, c, 1);
  ctx.fillRect(rx, ry, 1, c);
  // Top-right
  ctx.fillRect(rx + rw - c, ry, c, 1);
  ctx.fillRect(rx + rw - 1, ry, 1, c);
  // Bottom-left
  ctx.fillRect(rx, ry + rh - 1, c, 1);
  ctx.fillRect(rx, ry + rh - c, 1, c);
  // Bottom-right
  ctx.fillRect(rx + rw - c, ry + rh - 1, c, 1);
  ctx.fillRect(rx + rw - 1, ry + rh - c, 1, c);
}

/**
 * Draws 8 crisp integer-pixel 2x2 warning ticks spaced evenly on a ring of `radius`.
 * Zero shadowBlur, zero per-frame allocations.
 */
function drawPixelWarningRingTicks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  phaseRad: number,
  primaryCol: string,
  altCol: string
): void {
  const rcx = Math.round(cx);
  const rcy = Math.round(cy);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + phaseRad;
    const tx = rcx + Math.round(Math.cos(a) * radius) - 1;
    const ty = rcy + Math.round(Math.sin(a) * radius) - 1;
    ctx.fillStyle = i % 2 === 0 ? primaryCol : altCol;
    ctx.fillRect(tx, ty, 2, 2);
  }
}

/**
 * Renders biome-skinned floor spikes (icicles, peppermint candy, neon plasma, thorny vines,
 * #2 pencil tips, molten obsidian, coral needles, golden spears, crystal shards, bone fangs, pale thorns).
 */
export function drawBiomeSpikes(
  ctx: CanvasRenderingContext2D,
  sp: { x: number; y: number; w: number; h: number; dir?: 'up' | 'down' },
  biome: BiomeDef,
  now: number
): void {
  if (sp.w <= 0 || sp.h <= 0) return;

  const skin = getBiomeTrapSkin(biome);
  const x0 = Math.round(sp.x);
  const y0 = Math.round(sp.y);
  const w = Math.round(sp.w);
  const h = Math.round(sp.h);
  const bot = y0 + h;

  const step = skin.spikeStyle === 'pencilTips' ? 7 : 8;
  const count = Math.max(1, Math.floor(w / step));
  const toothW = w / count;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);

  ctx.save();
  try {
  if (sp.dir === 'down') {
    ctx.translate(0, y0 * 2 + h);
    ctx.scale(1, -1);
  }

  switch (skin.spikeStyle) {
    case 'vineThorn': {
      // Tangled briar base
      rect(ctx, x0, bot - 3, w, 3, skin.metalDark);
      rect(ctx, x0, bot - 2, w, 1, skin.metalMid);
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        const lean = i % 2 === 0 ? -1.5 : 1.5;
        const tipY = y0 + (i % 3 === 1 ? 2 : 0);
        // Dark outline thorn
        drawTriangle(ctx, lx, bot - 1, cx + lean, tipY - 1, lx + toothW, bot - 1, OUTLINE);
        // Thorn body
        drawTriangle(ctx, lx + 1, bot - 1, cx + lean, tipY, lx + toothW - 1, bot - 1, skin.metalMid);
        // Lit side edge
        drawTriangle(ctx, lx + 1, bot - 1, cx + lean, tipY, cx, bot - 1, skin.metalHi);
        // Tiny glowing spore/rose bud on alternating briars
        if (i % 3 === 0) {
          rect(ctx, cx - 1, bot - 4, 2, 2, skin.accent);
          rect(ctx, cx, bot - 4, 1, 1, skin.glow);
        }
      }
      break;
    }

    case 'icicle': {
      // Frosty snow base
      rect(ctx, x0, bot - 2, w, 2, '#e0f2fe');
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        const tipY = y0 + (i % 2 === 0 ? 0 : 2);
        drawTriangle(ctx, lx, bot - 1, cx, tipY - 1, lx + toothW, bot - 1, '#0c4a6e');
        drawTriangle(ctx, lx + 1, bot - 1, cx, tipY, lx + toothW - 1, bot - 1, '#38bdf8');
        drawTriangle(ctx, lx + 1, bot - 1, cx, tipY, cx, bot - 1, '#bae6fd');
        // Translucent white frost edge + glint
        rect(ctx, Math.round(cx - 1), Math.round(tipY + 1), 1, Math.max(2, h - 4), '#ffffff');
        if (Math.sin(now * 0.005 + i * 1.9) > 0.72) {
          rect(ctx, Math.round(cx - 1), Math.round(tipY), 2, 2, '#ffffff');
        }
      }
      break;
    }

    case 'candy': {
      // Frosting trim base
      rect(ctx, x0, bot - 3, w, 3, '#fff1f2');
      rect(ctx, x0, bot - 1, w, 1, skin.metalDark);
      const isToy = biome.backdropStyle === 'toybox';
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        const tipY = y0 + (i % 2 === 1 ? 1 : 0);
        const primary = isToy ? (i % 3 === 0 ? '#ef4444' : i % 3 === 1 ? '#3b82f6' : '#facc15') : '#f43f5e';
        const stripe = isToy ? '#ffffff' : '#fff1f2';
        drawTriangle(ctx, lx, bot - 2, cx, tipY - 1, lx + toothW, bot - 2, OUTLINE);
        drawTriangle(ctx, lx + 1, bot - 2, cx, tipY, lx + toothW - 1, bot - 2, primary);
        // Peppermint candy bands
        const midY = Math.round((tipY + bot - 2) * 0.5);
        rect(ctx, Math.round(cx - 2), midY, 4, 2, stripe);
        rect(ctx, Math.round(cx - 1), Math.round(tipY + 2), 2, 2, stripe);
        rect(ctx, Math.round(cx), Math.round(tipY), 1, 2, '#ffffff');
      }
      break;
    }

    case 'neonPlasma': {
      // Tech emitter rail
      bevelRect(ctx, x0, bot - 3, w, 3, skin.metalDark, OUTLINE);
      rect(ctx, x0 + 1, bot - 2, Math.max(0, w - 2), 1, skin.metalHi);
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        const flicker = Math.sin(now * 0.014 + i * 1.4) * 1.2;
        const tipY = y0 + Math.max(0, flicker);
        // Soft energy bloom
        ctx.globalAlpha = 0.28 + 0.16 * pulse;
        drawTriangle(ctx, lx - 1, bot - 2, cx, tipY - 2, lx + toothW + 1, bot - 2, skin.metalHi);
        // Main laser spike
        ctx.globalAlpha = 0.92;
        drawTriangle(ctx, lx + 1, bot - 2, cx, tipY, lx + toothW - 1, bot - 2, skin.accent);
        // White-hot inner core
        ctx.globalAlpha = 1;
        drawTriangle(ctx, cx - 1.5, bot - 2, cx, tipY + 2, cx + 1.5, bot - 2, '#ffffff');
      }
      break;
    }

    case 'pencilTips': {
      // Desk ruler / trim bar
      rect(ctx, x0, bot - 2, w, 2, skin.metalDark);
      const isOffice = biome.backdropStyle === 'office';
      for (let i = 0; i < count; i++) {
        const lx = Math.round(x0 + i * toothW);
        const pw = Math.max(4, Math.round(toothW) - 1);
        const cx = lx + pw * 0.5;
        const shaftH = Math.max(3, Math.round(h * 0.45));
        const shaftY = bot - shaftH;
        const shaftCol = isOffice ? (i % 2 === 0 ? '#64748b' : '#0ea5e9') : '#eab308';
        const shaftHi = isOffice ? '#e2e8f0' : '#fef08a';
        // Wooden / metallic shaft
        rect(ctx, lx, shaftY, pw, shaftH - 1, OUTLINE);
        rect(ctx, lx + 1, shaftY, Math.max(1, pw - 2), shaftH - 2, shaftCol);
        rect(ctx, lx + 1, shaftY, 1, shaftH - 2, shaftHi);
        // Shaved wood cone
        drawTriangle(ctx, lx, shaftY, cx, y0, lx + pw, shaftY, '#f5d0a9');
        drawTriangle(ctx, lx + 1, shaftY, cx, y0, cx, shaftY, '#fde6c8');
        // Sharp graphite tip
        const leadY = y0 + Math.max(2, Math.round((shaftY - y0) * 0.4));
        drawTriangle(ctx, cx - 1.5, leadY, cx, y0, cx + 1.5, leadY, '#1e293b');
      }
      break;
    }

    case 'obsidianLava': {
      // Glowing ember floor strip
      rect(ctx, x0, bot - 3, w, 3, '#7f1d1d');
      rect(ctx, x0, bot - 2, w, 1, pulse > 0.5 ? '#f97316' : '#ef4444');
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        const tipY = y0 + (i % 2 === 0 ? 0 : 2);
        drawTriangle(ctx, lx, bot - 1, cx, tipY - 1, lx + toothW, bot - 1, '#0c0a09');
        drawTriangle(ctx, lx + 1, bot - 1, cx, tipY, lx + toothW - 1, bot - 1, '#292524');
        // Molten glowing vein inside obsidian
        drawTriangle(ctx, cx - 1.5, bot - 2, cx, tipY + 3, cx + 1.5, bot - 2, '#f97316');
        rect(ctx, Math.round(cx), Math.round(bot - 4), 1, 3, '#fef08a');
        rect(ctx, Math.round(cx - 1), Math.round(tipY + 1), 1, 2, '#fb923c');
      }
      break;
    }

    case 'coral': {
      rect(ctx, x0, bot - 3, w, 3, '#0c4a6e');
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        const tipY = y0 + (i % 2 === 0 ? 0 : 2);
        const col = i % 2 === 0 ? '#fb7185' : '#22d3ee';
        const hi = i % 2 === 0 ? '#fecdd3' : '#cffafe';
        drawTriangle(ctx, lx, bot - 1, cx, tipY - 1, lx + toothW, bot - 1, '#082f49');
        drawTriangle(ctx, lx + 1, bot - 1, cx, tipY, lx + toothW - 1, bot - 1, col);
        // Side coral spur
        rect(ctx, Math.round(cx + (i % 2 === 0 ? 1 : -2)), Math.round(tipY + 4), 2, 2, col);
        rect(ctx, Math.round(cx), Math.round(tipY), 1, 2, hi);
      }
      break;
    }

    case 'goldenSpear': {
      // Ornate gilded base bar
      bevelRect(ctx, x0, bot - 3, w, 3, skin.metalDark, OUTLINE);
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        // Spear shaft collar
        rect(ctx, Math.round(cx - 2), bot - 5, 4, 3, skin.metalMid);
        rect(ctx, Math.round(cx - 2), bot - 5, 4, 1, skin.accent);
        // Spearhead
        drawTriangle(ctx, lx + 0.5, bot - 4, cx, y0 - 1, lx + toothW - 0.5, bot - 4, OUTLINE);
        drawTriangle(ctx, lx + 1.5, bot - 4, cx, y0, lx + toothW - 1.5, bot - 4, skin.metalMid);
        drawTriangle(ctx, lx + 1.5, bot - 4, cx, y0, cx, bot - 4, skin.metalHi);
        rect(ctx, Math.round(cx), Math.round(y0 + 1), 1, 2, '#ffffff');
      }
      break;
    }

    case 'crystalShard': {
      rect(ctx, x0, bot - 2, w, 2, skin.metalDark);
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        const tipY = y0 + (i % 3 === 1 ? 2 : 0);
        // Main faceted shard
        drawTriangle(ctx, lx, bot - 1, cx, tipY - 1, lx + toothW, bot - 1, OUTLINE);
        drawTriangle(ctx, lx + 1, bot - 1, cx, tipY, cx, bot - 1, skin.metalHi);
        drawTriangle(ctx, cx, bot - 1, cx, tipY, lx + toothW - 1, bot - 1, skin.metalMid);
        // Secondary side crystallet
        drawTriangle(ctx, cx, bot - 1, lx + toothW - 1, tipY + 4, lx + toothW, bot - 1, skin.accent);
        if (Math.sin(now * 0.007 + i * 2.1) > 0.68) {
          rect(ctx, Math.round(cx - 1), Math.round(tipY), 2, 2, '#ffffff');
        }
      }
      break;
    }

    case 'boneFang': {
      rect(ctx, x0, bot - 3, w, 3, '#1f2421');
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        const curve = i % 2 === 0 ? -1 : 1;
        const tipY = y0 + (i % 2 === 0 ? 0 : 2);
        drawTriangle(ctx, lx, bot - 1, cx + curve, tipY - 1, lx + toothW, bot - 1, OUTLINE);
        drawTriangle(ctx, lx + 1, bot - 1, cx + curve, tipY, lx + toothW - 1, bot - 1, '#cbd5e1');
        drawTriangle(ctx, lx + 1, bot - 1, cx + curve, tipY, cx, bot - 1, '#f8fafc');
        if (i % 3 === 1) {
          ctx.globalAlpha = 0.45 + 0.35 * pulse;
          rect(ctx, Math.round(cx - 1), Math.round(bot - 4), 2, 2, skin.accent);
          ctx.globalAlpha = 1;
        }
      }
      break;
    }

    case 'paleThorn': {
      // Hollow Knight White Palace / Sakura lacquered thorn base
      rect(ctx, x0, bot - 2, w, 2, skin.metalDark);
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        const sway = i % 2 === 0 ? -1.5 : 1.5;
        const tipY = y0 + (i % 2 === 1 ? 1 : 0);
        drawTriangle(ctx, lx, bot - 1, cx + sway, tipY - 1, lx + toothW, bot - 1, OUTLINE);
        drawTriangle(ctx, lx + 1, bot - 1, cx + sway, tipY, lx + toothW - 1, bot - 1, skin.metalMid);
        drawTriangle(ctx, lx + 1, bot - 1, cx + sway, tipY, cx, bot - 1, skin.metalHi);
        rect(ctx, Math.round(cx + sway), Math.round(tipY), 1, 2, '#ffffff');
      }
      break;
    }

    case 'steelBarbed':
    default: {
      // Riveted iron plate base
      bevelRect(ctx, x0, bot - 3, w, 3, skin.metalDark, OUTLINE);
      for (let i = 0; i < count; i++) {
        const lx = x0 + i * toothW;
        const cx = lx + toothW * 0.5;
        drawTriangle(ctx, lx, bot - 2, cx, y0 - 1, lx + toothW, bot - 2, OUTLINE);
        drawTriangle(ctx, lx + 1, bot - 2, cx, y0, lx + toothW - 1, bot - 2, skin.metalMid);
        drawTriangle(ctx, lx + 1, bot - 2, cx, y0, cx, bot - 2, skin.metalHi);
        // Steel barb notch + danger glint
        rect(ctx, Math.round(cx - 2), Math.round(y0 + h * 0.45), 4, 1, skin.metalDark);
        rect(ctx, Math.round(cx), Math.round(y0), 1, 2, skin.accent);
      }
      break;
    }
  }

  // Universal crisp integer-pixel hazard crest rim & travelling metallic glint tick
  // so spike hitboxes always pop cleanly against both dark caverns and bright floors
  const glintIdx = Math.floor(now / 150) % count;
  for (let i = 0; i < count; i++) {
    const tcx = Math.round(x0 + (i + 0.5) * toothW);
    if (i === glintIdx) {
      rect(ctx, tcx - 1, y0 - 1, 2, 2, '#ffffff');
      rect(ctx, tcx - 2, y0, 1, 1, skin.glow);
      rect(ctx, tcx + 1, y0, 1, 1, skin.glow);
    } else if (i % 2 === 0) {
      ctx.globalAlpha = 0.65;
      rect(ctx, tcx, y0, 1, 1, skin.glow);
      ctx.globalAlpha = 1;
    }
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Renders a biome-skinned rotating sawblade (clockwork brass gear, neon holographic saw,
 * snowflake blade, candy swirl disc, volcanic obsidian-magma saw, White Palace pale buzzsaw, etc.).
 */
export function drawBiomeSawblade(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  biome: BiomeDef,
  now: number
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const r = Number.isFinite(radius) ? Math.max(6, radius) : 14;
  const skin = getBiomeTrapSkin(biome);
  const cx = Math.round(x);
  const cy = Math.round(y);
  const spin = safeNow * 0.0085;
  const pulse = 0.5 + 0.5 * Math.sin(safeNow * 0.009);

  ctx.save();
  try {
  ctx.translate(cx, cy);

  // Subtle non-rotating danger aura + crisp integer-pixel counter-rotating warning rim ticks
  ctx.globalAlpha = 0.2 + 0.1 * pulse;
  drawCircle(ctx, 0, 0, r + 3, skin.glow);
  ctx.globalAlpha = 0.85;
  drawPixelWarningRingTicks(ctx, 0, 0, r + 3, -spin * 0.45, '#ffffff', skin.glow);
  // 4 static cardinal 1px danger boundary bracket pips marking exact outer saw reach
  ctx.globalAlpha = 0.55 + 0.35 * pulse;
  rect(ctx, -1, -Math.round(r) - 4, 2, 1, '#ffffff');
  rect(ctx, -1, Math.round(r) + 3, 2, 1, '#ffffff');
  rect(ctx, -Math.round(r) - 4, -1, 1, 2, '#ffffff');
  rect(ctx, Math.round(r) + 3, -1, 1, 2, '#ffffff');
  ctx.globalAlpha = 1;

  ctx.rotate(spin);

  if (skin.spikeStyle === 'neonPlasma') {
    // Cyber / Matrix / Alien holographic energy saw
    const teeth = 10;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const a2 = a + 0.36;
      const tipA = a + 0.16;
      drawTriangle(
        ctx,
        Math.cos(a) * (r * 0.62),
        Math.sin(a) * (r * 0.62),
        Math.cos(tipA) * (r + 2),
        Math.sin(tipA) * (r + 2),
        Math.cos(a2) * (r * 0.62),
        Math.sin(a2) * (r * 0.62),
        skin.metalHi
      );
    }
    drawCircle(ctx, 0, 0, r * 0.74, OUTLINE);
    drawCircle(ctx, 0, 0, r * 0.64, skin.metalDark);
    ctx.strokeStyle = skin.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
    ctx.stroke();
    // Glowing neon core
    drawCircle(ctx, 0, 0, Math.max(2.5, r * 0.22), '#ffffff');
  } else if (skin.pendulumStyle === 'brassGear') {
    // Steampunk / Office clockwork gear buzzsaw
    const teeth = 10;
    for (let i = 0; i < teeth; i++) {
      ctx.save();
      try {
        ctx.rotate((i / teeth) * Math.PI * 2);
        rect(ctx, -3, -r - 1, 6, 5, OUTLINE);
        rect(ctx, -2, -r, 4, 4, skin.metalHi);
      } finally {
        ctx.restore();
      }
    }
    drawCircle(ctx, 0, 0, r * 0.78, OUTLINE);
    drawCircle(ctx, 0, 0, r * 0.7, skin.metalMid);
    drawCircle(ctx, 0, 0, r * 0.48, skin.metalDark);
    // 4 brass cross-spokes
    rect(ctx, -r * 0.65, -2, r * 1.3, 4, skin.metalHi);
    rect(ctx, -2, -r * 0.65, 4, r * 1.3, skin.metalHi);
    // Center copper axle
    drawCircle(ctx, 0, 0, Math.max(3, r * 0.24), OUTLINE);
    drawCircle(ctx, 0, 0, Math.max(2, r * 0.16), skin.accent);
  } else if (skin.spikeStyle === 'icicle') {
    // Snowfield crystalline 6-arm snowflake blade
    const arms = 6;
    for (let i = 0; i < arms; i++) {
      ctx.save();
      try {
        ctx.rotate((i / arms) * Math.PI * 2);
        drawTriangle(ctx, -3, 0, 0, -r - 2, 3, 0, '#0c4a6e');
        drawTriangle(ctx, -2, 0, 0, -r - 1, 2, 0, '#bae6fd');
        // Snowflake branch barbs
        rect(ctx, -4, -r * 0.62, 8, 2, '#e0f2fe');
      } finally {
        ctx.restore();
      }
    }
    drawCircle(ctx, 0, 0, r * 0.46, '#0284c7');
    drawCircle(ctx, 0, 0, r * 0.3, '#e0f2fe');
    drawCircle(ctx, 0, 0, Math.max(2, r * 0.14), '#ffffff');
  } else if (skin.spikeStyle === 'candy') {
    // Candy / Toybox swirled peppermint disc
    const teeth = 12;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      drawCircle(
        ctx,
        Math.cos(a) * (r * 0.82),
        Math.sin(a) * (r * 0.82),
        Math.max(2.5, r * 0.24),
        i % 2 === 0 ? skin.accent : '#ffffff'
      );
    }
    drawCircle(ctx, 0, 0, r * 0.78, OUTLINE);
    drawCircle(ctx, 0, 0, r * 0.72, '#fff1f2');
    // Pinwheel wedges
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? skin.metalMid : skin.accent;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 0.68, a, a + Math.PI / 6);
      ctx.closePath();
      ctx.fill();
    }
    drawCircle(ctx, 0, 0, Math.max(2.5, r * 0.22), '#ffffff');
  } else if (skin.spikeStyle === 'obsidianLava') {
    // Volcano obsidian magma buzzsaw
    const teeth = 10;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const a2 = a + 0.42;
      const tipA = a + 0.1;
      drawTriangle(
        ctx,
        Math.cos(a) * (r * 0.66),
        Math.sin(a) * (r * 0.66),
        Math.cos(tipA) * (r + 2),
        Math.sin(tipA) * (r + 2),
        Math.cos(a2) * (r * 0.66),
        Math.sin(a2) * (r * 0.66),
        '#f97316'
      );
      drawTriangle(
        ctx,
        Math.cos(a) * (r * 0.66),
        Math.sin(a) * (r * 0.66),
        Math.cos(tipA) * (r * 0.96),
        Math.sin(tipA) * (r * 0.96),
        Math.cos(a2) * (r * 0.66),
        Math.sin(a2) * (r * 0.66),
        '#292524'
      );
    }
    drawCircle(ctx, 0, 0, r * 0.72, '#0c0a09');
    drawCircle(ctx, 0, 0, r * 0.56, '#44403c');
    drawCircle(ctx, 0, 0, r * 0.34, '#ef4444');
    drawCircle(ctx, 0, 0, r * 0.18, '#fef08a');
  } else {
    // Honed razor buzzsaw (White Palace pale silver, castle steel, crystal, coral, bone, etc.)
    const teeth = 12;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const a2 = a + 0.36;
      const tipA = a + 0.06;
      // Dark tooth outline
      drawTriangle(
        ctx,
        Math.cos(a) * (r * 0.64),
        Math.sin(a) * (r * 0.64),
        Math.cos(tipA) * (r + 2),
        Math.sin(tipA) * (r + 2),
        Math.cos(a2) * (r * 0.64),
        Math.sin(a2) * (r * 0.64),
        OUTLINE
      );
      // Gleaming edge
      drawTriangle(
        ctx,
        Math.cos(a) * (r * 0.66),
        Math.sin(a) * (r * 0.66),
        Math.cos(tipA) * (r + 0.6),
        Math.sin(tipA) * (r + 0.6),
        Math.cos(a2) * (r * 0.66),
        Math.sin(a2) * (r * 0.66),
        skin.metalHi
      );
    }

    drawCircle(ctx, 0, 0, r * 0.74, OUTLINE);
    drawCircle(ctx, 0, 0, r * 0.66, skin.metalMid);
    drawCircle(ctx, 0, 0, r * 0.46, skin.metalDark);

    // Metallic concentric motion-glint ring
    ctx.strokeStyle = skin.metalHi;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, Math.PI, Math.PI * 1.7);
    ctx.stroke();

    // Bolted center hub
    drawCircle(ctx, 0, 0, Math.max(3, r * 0.24), OUTLINE);
    drawCircle(ctx, 0, 0, Math.max(2, r * 0.16), skin.accent);
  }
  } finally {
    ctx.restore();
  }
}

// ----------------------------------------------------------------------------
// Internal Trap Sub-Renderers
// ----------------------------------------------------------------------------

function drawPixelChain(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  skin: BiomeTrapSkin
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) return;

  const step = 6;
  const steps = Math.max(1, Math.floor(dist / step));
  const ux = dx / dist;
  const uy = dy / dist;

  for (let i = 0; i <= steps; i++) {
    const px = x1 + ux * i * step;
    const py = y1 + uy * i * step;
    if (i % 2 === 0) {
      rect(ctx, px - 2, py - 2, 4, 4, OUTLINE);
      rect(ctx, px - 1, py - 1, 2, 2, skin.chainCol);
      rect(ctx, px - 1, py - 1, 1, 1, skin.metalHi);
    } else {
      rect(ctx, px - 1.5, py - 1.5, 3, 3, OUTLINE);
      rect(ctx, px - 0.5, py - 0.5, 2, 2, skin.metalDark);
    }
  }
}

function drawPendulumTrap(
  ctx: CanvasRenderingContext2D,
  trap: PendulumTrap,
  skin: BiomeTrapSkin,
  now: number
) {
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const reducedMotion = isPixelcoreReducedMotion();
  const pos = getPendulumBallPos(trap, safeNow);
  const bx = Math.round(pos.x);
  const by = Math.round(pos.y);
  const r = Number.isFinite(trap.ballRadius) ? Math.max(8, trap.ballRadius) : 14;
  const safeSpeed = Number.isFinite(trap.speed) ? trap.speed : 0;
  const safePhase = Number.isFinite(trap.phase) ? trap.phase : 0;
  const safeMaxAngle = Number.isFinite(trap.maxAngle) ? trap.maxAngle : 0;
  const safePivotX = Number.isFinite(trap.pivotX) ? trap.pivotX : 0;
  const safePivotY = Number.isFinite(trap.pivotY) ? trap.pivotY : 0;
  const safeArmLength = Number.isFinite(trap.armLength) ? trap.armLength : 0;
  const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(safeNow * 0.008);
  const swingArg = safeNow * 0.001 * safeSpeed + safePhase;
  const velCos = Math.cos(swingArg);
  const speedNorm = Math.abs(velCos); // 0 at apex turnaround, 1 at fastest bottom sweep
  const nearApex = speedNorm < 0.34;
  const highSpeed = speedNorm > 0.68;

  // 0. Subtle crisp integer-pixel swing arc trajectory & apex turnaround end-stop ticks
  ctx.save();
  try {
    const arcSteps = 6;
    for (let i = 0; i <= arcSteps; i++) {
      const frac = i / arcSteps; // 0..1
      const a = -safeMaxAngle + frac * (safeMaxAngle * 2);
      const ax = Math.round(safePivotX + Math.sin(a) * safeArmLength);
      const ay = Math.round(safePivotY + Math.cos(a) * safeArmLength);
      const isEnd = i === 0 || i === arcSteps;
      if (isEnd) {
        const approachingThisEnd =
          nearApex && ((i === 0 && pos.angle < 0) || (i === arcSteps && pos.angle > 0));
        ctx.globalAlpha = approachingThisEnd ? 0.92 : 0.42;
        rect(ctx, ax - 1, ay - 2, 2, 4, approachingThisEnd ? '#ffffff' : skin.glow);
        rect(ctx, ax - 2, ay - 1, 4, 2, approachingThisEnd ? skin.glow : skin.accent);
      } else {
        ctx.globalAlpha = 0.24;
        rect(ctx, ax - 1, ay - 1, 2, 2, skin.glow);
      }
    }
  } finally {
    ctx.restore();
  }

  // 1. Carved ceiling mount bracket + turnaround warning rim tick near apex
  bevelRect(ctx, safePivotX - 10, safePivotY - 5, 20, 10, skin.metalMid, OUTLINE);
  rect(ctx, safePivotX - 8, safePivotY - 3, 16, 2, skin.metalDark);
  rect(ctx, safePivotX - 2, safePivotY - 2, 4, 4, nearApex ? '#ffffff' : skin.accent);
  if (nearApex) {
    drawPixelWarningRim(
      ctx,
      safePivotX - 11,
      safePivotY - 6,
      22,
      12,
      reducedMotion || Math.floor(safeNow / 60) % 2 === 0 ? '#ffffff' : skin.glow,
      4
    );
  }

  // 2. Pixel chain links from pivot to wrecking ball
  drawPixelChain(ctx, safePivotX, safePivotY + 2, bx, by, skin);

  // 3. Spiked biome wrecking ball
  ctx.save();
  try {
  ctx.translate(bx, by);

  // Danger aura + crisp integer-pixel outer warning rim ticks (brightens on fast downswing)
  ctx.globalAlpha = 0.2 + 0.12 * pulse + (highSpeed ? 0.1 : 0);
  drawCircle(ctx, 0, 0, r + 5, skin.glow);
  ctx.globalAlpha = highSpeed ? 0.92 : 0.65;
  drawPixelWarningRingTicks(
    ctx,
    0,
    0,
    r + 5,
    -pos.angle * 0.5,
    highSpeed ? '#ffffff' : skin.glow,
    highSpeed ? skin.glow : skin.accent
  );
  ctx.globalAlpha = 1;

  // Rotate slightly with swing angle so ball feels physically chained
  ctx.rotate(-pos.angle * 0.7);

  switch (skin.pendulumStyle) {
    case 'candyCane': {
      // Peppermint jawbreaker with sugar crystal spikes
      const spikes = 8;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        drawTriangle(
          ctx,
          Math.cos(a - 0.22) * (r - 2),
          Math.sin(a - 0.22) * (r - 2),
          Math.cos(a) * (r + 6),
          Math.sin(a) * (r + 6),
          Math.cos(a + 0.22) * (r - 2),
          Math.sin(a + 0.22) * (r - 2),
          i % 2 === 0 ? '#f43f5e' : '#ffffff'
        );
      }
      drawCircle(ctx, 0, 0, r + 1, OUTLINE);
      drawCircle(ctx, 0, 0, r, '#fff1f2');
      // Diagonal peppermint bands
      ctx.save();
      try {
        ctx.beginPath();
        ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
        ctx.clip();
        for (let s = -r * 2; s <= r * 2; s += 7) {
          ctx.fillStyle = '#ec4899';
          ctx.beginPath();
          ctx.moveTo(s, -r);
          ctx.lineTo(s + 3, -r);
          ctx.lineTo(s - 5, r);
          ctx.lineTo(s - 8, r);
          ctx.closePath();
          ctx.fill();
        }
      } finally {
        ctx.restore();
      }
      drawCircle(ctx, -r * 0.32, -r * 0.32, Math.max(2, r * 0.2), '#ffffff');
      break;
    }

    case 'lavaCore': {
      // Cracked volcanic boulder with molten core & magma spikes
      const spikes = 8;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        drawTriangle(
          ctx,
          Math.cos(a - 0.26) * (r - 2),
          Math.sin(a - 0.26) * (r - 2),
          Math.cos(a) * (r + 7),
          Math.sin(a) * (r + 7),
          Math.cos(a + 0.26) * (r - 2),
          Math.sin(a + 0.26) * (r - 2),
          OUTLINE
        );
        drawTriangle(
          ctx,
          Math.cos(a - 0.18) * (r - 2),
          Math.sin(a - 0.18) * (r - 2),
          Math.cos(a) * (r + 5),
          Math.sin(a) * (r + 5),
          Math.cos(a + 0.18) * (r - 2),
          Math.sin(a + 0.18) * (r - 2),
          '#f97316'
        );
      }
      drawCircle(ctx, 0, 0, r + 1, '#0c0a09');
      drawCircle(ctx, 0, 0, r - 1, '#292524');
      // Glowing magma fissures
      ctx.strokeStyle = pulse > 0.5 ? '#fde047' : '#f97316';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.2);
      ctx.lineTo(0, 0);
      ctx.lineTo(r * 0.5, -r * 0.45);
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.2, r * 0.65);
      ctx.stroke();
      drawCircle(ctx, 0, 0, r * 0.28, '#ef4444');
      drawCircle(ctx, 0, 0, r * 0.14, '#fef08a');
      break;
    }

    case 'crystalMace': {
      // Faceted crystalline geode mace
      const spikes = 8;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        drawTriangle(
          ctx,
          Math.cos(a - 0.24) * (r - 2),
          Math.sin(a - 0.24) * (r - 2),
          Math.cos(a) * (r + 7),
          Math.sin(a) * (r + 7),
          Math.cos(a + 0.24) * (r - 2),
          Math.sin(a + 0.24) * (r - 2),
          OUTLINE
        );
        drawTriangle(
          ctx,
          Math.cos(a - 0.16) * (r - 2),
          Math.sin(a - 0.16) * (r - 2),
          Math.cos(a) * (r + 5.5),
          Math.sin(a) * (r + 5.5),
          Math.cos(a + 0.16) * (r - 2),
          Math.sin(a + 0.16) * (r - 2),
          i % 2 === 0 ? skin.metalHi : skin.accent
        );
      }
      drawCircle(ctx, 0, 0, r + 1, OUTLINE);
      drawCircle(ctx, 0, 0, r - 1, skin.metalMid);
      drawTriangle(ctx, -r * 0.6, 0, 0, -r * 0.7, r * 0.5, -r * 0.1, skin.metalHi);
      drawCircle(ctx, -r * 0.25, -r * 0.28, Math.max(2, r * 0.18), '#ffffff');
      break;
    }

    case 'schoolBell': {
      // Giant golden brass bell pendulum
      const bw = r * 1.9;
      const bh = r * 1.7;
      // Bell dome
      drawCircle(ctx, 0, -r * 0.18, r * 0.85, OUTLINE);
      drawCircle(ctx, 0, -r * 0.18, r * 0.76, skin.metalMid);
      // Flared skirt
      drawTriangle(ctx, -r * 0.78, -2, 0, -r * 0.9, r * 0.78, -2, skin.metalMid);
      bevelRect(ctx, -bw * 0.52, -2, bw * 1.04, bh * 0.46, skin.metalHi, OUTLINE);
      rect(ctx, -bw * 0.42, 0, bw * 0.84, 3, skin.accent);
      // Swinging clapper below
      drawCircle(ctx, 0, bh * 0.45, Math.max(3, r * 0.28), OUTLINE);
      drawCircle(ctx, 0, bh * 0.45, Math.max(2, r * 0.18), skin.metalDark);
      // Specular gleam
      rect(ctx, -r * 0.35, -r * 0.55, 3, r * 0.6, '#ffffff');
      break;
    }

    case 'brassGear': {
      // Clockwork brass wrecking wheel
      const teeth = 10;
      for (let i = 0; i < teeth; i++) {
        ctx.save();
        try {
          ctx.rotate((i / teeth) * Math.PI * 2 + now * 0.002);
          rect(ctx, -3, -r - 4, 6, 6, OUTLINE);
          rect(ctx, -2, -r - 3, 4, 4, skin.metalHi);
        } finally {
          ctx.restore();
        }
      }
      drawCircle(ctx, 0, 0, r + 1, OUTLINE);
      drawCircle(ctx, 0, 0, r - 1, skin.metalMid);
      drawCircle(ctx, 0, 0, r * 0.62, skin.metalDark);
      rect(ctx, -r * 0.78, -2, r * 1.56, 4, skin.metalHi);
      rect(ctx, -2, -r * 0.78, 4, r * 1.56, skin.metalHi);
      drawCircle(ctx, 0, 0, Math.max(3, r * 0.28), skin.accent);
      break;
    }

    case 'neonOrb': {
      // Holographic cyber/alien energy orb
      const spikes = 8;
      const rot = now * 0.004;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2 + rot;
        drawTriangle(
          ctx,
          Math.cos(a - 0.18) * (r - 1),
          Math.sin(a - 0.18) * (r - 1),
          Math.cos(a) * (r + 6),
          Math.sin(a) * (r + 6),
          Math.cos(a + 0.18) * (r - 1),
          Math.sin(a + 0.18) * (r - 1),
          skin.metalHi
        );
      }
      drawCircle(ctx, 0, 0, r + 1, OUTLINE);
      drawCircle(ctx, 0, 0, r - 1, skin.metalDark);
      ctx.strokeStyle = skin.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
      ctx.stroke();
      drawCircle(ctx, 0, 0, r * 0.34, skin.metalHi);
      drawCircle(ctx, 0, 0, r * 0.16, '#ffffff');
      break;
    }

    case 'seaUrchin': {
      // Spiny abyssal sea urchin / naval mine
      const spines = 12;
      for (let i = 0; i < spines; i++) {
        const a = (i / spines) * Math.PI * 2;
        drawTriangle(
          ctx,
          Math.cos(a - 0.14) * (r - 2),
          Math.sin(a - 0.14) * (r - 2),
          Math.cos(a) * (r + 7),
          Math.sin(a) * (r + 7),
          Math.cos(a + 0.14) * (r - 2),
          Math.sin(a + 0.14) * (r - 2),
          i % 2 === 0 ? skin.accent : skin.metalHi
        );
      }
      drawCircle(ctx, 0, 0, r + 1, OUTLINE);
      drawCircle(ctx, 0, 0, r - 1, skin.metalDark);
      drawCircle(ctx, 0, 0, r * 0.72, skin.metalMid);
      drawCircle(ctx, -r * 0.25, -r * 0.2, 2.5, skin.glow);
      drawCircle(ctx, r * 0.25, -r * 0.2, 2.5, skin.glow);
      break;
    }

    case 'boneSkull': {
      // Spiked spectral skull mace
      const spikes = 8;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        drawTriangle(
          ctx,
          Math.cos(a - 0.2) * (r - 2),
          Math.sin(a - 0.2) * (r - 2),
          Math.cos(a) * (r + 5.5),
          Math.sin(a) * (r + 5.5),
          Math.cos(a + 0.2) * (r - 2),
          Math.sin(a + 0.2) * (r - 2),
          '#cbd5e1'
        );
      }
      drawCircle(ctx, 0, 0, r + 1, OUTLINE);
      drawCircle(ctx, 0, 0, r - 1, '#e2e8f0');
      drawCircle(ctx, 0, -r * 0.1, r * 0.75, '#f8fafc');
      // Glowing eye sockets
      rect(ctx, -r * 0.45, -r * 0.25, Math.max(3, r * 0.3), Math.max(3, r * 0.3), OUTLINE);
      rect(ctx, r * 0.15, -r * 0.25, Math.max(3, r * 0.3), Math.max(3, r * 0.3), OUTLINE);
      rect(ctx, -r * 0.38, -r * 0.18, 2, 2, skin.accent);
      rect(ctx, r * 0.22, -r * 0.18, 2, 2, skin.accent);
      // Jaw teeth
      rect(ctx, -r * 0.3, r * 0.3, r * 0.6, 2, OUTLINE);
      break;
    }

    case 'toyBlock': {
      // Spiked bright toybox block
      const s = r * 1.65;
      const half = s * 0.5;
      // Corner spikes
      drawTriangle(ctx, -half, -half + 4, -half - 5, -half - 5, -half + 4, -half, '#facc15');
      drawTriangle(ctx, half, -half + 4, half + 5, -half - 5, half - 4, -half, '#facc15');
      drawTriangle(ctx, -half, half - 4, -half - 5, half + 5, -half + 4, half, '#facc15');
      drawTriangle(ctx, half, half - 4, half + 5, half + 5, half - 4, half, '#facc15');
      bevelRect(ctx, -half, -half, s, s, '#ef4444', OUTLINE);
      bevelRect(ctx, -half + 3, -half + 3, s - 6, s - 6, '#3b82f6', OUTLINE);
      rect(ctx, -3, -3, 6, 6, '#fde047');
      break;
    }

    case 'royalMace': {
      // Ornate gilded / pale-silver morningstar with central gem
      const spikes = 8;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        drawTriangle(
          ctx,
          Math.cos(a - 0.22) * (r - 2),
          Math.sin(a - 0.22) * (r - 2),
          Math.cos(a) * (r + 6.5),
          Math.sin(a) * (r + 6.5),
          Math.cos(a + 0.22) * (r - 2),
          Math.sin(a + 0.22) * (r - 2),
          OUTLINE
        );
        drawTriangle(
          ctx,
          Math.cos(a - 0.14) * (r - 2),
          Math.sin(a - 0.14) * (r - 2),
          Math.cos(a) * (r + 5),
          Math.sin(a) * (r + 5),
          Math.cos(a + 0.14) * (r - 2),
          Math.sin(a + 0.14) * (r - 2),
          skin.metalHi
        );
      }
      drawCircle(ctx, 0, 0, r + 1, OUTLINE);
      drawCircle(ctx, 0, 0, r - 1, skin.metalMid);
      // Cross filigree bands
      rect(ctx, -r + 2, -2, (r - 2) * 2, 4, skin.metalHi);
      rect(ctx, -2, -r + 2, 4, (r - 2) * 2, skin.metalHi);
      // Central royal gem
      drawCircle(ctx, 0, 0, Math.max(3, r * 0.32), OUTLINE);
      drawCircle(ctx, 0, 0, Math.max(2, r * 0.22), skin.accent);
      rect(ctx, -1, -1, 1, 1, '#ffffff');
      break;
    }

    case 'ironSpiked':
    default: {
      // Heavy forged dungeon iron wrecking ball with 8 spikes & specular glint
      const spikes = 8;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        drawTriangle(
          ctx,
          Math.cos(a - 0.24) * (r - 2),
          Math.sin(a - 0.24) * (r - 2),
          Math.cos(a) * (r + 6.5),
          Math.sin(a) * (r + 6.5),
          Math.cos(a + 0.24) * (r - 2),
          Math.sin(a + 0.24) * (r - 2),
          OUTLINE
        );
        drawTriangle(
          ctx,
          Math.cos(a - 0.16) * (r - 2),
          Math.sin(a - 0.16) * (r - 2),
          Math.cos(a) * (r + 5),
          Math.sin(a) * (r + 5),
          Math.cos(a + 0.16) * (r - 2),
          Math.sin(a + 0.16) * (r - 2),
          skin.metalHi
        );
      }
      drawCircle(ctx, 0, 0, r + 1, OUTLINE);
      drawCircle(ctx, 0, 0, r - 1, skin.metalDark);
      drawCircle(ctx, -1, -1, r * 0.78, skin.metalMid);
      // Specular metallic glint
      drawCircle(ctx, -r * 0.3, -r * 0.3, Math.max(2, r * 0.22), skin.metalHi);
      // Danger core rivet
      drawCircle(ctx, 0, 0, Math.max(2, r * 0.18), skin.accent);
      break;
    }
  }
  } finally {
    ctx.restore();
  }
}

function drawFlameVentTrap(
  ctx: CanvasRenderingContext2D,
  trap: FlameVentTrap,
  skin: BiomeTrapSkin,
  now: number
) {
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const reducedMotion = isPixelcoreReducedMotion();
  const st = getFlameVentState(trap, safeNow);
  const pal = JET_PALETTES[skin.jetStyle];
  const x = Math.round(Number.isFinite(trap.x) ? trap.x : 0);
  const y = Math.round(Number.isFinite(trap.y) ? trap.y : 0);
  const w = Number.isFinite(trap.width) ? Math.max(10, Math.round(trap.width)) : 16;
  const nozzleH = 8;
  const nozzleY = trap.dir === 'up' ? y - nozzleH + 2 : y - 2;
  const mouthY = trap.dir === 'up' ? nozzleY : nozzleY + nozzleH;
  const dirSign = trap.dir === 'up' ? -1 : 1;

  ctx.save();
  try {
  // 1. Telegraph charge glow, full-width corridor rails & 3-beat lock-in ticks before eruption
  // Pure integer-pixel drawing — zero setLineDash array allocations, zero shadowBlur.
  if (st.telegraph) {
    const charge = st.ratio;
    const imminent = charge >= 0.78;
    const strobe = reducedMotion ? true : Math.floor(safeNow / 55) % 2 === 0;
    const jetH = Number.isFinite(trap.jetHeight) ? Math.max(12, Math.round(trap.jetHeight)) : 48;
    const tipY = mouthY + dirSign * jetH;
    const midX = x + Math.round(w * 0.5);

    // Crisp integer-pixel full-width danger corridor flank ticks (shows exact active hitbox)
    const tickSpacing = 10;
    const marchPx = reducedMotion ? 0 : Math.floor((safeNow * (0.045 + charge * 0.055)) % tickSpacing);
    const railCol = imminent && strobe ? '#ffffff' : charge > 0.45 ? pal.core : pal.mid;
    ctx.globalAlpha = 0.32 + 0.58 * charge;
    for (let d = marchPx; d <= jetH; d += tickSpacing) {
      const ty = mouthY + dirSign * d;
      rect(ctx, x, ty, 1, 3, railCol);
      rect(ctx, x + w - 1, ty, 1, 3, railCol);
      // Center marching telegraph tick
      rect(ctx, midX - 1, ty, 2, 2, imminent ? '#ffffff' : pal.core);
    }

    // Crisp corner cap brackets marking exact jet tip reach
    ctx.globalAlpha = imminent ? 0.96 : 0.45 + 0.45 * charge;
    const capCol = imminent && strobe ? '#ffffff' : pal.core;
    const capArmY = dirSign < 0 ? tipY + 1 : tipY - 3;
    rect(ctx, x - 1, tipY, 4, 2, capCol);
    rect(ctx, x + w - 3, tipY, 4, 2, capCol);
    rect(ctx, x - 1, capArmY, 2, 3, capCol);
    rect(ctx, x + w - 1, capArmY, 2, 3, capCol);
    if (imminent) {
      // Final-beat full-width lock-in crossbar across nozzle mouth & jet tip
      rect(ctx, x, tipY, w, 1, strobe ? '#ffffff' : pal.mid);
      rect(ctx, x - 1, mouthY - (dirSign > 0 ? 0 : 1), w + 2, 2, '#ffffff');
    }

    // Crisp charging glow + integer-pixel pressure ring at nozzle mouth
    ctx.globalAlpha = 0.35 + 0.5 * charge;
    drawCircle(ctx, midX, mouthY, 4 + charge * 6, pal.mid);
    ctx.globalAlpha = 0.75 + 0.25 * charge;
    drawCircle(ctx, midX, mouthY, 2 + charge * 3.5, imminent && strobe ? '#ffffff' : pal.core);
    drawPixelWarningRingTicks(
      ctx,
      midX,
      mouthY,
      Math.round(5 + charge * 5),
      now * 0.008,
      imminent ? '#ffffff' : pal.core,
      pal.mid
    );

    // Pre-eruption embers shooting out slightly
    ctx.globalAlpha = 1;
    for (let i = 0; i < 4; i++) {
      const p = ((now * 0.004 + i * 0.25) % 1);
      const sx = x + 3 + ((i * 7 + Math.sin(now * 0.01 + i) * 3) % Math.max(4, w - 6));
      const sy = mouthY + dirSign * (4 + p * (10 + charge * 18));
      rect(ctx, sx, sy, 2, 2, i % 2 === 0 ? pal.core : pal.spark);
    }
  }

  // 2. Active roaring elemental column (shares exact geometry with getFlameVentHitbox)
  const hb = getFlameVentHitbox(trap, now);
  if (hb) {
    const colH = hb.h;
    const slices = Math.max(4, Math.ceil(colH / 8));
    const sliceH = colH / slices;

    // Outer translucent aura
    ctx.globalAlpha = 0.32;
    const auraY = hb.y;
    rect(ctx, x - 3, auraY, w + 6, colH, pal.outer);

    ctx.globalAlpha = 0.94;
    for (let i = 0; i < slices; i++) {
      const frac = i / slices; // 0 at nozzle -> 1 at tip
      const wobble = Math.sin(now * 0.022 + i * 1.15) * (1.8 + frac * 1.6);
      const taper = 1 - frac * 0.35;
      const segW = Math.max(4, w * taper);
      const segX = x + (w - segW) * 0.5 + wobble;
      const segY =
        trap.dir === 'up'
          ? mouthY - (i + 1) * sliceH
          : mouthY + i * sliceH;

      // Outer elemental layer
      rect(ctx, segX - 1, segY, segW + 2, sliceH + 1, pal.outer);
      // Mid vibrant layer
      const midW = Math.max(3, segW * 0.72);
      rect(ctx, segX + (segW - midW) * 0.5, segY, midW, sliceH + 1, pal.mid);
      // White-hot inner core
      if (frac < 0.88) {
        const coreW = Math.max(2, segW * 0.38);
        rect(ctx, segX + (segW - coreW) * 0.5, segY, coreW, sliceH + 1, pal.core);
      }
    }

    // Fast flying elemental sparks along the jet
    ctx.globalAlpha = 1;
    for (let i = 0; i < 6; i++) {
      const p = (now * 0.0055 + i * 0.17) % 1;
      const sx = x + w * 0.5 + Math.sin(now * 0.018 + i * 2.3) * (w * 0.45);
      const sy = mouthY + dirSign * p * colH;
      rect(ctx, sx, sy, 2, 2, i % 2 === 0 ? pal.spark : pal.core);
    }
  }

  // 3. Nozzle base housing (drawn on top so flame emerges cleanly)
  ctx.globalAlpha = 1;
  bevelRect(ctx, x - 2, nozzleY, w + 4, nozzleH, skin.metalMid, OUTLINE);
  rect(ctx, x + 1, nozzleY + 2, Math.max(2, w - 2), nozzleH - 4, skin.metalDark);
  // Vent grate slits
  const slitCol = st.active ? pal.core : st.telegraph ? pal.mid : skin.accent;
  for (let gx = x + 3; gx < x + w - 2; gx += 4) {
    rect(ctx, gx, nozzleY + 2, 2, nozzleH - 4, slitCol);
  }
  // High-contrast warning rim & 3-beat countdown ticks on nozzle during wind-up telegraph
  if (st.telegraph) {
    const imminent = st.ratio >= 0.78;
    const strobe = reducedMotion ? true : Math.floor(safeNow / 55) % 2 === 0;
    const rimCol = imminent && strobe ? '#ffffff' : st.ratio >= 0.5 ? pal.core : pal.mid;
    drawPixelWarningRim(ctx, x - 3, nozzleY - 1, w + 6, nozzleH + 2, rimCol, imminent ? 0 : 4);
    // 3 sequential charge pips along nozzle housing
    const pipY = trap.dir === 'up' ? nozzleY + nozzleH - 2 : nozzleY;
    const midX = x + Math.round(w * 0.5);
    if (st.ratio >= 0.15) rect(ctx, midX - 5, pipY, 2, 2, '#fef08a');
    if (st.ratio >= 0.5) rect(ctx, midX - 1, pipY, 2, 2, '#ffffff');
    if (st.ratio >= 0.8) rect(ctx, midX + 3, pipY, 2, 2, '#ffffff');
  }
  // Corner rivets
  rect(ctx, x - 1, nozzleY + 1, 1, 1, skin.metalHi);
  rect(ctx, x + w + 1, nozzleY + 1, 1, 1, skin.metalHi);
  } finally {
    ctx.restore();
  }
}

function drawLaserGateTrap(
  ctx: CanvasRenderingContext2D,
  trap: LaserGateTrap,
  skin: BiomeTrapSkin,
  now: number
) {
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const reducedMotion = isPixelcoreReducedMotion();
  const st = getLaserGateState(trap, safeNow);
  const x1 = Math.round(Number.isFinite(trap.x1) ? trap.x1 : 0);
  const y1 = Math.round(Number.isFinite(trap.y1) ? trap.y1 : 0);
  const x2 = Math.round(Number.isFinite(trap.x2) ? trap.x2 : 0);
  const y2 = Math.round(Number.isFinite(trap.y2) ? trap.y2 : 0);

  ctx.save();
  try {
  // 1. Crisp 600ms integer-pixel telegraph ticks & converging lock-in crosshairs
  // Zero setLineDash array allocations, zero shadowBlur.
  if (st.telegraph) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy; // perpendicular unit normal for beam-width ticks
    const ny = ux;
    const imminent = st.ratio >= 0.78;
    const strobe = reducedMotion ? true : Math.floor(safeNow / 50) % 2 === 0;
    const step = 8;
    const march = reducedMotion ? 0 : (safeNow * (0.04 + st.ratio * 0.06)) % step;

    // Crisp marching integer-pixel sightline ticks along exact beam vector
    ctx.globalAlpha = 0.35 + 0.6 * st.ratio;
    for (let d = march; d < dist; d += step) {
      const px = Math.round(x1 + ux * d);
      const py = Math.round(y1 + uy * d);
      rect(ctx, px - 1, py - 1, 2, 2, imminent && strobe ? '#ffffff' : skin.glow);
      if (st.ratio >= 0.45) {
        rect(ctx, px, py, 1, 1, '#ffffff');
      }
    }

    // Converging twin lock-in ticks sliding from both emitters to center right as beam fires
    const convDist = dist * 0.5 * st.ratio;
    const c1x = Math.round(x1 + ux * convDist);
    const c1y = Math.round(y1 + uy * convDist);
    const c2x = Math.round(x2 - ux * convDist);
    const c2y = Math.round(y2 - uy * convDist);
    const perpSpan = imminent ? 4 : 3;
    ctx.globalAlpha = 0.7 + 0.3 * st.ratio;
    // Tick 1 perpendicular bar
    rect(ctx, Math.round(c1x + nx * perpSpan) - 1, Math.round(c1y + ny * perpSpan) - 1, 2, 2, '#ffffff');
    rect(ctx, Math.round(c1x - nx * perpSpan) - 1, Math.round(c1y - ny * perpSpan) - 1, 2, 2, '#ffffff');
    rect(ctx, c1x - 1, c1y - 1, 2, 2, skin.accent);
    // Tick 2 perpendicular bar
    rect(ctx, Math.round(c2x + nx * perpSpan) - 1, Math.round(c2y + ny * perpSpan) - 1, 2, 2, '#ffffff');
    rect(ctx, Math.round(c2x - nx * perpSpan) - 1, Math.round(c2y - ny * perpSpan) - 1, 2, 2, '#ffffff');
    rect(ctx, c2x - 1, c2y - 1, 2, 2, skin.accent);

    // Final imminent beat: crisp high-contrast continuous lock-in sightline
    if (imminent) {
      ctx.globalAlpha = strobe ? 0.95 : 0.65;
      const fineStep = 3;
      for (let d = 0; d <= dist; d += fineStep) {
        const px = Math.round(x1 + ux * d);
        const py = Math.round(y1 + uy * d);
        rect(ctx, px, py, 1, 1, strobe ? '#ffffff' : skin.accent);
      }
    }
    ctx.globalAlpha = 1;
  }

  // 2. Active blazing plasma beam
  if (st.active) {
    const flicker = 0.88 + 0.12 * Math.sin(now * 0.05);
    const beamScale = st.ratio * flicker;

    ctx.lineCap = 'round';
    // Outer glow bloom
    ctx.strokeStyle = skin.glow;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 11 * beamScale;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Primary colored plasma beam
    ctx.strokeStyle = skin.accent;
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = 5 * beamScale;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Intense white-hot inner core
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(1.5, 2.2 * beamScale);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Crackling energy packets traveling along beam
    for (let i = 0; i < 4; i++) {
      const p = (now * 0.003 + i * 0.25) % 1;
      const ex = x1 + (x2 - x1) * p;
      const ey = y1 + (y2 - y1) * p;
      drawCircle(ctx, ex, ey, 2.5, '#ffffff');
    }
  }

  // 3. Twin mounted emitter pylons
  ctx.globalAlpha = 1;
  const laserImminent = st.telegraph && st.ratio >= 0.78;
  const laserStrobe = reducedMotion ? true : Math.floor(safeNow / 50) % 2 === 0;
  const drawEmitter = (ex: number, ey: number) => {
    bevelRect(ctx, ex - 6, ey - 6, 12, 12, skin.metalMid, OUTLINE);
    rect(ctx, ex - 4, ey - 4, 8, 8, skin.metalDark);
    const lensCol = st.active
      ? '#ffffff'
      : laserImminent && laserStrobe
        ? '#ffffff'
        : st.telegraph
          ? skin.glow
          : skin.accent;
    if (st.active || st.telegraph) {
      ctx.globalAlpha = st.active ? 0.55 : 0.35 * st.ratio;
      drawCircle(ctx, ex, ey, 7, skin.accent);
      ctx.globalAlpha = 1;
    }
    drawCircle(ctx, ex, ey, 3, lensCol);
    // Crisp high-contrast outer telegraph warning rim on emitters
    if (st.telegraph) {
      const rimCol = laserImminent && laserStrobe ? '#ffffff' : st.ratio >= 0.5 ? skin.glow : skin.accent;
      drawPixelWarningRim(ctx, ex - 7, ey - 7, 14, 14, rimCol, laserImminent ? 0 : 4);
      // 3-beat charge ticks along top edge of emitter housing
      if (st.ratio >= 0.15) rect(ctx, ex - 4, ey - 8, 2, 1, skin.glow);
      if (st.ratio >= 0.5) rect(ctx, ex - 1, ey - 8, 2, 1, '#ffffff');
      if (st.ratio >= 0.8) rect(ctx, ex + 2, ey - 8, 2, 1, '#ffffff');
    }
    // Corner bolts
    rect(ctx, ex - 5, ey - 5, 1, 1, skin.metalHi);
    rect(ctx, ex + 4, ey - 5, 1, 1, skin.metalHi);
    rect(ctx, ex - 5, ey + 4, 1, 1, skin.metalHi);
    rect(ctx, ex + 4, ey + 4, 1, 1, skin.metalHi);
  };

  drawEmitter(x1, y1);
  drawEmitter(x2, y2);
  } finally {
    ctx.restore();
  }
}

function drawCrusherTrap(
  ctx: CanvasRenderingContext2D,
  trap: CrusherTrap,
  skin: BiomeTrapSkin,
  now: number
) {
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const reducedMotion = isPixelcoreReducedMotion();
  const cr = getCrusherRect(trap, safeNow);
  // Sync exact shudder progress (0..1 across t in [0.30, 0.44)) for 3-beat telegraph ticks
  const period = Number.isFinite(trap.periodMs) ? Math.max(600, trap.periodMs) : 2000;
  const safePhase = Number.isFinite(trap.phaseMs) ? trap.phaseMs : 0;
  const cycle = (((safeNow + safePhase) % period) + period) % period;
  const phaseT = cycle / period;
  const shudderRatio = cr.shudder ? Math.max(0, Math.min(1, (phaseT - 0.3) / 0.14)) : 0;
  const crusherImminent = cr.shudder && shudderRatio >= 0.72;
  const crusherStrobe = reducedMotion ? true : Math.floor(safeNow / 50) % 2 === 0;

  const tremorX = !reducedMotion && cr.shudder ? Math.round(Math.sin(safeNow * 0.12) * (crusherImminent ? 3 : 2)) : 0;
  const bx = Math.round(cr.x) + tremorX;
  const by = Math.round(cr.y);
  const bw = Number.isFinite(cr.w) ? Math.max(16, Math.round(cr.w)) : 32;
  const bh = Number.isFinite(cr.h) ? Math.max(16, Math.round(cr.h)) : 28;

  ctx.save();
  try {
  // 1. Ceiling winch mount + twin retracting chains + 3-beat latch release ticks
  const mountX = Math.round(trap.x + bw * 0.5 - 12);
  const mountY = Math.round(trap.topY - 7);
  bevelRect(ctx, mountX, mountY, 24, 7, skin.metalDark, OUTLINE);
  rect(ctx, mountX + 3, mountY + 2, 18, 2, skin.metalMid);
  if (cr.shudder) {
    if (shudderRatio >= 0.15) rect(ctx, mountX + 4, mountY + 2, 4, 2, skin.glow);
    if (shudderRatio >= 0.5) rect(ctx, mountX + 10, mountY + 2, 4, 2, '#fef08a');
    if (shudderRatio >= 0.8) rect(ctx, mountX + 16, mountY + 2, 4, 2, '#ffffff');
    drawPixelWarningRim(
      ctx,
      mountX - 1,
      mountY - 1,
      26,
      9,
      crusherImminent && crusherStrobe ? '#ffffff' : skin.glow,
      4
    );
  }

  const leftChainX = Math.round(trap.x + bw * 0.25);
  const rightChainX = Math.round(trap.x + bw * 0.75);
  drawPixelChain(ctx, leftChainX, trap.topY, leftChainX + tremorX * 0.4, by + 2, skin);
  drawPixelChain(ctx, rightChainX, trap.topY, rightChainX + tremorX * 0.4, by + 2, skin);

  // 2. Slam motion speed-lines above block
  if (cr.slamming) {
    ctx.globalAlpha = 0.45;
    rect(ctx, bx + 2, by - 14, 2, 12, skin.glow);
    rect(ctx, bx + bw - 4, by - 16, 2, 14, skin.glow);
    rect(ctx, bx + bw * 0.5 - 1, by - 10, 2, 8, '#ffffff');
    ctx.globalAlpha = 1;
  }

  // 3. Drop-zone floor target brackets, vertical guide ticks & warning sparks during shudder
  if (cr.shudder || cr.slamming) {
    const impactY = Math.round(trap.bottomY + bh + 7);
    const guideStartY = by + bh + 8;
    const targetX = Math.round(trap.x);
    const guideCol =
      cr.slamming || (crusherImminent && crusherStrobe) ? '#ffffff' : skin.glow;

    // Vertical crisp drop-path guide pips along exact horizontal crush edges
    ctx.globalAlpha = cr.slamming ? 0.55 : 0.35 + 0.55 * shudderRatio;
    const dropMarch = Math.floor((now * 0.07) % 10);
    for (let gy = guideStartY + dropMarch; gy < impactY - 2; gy += 10) {
      rect(ctx, targetX, gy, 1, 3, guideCol);
      rect(ctx, targetX + bw - 1, gy, 1, 3, guideCol);
    }

    // Crisp floor impact zone corner brackets & warning strip at exact crush footprint
    ctx.globalAlpha = cr.slamming ? 0.85 : 0.45 + 0.5 * shudderRatio;
    const bracketCol = crusherImminent && crusherStrobe ? '#ffffff' : cr.slamming ? '#ffffff' : skin.accent;
    rect(ctx, targetX - 1, impactY - 1, 6, 2, bracketCol);
    rect(ctx, targetX + bw - 5, impactY - 1, 6, 2, bracketCol);
    rect(ctx, targetX - 1, impactY - 5, 2, 5, bracketCol);
    rect(ctx, targetX + bw - 1, impactY - 5, 2, 5, bracketCol);
    // Pulsing warning ticks across crush floor span
    for (let fx = targetX + 7; fx < targetX + bw - 7; fx += 6) {
      rect(ctx, fx, impactY - 1, 3, 2, guideCol);
    }

    if (cr.shudder) {
      ctx.globalAlpha = 0.78;
      for (let i = 0; i < 4; i++) {
        const p = (now * 0.006 + i * 0.25) % 1;
        const dx = bx + 4 + ((i * 11) % Math.max(4, bw - 8));
        const dy = by + bh + 6 + p * 18;
        rect(ctx, dx, dy, 2, 2, crusherImminent && i % 2 === 0 ? '#ffffff' : skin.glow);
      }
    }
    ctx.globalAlpha = 1;
  }

  // 4. Bottom downward-pointing crusher spikes
  const spikeStep = 8;
  const spikeCount = Math.max(2, Math.floor((bw - 4) / spikeStep));
  const toothW = (bw - 4) / spikeCount;
  const spikeLen = 7;
  for (let i = 0; i < spikeCount; i++) {
    const sx = bx + 2 + i * toothW;
    const scx = sx + toothW * 0.5;
    drawTriangle(ctx, sx, by + bh - 1, scx, by + bh + spikeLen + 1, sx + toothW, by + bh - 1, OUTLINE);
    drawTriangle(ctx, sx + 1, by + bh - 1, scx, by + bh + spikeLen, sx + toothW - 1, by + bh - 1, skin.metalMid);
    drawTriangle(ctx, sx + 1, by + bh - 1, scx, by + bh + spikeLen, scx, by + bh - 1, skin.metalHi);
    const tipCol = cr.slamming || (crusherImminent && crusherStrobe) ? '#ffffff' : skin.accent;
    rect(ctx, Math.round(scx), by + bh + spikeLen - 2, 1, 2, tipCol);
  }

  // 5. Carved biome smash block
  bevelRect(ctx, bx, by, bw, bh, skin.metalMid, OUTLINE);
  // Inner recessed stone/metal plate
  rect(ctx, bx + 4, by + 4, Math.max(4, bw - 8), Math.max(4, bh - 8), skin.metalDark);
  rect(ctx, bx + 5, by + 5, Math.max(2, bw - 10), 1, skin.metalHi);

  // High-contrast crisp integer-pixel warning rim hugging the crusher block during telegraph / slam
  if (cr.shudder || cr.slamming) {
    const rimCol = cr.slamming
      ? '#ffffff'
      : crusherImminent && crusherStrobe
        ? '#ffffff'
        : shudderRatio >= 0.45
          ? '#fef08a'
          : skin.accent;
    drawPixelWarningRim(ctx, bx - 1, by - 1, bw + 2, bh + 2, rimCol, cr.slamming || crusherImminent ? 0 : 6);
  }

  // Glowing carved menacing eyes / biome rune in center
  const eyeCol = cr.slamming
    ? '#ffffff'
    : crusherImminent && crusherStrobe
      ? '#ffffff'
      : cr.shudder
        ? skin.glow
        : skin.accent;
  const midY = by + Math.round(bh * 0.45);
  const eyeGap = Math.max(3, Math.round(bw * 0.16));
  const cx = bx + Math.round(bw * 0.5);
  if (cr.shudder || cr.slamming) {
    ctx.globalAlpha = 0.4;
    drawCircle(ctx, cx - eyeGap, midY, 5, skin.accent);
    drawCircle(ctx, cx + eyeGap, midY, 5, skin.accent);
    ctx.globalAlpha = 1;
  }
  rect(ctx, cx - eyeGap - 2, midY - 1, 4, 3, eyeCol);
  rect(ctx, cx + eyeGap - 2, midY - 1, 4, 3, eyeCol);
  // Brow furrow
  rect(ctx, cx - eyeGap - 2, midY - 2, 4, 1, OUTLINE);
  rect(ctx, cx + eyeGap - 2, midY - 2, 4, 1, OUTLINE);

  // Corner bolts
  rect(ctx, bx + 2, by + 2, 2, 2, skin.metalHi);
  rect(ctx, bx + bw - 4, by + 2, 2, 2, skin.metalHi);
  rect(ctx, bx + 2, by + bh - 4, 2, 2, skin.metalHi);
  rect(ctx, bx + bw - 4, by + bh - 4, 2, 2, skin.metalHi);
  } finally {
    ctx.restore();
  }
}

/**
 * Renders any BiomeTrap (pendulum, flameVent, laserGate, crusher) skinned to the active BiomeDef.
 */
export function drawBiomeTrap(
  ctx: CanvasRenderingContext2D,
  trap: BiomeTrap,
  biome: BiomeDef,
  now: number
): void {
  const skin = getBiomeTrapSkin(biome);
  switch (trap.kind) {
    case 'pendulum':
      drawPendulumTrap(ctx, trap, skin, now);
      break;
    case 'flameVent':
      drawFlameVentTrap(ctx, trap, skin, now);
      break;
    case 'laserGate':
      drawLaserGateTrap(ctx, trap, skin, now);
      break;
    case 'crusher':
      drawCrusherTrap(ctx, trap, skin, now);
      break;
  }
}
