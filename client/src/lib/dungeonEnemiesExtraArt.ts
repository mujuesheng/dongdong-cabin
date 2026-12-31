import { bevelRect, rect } from './pixelRenderer';
import type { ActiveEnemy } from './dungeonEnemies';

// ============================================================================
// High-Resolution (24-42px) Pixel-Art Renderers & Attack Telegraphs
// for all 20 Biome-Native Extra Enemy Species
// Pure crisp Canvas 2D primitives, 60 FPS safe.
// ============================================================================

const INK = '#0f172a';
const DASH_7_4: number[] = [7, 4];
const DASH_5_4: number[] = [5, 4];
const DASH_EMPTY: number[] = [];
const CANDY_CHARGE_COLS: readonly string[] = ['#f472b6', '#34d399', '#facc15', '#38bdf8'];
const SPIRAL_ORB_COLS: readonly string[] = ['#c084fc', '#38bdf8', '#fde047', '#f472b6', '#38bdf8', '#c084fc'];

const GROUNDED_EXTRA = new Set<string>([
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
]);

/** Mirror-safe X coordinate for a box of width `w` at right-facing offset `ox`. */
function mx(x: number, f: -1 | 1, ox: number, w: number): number {
  return f === 1 ? x + ox : x - ox - w;
}

/** Hit-flash color helper. */
function fc(flash: boolean, color: string): string {
  return flash ? '#ffffff' : color;
}

/** Crisp grounded contact shadow scaled by jump height above homeFloorY. */
function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  homeFloorY: number,
  y: number,
  w: number
): void {
  const shadowY = Math.round(homeFloorY);
  const heightGap = Math.max(0, homeFloorY - y);
  const scale = Math.max(0.42, 1 - heightGap / 145);
  const rx = Math.max(6, Math.round(w * 0.52 * scale));
  ctx.save();
  try {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, shadowY - 1, rx, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
}

/** Crisp dark-ink-backed 4-point pixel sparkle glint (pure integer pixels, zero blur/allocations). */
function drawGlintStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  col: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const ir = Math.max(2, Math.round(r));
  const mid = Math.max(1, Math.round(ir * 0.5));
  // 1px dark ink outline backing for instant 50ms contrast on bright snow/candy/sakura floors
  rect(ctx, ix - ir - 1, iy - 1, ir * 2 + 3, 3, '#090d16');
  rect(ctx, ix - 1, iy - ir - 1, 3, ir * 2 + 3, '#090d16');
  // Outer crimson/accent needle rays
  rect(ctx, ix - ir, iy, ir * 2 + 1, 1, col);
  rect(ctx, ix, iy - ir, 1, ir * 2 + 1, col);
  // Gold tapered inner flare + blazing white cross core
  rect(ctx, ix - mid, iy, mid * 2 + 1, 1, '#facc15');
  rect(ctx, ix, iy - mid, 1, mid * 2 + 1, '#facc15');
  rect(ctx, ix - 1, iy - 1, 3, 3, '#facc15');
  rect(ctx, ix - 1, iy, 3, 1, '#ffffff');
  rect(ctx, ix, iy - 1, 1, 3, '#ffffff');
}

