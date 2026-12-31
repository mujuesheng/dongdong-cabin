import { rect, bevelRect, hash2d } from './pixelRenderer';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';
import type { DungeonPlatform, RoguelikeRoomDef, RoomTheme } from './roguelikeDungeon';
import type { BiomePalette } from './dungeonBiomes';

// ============================================================================
// Types
// ============================================================================
export type PropKind =
  | 'chainLantern'
  | 'hangingChain'
  | 'vineCluster'
  | 'stalactite'
  | 'banner'
  | 'brazier'
  | 'ruinPillar'
  | 'mushroomCluster'
  | 'crystalCluster'
  | 'crateBarrel'
  | 'ancientStatue'
  | 'palaceGear'
  | 'signpost'
  | 'bookshelfRuin';

export interface RoomProp {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  h?: number;
  scale?: number;
  variant: number;
  layer: 'back' | 'front';
}

// ============================================================================
// Deterministic Seeded PRNG (Mulberry32)
// ============================================================================
interface PropRng {
  next: () => number;
  int: (min: number, max: number) => number;
  pick: <T>(arr: readonly T[]) => T;
}

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPropRng(seed: number): PropRng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min;
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)];
  return { next, int, pick };
}

function wrapPos(v: number, span: number): number {
  return ((v % span) + span) % span;
}

/**
 * Draws a single non-overlapping flat-topped octagonal pixel disc using 3 horizontal integer fillRect strips.
 * Non-overlapping strips prevent translucent double-blending cross artifacts!
 */
function fillSteppedPixelOctagon(
  ctx: CanvasRenderingContext2D,
  ix: number,
  iy: number,
  rx: number,
  ry: number
): void {
  if (rx <= 0 || ry <= 0) return;
  if (rx <= 2 || ry <= 2) {
    ctx.fillRect(ix - rx, iy - ry, rx * 2, ry * 2);
    return;
  }
  const cutX = Math.max(1, Math.round(rx * 0.34));
  const cutY = Math.max(1, Math.round(ry * 0.34));
  const capW = Math.max(2, (rx - cutX) * 2);
  const midH = Math.max(2, (ry - cutY) * 2);
  // Top flat cap
  ctx.fillRect(ix - rx + cutX, iy - ry, capW, cutY);
  // Middle full-width plateau
  ctx.fillRect(ix - rx, iy - ry + cutY, rx * 2, midH);
  // Bottom flat cap
  ctx.fillRect(ix - rx + cutX, iy + ry - cutY, capW, cutY);
}

/**
 * 3-tier flat-topped stepped pixel light halo (outer soft rim + mid plateau + tight inner bright core
 * + subtle 2px pixel stipple dots). Zero canvas blur, zero per-frame gradient allocations, pure integer fillRect.
 */
function drawSteppedPixelHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  outerColor: string,
  midColor: string,
  coreColor: string,
  intensity = 1,
  stippleSeed = 0,
  aspectY = 1
): void {
  const r1x = Math.max(4, Math.round(radius));
  const r1y = Math.max(3, Math.round(radius * aspectY));
  const r2x = Math.max(3, Math.round(r1x * 0.62));
  const r2y = Math.max(2, Math.round(r1y * 0.62));
  const r3x = Math.max(2, Math.round(r1x * 0.3));
  const r3y = Math.max(2, Math.round(r1y * 0.3));

  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const prevAlpha = ctx.globalAlpha;

  // Tier 1: Outer soft stepped rim
  ctx.fillStyle = outerColor;
  ctx.globalAlpha = prevAlpha * Math.min(1, 0.14 * intensity);
  fillSteppedPixelOctagon(ctx, ix, iy, r1x, r1y);

  // Tier 2: Mid glowing plateau
  ctx.fillStyle = midColor;
  ctx.globalAlpha = prevAlpha * Math.min(1, 0.23 * intensity);
  fillSteppedPixelOctagon(ctx, ix, iy, r2x, r2y);

  // Tier 3: Tight inner bright core
  ctx.fillStyle = coreColor;
  ctx.globalAlpha = prevAlpha * Math.min(1, 0.36 * intensity);
  fillSteppedPixelOctagon(ctx, ix, iy, r3x, r3y);

  // Subtle 2px pixel stipple dots around outer-mid perimeter for 16-bit dithered falloff
  if (r1x >= 10) {
    ctx.fillStyle = coreColor;
    ctx.globalAlpha = prevAlpha * Math.min(1, 0.38 * intensity);
    const sx = Math.round(r1x * 0.76);
    const sy = Math.max(2, Math.round(r1y * 0.72));
    const j = (Math.abs(Math.round(stippleSeed)) % 3) - 1;
    ctx.fillRect(ix - sx + j, iy - Math.round(sy * 0.45), 2, 2);
    ctx.fillRect(ix + sx - 2 - j, iy + Math.round(sy * 0.35), 2, 2);
    ctx.fillRect(ix + Math.round(sx * 0.32), iy - sy + j, 2, 2);
    ctx.fillRect(ix - Math.round(sx * 0.42), iy + sy - 2 - j, 2, 2);
  }

  ctx.globalAlpha = prevAlpha;
}

// ============================================================================
// Theme Palettes for Platforms, Props & Atmosphere
// ============================================================================
interface PlatformThemeStyle {
  outline: string;
  brickA: string;
  brickB: string;
  brickC: string;
  mortar: string;
  brickHi: string;
  brickSh: string;
  topMain: string;
  topHi: string;
  topSh: string;
  accent: string;
  accentBright: string;
  bridgeDeck: string;
  bridgeHi: string;
  bridgeSh: string;
  bridgeBracket: string;
  bounceCap: string;
  bounceHi: string;
  bounceSpot: string;
  bounceGlow: string;
  flameOuter: string;
  flameMid: string;
  flameCore: string;
  flameGlow: string;
  bannerCloth: string;
  bannerDark: string;
  bannerTrim: string;
  bannerCrest: string;
  stoneBase: string;
  stoneHi: string;
  stoneSh: string;
  crystalA: string;
  crystalB: string;
  crystalCore: string;
  mushCapA: string;
  mushCapB: string;
  mushSpot: string;
  mushStem: string;
  rayColor: string;
  rayAccent: string;
  moteA: string;
  moteB: string;
}

const THEME_STYLES: Record<RoomTheme, PlatformThemeStyle> = {
  forestRuins: {
    outline: '#0d1414',
    brickA: '#334648',
    brickB: '#2b3c3f',
    brickC: '#3c5152',
    mortar: '#182426',
    brickHi: '#536d6e',
    brickSh: '#1e2c2e',
    topMain: '#2e8b57',
    topHi: '#5eead4',
    topSh: '#1b5739',
    accent: '#34d399',
    accentBright: '#a7f3d0',
    bridgeDeck: '#7a4d2c',
    bridgeHi: '#a46b3e',
    bridgeSh: '#4a2c17',
    bridgeBracket: '#3b4a52',
    bounceCap: '#10b981',
    bounceHi: '#6ee7b7',
    bounceSpot: '#fef08a',
    bounceGlow: 'rgba(52, 211, 153, 0.36)',
    flameOuter: '#ea580c',
    flameMid: '#f59e0b',
    flameCore: '#fef08a',
    flameGlow: 'rgba(251, 146, 60, 0.28)',
    bannerCloth: '#1f6f54',
    bannerDark: '#124636',
    bannerTrim: '#eab308',
    bannerCrest: '#fef08a',
    stoneBase: '#57686a',
    stoneHi: '#7b8f91',
    stoneSh: '#344245',
    crystalA: '#10b981',
    crystalB: '#34d399',
    crystalCore: '#d1fae5',
    mushCapA: '#10b981',
    mushCapB: '#2dd4bf',
    mushSpot: '#fef9c3',
    mushStem: '#cbd5e1',
    rayColor: 'rgba(134, 239, 172, 0.065)',
    rayAccent: 'rgba(253, 230, 138, 0.045)',
    moteA: '#a7f3d0',
    moteB: '#fde68a',
  },
  fungal: {
    outline: '#100d1f',
    brickA: '#333154',
    brickB: '#2a2847',
    brickC: '#3d3963',
    mortar: '#18162c',
    brickHi: '#555182',
    brickSh: '#1d1b36',
    topMain: '#0d9488',
    topHi: '#5eead4',
    topSh: '#115e59',
    accent: '#2dd4bf',
    accentBright: '#c4b5fd',
    bridgeDeck: '#4a3a5c',
    bridgeHi: '#6b5385',
    bridgeSh: '#2d223b',
    bridgeBracket: '#2dd4bf',
    bounceCap: '#8b5cf6',
    bounceHi: '#c4b5fd',
    bounceSpot: '#5eead4',
    bounceGlow: 'rgba(94, 234, 212, 0.38)',
    flameOuter: '#0d9488',
    flameMid: '#2dd4bf',
    flameCore: '#ccfbf1',
    flameGlow: 'rgba(45, 212, 191, 0.28)',
    bannerCloth: '#5b21b6',
    bannerDark: '#3b0764',
    bannerTrim: '#2dd4bf',
    bannerCrest: '#99f6e4',
    stoneBase: '#524e73',
    stoneHi: '#746fa1',
    stoneSh: '#2e2b45',
    crystalA: '#14b8a6',
    crystalB: '#a78bfa',
    crystalCore: '#ccfbf1',
    mushCapA: '#14b8a6',
    mushCapB: '#a78bfa',
    mushSpot: '#e0f2fe',
    mushStem: '#d8b4fe',
    rayColor: 'rgba(94, 234, 212, 0.06)',
    rayAccent: 'rgba(196, 181, 253, 0.045)',
    moteA: '#5eead4',
    moteB: '#c4b5fd',
  },
  crystal: {
    outline: '#140b24',
    brickA: '#3c255c',
    brickB: '#311d4d',
    brickC: '#492d6e',
    mortar: '#1b0f2e',
    brickHi: '#6b4699',
    brickSh: '#221338',
    topMain: '#a855f7',
    topHi: '#f0abfc',
    topSh: '#6b21a8',
    accent: '#f472b6',
    accentBright: '#67e8f9',
    bridgeDeck: '#432d63',
    bridgeHi: '#644591',
    bridgeSh: '#291a40',
    bridgeBracket: '#e879f9',
    bounceCap: '#ec4899',
    bounceHi: '#f9a8d4',
    bounceSpot: '#67e8f9',
    bounceGlow: 'rgba(244, 114, 182, 0.38)',
    flameOuter: '#db2777',
    flameMid: '#f472b6',
    flameCore: '#fdf2f8',
    flameGlow: 'rgba(244, 114, 182, 0.28)',
    bannerCloth: '#7e22ce',
    bannerDark: '#4c1d95',
    bannerTrim: '#f472b6',
    bannerCrest: '#e0f2fe',
    stoneBase: '#634b85',
    stoneHi: '#8a6eb3',
    stoneSh: '#3a2954',
    crystalA: '#c026d3',
    crystalB: '#f472b6',
    crystalCore: '#fdf4ff',
    mushCapA: '#c084fc',
    mushCapB: '#f472b6',
    mushSpot: '#67e8f9',
    mushStem: '#e9d5ff',
    rayColor: 'rgba(232, 121, 249, 0.065)',
    rayAccent: 'rgba(103, 232, 249, 0.045)',
    moteA: '#f9a8d4',
    moteB: '#67e8f9',
  },
  pathOfPain: {
    outline: '#101521',
    brickA: '#647087',
    brickB: '#566178',
    brickC: '#74829c',
    mortar: '#2a3245',
    brickHi: '#cbd5e1',
    brickSh: '#3b4459',
    topMain: '#cbd5e1',
    topHi: '#f8fafc',
    topSh: '#64748b',
    accent: '#e2e8f0',
    accentBright: '#bae6fd',
    bridgeDeck: '#94a3b8',
    bridgeHi: '#f1f5f9',
    bridgeSh: '#475569',
    bridgeBracket: '#cbd5e1',
    bounceCap: '#38bdf8',
    bounceHi: '#bae6fd',
    bounceSpot: '#ffffff',
    bounceGlow: 'rgba(186, 230, 253, 0.36)',
    flameOuter: '#0284c7',
    flameMid: '#7dd3fc',
    flameCore: '#ffffff',
    flameGlow: 'rgba(125, 211, 252, 0.26)',
    bannerCloth: '#334155',
    bannerDark: '#1e293b',
    bannerTrim: '#e2e8f0',
    bannerCrest: '#f8fafc',
    stoneBase: '#94a3b8',
    stoneHi: '#e2e8f0',
    stoneSh: '#475569',
    crystalA: '#94a3b8',
    crystalB: '#bae6fd',
    crystalCore: '#ffffff',
    mushCapA: '#7dd3fc',
    mushCapB: '#e2e8f0',
    mushSpot: '#ffffff',
    mushStem: '#cbd5e1',
    rayColor: 'rgba(226, 232, 240, 0.065)',
    rayAccent: 'rgba(186, 230, 253, 0.045)',
    moteA: '#f8fafc',
    moteB: '#bae6fd',
  },
  starSanctum: {
    outline: '#070914',
    brickA: '#242b4d',
    brickB: '#1c2240',
    brickC: '#2d365e',
    mortar: '#0d1024',
    brickHi: '#4a5891',
    brickSh: '#12162e',
    topMain: '#d97706',
    topHi: '#fde047',
    topSh: '#78350f',
    accent: '#fbbf24',
    accentBright: '#93c5fd',
    bridgeDeck: '#272f54',
    bridgeHi: '#47558c',
    bridgeSh: '#141933',
    bridgeBracket: '#eab308',
    bounceCap: '#6366f1',
    bounceHi: '#a5b4fc',
    bounceSpot: '#fde047',
    bounceGlow: 'rgba(129, 140, 248, 0.38)',
    flameOuter: '#d97706',
    flameMid: '#fbbf24',
    flameCore: '#fef9c3',
    flameGlow: 'rgba(251, 191, 36, 0.28)',
    bannerCloth: '#1e1b4b',
    bannerDark: '#0f102b',
    bannerTrim: '#facc15',
    bannerCrest: '#fef08a',
    stoneBase: '#3b4470',
    stoneHi: '#5f6da8',
    stoneSh: '#1e2442',
    crystalA: '#6366f1',
    crystalB: '#38bdf8',
    crystalCore: '#fef9c3',
    mushCapA: '#818cf8',
    mushCapB: '#fbbf24',
    mushSpot: '#fef9c3',
    mushStem: '#c7d2fe',
    rayColor: 'rgba(129, 140, 248, 0.065)',
    rayAccent: 'rgba(253, 224, 71, 0.045)',
    moteA: '#fef08a',
    moteB: '#93c5fd',
  },
};

