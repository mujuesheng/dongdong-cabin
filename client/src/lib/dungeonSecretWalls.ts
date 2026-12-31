// ============================================================================
// Hollow Knight-style Cracked Secret Breakable Wall & Hidden Alcove System
// for 《福瑞的地牢冒险》
// Pure crisp 2px pixel-art rendering — zero shadowBlur.
// ============================================================================

import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

export interface SecretWallEntity {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  side: 'left' | 'right';
  hp: number;
  maxHp: number;
  broken: boolean;
  hitFlashMs: number;
  rewardGold: number;
  rewardHoney: number;
  rewardClaimed: boolean;
}

const ELIGIBLE_ROOM_KINDS = new Set<string>([
  'combat',
  'elite',
  'treasure',
  'event',
]);

const SECRET_WALL_W = 28;
const SECRET_WALL_H = 72;
const SECRET_WALL_SPAWN_CHANCE = 0.45;
const SECRET_WALL_MAX_HP = 3;

function hashRoomId(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seed: number): () => number {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically spawns a Hollow Knight-style cracked breakable secret wall
 * in ~45% of eligible rooms (`combat`, `elite`, `treasure`, `event`) that have
 * at least one solid (non-doorway) left or right boundary wall.
 */
export function spawnSecretWallForRoom(
  roomId: string,
  roomKind: string,
  roomWidth: number,
  floorY: number,
  hasLeft: boolean,
  hasRight: boolean
): SecretWallEntity | null {
  if (
    !ELIGIBLE_ROOM_KINDS.has(roomKind) ||
    !Number.isFinite(roomWidth) ||
    roomWidth < SECRET_WALL_W * 2 ||
    !Number.isFinite(floorY) ||
    floorY < 76
  ) {
    return null;
  }

  const canLeft = !hasLeft;
  const canRight = !hasRight;
  if (!canLeft && !canRight) {
    return null;
  }

  const seed = (hashRoomId(roomId) ^ 0x5ec7e7a1) >>> 0;
  const rng = createSeededRng(seed);

  // ~45% deterministic spawn rate across eligible rooms with a solid wall
  if (rng() >= SECRET_WALL_SPAWN_CHANCE) {
    return null;
  }

  let side: 'left' | 'right';
  if (canLeft && canRight) {
    side = rng() < 0.5 ? 'left' : 'right';
  } else {
    side = canLeft ? 'left' : 'right';
  }

  const x = side === 'left' ? 0 : Math.round(roomWidth - SECRET_WALL_W);
  const y = Math.round(floorY - 76);

  const rewardGold = 35 + Math.floor(rng() * 31); // 35..65 inclusive
  const rewardHoney = 8 + Math.floor(rng() * 9); // 8..16 inclusive

  return {
    id: `secret_wall_${roomId}_${side}`,
    x,
    y,
    w: SECRET_WALL_W,
    h: SECRET_WALL_H,
    side,
    hp: SECRET_WALL_MAX_HP,
    maxHp: SECRET_WALL_MAX_HP,
    broken: false,
    hitFlashMs: 0,
    rewardGold,
    rewardHoney,
    rewardClaimed: false,
  };
}

// ============================================================================
// Crisp 2px Pixel-Art Drawing Helpers (Zero shadowBlur)
// ============================================================================

/** Snaps to crisp integer coordinates and fills a pixel block. */
function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Draws a crisp 2px-grid pixel block mirrored cleanly by wall side.
 * `depthPx` is measured inward from the room-facing lip of the wall panel
 * (0 = inner room edge, `sw.w` = outer wall back).
 */
function wallPx(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  panelW: number,
  side: 'left' | 'right',
  depthPx: number,
  offsetY: number,
  w: number,
  h: number,
  color: string
): void {
  const drawX =
    side === 'left'
      ? originX + panelW - depthPx - w
      : originX + depthPx;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(drawX), Math.round(originY + offsetY), Math.round(w), Math.round(h));
}

/** Draws a crisp 2px pixel sparkle cross (+) centered at (cx, cy). */
function drawPixelSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: 1 | 2,
  coreColor: string,
  armColor: string
): void {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  if (size === 1) {
    pxRect(ctx, rx, ry, 2, 2, coreColor);
    pxRect(ctx, rx - 2, ry, 2, 2, armColor);
    pxRect(ctx, rx + 2, ry, 2, 2, armColor);
    pxRect(ctx, rx, ry - 2, 2, 2, armColor);
    pxRect(ctx, rx, ry + 2, 2, 2, armColor);
  } else {
    pxRect(ctx, rx - 2, ry, 6, 2, armColor);
    pxRect(ctx, rx, ry - 2, 2, 6, armColor);
    pxRect(ctx, rx - 4, ry, 2, 2, armColor);
    pxRect(ctx, rx + 4, ry, 2, 2, armColor);
    pxRect(ctx, rx, ry - 4, 2, 2, armColor);
    pxRect(ctx, rx, ry + 4, 2, 2, armColor);
    pxRect(ctx, rx, ry, 2, 2, coreColor);
  }
}