/** Pulsing dashed crimson/white laser lock-on sightline for sniper & turret. */
function drawLaserSight(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  angle: number,
  aiTimer: number,
  now: number,
  primaryRgb: string
): void {
  const pulse = 0.58 + 0.4 * Math.sin(now * 0.03);
  const urgent = aiTimer < 180;
  const len = 270;
  const ex = ox + Math.cos(angle) * len;
  const ey = oy + Math.sin(angle) * len;

  ctx.save();
  try {
    ctx.strokeStyle = urgent
      ? `rgba(255, 255, 255, ${pulse.toFixed(3)})`
      : `rgba(${primaryRgb}, ${(0.85 * pulse).toFixed(3)})`;
    ctx.lineWidth = urgent ? 2.2 : 1.5;
    ctx.setLineDash(DASH_7_4);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Thin crisp inner lock core when imminent
    if (urgent) {
      ctx.setLineDash(DASH_EMPTY);
      ctx.strokeStyle = `rgba(${primaryRgb}, 0.55)`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }

  // Muzzle lock flare
  drawGlintStar(ctx, ox, oy, urgent ? 5 : 3, urgent ? '#ffffff' : '#f43f5e');
}

/** Crisp jagged electric bolt segment between two points. */
function drawLightningArc(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  col: string
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const j1 = Math.sin(seed * 1.7) * 4;
  const j2 = Math.cos(seed * 2.3) * 4;

  ctx.save();
  try {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + dx * 0.35 + nx * j1, y1 + dy * 0.35 + ny * j1);
    ctx.lineTo(x1 + dx * 0.7 + nx * j2, y1 + dy * 0.7 + ny * j2);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 1. BOAR CHARGER: Stocky armored wild boar, curved tusks, mohawk, iron plate
// ============================================================================
function drawBoarCharger(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const step = Math.floor(now / (isAtk ? 55 : 110)) % 4;
  const legA = step === 1 ? -2 : step === 3 ? 2 : 0;
  const legB = -legA;
  const paw = isTel ? Math.round(Math.sin(now * 0.035) * 3) : 0;
  const headDrop = isTel ? 4 : isAtk ? 3 : 0;
  const bob = isAtk ? (step % 2 === 0 ? -1 : 1) : Math.abs(en.vx) > 0.2 ? (step % 2 === 0 ? -1 : 0) : 0;

  const furBase = fc(flash, '#7c2d12');
  const furHi = fc(flash, '#b45309');
  const furDark = fc(flash, '#431407');
  const plate = fc(flash, '#64748b');
  const plateHi = fc(flash, '#cbd5e1');
  const mane = fc(flash, '#1c1917');
  const tusk = fc(flash, '#fefce8');

  // Speed lines during bull rush
  if (isAtk) {
    rect(ctx, mx(x, f, -26, 10), y - 18, 10, 2, '#fb923c');
    rect(ctx, mx(x, f, -29, 12), y - 12, 12, 2, '#fde047');
    rect(ctx, mx(x, f, -23, 8), y - 6, 8, 2, '#f8fafc');
  }

  // Curled wild boar tail
  rect(ctx, mx(x, f, -18, 4), y - 17 + bob, 4, 3, furDark);
  rect(ctx, mx(x, f, -20, 3), y - 19 + bob, 3, 3, mane);

  // Back & front legs with dark stomping hooves
  bevelRect(ctx, mx(x, f, -13, 6), y - 8 + (legB > 0 ? -1 : 0), 6, 8, furDark, INK);
  rect(ctx, mx(x, f, -13, 6), y - 3, 6, 3, '#1e293b');
  bevelRect(ctx, mx(x, f, -5, 5), y - 7 + (legA > 0 ? -1 : 0), 5, 7, furDark, INK);
  rect(ctx, mx(x, f, -5, 5), y - 3, 5, 3, '#1e293b');
  // Front charging hoof (paws the ground during telegraph!)
  bevelRect(ctx, mx(x, f, 5 + (isTel ? Math.max(0, paw) : 0), 6), y - 8 + (isTel ? Math.min(0, paw) : legA > 0 ? -1 : 0), 6, 8, furBase, INK);
  rect(ctx, mx(x, f, 5 + (isTel ? Math.max(0, paw) : 0), 6), y - 3 + (isTel ? Math.min(0, paw) : 0), 6, 3, '#0f172a');

  // Stocky muscular barrel torso
  bevelRect(ctx, mx(x, f, -15, 27), y - 22 + bob, 27, 16, furBase, INK);
  rect(ctx, mx(x, f, -12, 20), y - 20 + bob, 20, 4, furHi);
  rect(ctx, mx(x, f, -13, 22), y - 9 + bob, 22, 3, furDark);

  // Bristled mohawk mane along spine
  for (let i = 0; i < 5; i++) {
    const hSp = i === 2 || i === 3 ? 6 : 4;
    rect(ctx, mx(x, f, -13 + i * 5, 4), y - 22 - hSp + bob + (i > 2 ? Math.round(headDrop * 0.4) : 0), 4, hSp + 1, mane);
    rect(ctx, mx(x, f, -12 + i * 5, 2), y - 22 - hSp + bob + (i > 2 ? Math.round(headDrop * 0.4) : 0), 2, 2, fc(flash, '#ea580c'));
  }

  // Riveted iron shoulder plate
  bevelRect(ctx, mx(x, f, -2, 13), y - 22 + bob, 13, 13, plate, INK);
  rect(ctx, mx(x, f, 0, 9), y - 20 + bob, 9, 3, plateHi);
  rect(ctx, mx(x, f, 0, 2), y - 16 + bob, 2, 2, INK);
  rect(ctx, mx(x, f, 7, 2), y - 16 + bob, 2, 2, INK);
  rect(ctx, mx(x, f, 3, 2), y - 12 + bob, 2, 2, '#facc15');

  // Heavy boar head & ears (lowered on telegraph/charge!)
  const hy = y - 21 + bob + headDrop;
  bevelRect(ctx, mx(x, f, 5, 6), hy - 4, 5, 5, furDark, INK);
  rect(ctx, mx(x, f, 6, 2), hy - 3, 2, 2, '#f9a8d4');
  bevelRect(ctx, mx(x, f, 4, 14), hy, 14, 12, furBase, INK);
  // Broad pig snout
  bevelRect(ctx, mx(x, f, 15, 6), hy + 4, 6, 7, fc(flash, '#d97706'), INK);
  rect(ctx, mx(x, f, 18, 2), hy + 6, 2, 2, INK);
  // Angry brow & glowing eye
  rect(ctx, mx(x, f, 9, 5), hy + 2, 5, 2, INK);
  rect(ctx, mx(x, f, 10, 3), hy + 4, 3, 2, isTel || isAtk ? '#ef4444' : '#fde047');
  rect(ctx, mx(x, f, 11, 1), hy + 4, 1, 1, '#ffffff');

  // Curved white razor tusks
  bevelRect(ctx, mx(x, f, 14, 7), hy + 8, 7, 4, tusk, INK);
  bevelRect(ctx, mx(x, f, 19, 4), hy + 3, 4, 7, tusk, INK);
  rect(ctx, mx(x, f, 20, 2), hy + 2, 2, 3, '#ffffff');

  // Telegraph: glowing snort dust puffs + crimson ground stomp sparks!
  if (isTel) {
    const puff = Math.floor(now / 70) % 3;
    const snX = mx(x, f, 22 + puff * 3, 4);
    const snY = hy + 3 - puff * 2;
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.beginPath();
      ctx.arc(snX + 2, snY, 4 + puff, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 146, 60, 0.72)';
      ctx.beginPath();
      ctx.arc(snX + f * 4, snY - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }
    // Stomping ground dust puff behind front hoof
    rect(ctx, mx(x, f, 1, 4), y - 4 - (puff % 2) * 2, 4, 3, '#fed7aa');
    rect(ctx, mx(x, f, -3, 3), y - 3, 3, 2, '#f97316');
    drawGlintStar(ctx, mx(x, f, 21, 1), hy + 2, 4, '#ef4444');
  }
}

// ============================================================================
// 2. MANTIS ASSASSIN: Dark-emerald/violet shadow mantis, neon scythes & scarf
// ============================================================================
function drawMantisAssassin(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const crouch = isTel ? 4 : 0;
  const flutter = Math.round(Math.sin(now * 0.014) * 3);
  const step = Math.floor(now / 95) % 4;
  const legA = step === 1 ? -2 : step === 3 ? 2 : 0;

  const chBase = fc(flash, '#065f46');
  const chHi = fc(flash, '#10b981');
  const chDark = fc(flash, '#022c22');
  const hood = fc(flash, '#3b0764');
  const scarf = fc(flash, '#db2777');
  const blade = isTel && Math.floor(now / 50) % 2 === 0 ? '#ffffff' : fc(flash, '#34d399');
  const bladeEdge = fc(flash, '#c084fc');

  // Crackling purple shadow aura during telegraph!
  if (isTel) {
    const pulse = 0.65 + 0.35 * Math.sin(now * 0.028);
    ctx.save();
    try {
      ctx.fillStyle = `rgba(168, 85, 247, ${(0.28 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, y - 17 + crouch, 19, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(216, 180, 254, ${(0.85 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, y - 17 + crouch, 17, 15, 0, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
    drawLightningArc(ctx, x - 16, y - 28, x - 6, y - 10, now * 0.04, '#e879f9');
    drawLightningArc(ctx, x + 16, y - 26, x + 7, y - 8, now * 0.04 + 2, '#34d399');
  }

  // Fluttering ninja scarf tails trailing behind
  bevelRect(ctx, mx(x, f, -16, 11), y - 25 + crouch + Math.round(flutter * 0.5), 11, 4, scarf, INK);
  rect(ctx, mx(x, f, -21, 7), y - 24 + crouch + flutter, 7, 3, fc(flash, '#f472b6'));
  rect(ctx, mx(x, f, -15, 8), y - 20 + crouch - Math.round(flutter * 0.4), 8, 3, fc(flash, '#9d174d'));

  // Slender insectoid legs
  rect(ctx, mx(x, f, -7, 3), y - 12 + crouch, 3, 12 - crouch, chDark);
  rect(ctx, mx(x, f, -9, 4), y - 3 + (legA > 0 ? -1 : 0), 4, 3, INK);
  rect(ctx, mx(x, f, 3, 3), y - 12 + crouch, 3, 12 - crouch, chBase);
  rect(ctx, mx(x, f, 3, 5), y - 3 + (legA < 0 ? -1 : 0), 5, 3, INK);

  // Sleek mantis abdomen + violet shinobi sash
  bevelRect(ctx, mx(x, f, -10, 9), y - 17 + crouch, 9, 7, chDark, INK);
  bevelRect(ctx, mx(x, f, -5, 11), y - 24 + crouch, 11, 13, chBase, INK);
  rect(ctx, mx(x, f, -3, 7), y - 22 + crouch, 7, 3, chHi);
  rect(ctx, mx(x, f, -6, 12), y - 16 + crouch, 12, 3, hood);
  rect(ctx, mx(x, f, -5, 11), y - 25 + crouch, 11, 3, scarf);

  // Triangular mantis head + sweeping antennae + glowing visor eyes
  const hy = y - 34 + crouch;
  rect(ctx, mx(x, f, -2, 2), hy - 6, 2, 6, chHi);
  rect(ctx, mx(x, f, -5, 4), hy - 7, 4, 2, '#c084fc');
  rect(ctx, mx(x, f, 5, 2), hy - 6, 2, 6, chHi);
  rect(ctx, mx(x, f, 6, 4), hy - 7, 4, 2, '#c084fc');

  bevelRect(ctx, mx(x, f, -5, 12), hy, 12, 9, chBase, INK);
  rect(ctx, mx(x, f, -6, 13), hy, 13, 3, hood);
  // Glowing neon mantis visor eyes
  rect(ctx, mx(x, f, -2, 10), hy + 3, 10, 3, INK);
  rect(ctx, mx(x, f, 0, 8), hy + 4, 8, 2, isTel ? '#f43f5e' : '#22d3ee');
  rect(ctx, mx(x, f, 4, 3), hy + 4, 3, 1, '#ffffff');

  // Twin curved neon scythe arms!
  if (isAtk) {
    // Sweeping X-claw forward lunge!
    bevelRect(ctx, mx(x, f, 4, 18), y - 23, 18, 4, blade, INK);
    rect(ctx, mx(x, f, 8, 16), y - 24, 16, 2, '#ffffff');
    bevelRect(ctx, mx(x, f, 6, 16), y - 16, 16, 4, bladeEdge, INK);
    ctx.save();
    try {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x + f * 8, y - 19, 15, f === 1 ? -1.1 : Math.PI - 1.1, f === 1 ? 1.1 : Math.PI + 1.1);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  } else if (isTel) {
    // Raised crossed neon scythes ready to blink-slash!
    bevelRect(ctx, mx(x, f, 3, 6), y - 34 + crouch, 6, 16, blade, INK);
    rect(ctx, mx(x, f, 7, 5), y - 37 + crouch, 5, 5, bladeEdge);
    bevelRect(ctx, mx(x, f, -10, 6), y - 32 + crouch, 6, 15, bladeEdge, INK);
    rect(ctx, mx(x, f, -13, 5), y - 35 + crouch, 5, 5, blade);
    drawGlintStar(ctx, mx(x, f, 9, 1), y - 36 + crouch, 5, '#e879f9');
  } else {
    // Sleek folded scythe blades held at ready
    bevelRect(ctx, mx(x, f, 4, 11), y - 20 + crouch, 11, 4, chHi, INK);
    bevelRect(ctx, mx(x, f, 11, 5), y - 27 + crouch, 5, 11, blade, INK);
    rect(ctx, mx(x, f, 13, 2), y - 26 + crouch, 2, 8, '#ecfdf5');
    // Rear scythe arm
    bevelRect(ctx, mx(x, f, -12, 6), y - 22 + crouch, 6, 9, bladeEdge, INK);
  }
}

// ============================================================================
// 3. SHIELD KNIGHT: Armored wolf paladin, giant steel tower shield + plume
// ============================================================================
function drawShieldKnight(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const blocking = en.shieldFront !== false;
  const step = Math.floor(now / 125) % 4;
  const legA = step === 1 ? -2 : step === 3 ? 2 : 0;
  const legB = -legA;
  const bob = Math.abs(en.vx) > 0.2 ? (step % 2 === 0 ? -1 : 0) : 0;
  const tailWag = Math.round(Math.sin(now * 0.009) * 2);

  const fur = fc(flash, '#64748b');
  const furLight = fc(flash, '#e2e8f0');
  const steel = fc(flash, '#475569');
  const steelHi = fc(flash, '#cbd5e1');
  const gold = fc(flash, '#facc15');
  const plume = fc(flash, '#dc2626');

  // Fluffy wolf tail wagging behind armor
  bevelRect(ctx, mx(x, f, -16, 8), y - 14 + bob + tailWag, 8, 5, fur, INK);
  rect(ctx, mx(x, f, -18, 4), y - 13 + bob + tailWag, 4, 3, furLight);

  // Royal cape behind knight
  bevelRect(ctx, mx(x, f, -12, 10), y - 24 + bob, 10, 18, fc(flash, '#1e3a8a'), INK);

  // Heavy armored greaves
  bevelRect(ctx, mx(x, f, -7, 6), y - 10 + (legA > 0 ? -1 : 0), 6, 10, steel, INK);
  bevelRect(ctx, mx(x, f, 0, 6), y - 10 + (legB > 0 ? -1 : 0), 6, 10, steel, INK);
  rect(ctx, mx(x, f, -7, 6), y - 4, 6, 2, gold);
  rect(ctx, mx(x, f, 0, 6), y - 4, 6, 2, gold);

  // Steel paladin breastplate + golden tabard stripe
  bevelRect(ctx, mx(x, f, -8, 15), y - 24 + bob, 15, 15, steel, INK);
  rect(ctx, mx(x, f, -5, 9), y - 22 + bob, 9, 3, steelHi);
  rect(ctx, mx(x, f, -2, 4), y - 21 + bob, 4, 11, gold);
  bevelRect(ctx, mx(x, f, -10, 6), y - 25 + bob, 6, 7, steelHi, INK);

  // Flowing helmet plume crest
  bevelRect(ctx, mx(x, f, -9, 9), y - 41 + bob, 9, 5, plume, INK);
  rect(ctx, mx(x, f, -13, 6), y - 38 + bob, 6, 4, fc(flash, '#ef4444'));
  rect(ctx, mx(x, f, -6, 6), y - 40 + bob, 6, 2, '#fca5a5');

  // Pointy armored wolf ears + paladin helm + furry snout
  bevelRect(ctx, mx(x, f, -6, 4), y - 38 + bob, 4, 6, fur, INK);
  bevelRect(ctx, mx(x, f, 1, 4), y - 38 + bob, 4, 6, fur, INK);
  bevelRect(ctx, mx(x, f, -7, 14), y - 34 + bob, 14, 11, steel, INK);
  rect(ctx, mx(x, f, -5, 10), y - 33 + bob, 10, 2, gold);
  // Wolf face & snout peeking from open visor
  rect(ctx, mx(x, f, -1, 8), y - 30 + bob, 8, 6, fur);
  rect(ctx, mx(x, f, 3, 5), y - 27 + bob, 5, 3, furLight);
  rect(ctx, mx(x, f, 6, 2), y - 27 + bob, 2, 2, INK);
  rect(ctx, mx(x, f, 1, 3), y - 29 + bob, 3, 2, isTel ? '#fef08a' : '#38bdf8');

  // GIANT ORNATE FRONT-FACING STEEL TOWER SHIELD!
  const shShift = isAtk ? 5 : isTel ? 2 : 0;
  const shLift = isTel ? -3 : 0;
  const shX = mx(x, f, 4 + shShift, 12);
  const shY = y - 29 + bob + shLift;

  // Metallic blocking barrier shimmer when shieldFront is active
  if (blocking && !flash) {
    const sheen = 0.45 + 0.4 * Math.sin(now * 0.012);
    ctx.save();
    try {
      ctx.strokeStyle = isTel
        ? `rgba(250, 204, 21, ${(0.95 * sheen).toFixed(3)})`
        : `rgba(186, 230, 253, ${(0.72 * sheen).toFixed(3)})`;
      ctx.lineWidth = isTel ? 2.6 : 1.8;
      ctx.beginPath();
      const edgeX = f === 1 ? shX + 13 : shX - 1;
      ctx.moveTo(edgeX, shY - 1);
      ctx.lineTo(edgeX, shY + 27);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  // Tower shield body with golden border & golden crest
  bevelRect(ctx, shX, shY, 12, 26, gold, INK);
  bevelRect(ctx, shX + 2, shY + 2, 8, 22, blocking ? steelHi : steel, INK);
  // Diagonal metallic gleam band across steel shield
  const glintRow = (Math.floor(now / 120) % 14) + 3;
  rect(ctx, shX + 3, shY + glintRow, 6, 2, '#ffffff');
  // Ornate golden cross/emblem crest in center
  const crestCol = isTel && Math.floor(now / 55) % 2 === 0 ? '#ffffff' : gold;
  rect(ctx, shX + 5, shY + 6, 2, 13, crestCol);
  rect(ctx, shX + 3, shY + 10, 6, 3, crestCol);
  rect(ctx, shX + 5, shY + 10, 2, 3, isTel ? '#f43f5e' : '#38bdf8');

  // Telegraph bash shock arcs in front of raised tower shield
  if (isTel) {
    const arcX = f === 1 ? shX + 14 : shX - 2;
    ctx.save();
    try {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(arcX, shY + 13, 8 + (Math.floor(now / 60) % 3) * 2, f === 1 ? -0.9 : Math.PI - 0.9, f === 1 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
    drawGlintStar(ctx, shX + 6, shY + 11, 5, '#fef08a');
  }
}

// ============================================================================
// 4. YETI CRUSHER: Massive broad-shouldered frost/stone bear-yeti + gauntlets
// ============================================================================
function drawYetiCrusher(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isStone = en.variant === 1;
  const isTel = en.aiState === 'telegraph';
  const isJump = en.aiState === 'jump';
  const isAtk = en.aiState === 'attack';
  const shake = isTel ? Math.round(Math.sin(now * 0.05) * 1.5) : 0;
  const step = Math.floor(now / 135) % 4;
  const legA = step === 1 ? -2 : step === 3 ? 2 : 0;
  const legB = -legA;

  const fur = fc(flash, isStone ? '#94a3b8' : '#e2e8f0');
  const furHi = fc(flash, isStone ? '#cbd5e1' : '#f8fafc');
  const furDark = fc(flash, isStone ? '#475569' : '#64748b');
  const skin = fc(flash, isStone ? '#334155' : '#1e3a8a');
  const gaunt = fc(flash, isStone ? '#57534e' : '#38bdf8');
  const gauntHi = fc(flash, isStone ? '#a8a29e' : '#bae6fd');
  const horn = fc(flash, '#fef3c7');

  // Heavy stomp telegraph aura at feet!
  if (isTel) {
    const p = 0.6 + 0.4 * Math.sin(now * 0.025);
    ctx.save();
    try {
      ctx.strokeStyle = isStone
        ? `rgba(251, 146, 60, ${p.toFixed(3)})`
        : `rgba(56, 189, 248, ${p.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y - 2, 22 + p * 4, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  // Thick furry pillar legs
  bevelRect(ctx, x - 13 + shake, y - 12 + (legA > 0 ? -1 : 0), 10, 12, furDark, INK);
  bevelRect(ctx, x + 3 + shake, y - 12 + (legB > 0 ? -1 : 0), 10, 12, furDark, INK);
  rect(ctx, x - 14 + shake, y - 3, 11, 3, INK);
  rect(ctx, x + 3 + shake, y - 3, 11, 3, INK);

  // Colossal broad-shouldered bear-yeti torso
  bevelRect(ctx, x - 16 + shake, y - 31, 32, 21, fur, INK);
  rect(ctx, x - 14 + shake, y - 29, 28, 5, furHi);
  // Shaggy dark chest/belly fur
  bevelRect(ctx, x - 10 + shake, y - 24, 20, 12, skin, INK);
  rect(ctx, x - 8 + shake, y - 22, 16, 3, furDark);

  // Broad horned yeti head + round bear ears
  const hy = y - 40;
  bevelRect(ctx, x - 12 + shake, hy + 1, 5, 5, furDark, INK);
  bevelRect(ctx, x + 7 + shake, hy + 1, 5, 5, furDark, INK);
  // Curved brow horns
  bevelRect(ctx, x - 15 + shake, hy - 4, 6, 5, horn, INK);
  rect(ctx, x - 17 + shake, hy - 6, 4, 4, horn);
  bevelRect(ctx, x + 9 + shake, hy - 4, 6, 5, horn, INK);
  rect(ctx, x + 13 + shake, hy - 6, 4, 4, horn);

  bevelRect(ctx, x - 10 + shake, hy, 20, 12, fur, INK);
  // Furry brow ridge & fierce glowing eyes
  rect(ctx, x - 8 + shake, hy + 2, 16, 3, skin);
  rect(ctx, mx(x + shake, f, -4, 4), hy + 4, 4, 2, isTel ? '#f43f5e' : '#38bdf8');
  rect(ctx, mx(x + shake, f, 3, 4), hy + 4, 4, 2, isTel ? '#f43f5e' : '#38bdf8');
  // Snarling bear snout & fangs
  rect(ctx, mx(x + shake, f, -3, 9), hy + 7, 9, 4, furHi);
  rect(ctx, mx(x + shake, f, 0, 5), hy + 9, 5, 2, INK);
  rect(ctx, mx(x + shake, f, 0, 1), hy + 9, 1, 2, '#ffffff');
  rect(ctx, mx(x + shake, f, 4, 1), hy + 9, 1, 2, '#ffffff');

  // Huge muscular arms with icy/rocky crusher gauntlets!
  const armY = isTel || isJump ? y - 44 : isAtk ? y - 14 : y - 22 + Math.round(Math.sin(now * 0.007) * 2);
  // Left gauntlet
  bevelRect(ctx, x - 23 + shake, armY, 10, 13, gaunt, INK);
  rect(ctx, x - 21 + shake, armY + 2, 6, 3, gauntHi);
  rect(ctx, x - 23 + shake, armY + 10, 3, 3, gauntHi);
  rect(ctx, x - 17 + shake, armY + 10, 3, 3, gauntHi);
  // Right gauntlet
  bevelRect(ctx, x + 13 + shake, armY, 10, 13, gaunt, INK);
  rect(ctx, x + 15 + shake, armY + 2, 6, 3, gauntHi);
  rect(ctx, x + 14 + shake, armY + 10, 3, 3, gauntHi);
  rect(ctx, x + 20 + shake, armY + 10, 3, 3, gauntHi);

  if (isTel) {
    drawGlintStar(ctx, x - 18 + shake, armY - 2, 4, '#bae6fd');
    drawGlintStar(ctx, x + 18 + shake, armY - 2, 4, '#bae6fd');
  }
}

// ============================================================================
// 5. MIMIC BOX: Wooden treasure chest -> springs wide open with teeth & tongue
// ============================================================================
function drawMimicBox(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isPatrol = en.aiState === 'patrol';
  const isTel = en.aiState === 'telegraph';
  const isAwake = !isPatrol;
  const chomp = isTel
    ? 8 + Math.round(Math.sin(now * 0.032) * 3)
    : isAwake
    ? 5 + Math.round(Math.sin(now * 0.02) * 3)
    : 0;
  const hop = isAwake ? Math.abs(Math.round(Math.sin(now * 0.015) * 3)) : 0;

  const wood = fc(flash, '#92400e');
  const woodHi = fc(flash, '#b45309');
  const woodDark = fc(flash, '#451a03');
  const brass = fc(flash, '#f59e0b');
  const brassHi = fc(flash, '#fef08a');

  // Stubby scurrying feet when awake
  if (isAwake) {
    const legA = Math.floor(now / 80) % 2 === 0 ? 0 : -2;
    bevelRect(ctx, x - 10, y - 5 + legA, 5, 5, woodDark, INK);
    bevelRect(ctx, x + 5, y - 5 - legA, 5, 5, woodDark, INK);
  }

  const baseY = y - (isAwake ? 3 + hop : 0);

  // Lower wooden chest body
  bevelRect(ctx, x - 14, baseY - 13, 28, 13, wood, INK);
  rect(ctx, x - 12, baseY - 9, 24, 2, woodDark);
  rect(ctx, x - 12, baseY - 5, 24, 2, woodDark);
  // Vertical brass bands & bottom trim
  rect(ctx, x - 10, baseY - 12, 3, 11, brass);
  rect(ctx, x + 7, baseY - 12, 3, 11, brass);
  rect(ctx, x - 13, baseY - 3, 26, 2, brass);

  if (!isAwake) {
    // Closed innocent-looking treasure chest lid!
    bevelRect(ctx, x - 15, baseY - 22, 30, 10, woodHi, INK);
    rect(ctx, x - 13, baseY - 20, 26, 2, '#d97706');
    rect(ctx, x - 10, baseY - 21, 3, 8, brass);
    rect(ctx, x + 7, baseY - 21, 3, 8, brass);
    // Brass lock plate with subtle gleaming keyhole
    bevelRect(ctx, x - 3, baseY - 15, 6, 7, brass, INK);
    rect(ctx, x - 1, baseY - 13, 2, 3, INK);
    // Subtle suspicious blink every few seconds
    if (Math.floor(now / 900) % 4 === 0) {
      rect(ctx, x - 6, baseY - 14, 2, 1, '#fde047');
      rect(ctx, x + 4, baseY - 14, 2, 1, '#fde047');
    }
    return;
  }

  // AWAKE / TELEGRAPH: Wide open dark crimson maw, jagged teeth, wagging tongue & yellow eyes!
  const mawH = 5 + chomp;
  const lidY = baseY - 13 - mawH;

  // Dark maw interior
  rect(ctx, x - 13, lidY + 4, 26, mawH + 2, '#450a0a');
  rect(ctx, x - 11, lidY + 5, 22, Math.max(3, mawH - 1), '#1c0505');

  // Glowing yellow predator eyes staring out from inside the shadow!
  const eyeY = lidY + 6;
  rect(ctx, mx(x, f, -6, 4), eyeY, 4, 3, '#fde047');
  rect(ctx, mx(x, f, 3, 4), eyeY, 4, 3, '#fde047');
  rect(ctx, mx(x, f, -5, 1), eyeY + 1, 1, 1, '#ef4444');
  rect(ctx, mx(x, f, 4, 1), eyeY + 1, 1, 1, '#ef4444');

  // Wagging crimson tongue lolling out!
  const tongueWag = Math.round(Math.sin(now * 0.022) * 3);
  bevelRect(ctx, mx(x, f, 1, 11), baseY - 14 + Math.min(2, tongueWag), 11, 5, '#f43f5e', INK);
  rect(ctx, mx(x, f, 5, 6), baseY - 13 + Math.min(2, tongueWag), 6, 2, '#fda4af');
  rect(ctx, mx(x, f, 10, 4), baseY - 11 + tongueWag, 4, 4, '#e11d48');

  // Hinged lid flung upward
  bevelRect(ctx, x - 15, lidY - 6, 30, 10, woodHi, INK);
  rect(ctx, x - 10, lidY - 5, 3, 8, brass);
  rect(ctx, x + 7, lidY - 5, 3, 8, brass);
  rect(ctx, x - 13, lidY - 5, 26, 2, brassHi);

  // Jagged white upper & lower fangs
  for (let i = 0; i < 5; i++) {
    const tx = x - 11 + i * 5;
    rect(ctx, tx, lidY + 3, 3, 4, '#f8fafc');
    rect(ctx, tx + 1, lidY + 6, 1, 2, '#ffffff');
    rect(ctx, tx + 1, baseY - 15, 3, 4, '#f8fafc');
    rect(ctx, tx + 2, baseY - 17, 1, 2, '#ffffff');
  }

  // Telegraph danger warning flash above lid
  if (isTel) {
    drawGlintStar(ctx, x, lidY - 10, 5, '#fde047');
    rect(ctx, x - 14, baseY - 14, 28, 1, '#ef4444');
  }
}

// ============================================================================
// 6. SAW DRONE: Hovering circular buzzsaw core, 8 rotating teeth, red optic
// ============================================================================
function drawSawDrone(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const cy = y - 16 + Math.round(Math.sin(now * 0.008 + x * 0.04) * 2);
  const spinRate = isTel ? 0.032 : isAtk ? 0.045 : 0.01;
  const spin = now * spinRate * f;

  // Thruster flames underneath brass nozzles
  const flameH = 4 + (Math.floor(now / 55) % 3) * 2;
  bevelRect(ctx, x - 10, cy + 9, 5, 4, fc(flash, '#b45309'), INK);
  bevelRect(ctx, x + 5, cy + 9, 5, 4, fc(flash, '#b45309'), INK);
  rect(ctx, x - 9, cy + 13, 3, flameH, isTel || isAtk ? '#f97316' : '#38bdf8');
  rect(ctx, x + 6, cy + 13, 3, flameH, isTel || isAtk ? '#f97316' : '#38bdf8');
  rect(ctx, x - 8, cy + 13, 1, Math.max(2, flameH - 2), '#fef08a');
  rect(ctx, x + 7, cy + 13, 1, Math.max(2, flameH - 2), '#fef08a');

  // Whirling sawtooth blur ring during telegraph / saw-charge!
  if (isTel || isAtk) {
    ctx.save();
    try {
      ctx.strokeStyle = isTel ? 'rgba(244, 63, 94, 0.72)' : 'rgba(248, 250, 252, 0.8)';
      ctx.lineWidth = 3.5;
      ctx.setLineDash(DASH_5_4);
      ctx.beginPath();
      ctx.arc(x, cy, 16, spin, spin + Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  // 8 Rotating Razor Saw Teeth!
  ctx.save();
  try {
    ctx.translate(x, cy);
    ctx.rotate(spin);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.save();
      try {
        ctx.rotate(a);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.moveTo(9, -3);
        ctx.lineTo(17, -1);
        ctx.lineTo(14, 4);
        ctx.lineTo(9, 3);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = fc(flash, isTel && i % 2 === 0 ? '#fda4af' : '#e2e8f0');
        ctx.beginPath();
        ctx.moveTo(10, -2);
        ctx.lineTo(15.5, -0.5);
        ctx.lineTo(13, 2.5);
        ctx.lineTo(10, 2);
        ctx.closePath();
        ctx.fill();
      } finally {
        ctx.restore();
      }
    }
  } finally {
    ctx.restore();
  }

  // Circular steampunk brass & gunmetal core housing
  ctx.save();
  try {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fc(flash, '#334155');
    ctx.beginPath();
    ctx.arc(x, cy, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = fc(flash, '#f59e0b');
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, cy, 7.5, 0, Math.PI * 2);
    ctx.stroke();
  } finally {
    ctx.restore();
  }

  // Central glowing red optic sensor lens
  const eyeX = x + f * 2;
  ctx.save();
  try {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(eyeX, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isTel && Math.floor(now / 50) % 2 === 0 ? '#ffffff' : '#ef4444';
    ctx.beginPath();
    ctx.arc(eyeX, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
  rect(ctx, eyeX - 1, cy - 2, 2, 1, '#fecaca');

  if (isTel) {
    drawGlintStar(ctx, eyeX, cy, 6, '#f43f5e');
  }
}

// ============================================================================
// 7. SKELETON WARRIOR: Pixel skull, glowing sockets, ribcage, cape, bone sword
// ============================================================================
function drawSkeletonWarrior(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const step = Math.floor(now / 115) % 4;
  const legA = step === 1 ? -2 : step === 3 ? 2 : 0;
  const legB = -legA;
  const bob = Math.abs(en.vx) > 0.2 ? (step % 2 === 0 ? -1 : 0) : 0;

  const bone = fc(flash, '#f1f5f9');
  const boneSh = fc(flash, '#cbd5e1');
  const cape = fc(flash, '#7f1d1d');
  const capeHi = fc(flash, '#b91c1c');
  const eyeGlow = isTel || isAtk ? '#f43f5e' : '#38bdf8';

  // Ragged crimson cape fluttering behind
  const capeSway = Math.round(Math.sin(now * 0.01) * 2);
  bevelRect(ctx, mx(x, f, -12, 10), y - 22 + bob, 10, 17, cape, INK);
  rect(ctx, mx(x, f, -14 + capeSway, 5), y - 9 + bob, 5, 5, cape);
  rect(ctx, mx(x, f, -10, 4), y - 20 + bob, 4, 12, capeHi);

  // Bony legs & iron greave boots
  rect(ctx, x - 5, y - 11 + (legA > 0 ? -1 : 0), 3, 11, INK);
  rect(ctx, x - 4, y - 10 + (legA > 0 ? -1 : 0), 2, 7, bone);
  rect(ctx, x + 2, y - 11 + (legB > 0 ? -1 : 0), 3, 11, INK);
  rect(ctx, x + 3, y - 10 + (legB > 0 ? -1 : 0), 2, 7, bone);
  bevelRect(ctx, x - 6, y - 4, 5, 4, '#334155', INK);
  bevelRect(ctx, x + 1, y - 4, 5, 4, '#334155', INK);

  // Spine & crisp pixel ribcage armor
  bevelRect(ctx, x - 6, y - 23 + bob, 12, 12, INK, INK);
  rect(ctx, x - 1, y - 22 + bob, 2, 11, boneSh);
  // 3 distinct ribs
  rect(ctx, x - 5, y - 21 + bob, 10, 2, bone);
  rect(ctx, x - 5, y - 18 + bob, 10, 2, bone);
  rect(ctx, x - 4, y - 15 + bob, 8, 2, boneSh);
  // Iron pauldron & leather belt
  bevelRect(ctx, mx(x, f, -9, 5), y - 24 + bob, 5, 5, '#475569', INK);
  rect(ctx, x - 5, y - 12 + bob, 10, 2, '#78350f');
  rect(ctx, x - 1, y - 12 + bob, 2, 2, '#facc15');

  // Crisp pixel skull + glowing eye sockets + grinning jaw
  const hy = y - 35 + bob;
  bevelRect(ctx, x - 6, hy, 12, 10, bone, INK);
  bevelRect(ctx, x - 4, hy + 8, 8, 4, boneSh, INK);
  // Grinning teeth slits
  rect(ctx, x - 3, hy + 10, 1, 2, INK);
  rect(ctx, x - 1, hy + 10, 1, 2, INK);
  rect(ctx, x + 1, hy + 10, 1, 2, INK);
  rect(ctx, x + 3, hy + 10, 1, 2, INK);
  // Deep dark eye sockets with glowing soul embers
  rect(ctx, mx(x, f, -4, 4), hy + 3, 4, 4, INK);
  rect(ctx, mx(x, f, 2, 4), hy + 3, 4, 4, INK);
  rect(ctx, mx(x, f, -3, 2), hy + 4, 2, 2, eyeGlow);
  rect(ctx, mx(x, f, 3, 2), hy + 4, 2, 2, eyeGlow);
  // Nose cavity
  rect(ctx, mx(x, f, 0, 2), hy + 6, 2, 2, INK);

  // Curved Bone Broadsword!
  const bladeCol = isTel && Math.floor(now / 50) % 2 === 0 ? '#ffffff' : bone;
  if (isAtk) {
    // Sweeping horizontal lunge slash!
    bevelRect(ctx, mx(x, f, 5, 22), y - 19 + bob, 22, 5, bladeCol, INK);
    rect(ctx, mx(x, f, 21, 5), y - 21 + bob, 5, 3, '#ffffff');
    rect(ctx, mx(x, f, 4, 3), y - 22 + bob, 3, 10, '#f59e0b');
  } else if (isTel) {
    // Raised high behind shoulder with menacing glint
    const sx = mx(x, f, -12, 5);
    bevelRect(ctx, sx, y - 39 + bob, 5, 20, bladeCol, INK);
    rect(ctx, sx - f * 2, y - 41 + bob, 5, 4, '#ffffff');
    rect(ctx, sx - 2, y - 20 + bob, 9, 3, '#f59e0b');
    drawGlintStar(ctx, sx + 2, y - 40 + bob, 5, '#f43f5e');
  } else {
    // Curved guard stance
    const sx = mx(x, f, 8, 5);
    bevelRect(ctx, sx, y - 31 + bob, 5, 16, bladeCol, INK);
    rect(ctx, mx(x, f, 10, 4), y - 34 + bob, 4, 4, boneSh);
    rect(ctx, sx - 2, y - 16 + bob, 9, 3, '#f59e0b');
  }
}

// ============================================================================
// 8. CANDY BAZOOKA: Striped candy-elf furry critter + huge peppermint bazooka
// ============================================================================
function drawCandyBazooka(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const step = Math.floor(now / 115) % 4;
  const legA = step === 1 ? -2 : step === 3 ? 2 : 0;
  const legB = -legA;
  const bob = Math.abs(en.vx) > 0.2 ? (step % 2 === 0 ? -1 : 0) : 0;
  const recoil = isAtk ? -3 : 0;

  const fur = fc(flash, '#f9a8d4');
  const furHi = fc(flash, '#fce7f3');
  const mint = fc(flash, '#34d399');
  const red = fc(flash, '#ef4444');
  const white = '#ffffff';
  const gold = fc(flash, '#facc15');

  // Cute fluffy puff tail
  bevelRect(ctx, mx(x, f, -11, 6), y - 12 + bob, 6, 6, furHi, INK);

  // Candy-striped stockings & red elf shoes
  rect(ctx, x - 5, y - 8 + (legA > 0 ? -1 : 0), 4, 6, white);
  rect(ctx, x - 5, y - 6 + (legA > 0 ? -1 : 0), 4, 2, red);
  rect(ctx, x + 1, y - 8 + (legB > 0 ? -1 : 0), 4, 6, white);
  rect(ctx, x + 1, y - 6 + (legB > 0 ? -1 : 0), 4, 2, red);
  bevelRect(ctx, x - 6, y - 4, 5, 4, red, INK);
  bevelRect(ctx, x + 1, y - 4, 5, 4, red, INK);

  // Mint & pink candy-elf tunic
  bevelRect(ctx, x - 7, y - 19 + bob, 14, 12, mint, INK);
  rect(ctx, x - 5, y - 17 + bob, 10, 2, white);
  rect(ctx, x - 5, y - 13 + bob, 10, 2, red);
  rect(ctx, x - 1, y - 18 + bob, 2, 10, gold);

  // Big pointy furry candy-elf ears
  const hy = y - 29 + bob;
  bevelRect(ctx, mx(x, f, -11, 6), hy + 1, 6, 5, fur, INK);
  rect(ctx, mx(x, f, -9, 3), hy + 2, 3, 2, mint);
  bevelRect(ctx, mx(x, f, 5, 6), hy + 1, 6, 5, fur, INK);
  rect(ctx, mx(x, f, 6, 3), hy + 2, 3, 2, mint);

  // Cute furry head + sparkling eyes + rosy cheeks
  bevelRect(ctx, x - 6, hy, 12, 11, fur, INK);
  rect(ctx, mx(x, f, -3, 3), hy + 4, 3, 3, INK);
  rect(ctx, mx(x, f, 2, 3), hy + 4, 3, 3, INK);
  rect(ctx, mx(x, f, -3, 1), hy + 4, 1, 1, white);
  rect(ctx, mx(x, f, 2, 1), hy + 4, 1, 1, white);
  rect(ctx, mx(x, f, -5, 2), hy + 7, 2, 2, '#f43f5e');
  rect(ctx, mx(x, f, 4, 2), hy + 7, 2, 2, '#f43f5e');

  // Striped elf cap + golden pom-pom
  bevelRect(ctx, x - 7, hy - 5, 14, 6, red, INK);
  rect(ctx, x - 6, hy - 2, 12, 2, white);
  bevelRect(ctx, mx(x, f, -10, 5), hy - 8, 5, 5, mint, INK);
  bevelRect(ctx, mx(x, f, -13, 4), hy - 9, 4, 4, gold, INK);

  // HUGE PEPPERMINT-STRIPED BAZOOKA TUBE hoisted on shoulder!
  const aim = en.aimAngle ?? (f === 1 ? -0.18 : Math.PI + 0.18);
  ctx.save();
  try {
    ctx.translate(x + f * recoil, y - 20 + bob);
    ctx.rotate(aim);
    // Rear exhaust bell
    bevelRect(ctx, -14, -5, 5, 10, gold, INK);
    // Main oversized peppermint tube
    bevelRect(ctx, -10, -4, 25, 8, white, INK);
    for (let s = -8; s <= 10; s += 6) {
      rect(ctx, s, -3, 3, 6, red);
    }
    // Golden flared muzzle ring
    bevelRect(ctx, 13, -6, 5, 12, gold, INK);
    rect(ctx, 16, -4, 2, 8, INK);

    // Telegraph: giant pulsing rainbow gumdrop bomb charging in muzzle!
    if (isTel) {
      const p = 1 + Math.sin(now * 0.03) * 0.25;
      const cCol = CANDY_CHARGE_COLS[Math.floor(now / 65) % CANDY_CHARGE_COLS.length];
      ctx.fillStyle = cCol;
      ctx.beginPath();
      ctx.arc(20, 0, 5.5 * p, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(19, -1, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (isAtk) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.beginPath();
      ctx.arc(21, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  } finally {
    ctx.restore();
  }

  if (isTel) {
    drawGlintStar(
      ctx,
      x + f * recoil + Math.cos(aim) * 20,
      y - 20 + bob + Math.sin(aim) * 20,
      5,
      '#ff2e55'
    );
  }
}

// ============================================================================
// 9. CHALK SNIPER: Bespectacled campus cat, student cap, chalk-rail rifle + laser
// ============================================================================
function drawChalkSniper(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const step = Math.floor(now / 120) % 4;
  const legA = step === 1 ? -2 : step === 3 ? 2 : 0;
  const legB = -legA;
  const bob = Math.abs(en.vx) > 0.2 ? (step % 2 === 0 ? -1 : 0) : 0;
  const aim = en.aimAngle ?? (f === 1 ? 0 : Math.PI);
  const tailSway = Math.round(Math.sin(now * 0.009) * 2);

  // Pulsing red laser sight line when telegraphing!
  if (isTel) {
    const ox = x + Math.cos(aim) * 21;
    const oy = y - 18 + bob + Math.sin(aim) * 21;
    drawLaserSight(ctx, ox, oy, aim, en.aiTimer, now, '244, 63, 94');
  }

  const fur = fc(flash, '#f59e0b');
  const furHi = fc(flash, '#fef3c7');
  const blazer = fc(flash, '#1e3a8a');
  const cap = fc(flash, '#1e293b');
  const gold = fc(flash, '#facc15');

  // Curling cat tail behind blazer
  rect(ctx, mx(x, f, -13, 7), y - 11 + bob, 7, 3, fur);
  bevelRect(ctx, mx(x, f, -15, 4), y - 18 + bob + tailSway, 4, 8, fur, INK);
  rect(ctx, mx(x, f, -14, 2), y - 17 + bob + tailSway, 2, 3, furHi);

  // School trousers & loafers
  bevelRect(ctx, x - 5, y - 9 + (legA > 0 ? -1 : 0), 4, 9, '#334155', INK);
  bevelRect(ctx, x + 1, y - 9 + (legB > 0 ? -1 : 0), 4, 9, '#334155', INK);

  // Academy blazer + white shirt + crisp crimson tie
  bevelRect(ctx, x - 7, y - 21 + bob, 14, 13, blazer, INK);
  rect(ctx, x - 2, y - 20 + bob, 4, 9, '#f8fafc');
  rect(ctx, x - 1, y - 19 + bob, 2, 7, '#ef4444');
  rect(ctx, x - 6, y - 12 + bob, 12, 2, '#1e293b');

  // Cat head + pointy cat ears
  const hy = y - 31 + bob;
  bevelRect(ctx, mx(x, f, -6, 4), hy - 5, 4, 6, fur, INK);
  rect(ctx, mx(x, f, -5, 2), hy - 3, 2, 3, '#fda4af');
  bevelRect(ctx, mx(x, f, 2, 4), hy - 5, 4, 6, fur, INK);
  rect(ctx, mx(x, f, 3, 2), hy - 3, 2, 3, '#fda4af');

  bevelRect(ctx, x - 6, hy, 12, 11, fur, INK);
  rect(ctx, mx(x, f, -1, 7), hy + 6, 7, 4, furHi);
  // Whisker pixels
  rect(ctx, mx(x, f, -8, 2), hy + 7, 2, 1, INK);
  rect(ctx, mx(x, f, 6, 2), hy + 7, 2, 1, INK);

  // Student cap with visor brim & golden emblem
  bevelRect(ctx, x - 7, hy - 4, 14, 5, cap, INK);
  rect(ctx, mx(x, f, 2, 8), hy - 1, 8, 2, cap);
  rect(ctx, mx(x, f, 1, 3), hy - 3, 3, 2, gold);

  // Round scholar spectacles with lens glint!
  const glCol = isTel ? '#f43f5e' : '#e0f2fe';
  rect(ctx, mx(x, f, -4, 5), hy + 3, 5, 4, INK);
  rect(ctx, mx(x, f, 2, 5), hy + 3, 5, 4, INK);
  rect(ctx, mx(x, f, 1, 1), hy + 4, 1, 1, INK);
  rect(ctx, mx(x, f, -3, 3), hy + 4, 3, 2, glCol);
  rect(ctx, mx(x, f, 3, 3), hy + 4, 3, 2, glCol);
  rect(ctx, mx(x, f, -3, 1), hy + 4, 1, 1, '#ffffff');
  rect(ctx, mx(x, f, 3, 1), hy + 4, 1, 1, '#ffffff');

  // Sleek Chalk-Rail Sniper Rifle (rotates to aimAngle!)
  ctx.save();
  try {
    ctx.translate(x, y - 18 + bob);
    ctx.rotate(aim);
    // Wooden stock + dark receiver
    bevelRect(ctx, -6, -2, 10, 5, '#78350f', INK);
    bevelRect(ctx, 2, -3, 12, 5, '#334155', INK);
    // Long sleek white chalk rail barrel
    bevelRect(ctx, 11, -2, 12, 3, '#e2e8f0', INK);
    rect(ctx, 13, -1, 9, 1, '#ffffff');
    // Sniper scope on top
    bevelRect(ctx, 4, -6, 9, 3, '#475569', INK);
    rect(ctx, 11, -5, 2, 2, isTel ? '#f43f5e' : '#38bdf8');
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 10. MORTAR TURTLE: Armored battle-tortoise + twin brass artillery cannons
// ============================================================================
function drawMortarTurtle(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const step = Math.floor(now / 150) % 4;
  const legA = step === 1 ? -1 : step === 3 ? 1 : 0;
  const headPull = isTel ? -3 : 0;
  const recoil = isAtk ? 2 : 0;

  const skin = fc(flash, '#16a34a');
  const skinHi = fc(flash, '#4ade80');
  const shell = fc(flash, '#365314');
  const shellHi = fc(flash, '#65a30d');
  const brass = fc(flash, '#d97706');
  const brassHi = fc(flash, '#fde047');

  // Twin Brass Artillery Cannons mounted on top of domed shell!
  const cannonAngle = f === 1 ? -0.92 : Math.PI + 0.92;
  for (let idx = 0; idx < 2; idx++) {
    const cx = x + (idx === 0 ? -4 : 4) * f;
    const cy = y - 21 + recoil;
    ctx.save();
    try {
      ctx.translate(cx, cy);
      ctx.rotate(cannonAngle + (idx === 0 ? -0.14 : 0.14) * f);
      bevelRect(ctx, -2, -4, 15, 7, brass, INK);
      rect(ctx, 2, -3, 10, 2, brassHi);
      bevelRect(ctx, 10, -5, 5, 9, fc(flash, '#b45309'), INK);
      if (isTel) {
        const glow = Math.floor(now / 55) % 2 === 0 ? '#fef08a' : '#f97316';
        rect(ctx, 14, -3, 4, 5, glow);
      }
    } finally {
      ctx.restore();
    }
  }

  // Stout scaly tortoise legs + iron toe claws
  bevelRect(ctx, x - 13, y - 7 + legA, 7, 7, skin, INK);
  bevelRect(ctx, x + 6, y - 7 - legA, 7, 7, skin, INK);
  rect(ctx, x - 14, y - 2, 3, 2, '#e2e8f0');
  rect(ctx, x + 11, y - 2, 3, 2, '#e2e8f0');

  // Determined armored turtle head peeking forward
  const hx = mx(x, f, 10 + headPull, 10);
  bevelRect(ctx, hx, y - 14, 10, 9, skin, INK);
  rect(ctx, mx(x, f, 11 + headPull, 7), y - 13, 7, 3, skinHi);
  // Angry brow + yellow eye
  rect(ctx, mx(x, f, 14 + headPull, 4), y - 12, 4, 2, INK);
  rect(ctx, mx(x, f, 15 + headPull, 3), y - 10, 3, 2, isTel ? '#ef4444' : '#fde047');

  // Massive domed spiked carapace shell
  bevelRect(ctx, x - 15, y - 17, 30, 12, shell, INK);
  bevelRect(ctx, x - 12, y - 23, 24, 9, shell, INK);
  // Hex plate highlights & brass lower armor rim
  rect(ctx, x - 9, y - 21, 7, 4, shellHi);
  rect(ctx, x + 1, y - 21, 7, 4, shellHi);
  rect(ctx, x - 11, y - 15, 9, 4, shellHi);
  rect(ctx, x + 2, y - 15, 9, 4, shellHi);
  rect(ctx, x - 15, y - 8, 30, 3, brass);
  // Steel spikes on shell rim
  bevelRect(ctx, x - 17, y - 15, 4, 4, '#cbd5e1', INK);
  bevelRect(ctx, x + 13, y - 15, 4, 4, '#cbd5e1', INK);
  bevelRect(ctx, x - 2, y - 26, 4, 4, '#e2e8f0', INK);

  // Telegraph: rising hot ember sparks & glowing charge ring above twin mortars!
  if (isTel) {
    const spY = y - 34 - (Math.floor(now / 60) % 4) * 2;
    drawGlintStar(ctx, x + f * 7, spY, 5, '#f97316');
    rect(ctx, x + f * 3, spY - 4, 2, 2, '#fef08a');
    rect(ctx, x + f * 11, spY - 2, 2, 2, '#ef4444');
  }
}

// ============================================================================
// 11. FLAMETHROWER IMP: Winged horned crimson fire-imp + brass flamethrower
// ============================================================================
function drawFlamethrowerImp(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const hover = Math.round(Math.sin(now * 0.01 + x * 0.04) * 3);
  const wingFlap = Math.round(Math.sin(now * (isTel ? 0.035 : 0.018)) * 5);
  const cy = y - 15 + hover;

  const skin = fc(flash, '#dc2626');
  const skinHi = fc(flash, '#f87171');
  const wing = fc(flash, '#7f1d1d');
  const brass = fc(flash, '#d97706');
  const flameA = Math.floor(now / 60) % 2 === 0 ? '#f97316' : '#ef4444';
  const flameB = '#fef08a';

  // Jagged flapping bat wings!
  bevelRect(ctx, x - 18, cy - 11 + wingFlap, 11, 8, wing, INK);
  rect(ctx, x - 16, cy - 9 + wingFlap, 7, 2, '#f97316');
  rect(ctx, x - 19, cy - 4 + wingFlap, 4, 4, wing);
  bevelRect(ctx, x + 7, cy - 11 + wingFlap, 11, 8, wing, INK);
  rect(ctx, x + 9, cy - 9 + wingFlap, 7, 2, '#f97316');
  rect(ctx, x + 15, cy - 4 + wingFlap, 4, 4, wing);

  // Blazing spade tail flicking behind
  const tailWag = Math.round(Math.sin(now * 0.016) * 3);
  rect(ctx, mx(x, f, -14, 8), cy + 3, 8, 2, skin);
  rect(ctx, mx(x, f, -18, 5), cy + tailWag, 5, 5, flameA);
  rect(ctx, mx(x, f, -17, 3), cy + 1 + tailWag, 3, 3, flameB);

  // Brass fuel tank strapped to back
  bevelRect(ctx, mx(x, f, -10, 6), cy - 6, 6, 11, isTel ? '#f97316' : brass, INK);
  rect(ctx, mx(x, f, -9, 4), cy - 4, 4, 3, '#fde047');

  // Imp legs dangling in flight
  rect(ctx, x - 4, cy + 5, 3, 6, skin);
  rect(ctx, x + 1, cy + 5, 3, 6, skin);

  // Torso & clawed chest
  bevelRect(ctx, x - 6, cy - 5, 12, 11, skin, INK);
  rect(ctx, x - 4, cy - 3, 8, 3, skinHi);

  // Horned mischievous crimson imp head
  const hy = cy - 15;
  bevelRect(ctx, x - 7, hy - 5, 4, 6, '#1e293b', INK);
  rect(ctx, x - 9, hy - 6, 3, 3, '#475569');
  bevelRect(ctx, x + 3, hy - 5, 4, 6, '#1e293b', INK);
  rect(ctx, x + 6, hy - 6, 3, 3, '#475569');

  bevelRect(ctx, x - 6, hy, 12, 10, skin, INK);
  // Glowing yellow imp eyes & sharp grin
  rect(ctx, mx(x, f, -3, 3), hy + 3, 3, 2, '#fde047');
  rect(ctx, mx(x, f, 2, 3), hy + 3, 3, 2, '#fde047');
  rect(ctx, mx(x, f, -2, 6), hy + 7, 6, 2, '#fef08a');

  // Brass flamethrower nozzle spitting sparks!
  const aim = en.aimAngle ?? (f === 1 ? 0.08 : Math.PI - 0.08);
  ctx.save();
  try {
    ctx.translate(x, cy);
    ctx.rotate(aim);
    bevelRect(ctx, 2, -3, 14, 6, brass, INK);
    rect(ctx, 5, -2, 9, 2, '#fde047');
    bevelRect(ctx, 14, -4, 4, 8, '#334155', INK);

    // Pilot flame / roaring telegraph fire cone!
    if (isTel || isAtk) {
      const fLen = isTel ? 13 + (Math.floor(now / 50) % 4) * 3 : 16;
      ctx.fillStyle = 'rgba(249, 115, 22, 0.88)';
      ctx.beginPath();
      ctx.moveTo(18, -3);
      ctx.lineTo(18 + fLen, -7);
      ctx.lineTo(18 + fLen + 3, 0);
      ctx.lineTo(18 + fLen, 7);
      ctx.lineTo(18, 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(18, -1.5);
      ctx.lineTo(18 + fLen * 0.65, -3.5);
      ctx.lineTo(18 + fLen * 0.65, 3.5);
      ctx.lineTo(18, 1.5);
      ctx.closePath();
      ctx.fill();
    } else {
      // Small flickering sparks
      rect(ctx, 19, -2, 3, 4, flameA);
      rect(ctx, 21, -1, 2, 2, flameB);
    }
  } finally {
    ctx.restore();
  }

  if (isTel) {
    drawGlintStar(ctx, x + Math.cos(aim) * 18, cy + Math.sin(aim) * 18, 5, '#ff2e55');
  }
}

// ============================================================================
// 12. LASER TURRET: Hovering sci-fi plasma drone, rotating ring & lock laser
// ============================================================================
function drawLaserTurret(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const hover = Math.round(Math.sin(now * 0.007 + x * 0.03) * 3);
  const cy = y - 16 + hover;
  const aim = en.aimAngle ?? (f === 1 ? 0 : Math.PI);

  // Pulsing crimson lock-on laser line when telegraphing!
  if (isTel) {
    const ox = x + Math.cos(aim) * 14;
    const oy = cy + Math.sin(aim) * 14;
    drawLaserSight(ctx, ox, oy, aim, en.aiTimer, now, '239, 68, 68');
  }

  const hull = fc(flash, '#334155');
  const hullHi = fc(flash, '#e2e8f0');
  const ringCol = isTel ? '#f43f5e' : '#22d3ee';
  const rot = now * (isTel ? 0.012 : 0.004);

  // Glowing rotating outer plasma ring + 4 orbital stabilizers
  ctx.save();
  try {
    ctx.translate(x, cy);
    ctx.rotate(rot);
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = isTel ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const px = Math.cos(a) * 14;
      const py = Math.sin(a) * 14;
      bevelRect(ctx, px - 2.5, py - 2.5, 5, 5, hullHi, INK);
      rect(ctx, px - 1, py - 1, 2, 2, ringCol);
    }
  } finally {
    ctx.restore();
  }

  // Octagonal / triangular sci-fi armored chassis
  ctx.save();
  try {
    ctx.translate(x, cy);
    ctx.fillStyle = INK;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const r = 11.5;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = hull;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const r = 9.5;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } finally {
    ctx.restore();
  }

  // Armor bevel plates top & bottom
  rect(ctx, x - 5, cy - 8, 10, 2, hullHi);
  rect(ctx, x - 4, cy + 6, 8, 2, '#1e293b');

  // Aiming plasma lens iris barrel
  const lx = x + Math.cos(aim) * 4;
  const ly = cy + Math.sin(aim) * 4;
  ctx.save();
  try {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(lx, ly, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isAtk ? '#ffffff' : isTel ? '#ef4444' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(lx, ly, isTel ? 4.2 : 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx - 1, ly - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 13. BOOMERANG FOX: Hooded ninja fox, tall ears, red scarf & spinning shuriken
// ============================================================================
function drawBoomerangFox(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const step = Math.floor(now / 100) % 4;
  const legA = step === 1 ? -2 : step === 3 ? 2 : 0;
  const legB = -legA;
  const bob = Math.abs(en.vx) > 0.2 ? (step % 2 === 0 ? -1 : 0) : 0;
  const scarfWave = Math.round(Math.sin(now * 0.015) * 3);
  const tailWag = Math.round(Math.sin(now * 0.011) * 2);

  const fur = fc(flash, '#ea580c');
  const furHi = fc(flash, '#fb923c');
  const cream = fc(flash, '#fff7ed');
  const hood = fc(flash, '#1e1b4b');
  const suit = fc(flash, '#312e81');
  const scarf = fc(flash, '#dc2626');

  // Big fluffy white-tipped ninja fox tail!
  bevelRect(ctx, mx(x, f, -17, 11), y - 14 + bob + tailWag, 11, 7, fur, INK);
  rect(ctx, mx(x, f, -19, 5), y - 13 + bob + tailWag, 5, 5, cream);

  // Flowing crimson shinobi scarf trailing in the wind
  bevelRect(ctx, mx(x, f, -15, 10), y - 22 + bob + Math.round(scarfWave * 0.5), 10, 4, scarf, INK);
  rect(ctx, mx(x, f, -20, 7), y - 21 + bob + scarfWave, 7, 3, '#ef4444');

  // Agile ninja legs & wrapped sandals
  bevelRect(ctx, x - 5, y - 9 + (legA > 0 ? -1 : 0), 4, 9, '#1e293b', INK);
  bevelRect(ctx, x + 1, y - 9 + (legB > 0 ? -1 : 0), 4, 9, '#1e293b', INK);
  rect(ctx, x - 5, y - 4, 4, 2, cream);
  rect(ctx, x + 1, y - 4, 4, 2, cream);

  // Indigo ninja gi + crimson scarf collar
  bevelRect(ctx, x - 6, y - 21 + bob, 12, 13, suit, INK);
  rect(ctx, x - 6, y - 13 + bob, 12, 2, scarf);
  rect(ctx, x - 6, y - 22 + bob, 12, 3, scarf);

  // Tall pointy fox ears poking out of ninja hood!
  const hy = y - 32 + bob;
  bevelRect(ctx, mx(x, f, -6, 4), hy - 8, 4, 9, fur, INK);
  rect(ctx, mx(x, f, -5, 2), hy - 6, 2, 5, cream);
  rect(ctx, mx(x, f, -6, 4), hy - 8, 4, 2, INK);
  bevelRect(ctx, mx(x, f, 2, 4), hy - 8, 4, 9, fur, INK);
  rect(ctx, mx(x, f, 3, 2), hy - 6, 2, 5, cream);
  rect(ctx, mx(x, f, 2, 4), hy - 8, 4, 2, INK);

  // Hooded fox head + expressive amber ninja eyes + fox snout
  bevelRect(ctx, x - 7, hy, 14, 11, hood, INK);
  rect(ctx, mx(x, f, -4, 9), hy + 3, 9, 6, fur);
  rect(ctx, mx(x, f, 1, 5), hy + 6, 5, 3, cream);
  rect(ctx, mx(x, f, 4, 2), hy + 6, 2, 2, INK);
  rect(ctx, mx(x, f, -1, 3), hy + 4, 3, 2, isTel ? '#ffffff' : '#fde047');
  rect(ctx, mx(x, f, 3, 2), hy + 4, 2, 2, isTel ? '#ffffff' : '#fde047');
  rect(ctx, x - 5, hy + 1, 10, 2, furHi);

  // Spinning Silver 4-Blade Shuriken in paw!
  const shX = isTel ? x - f * 9 : isAtk ? x + f * 14 : x + f * 10;
  const shY = isTel ? y - 23 + bob : y - 16 + bob;
  const shSpin = now * (isTel ? 0.036 : 0.015) * f;

  ctx.save();
  try {
    ctx.translate(shX, shY);
    if (isTel) {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.rotate(shSpin);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(8, -1);
      ctx.lineTo(5, 3);
      ctx.lineTo(0, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(1, -1);
      ctx.lineTo(6.5, -0.5);
      ctx.lineTo(4, 1.8);
      ctx.lineTo(1, 1);
      ctx.closePath();
      ctx.fill();
    }
    rect(ctx, -2, -2, 4, 4, INK);
    rect(ctx, -1, -1, 2, 2, isTel ? '#f43f5e' : '#38bdf8');
  } finally {
    ctx.restore();
  }

  if (isTel) {
    drawGlintStar(ctx, shX, shY, 5, '#e0f2fe');
  }
}

// ============================================================================
// 14. SPIRAL WEAVER: Robed nocturnal owl-sorcerer, starry cloak & 6-orb ring
// ============================================================================
function drawSpiralWeaver(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  _f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isCast = en.aiState === 'orbCast' || en.aiState === 'attack';
  const hover = Math.round(Math.sin(now * 0.007 + x * 0.03) * 3);
  const cy = y - 19 + hover;
  const ringRot = now * (isTel ? 0.008 : 0.0028);

  // Rotating 6-orb arcane ring + Telegraph rotating arcane hex halo behind back!
  ctx.save();
  try {
    ctx.translate(x, cy - 2);
    ctx.rotate(ringRot);
    const orbR = isTel ? 19 : isCast ? 18 : 15;

    // Telegraph: unmistakable rotating arcane hexagram halo!
    if (isTel) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * orbR;
        const py = Math.sin(a) * orbR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      // Inner counter-rotated hex triangle lines
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const b = ((i + 2) * Math.PI) / 3;
        ctx.moveTo(Math.cos(a) * orbR, Math.sin(a) * orbR);
        ctx.lineTo(Math.cos(b) * orbR, Math.sin(b) * orbR);
      }
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, orbR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6 orbiting arcane orbs
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const ox = Math.cos(a) * orbR;
      const oy = Math.sin(a) * orbR;
      bevelRect(ctx, ox - 2.5, oy - 2.5, 5, 5, isTel ? '#ffffff' : SPIRAL_ORB_COLS[i], INK);
      rect(ctx, ox - 1, oy - 1, 2, 2, isTel ? '#fde047' : '#ffffff');
    }
  } finally {
    ctx.restore();
  }

  const cloak = fc(flash, '#1e1b4b');
  const cloakMid = fc(flash, '#312e81');
  const gold = fc(flash, '#facc15');
  const face = fc(flash, '#f8fafc');

  // Wide outstretched starry cloak wings!
  const spread = isTel || isCast ? 3 : 0;
  bevelRect(ctx, x - 16 - spread, cy - 5, 32 + spread * 2, 16, cloak, INK);
  bevelRect(ctx, x - 10, cy - 3, 20, 19, cloakMid, INK);
  // Starry dots & golden crescent hem
  rect(ctx, x - 13 - spread, cy + 8, 26 + spread * 2, 2, gold);
  rect(ctx, x - 12, cy, 2, 2, '#fde047');
  rect(ctx, x + 10, cy + 2, 2, 2, '#38bdf8');
  rect(ctx, x - 7, cy + 5, 2, 2, '#e879f9');
  rect(ctx, x + 6, cy - 1, 2, 2, '#fde047');
  // Floating jagged robe hem
  rect(ctx, x - 9, cy + 15, 4, 4, cloak);
  rect(ctx, x - 2, cy + 16, 4, 4, cloak);
  rect(ctx, x + 5, cy + 15, 4, 4, cloak);

  // Nocturnal Owl-Sorcerer hood + ear tufts + owl facial disc!
  const hy = cy - 16;
  bevelRect(ctx, x - 9, hy - 4, 4, 6, cloakMid, INK);
  bevelRect(ctx, x + 5, hy - 4, 4, 6, cloakMid, INK);
  bevelRect(ctx, x - 8, hy, 16, 13, cloak, INK);
  bevelRect(ctx, x - 6, hy + 2, 12, 9, face, INK);
  // Golden owl beak + large expressive luminous owl eyes
  rect(ctx, x - 1, hy + 6, 2, 3, '#f59e0b');
  rect(ctx, x - 5, hy + 4, 3, 3, INK);
  rect(ctx, x + 2, hy + 4, 3, 3, INK);
  rect(ctx, x - 4, hy + 4, 2, 2, isTel ? '#ffffff' : '#fde047');
  rect(ctx, x + 2, hy + 4, 2, 2, isTel ? '#ffffff' : '#fde047');

  if (isTel || isCast) {
    drawGlintStar(ctx, x, hy - 3, 5, '#ff2e55');
  }
}

// ============================================================================
// 15. FROST WISP: Translucent crystalline ice spirit + orbiting frost shards
// ============================================================================
function drawFrostWisp(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const hover = Math.round(Math.sin(now * 0.008 + x * 0.05) * 3);
  const cy = y - 16 + hover;
  const orbitRot = now * (isTel ? 0.009 : 0.0038);

  const iceBase = fc(flash, '#38bdf8');
  const iceHi = fc(flash, '#e0f2fe');
  const iceDeep = fc(flash, '#0284c7');

  // Translucent cyan aura & telegraph 8-way snowflake diamond lattice
  ctx.save();
  try {
    ctx.fillStyle = isTel ? 'rgba(186, 230, 253, 0.38)' : 'rgba(56, 189, 248, 0.22)';
    ctx.beginPath();
    ctx.arc(x, cy, isTel ? 19 : 14, 0, Math.PI * 2);
    ctx.fill();
    if (isTel) {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + orbitRot;
        ctx.moveTo(x + Math.cos(a) * 9, cy + Math.sin(a) * 9);
        ctx.lineTo(x + Math.cos(a) * 19, cy + Math.sin(a) * 19);
      }
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }

  // Trailing icicle wisps below crystal body
  const wispShift = Math.round(Math.sin(now * 0.015) * 2);
  rect(ctx, x - 5, cy + 7, 2, 6 + wispShift, iceBase);
  rect(ctx, x - 1, cy + 8, 2, 8 - wispShift, iceHi);
  rect(ctx, x + 3, cy + 7, 2, 5 + wispShift, iceBase);

  // Translucent crystalline diamond body
  ctx.save();
  try {
    ctx.globalAlpha = flash ? 1 : 0.9;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(x, cy - 13);
    ctx.lineTo(x + 11, cy);
    ctx.lineTo(x, cy + 11);
    ctx.lineTo(x - 11, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = iceBase;
    ctx.beginPath();
    ctx.moveTo(x, cy - 11);
    ctx.lineTo(x + 9, cy);
    ctx.lineTo(x, cy + 9);
    ctx.lineTo(x - 9, cy);
    ctx.closePath();
    ctx.fill();

    // Crystalline facet highlight & shadow
    ctx.fillStyle = iceHi;
    ctx.beginPath();
    ctx.moveTo(x, cy - 10);
    ctx.lineTo(x - 7, cy - 1);
    ctx.lineTo(x, cy - 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = iceDeep;
    ctx.beginPath();
    ctx.moveTo(x, cy + 9);
    ctx.lineTo(x + 8, cy);
    ctx.lineTo(x, cy + 2);
    ctx.closePath();
    ctx.fill();
  } finally {
    ctx.restore();
  }

  // Expressive glowing cyan-white spirit eyes
  rect(ctx, x + f * 1 - 4, cy - 2, 3, 3, INK);
  rect(ctx, x + f * 1 + 2, cy - 2, 3, 3, INK);
  rect(ctx, x + f * 1 - 3, cy - 1, 2, 2, isTel ? '#ffffff' : '#67e8f9');
  rect(ctx, x + f * 1 + 2, cy - 1, 2, 2, isTel ? '#ffffff' : '#67e8f9');

  // 4 Orbiting Frost Crystal Shards
  const shardR = isTel ? 17 : 13;
  for (let i = 0; i < 4; i++) {
    const a = orbitRot + (i * Math.PI) / 2;
    const sx = Math.round(x + Math.cos(a) * shardR);
    const sy = Math.round(cy + Math.sin(a) * (shardR * 0.72));
    bevelRect(ctx, sx - 2, sy - 3, 4, 6, i % 2 === 0 ? iceHi : iceBase, INK);
    rect(ctx, sx - 1, sy - 2, 1, 2, '#ffffff');
  }

  if (isTel) {
    drawGlintStar(ctx, x, cy - 11, 5, '#ff2e55');
  }
}

// ============================================================================
// 16. THUNDER HAWK: Golden-winged storm falcon, flapping lightning wings & crest
// ============================================================================
function drawThunderHawk(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const flap = isTel ? -5 : isAtk ? 3 : Math.round(Math.sin(now * 0.016) * 6);
  const cy = y - 16 + Math.round(Math.sin(now * 0.01) * 2);

  const gold = fc(flash, '#f59e0b');
  const goldHi = fc(flash, '#fde047');
  const slate = fc(flash, '#1e293b');
  const bolt = fc(flash, '#38bdf8');

  // Wide flapping golden storm wings with lightning-tipped pinions!
  bevelRect(ctx, x - 21, cy - 8 + flap, 15, 8, gold, INK);
  rect(ctx, x - 19, cy - 6 + flap, 11, 3, goldHi);
  // Left lightning feather tips
  rect(ctx, x - 23, cy - 5 + flap, 4, 3, bolt);
  rect(ctx, x - 21, cy - 1 + flap, 5, 3, '#e0f2fe');

  bevelRect(ctx, x + 6, cy - 8 + flap, 15, 8, gold, INK);
  rect(ctx, x + 8, cy - 6 + flap, 11, 3, goldHi);
  // Right lightning feather tips
  rect(ctx, x + 19, cy - 5 + flap, 4, 3, bolt);
  rect(ctx, x + 16, cy - 1 + flap, 5, 3, '#e0f2fe');

  // Fanning tail feathers behind body
  bevelRect(ctx, mx(x, f, -12, 8), cy + 1, 8, 5, slate, INK);
  rect(ctx, mx(x, f, -14, 4), cy + 2, 4, 2, gold);

  // Sharp golden talons tucked underneath
  rect(ctx, x - 4, cy + 6, 3, 4, goldHi);
  rect(ctx, x + 1, cy + 6, 3, 4, goldHi);

  // Sleek feathered storm-falcon chest
  bevelRect(ctx, x - 7, cy - 6, 14, 13, slate, INK);
  rect(ctx, x - 4, cy - 4, 8, 8, gold);
  rect(ctx, x - 2, cy - 3, 4, 5, goldHi);

  // Fierce falcon head + crackling lightning crest + hooked golden beak
  const hy = cy - 14;
  bevelRect(ctx, x - 6, hy, 12, 9, slate, INK);
  // Crackling golden-cyan storm crest plumes
  rect(ctx, mx(x, f, -7, 6), hy - 4, 6, 4, goldHi);
  rect(ctx, mx(x, f, -10, 5), hy - 6, 5, 3, bolt);
  // Hooked golden beak
  bevelRect(ctx, mx(x, f, 5, 6), hy + 3, 6, 4, goldHi, INK);
  rect(ctx, mx(x, f, 9, 2), hy + 6, 2, 2, gold);
  // Fierce electric eyes
  rect(ctx, mx(x, f, 1, 4), hy + 2, 4, 2, isTel ? '#ffffff' : '#38bdf8');
  rect(ctx, mx(x, f, 2, 2), hy + 2, 2, 1, '#fef08a');

  // Telegraph: crackling lightning arcs across wings & downward thunder warning!
  if (isTel) {
    drawLightningArc(ctx, x - 20, cy - 4 + flap, x + 20, cy - 4 + flap, now * 0.05, '#fef08a');
    drawLightningArc(ctx, x, cy + 8, x + Math.sin(now * 0.04) * 6, cy + 24, now * 0.06, '#38bdf8');
    drawGlintStar(ctx, x, cy - 16, 5, '#fef08a');
  }
}

// ============================================================================
// 17. ACID PUFFER: Spiky deep-sea pufferfish -> inflates 1.42x on telegraph!
// ============================================================================
function drawAcidPuffer(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const hover = Math.round(Math.sin(now * 0.008 + x * 0.04) * 3);
  const cy = y - 15 + hover;
  const scale = isTel
    ? 1.42 + Math.sin(now * 0.032) * 0.06
    : isAtk
    ? 1.18
    : 1.0 + Math.sin(now * 0.006) * 0.04;

  const backCol = fc(flash, '#0f766e');
  const bellyCol = fc(flash, isTel && Math.floor(now / 65) % 2 === 0 ? '#d9f99d' : '#84cc16');
  const spineCol = fc(flash, isTel ? '#bef264' : '#2dd4bf');

  // Telegraph pulsing toxic warning glow ring
  if (isTel) {
    const p = 0.65 + 0.35 * Math.sin(now * 0.03);
    ctx.save();
    try {
      ctx.fillStyle = `rgba(163, 230, 53, ${(0.28 * p).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, cy, 22 * p, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(217, 249, 157, ${(0.92 * p).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, cy, 20, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  ctx.save();
  try {
    ctx.translate(x, cy);
    ctx.scale(scale, scale);

    // 8 Radial Toxic Spines!
    const spineLen = isTel ? 15.5 : 13;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.2;
      ctx.save();
      try {
        ctx.rotate(a);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.moveTo(8, -2.5);
        ctx.lineTo(spineLen + 1.5, 0);
        ctx.lineTo(8, 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = spineCol;
        ctx.beginPath();
        ctx.moveTo(8.5, -1.4);
        ctx.lineTo(spineLen, 0);
        ctx.lineTo(8.5, 1.4);
        ctx.closePath();
        ctx.fill();
      } finally {
        ctx.restore();
      }
    }

    // Fluttering tiny side fins & tail fin
    const finFlap = Math.round(Math.sin(now * 0.025) * 2);
    bevelRect(ctx, f === 1 ? -13 : 9, -2 + finFlap, 4, 5, '#14b8a6', INK);

    // Plump round pufferfish body (teal top + glowing toxic green belly)
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = backCol;
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Glowing toxic lime-green belly hemisphere
    ctx.fillStyle = bellyCol;
    ctx.beginPath();
    ctx.arc(0, 2, 8.2, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.fill();

    // Specular highlight & toxic spots
    rect(ctx, -5, -7, 4, 2, '#5eead4');
    rect(ctx, -3, 4, 3, 2, '#ecfccb');
    rect(ctx, 2, 5, 2, 2, '#ecfccb');

    // Expressive wide puffer eyes + pouty mouth
    const ex = f * 3;
    rect(ctx, ex - 4, -4, 4, 4, '#ffffff');
    rect(ctx, ex + 2, -4, 4, 4, '#ffffff');
    rect(ctx, ex - 2 + (f === 1 ? 0 : -1), -3, 2, 2, isTel ? '#ef4444' : INK);
    rect(ctx, ex + 3 + (f === 1 ? 0 : -1), -3, 2, 2, isTel ? '#ef4444' : INK);
    rect(ctx, ex, 1, 3, 2, '#042f2e');
  } finally {
    ctx.restore();
  }

  if (isTel) {
    drawGlintStar(ctx, x, cy - 16, 5, '#ff2e55');
  }
}

// ============================================================================
// 18. NECRO ACOLYTE: Hooded phantom mage, skull staff & orbiting soul embers
// ============================================================================
function drawNecroAcolyte(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isCast = en.aiState === 'orbCast' || en.aiState === 'attack';
  const hover = Math.round(Math.sin(now * 0.007 + x * 0.04) * 3);
  const cy = y - 18 + hover;

  const robe = fc(flash, '#3b0764');
  const robeDark = fc(flash, '#1e1b4b');
  const trim = fc(flash, '#a855f7');
  const soul = isTel ? '#ffffff' : '#4ade80';

  // Ghostly purple rune ring underneath hovering robes during telegraph
  if (isTel) {
    const p = 0.6 + 0.4 * Math.sin(now * 0.028);
    ctx.save();
    try {
      ctx.strokeStyle = `rgba(74, 222, 128, ${p.toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(x, y - 3, 15 + p * 3, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } finally {
      ctx.restore();
    }
  }

  // Wispy floating tattered shadow robes
  const wisp = Math.round(Math.sin(now * 0.014) * 2);
  bevelRect(ctx, x - 9, cy - 4, 18, 17, robe, INK);
  rect(ctx, x - 8, cy + 12, 4, 5 + wisp, robeDark);
  rect(ctx, x - 2, cy + 13, 4, 6 - wisp, robe);
  rect(ctx, x + 4, cy + 12, 4, 5 + wisp, robeDark);
  // Violet occult stole & bone collar
  rect(ctx, x - 2, cy - 3, 4, 15, trim);
  rect(ctx, x - 7, cy - 5, 14, 3, fc(flash, '#cbd5e1'));

  // Deep pointed phantom hood & glowing ghostly eyes inside shadow
  const hy = cy - 17;
  bevelRect(ctx, x - 8, hy, 16, 13, robeDark, INK);
  bevelRect(ctx, x - 5, hy - 4, 10, 5, robe, INK);
  rect(ctx, x - 5, hy + 3, 10, 7, '#020617');
  rect(ctx, mx(x, f, -3, 3), hy + 5, 3, 2, soul);
  rect(ctx, mx(x, f, 2, 3), hy + 5, 3, 2, soul);

  // Glowing Skull Staff held in front!
  const stX = x + f * 12;
  const stLift = isTel || isCast ? -5 : 0;
  rect(ctx, stX - 1, cy - 15 + stLift, 3, 30, '#451a03');
  rect(ctx, stX, cy - 15 + stLift, 1, 28, '#78350f');
  // Skull topper
  const skY = cy - 22 + stLift;
  bevelRect(ctx, stX - 4, skY, 9, 8, fc(flash, '#f8fafc'), INK);
  rect(ctx, stX - 2, skY + 3, 2, 2, isTel ? '#f43f5e' : '#4ade80');
  rect(ctx, stX + 1, skY + 3, 2, 2, isTel ? '#f43f5e' : '#4ade80');
  rect(ctx, stX - 2, skY + 7, 5, 2, '#cbd5e1');

  // 3 Orbiting Soul Embers swirling around skull staff!
  const orbSpeed = isTel ? 0.014 : 0.005;
  const orbRad = isTel ? 11 : 8;
  for (let i = 0; i < 3; i++) {
    const a = now * orbSpeed + (i * Math.PI * 2) / 3;
    const ex = Math.round(stX + Math.cos(a) * orbRad);
    const ey = Math.round(skY + 3 + Math.sin(a) * (orbRad * 0.65));
    rect(ctx, ex - 2, ey - 2, 4, 4, i % 2 === 0 ? '#4ade80' : '#c084fc');
    rect(ctx, ex - 1, ey - 1, 2, 2, '#ffffff');
  }

  if (isTel) {
    drawGlintStar(ctx, stX, skY + 2, 5, '#ff2e55');
  }
}

// ============================================================================
// 19. MAGMA ELEMENTAL: Jagged obsidian rock golem, molten cracks & ember crown
// ============================================================================
function drawMagmaElemental(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  _f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const shake = isTel ? Math.round(Math.sin(now * 0.05) * 1.5) : 0;
  const bob = isTel ? -3 : Math.round(Math.sin(now * 0.006) * 2);
  const step = Math.floor(now / 140) % 4;
  const legA = step === 1 ? -1 : step === 3 ? 1 : 0;

  const rock = fc(flash, '#292524');
  const rockHi = fc(flash, '#57534e');
  const lava = isTel && Math.floor(now / 55) % 2 === 0 ? '#ffffff' : fc(flash, '#f97316');
  const lavaCore = isTel ? '#fef08a' : '#facc15';

  // Molten ground fissure warning glow under feet during telegraph!
  if (isTel) {
    ctx.save();
    try {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.42)';
      ctx.beginPath();
      ctx.ellipse(x, y - 2, 24, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } finally {
      ctx.restore();
    }
    rect(ctx, x - 18, y - 3, 10, 2, '#fef08a');
    rect(ctx, x + 8, y - 3, 10, 2, '#fef08a');
  }

  // Heavy obsidian pillar legs
  bevelRect(ctx, x - 12 + shake, y - 12 + legA, 9, 12, rock, INK);
  rect(ctx, x - 9 + shake, y - 9 + legA, 2, 6, lava);
  bevelRect(ctx, x + 3 + shake, y - 12 - legA, 9, 12, rock, INK);
  rect(ctx, x + 7 + shake, y - 9 - legA, 2, 6, lava);

  // Jagged obsidian torso with glowing molten lava core fissures!
  bevelRect(ctx, x - 14 + shake, y - 33 + bob, 28, 22, rock, INK);
  rect(ctx, x - 12 + shake, y - 31 + bob, 8, 5, rockHi);
  // Glowing molten core & zigzagging lava cracks
  rect(ctx, x - 4 + shake, y - 26 + bob, 8, 8, lava);
  rect(ctx, x - 2 + shake, y - 24 + bob, 4, 4, lavaCore);
  rect(ctx, x - 11 + shake, y - 28 + bob, 7, 2, lava);
  rect(ctx, x + 4 + shake, y - 21 + bob, 8, 2, lava);
  rect(ctx, x - 8 + shake, y - 16 + bob, 6, 2, lava);
  rect(ctx, x - 1 + shake, y - 18 + bob, 2, 6, lavaCore);

  // Angular volcanic head + fierce molten eyes + rising ember crown!
  const hy = y - 41 + bob;
  bevelRect(ctx, x - 9 + shake, hy, 18, 10, rock, INK);
  rect(ctx, x - 6 + shake, hy + 4, 4, 3, lavaCore);
  rect(ctx, x + 2 + shake, hy + 4, 4, 3, lavaCore);
  // Rising flickering ember crown
  for (let i = 0; i < 4; i++) {
    const fl = ((Math.floor(now / 70) + i) % 3) * 2;
    const cx = x - 7 + i * 4 + shake;
    rect(ctx, cx, hy - 4 - fl, 3, 4 + fl, i % 2 === 0 ? '#f97316' : '#ef4444');
    rect(ctx, cx + 1, hy - 2 - fl, 1, 2 + fl, '#fef08a');
  }

  // Two floating magma boulder shoulders / fists!
  const fistY = isTel ? y - 44 + bob : isAtk ? y - 15 : y - 25 + bob + Math.round(Math.sin(now * 0.008) * 3);
  const orbit = Math.round(Math.sin(now * 0.007) * 2);
  bevelRect(ctx, x - 23 + orbit + shake, fistY, 9, 12, rock, INK);
  rect(ctx, x - 21 + orbit + shake, fistY + 3, 5, 3, lava);
  rect(ctx, x - 20 + orbit + shake, fistY + 4, 3, 2, lavaCore);

  bevelRect(ctx, x + 14 - orbit + shake, fistY, 9, 12, rock, INK);
  rect(ctx, x + 16 - orbit + shake, fistY + 3, 5, 3, lava);
  rect(ctx, x + 17 - orbit + shake, fistY + 4, 3, 2, lavaCore);

  if (isTel) {
    drawGlintStar(ctx, x - 18 + orbit + shake, fistY - 2, 4, '#ff2e55');
    drawGlintStar(ctx, x + 18 - orbit + shake, fistY - 2, 4, '#ff2e55');
  }
}

// ============================================================================
// 20. CYBER HACKER: Neon-visor cyber cat, hoverboard, holo-screens & glitches
// ============================================================================
function drawCyberHacker(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  x: number,
  y: number,
  f: -1 | 1,
  flash: boolean,
  now: number
): void {
  const isTel = en.aiState === 'telegraph';
  const isAtk = en.aiState === 'attack';
  const hover = Math.round(Math.sin(now * 0.009 + x * 0.04) * 3);
  const by = y - 6 + hover;
  const glitchJitter = isTel && Math.floor(now / 45) % 2 === 0 ? 2 : 0;

  const fur = fc(flash, '#334155');
  const hoodie = fc(flash, '#0f172a');
  const cyan = '#22d3ee';
  const magenta = '#e879f9';
  const neon = isTel ? '#f43f5e' : cyan;

  // Holographic Hoverboard + antigrav glow rings underneath!
  ctx.save();
  try {
    ctx.fillStyle = 'rgba(34, 211, 238, 0.34)';
    ctx.beginPath();
    ctx.ellipse(x, by + 4, 15, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
  bevelRect(ctx, x - 13, by - 2, 26, 5, '#1e293b', INK);
  rect(ctx, x - 11, by - 1, 22, 2, neon);
  rect(ctx, x - 8, by + 3, 5, 2, magenta);
  rect(ctx, x + 3, by + 3, 5, 2, magenta);

  // Curved neon-tipped cyber cat tail
  rect(ctx, mx(x, f, -12, 7), by - 9, 7, 2, fur);
  rect(ctx, mx(x, f, -14, 3), by - 15, 3, 7, fur);
  rect(ctx, mx(x, f, -14, 3), by - 16, 3, 2, cyan);

  // Tech sneakers & dark cyber hoodie torso
  bevelRect(ctx, x - 6, by - 8, 5, 6, '#1e293b', INK);
  bevelRect(ctx, x + 1, by - 8, 5, 6, '#1e293b', INK);
  rect(ctx, x - 6, by - 3, 5, 1, cyan);
  rect(ctx, x + 1, by - 3, 5, 1, cyan);

  bevelRect(ctx, x - 7 + glitchJitter, by - 19, 14, 12, hoodie, INK);
  rect(ctx, x - 5 + glitchJitter, by - 17, 10, 2, magenta);
  rect(ctx, x - 1 + glitchJitter, by - 15, 2, 7, cyan);

  // Pointy Cyber-Cat ears with glowing neon inner circuits
  const hy = by - 30;
  bevelRect(ctx, mx(x + glitchJitter, f, -6, 4), hy - 5, 4, 6, fur, INK);
  rect(ctx, mx(x + glitchJitter, f, -5, 2), hy - 3, 2, 3, cyan);
  bevelRect(ctx, mx(x + glitchJitter, f, 2, 4), hy - 5, 4, 6, fur, INK);
  rect(ctx, mx(x + glitchJitter, f, 3, 2), hy - 3, 2, 3, cyan);

  // Cyber cat head + glowing neon VR visor!
  bevelRect(ctx, x - 6 + glitchJitter, hy, 12, 11, fur, INK);
  // Wrap-around glowing neon visor with animated scan pixel
  bevelRect(ctx, mx(x + glitchJitter, f, -5, 11), hy + 3, 11, 5, isAtk ? '#ffffff' : neon, INK);
  const scan = Math.floor(now / 90) % 7;
  rect(ctx, mx(x + glitchJitter, f, -4 + scan, 2), hy + 4, 2, 3, '#ffffff');
  // Tiny cat smile under visor
  rect(ctx, mx(x + glitchJitter, f, 1, 3), hy + 9, 3, 1, '#94a3b8');

  // Floating translucent holographic `01` matrix screens flanking the cat!
  const scrBob = Math.round(Math.sin(now * 0.012) * 2);
  const drawHoloScreen = (sx: number, sy: number, phase: number) => {
    ctx.save();
    try {
      ctx.fillStyle = isTel ? 'rgba(244, 63, 94, 0.28)' : 'rgba(34, 211, 238, 0.24)';
      ctx.fillRect(sx, sy, 10, 11);
      ctx.fillStyle = isTel ? '#f43f5e' : cyan;
      ctx.fillRect(sx, sy, 10, 1);
      ctx.fillRect(sx, sy + 10, 10, 1);
      ctx.fillRect(sx, sy + 1, 1, 9);
      ctx.fillRect(sx + 9, sy + 1, 1, 9);
    } finally {
      ctx.restore();
    }
    // Crisp tiny pixel "0" and "1" matrix bits!
    const bitCol = isTel ? '#fda4af' : '#4ade80';
    const flip = (Math.floor(now / 180) + phase) % 2;
    // Left digit: 0 or 1
    if (flip === 0) {
      rect(ctx, sx + 2, sy + 2, 3, 4, bitCol);
      rect(ctx, sx + 3, sy + 3, 1, 2, '#0f172a');
      rect(ctx, sx + 7, sy + 2, 1, 4, '#ffffff');
    } else {
      rect(ctx, sx + 3, sy + 2, 1, 4, '#ffffff');
      rect(ctx, sx + 5, sy + 2, 3, 4, bitCol);
      rect(ctx, sx + 6, sy + 3, 1, 2, '#0f172a');
    }
    rect(ctx, sx + 2, sy + 8, 6, 1, magenta);
  };

  drawHoloScreen(x - 21, by - 24 + scrBob, 0);
  drawHoloScreen(x + 11, by - 22 - scrBob, 1);

  // Telegraph: unmistakable floating holographic glitch brackets `[ ]` & glitch bars!
  if (isTel) {
    const bExp = 15 + (Math.floor(now / 55) % 3) * 2;
    const topY = by - 34;
    const botY = by + 2;
    // Left `[` bracket in neon cyan
    rect(ctx, x - bExp, topY, 2, botY - topY, cyan);
    rect(ctx, x - bExp, topY, 5, 2, cyan);
    rect(ctx, x - bExp, botY - 2, 5, 2, cyan);
    // Right `]` bracket in hot magenta
    rect(ctx, x + bExp - 2, topY, 2, botY - topY, magenta);
    rect(ctx, x + bExp - 5, topY, 5, 2, magenta);
    rect(ctx, x + bExp - 5, botY - 2, 5, 2, magenta);
    // Horizontal digital glitch bars
    const gy = by - 28 + (Math.floor(now / 40) % 24);
    rect(ctx, x - 14, gy, 28, 2, Math.floor(now / 50) % 2 === 0 ? cyan : '#f43f5e');
    drawGlintStar(ctx, x + f * 6, hy + 5, 5, '#ff2e55');
  }
}

// ============================================================================
// Public Dispatcher
// ============================================================================
export function drawExtraEnemy(
  ctx: CanvasRenderingContext2D,
  en: ActiveEnemy,
  now: number
): boolean {
  const x = Math.round(en.x);
  const y = Math.round(en.y);
  const f = en.facing;
  const flash = en.hurtFlash > 0;

  const isGrounded = GROUNDED_EXTRA.has(en.kind);

  switch (en.kind) {
    case 'boarCharger':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawBoarCharger(ctx, en, x, y, f, flash, now);
      return true;
    case 'mantisAssassin':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawMantisAssassin(ctx, en, x, y, f, flash, now);
      return true;
    case 'shieldKnight':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawShieldKnight(ctx, en, x, y, f, flash, now);
      return true;
    case 'yetiCrusher':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawYetiCrusher(ctx, en, x, y, f, flash, now);
      return true;
    case 'mimicBox':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawMimicBox(ctx, en, x, y, f, flash, now);
      return true;
    case 'sawDrone':
      drawSawDrone(ctx, en, x, y, f, flash, now);
      return true;
    case 'skeletonWarrior':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawSkeletonWarrior(ctx, en, x, y, f, flash, now);
      return true;
    case 'candyBazooka':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawCandyBazooka(ctx, en, x, y, f, flash, now);
      return true;
    case 'chalkSniper':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawChalkSniper(ctx, en, x, y, f, flash, now);
      return true;
    case 'mortarTurtle':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawMortarTurtle(ctx, en, x, y, f, flash, now);
      return true;
    case 'flamethrowerImp':
      drawFlamethrowerImp(ctx, en, x, y, f, flash, now);
      return true;
    case 'laserTurret':
      drawLaserTurret(ctx, en, x, y, f, flash, now);
      return true;
    case 'boomerangFox':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawBoomerangFox(ctx, en, x, y, f, flash, now);
      return true;
    case 'spiralWeaver':
      drawSpiralWeaver(ctx, en, x, y, f, flash, now);
      return true;
    case 'frostWisp':
      drawFrostWisp(ctx, en, x, y, f, flash, now);
      return true;
    case 'thunderHawk':
      drawThunderHawk(ctx, en, x, y, f, flash, now);
      return true;
    case 'acidPuffer':
      drawAcidPuffer(ctx, en, x, y, f, flash, now);
      return true;
    case 'necroAcolyte':
      drawNecroAcolyte(ctx, en, x, y, f, flash, now);
      return true;
    case 'magmaElemental':
      if (isGrounded) drawGroundShadow(ctx, x, en.homeFloorY, en.y, en.w);
      drawMagmaElemental(ctx, en, x, y, f, flash, now);
      return true;
    case 'cyberHacker':
      drawCyberHacker(ctx, en, x, y, f, flash, now);
      return true;
    default:
      return false;
  }
}