// ============================================================================
// Theme Prop Pools
// ============================================================================
const THEME_HANGING_POOLS: Record<RoomTheme, readonly PropKind[]> = {
  forestRuins: ['vineCluster', 'vineCluster', 'chainLantern', 'chainLantern', 'hangingChain', 'stalactite'],
  fungal: ['vineCluster', 'stalactite', 'stalactite', 'chainLantern', 'chainLantern', 'hangingChain'],
  crystal: ['stalactite', 'stalactite', 'chainLantern', 'banner', 'hangingChain'],
  pathOfPain: ['banner', 'banner', 'chainLantern', 'chainLantern', 'hangingChain'],
  starSanctum: ['banner', 'banner', 'chainLantern', 'chainLantern', 'hangingChain'],
};

const THEME_SURFACE_POOLS: Record<RoomTheme, readonly PropKind[]> = {
  forestRuins: [
    'brazier',
    'ruinPillar',
    'mushroomCluster',
    'mushroomCluster',
    'crateBarrel',
    'crateBarrel',
    'ancientStatue',
    'signpost',
  ],
  fungal: [
    'mushroomCluster',
    'mushroomCluster',
    'mushroomCluster',
    'ruinPillar',
    'crateBarrel',
    'brazier',
  ],
  crystal: [
    'crystalCluster',
    'crystalCluster',
    'crystalCluster',
    'brazier',
    'ancientStatue',
    'ruinPillar',
  ],
  pathOfPain: ['ruinPillar', 'ruinPillar', 'brazier', 'brazier', 'ancientStatue'],
  starSanctum: [
    'crystalCluster',
    'bookshelfRuin',
    'bookshelfRuin',
    'brazier',
    'ancientStatue',
    'ruinPillar',
  ],
};

const FRONT_ELIGIBLE_KINDS = new Set<PropKind>([
  'mushroomCluster',
  'crystalCluster',
  'vineCluster',
  'hangingChain',
  'crateBarrel',
]);

// ============================================================================
// 1. Procedural Seeded Room Prop Generator (28 to 48 well-spaced props)
// ============================================================================
export function generateRoomProps(room: RoguelikeRoomDef, seed: number): RoomProp[] {
  const rng = createPropRng((seed ^ hashString(room.id) ^ (room.gridX * 7919) ^ (room.gridY * 6271)) >>> 0);
  const props: RoomProp[] = [];
  let idSeq = 0;

  const upExit = room.exits.up;
  const downExit = room.exits.down;

  const isInUpShaft = (x: number, pad = 24): boolean => {
    if (!upExit || upExit.minX === undefined || upExit.maxX === undefined) return false;
    return x >= upExit.minX - pad && x <= upExit.maxX + pad;
  };

  const isInDownShaft = (x: number, pad = 24): boolean => {
    if (!downExit || downExit.minX === undefined || downExit.maxX === undefined) return false;
    return x >= downExit.minX - pad && x <= downExit.maxX + pad;
  };

  const isNearWallOrDoor = (x: number): boolean => x < 48 || x > room.width - 48;

  const isBlockedOnSurface = (x: number, y: number): boolean => {
    if (isNearWallOrDoor(x)) return true;
    if (isInDownShaft(x, 26)) return true;

    for (const sp of room.spikes) {
      if (Math.abs(sp.y + sp.h - y) <= 28 && x >= sp.x - 18 && x <= sp.x + sp.w + 18) {
        return true;
      }
    }
    for (const ch of room.chests) {
      if (Math.abs(ch.y - y) <= 32 && Math.abs(ch.x - x) < 42) return true;
    }
    if (room.bench && Math.abs(room.bench.y - y) <= 32 && Math.abs(room.bench.x - x) < 46) {
      return true;
    }
    if (room.relic && Math.abs(room.relic.y - y) <= 36 && Math.abs(room.relic.x - x) < 36) {
      return true;
    }
    if (room.eventShrine && Math.abs(room.eventShrine.y - y) <= 36 && Math.abs(room.eventShrine.x - x) < 58) {
      return true;
    }
    if (room.portal && Math.abs(room.portal.y - y) <= 40 && Math.abs(room.portal.x - x) < 62) {
      return true;
    }
    for (const cp of room.checkpoints) {
      if (Math.abs(cp.y - y) <= 32 && Math.abs(cp.x - x) < 36) return true;
    }
    return false;
  };

  const hasNearbyProp = (x: number, y: number, minDx: number, minDy: number): boolean => {
    for (const p of props) {
      if (Math.abs(p.x - x) < minDx && Math.abs(p.y - y) < minDy) return true;
    }
    return false;
  };

  const addProp = (
    kind: PropKind,
    x: number,
    y: number,
    opts?: { h?: number; scale?: number; layer?: 'back' | 'front' }
  ) => {
    const variant = rng.int(0, 5);
    const layer = opts?.layer ?? 'back';
    props.push({
      id: `${room.id}_p${idSeq++}`,
      kind,
      x: Math.round(x),
      y: Math.round(y),
      h: opts?.h,
      scale: opts?.scale,
      variant,
      layer,
    });
  };

  // Target total props: 30..44 (strictly within 28..48)
  const targetTotal = Math.min(46, Math.max(30, Math.round(28 + (room.width / 1600) * 14) + rng.int(-2, 3)));

  // Classify platforms
  const ceilingPlats: DungeonPlatform[] = [];
  const midPlats: DungeonPlatform[] = [];
  const surfacePlats: DungeonPlatform[] = [];

  for (const plat of room.platforms) {
    const isSideWall =
      (plat.x <= 4 || plat.x + plat.w >= room.width - 4) && plat.w <= 32 && plat.h > 64;
    if (isSideWall) continue;

    if (plat.y <= 4 && plat.h <= 32) {
      ceilingPlats.push(plat);
      continue;
    }

    if (!plat.bounce && plat.w >= 48 && plat.y >= 92) {
      surfacePlats.push(plat);
    }

    if (plat.y >= 72 && plat.y <= room.height - 108 && plat.w >= 72) {
      midPlats.push(plat);
    }
  }

  // ------------------------------------------------------------------------
  // Anchor A: Background Architectural Flourishes (palaceGear, grand pillars, boss/elite banners)
  // ------------------------------------------------------------------------
  if (room.theme === 'pathOfPain') {
    const gearCount = rng.int(4, 7);
    for (let i = 0; i < gearCount; i++) {
      const gx = 90 + ((room.width - 180) * (i + 0.5)) / gearCount + rng.int(-36, 36);
      const gy = rng.int(92, Math.max(130, room.height - 150));
      if (!isInUpShaft(gx, 16) && !hasNearbyProp(gx, gy, 72, 64)) {
        addProp('palaceGear', gx, gy, {
          scale: rng.next() < 0.4 ? 1.25 : rng.next() < 0.5 ? 0.85 : 1.0,
          layer: 'back',
        });
      }
    }
  }

  if (room.kind === 'boss' || room.kind === 'elite' || room.theme === 'starSanctum') {
    // Ceremonial banners along ceiling & weathered framing pillars on main floor
    const bannerSpan = Math.max(140, Math.floor((room.width - 140) / 5));
    for (let bx = 96; bx < room.width - 96; bx += bannerSpan) {
      const x = bx + rng.int(-14, 14);
      if (isInUpShaft(x, 28) || hasNearbyProp(x, 24, 56, 32)) continue;
      const inCeiling = ceilingPlats.some((c) => x >= c.x + 14 && x <= c.x + c.w - 14);
      if (inCeiling) {
        addProp('banner', x, 24, { h: rng.int(48, 72), layer: 'back' });
      }
    }

    // Tall framing ruinPillars on main floor segments
    const floorPlats = surfacePlats.filter((p) => p.y >= room.height - 72 && p.w >= 140);
    for (const fp of floorPlats) {
      const cols = Math.min(3, Math.max(1, Math.floor(fp.w / 240)));
      for (let i = 0; i < cols; i++) {
        const px = fp.x + 64 + ((fp.w - 128) * (i + 0.5)) / cols + rng.int(-18, 18);
        if (!isBlockedOnSurface(px, fp.y) && !hasNearbyProp(px, fp.y, 70, 40)) {
          addProp('ruinPillar', px, fp.y, { h: rng.int(72, 108), layer: 'back' });
        }
      }
    }
  }

  // ------------------------------------------------------------------------
  // Anchor B: Ceiling & Mid-Air Platform Underside Hanging Props
  // ------------------------------------------------------------------------
  const hangingPool = THEME_HANGING_POOLS[room.theme];
  const targetHanging = Math.min(20, Math.max(10, Math.round(targetTotal * 0.42)));
  let hangingAdded = props.filter((p) => p.y <= 32).length;

  // Ceiling pass: evenly spaced slots with jitter
  for (const cPlat of ceilingPlats) {
    const startX = Math.max(44, cPlat.x + 26);
    const endX = Math.min(room.width - 44, cPlat.x + cPlat.w - 26);
    if (endX <= startX + 20) continue;

    const segW = endX - startX;
    const step = Math.max(66, Math.min(110, Math.floor(segW / Math.max(2, Math.floor(segW / 86)))));
    for (let sx = startX + rng.int(0, 22); sx <= endX; sx += step) {
      if (hangingAdded >= targetHanging) break;
      const x = Math.min(endX, Math.max(startX, sx + rng.int(-14, 14)));
      if (isInUpShaft(x, 26)) continue;
      if (hasNearbyProp(x, cPlat.y + cPlat.h, 42, 28)) continue;

      const kind = rng.pick(hangingPool);
      const h =
        kind === 'chainLantern'
          ? rng.int(34, 62)
          : kind === 'hangingChain'
          ? rng.int(38, 76)
          : kind === 'vineCluster'
          ? rng.int(30, 66)
          : kind === 'banner'
          ? rng.int(44, 68)
          : rng.int(22, 42); // stalactite

      const isFront = FRONT_ELIGIBLE_KINDS.has(kind) && rng.next() < 0.2;
      addProp(kind, x, cPlat.y + cPlat.h, { h, layer: isFront ? 'front' : 'back' });
      hangingAdded++;
    }
  }

  // Mid-air platform underside pass (hanging vines, lanterns, stalactites, short chains)
  const undersideKinds: readonly PropKind[] =
    room.theme === 'forestRuins'
      ? ['vineCluster', 'chainLantern', 'hangingChain']
      : room.theme === 'fungal'
      ? ['vineCluster', 'stalactite', 'chainLantern']
      : room.theme === 'crystal'
      ? ['stalactite', 'chainLantern', 'hangingChain']
      : ['chainLantern', 'hangingChain', 'banner'];

  for (const mp of midPlats) {
    if (props.length >= targetTotal - 8) break;
    if (rng.next() > 0.65) continue;
    const ux = mp.x + rng.int(18, Math.max(18, mp.w - 18));
    if (isInUpShaft(ux, 24) || isInDownShaft(ux, 20)) continue;
    const uy = mp.y + mp.h;
    if (hasNearbyProp(ux, uy, 44, 34)) continue;

    const kind = rng.pick(undersideKinds);
    const h =
      kind === 'stalactite'
        ? rng.int(16, 28)
        : kind === 'chainLantern'
        ? rng.int(24, 40)
        : rng.int(24, 46);
    addProp(kind, ux, uy, { h, layer: 'back' });
  }

  // ------------------------------------------------------------------------
  // Anchor C: Ground & Platform Surface Props
  // ------------------------------------------------------------------------
  const surfacePool = THEME_SURFACE_POOLS[room.theme];
  let signpostPlaced = false;

  // Give start rooms a cozy signpost & welcoming braziers if space permits
  if (room.kind === 'start') {
    const startFloor = surfacePlats.find((p) => p.y >= room.height - 72 && p.w >= 160);
    if (startFloor) {
      const signX = Math.min(startFloor.x + startFloor.w - 40, Math.max(startFloor.x + 68, 128));
      if (!isBlockedOnSurface(signX, startFloor.y) && !hasNearbyProp(signX, startFloor.y, 40, 28)) {
        addProp('signpost', signX, startFloor.y, { layer: 'back' });
        signpostPlaced = true;
      }
    }
  }

  // Populate across all eligible surface platforms
  for (const plat of surfacePlats) {
    if (props.length >= targetTotal) break;
    const padX = Math.min(24, Math.floor(plat.w * 0.18));
    const left = Math.max(48, plat.x + padX);
    const right = Math.min(room.width - 48, plat.x + plat.w - padX);
    if (right <= left + 12) continue;

    const step = plat.w >= 260 ? rng.int(64, 92) : rng.int(52, 78);

    for (let sx = left + rng.int(0, 18); sx <= right; sx += step) {
      if (props.length >= targetTotal) break;
      const x = Math.min(right, Math.max(left, sx + rng.int(-12, 12)));
      if (isBlockedOnSurface(x, plat.y)) continue;
      if (hasNearbyProp(x, plat.y, 40, 28)) continue;

      let kind = rng.pick(surfacePool);
      if (kind === 'signpost' && signpostPlaced) {
        kind = room.theme === 'forestRuins' ? 'crateBarrel' : 'brazier';
      }
      if (kind === 'signpost') signpostPlaced = true;

      // Avoid tall pillars or bookshelves on very high narrow platforms near ceiling
      if ((kind === 'ruinPillar' || kind === 'bookshelfRuin' || kind === 'ancientStatue') && plat.y < 130) {
        kind = room.theme === 'crystal' ? 'crystalCluster' : 'mushroomCluster';
      }

      const h = kind === 'ruinPillar' ? rng.int(54, 92) : undefined;
      const scale = kind === 'mushroomCluster' || kind === 'crystalCluster' ? (rng.next() < 0.35 ? 1.15 : 1) : 1;
      const isFront = FRONT_ELIGIBLE_KINDS.has(kind) && rng.next() < 0.24;

      addProp(kind, x, plat.y, {
        h,
        scale,
        layer: isFront ? 'front' : 'back',
      });
    }
  }

  // ------------------------------------------------------------------------
  // Top-up pass: Guarantee 28..48 rich props even in compact rooms!
  // ------------------------------------------------------------------------
  let attempts = 0;
  while (props.length < 28 && attempts < 180) {
    attempts++;
    const roll = rng.next();
    if (roll < 0.45 && ceilingPlats.length > 0) {
      const cPlat = rng.pick(ceilingPlats);
      if (cPlat.w < 48) continue;
      const x = rng.int(Math.max(44, cPlat.x + 18), Math.min(room.width - 44, cPlat.x + cPlat.w - 18));
      if (isInUpShaft(x, 24) || hasNearbyProp(x, cPlat.y + cPlat.h, 28, 22)) continue;
      const kind = rng.pick(hangingPool);
      const h = kind === 'stalactite' ? rng.int(18, 34) : rng.int(28, 56);
      const isFront = FRONT_ELIGIBLE_KINDS.has(kind) && rng.next() < 0.18;
      addProp(kind, x, cPlat.y + cPlat.h, { h, layer: isFront ? 'front' : 'back' });
    } else if (roll < 0.85 && surfacePlats.length > 0) {
      const plat = rng.pick(surfacePlats);
      const minX = Math.max(46, plat.x + 14);
      const maxX = Math.min(room.width - 46, plat.x + plat.w - 14);
      if (maxX <= minX) continue;
      const x = rng.int(minX, maxX);
      if (isBlockedOnSurface(x, plat.y) || hasNearbyProp(x, plat.y, 26, 22)) continue;
      const compactPool: readonly PropKind[] =
        room.theme === 'crystal'
          ? ['crystalCluster', 'brazier', 'ancientStatue']
          : room.theme === 'pathOfPain'
          ? ['brazier', 'ruinPillar', 'ancientStatue']
          : room.theme === 'starSanctum'
          ? ['crystalCluster', 'brazier', 'bookshelfRuin']
          : ['mushroomCluster', 'crateBarrel', 'brazier'];
      const kind = rng.pick(compactPool);
      const isFront = FRONT_ELIGIBLE_KINDS.has(kind) && rng.next() < 0.25;
      addProp(kind, x, plat.y, {
        h: kind === 'ruinPillar' ? rng.int(48, 76) : undefined,
        layer: isFront ? 'front' : 'back',
      });
    } else if (room.theme === 'pathOfPain') {
      const gx = rng.int(80, Math.max(90, room.width - 80));
      const gy = rng.int(84, Math.max(110, room.height - 130));
      if (!isInUpShaft(gx, 16) && !hasNearbyProp(gx, gy, 56, 52)) {
        addProp('palaceGear', gx, gy, { scale: 0.9, layer: 'back' });
      }
    } else if (midPlats.length > 0) {
      const mp = rng.pick(midPlats);
      if (mp.w < 48) continue;
      const ux = rng.int(mp.x + 14, mp.x + mp.w - 14);
      if (isInUpShaft(ux, 24) || hasNearbyProp(ux, mp.y + mp.h, 28, 22)) continue;
      addProp(rng.pick(undersideKinds), ux, mp.y + mp.h, { h: rng.int(20, 38), layer: 'back' });
    }
  }

  return props.slice(0, 48);
}