const COURSE_COLORS: readonly string[] = [
  '#2d3547',
  '#353e52',
  '#2b3243',
  '#384257',
  '#2f3749',
  '#262d3d',
];
const COURSE_HI: readonly string[] = [
  '#47536b',
  '#4f5d78',
  '#424c63',
  '#52607c',
  '#48546d',
  '#3b455b',
];

const BASE_CRACK_SEGS: readonly (readonly [number, number, number, number])[] = [
  [2, 14, 4, 2],
  [6, 16, 4, 2],
  [8, 18, 2, 6],
  [10, 24, 4, 2],
  [12, 26, 2, 4],
  // Lower subtle hairline crack
  [2, 46, 4, 2],
  [6, 48, 4, 2],
  [8, 50, 2, 6],
  [10, 56, 4, 2],
];

const MID_CRACK_SEGS: readonly (readonly [number, number, number, number])[] = [
  [4, 20, 4, 4],
  [8, 28, 6, 4],
  [12, 32, 4, 6],
  [6, 36, 6, 4],
  [2, 38, 4, 4],
  [14, 24, 4, 4],
  [12, 54, 4, 6],
];

const SEVERE_CRACK_SEGS: readonly (readonly [number, number, number, number])[] = [
  [2, 8, 6, 4],
  [8, 12, 6, 4],
  [14, 16, 4, 6],
  [16, 28, 6, 4],
  [14, 38, 6, 6],
  [6, 42, 8, 4],
  [4, 56, 6, 4],
  [12, 60, 6, 4],
];

// Periodic crack glint anchor points [depthPx, offsetY] snapped to 2px grid
const CRACK_GLINT_ANCHORS: readonly (readonly [number, number])[] = [
  [4, 14],
  [8, 20],
  [6, 48],
];

// Golden-dust fissure spark origin points [depthPx, offsetY] when cracked (damageStage >= 1)
const FISSURE_SPARK_ORIGINS: readonly (readonly [number, number])[] = [
  [4, 20],
  [6, 32],
  [2, 38],
  [6, 50],
  [4, 12],
  [6, 58],
];

/**
 * Draws a crisp pure-integer-pixel compass rose inside the 20x18 relic badge.
 * Zero fillText, zero OS emojis, zero shadowBlur.
 */
function drawPixelCompassGlyph(
  ctx: CanvasRenderingContext2D,
  badgeX: number,
  badgeY: number,
  isLeft: boolean,
  tickFlip: boolean
): void {
  const cx = Math.round(badgeX + 10);
  const cy = Math.round(badgeY + 8);
  // Recessed dark dial well
  pxRect(ctx, cx - 4, cy - 4, 8, 8, '#1c1104');
  // Brass dial bezel pips (N, S, E, W)
  pxRect(ctx, cx - 1, cy - 5, 2, 2, '#facc15');
  pxRect(ctx, cx - 1, cy + 3, 2, 2, '#d97706');
  pxRect(ctx, cx - 5, cy - 1, 2, 2, '#d97706');
  pxRect(ctx, cx + 3, cy - 1, 2, 2, '#d97706');
  // Animated compass needle pointing toward the secret wall
  const tipDir = isLeft ? -1 : 1;
  const wobbleY = tickFlip ? -1 : 0;
  // Red magnetized tip pointing toward hidden alcove
  pxRect(ctx, cx + tipDir * 2 - 1, cy - 1 + wobbleY, 2, 2, '#f43f5e');
  pxRect(ctx, cx + tipDir * 4 - 1, cy - 1 + wobbleY, 2, 2, '#fda4af');
  // Pale-gold tail pointing away
  pxRect(ctx, cx - tipDir * 2 - 1, cy - 1 - wobbleY, 2, 2, '#fef08a');
  // Center brass pivot pin
  pxRect(ctx, cx - 1, cy - 1, 2, 2, '#fffbeb');
}

// ============================================================================
// Intact Cracked Wall Renderer
// ============================================================================

