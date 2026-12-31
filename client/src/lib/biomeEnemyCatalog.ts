import type { BiomeBackdropStyle } from './dungeonBiomes';
import type { ActiveEnemy } from './dungeonEnemies';
import type { BiomeEnemySpec } from './biomeEnemyTypes';
import { STAGE1_BIOME_ENEMIES } from './biomeEnemiesStage1';
import { STAGE2_BIOME_ENEMIES } from './biomeEnemiesStage2';
import { STAGE3_BIOME_ENEMIES } from './biomeEnemiesStage3';
import {
  drawBiomeEnemyBackLayer as rawDrawBiomeEnemyBackLayer,
  drawBiomeEnemyFrontLayer as rawDrawBiomeEnemyFrontLayer,
} from './biomeEnemySkinAndSkills';

export * from './biomeEnemyTypes';
export {
  updateBiomeEnemySignatureSkill,
  triggerBiomeEnemyDeathSkill,
} from './biomeEnemySkinAndSkills';

// ============================================================================
// 8-Step Kinetic Secondary Motion (Follow-Through Lag), Stepped Pixel Elite
// Aura Ring & 8-Step Pixel Telegraph Rune Warning (Strictly ZERO shadowBlur!)
// ============================================================================

const BACK_PULSE_X: readonly number[] = [-1, 0, 1, 1, 0, -1, -1, 0];
const BACK_PULSE_Y: readonly number[] = [0, -1, -2, -1, 0, 1, 1, 0];
const FRONT_PULSE_Y: readonly number[] = [0, 0, -1, -1, 0, 0, 1, 0];
const ELITE_RING_EXPAND: readonly number[] = [0, 1, 2, 2, 1, 0, -1, 0];
const TEL_BRACKET_GAP: readonly number[] = [8, 7, 6, 5, 4, 3, 4, 3];
const TEL_RUNE_LIFT: readonly number[] = [0, 1, 2, 2, 3, 4, 3, 4];

const PIXEL_INK = '#0f172a';

function clampVal(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function biomeSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 997);
}

/**
 * Crisp stepped pixel Elite Aura Ring anchored cleanly beneath elite enemies.
 * Pure integer fillRect geometry (strictly ZERO shadowBlur, ZERO blurry ellipses).
 */