// ============================================================================
// 2. High-Detail Terraria / Dead Cells Platform Renderer (60FPS Culled)
// ============================================================================
export function drawDetailedPlatform(
  ctx: CanvasRenderingContext2D,
  plat: DungeonPlatform,
  theme: RoomTheme,
  now: number,
  camX?: number,
  camW?: number,
  biomePal?: BiomePalette
): void {
  const x = Math.round(plat.x);
  const y = Math.round(plat.y);
  const w = Math.round(plat.w);
  const h = Math.round(plat.h);

  // Horizontal camera culling when camera viewport is supplied
  if (camX !== undefined && camW !== undefined) {
    if (x + w < camX - 32 || x > camX + camW + 32) return;
  }

  const basePal = THEME_STYLES[theme];
  const pal = biomePal
    ? {
        ...basePal,
        brickA: biomePal.rock,
        brickB: biomePal.rockDark,
        brickC: biomePal.midCol,
        mortar: biomePal.skyTop,
        topMain: biomePal.rockTop,
        topHi: biomePal.rockTrim,
        accent: biomePal.midAccent,
        accentBright: biomePal.sporeA,
        bridgeDeck: biomePal.rock,
        bridgeHi: biomePal.rockTop,
        bridgeBracket: biomePal.rockTrim,
      }
    : basePal;
  const visLeft = camX !== undefined ? Math.max(x, Math.floor(camX - 24)) : x;
  const visRight = camX !== undefined && camW !== undefined ? Math.min(x + w, Math.ceil(camX + camW + 24)) : x + w;

  // ------------------------------------------------------------------------
  // Variant A: Bioluminescent Bouncy Mushroom Pad
  // ------------------------------------------------------------------------
  if (plat.bounce) {
    const pulse = 0.65 + 0.35 * Math.sin(now * 0.0065 + x * 0.05);
    const cx = Math.round(x + w / 2);

    // Pulsing upward 3-tier stepped pixel bioluminescent halo (pure integer fillRect)
    drawSteppedPixelHalo(
      ctx,
      cx,
      y + 1,
      Math.max(18, Math.round(w * 0.56)),
      pal.bounceCap,
      pal.bounceHi,
      pal.bounceSpot,
      pulse * 0.92,
      x + y,
      0.42
    );

    // Ribbed stem / mossy anchor base underneath
    const stemW = Math.max(14, Math.round(w * 0.42));
    const stemX = Math.round(cx - stemW / 2);
    const stemH = Math.max(6, h - 6);
    bevelRect(ctx, stemX, y + 6, stemW, stemH, pal.mushStem, pal.outline);
    rect(ctx, stemX + 2, y + 8, Math.max(2, stemW - 6), Math.max(2, stemH - 3), '#f1f5f9');

    // Glowing ribbed gill underside
    rect(ctx, x + 2, y + 7, w - 4, 4, pal.outline);
    rect(ctx, x + 3, y + 7, w - 6, 3, pal.topSh);
    for (let gx = x + 5; gx < x + w - 5; gx += 5) {
      rect(ctx, gx, y + 7, 2, 3, pal.bounceHi);
    }

    // Domed bouncy mushroom cap with rounded pixel corners & crisp top catchlight
    rect(ctx, x + 2, y - 1, w - 4, 9, pal.outline);
    rect(ctx, x, y + 1, w, 7, pal.outline);
    rect(ctx, x + 1, y + 1, w - 2, 6, pal.bounceCap);
    rect(ctx, x + 3, y, w - 6, 3, pal.bounceHi);
    rect(ctx, x + 5, y, Math.max(4, w - 10), 1, '#ffffff');
    rect(ctx, x + 2, y + 1, 2, 1, pal.bounceHi);
    rect(ctx, x + w - 4, y + 1, 2, 1, pal.bounceHi);

    // Luminous polka spots along the cap
    for (let sx = x + 6; sx < x + w - 8; sx += 11) {
      const sy = y + 2 + ((sx >> 2) % 2);
      rect(ctx, sx, sy, 4, 3, pal.bounceSpot);
      rect(ctx, sx, sy, 2, 1, '#ffffff');
    }

    // Floating bounce shimmer motes above pad
    for (let i = 0; i < 3; i++) {
      const p = (now * 0.0028 + i * 0.33 + x * 0.01) % 1;
      const mx = x + 8 + ((w - 16) * (i + 0.5)) / 3 + Math.sin(now * 0.005 + i * 2) * 3;
      const my = y - 3 - p * 12;
      rect(ctx, mx, my, 2, 2, i % 2 === 0 ? pal.bounceHi : pal.bounceSpot);
    }
    return;
  }

  // ------------------------------------------------------------------------
  // Variant B: Ornate One-Way Bridge Deck / Marble Cornice
  // ------------------------------------------------------------------------
  if (plat.oneWay) {
    const deckH = Math.max(10, Math.min(16, h));

    // Drop shadow underneath deck
    ctx.fillStyle = 'rgba(6, 8, 16, 0.35)';
    ctx.fillRect(visLeft + 2, y + deckH, Math.max(0, visRight - visLeft - 4), 3);

    // Side corbel brackets (drawn if visible)
    if (x >= visLeft - 14 && x <= visRight + 14) {
      bevelRect(ctx, x + 2, y + deckH - 2, 8, 7, pal.bridgeBracket, pal.outline);
      rect(ctx, x + 4, y + deckH + 4, 4, 3, pal.outline);
    }
    if (x + w >= visLeft - 14 && x + w <= visRight + 14) {
      bevelRect(ctx, x + w - 10, y + deckH - 2, 8, 7, pal.bridgeBracket, pal.outline);
      rect(ctx, x + w - 8, y + deckH + 4, 4, 3, pal.outline);
    }

    // Main bridge beam outline + fill + crisp top-edge specular catchlight
    rect(ctx, visLeft, y, Math.max(0, visRight - visLeft), deckH, pal.outline);
    const bridgeInL = Math.max(x + 1, visLeft);
    const bridgeInR = Math.min(x + w - 1, visRight);
    const bridgeInW = Math.max(0, bridgeInR - bridgeInL);
    if (bridgeInW > 0) {
      rect(ctx, bridgeInL, y + 1, bridgeInW, deckH - 2, pal.bridgeDeck);
      // 2px bright top bevel + 1px razor-crisp walkable catchlight
      rect(ctx, bridgeInL, y + 1, bridgeInW, 2, pal.bridgeHi);
      rect(ctx, bridgeInL, y + 1, bridgeInW, 1, pal.topHi);
      rect(ctx, bridgeInL, y + deckH - 3, bridgeInW, 2, pal.bridgeSh);
      // Underside dark-ink overhang lip so floating bridge deck feels thick & grounded
      rect(ctx, bridgeInL, y + deckH, bridgeInW, 1, pal.outline);
    }

    // Plank seams, rivets, top specular glints & hanging underside teeth every 16px
    const tileStart = Math.floor((visLeft - x) / 16) * 16 + x;
    for (let tx = tileStart; tx < visRight; tx += 16) {
      if (tx < x + 2 || tx > x + w - 4) continue;
      // Vertical plank joint
      rect(ctx, tx, y + 1, 1, deckH - 2, pal.outline);
      rect(ctx, tx + 1, y + 2, 1, deckH - 4, pal.bridgeHi);
      // Crisp 1px specular catchlight dash along top walkable lip
      rect(ctx, tx + 2, y + 1, 5, 1, pal.accentBright);
      // Iron bolt / filigree rivet
      rect(ctx, tx + 3, y + 4, 2, 2, pal.bridgeBracket);

      // Subtle hanging underside overhang tooth / moss / root / bracket lug
      const underRoll = hash2d(tx + 11, y + deckH);
      if (underRoll > 0.42 && tx < x + w - 10) {
        const toothW = underRoll > 0.78 ? 5 : 3;
        const toothH = underRoll > 0.72 ? 3 : 2;
        rect(ctx, tx + 4, y + deckH, toothW + 2, toothH + 1, pal.outline);
        rect(
          ctx,
          tx + 5,
          y + deckH,
          toothW,
          toothH,
          theme === 'forestRuins'
            ? pal.topSh
            : theme === 'fungal'
              ? pal.topMain
              : theme === 'crystal'
                ? pal.crystalA
                : pal.bridgeSh
        );
        if (theme === 'forestRuins' && underRoll > 0.75) {
          rect(ctx, tx + 6, y + deckH + toothH, 1, 2, pal.topMain);
        }
      }

      // Theme-specific bridge trim!
      if (theme === 'forestRuins') {
        const mossRoll = hash2d(tx, y);
        if (mossRoll > 0.35) {
          rect(ctx, tx + 2, y, 10, 2, pal.topMain);
          rect(ctx, tx + 4, y - 1, 2, 2, pal.accent);
          if (mossRoll > 0.72) rect(ctx, tx + 8, y - 2, 1, 2, pal.accentBright);
        }
      } else if (theme === 'fungal') {
        rect(ctx, tx + 2, y + 1, 12, 2, pal.topMain);
        if (hash2d(tx, y + 7) > 0.45) {
          rect(ctx, tx + 5, y + 1, 4, 1, pal.topHi);
          rect(ctx, tx + 7, y + deckH, 2, 3, pal.accent);
        }
      } else if (theme === 'crystal') {
        rect(ctx, tx + 4, y + 4, 8, 2, pal.accent);
        rect(ctx, tx + 6, y + 4, 3, 1, pal.accentBright);
      } else if (theme === 'pathOfPain') {
        rect(ctx, tx + 2, y + 1, 12, 1, '#ffffff');
        rect(ctx, tx + 5, y + 4, 6, 2, '#e2e8f0');
        rect(ctx, tx + 7, y + 3, 2, 4, '#ffffff');
      } else {
        // starSanctum gilded rune dashes
        rect(ctx, tx + 3, y + 4, 5, 2, pal.accent);
        rect(ctx, tx + 10, y + 4, 2, 2, pal.accentBright);
      }
    }

    // Decorative end-cap iron plates
    if (x >= visLeft - 6 && x <= visRight + 6) {
      bevelRect(ctx, x, y, 5, deckH, pal.bridgeBracket, pal.outline);
    }
    if (x + w >= visLeft - 6 && x + w <= visRight + 6) {
      bevelRect(ctx, x + w - 5, y, 5, deckH, pal.bridgeBracket, pal.outline);
    }
    return;
  }

  // ------------------------------------------------------------------------
  // Variant C: Solid Stone / Wall / Ceiling / Floor Masonry Block
  // ------------------------------------------------------------------------
  const isCeiling = y <= 4;
  const isVerticalWall = w <= 32 && h > 48;

  // 1. Solid dark outline & mortar base
  rect(ctx, visLeft, y, Math.max(0, visRight - visLeft), h, pal.outline);
  const innerL = Math.max(x + 1, visLeft);
  const innerR = Math.min(x + w - 1, visRight);
  const innerW = Math.max(0, innerR - innerL);
  if (innerW <= 0 || h <= 2) return;

  rect(ctx, innerL, y + 1, innerW, h - 2, pal.mortar);

  // 2. Staggered Deterministic Pixel Brick Courses (16x12 tiles for crisp 60FPS!)
  const brickW = isVerticalWall ? 12 : 20;
  const brickH = 12;
  const rows = Math.ceil((h - 2) / brickH);

  for (let row = 0; row < rows; row++) {
    const by = y + 1 + row * brickH;
    const bh = Math.min(brickH - 1, y + h - 1 - by);
    if (bh <= 1) continue;

    const stagger = (row % 2) * Math.floor(brickW / 2);
    const colStart = Math.floor((innerL - (x + 1) + stagger) / brickW) - 1;
    const colEnd = Math.ceil((innerR - (x + 1) + stagger) / brickW);

    for (let col = colStart; col <= colEnd; col++) {
      const rawBx = x + 1 + col * brickW - stagger;
      const bx = Math.max(innerL, rawBx);
      const bxEnd = Math.min(innerR, rawBx + brickW - 1);
      const bw = bxEnd - bx;
      if (bw <= 1) continue;

      const hVal = hash2d(col * 3 + Math.floor(x / 16), row * 7 + Math.floor(y / 12));
      const baseCol = hVal < 0.34 ? pal.brickA : hVal < 0.68 ? pal.brickB : pal.brickC;

      rect(ctx, bx, by, bw, bh, baseCol);
      // Top-left bevel highlight & bottom shadow for crisp Terraria/Dead Cells masonry depth
      rect(ctx, bx, by, bw, 1, pal.brickHi);
      if (bw > 3) rect(ctx, bx, by + 1, 1, bh - 2, pal.brickHi);
      rect(ctx, bx, by + bh - 1, bw, 1, pal.brickSh);

      // Theme-specific embedded masonry details
      if (theme === 'pathOfPain') {
        // Fluted White Palace marble grooves
        if (bw >= 10) {
          rect(ctx, bx + 4, by + 2, 1, bh - 4, pal.brickSh);
          rect(ctx, bx + 5, by + 2, 1, bh - 4, pal.brickHi);
          rect(ctx, bx + bw - 5, by + 2, 1, bh - 4, pal.brickSh);
        }
      } else if (theme === 'crystal' && hVal > 0.8 && bw >= 8 && bh >= 6) {
        // Embedded glowing crystal vein
        const shimmer = Math.sin(now * 0.004 + col * 1.9 + row) > 0.25;
        rect(ctx, bx + 3, by + 3, 4, 2, pal.accent);
        rect(ctx, bx + 5, by + 5, 3, 2, pal.crystalA);
        if (shimmer) rect(ctx, bx + 4, by + 3, 2, 1, '#ffffff');
      } else if (theme === 'starSanctum' && hVal > 0.78 && bw >= 10 && bh >= 7) {
        // Etched golden-celestial rune glyph inside obsidian brick
        rect(ctx, bx + 4, by + 3, 5, 1, pal.accent);
        rect(ctx, bx + 6, by + 3, 1, 4, pal.accent);
        rect(ctx, bx + 4, by + 6, 5, 1, pal.accentBright);
      } else if (theme === 'forestRuins' && hVal < 0.16 && bw >= 8 && bh >= 6) {
        // Cracked masonry + mossy pocket
        rect(ctx, bx + 3, by + 2, 1, 3, pal.mortar);
        rect(ctx, bx + 4, by + 4, 2, 1, pal.mortar);
        rect(ctx, bx + 2, by + 1, 3, 2, pal.topSh);
      } else if (theme === 'fungal' && hVal > 0.82 && bw >= 8 && bh >= 6) {
        // Bioluminescent mycelium dots in mortar
        rect(ctx, bx + 3, by + 3, 2, 2, pal.accent);
        rect(ctx, bx + 6, by + 5, 2, 1, pal.accentBright);
      } else if (hVal > 0.88 && bw >= 8 && bh >= 6) {
        // Classic weathered masonry crack
        rect(ctx, bx + 4, by + 2, 1, 3, pal.mortar);
        rect(ctx, bx + 5, by + 4, 2, 1, pal.mortar);
      }
    }
  }

  // 3. Top Surface Cap / Grass / Mycelium / Trim + Crisp Top-Edge Pixel Specular Catchlight
  if (!isCeiling && !isVerticalWall) {
    rect(ctx, innerL, y + 1, innerW, 4, pal.topMain);
    // Crisp 2px walkable bevel catchlight so platforms pop unmistakably against dark biome backdrops
    rect(ctx, innerL, y + 1, innerW, 2, pal.topHi);
    rect(ctx, innerL, y + 2, innerW, 1, pal.topMain);
    rect(ctx, innerL, y + 5, innerW, 2, pal.topSh);
    // Corner specular catchlight pixels at walkable lip ends
    if (x + 1 >= innerL && x + 4 <= innerR) {
      rect(ctx, x + 1, y + 1, 3, 1, '#ffffff');
    }
    if (x + w - 4 >= innerL && x + w - 1 <= innerR) {
      rect(ctx, x + w - 4, y + 1, 3, 1, '#ffffff');
    }

    const trimStart = Math.floor((innerL - x) / 12) * 12 + x;
    for (let tx = trimStart; tx < innerR; tx += 12) {
      if (tx < x + 2 || tx > x + w - 6) continue;
      const r = hash2d(tx, y + 31);

      // Segmented 1px crisp top-edge specular catchlight dash along the turf/stone lip
      if (r > 0.24) {
        const glintW = r > 0.72 ? 5 : 3;
        rect(ctx, tx + 2, y + 1, glintW, 1, theme === 'pathOfPain' ? '#ffffff' : pal.accentBright);
      }

      if (theme === 'forestRuins') {
        // Overhanging emerald moss lobes & pixel grass blades
        const dropH = r > 0.65 ? 5 : r > 0.3 ? 3 : 2;
        rect(ctx, tx + 1, y + 4, 6, dropH, pal.topMain);
        rect(ctx, tx + 2, y + 4 + dropH, 3, 1, pal.topSh);
        if (r > 0.35) {
          rect(ctx, tx + 2, y - 2, 1, 3, pal.accent);
          rect(ctx, tx + 4, y - 3, 1, 4, pal.topHi);
        }
        if (r > 0.8) {
          // Tiny forest root / wildflower pixel
          rect(ctx, tx + 7, y - 2, 2, 2, '#fde047');
        }
      } else if (theme === 'fungal') {
        // Glowing mycelium overhang + tiny spore caps
        const dropH = r > 0.55 ? 4 : 2;
        rect(ctx, tx + 1, y + 4, 7, dropH, pal.topMain);
        if (r > 0.4) {
          rect(ctx, tx + 3, y - 1, 3, 2, pal.topHi);
          rect(ctx, tx + 7, y - 2, 2, 2, pal.accentBright);
        }
      } else if (theme === 'crystal') {
        // Faceted amethyst rim + sparkling crystal teeth
        rect(ctx, tx + 2, y + 1, 6, 2, pal.topHi);
        if (r > 0.52) {
          rect(ctx, tx + 3, y - 2, 3, 3, pal.accent);
          rect(ctx, tx + 4, y - 3, 1, 2, '#ffffff');
        }
      } else if (theme === 'pathOfPain') {
        // Ornate carved marble cornice molding
        rect(ctx, tx, y + 1, 10, 2, '#f8fafc');
        rect(ctx, tx + 3, y + 4, 4, 2, '#94a3b8');
        rect(ctx, tx + 1, y + 6, 10, 1, '#334155');
      } else {
        // starSanctum gilded rune border
        rect(ctx, tx + 1, y + 1, 8, 2, pal.topHi);
        if (r > 0.45) {
          rect(ctx, tx + 4, y + 4, 3, 2, pal.accentBright);
        }
      }
    }

    // 3B. Underside Overhang Dark-Ink Drop Lip & Hanging Pixel Stone / Moss / Root Teeth
    // Grounds floating masonry platforms with handcrafted Dead Cells / Celeste silhouettes
    if (h >= 12) {
      rect(ctx, innerL, y + h - 3, innerW, 2, pal.brickSh);
      rect(ctx, visLeft, y + h - 1, Math.max(0, visRight - visLeft), 2, pal.outline);

      const toothStart = Math.floor((innerL - x) / 14) * 14 + x;
      for (let tx = toothStart; tx < innerR; tx += 14) {
        if (tx < x + 3 || tx > x + w - 9) continue;
        const tr = hash2d(tx + 5, y + h + 19);
        if (tr < 0.34) continue;

        const toothW = tr > 0.74 ? 6 : 4;
        const toothH = tr > 0.82 ? 4 : tr > 0.56 ? 3 : 2;
        // Dark-ink stepped stone overhang tooth
        rect(ctx, tx, y + h, toothW + 2, toothH + 1, pal.outline);
        rect(ctx, tx + 1, y + h, toothW, toothH, pal.brickSh);
        if (toothW >= 5) {
          rect(ctx, tx + 1, y + h, 2, 1, pal.brickB);
        }
        // Tapered lower pixel tip for longer crags
        if (toothH >= 3) {
          rect(ctx, tx + 2, y + h + toothH, Math.max(2, toothW - 2), 2, pal.outline);
          rect(ctx, tx + 2, y + h + toothH, Math.max(1, toothW - 3), 1, pal.mortar);
        }

        // Theme-flavored hanging pixel root / moss / crystal / marble dentil
        if (theme === 'forestRuins' && tr > 0.62) {
          rect(ctx, tx + 2, y + h + toothH, 2, 2, pal.topSh);
          if (tr > 0.84) {
            rect(ctx, tx + 3, y + h + toothH + 2, 1, 3, '#4a2c17'); // Gnarled hanging root
          } else {
            rect(ctx, tx + 2, y + h + toothH + 1, 1, 2, pal.topMain); // Moss tuft
          }
        } else if (theme === 'fungal' && tr > 0.68) {
          rect(ctx, tx + 2, y + h + toothH, 2, 2, pal.topSh);
          rect(ctx, tx + 2, y + h + toothH + 2, 1, 2, pal.accent);
        } else if (theme === 'crystal' && tr > 0.7) {
          rect(ctx, tx + 2, y + h + 1, 2, toothH, pal.crystalA);
          rect(ctx, tx + 2, y + h + toothH, 1, 2, pal.accentBright);
        } else if (theme === 'pathOfPain' && tr > 0.58) {
          rect(ctx, tx + 1, y + h, toothW, 1, pal.stoneHi);
        } else if (theme === 'starSanctum' && tr > 0.72) {
          rect(ctx, tx + 2, y + h + 1, 2, 2, pal.accent);
        }
      }
    }
  }

  // 4. Ceiling Underside Trim (hanging jagged stone lip / molding)
  if (isCeiling) {
    rect(ctx, innerL, y + h - 4, innerW, 3, pal.brickSh);
    rect(ctx, innerL, y + h - 2, innerW, 1, pal.outline);
    const ceilStart = Math.floor((innerL - x) / 16) * 16 + x;
    for (let tx = ceilStart; tx < innerR; tx += 16) {
      if (tx < x + 4 || tx > x + w - 8) continue;
      const r = hash2d(tx, 99);
      if (r > 0.5) {
        rect(ctx, tx + 2, y + h - 1, 6, 2, pal.brickSh);
        if (theme === 'forestRuins') rect(ctx, tx + 3, y + h, 4, 2, pal.topSh);
        if (theme === 'pathOfPain') rect(ctx, tx + 2, y + h - 3, 10, 1, pal.topHi);
      }
    }
  }

  // 5. Vertical Side-Wall Highlight Rim (crisp inner dungeon edge)
  if (isVerticalWall) {
    const isLeftWall = x < 40;
    const edgeX = isLeftWall ? x + w - 3 : x + 1;
    rect(ctx, edgeX, y + 2, 2, h - 4, pal.brickHi);
    if (theme === 'pathOfPain') {
      rect(ctx, edgeX, y + 2, 1, h - 4, '#f8fafc');
    } else if (theme === 'starSanctum') {
      for (let ry = y + 16; ry < y + h - 16; ry += 32) {
        rect(ctx, edgeX, ry, 2, 6, pal.accent);
      }
    }
  }
}