function drawIntactSecretWall(
  ctx: CanvasRenderingContext2D,
  sw: SecretWallEntity,
  hasCompassRelic: boolean,
  now: number
): void {
  const isLeft = sw.side === 'left';
  const roomDir = isLeft ? 1 : -1;
  const hitFlash = sw.hitFlashMs > 0;
  const damageStage = Math.max(0, Math.min(2, sw.maxHp - sw.hp));
  const idHash = hashRoomId(sw.id);

  // Subtle physical hit-shake on impact or micro-tremor when 1 HP remains
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const shakeX = isPixelcoreReducedMotion()
    ? 0
    : hitFlash
      ? (Math.floor(safeNow / 28) % 2 === 0 ? 2 : -2) * roomDir
      : damageStage >= 2 && Math.floor(safeNow / 140) % 9 === 0
        ? roomDir
        : 0;

  const ox = Math.round(sw.x + shakeX);
  const oy = Math.round(sw.y);
  const w = sw.w;
  const h = sw.h;

  // 1. Base cracked stone masonry panel (6 courses of 12px high stone blocks)
  pxRect(ctx, ox, oy, w, h, '#171b26'); // Deep mortar backing

  for (let row = 0; row < 6; row++) {
    const ry = row * 12;
    const isStaggered = row % 2 === 1;
    const baseCol = COURSE_COLORS[row];
    const hiCol = COURSE_HI[row];

    // Subtle recessed lip on room-facing side (2px uneven chipped stone edge)
    const lipInset = (row === 1 || row === 4) && damageStage >= 1 ? 4 : row === 2 && damageStage >= 2 ? 6 : 2;
    const blockW = Math.max(8, w - lipInset - 2);

    // Main stone block
    wallPx(ctx, ox, oy, w, sw.side, lipInset, ry + 2, blockW, 8, baseCol);
    // Crisp 2px top highlight edge
    wallPx(ctx, ox, oy, w, sw.side, lipInset, ry + 2, blockW - 2, 2, hiCol);
    // Subtle dark bottom bevel
    wallPx(ctx, ox, oy, w, sw.side, lipInset, ry + 10, blockW, 2, '#1d2230');

    // Vertical mortar joint separating inner/outer stones
    const jointDepth = isStaggered ? 12 : 18;
    if (jointDepth < w - 4) {
      wallPx(ctx, ox, oy, w, sw.side, jointDepth, ry + 2, 2, 10, '#171b26');
    }

    // Subtle protruding chipped stone tooth along room-facing rim
    if ((row === 0 || row === 3 || row === 5) && !(damageStage >= 2 && row === 3)) {
      wallPx(ctx, ox, oy, w, sw.side, 0, ry + 4, 2, 6, hiCol);
      wallPx(ctx, ox, oy, w, sw.side, 0, ry + 10, 2, 2, '#131722');
    }
  }

  // 1b. Subtle periodic hairline mortar pulse (Hollow Knight / Dead Cells observant-eye tell)
  // Sweeps quietly down the 6 masonry courses every 3.2s so keen eyes can spot loose mortar.
  const mortarCycleMs = 3200;
  const mortarPhase = (now + (idHash % 23) * 137) % mortarCycleMs;
  const mortarWindowMs = 960;
  if (mortarPhase < mortarWindowMs) {
    const waveFrac = mortarPhase / mortarWindowMs; // 0..1
    const activeBand = waveFrac * 5.5;
    const mortarPeakAlpha = damageStage === 0 ? 0.30 : damageStage === 1 ? 0.50 : 0.72;
    const mortarCol = damageStage >= 1 ? '#fde68a' : '#cbd5e1';
    const lipPulseCol = damageStage >= 1 ? '#fef08a' : '#fde68a';

    ctx.save();
    try {
      for (let row = 0; row < 6; row++) {
        const dist = Math.abs(row - activeBand);
        if (dist > 1.35) continue;
        const bandEnv = Math.max(0, 1 - dist / 1.35);
        const seamAlpha = bandEnv * bandEnv * mortarPeakAlpha;
        const ry = row * 12;
        const jointDepth = row % 2 === 1 ? 12 : 18;

        // Subtle hairline pulse along horizontal mortar bed & vertical joint
        ctx.globalAlpha = seamAlpha * 0.75;
        wallPx(ctx, ox, oy, w, sw.side, 2, ry, Math.max(8, w - 6), 2, mortarCol);
        if (jointDepth < w - 4) {
          wallPx(ctx, ox, oy, w, sw.side, jointDepth, ry + 2, 2, 8, mortarCol);
        }
        // Faint warm mineral catch-light at the room-facing mortar seam edge
        ctx.globalAlpha = seamAlpha;
        wallPx(ctx, ox, oy, w, sw.side, 0, ry, 4, 2, lipPulseCol);
      }
    } finally {
      ctx.restore();
    }
  }

  // 2. Subtle warm golden gleam deep behind cracks (brighter as wall weakens)
  const breath = 0.5 + 0.5 * Math.sin(now * 0.0032 + (idHash % 17));
  const innerGlowAlpha =
    damageStage === 0
      ? 0.16 + breath * 0.14
      : damageStage === 1
        ? 0.42 + breath * 0.22
        : 0.74 + breath * 0.24;

  // 3. Progressive Hollow Knight-style hairline-to-jagged masonry fractures
  const crackCore = hitFlash ? '#fffbeb' : '#0b0e16';
  const crackEdge = hitFlash ? '#fbbf24' : '#64748b';

  // Stage 0+ (hp <= 3): Subtle hairline zigzag cracks & mineral edges
  for (let i = 0; i < BASE_CRACK_SEGS.length; i++) {
    const seg = BASE_CRACK_SEGS[i];
    // Pale mineral stress highlight above the crack
    wallPx(ctx, ox, oy, w, sw.side, seg[0], seg[1] - 2, seg[2], 2, crackEdge);
    // Dark hairline fissure
    wallPx(ctx, ox, oy, w, sw.side, seg[0], seg[1], seg[2], seg[3], crackCore);
  }

  // Faint warm secret sliver peeking through the middle crack seam
  ctx.save();
  try {
    ctx.globalAlpha = innerGlowAlpha;
    wallPx(ctx, ox, oy, w, sw.side, 8, 20, 2, 4, '#fbbf24');
    if (damageStage >= 1) {
      wallPx(ctx, ox, oy, w, sw.side, 10, 32, 4, 6, '#f59e0b');
      wallPx(ctx, ox, oy, w, sw.side, 8, 50, 2, 4, '#fbbf24');
    }
    if (damageStage >= 2) {
      wallPx(ctx, ox, oy, w, sw.side, 6, 26, 6, 14, '#fbbf24');
      wallPx(ctx, ox, oy, w, sw.side, 8, 30, 4, 6, '#fef08a');
      wallPx(ctx, ox, oy, w, sw.side, 10, 46, 4, 8, '#f59e0b');
    }
  } finally {
    ctx.restore();
  }

  // Stage 1+ (hp <= 2): Widened branching fractures + hollow cavity glimpses
  if (damageStage >= 1) {
    for (let i = 0; i < MID_CRACK_SEGS.length; i++) {
      const seg = MID_CRACK_SEGS[i];
      wallPx(ctx, ox, oy, w, sw.side, seg[0], seg[1], seg[2], seg[3], crackCore);
    }
    // Chipped stone edge highlights + warm golden rim peeking out of freshly cracked lips
    wallPx(ctx, ox, oy, w, sw.side, 4, 34, 2, 2, '#94a3b8');
    wallPx(ctx, ox, oy, w, sw.side, 10, 22, 2, 2, '#94a3b8');
    ctx.save();
    try {
      ctx.globalAlpha = 0.55 + breath * 0.35;
      wallPx(ctx, ox, oy, w, sw.side, 4, 20, 2, 2, '#fde047');
      wallPx(ctx, ox, oy, w, sw.side, 8, 30, 4, 2, '#fef08a');
      wallPx(ctx, ox, oy, w, sw.side, 2, 38, 2, 2, '#fbbf24');
    } finally {
      ctx.restore();
    }
  }

  // Stage 2 (hp === 1): Severe spiderweb fractures ready to shatter
  if (damageStage >= 2) {
    for (let i = 0; i < SEVERE_CRACK_SEGS.length; i++) {
      const seg = SEVERE_CRACK_SEGS[i];
      wallPx(ctx, ox, oy, w, sw.side, seg[0], seg[1], seg[2], seg[3], crackCore);
    }
    // Bright amber light rays seeping through fractured gaps
    ctx.save();
    try {
      ctx.globalAlpha = 0.65 + breath * 0.25;
      wallPx(ctx, ox, oy, w, sw.side, 2, 28, 4, 2, '#fef08a');
      wallPx(ctx, ox, oy, w, sw.side, 4, 38, 4, 2, '#fde047');
      wallPx(ctx, ox, oy, w, sw.side, 2, 48, 4, 2, '#fbbf24');
    } finally {
      ctx.restore();
    }
  }

  // 3b. Periodic crisp integer-pixel crack glint (every ~2.6s when intact, faster when cracked)
  const glintCycleMs = damageStage >= 1 ? 1500 : 2600;
  const glintWindowMs = damageStage >= 1 ? 480 : 380;
  const glintTime = now + (idHash % 31) * 193;
  const glintCycleIdx = Math.floor(glintTime / glintCycleMs);
  const glintLocalMs = ((glintTime % glintCycleMs) + glintCycleMs) % glintCycleMs;
  if (glintLocalMs < glintWindowMs && !hitFlash) {
    const gt = glintLocalMs / glintWindowMs; // 0..1
    const gEnv = Math.sin(gt * Math.PI); // smooth 0 -> 1 -> 0
    const anchor = CRACK_GLINT_ANCHORS[(glintCycleIdx + (idHash % 3)) % CRACK_GLINT_ANCHORS.length];
    const gx = isLeft ? ox + w - anchor[0] - 2 : ox + anchor[0];
    const gy = oy + anchor[1];

    ctx.save();
    try {
      // Crisp hairline glint running 2px along the fracture seam
      ctx.globalAlpha = gEnv * (damageStage >= 1 ? 0.92 : 0.72);
      wallPx(ctx, ox, oy, w, sw.side, anchor[0] - 2, anchor[1], 6, 2, '#fde68a');
      // Snapped 2px sparkle cross peaking at the midpoint of the glint window
      if (gEnv > 0.35) {
        ctx.globalAlpha = Math.min(1, (gEnv - 0.2) * (damageStage >= 1 ? 1.15 : 0.85));
        drawPixelSparkle(ctx, gx, gy, 1, '#fffbeb', damageStage >= 1 ? '#facc15' : '#fde68a');
      }
    } finally {
      ctx.restore();
    }
  }

  // 3c. Cracked (hit once+) unmistakable golden-dust fissure sparks drifting from seams
  const faceX = isLeft ? ox + w : ox - 2;
  if (damageStage >= 1) {
    const sparkCount = damageStage >= 2 ? 6 : 4;
    const sparkCycleMs = damageStage >= 2 ? 960 : 1280;
    const sparkLifeMs = 760;

    ctx.save();
    try {
      for (let i = 0; i < sparkCount; i++) {
        const origin = FISSURE_SPARK_ORIGINS[i % FISSURE_SPARK_ORIGINS.length];
        const phaseOffset = (idHash * 19 + i * 271) % sparkCycleMs;
        const localMs = (now + phaseOffset) % sparkCycleMs;
        if (localMs > sparkLifeMs) continue;

        const t = localMs / sparkLifeMs; // 0..1
        const env = t < 0.18 ? t / 0.18 : Math.max(0, 1 - (t - 0.18) / 0.82);
        const startX = isLeft ? ox + w - origin[0] : ox + origin[0];
        const startY = oy + origin[1];
        // Pop outward into the room, then gently flutter upward like golden dust sparks
        const burstOut = Math.round((t * 10 + (i % 3) * 2) * (damageStage >= 2 ? 1.25 : 1.0)) * roomDir;
        const flutterY = Math.round(-t * (8 + (i % 3) * 3) + Math.sin(t * Math.PI * 2 + i) * 2);
        const sx = startX + burstOut;
        const sy = startY + flutterY;

        ctx.globalAlpha = env * (damageStage >= 2 ? 0.98 : 0.88);
        const sparkCol =
          t < 0.28 ? '#fffbeb' : i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#fbbf24' : '#f59e0b';
        pxRect(ctx, sx, sy, 2, 2, sparkCol);
        // Occasional bright cross glint on leading fissure sparks
        if (i % 2 === 0 && t > 0.12 && t < 0.42) {
          ctx.globalAlpha = env * 0.65;
          pxRect(ctx, sx - 2, sy, 2, 2, '#f59e0b');
          pxRect(ctx, sx + 2, sy, 2, 2, '#f59e0b');
        }
      }

      // Rhythmic golden fissure core sparkle right at the cracked wall lip
      const coreTick = Math.floor(now / 260 + idHash) % 4;
      if (coreTick === 0 || (damageStage >= 2 && coreTick === 2)) {
        const spY = coreTick === 0 ? oy + 30 : oy + 48;
        ctx.globalAlpha = 0.85;
        drawPixelSparkle(ctx, faceX + 2 * roomDir, spY, 1, '#fffbeb', '#facc15');
      }
    } finally {
      ctx.restore();
    }
  }

  // 4. Faint drifting dust pebbles every ~1.8s
  const cycleMs = 1800;
  const pebbleCount = damageStage >= 1 ? 4 : 3;

  ctx.save();
  try {
    for (let i = 0; i < pebbleCount; i++) {
      const phaseOffset = ((idHash * 31 + i * 527) % cycleMs);
      const localMs = (now + phaseOffset) % cycleMs;
      // Active drop window occupies ~760ms of each 1800ms cycle
      const dropDuration = 760;
      if (localMs > dropDuration) continue;

      const t = localMs / dropDuration; // 0..1
      const startY = oy + 16 + ((i * 17 + (idHash % 9)) % 36);
      const driftOut = Math.round(t * (4 + (i % 3) * 2)) * roomDir;
      const fallDist = Math.round(t * t * 28);
      const py = startY + fallDist;
      if (py > oy + h + 2) continue;

      const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
      ctx.globalAlpha = alpha * (damageStage >= 1 ? 0.8 : 0.55);
      const pebbleColor = i % 2 === 0 ? '#94a3b8' : '#cbd5e1';
      pxRect(ctx, faceX + driftOut, py, 2, 2, pebbleColor);
    }
  } finally {
    ctx.restore();
  }

  // 5. White-amber impact flash when struck (hitFlashMs > 0)
  if (hitFlash) {
    const flashRatio = Math.min(1, sw.hitFlashMs / 160);
    ctx.save();
    try {
      ctx.globalAlpha = 0.3 + flashRatio * 0.45;
      pxRect(ctx, ox, oy, w, h, '#fef3c7');
      ctx.globalAlpha = 0.45 + flashRatio * 0.4;
      wallPx(ctx, ox, oy, w, sw.side, 0, 4, 6, h - 8, '#fbbf24');
      // Crisp 2px pixel strike sparks popping off the seam
      ctx.globalAlpha = Math.min(1, flashRatio * 1.1);
      const sparkBurst = Math.round((1 - flashRatio) * 10);
      pxRect(ctx, faceX + (4 + sparkBurst) * roomDir, oy + 20 - Math.round(sparkBurst * 0.4), 2, 2, '#fffbeb');
      pxRect(ctx, faceX + (6 + sparkBurst) * roomDir, oy + 36, 4, 2, '#fde047');
      pxRect(ctx, faceX + (3 + sparkBurst) * roomDir, oy + 50 + Math.round(sparkBurst * 0.5), 2, 2, '#fb923c');
    } finally {
      ctx.restore();
    }
  }

  // 6. Secret Compass Relic Shimmer (秘境罗盘)
  if (hasCompassRelic) {
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0055);
    const scanY = Math.floor(((now * 0.045) % (h - 8)) / 2) * 2;

    ctx.save();
    try {
      // Pulsing golden rune rim hugging the room-facing edge
      ctx.globalAlpha = 0.22 + pulse * 0.34;
      wallPx(ctx, ox, oy, w, sw.side, 0, 2, 4, h - 4, '#facc15');
      ctx.globalAlpha = 0.45 + pulse * 0.4;
      wallPx(ctx, ox, oy, w, sw.side, 0, scanY + 2, 6, 4, '#fef08a');

      // Crisp pixel rune sigil glyphs carved along the wall face
      const runeAlpha = 0.45 + pulse * 0.45;
      ctx.globalAlpha = runeAlpha;
      // Top-mid diamond rune
      wallPx(ctx, ox, oy, w, sw.side, 4, 28, 2, 6, '#facc15');
      wallPx(ctx, ox, oy, w, sw.side, 2, 30, 6, 2, '#fef08a');
      // Secondary small rune lower down
      wallPx(ctx, ox, oy, w, sw.side, 6, 48, 2, 4, '#f59e0b');
      wallPx(ctx, ox, oy, w, sw.side, 4, 50, 6, 2, '#fde047');

      // Twinkling pixel sparkles outside the cracked edge
      const spPhase = Math.floor(now / 260) % 3;
      const spX = faceX + 6 * roomDir;
      if (spPhase === 0) {
        drawPixelSparkle(ctx, spX, oy + 16, 1, '#fffbeb', '#facc15');
      } else if (spPhase === 1) {
        drawPixelSparkle(ctx, spX + 2 * roomDir, oy + 38, 1, '#fffbeb', '#fde047');
      } else {
        drawPixelSparkle(ctx, spX, oy + 56, 1, '#fffbeb', '#f59e0b');
      }

      // Floating crisp pixel-framed compass indicator pill right beside the secret wall
      const bobY = Math.round(Math.sin(now * 0.005) * 2);
      const badgeW = 20;
      const badgeH = 18;
      const badgeX = isLeft ? ox + w + 6 : ox - badgeW - 6;
      const badgeY = oy + Math.round((h - badgeH) * 0.5) - 10 + bobY;

      ctx.globalAlpha = 0.85 + pulse * 0.15;
      pxRect(ctx, badgeX, badgeY, badgeW, badgeH, '#291c08');
      pxRect(ctx, badgeX + 2, badgeY + 2, badgeW - 4, badgeH - 4, '#451a03');
      // Crisp 2px golden corner border accents
      pxRect(ctx, badgeX, badgeY, badgeW, 2, '#facc15');
      pxRect(ctx, badgeX, badgeY + badgeH - 2, badgeW, 2, '#d97706');
      pxRect(ctx, badgeX, badgeY, 2, badgeH, '#f59e0b');
      pxRect(ctx, badgeX + badgeW - 2, badgeY, 2, badgeH, '#f59e0b');
      // Tiny directional arrow pointing toward the cracked wall
      const arrowX = isLeft ? badgeX - 4 : badgeX + badgeW;
      pxRect(ctx, arrowX, badgeY + 8, 4, 2, '#fef08a');

      // Pure integer-pixel compass rose icon (zero OS emoji / zero fillText)
      drawPixelCompassGlyph(ctx, badgeX, badgeY, isLeft, Math.floor(now / 320) % 2 === 0);
    } finally {
      ctx.restore();
    }
  }
}