export function drawBiomeEliteAuraRing(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  now: number,
  accentColor?: string
): void {
  if (!en.isElite || en.kind === 'boss') return;

  const seed = biomeSeed(en.id);
  const step8 = Math.floor((now + seed * 37) / 96) & 7;
  const cx = Math.round(en.x);
  const groundY = Math.round(en.grounded ? en.y : en.homeFloorY);
  const rx = Math.max(13, Math.round(en.w * 0.66)) + ELITE_RING_EXPAND[step8];
  const ry = Math.max(4, Math.round(rx * 0.28));
  const rimCol = step8 % 2 === 0 ? '#facc15' : '#c084fc';
  const pipCol = accentColor || (step8 % 2 === 0 ? '#fef08a' : '#e879f9');

  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  // Translucent stepped inner rune floor fill
  ctx.fillStyle = step8 % 2 === 0 ? 'rgba(168, 85, 247, 0.22)' : 'rgba(250, 204, 21, 0.18)';
  ctx.fillRect(cx - rx + 2, groundY - ry + 1, (rx - 2) * 2, Math.max(2, ry * 2 - 2));

  // Stepped 16-bit pixel ellipse ring (top/bottom horizontal chords + stepped shoulder pixels + side caps)
  const midSpan = Math.max(6, Math.round(rx * 0.56));
  const shSpan = Math.max(2, Math.round(rx * 0.22));

  // Dark ink outer backing for instant contrast on bright snow/candy floors
  ctx.fillStyle = PIXEL_INK;
  ctx.fillRect(cx - midSpan, groundY - ry - 1, midSpan * 2, 1);
  ctx.fillRect(cx - midSpan, groundY + ry + 1, midSpan * 2, 1);

  // Crisp gold/purple stepped ring top & bottom arcs
  ctx.fillStyle = rimCol;
  ctx.fillRect(cx - midSpan, groundY - ry, midSpan * 2, 1);
  ctx.fillRect(cx - midSpan, groundY + ry, midSpan * 2, 1);

  // Stepped shoulder segments
  ctx.fillRect(cx - midSpan - shSpan, groundY - ry + 1, shSpan, 1);
  ctx.fillRect(cx + midSpan, groundY - ry + 1, shSpan, 1);
  ctx.fillRect(cx - midSpan - shSpan, groundY + ry - 1, shSpan, 1);
  ctx.fillRect(cx + midSpan, groundY + ry - 1, shSpan, 1);

  // Left & right crisp side caps
  const capH = Math.max(2, ry * 2 - 4);
  ctx.fillRect(cx - rx, groundY - Math.floor(capH / 2), 2, capH);
  ctx.fillRect(cx + rx - 2, groundY - Math.floor(capH / 2), 2, capH);

  // 4 rotating stepped pixel rune pips orbiting the ring on the 8-step clock
  for (let i = 0; i < 4; i++) {
    const idx = (step8 + i * 2) & 7;
    const ang = (idx * Math.PI) / 4;
    const px = Math.round(cx + Math.cos(ang) * (rx + 1));
    const py = Math.round(groundY + Math.sin(ang) * (ry + 1));
    ctx.fillStyle = PIXEL_INK;
    ctx.fillRect(px - 1, py - 1, 4, 4);
    ctx.fillStyle = i % 2 === 0 ? pipCol : '#ffffff';
    ctx.fillRect(px, py, 2, 2);
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Clear 8-step pixel Telegraph Rune Warning rendered above enemies when aiState === 'telegraph'.
 * Pure integer fillRect pixel art (strictly ZERO shadowBlur!).
 */
export function drawBiomeTelegraphRuneWarning(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  now: number,
  accentColor?: string
): void {
  if (en.aiState !== 'telegraph' || en.hp <= 0) return;

  const seed = biomeSeed(en.id);
  const step8 = Math.floor((now + seed * 19) / 62) & 7;
  const cx = Math.round(en.x);
  const hasHpBar = en.kind !== 'boss' && en.hp < en.maxHp;
  const baseTop = Math.round(en.y - en.h - (hasHpBar ? 20 : 14) - (en.isElite && en.kind !== 'boss' ? 8 : 0));
  const cy = baseTop - TEL_RUNE_LIFT[step8];
  const gap = TEL_BRACKET_GAP[step8];
  const peakFlash = step8 >= 4 && step8 % 2 === 1;
  const coreCol = peakFlash ? '#ffffff' : step8 >= 4 ? '#f43f5e' : '#facc15';
  const bracketCol = peakFlash ? '#fef08a' : accentColor || '#f43f5e';

  ctx.save();
  try {
  ctx.imageSmoothingEnabled = false;

  // Converging stepped chevron brackets (<   !   >)
  // Left bracket '<'
  const lx = cx - gap;
  ctx.fillStyle = PIXEL_INK;
  ctx.fillRect(lx - 1, cy - 3, 4, 7);
  ctx.fillStyle = bracketCol;
  ctx.fillRect(lx, cy - 1, 2, 3);
  ctx.fillRect(lx + 1, cy - 2, 2, 1);
  ctx.fillRect(lx + 1, cy + 2, 2, 1);

  // Right bracket '>'
  const rx = cx + gap - 2;
  ctx.fillStyle = PIXEL_INK;
  ctx.fillRect(rx - 1, cy - 3, 4, 7);
  ctx.fillStyle = bracketCol;
  ctx.fillRect(rx, cy - 1, 2, 3);
  ctx.fillRect(rx - 1, cy - 2, 2, 1);
  ctx.fillRect(rx - 1, cy + 2, 2, 1);

  // Central pixel '!' exclamation rune with crisp dark-ink outline
  ctx.fillStyle = PIXEL_INK;
  ctx.fillRect(cx - 2, cy - 6, 4, 8);
  ctx.fillRect(cx - 2, cy + 3, 4, 4);
  ctx.fillStyle = coreCol;
  ctx.fillRect(cx - 1, cy - 5, 2, 6);
  ctx.fillRect(cx - 1, cy + 4, 2, 2);
  // Crisp white top glint pixel on stem
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx - 1, cy - 5, 1, 2);

  // High-tension diagonal charge spark pixels on steps 4..7
  if (step8 >= 4) {
    const sp = step8 >= 6 ? 7 : 5;
    ctx.fillStyle = step8 % 2 === 0 ? '#fef08a' : bracketCol;
    ctx.fillRect(cx - sp, cy - sp + 1, 2, 2);
    ctx.fillRect(cx + sp - 2, cy - sp + 1, 2, 2);
    ctx.fillRect(cx - sp, cy + sp - 2, 2, 2);
    ctx.fillRect(cx + sp - 2, cy + sp - 2, 2, 2);
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Upgraded Back Layer with Secondary Motion (Follow-Through lag opposite vx/vy
 * on an 8-step pixel clock) + Crisp Stepped Pixel Elite Aura Ring.
 */
export function drawBiomeEnemyBackLayer(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  now: number,
  skipEliteRing = false
): void {
  const seed = biomeSeed(en.id);
  const step8 = Math.floor((now + seed * 47) / 96) & 7;
  const qNow = Math.floor(now / 96) * 96;

  // 1) Ground-anchored stepped pixel Elite Aura Ring (never lags behind feet!)
  if (en.isElite && !skipEliteRing) {
    drawBiomeEliteAuraRing(ctx, en, now, spec.skin.accent || spec.skin.glow);
  }

  // 2) Secondary Motion Follow-Through Lag for wings, capes, floating runes, tails & reeds
  const vxLag = clampVal(-en.vx * 1.45, -5, 5);
  const vyLag = clampVal(-en.vy * 0.55, -4, 4);
  const stateLagX =
    en.aiState === 'attack' || en.aiState === 'orbCast'
      ? -en.facing * 3
      : en.aiState === 'telegraph'
      ? -en.facing * (step8 >= 4 ? 2 : 1)
      : 0;
  const stateLagY = en.aiState === 'telegraph' ? 1 : 0;

  const lagX = Math.round(vxLag + stateLagX + BACK_PULSE_X[step8]);
  const lagY = Math.round(vyLag + stateLagY + BACK_PULSE_Y[step8]);

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(lagX, lagY);
    rawDrawBiomeEnemyBackLayer(ctx, en, spec, qNow);
  } finally {
    ctx.restore();
  }

  // 3) Crisp 8-step kinetic trailing pixel motes when dashing/moving fast
  if (Math.abs(en.vx) > 0.65 || en.aiState === 'attack') {
    const trailDir = Math.abs(en.vx) > 0.3 ? (en.vx >= 0 ? -1 : 1) : -en.facing;
    const tx = Math.round(en.x + trailDir * (Math.round(en.w * 0.48) + 2 + (step8 & 3) * 2));
    const ty = Math.round(en.y - en.h * 0.45 + BACK_PULSE_Y[step8] * 2);
    ctx.save();
    try {
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = spec.skin.glow;
      ctx.fillRect(tx, ty, 2, 2);
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = spec.skin.accent;
      ctx.fillRect(tx + trailDir * 4, ty + 2, 2, 1);
    } finally {
      ctx.restore();
    }
  }
}

/**
 * Upgraded Front Layer with Secondary Motion (Follow-Through lag on horns, crowns,
 * headgear & weapons on an 8-step clock) + 8-Step Pixel Telegraph Rune Warning.
 */
export function drawBiomeEnemyFrontLayer(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  spec: BiomeEnemySpec,
  now: number
): void {
  const seed = biomeSeed(en.id);
  const step8 = Math.floor((now + seed * 47) / 96) & 7;
  const qNow = Math.floor(now / 96) * 96;

  // Tighter head/weapon follow-through lag so horns/headgear stay anchored while feeling alive
  const vxLag = clampVal(-en.vx * 0.85, -3, 3);
  const vyLag = clampVal(-en.vy * 0.35, -3, 3);
  const stateShiftX =
    en.aiState === 'telegraph'
      ? -en.facing * (step8 >= 4 ? 1 : 0)
      : en.aiState === 'attack' || en.aiState === 'orbCast'
      ? en.facing * 2
      : 0;
  const stateShiftY = en.aiState === 'telegraph' ? 1 : 0;

  const lagX = Math.round(vxLag + stateShiftX);
  const lagY = Math.round(vyLag + stateShiftY + FRONT_PULSE_Y[step8]);

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(lagX, lagY);
    rawDrawBiomeEnemyFrontLayer(ctx, en, spec, qNow);
  } finally {
    ctx.restore();
  }

  // Clear 8-step pixel Telegraph Rune Warning above enemy head!
  if (en.aiState === 'telegraph') {
    drawBiomeTelegraphRuneWarning(ctx, en, now, spec.skin.accent || spec.skin.glow);
  }
}

// ============================================================================
// Unified 24 Biomes × 20 Unique Enemies = 480 Biome-Native Enemy Catalog
// ============================================================================
export const BIOME_ENEMY_CATALOG: Record<BiomeBackdropStyle, readonly BiomeEnemySpec[]> =
  Object.assign(
    Object.create(null),
    STAGE1_BIOME_ENEMIES,
    STAGE2_BIOME_ENEMIES,
    STAGE3_BIOME_ENEMIES
  );

export const ALL_BIOME_ENEMIES: readonly BiomeEnemySpec[] = (
  Object.values(BIOME_ENEMY_CATALOG) as readonly (readonly BiomeEnemySpec[])[]
).flat();

export const TOTAL_BIOME_ENEMY_COUNT = ALL_BIOME_ENEMIES.length;

export const BIOME_ENEMY_BY_ID: Record<string, BiomeEnemySpec> = Object.assign(
  Object.create(null),
  Object.fromEntries(ALL_BIOME_ENEMIES.map((spec) => [spec.id, spec]))
);

export function getBiomeEnemySpecById(id?: string): BiomeEnemySpec | undefined {
  return id && Object.prototype.hasOwnProperty.call(BIOME_ENEMY_BY_ID, id)
    ? BIOME_ENEMY_BY_ID[id]
    : undefined;
}

export function getBiomeEnemySpecs(biome: BiomeBackdropStyle): readonly BiomeEnemySpec[] {
  return Object.prototype.hasOwnProperty.call(BIOME_ENEMY_CATALOG, biome)
    ? BIOME_ENEMY_CATALOG[biome]
    : [];
}