// ============================================================================
// 3. Detailed Pixel-Art Prop Renderer (All 14 PropKinds)
// ============================================================================
export function drawRoomProp(
  ctx: CanvasRenderingContext2D,
  prop: RoomProp,
  theme: RoomTheme,
  now: number
): void {
  if (!Number.isFinite(prop.x) || !Number.isFinite(prop.y)) return;
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  now = safeNow;
  const pal = THEME_STYLES[theme];
  const x = Math.round(prop.x);
  const y = Math.round(prop.y);
  const scale = typeof prop.scale === 'number' && Number.isFinite(prop.scale) && prop.scale > 0 ? prop.scale : 1;
  const phase = prop.x * 0.037 + prop.y * 0.019 + prop.variant * 1.7;
  const step2 = ((now >> 8) + prop.variant + (x & 3)) & 1;
  const step4 = ((now >> 8) + prop.variant + (x & 7)) & 3;
  const isFront = prop.layer === 'front';

  ctx.save();
  try {
  if (isFront) {
    ctx.globalAlpha = 0.92;
  }

  switch (prop.kind) {
    // ----------------------------------------------------------------------
    // 1. Chain Lantern (swaying wrought-iron chain + flickering lantern + halo)
    // ----------------------------------------------------------------------
    case 'chainLantern': {
      const chainH = prop.h ?? 44;
      const sway = Math.sin(now * 0.0019 + phase) * 0.08;

      ctx.translate(x, y);
      ctx.rotate(sway);

      // Ceiling mounting bracket
      bevelRect(ctx, -4, -1, 8, 4, '#475569', '#090d16');

      // Forged iron chain links
      for (let cy = 3; cy < chainH - 12; cy += 5) {
        const wide = ((cy - 3) / 5) % 2 === 0;
        if (wide) {
          rect(ctx, -2, cy, 4, 5, '#1e293b');
          rect(ctx, -1, cy + 1, 2, 3, '#090d16');
          rect(ctx, -2, cy + 1, 1, 2, '#94a3b8');
        } else {
          rect(ctx, -1, cy, 2, 5, '#334155');
          rect(ctx, -1, cy + 1, 1, 2, '#cbd5e1');
        }
      }

      const ly = chainH - 12;
      const flicker = Math.sin(now * 0.015 + phase * 3) * 1.6;

      // Crisp 3-tier flat-topped stepped pixel light halo (pure integer fillRect)
      drawSteppedPixelHalo(
        ctx,
        0,
        ly + 8,
        Math.round(24 + flicker),
        pal.flameOuter,
        pal.flameMid,
        pal.flameCore,
        1.0,
        prop.x + prop.variant
      );

      // Wrought-iron lantern cap & finial
      rect(ctx, -2, ly - 3, 4, 3, '#64748b');
      bevelRect(ctx, -6, ly, 12, 3, '#475569', '#090d16');
      rect(ctx, -5, ly, 10, 1, '#cbd5e1');
      // Cage body
      rect(ctx, -5, ly + 3, 10, 10, '#0f172a');
      // Glowing glass & flickering flame inside
      rect(ctx, -4, ly + 4, 8, 8, pal.flameOuter);
      rect(ctx, -3, ly + 5, 6, 6, pal.flameMid);
      const fy = Math.round(Math.sin(now * 0.02 + phase) * 0.8);
      rect(ctx, -1, ly + 6 + fy, 2, 4, pal.flameCore);
      rect(ctx, -1, ly + 7 + fy, 1, 2, '#ffffff');
      // Gentle 2-step pure-integer flame tip flicker pixel
      rect(ctx, step2 === 0 ? -1 : 0, ly + 5 + fy - step2, 1, 1, '#ffffff');
      // Vertical iron cage bars + warm specular catchlight on flicker beat
      rect(ctx, -5, ly + 3, 1, 10, '#334155');
      rect(ctx, 4, ly + 3, 1, 10, '#334155');
      rect(ctx, 0, ly + 3, 1, 10, '#1e293b');
      if (step2 === 1) {
        rect(ctx, -5, ly + 6, 1, 3, pal.flameCore);
      }
      // Lantern base & bottom finial
      bevelRect(ctx, -5, ly + 13, 10, 3, '#475569', '#090d16');
      rect(ctx, -1, ly + 16, 2, 2, '#64748b');
      break;
    }

    // ----------------------------------------------------------------------
    // 2. Hanging Chain (swaying steel links with metallic speculars & shackle)
    // ----------------------------------------------------------------------
    case 'hangingChain': {
      const chainH = prop.h ?? 52;
      const sway = Math.sin(now * 0.0016 + phase) * 0.065;

      ctx.translate(x, y);
      ctx.rotate(sway);

      rect(ctx, -3, -1, 6, 3, '#334155');
      for (let cy = 2; cy < chainH; cy += 6) {
        const alt = ((cy - 2) / 6) % 2 === 0;
        if (alt) {
          rect(ctx, -2, cy, 5, 6, '#0f172a');
          rect(ctx, -1, cy + 1, 3, 4, '#475569');
          rect(ctx, 0, cy + 2, 1, 2, '#0f172a');
          rect(ctx, -1, cy + 1, 1, 2, '#cbd5e1');
        } else {
          rect(ctx, -1, cy, 3, 6, '#1e293b');
          rect(ctx, 0, cy + 1, 1, 4, '#64748b');
          rect(ctx, 0, cy + 1, 1, 1, '#e2e8f0');
        }
      }

      // Optional bottom iron shackle / ring
      if (prop.variant % 2 === 0) {
        rect(ctx, -4, chainH - 1, 8, 6, '#0f172a');
        rect(ctx, -3, chainH, 6, 4, '#475569');
        rect(ctx, -2, chainH + 1, 4, 2, '#0f172a');
        rect(ctx, -3, chainH, 2, 1, isFront ? '#f8fafc' : '#cbd5e1');
      } else if (isFront) {
        // Crisp foreground metallic specular pixel on lower chain tip
        rect(ctx, -1, chainH - 5, 1, 2, '#f8fafc');
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 3. Vine Cluster (multi-strand swaying pixel vines + leaves + glowing buds)
    // ----------------------------------------------------------------------
    case 'vineCluster': {
      const baseH = prop.h ?? 46;
      const strands = 3 + (prop.variant % 2);
      const offsets = [-9, -2, 5, 11];
      const vineMain = theme === 'fungal' ? '#0f766e' : '#166534';
      const vineHi = theme === 'fungal' ? '#2dd4bf' : '#22c55e';
      const budCol = theme === 'fungal' ? '#c4b5fd' : '#fde047';

      for (let s = 0; s < strands; s++) {
        const ox = offsets[s % offsets.length];
        const len = Math.round(baseH * (0.58 + hash2d(prop.x + s, prop.variant) * 0.5));
        const segments = Math.max(4, Math.floor(len / 6));

        for (let seg = 0; seg < segments; seg++) {
          const t = seg / segments;
          const swayX = Math.round(Math.sin(now * 0.0022 + phase + s * 1.1 + t * 2.4) * (1.2 + t * 3.5));
          const vx = x + ox + swayX;
          const vy = y + seg * 6;

          rect(ctx, vx - 1, vy, 3, 6, '#0b1c14');
          rect(ctx, vx, vy, 2, 6, vineMain);

          // Alternating pixel leaves
          if (seg > 0 && seg % 2 === s % 2) {
            const side = seg % 4 === 0 ? -1 : 1;
            rect(ctx, vx + side * 2, vy + 1, 3, 2, vineHi);
            rect(ctx, vx + side * 3, vy + 2, 2, 1, pal.accent);
            if (isFront && seg % 4 === 0) {
              rect(ctx, vx + side * 2, vy + 1, 2, 1, pal.accentBright);
            }
          }

          // Glowing forest bud at tip with 3-tier stepped pixel halo + 2-step dew glint pixel
          if (seg === segments - 1 && (s === 1 || prop.variant % 2 === 0)) {
            const glowPulse = 0.65 + 0.35 * Math.sin(now * 0.005 + phase + s);
            drawSteppedPixelHalo(
              ctx,
              vx,
              vy + 5,
              10,
              pal.accent,
              budCol,
              '#ffffff',
              glowPulse * 0.82,
              prop.x + s * 13
            );
            rect(ctx, vx - 1, vy + 4, 3, 4, budCol);
            rect(ctx, vx, vy + 5, 1, 2, '#ffffff');
            rect(ctx, vx - 1 + ((step2 + s) & 1), vy + 4 + ((step2 + s) & 1), 1, 1, '#ffffff');
          }
        }
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 4. Stalactite (stepped rock/crystal icicles + falling glowing droplet!)
    // ----------------------------------------------------------------------
    case 'stalactite': {
      const mainH = prop.h ?? 30;
      const isCrystal = theme === 'crystal' || theme === 'starSanctum';
      const bodyCol = isCrystal ? pal.crystalA : pal.stoneBase;
      const hiCol = isCrystal ? pal.crystalB : pal.stoneHi;
      const shCol = isCrystal ? pal.brickSh : pal.stoneSh;

      const drawSpike = (sx: number, sw: number, sh: number) => {
        const steps = Math.max(3, Math.floor(sh / 5));
        for (let i = 0; i < steps; i++) {
          const frac = 1 - i / steps;
          const curW = Math.max(2, Math.round(sw * frac));
          const sy = y + Math.round((sh * i) / steps);
          const stepH = Math.ceil(sh / steps) + 1;
          const left = Math.round(sx - curW / 2);
          rect(ctx, left - 1, sy, curW + 2, stepH, pal.outline);
          rect(ctx, left, sy, curW, stepH, bodyCol);
          if (curW >= 3) {
            rect(ctx, left, sy, Math.max(1, Math.floor(curW * 0.35)), stepH, hiCol);
            rect(ctx, left + curW - 1, sy, 1, stepH, shCol);
          }
        }
        if (isCrystal) {
          rect(ctx, sx - 1, y + 4, 1, Math.max(4, Math.floor(sh * 0.45)), '#ffffff');
        }
      };

      drawSpike(x - 7, 8, Math.round(mainH * 0.62));
      drawSpike(x + 7, 7, Math.round(mainH * 0.52));
      drawSpike(x, 12, mainH);

      // Periodic glowing water droplet falling from center tip
      const cycle = (now * 0.00055 + phase * 0.37) % 1;
      const dropCol = isCrystal ? pal.accentBright : '#7dd3fc';
      if (cycle < 0.25) {
        // Swelling droplet on tip
        const r = cycle > 0.14 ? 3 : 2;
        rect(ctx, x - 1, y + mainH, r, r, dropCol);
      } else if (cycle < 0.65) {
        // Accelerating drop fall
        const ft = (cycle - 0.25) / 0.4;
        const dy = y + mainH + Math.round(ft * ft * 64);
        rect(ctx, x - 1, dy, 2, 3, dropCol);
        rect(ctx, x - 1, dy, 1, 1, '#ffffff');
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 5. Banner (regal notched dungeon cloth banner with crest & wind wave)
    // ----------------------------------------------------------------------
    case 'banner': {
      const bh = prop.h ?? 54;
      const bw = 20;
      const halfW = bw / 2;

      // Wrought-iron crossbar & finials
      rect(ctx, x - halfW - 4, y + 2, bw + 8, 4, '#0f172a');
      rect(ctx, x - halfW - 3, y + 3, bw + 6, 2, '#94a3b8');
      bevelRect(ctx, x - halfW - 5, y + 1, 4, 6, '#eab308', '#0f172a');
      bevelRect(ctx, x + halfW + 1, y + 1, 4, 6, '#eab308', '#0f172a');

      // Hanging cloth slices with gentle wave toward bottom hem
      const slices = Math.max(8, Math.floor((bh - 6) / 4));
      for (let i = 0; i < slices; i++) {
        const t = i / slices;
        const wave = Math.round(Math.sin(now * 0.0032 + phase + t * 2.5) * (t * 2.4));
        const sy = y + 6 + i * 4;
        const sliceH = 5;

        // Swallowtail notch at bottom 2 slices
        if (i >= slices - 2) {
          const notchW = i === slices - 1 ? 8 : 4;
          const sideW = Math.floor((bw - notchW) / 2);
          rect(ctx, x - halfW + wave - 1, sy, sideW + 2, sliceH, pal.outline);
          rect(ctx, x - halfW + wave, sy, sideW, sliceH - 1, pal.bannerCloth);
          rect(ctx, x - halfW + wave, sy, 2, sliceH - 1, pal.bannerTrim);

          rect(ctx, x + halfW - sideW + wave - 1, sy, sideW + 2, sliceH, pal.outline);
          rect(ctx, x + halfW - sideW + wave, sy, sideW, sliceH - 1, pal.bannerDark);
          rect(ctx, x + halfW - 2 + wave, sy, 2, sliceH - 1, pal.bannerTrim);
        } else {
          rect(ctx, x - halfW + wave - 1, sy, bw + 2, sliceH, pal.outline);
          rect(ctx, x - halfW + wave, sy, bw, sliceH, pal.bannerCloth);
          // Right-side shadow fold
          rect(ctx, x + 2 + wave, sy, halfW - 2, sliceH, pal.bannerDark);
          // Gold/silver side trim stripes
          rect(ctx, x - halfW + 1 + wave, sy, 2, sliceH, pal.bannerTrim);
          rect(ctx, x + halfW - 3 + wave, sy, 2, sliceH, pal.bannerTrim);
        }
      }

      // Woven pixel crest emblem in upper-center + subtle 2-step gold thread glint
      const crestWave = Math.round(Math.sin(now * 0.0032 + phase + 0.9) * 0.9);
      const cy = y + 18;
      rect(ctx, x - 3 + crestWave, cy, 6, 6, pal.bannerTrim);
      rect(ctx, x - 1 + crestWave, cy - 3, 2, 12, pal.bannerCrest);
      rect(ctx, x - 4 + crestWave, cy + 2, 8, 2, pal.bannerCrest);
      rect(ctx, x - 1 + crestWave, cy + 2, 2, 2, '#ffffff');
      rect(ctx, step2 === 0 ? x - halfW - 4 : x + halfW + 2, y + 2, 1, 1, '#fef9c3');
      break;
    }

    // ----------------------------------------------------------------------
    // 6. Brazier (iron tripod bowl + roaring 3-layer flame + embers + floor glow)
    // ----------------------------------------------------------------------
    case 'brazier': {
      const flicker = Math.sin(now * 0.017 + phase) * 2;

      // Crisp 3-tier stepped pixel floor light pool + roaring flame halo (pure integer fillRect)
      drawSteppedPixelHalo(
        ctx,
        x,
        y - 1,
        Math.round(25 + flicker),
        pal.flameOuter,
        pal.flameMid,
        pal.flameCore,
        0.85,
        prop.x + 3,
        0.3
      );
      drawSteppedPixelHalo(
        ctx,
        x,
        y - 24,
        Math.round(25 + flicker),
        pal.flameOuter,
        pal.flameMid,
        pal.flameCore,
        1.05,
        prop.x + 19
      );

      // Iron tripod legs & crossbar
      rect(ctx, x - 9, y - 12, 3, 12, '#0f172a');
      rect(ctx, x - 8, y - 12, 2, 11, '#475569');
      rect(ctx, x + 6, y - 12, 3, 12, '#0f172a');
      rect(ctx, x + 7, y - 12, 1, 11, '#334155');
      rect(ctx, x - 1, y - 10, 2, 10, '#1e293b');
      rect(ctx, x - 8, y - 6, 16, 2, '#334155');

      // Forged iron fire bowl + warm firelight rim reflection
      bevelRect(ctx, x - 10, y - 19, 20, 8, '#334155', '#090d16');
      bevelRect(ctx, x - 12, y - 21, 24, 4, '#64748b', '#090d16');
      rect(ctx, x - 10, y - 21, 20, 1, pal.flameMid);
      // Glowing coal bed + 2-step ember twinkle pixels
      rect(ctx, x - 9, y - 21, 18, 2, pal.flameOuter);
      rect(ctx, x - 6 + step2 * 2, y - 21, 2, 1, pal.flameCore);
      rect(ctx, x + 4 - step2 * 2, y - 20, 2, 1, '#ffffff');

      // Animated roaring layered pixel fire + crisp 2-step flame tip flicker pixels
      const f1 = Math.round(Math.sin(now * 0.019 + phase) * 2);
      const f2 = Math.round(Math.cos(now * 0.023 + phase * 1.4) * 2);
      rect(ctx, x - 7, y - 28 - Math.max(0, f1), 14, 8 + Math.max(0, f1), pal.flameOuter);
      rect(ctx, x - 5, y - 33 - Math.max(0, f2), 10, 12 + Math.max(0, f2), pal.flameOuter);
      rect(ctx, x - 5, y - 27 - Math.max(0, f2), 10, 7 + Math.max(0, f2), pal.flameMid);
      rect(ctx, x - 3, y - 31 + f1, 6, 9, pal.flameMid);
      rect(ctx, x - 2, y - 27 + Math.round(f2 * 0.5), 4, 6, pal.flameCore);
      rect(ctx, x - 1, y - 25, 2, 3, '#ffffff');
      // 2-step pure-integer alternating flame lick pixels
      rect(ctx, step2 === 0 ? x - 4 : x + 2, y - 35 - Math.max(0, f2), 2, 2, pal.flameMid);
      rect(ctx, step2 === 0 ? x + 1 : x - 2, y - 32 + f1, 1, 2, pal.flameCore);

      // Rising glowing embers (pixel-snapped)
      for (let i = 0; i < 4; i++) {
        const p = (now * 0.0022 + i * 0.25 + phase * 0.1) % 1;
        const ex = Math.round(x + Math.sin(now * 0.006 + i * 2.1 + phase) * 8);
        const ey = Math.round(y - 26 - p * 26);
        rect(ctx, ex, ey, 2, 2, i % 2 === 0 ? pal.flameCore : pal.flameMid);
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 7. Ruin Pillar (carved stone column, capital, cracks, moss/runes)
    // ----------------------------------------------------------------------
    case 'ruinPillar': {
      const ph = prop.h ?? 74;
      const shaftW = 14;
      const topY = y - ph;

      // Ground contact shadow
      ctx.fillStyle = 'rgba(6, 8, 16, 0.35)';
      ctx.fillRect(x - 12, y - 2, 24, 3);

      // Stepped plinth base
      bevelRect(ctx, x - 11, y - 6, 22, 6, pal.stoneSh, pal.outline);
      bevelRect(ctx, x - 9, y - 11, 18, 6, pal.stoneBase, pal.outline);

      // Column shaft
      bevelRect(ctx, x - shaftW / 2, topY + 10, shaftW, ph - 20, pal.stoneBase, pal.outline);
      // Vertical architectural fluting lines
      rect(ctx, x - 4, topY + 12, 2, ph - 24, pal.stoneHi);
      rect(ctx, x + 2, topY + 12, 2, ph - 24, pal.stoneSh);

      // Weathered cracks & stone joints
      for (let jy = topY + 22; jy < y - 18; jy += 16) {
        rect(ctx, x - 6, jy, 12, 1, pal.outline);
        if (hash2d(prop.x, jy) > 0.55) {
          rect(ctx, x - 2, jy + 1, 1, 4, pal.outline);
          rect(ctx, x - 1, jy + 4, 2, 1, pal.outline);
        }
      }

      // Carved capital (broken top on odd variants for authentic ruin feel!)
      if (prop.variant % 3 === 0) {
        bevelRect(ctx, x - 9, topY + 5, 18, 6, pal.stoneHi, pal.outline);
        bevelRect(ctx, x - 11, topY, 22, 6, pal.stoneBase, pal.outline);
        rect(ctx, x - 10, topY + 1, 8, 1, theme === 'pathOfPain' ? '#ffffff' : pal.stoneHi);
      } else {
        // Broken diagonal weathered top
        rect(ctx, x - 8, topY + 4, 16, 7, pal.outline);
        rect(ctx, x - 7, topY + 5, 14, 5, pal.stoneBase);
        rect(ctx, x - 7, topY + 2, 7, 4, pal.stoneHi);
        rect(ctx, x - 6, topY + 2, 4, 1, theme === 'pathOfPain' ? '#ffffff' : pal.accentBright);
        rect(ctx, x + 1, topY + 6, 5, 3, pal.stoneSh);
      }

      // Theme detail: moss vines or glowing etched runes with animated crystal glint
      if (theme === 'forestRuins' || theme === 'fungal') {
        rect(ctx, x - 7, topY + 14, 5, 4, pal.topMain);
        rect(ctx, x - 6, topY + 18, 3, 10, pal.topMain);
        rect(ctx, x - 5, topY + 16, 2, 3, pal.accent);
        rect(ctx, x + 2, y - 16, 5, 4, pal.topMain);
        // Subtle 2-step dew/spore glint pixel on hanging moss
        rect(ctx, x - 5, topY + 16 + step2 * 6, 1, 1, pal.accentBright);
      } else if (theme === 'starSanctum' || theme === 'crystal') {
        let runeIdx = 0;
        for (let ry = topY + 18; ry < y - 20; ry += 14) {
          rect(ctx, x - 1, ry, 2, 5, pal.accent);
          rect(ctx, x - 1, ry + 1, 1, 2, '#ffffff');
          // Subtle traveling 4-step arcane crystal glint cross on active rune
          if ((runeIdx & 3) === step4) {
            rect(ctx, x - 2, ry + 2, 4, 1, pal.accentBright);
            rect(ctx, x - 1, ry + 1, 2, 3, '#ffffff');
          }
          runeIdx++;
        }
      } else {
        // pathOfPain silver collar bands + subtle marble glint
        rect(ctx, x - 7, topY + 18, 14, 2, '#e2e8f0');
        rect(ctx, x - 7, y - 18, 14, 2, '#e2e8f0');
        rect(ctx, x - 5 + step2 * 6, topY + 18, 3, 1, '#ffffff');
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 8. Mushroom Cluster (trio of glowing pixel toadstools + drifting spores)
    // ----------------------------------------------------------------------
    case 'mushroomCluster': {
      ctx.translate(x, y);
      if (scale !== 1) ctx.scale(scale, scale);

      // Crisp 3-tier flat-topped stepped pixel bioluminescent halo (pure integer fillRect)
      const pulse = 0.72 + 0.28 * Math.sin(now * 0.004 + phase);
      drawSteppedPixelHalo(
        ctx,
        0,
        -11,
        19,
        pal.mushCapA,
        pal.bounceHi,
        pal.mushSpot,
        pulse * 0.95,
        prop.x + prop.variant
      );

      const drawToadstool = (mx: number, mh: number, capW: number, capCol: string) => {
        const capY = -mh;
        const half = Math.floor(capW / 2);
        // Stem
        rect(ctx, mx - 2, capY + 4, 4, mh - 4, pal.outline);
        rect(ctx, mx - 1, capY + 4, 2, mh - 4, pal.mushStem);
        // Cap outline & dome
        rect(ctx, mx - half - 1, capY + 1, capW + 2, 5, pal.outline);
        rect(ctx, mx - half + 1, capY - 1, capW - 2, 7, pal.outline);
        rect(ctx, mx - half, capY + 1, capW, 4, capCol);
        rect(ctx, mx - half + 2, capY, capW - 4, 2, pal.bounceHi);
        // Glowing spots
        rect(ctx, mx - half + 2, capY + 2, 2, 2, pal.mushSpot);
        if (capW >= 10) rect(ctx, mx + 1, capY + 1, 2, 2, pal.mushSpot);
      };

      // Left medium, right small, center tall
      drawToadstool(-8, 12, 10, pal.mushCapB);
      drawToadstool(8, 9, 8, pal.mushCapA);
      drawToadstool(0, 18, 14, pal.mushCapA);

      // Crisp 1px foreground dome rim catchlight + 2-step bioluminescent spot sparkle
      if (isFront) {
        rect(ctx, -4, -18, 8, 1, '#ffffff');
        rect(ctx, -10, -12, 4, 1, pal.mushSpot);
      }
      rect(ctx, step2 === 0 ? -5 : 1, step2 === 0 ? -16 : -17, 1, 1, '#ffffff');

      // Tiny mossy base tuft
      rect(ctx, -10, -2, 20, 2, pal.topSh);

      // Floating glowing spores (pixel-snapped)
      for (let i = 0; i < 3; i++) {
        const p = (now * 0.0016 + i * 0.34 + phase * 0.2) % 1;
        const sx = Math.round(Math.sin(now * 0.003 + i * 2.2 + phase) * 9);
        const sy = Math.round(-14 - p * 18);
        rect(ctx, sx, sy, 2, 2, i % 2 === 0 ? pal.mushSpot : pal.bounceHi);
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 9. Crystal Cluster (faceted multi-shard crystals + shifting sparkles!)
    // ----------------------------------------------------------------------
    case 'crystalCluster': {
      ctx.translate(x, y);
      if (scale !== 1) ctx.scale(scale, scale);

      // Crisp 3-tier flat-topped stepped pixel crystal refraction halo (pure integer fillRect)
      const pulse = 0.72 + 0.28 * Math.sin(now * 0.0045 + phase);
      drawSteppedPixelHalo(
        ctx,
        0,
        -13,
        21,
        pal.crystalA,
        pal.crystalB,
        pal.crystalCore,
        pulse * 0.98,
        prop.x + prop.variant
      );

      const drawShard = (sx: number, w: number, h: number, tilt: number, col: string) => {
        const layers = Math.max(4, Math.floor(h / 4));
        for (let i = 0; i < layers; i++) {
          const t = i / layers;
          const curW = Math.max(2, Math.round(w * (1 - t * 0.72)));
          const cx = Math.round(sx + tilt * t);
          const cy = -Math.round((h * (i + 1)) / layers);
          const sh = Math.ceil(h / layers) + 1;
          rect(ctx, cx - Math.floor(curW / 2) - 1, cy, curW + 2, sh, pal.outline);
          rect(ctx, cx - Math.floor(curW / 2), cy, curW, sh, col);
          // Bright crystal facet edge
          rect(ctx, cx - Math.floor(curW / 2), cy, Math.max(1, Math.floor(curW * 0.4)), sh, pal.crystalCore);
        }
      };

      drawShard(-7, 7, 16, -4, pal.crystalB);
      drawShard(7, 7, 14, 4, pal.crystalB);
      drawShard(0, 9, 25, prop.variant % 2 === 0 ? 2 : -2, pal.crystalA);

      // Rock base
      bevelRect(ctx, -11, -4, 22, 4, pal.stoneSh, pal.outline);

      // Crisp 1px foreground rim catchlight along main crystal spire ridge
      if (isFront) {
        const rimTilt = prop.variant % 2 === 0 ? 1 : -1;
        rect(ctx, -2 + rimTilt, -22, 1, 9, '#ffffff');
        rect(ctx, -9, -13, 1, 4, pal.crystalCore);
      }

      // Animated white specular sparkle cross + subtle 4-step secondary side-shard glint
      const glint = Math.sin(now * 0.006 + phase * 2);
      if (glint > 0.1) {
        const gx = glint > 0.6 ? 0 : -7;
        const gy = glint > 0.6 ? -20 : -13;
        rect(ctx, gx - 2, gy, 5, 1, '#ffffff');
        rect(ctx, gx, gy - 2, 1, 5, '#ffffff');
      }
      if (step4 === 0 || step4 === 2) {
        const sx = step4 === 0 ? -10 : 10;
        const sy = step4 === 0 ? -15 : -13;
        rect(ctx, sx, sy, 1, 1, '#ffffff');
        rect(ctx, sx + (step4 === 0 ? 1 : -1), sy + 1, 1, 1, pal.crystalCore);
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 10. Crate & Barrel (Dead Cells Prisoners' Quarters wooden crates/barrels!)
    // ----------------------------------------------------------------------
    case 'crateBarrel': {
      const drawCrate = (cx: number, cy: number, size: number) => {
        bevelRect(ctx, cx, cy - size, size, size, '#854d27', '#1a0f0a');
        rect(ctx, cx + 2, cy - size + 2, size - 4, size - 4, '#6b3b1c');
        // Wood planks
        rect(ctx, cx + 2, cy - size + Math.floor(size / 2), size - 4, 1, '#3b1f0e');
        // Diagonal timber cross-brace
        for (let d = 2; d < size - 3; d += 2) {
          rect(ctx, cx + d, cy - size + d, 2, 2, '#a16236');
        }
        // Corner iron studs + crisp top rim highlight (enhanced for foreground props)
        rect(ctx, cx + 1, cy - size + 1, size - 2, 1, isFront ? '#e6a96b' : '#b8763e');
        rect(ctx, cx + 2, cy - size + 2, 2, 2, isFront ? '#e2e8f0' : '#94a3b8');
        rect(ctx, cx + size - 4, cy - size + 2, 2, 2, isFront ? '#e2e8f0' : '#94a3b8');
        rect(ctx, cx + 2, cy - 4, 2, 2, '#94a3b8');
        rect(ctx, cx + size - 4, cy - 4, 2, 2, '#94a3b8');
      };

      const drawBarrel = (bx: number, by: number, bw: number, bh: number) => {
        // Rounded wooden barrel silhouette
        rect(ctx, bx + 1, by - bh, bw - 2, bh, '#1a0f0a');
        rect(ctx, bx, by - bh + 2, bw, bh - 4, '#1a0f0a');
        rect(ctx, bx + 2, by - bh + 1, bw - 4, bh - 2, '#783f1d');
        rect(ctx, bx + 1, by - bh + 3, bw - 2, bh - 6, '#8f4d24');
        // Vertical stave highlights + crisp top wood rim
        rect(ctx, bx + 3, by - bh + 1, bw - 6, 1, isFront ? '#e6a96b' : '#b36b3b');
        rect(ctx, bx + 3, by - bh + 2, 2, bh - 4, '#b36b3b');
        rect(ctx, bx + bw - 4, by - bh + 2, 2, bh - 4, '#542a12');
        // Twin forged iron hoops
        rect(ctx, bx + 1, by - bh + 4, bw - 2, 2, '#475569');
        rect(ctx, bx + 2, by - bh + 4, 3, 1, isFront ? '#f8fafc' : '#cbd5e1');
        rect(ctx, bx + 1, by - 6, bw - 2, 2, '#475569');
        rect(ctx, bx + 2, by - 6, 3, 1, isFront ? '#f8fafc' : '#cbd5e1');
      };

      // Ground shadow
      ctx.fillStyle = 'rgba(6, 8, 16, 0.38)';
      ctx.fillRect(x - 16, y - 2, 32, 3);

      const v = prop.variant % 3;
      if (v === 0) {
        drawCrate(x - 14, y, 16);
        drawBarrel(x + 1, y, 14, 18);
      } else if (v === 1) {
        drawCrate(x - 12, y, 16);
        drawCrate(x + 3, y, 12);
        drawCrate(x - 8, y - 16, 12);
      } else {
        drawBarrel(x - 13, y, 14, 18);
        drawBarrel(x + 1, y, 13, 16);
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 11. Ancient Statue (weathered stone furry-guardian knight bust on pedestal!)
    // ----------------------------------------------------------------------
    case 'ancientStatue': {
      ctx.fillStyle = 'rgba(6, 8, 16, 0.42)';
      ctx.fillRect(x - 15, y - 2, 30, 4);

      // Mossy stepped stone pedestal
      bevelRect(ctx, x - 14, y - 6, 28, 6, pal.stoneSh, pal.outline);
      bevelRect(ctx, x - 11, y - 16, 22, 11, pal.stoneBase, pal.outline);
      // Carved pedestal plaque
      rect(ctx, x - 7, y - 13, 14, 5, pal.stoneSh);
      rect(ctx, x - 5, y - 11, 10, 1, pal.stoneHi);

      // Knight cloak shoulders & breastplate
      bevelRect(ctx, x - 11, y - 29, 22, 14, pal.stoneBase, pal.outline);
      bevelRect(ctx, x - 13, y - 28, 6, 7, pal.stoneHi, pal.outline);
      bevelRect(ctx, x + 7, y - 28, 6, 7, pal.stoneHi, pal.outline);
      // Carved chest crest
      rect(ctx, x - 2, y - 25, 4, 6, pal.stoneHi);
      rect(ctx, x - 4, y - 23, 8, 2, pal.stoneHi);

      // Furry-guardian wolf/fox ears (unmistakable pointed stone ears + crisp rim tips!)
      rect(ctx, x - 9, y - 47, 5, 8, pal.outline);
      rect(ctx, x - 8, y - 46, 3, 6, pal.stoneBase);
      rect(ctx, x - 8, y - 46, 2, 1, pal.stoneHi);
      rect(ctx, x - 7, y - 44, 1, 3, pal.stoneSh);

      rect(ctx, x + 4, y - 47, 5, 8, pal.outline);
      rect(ctx, x + 5, y - 46, 3, 6, pal.stoneBase);
      rect(ctx, x + 5, y - 46, 2, 1, pal.stoneHi);
      rect(ctx, x + 6, y - 44, 1, 3, pal.stoneSh);

      // Sculpted furry knight head & muzzle
      bevelRect(ctx, x - 8, y - 41, 16, 13, pal.stoneBase, pal.outline);
      rect(ctx, x - 6, y - 40, 12, 3, pal.stoneHi);
      // Subtle muzzle bridge
      rect(ctx, x - 3, y - 33, 6, 4, pal.stoneHi);
      rect(ctx, x - 1, y - 33, 2, 2, pal.stoneSh);

      // Faintly glowing ancient shrine rune eyes + subtle stepped pixel aura
      const eyeGlow = Math.sin(now * 0.003 + phase) > -0.3;
      if (eyeGlow) {
        drawSteppedPixelHalo(
          ctx,
          x,
          y - 35,
          12,
          pal.accent,
          pal.accentBright,
          '#ffffff',
          0.56,
          prop.x + 29,
          0.62
        );
      }
      const eyeCol = eyeGlow ? pal.accentBright : pal.stoneSh;
      rect(ctx, x - 5, y - 36, 2, 2, eyeCol);
      rect(ctx, x + 3, y - 36, 2, 2, eyeCol);
      if (eyeGlow && step2 === 1) {
        rect(ctx, x - 5, y - 36, 1, 1, '#ffffff');
        rect(ctx, x + 3, y - 36, 1, 1, '#ffffff');
      }

      // Weathered crack & moss overhang
      rect(ctx, x + 3, y - 27, 1, 5, pal.outline);
      if (theme === 'forestRuins' || theme === 'fungal') {
        rect(ctx, x - 12, y - 28, 6, 3, pal.topMain);
        rect(ctx, x - 11, y - 25, 3, 4, pal.topMain);
        rect(ctx, x + 5, y - 16, 5, 3, pal.topMain);
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 12. Palace Gear (slowly rotating White Palace clockwork cogwheel!)
    // ----------------------------------------------------------------------
    case 'palaceGear': {
      const gearScale = Math.max(0.45, scale);
      const r = Math.max(10, Math.round(24 * gearScale));
      const dir = prop.variant % 2 === 0 ? 1 : -1;
      const angle = (now * 0.00055 * dir) + phase;
      const teeth = 10;

      const drawCog = (cx: number, cy: number, rad: number, rot: number, metal: string, rim: string) => {
        const safeRad = Number.isFinite(rad) ? Math.max(6, rad) : 12;
        ctx.save();
        try {
          ctx.translate(cx, cy);
          ctx.rotate(rot);

          // Gear teeth
          for (let i = 0; i < teeth; i++) {
            const a = (i / teeth) * Math.PI * 2;
            ctx.save();
            try {
              ctx.rotate(a);
              rect(ctx, safeRad - 3, -3, 7, 6, '#0f172a');
              rect(ctx, safeRad - 2, -2, 5, 4, rim);
            } finally {
              ctx.restore();
            }
          }

          // Outer ring
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1, safeRad), 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1, safeRad - 1.5), 0, Math.PI * 2);
          ctx.fillStyle = metal;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1, safeRad - 5), 0, Math.PI * 2);
          ctx.fillStyle = '#1e2433';
          ctx.fill();

          // Cross spokes
          rect(ctx, -safeRad + 4, -2, (safeRad - 4) * 2, 4, metal);
          rect(ctx, -2, -safeRad + 4, 4, (safeRad - 4) * 2, metal);
          rect(ctx, -safeRad + 5, -1, (safeRad - 5) * 2, 1, rim);

          // Inner riveted hub
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(5, safeRad * 0.3), 0, Math.PI * 2);
          ctx.fillStyle = rim;
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          rect(ctx, -2, -2, 4, 4, '#0f172a');
        } finally {
          ctx.restore();
        }
      };

      ctx.globalAlpha = 0.58;
      drawCog(x, y, r, angle, '#64748b', '#cbd5e1');
      if (prop.variant % 3 === 0) {
        const subR = Math.round(r * 0.58);
        drawCog(x + r + subR - 3, y + Math.round(r * 0.5), subR, -angle * 1.65, '#b45309', '#facc15');
      }
      break;
    }

    // ----------------------------------------------------------------------
    // 13. Signpost (rustic angled wooden directional signpost arrow)
    // ----------------------------------------------------------------------
    case 'signpost': {
      const pointRight = prop.variant % 2 === 0;
      const dir = pointRight ? 1 : -1;

      // Ground shadow & pebbles
      ctx.fillStyle = 'rgba(6, 8, 16, 0.35)';
      ctx.fillRect(x - 8, y - 2, 16, 3);
      rect(ctx, x - 6, y - 3, 4, 3, pal.stoneSh);
      rect(ctx, x + 3, y - 2, 3, 2, pal.topMain);

      // Vertical wooden post
      bevelRect(ctx, x - 3, y - 28, 6, 28, '#784421', '#1a0f0a');
      rect(ctx, x - 1, y - 27, 1, 26, '#9e5e32');

      // Directional wooden arrow board
      const bx = pointRight ? x - 9 : x - 13;
      bevelRect(ctx, bx, y - 25, 22, 9, '#9a5b2d', '#1a0f0a');
      // Pointed arrow tip
      const tipX = pointRight ? bx + 22 : bx - 4;
      rect(ctx, tipX, y - 24, 4, 7, '#1a0f0a');
      rect(ctx, pointRight ? tipX : tipX + 1, y - 23, 3, 5, '#b8723d');
      rect(ctx, pointRight ? tipX + 3 : tipX - 1, y - 22, 2, 3, '#1a0f0a');
      rect(ctx, pointRight ? tipX + 2 : tipX, y - 21, 2, 1, '#d99152');

      // Painted pixel glyph lines & nails on sign
      rect(ctx, x - 1, y - 23, 2, 2, '#cbd5e1');
      rect(ctx, x - 1, y - 19, 2, 2, '#cbd5e1');
      rect(ctx, bx + 4 + (dir > 0 ? 3 : 0), y - 22, 10, 1, '#fef08a');
      rect(ctx, bx + 4 + (dir > 0 ? 3 : 0), y - 19, 7, 1, '#fde68a');
      break;
    }

    // ----------------------------------------------------------------------
    // 14. Bookshelf Ruin (ancient alcove bookshelf + colorful spines + candle!)
    // ----------------------------------------------------------------------
    case 'bookshelfRuin': {
      const w = 28;
      const h = 38;
      const left = x - w / 2;
      const top = y - h;

      // Ground shadow
      ctx.fillStyle = 'rgba(6, 8, 16, 0.42)';
      ctx.fillRect(left - 2, y - 2, w + 4, 4);

      // Outer carved wooden/stone bookcase frame
      bevelRect(ctx, left, top, w, h, '#5c3a21', '#140c0a');
      rect(ctx, left + 3, top + 3, w - 6, h - 6, '#1a1114');

      // 3 shelf planks
      rect(ctx, left + 2, top + 13, w - 4, 2, '#7c4e2b');
      rect(ctx, left + 2, top + 24, w - 4, 2, '#7c4e2b');
      rect(ctx, left + 2, y - 4, w - 4, 3, '#7c4e2b');

      // Colorful pixel book spines across the 3 shelves
      const bookCols = ['#dc2626', '#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2'];
      const shelfYs = [top + 13, top + 24, y - 4];

      for (let row = 0; row < 3; row++) {
        let bx = left + 4;
        const baseY = shelfYs[row];
        let idx = 0;
        while (bx < left + w - 6) {
          const r = hash2d(prop.x + idx * 5, row * 17 + prop.variant);
          if (r < 0.16) {
            // Atmospheric empty gap
            bx += 4;
            idx++;
            continue;
          }
          const bw = r > 0.72 ? 4 : 3;
          const bh = 6 + Math.floor(hash2d(idx, row + prop.variant) * 4);
          const col = bookCols[(idx + row * 3 + prop.variant) % bookCols.length];
          rect(ctx, bx, baseY - bh, bw, bh, col);
          rect(ctx, bx, baseY - bh + 2, bw, 1, '#fef08a'); // Gold spine band
          bx += bw + 1;
          idx++;
        }
      }

      // Tiny cobweb corner detail
      rect(ctx, left + 3, top + 3, 4, 1, 'rgba(226, 232, 240, 0.45)');
      rect(ctx, left + 3, top + 4, 2, 2, 'rgba(226, 232, 240, 0.35)');

      // Dripping wax candle on top with flickering flame & 3-tier stepped pixel halo
      const cx = x + (prop.variant % 2 === 0 ? 5 : -6);
      const flicker = Math.sin(now * 0.018 + phase) * 1.2;
      drawSteppedPixelHalo(
        ctx,
        cx,
        top - 8,
        Math.round(15 + flicker),
        '#f59e0b',
        '#fde047',
        '#fef9c3',
        0.92,
        prop.x + 41
      );

      rect(ctx, cx - 2, top - 6, 4, 6, '#f8fafc');
      rect(ctx, cx + 1, top - 4, 1, 3, '#cbd5e1');
      // Warm candlelight catchlight on top cornice rim
      rect(ctx, cx - 4, top, 8, 1, step2 === 0 ? '#fde047' : '#f59e0b');
      rect(ctx, cx - 1, top - 9 + Math.round(flicker * 0.4), 2, 3, '#f59e0b');
      rect(ctx, cx - 1, top - 10 + Math.round(flicker * 0.4), 1, 2, '#fef08a');
      rect(ctx, cx - 1 + step2, top - 11 + Math.round(flicker * 0.4), 1, 1, '#ffffff');
      break;
    }
  }
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 4. Screen-Space Atmospheric Lighting, Vignette & Foreground Motes (0..640 x 0..360)
// ============================================================================
const edgeVignetteGradCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();

function getCachedEdgeVignetteGradients(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number
): {
  topGrad: CanvasGradient;
  botGrad: CanvasGradient;
  leftGrad: CanvasGradient;
  rightGrad: CanvasGradient;
} {
  let ctxMap = edgeVignetteGradCache.get(ctx);
  if (!ctxMap) {
    ctxMap = new Map<string, CanvasGradient>();
    edgeVignetteGradCache.set(ctx, ctxMap);
  }
  const topKey = 'top:54';
  const botKey = `bot:${H}`;
  const leftKey = 'left:62';
  const rightKey = `right:${W}`;

  if (ctxMap.size > 24 && (!ctxMap.has(botKey) || !ctxMap.has(rightKey))) {
    ctxMap.clear();
  }

  let topGrad = ctxMap.get(topKey);
  if (!topGrad) {
    topGrad = ctx.createLinearGradient(0, 0, 0, 54);
    topGrad.addColorStop(0, 'rgba(5, 7, 15, 0.26)');
    topGrad.addColorStop(1, 'rgba(5, 7, 15, 0)');
    ctxMap.set(topKey, topGrad);
  }

  let botGrad = ctxMap.get(botKey);
  if (!botGrad) {
    botGrad = ctx.createLinearGradient(0, H - 56, 0, H);
    botGrad.addColorStop(0, 'rgba(5, 7, 15, 0)');
    botGrad.addColorStop(1, 'rgba(5, 7, 15, 0.28)');
    ctxMap.set(botKey, botGrad);
  }

  let leftGrad = ctxMap.get(leftKey);
  if (!leftGrad) {
    leftGrad = ctx.createLinearGradient(0, 0, 62, 0);
    leftGrad.addColorStop(0, 'rgba(5, 7, 15, 0.24)');
    leftGrad.addColorStop(1, 'rgba(5, 7, 15, 0)');
    ctxMap.set(leftKey, leftGrad);
  }

  let rightGrad = ctxMap.get(rightKey);
  if (!rightGrad) {
    rightGrad = ctx.createLinearGradient(W - 62, 0, W, 0);
    rightGrad.addColorStop(0, 'rgba(5, 7, 15, 0)');
    rightGrad.addColorStop(1, 'rgba(5, 7, 15, 0.24)');
    ctxMap.set(rightKey, rightGrad);
  }

  return { topGrad, botGrad, leftGrad, rightGrad };
}

export function drawRoomAtmosphere(
  ctx: CanvasRenderingContext2D,
  room: RoguelikeRoomDef,
  camX: number,
  camY: number,
  now: number
): void {
  // Logical viewport dimensions (canvas backing buffer runs at 2× HD 1600×900 via ctx.setTransform(2,0,0,2,0,0))
  const W = 800;
  const H = 450;
  const pal = THEME_STYLES[room.theme];
  const safeCamX = Number.isFinite(camX) ? camX : 0;
  const safeCamY = Number.isFinite(camY) ? camY : 0;
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const reducedMotion = isPixelcoreReducedMotion();
  const animNow = reducedMotion ? 0 : safeNow;

  ctx.save();
  try {
    // 1. Subtle Diagonal Volumetric Light Rays drifting gently across the room
    const raySpan = 210;
    const drift = reducedMotion ? 0 : Math.sin(animNow * 0.00045) * 18;
    const rayOffset = wrapPos(-safeCamX * 0.45 + drift, raySpan);

    for (let i = -1; i <= Math.ceil(W / raySpan) + 1; i++) {
      const rx = Math.round(rayOffset + i * raySpan);
      const shimmer = reducedMotion ? 0.72 : 0.72 + 0.28 * Math.sin(animNow * 0.0012 + i * 1.8);
      const topW = 36 + (Math.abs(i) % 2) * 18;
      const slant = 95;

      ctx.globalAlpha = shimmer;
      ctx.fillStyle = i % 2 === 0 ? pal.rayColor : pal.rayAccent;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + topW, 0);
      ctx.lineTo(rx + topW - slant, H);
      ctx.lineTo(rx - slant, H);
      ctx.closePath();
      ctx.fill();

      // Inner bright beam core
      ctx.fillStyle = pal.rayAccent;
      ctx.beginPath();
      ctx.moveTo(rx + topW * 0.3, 0);
      ctx.lineTo(rx + topW * 0.62, 0);
      ctx.lineTo(rx + topW * 0.62 - slant, H);
      ctx.lineTo(rx + topW * 0.3 - slant, H);
      ctx.closePath();
      ctx.fill();
    }

    ctx.globalAlpha = 1;

    // 2. Subtle Edge Vignette (gentle framing so combat & platforming stay crystal-clear)
    const { topGrad, botGrad, leftGrad, rightGrad } = getCachedEdgeVignetteGradients(ctx, W, H);
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 54);

    ctx.fillStyle = botGrad;
    ctx.fillRect(0, H - 56, W, 56);

    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, 62, H);

    ctx.fillStyle = rightGrad;
    ctx.fillRect(W - 62, 0, 62, H);

    // 3. Foreground Drifting Dust Motes / Fireflies at 1.25x Parallax Depth
    const moteCount = 16;
    for (let i = 0; i < moteCount; i++) {
      const baseX = hash2d(i, 409) * 860;
      const baseY = hash2d(i, 733) * 480;
      const driftX = reducedMotion ? 0 : animNow * (0.014 + (i % 3) * 0.005) * (i % 2 === 0 ? 1 : -0.65);
      const driftY = reducedMotion ? 0 : Math.sin(animNow * 0.0018 + i * 2.3) * 14 - animNow * 0.004;

      const mx = Math.round(wrapPos(baseX + driftX - safeCamX * 1.25, W + 32) - 16);
      const my = Math.round(wrapPos(baseY + driftY - safeCamY * 1.15, H + 32) - 16);
      const twinkle = reducedMotion ? 0.54 : 0.28 + 0.52 * (0.5 + 0.5 * Math.sin(animNow * 0.0042 + i * 1.7));
      const size = i % 4 === 0 ? 2 : 1;
      const col = i % 2 === 0 ? pal.moteA : pal.moteB;

      ctx.globalAlpha = twinkle * 0.45;
      if (size === 2) {
        rect(ctx, mx - 1, my - 1, 4, 4, col);
      }
      ctx.globalAlpha = twinkle;
      rect(ctx, mx, my, size, size, col);
    }
  } finally {
    ctx.restore();
  }
}