// ============================================================================
// Broken Secret Alcove & Treasure Pile Renderer
// ============================================================================

function drawBrokenSecretAlcove(
  ctx: CanvasRenderingContext2D,
  sw: SecretWallEntity,
  now: number
): void {
  const isLeft = sw.side === 'left';
  const roomDir = isLeft ? 1 : -1;
  const ox = Math.round(sw.x);
  const oy = Math.round(sw.y);
  const w = sw.w;
  const h = sw.h;
  const flicker = 0.5 + 0.5 * Math.sin(now * 0.0085) * Math.cos(now * 0.0037);

  // 1. Dark recessed carved stone alcove cavity
  pxRect(ctx, ox, oy, w, h, '#090b12');

  // Stepped carved stone arch framing at top & back wall
  const frameDark = '#1c2230';
  const frameMid = '#30394d';
  const frameHi = '#4b5873';

  // Top jagged broken lintel
  pxRect(ctx, ox, oy, w, 6, frameDark);
  pxRect(ctx, ox + 2, oy + 2, w - 4, 2, frameMid);
  wallPx(ctx, ox, oy, w, sw.side, 4, 6, w - 6, 4, frameDark);
  wallPx(ctx, ox, oy, w, sw.side, 8, 10, w - 10, 2, frameDark);
  // Highlight bevel on broken top arch lip
  wallPx(ctx, ox, oy, w, sw.side, 0, 2, 6, 2, frameHi);
  wallPx(ctx, ox, oy, w, sw.side, 2, 6, 4, 2, frameMid);

  // Outer back stone wall inside alcove (gives depth)
  wallPx(ctx, ox, oy, w, sw.side, w - 4, 6, 4, h - 8, '#151924');
  // Subtle interior background ashlar brick texture inside the recessed cavity
  for (let row = 0; row < 4; row++) {
    const by = 14 + row * 12;
    wallPx(ctx, ox, oy, w, sw.side, 6, by, 14, 8, '#121622');
    wallPx(ctx, ox, oy, w, sw.side, 8 + (row % 2) * 4, by + 2, 8, 4, '#181e2d');
  }

  // Carved stone alcove sill / floor ledge at bottom
  pxRect(ctx, ox, oy + h - 4, w, 4, frameDark);
  pxRect(ctx, ox + 2, oy + h - 4, w - 4, 2, frameMid);

  // Jagged broken masonry teeth framing the room entrance edge
  wallPx(ctx, ox, oy, w, sw.side, 0, 0, 4, 10, frameMid);
  wallPx(ctx, ox, oy, w, sw.side, 0, 2, 2, 6, frameHi);
  wallPx(ctx, ox, oy, w, sw.side, 0, h - 10, 4, 10, frameMid);
  wallPx(ctx, ox, oy, w, sw.side, 0, h - 8, 2, 4, frameHi);

  // 2. Warm golden lantern glow bands (crisp layered pixel light, ZERO shadowBlur)
  const lanternDepth = 12;
  const lanternTopY = 14;
  ctx.save();
  try {
    // Outer warm amber wash inside alcove & spilling onto room threshold
    ctx.globalAlpha = 0.12 + flicker * 0.06;
    wallPx(ctx, ox, oy, w, sw.side, -8, 12, w + 4, h - 16, '#f59e0b');
    // Mid golden light cone
    ctx.globalAlpha = 0.18 + flicker * 0.08;
    wallPx(ctx, ox, oy, w, sw.side, 2, 14, 20, h - 22, '#fbbf24');
    // Inner warm halo right around the lantern
    ctx.globalAlpha = 0.28 + flicker * 0.12;
    wallPx(ctx, ox, oy, w, sw.side, 6, 14, 14, 18, '#fde047');
  } finally {
    ctx.restore();
  }

  // 3. Cozy wrought-iron hanging lantern inside upper alcove
  // Hook & chain from stone arch
  wallPx(ctx, ox, oy, w, sw.side, lanternDepth + 2, 10, 2, 4, '#475569');
  // Lantern cap
  wallPx(ctx, ox, oy, w, sw.side, lanternDepth, lanternTopY, 6, 2, '#64748b');
  // Lantern frame & glowing warm glass
  wallPx(ctx, ox, oy, w, sw.side, lanternDepth, lanternTopY + 2, 6, 8, '#78350f');
  wallPx(ctx, ox, oy, w, sw.side, lanternDepth + 2, lanternTopY + 4, 2, 4, flicker > 0.45 ? '#fffbeb' : '#fef08a');
  wallPx(ctx, ox, oy, w, sw.side, lanternDepth, lanternTopY + 10, 6, 2, '#475569');

  // 4. Sparkling Treasure Pile (disappears cleanly once sw.rewardClaimed === true)
  if (!sw.rewardClaimed) {
    const pileBaseY = h - 6;

    // Back dark-gold mound shadow
    wallPx(ctx, ox, oy, w, sw.side, 6, pileBaseY - 10, 14, 10, '#92400e');
    // Mid gold coin stack
    wallPx(ctx, ox, oy, w, sw.side, 4, pileBaseY - 8, 16, 8, '#d97706');
    wallPx(ctx, ox, oy, w, sw.side, 6, pileBaseY - 12, 10, 6, '#f59e0b');
    // Crisp gleaming coin highlights
    wallPx(ctx, ox, oy, w, sw.side, 8, pileBaseY - 12, 6, 2, '#fef08a');
    wallPx(ctx, ox, oy, w, sw.side, 4, pileBaseY - 6, 4, 2, '#facc15');
    wallPx(ctx, ox, oy, w, sw.side, 12, pileBaseY - 8, 4, 2, '#fde047');
    wallPx(ctx, ox, oy, w, sw.side, 6, pileBaseY - 4, 6, 2, '#facc15');

    // Cute golden honeycomb/jar treasure nugget representing rewardHoney
    wallPx(ctx, ox, oy, w, sw.side, 14, pileBaseY - 10, 6, 8, '#ea580c');
    wallPx(ctx, ox, oy, w, sw.side, 16, pileBaseY - 8, 2, 4, '#fde047');
    wallPx(ctx, ox, oy, w, sw.side, 14, pileBaseY - 12, 6, 2, '#92400e'); // Jar cork

    // Tiny ruby & sapphire gem accents nested in the coins
    wallPx(ctx, ox, oy, w, sw.side, 10, pileBaseY - 6, 2, 2, '#f43f5e');
    wallPx(ctx, ox, oy, w, sw.side, 6, pileBaseY - 8, 2, 2, '#38bdf8');

    // Animated crisp 2px pixel sparkles over the treasure pile
    const sparkleTick = Math.floor(now / 220) % 4;
    const pileCenterX = isLeft ? ox + w - 12 : ox + 10;
    const pileTopY = oy + pileBaseY - 14;

    if (sparkleTick === 0) {
      drawPixelSparkle(ctx, pileCenterX, pileTopY, 1, '#fffbeb', '#facc15');
    } else if (sparkleTick === 1) {
      drawPixelSparkle(ctx, pileCenterX + 4 * roomDir, pileTopY + 4, 1, '#fffbeb', '#fde047');
    } else if (sparkleTick === 2) {
      drawPixelSparkle(ctx, pileCenterX - 4 * roomDir, pileTopY + 2, 2, '#fffbeb', '#f59e0b');
    } else {
      drawPixelSparkle(ctx, pileCenterX + 2 * roomDir, pileTopY - 2, 1, '#fffbeb', '#fef08a');
    }

    // Gentle rising golden dust mote from treasure
    const moteT = (now % 1400) / 1400;
    const moteY = pileTopY + 4 - Math.round(moteT * 18);
    const moteX = pileCenterX + Math.round(Math.sin(moteT * Math.PI * 2) * 3);
    ctx.save();
    try {
      ctx.globalAlpha = Math.sin(moteT * Math.PI) * 0.85;
      pxRect(ctx, moteX, moteY, 2, 2, '#fef08a');
    } finally {
      ctx.restore();
    }
  }

  // 5. Scattered crumbled masonry bricks resting on the floor outside the alcove
  const floorBaseY = oy + h;
  const lipX = isLeft ? ox + w : ox;

  // Brick 1 (chunky stone right beside opening)
  const b1x = isLeft ? lipX + 2 : lipX - 10;
  pxRect(ctx, b1x, floorBaseY - 4, 8, 6, '#1a202c');
  pxRect(ctx, b1x + 2, floorBaseY - 4, 4, 2, '#475569');
  pxRect(ctx, b1x + 2, floorBaseY - 2, 4, 2, '#334155');

  // Brick 2 (smaller tilted masonry chip slightly further out)
  const b2x = isLeft ? lipX + 12 : lipX - 18;
  pxRect(ctx, b2x, floorBaseY - 2, 6, 4, '#1e2433');
  pxRect(ctx, b2x + 2, floorBaseY - 2, 2, 2, '#64748b');

  // Brick 3 (tiny stone rubble pebble)
  const b3x = isLeft ? lipX + 20 : lipX - 24;
  pxRect(ctx, b3x, floorBaseY, 4, 2, '#475569');

  // Brick 4 (small crumbled fragment on inner alcove threshold)
  const b4x = isLeft ? lipX - 4 : lipX + 2;
  pxRect(ctx, b4x, floorBaseY - 2, 4, 4, '#334155');
  pxRect(ctx, b4x, floorBaseY - 2, 2, 2, '#64748b');
}

// ============================================================================
// Public Render Entrypoint
// ============================================================================

/**
 * Renders a Hollow Knight-style cracked breakable secret wall (intact)
 * or its revealed warm lantern-lit recessed stone alcove & treasure pile (broken).
 * Strictly crisp 2px pixel-art style with zero `shadowBlur`.
 */
export function drawSecretWall(
  ctx: CanvasRenderingContext2D,
  sw: SecretWallEntity,
  hasCompassRelic: boolean,
  now: number
): void {
  if (sw.broken) {
    drawBrokenSecretAlcove(ctx, sw, now);
  } else {
    drawIntactSecretWall(ctx, sw, hasCompassRelic, now);
  }
}
