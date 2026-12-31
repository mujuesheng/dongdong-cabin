import { rect } from './pixelRenderer';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

// ============================================================================
// PIXELFX SHARED CONSTANTS & HELPERS
// Pure Canvas 2D primitives, #0f172a ink outlines, zero glow filters, 60 FPS.
// ============================================================================

const INK = '#0f172a';
const RAINBOW_SWATCHES = [
  '#ef4444',
  '#f97316',
  '#facc15',
  '#22c55e',
  '#38bdf8',
  '#a855f7',
  '#ec4899',
] as const;

function pickRainbow(now: number, offset: number): string {
  const len = RAINBOW_SWATCHES.length;
  const idx = ((Math.floor(now / 50) + offset) % len + len) % len;
  return RAINBOW_SWATCHES[idx];
}

/** Pixel-snapped outlined square spark for crisp pixelfx debris. */
function drawPixelSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fill: string,
  withInk = true
): void {
  const s = Math.max(2, Math.round(size));
  const rx = Math.round(x - s * 0.5);
  const ry = Math.round(y - s * 0.5);
  if (withInk) {
    rect(ctx, rx - 1, ry - 1, s + 2, s + 2, INK);
  }
  rect(ctx, rx, ry, s, s, fill);
  if (s >= 4) {
    rect(ctx, rx + 1, ry + 1, Math.max(1, s - 2), Math.max(1, s - 2), '#ffffff');
  }
}

/** Crisp 4-point pixel starburst with dark ink backing. */
function drawPixelStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  armLen: number,
  coreCol: string,
  outerCol: string
): void {
  const a = Math.max(4, Math.round(armLen));
  const halfT = Math.max(1, Math.round(a * 0.16));
  const rx = Math.round(x);
  const ry = Math.round(y);

  // Dark ink cross backing
  rect(ctx, rx - a - 1, ry - halfT - 1, a * 2 + 2, halfT * 2 + 2, INK);
  rect(ctx, rx - halfT - 1, ry - a - 1, halfT * 2 + 2, a * 2 + 2, INK);

  // Outer color rays
  rect(ctx, rx - a, ry - halfT, a * 2, halfT * 2, outerCol);
  rect(ctx, rx - halfT, ry - a, halfT * 2, a * 2, outerCol);

  // Inner bright core rays
  const innerA = Math.max(2, Math.round(a * 0.68));
  const innerT = Math.max(1, Math.round(halfT * 0.7));
  rect(ctx, rx - innerA, ry - innerT, innerA * 2, innerT * 2, coreCol);
  rect(ctx, rx - innerT, ry - innerA, innerT * 2, innerA * 2, coreCol);

  // White-hot center diamond
  const cSz = Math.max(2, halfT * 2);
  rect(ctx, rx - Math.floor(cSz * 0.5), ry - Math.floor(cSz * 0.5), cSz, cSz, '#ffffff');
}

/** Crisp pixel petal / feather diamond with dark ink rim. */
function drawPixelPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  outerCol: string,
  coreCol: string
): void {
  const s = Math.max(4, size);
  ctx.save();
  try {
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(angle);

    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(0, -s * 0.48);
    ctx.lineTo(-s * 0.85, 0);
    ctx.lineTo(0, s * 0.48);
    ctx.closePath();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.fillStyle = outerCol;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(s * 0.68, 0);
    ctx.lineTo(0, -s * 0.24);
    ctx.lineTo(-s * 0.45, 0);
    ctx.lineTo(0, s * 0.24);
    ctx.closePath();
    ctx.fillStyle = coreCol;
    ctx.fill();

    rect(ctx, Math.round(s * 0.25), -1, 2, 2, '#ffffff');
  } finally {
    ctx.restore();
  }
}

/**
 * Draws a tapered pixelfx crescent ribbon between startAngle and endAngle
 * (swept in `dir`: +1 clockwise, -1 counter-clockwise), optionally with
 * an inward-curving hooked scythe barb at the leading tip.
 */
function drawTaperedCrescent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  aStart: number,
  aEnd: number,
  maxThick: number,
  outerCol: string,
  coreCol: string,
  t: number,
  tb: number,
  hookBarb: boolean,
  bluntTip: boolean
): void {
  const segs = 18;
  const span = aEnd - aStart;
  const dir = span >= 0 ? 1 : -1;

  const outerPtsX: number[] = [];
  const outerPtsY: number[] = [];
  const innerPtsX: number[] = [];
  const innerPtsY: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const f = i / segs; // 0 = trailing tail, 1 = leading tip
    const ang = aStart + span * f;
    let widthFactor: number;
    if (bluntTip) {
      // Heavy blunt batter profile: thick right up to the leading edge
      widthFactor = Math.pow(f, 0.42) * (f > 0.92 ? 1.0 - (f - 0.92) * 3.5 : 1.0);
    } else {
      // Razor crescent taper: sharp tail, wide belly at 0.72, razor leading point
      widthFactor = Math.sin(Math.pow(f, 0.72) * Math.PI);
      if (f > 0.85) {
        widthFactor = Math.max(0.06, widthFactor * 0.92);
      }
    }

    const rOut = radius + maxThick * 0.35 * widthFactor;
    const rIn = Math.max(4, radius - maxThick * 0.85 * widthFactor);
    outerPtsX.push(cx + Math.cos(ang) * rOut);
    outerPtsY.push(cy + Math.sin(ang) * rOut);
    innerPtsX.push(cx + Math.cos(ang) * rIn);
    innerPtsY.push(cy + Math.sin(ang) * rIn);
  }

  // Optional inward-curving scythe barb at leading tip
  const tipAng = aEnd;
  const barbAng = tipAng + dir * 0.14;
  const barbX = cx + Math.cos(barbAng) * (radius - maxThick * 0.62);
  const barbY = cy + Math.sin(barbAng) * (radius - maxThick * 0.62);

  // Layer 1: Dark #0f172a ink outline + vibrant outer smear body
  ctx.beginPath();
  ctx.moveTo(outerPtsX[0], outerPtsY[0]);
  for (let i = 1; i <= segs; i++) {
    ctx.lineTo(outerPtsX[i], outerPtsY[i]);
  }
  if (hookBarb) {
    ctx.lineTo(barbX, barbY);
  }
  for (let i = segs; i >= 0; i--) {
    ctx.lineTo(innerPtsX[i], innerPtsY[i]);
  }
  ctx.closePath();

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2.2, 3.2 * tb * Math.min(1, t * 1.25));
  ctx.lineJoin = 'round';
  ctx.globalAlpha = Math.min(1, t * 1.15);
  ctx.stroke();

  ctx.fillStyle = outerCol;
  ctx.globalAlpha = Math.min(1, t * 0.92);
  ctx.fill();

  // Layer 2: Bright inner core band along leading 78% of the outer rim
  const coreStartIdx = Math.floor(segs * 0.18);
  ctx.beginPath();
  ctx.moveTo(outerPtsX[coreStartIdx], outerPtsY[coreStartIdx]);
  for (let i = coreStartIdx + 1; i <= segs; i++) {
    ctx.lineTo(outerPtsX[i], outerPtsY[i]);
  }
  if (hookBarb) {
    ctx.lineTo(barbX, barbY);
  }
  for (let i = segs; i >= coreStartIdx; i--) {
    const mx = outerPtsX[i] * 0.58 + innerPtsX[i] * 0.42;
    const my = outerPtsY[i] * 0.58 + innerPtsY[i] * 0.42;
    ctx.lineTo(mx, my);
  }
  ctx.closePath();
  ctx.fillStyle = coreCol;
  ctx.globalAlpha = Math.min(1, t * 1.2);
  ctx.fill();

  // Layer 3: Pure white-hot leading edge highlight
  const tipStartIdx = Math.floor(segs * 0.46);
  ctx.beginPath();
  ctx.moveTo(outerPtsX[tipStartIdx], outerPtsY[tipStartIdx]);
  for (let i = tipStartIdx + 1; i <= segs; i++) {
    ctx.lineTo(outerPtsX[i], outerPtsY[i]);
  }
  if (hookBarb) {
    ctx.lineTo(barbX, barbY);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.8, (bluntTip ? 3.8 : 2.6) * tb * t);
  ctx.lineCap = 'round';
  ctx.globalAlpha = Math.min(1, t * 1.35);
  ctx.stroke();
}

/** Draws a single tapered spear thrust cone in local space along +X. */
function drawSpearLanceCone(
  ctx: CanvasRenderingContext2D,
  startX: number,
  offsetY: number,
  length: number,
  halfWidth: number,
  outerCol: string,
  coreCol: string,
  t: number,
  tb: number
): void {
  const tipX = startX + length;
  const shoulderX = startX + length * 0.24;

  // Outer cone polygon with #0f172a ink border
  ctx.beginPath();
  ctx.moveTo(startX, offsetY);
  ctx.lineTo(shoulderX, offsetY - halfWidth);
  ctx.lineTo(tipX, offsetY);
  ctx.lineTo(shoulderX, offsetY + halfWidth);
  ctx.closePath();

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, 3 * tb * Math.min(1, t * 1.2));
  ctx.lineJoin = 'round';
  ctx.globalAlpha = Math.min(1, t * 1.15);
  ctx.stroke();

  ctx.fillStyle = outerCol;
  ctx.globalAlpha = Math.min(1, t * 0.88);
  ctx.fill();

  // Mid bright core lance
  const coreHW = halfWidth * 0.54;
  ctx.beginPath();
  ctx.moveTo(startX + length * 0.1, offsetY);
  ctx.lineTo(startX + length * 0.32, offsetY - coreHW);
  ctx.lineTo(tipX + 2 * tb, offsetY);
  ctx.lineTo(startX + length * 0.32, offsetY + coreHW);
  ctx.closePath();
  ctx.fillStyle = coreCol;
  ctx.globalAlpha = Math.min(1, t * 1.18);
  ctx.fill();

  // Pure white razor spearhead spine
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.8, 2.8 * tb * t);
  ctx.lineCap = 'round';
  ctx.globalAlpha = Math.min(1, t * 1.35);
  ctx.beginPath();
  ctx.moveTo(startX + length * 0.18, offsetY);
  ctx.lineTo(tipX + 4 * tb, offsetY);
  ctx.stroke();

  // Sharp diamond tip glint
  drawPixelSpark(ctx, tipX + 3 * tb, offsetY, 4 * tb * t + 1, '#ffffff', true);
}

/** Draws an angled wind/sonic ring in local spear space. */
function drawSpearWindRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tilt: number,
  outerCol: string,
  coreCol: string,
  t: number,
  tb: number
): void {
  ctx.save();
  try {
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(2, rx), Math.max(4, ry), 0, 0, Math.PI * 2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3, 5.2 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 1.05);
    ctx.stroke();

    ctx.strokeStyle = outerCol;
    ctx.lineWidth = Math.max(1.8, 3.1 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 1.1);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1.5, rx * 0.92), Math.max(3, ry * 0.92), 0, -Math.PI * 0.6, Math.PI * 0.6);
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = Math.max(1.2, 1.8 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 1.25);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1.5, rx * 0.95), Math.max(3, ry * 0.95), 0, -Math.PI * 0.28, Math.PI * 0.28);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, 1.3 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 1.35);
    ctx.stroke();
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 1. FOUR HIGH-AESTHETIC MELEE MOVESET RENDERERS
// ============================================================================

export interface ExtraSlashInput {
  x: number;
  y: number;
  angle: number;
  radius: number;
  life: number;
  maxLife: number;
  style?: string;
  comboStep?: 0 | 1 | 2;
  flipDir?: -1 | 1;
  colorCore: string;
  colorOuter: string;
  rainbow?: boolean;
}

/**
 * Renders pixelfx-style 3-hit melee combo movesets for:
 * - 'spear'  (游龙三连枪法)
 * - 'scythe' (死神月轮三连收割)
 * - 'hammer' (全垒打重锤三连重击)
 * - 'fan'    (流风折扇三连舞)
 * Returns true if the style was handled, false otherwise.
 */
export function drawExtraMeleeMovesetVfx(
  ctx: CanvasRenderingContext2D,
  se: ExtraSlashInput,
  colOuter: string,
  colCore: string,
  now: number
): boolean {
  const style = se.style;
  if (style !== 'spear' && style !== 'scythe' && style !== 'hammer' && style !== 'fan') {
    return false;
  }

  const maxLife = Math.max(1, se.maxLife);
  const t = Math.max(0, Math.min(1, se.life / maxLife));
  if (t <= 0.01) return true;

  const progress = 1 - t;
  const step: 0 | 1 | 2 = se.comboStep ?? 0;
  const flip: -1 | 1 = se.flipDir ?? 1;
  const r = Math.max(32, se.radius * 0.88);
  const tb = Math.min(2.15, Math.max(0.95, r / 64));

  const cOuter = se.rainbow ? pickRainbow(now, 0) : colOuter || se.colorOuter;
  const cCore = se.rainbow ? pickRainbow(now, 2) : colCore || se.colorCore;
  const cAccent = se.rainbow ? pickRainbow(now, 4) : cCore;

  ctx.save();
  try {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // --------------------------------------------------------------------------
  // A. SPEAR (游龙三连枪法)
  // --------------------------------------------------------------------------
  if (style === 'spear') {
    ctx.translate(se.x, se.y);
    ctx.rotate(se.angle);

    if (step === 0) {
      // Step 0: Crisp mid-range piercing thrust cone + 1 angled wind ring + sharp white spearhead line
      const len = r * (1.28 + progress * 0.24);
      const startX = -r * 0.14 + progress * r * 0.12;
      drawSpearLanceCone(ctx, startX, 0, len, 11.5 * tb * t, cOuter, cCore, t, tb);

      // 1 angled wind ring along the mid-shaft
      drawSpearWindRing(
        ctx,
        startX + len * 0.56,
        0,
        (5.5 + progress * 4) * tb,
        (15 + progress * 11) * tb,
        0.18 * flip,
        cOuter,
        cCore,
        t,
        tb
      );

      // Sharp white spearhead extension & pixel sparks
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, 2.2 * tb * t);
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.beginPath();
      ctx.moveTo(startX + len * 0.45, 0);
      ctx.lineTo(startX + len + 10 * tb, 0);
      ctx.stroke();

      for (let i = 0; i < 4; i++) {
        const sgn = i % 2 === 0 ? 1 : -1;
        const sx = startX + len * (0.48 + i * 0.14) + progress * 10 * tb;
        const sy = sgn * (7 + i * 3.5 + progress * 9) * tb;
        drawPixelSpark(ctx, sx, sy, (3.2 - i * 0.3) * tb * t + 1, i % 2 === 0 ? '#ffffff' : cCore);
      }
    } else if (step === 1) {
      // Step 1: Rapid Twin Crossing Dragon Thrusts
      const len = r * (1.36 + progress * 0.26);
      for (let b = 0; b < 2; b++) {
        const sgn = (b === 0 ? -1 : 1) * flip;
        const offY = sgn * 10.5 * tb;
        const tilt = -sgn * 0.085;
        const stagger = b === 0 ? -r * 0.12 : r * 0.02;
        const beamOuter = se.rainbow ? pickRainbow(now, b * 3) : cOuter;
        const beamCore = se.rainbow ? pickRainbow(now, b * 3 + 2) : cCore;

        ctx.save();
        try {
          ctx.translate(stagger + progress * r * 0.14, offY);
          ctx.rotate(tilt);

          drawSpearLanceCone(ctx, 0, 0, len * 0.94, 9 * tb * t, beamOuter, beamCore, t, tb);
          drawSpearWindRing(
            ctx,
            len * (b === 0 ? 0.46 : 0.62),
            0,
            (4.5 + progress * 3.5) * tb,
            (12 + progress * 9) * tb,
            sgn * 0.16,
            beamOuter,
            beamCore,
            t,
            tb
          );
        } finally {
          ctx.restore();
        }
      }

      // Twin crossing pixel sparks at convergence zone
      const crossX = r * (0.72 + progress * 0.25);
      drawPixelStarburst(ctx, crossX + len * 0.34, 0, 9 * tb * t, cCore, cOuter);
      for (let i = 0; i < 6; i++) {
        const sgn = i % 2 === 0 ? 1 : -1;
        const sx = r * (0.28 + i * 0.18) + progress * 14 * tb;
        const sy = sgn * (6 + ((i * 7) % 13) + progress * 10) * tb;
        drawPixelSpark(ctx, sx, sy, 3.2 * tb * t + 1, i % 3 === 0 ? '#ffffff' : cAccent);
      }
    } else {
      // Step 2: Cloud-Piercing Vortex Drill Finisher (1.5x extra-long lance + double-helix + 3 sonic rings)
      const len = r * (1.92 + progress * 0.32);
      const startX = -r * 0.18 + progress * r * 0.1;

      // Extra-long piercing lance core
      drawSpearLanceCone(ctx, startX, 0, len, 15.5 * tb * t, cOuter, cCore, t, tb);

      // Double-helix rotating wind ribbon wrapping the lance
      const helixSteps = 22;
      const phaseSpin = progress * 12 + now * 0.015;
      for (let strand = 0; strand < 2; strand++) {
        const phaseOffset = strand * Math.PI;
        const strandCol = se.rainbow
          ? pickRainbow(now, strand * 3 + 1)
          : strand === 0
            ? cOuter
            : cCore;

        // Ink backing
        ctx.beginPath();
        for (let i = 0; i <= helixSteps; i++) {
          const f = i / helixSteps;
          const hx = startX + len * (0.06 + f * 0.9);
          const env = Math.sin(f * Math.PI) * (1.15 - f * 0.45);
          const hy = Math.sin(f * Math.PI * 4.2 - phaseSpin + phaseOffset) * 19 * tb * env * flip;
          if (i === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(3.5, 6.2 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 0.95);
        ctx.stroke();

        // Vibrant helix ribbon
        ctx.strokeStyle = strandCol;
        ctx.lineWidth = Math.max(2, 3.8 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 1.15);
        ctx.stroke();

        // White specular helix thread
        if (strand === 1) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1.2, 1.7 * tb * t);
          ctx.globalAlpha = Math.min(1, t * 1.3);
          ctx.stroke();
        }
      }

      // 3 expanding sonic rings spaced along the drill
      const ringFracs = [0.22, 0.52, 0.80];
      for (let i = 0; i < ringFracs.length; i++) {
        const frac = ringFracs[i];
        const rx = (5.5 + progress * (5 + i * 1.5)) * tb;
        const ry = (16 + i * 4.5 + progress * (15 + i * 3)) * tb;
        drawSpearWindRing(
          ctx,
          startX + len * frac,
          0,
          rx,
          ry,
          (i - 1) * 0.1 * flip,
          se.rainbow ? pickRainbow(now, i * 2) : cOuter,
          i === 2 ? '#ffffff' : cCore,
          t,
          tb
        );
      }

      // Trailing starburst at lance tip & flying pixel debris
      drawPixelStarburst(ctx, startX + len + 4 * tb, 0, 15 * tb * t, cCore, cOuter);
      for (let i = 0; i < 8; i++) {
        const sgn = i % 2 === 0 ? 1 : -1;
        const frac = 0.18 + i * 0.1;
        const dx = startX + len * frac - progress * 16 * tb;
        const dy = sgn * (12 + (i % 3) * 7 + progress * 14) * tb;
        drawPixelSpark(
          ctx,
          dx,
          dy,
          (4.2 - (i % 3) * 0.7) * tb * t + 1,
          i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? cCore : cOuter
        );
      }
    }

  } else if (style === 'scythe') {
    // --------------------------------------------------------------------------
    // B. SCYTHE (死神月轮三连收割)
    // --------------------------------------------------------------------------
    ctx.translate(se.x, se.y);
    ctx.rotate(se.angle);

    if (step === 0) {
      // Step 0: Wide 210° hooked crescent reaping arc + trailing dark-violet/colOuter shadow edge
      const halfSpan = (210 * Math.PI) / 360; // 105° each side = 210° total
      const sweepOffset = -0.18 + progress * 0.24;
      const aStart = flip * (-halfSpan + sweepOffset);
      const aEnd = flip * (halfSpan + sweepOffset);

      // Trailing dark-violet shadow echo edge behind crescent
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = Math.max(4, 14 * tb * t);
      ctx.globalAlpha = Math.min(0.72, t * 0.72);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.94, Math.min(aStart, aEnd), Math.max(aStart, aEnd));
      ctx.stroke();

      drawTaperedCrescent(ctx, 0, 0, r * 1.04, aStart, aEnd, 18 * tb * t, cOuter, cCore, t, tb, true, false);

      // Pixel sparks detaching near hooked barb
      const tipX = Math.cos(aEnd) * (r * 1.04);
      const tipY = Math.sin(aEnd) * (r * 1.04);
      drawPixelStarburst(ctx, tipX, tipY, 8 * tb * t, cCore, cOuter);
      for (let i = 0; i < 5; i++) {
        const a = aStart + (aEnd - aStart) * (0.35 + i * 0.15);
        const rad = r * (0.98 + (i % 2) * 0.12 + progress * 0.15);
        drawPixelSpark(ctx, Math.cos(a) * rad, Math.sin(a) * rad, 3.4 * tb * t + 1, i % 2 === 0 ? '#ffffff' : cCore);
      }
    } else if (step === 1) {
      // Step 1: Reverse Twin-Moon Cross Reap (two overlapping opposite-facing crescents forming lunar X)
      const halfSpan = (155 * Math.PI) / 360;
      const shiftSweep = progress * 0.2;

      for (let m = 0; m < 2; m++) {
        const mDir = m === 0 ? flip : -flip;
        const cx = m === 0 ? -4 * tb : 4 * tb;
        const cy = mDir * 6 * tb;
        const aStart = mDir * (-halfSpan - 0.12 + shiftSweep);
        const aEnd = mDir * (halfSpan - 0.05 + shiftSweep);
        const mOuter = se.rainbow ? pickRainbow(now, m * 3) : m === 0 ? cOuter : cCore;
        const mCore = se.rainbow ? pickRainbow(now, m * 3 + 2) : m === 0 ? cCore : '#ffffff';

        drawTaperedCrescent(ctx, cx, cy, r * (1.02 + m * 0.06), aStart, aEnd, 15.5 * tb * t, mOuter, mCore, t, tb, true, false);
      }

      // Gleaming lunar cross glint in front
      const apexX = r * (0.95 + progress * 0.12);
      drawPixelStarburst(ctx, apexX, 0, 12 * tb * t, '#ffffff', cOuter);

      // Pixel dust scattering across the twin moons
      for (let i = 0; i < 7; i++) {
        const ang = -1.2 + i * 0.4;
        const dist = r * (0.76 + (i % 3) * 0.16 + progress * 0.18);
        drawPixelSpark(ctx, Math.cos(ang) * dist, Math.sin(ang) * dist, 3.2 * tb * t + 1, i % 2 === 0 ? '#ffffff' : cCore);
      }
    } else {
      // Step 2: Blood-Moon 280° Soul Reap Finisher
      const halfSpan = (280 * Math.PI) / 360; // 140° each side = 280° total
      const bigR = r * (1.22 + progress * 0.08);
      const spinOff = -0.22 + progress * 0.28;
      const aStart = flip * (-halfSpan + spinOff);
      const aEnd = flip * (halfSpan + spinOff);

      // 2 echoing afterimage shadow arcs
      for (let e = 0; e < 2; e++) {
        const echoR = bigR * (e === 0 ? 0.84 : 1.12);
        const echoShift = -flip * (0.18 + e * 0.14);
        const eStart = aStart + echoShift;
        const eEnd = aEnd + echoShift;
        ctx.strokeStyle = e === 0 ? INK : '#312e81';
        ctx.lineWidth = Math.max(3, (11 - e * 3) * tb * t);
        ctx.globalAlpha = t * (0.58 - e * 0.16);
        ctx.beginPath();
        ctx.arc(0, 0, echoR, Math.min(eStart, eEnd), Math.max(eStart, eEnd));
        ctx.stroke();

        ctx.strokeStyle = cOuter;
        ctx.lineWidth = Math.max(1.5, (4.5 - e * 1.2) * tb * t);
        ctx.globalAlpha = t * (0.5 - e * 0.14);
        ctx.beginPath();
        ctx.arc(0, 0, echoR, Math.min(eStart, eEnd), Math.max(eStart, eEnd));
        ctx.stroke();
      }

      // Crimson blood-moon under-rim bleed (preserves weapon palette while adding crimson aura)
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = Math.max(5, 19 * tb * t);
      ctx.globalAlpha = t * 0.45;
      ctx.beginPath();
      ctx.arc(0, 0, bigR * 0.98, Math.min(aStart, aEnd), Math.max(aStart, aEnd));
      ctx.stroke();

      // Main colossal 280° dark-rimmed crimson/colOuter + white-core hooked crescent
      drawTaperedCrescent(ctx, 0, 0, bigR, aStart, aEnd, 22 * tb * t, cOuter, cCore, t, tb, true, false);

      // Dramatic radiating slash needles shooting outward
      const needleCount = 9;
      for (let i = 0; i < needleCount; i++) {
        const nf = i / (needleCount - 1);
        const ang = aStart + (aEnd - aStart) * nf;
        const innerR = bigR * 0.88;
        const outerR = bigR * (1.16 + (i % 2 === 0 ? 0.24 : 0.11) + progress * 0.16);
        const x1 = Math.cos(ang) * innerR;
        const y1 = Math.sin(ang) * innerR;
        const x2 = Math.cos(ang) * outerR;
        const y2 = Math.sin(ang) * outerR;

        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(2.6, 4.4 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 0.95);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : cCore;
        ctx.lineWidth = Math.max(1.2, 2.1 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 1.25);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Leading scythe tip soul flash + floating pixel embers
      const tipX = Math.cos(aEnd) * bigR;
      const tipY = Math.sin(aEnd) * bigR;
      drawPixelStarburst(ctx, tipX, tipY, 13 * tb * t, '#ffffff', cOuter);
      for (let i = 0; i < 6; i++) {
        const ang = aStart + (aEnd - aStart) * (0.2 + i * 0.15);
        const dist = bigR * (1.06 + (i % 2) * 0.14 + progress * 0.18);
        drawPixelSpark(ctx, Math.cos(ang) * dist, Math.sin(ang) * dist, 3.8 * tb * t + 1, i % 2 === 0 ? '#ffffff' : cOuter);
      }
    }

  } else if (style === 'hammer') {
    // --------------------------------------------------------------------------
    // C. HAMMER (全垒打重锤三连重击)
    // --------------------------------------------------------------------------
    if (step === 0) {
      // Step 0: Heavy thick horizontal batter swing smear + impact air-puff blocks
      ctx.translate(se.x, se.y);
      ctx.rotate(se.angle);

      const halfSpan = (150 * Math.PI) / 360;
      const aStart = flip * (-halfSpan - 0.1 + progress * 0.16);
      const aEnd = flip * (halfSpan + 0.05 + progress * 0.16);

      // Weighty thick blunt-ended swing band
      drawTaperedCrescent(ctx, 0, 0, r * 0.98, aStart, aEnd, 26 * tb * t, cOuter, cCore, t, tb, false, true);

      // Blunt flat white-hot hammer face flash at leading tip
      const leadX = Math.cos(aEnd) * (r * 0.98);
      const leadY = Math.sin(aEnd) * (r * 0.98);
      ctx.save();
      try {
        ctx.translate(leadX, leadY);
        ctx.rotate(aEnd);
        const faceH = 18 * tb * t;
        rect(ctx, -faceH * 0.65 - 1, -4, faceH * 1.3 + 2, 8, INK);
        rect(ctx, -faceH * 0.65, -3, faceH * 1.3, 6, '#ffffff');
      } finally {
        ctx.restore();
      }

      // Chunky impact air-puff pixel blocks bursting off the blunt edge
      for (let i = 0; i < 5; i++) {
        const puffA = aEnd + flip * (0.08 + i * 0.07) - (i % 2) * 0.12 * flip;
        const puffDist = r * (0.86 + (i % 3) * 0.14 + progress * 0.28);
        const px = Math.cos(puffA) * puffDist;
        const py = Math.sin(puffA) * puffDist;
        const sz = (6.5 - i * 0.7) * tb * t + 2;
        const rx = Math.round(px - sz * 0.5);
        const ry = Math.round(py - sz * 0.5);
        ctx.globalAlpha = Math.min(1, t * 1.05);
        rect(ctx, rx - 1, ry - 1, sz + 2, sz + 2, INK);
        rect(ctx, rx, ry, sz, sz, i % 2 === 0 ? '#f8fafc' : cCore);
      }
    } else if (step === 1) {
      // Step 1: Rising Home-Run Uppercut Swing + ascending golden star-sparks & speed streaks
      ctx.translate(se.x, se.y);
      ctx.rotate(se.angle);

      // Steep upward sweeping thick crescent (sweeps from bottom-back up to high-front)
      const upDir = -1; // upward in local space (or mirrored cleanly with flip)
      const facingFlip = Math.cos(se.angle) < 0 ? -1 : 1;
      const sDir = upDir * facingFlip;
      const aStart = -sDir * 1.25;
      const aEnd = sDir * 0.92;

      drawTaperedCrescent(ctx, 0, 0, r * 1.06, aStart, aEnd, 24 * tb * t, cOuter, cCore, t, tb, false, true);

      // Diagonal speed streaks shooting upward along the home-run trajectory
      for (let i = 0; i < 5; i++) {
        const ang = aEnd - sDir * (0.06 + i * 0.14);
        const dist = r * (0.8 + (i % 2) * 0.18 + progress * 0.22);
        const bx = Math.cos(ang) * dist;
        const by = Math.sin(ang) * dist;
        const tx = bx + Math.cos(ang + sDir * 0.45) * (20 + i * 4) * tb;
        const ty = by + Math.sin(ang + sDir * 0.45) * (20 + i * 4) * tb;

        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(2.5, 4.4 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 0.9);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        ctx.strokeStyle = i % 2 === 0 ? '#fde047' : '#ffffff';
        ctx.lineWidth = Math.max(1.3, 2.2 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 1.25);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }

      // Ascending golden home-run star-sparks
      for (let i = 0; i < 4; i++) {
        const ang = aEnd - sDir * (i * 0.28);
        const dist = r * (1.02 + progress * (0.28 + i * 0.08));
        const sx = Math.cos(ang) * dist;
        const sy = Math.sin(ang) * dist + sDir * progress * 14 * tb;
        drawPixelStarburst(ctx, sx, sy, (8.5 - i * 1.1) * tb * t, '#ffffff', i % 2 === 0 ? '#facc15' : cOuter);
      }
    } else {
      // Step 2: Meteor Crater Slam Finisher
      const facing = Math.cos(se.angle) >= 0 ? 1 : -1;
      const impactX = se.x + Math.cos(se.angle) * r * 0.65;
      const impactY = se.y + Math.sin(se.angle) * r * 0.35 + 12 * tb;

      // Overhead crushing arc slamming down into the impact point
      const arcStart = facing > 0 ? -Math.PI * 0.92 : -Math.PI * 0.08;
      const arcEnd = facing > 0 ? 0.16 : Math.PI - 0.16;
      drawTaperedCrescent(
        ctx,
        se.x,
        se.y - 6 * tb,
        r * 0.98,
        arcStart,
        arcEnd,
        24 * tb * t,
        cOuter,
        cCore,
        t,
        tb,
        false,
        true
      );

      // Wide elliptical ground shockwave (inked outer ring + inner core ring)
      const expand = 0.42 + progress * 0.78;
      const slamRX = Math.max(66, r * 1.26) * expand;
      const slamRY = Math.max(16, 22 * tb) * expand;

      ctx.beginPath();
      ctx.ellipse(impactX, impactY, slamRX, slamRY, 0, 0, Math.PI * 2);
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(4.5, 11 * tb * t);
      ctx.globalAlpha = Math.min(1, t * 1.05);
      ctx.stroke();

      ctx.strokeStyle = cOuter;
      ctx.lineWidth = Math.max(2.8, 7 * tb * t);
      ctx.globalAlpha = Math.min(1, t * 1.1);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(impactX, impactY, slamRX * 0.74, slamRY * 0.7, 0, 0, Math.PI * 2);
      ctx.strokeStyle = cCore;
      ctx.lineWidth = Math.max(2, 4.2 * tb * t);
      ctx.globalAlpha = Math.min(1, t * 1.25);
      ctx.stroke();

      // Twin radial ground-crack lightning lines radiating left & right
      for (const side of [-1, 1]) {
        const crackLen = slamRX * 1.08;
        ctx.beginPath();
        ctx.moveTo(impactX, impactY);
        const segs = 5;
        for (let s = 1; s <= segs; s++) {
          const sf = s / segs;
          const cx = impactX + side * crackLen * sf;
          const cy = impactY + (s % 2 === 0 ? -1 : 1) * (5 + s * 1.4) * tb * (1 - sf * 0.35);
          ctx.lineTo(cx, cy);
        }
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(3.2, 5.2 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 1.05);
        ctx.stroke();

        ctx.strokeStyle = cCore;
        ctx.lineWidth = Math.max(1.8, 2.8 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 1.25);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, 1.3 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 1.35);
        ctx.stroke();
      }

      // Pixel flying rock chunks arcing out of the crater
      for (let i = 0; i < 6; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const speedTier = 0.5 + Math.floor(i / 2) * 0.34;
        const rx = impactX + side * (16 + progress * r * 0.95 * speedTier);
        const ry =
          impactY -
          Math.sin(Math.min(1, progress * 1.1) * Math.PI) * (28 + (i % 3) * 14) * tb -
          4 * tb;
        const rockW = Math.max(4, Math.round((7.5 - (i % 3) * 1.2) * tb));
        const rockH = Math.max(4, Math.round(rockW * 0.8));
        ctx.globalAlpha = Math.min(1, t * 1.15);
        rect(ctx, rx - rockW * 0.5 - 1, ry - rockH * 0.5 - 1, rockW + 2, rockH + 2, INK);
        rect(ctx, rx - rockW * 0.5, ry - rockH * 0.5, rockW, rockH, i % 2 === 0 ? '#64748b' : '#475569');
        rect(ctx, rx - rockW * 0.5 + 1, ry - rockH * 0.5 + 1, Math.max(2, rockW - 3), 2, '#cbd5e1');
      }

      // White-hot impact burst + rising impact pillar
      const colW = Math.max(6, Math.round(18 * tb * t));
      const colH = Math.max(36, Math.round(r * 0.92 * (0.55 + progress * 0.45)));
      ctx.globalAlpha = t * 0.55;
      rect(ctx, impactX - colW * 0.5 - 1, impactY - colH, colW + 2, colH, cOuter);
      ctx.globalAlpha = t * 0.92;
      rect(ctx, impactX - colW * 0.25, impactY - colH * 0.85, Math.max(2, colW * 0.5), colH * 0.85, '#ffffff');
      ctx.globalAlpha = Math.min(1, t * 1.35);
      drawPixelStarburst(ctx, impactX, impactY - 4 * tb, 17 * tb * t, '#ffffff', cOuter);
    }

  } else {
    // --------------------------------------------------------------------------
    // D. FAN (流风折扇三连舞)
    // --------------------------------------------------------------------------
    ctx.translate(se.x, se.y);
    ctx.rotate(se.angle);

  if (step === 0) {
    // Step 0: Graceful curved wind-ribbon sweep + 3 fluttering pixel petals/feathers
    const halfSpan = (145 * Math.PI) / 360;
    const segs = 20;
    const aStart = flip * (-halfSpan - 0.1 + progress * 0.18);
    const aEnd = flip * (halfSpan + 0.08 + progress * 0.18);

    const drawWavePath = (radOffset: number, waveAmp: number) => {
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const ang = aStart + (aEnd - aStart) * f;
        const rad = r * (0.94 + radOffset) + Math.sin(f * Math.PI * 2.5 + progress * 4) * waveAmp * tb;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };

    // Dark ink edge
    drawWavePath(0, 6);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(4.5, 11.5 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 1.05);
    ctx.stroke();

    // Vibrant outer wind ribbon
    ctx.strokeStyle = cOuter;
    ctx.lineWidth = Math.max(3, 8 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 1.1);
    ctx.stroke();

    // Inner bright core stream
    drawWavePath(0.03, 5);
    ctx.strokeStyle = cCore;
    ctx.lineWidth = Math.max(1.8, 4 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 1.25);
    ctx.stroke();

    // Pure white leading breeze edge
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.1, 1.8 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 1.35);
    ctx.stroke();

    // 3 fluttering pixel petals/feathers detaching from the arc
    for (let i = 0; i < 3; i++) {
      const f = 0.25 + i * 0.3;
      const ang = aStart + (aEnd - aStart) * f;
      const detach = r * (1.02 + progress * (0.24 + i * 0.06));
      const flutter = Math.sin(now * 0.018 + i * 2.2) * 5 * tb;
      const px = Math.cos(ang) * detach + Math.cos(ang + Math.PI * 0.5) * flutter;
      const py = Math.sin(ang) * detach + Math.sin(ang + Math.PI * 0.5) * flutter;
      ctx.globalAlpha = Math.min(1, t * 1.25);
      drawPixelPetal(
        ctx,
        px,
        py,
        ang + flip * 0.6 + Math.sin(now * 0.02 + i) * 0.4,
        (7.5 - i * 0.6) * tb,
        se.rainbow ? pickRainbow(now, i * 2) : cOuter,
        '#ffffff'
      );
    }
  } else if (step === 1) {
    // Step 1: Symmetric Double-Wave Wind Arc + spinning micro-vortex dots
    const halfSpan = (165 * Math.PI) / 360;
    const segs = 22;
    const aStart = flip * (-halfSpan + progress * 0.14);
    const aEnd = flip * (halfSpan + progress * 0.14);

    for (let w = 0; w < 2; w++) {
      const baseMul = w === 0 ? 1.08 : 0.78;
      const phaseSign = w === 0 ? 1 : -1;
      const ribOuter = se.rainbow ? pickRainbow(now, w * 3) : w === 0 ? cOuter : cCore;
      const ribCore = se.rainbow ? pickRainbow(now, w * 3 + 2) : w === 0 ? cCore : '#ffffff';

      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const ang = aStart + (aEnd - aStart) * f;
        const wave = Math.sin(f * Math.PI * 3.0 + progress * 5 * phaseSign) * 7.5 * tb * phaseSign;
        const rad = r * baseMul + wave;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }

      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(4, (10.5 - w * 2) * tb * t);
      ctx.globalAlpha = Math.min(1, t * 1.05);
      ctx.stroke();

      ctx.strokeStyle = ribOuter;
      ctx.lineWidth = Math.max(2.6, (7.2 - w * 1.6) * tb * t);
      ctx.globalAlpha = Math.min(1, t * 1.15);
      ctx.stroke();

      ctx.strokeStyle = ribCore;
      ctx.lineWidth = Math.max(1.4, (3.2 - w * 0.6) * tb * t);
      ctx.globalAlpha = Math.min(1, t * 1.3);
      ctx.stroke();
    }

    // Spinning micro-vortex dot clusters orbiting between the twin ribbons
    for (let v = 0; v < 4; v++) {
      const f = 0.15 + v * 0.24;
      const ang = aStart + (aEnd - aStart) * f;
      const cx = Math.cos(ang) * r * 0.93;
      const cy = Math.sin(ang) * r * 0.93;
      const spin = now * 0.022 + v * 1.6;
      for (let d = 0; d < 2; d++) {
        const da = spin + d * Math.PI;
        const vx = cx + Math.cos(da) * 6.5 * tb;
        const vy = cy + Math.sin(da) * 6.5 * tb;
        ctx.globalAlpha = Math.min(1, t * 1.25);
        drawPixelSpark(ctx, vx, vy, 3 * tb * t + 1, d === 0 ? '#ffffff' : cCore);
      }
    }
  } else {
    // Step 2: Five-Petal Lotus Blade Bloom Finisher (5 radiating tapered energy blades across 130°)
    const totalDeg = 130;
    const totalRad = (totalDeg * Math.PI) / 180;
    const petalCount = 5;

    // Connecting fan-rib breeze arc near base
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.48 + progress * 0.12), -totalRad * 0.54, totalRad * 0.54);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3.5, 6.2 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 0.95);
    ctx.stroke();
    ctx.strokeStyle = cCore;
    ctx.lineWidth = Math.max(1.8, 3.2 * tb * t);
    ctx.globalAlpha = Math.min(1, t * 1.2);
    ctx.stroke();

    // 5 radiating lotus-leaf fan energy blades
    for (let i = 0; i < petalCount; i++) {
      const idx = i - 2; // -2, -1, 0, +1, +2
      const ang = (idx / 2) * (totalRad * 0.5);
      const centerBoost = idx === 0 ? 1.24 : Math.abs(idx) === 1 ? 1.09 : 0.95;
      const bladeLen = r * centerBoost * (0.98 + progress * 0.24);
      const bladeHW = (12.5 - Math.abs(idx) * 1.2) * tb * (0.7 + t * 0.35);
      const baseOff = r * (0.2 + progress * 0.1);
      const bOuter = se.rainbow ? pickRainbow(now, i * 2) : cOuter;
      const bCore = se.rainbow ? pickRainbow(now, i * 2 + 2) : cCore;

      ctx.save();
      try {
        ctx.rotate(ang);

        // Lotus-leaf tapered blade polygon
        ctx.beginPath();
        ctx.moveTo(baseOff, 0);
        ctx.quadraticCurveTo(baseOff + bladeLen * 0.45, -bladeHW, baseOff + bladeLen, 0);
        ctx.quadraticCurveTo(baseOff + bladeLen * 0.45, bladeHW, baseOff, 0);
        ctx.closePath();

        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(2.4, 3.4 * tb * Math.min(1, t * 1.2));
        ctx.globalAlpha = Math.min(1, t * 1.15);
        ctx.stroke();

        ctx.fillStyle = bOuter;
        ctx.globalAlpha = Math.min(1, t * 0.92);
        ctx.fill();

        // Inner glowing core leaf
        ctx.beginPath();
        ctx.moveTo(baseOff + bladeLen * 0.12, 0);
        ctx.quadraticCurveTo(baseOff + bladeLen * 0.52, -bladeHW * 0.52, baseOff + bladeLen * 0.94, 0);
        ctx.quadraticCurveTo(baseOff + bladeLen * 0.52, bladeHW * 0.52, baseOff + bladeLen * 0.12, 0);
        ctx.closePath();
        ctx.fillStyle = bCore;
        ctx.globalAlpha = Math.min(1, t * 1.22);
        ctx.fill();

        // Pure white central vein & white-hot tip glint
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.2, 2.0 * tb * t);
        ctx.globalAlpha = Math.min(1, t * 1.35);
        ctx.beginPath();
        ctx.moveTo(baseOff + bladeLen * 0.2, 0);
        ctx.lineTo(baseOff + bladeLen, 0);
        ctx.stroke();

        drawPixelStarburst(ctx, baseOff + bladeLen + 2 * tb, 0, (6.5 + (idx === 0 ? 2.5 : 0)) * tb * t, '#ffffff', bOuter);
      } finally {
        ctx.restore();
      }
    }

    // Trailing fluttering petals blooming outward around the 5 blades
    for (let i = 0; i < 5; i++) {
      const ang = -totalRad * 0.56 + (i / 4) * totalRad * 1.12;
      const dist = r * (1.16 + progress * 0.34) + (i % 2) * 8 * tb;
      ctx.globalAlpha = Math.min(1, t * 1.2);
      drawPixelPetal(
        ctx,
        Math.cos(ang) * dist,
        Math.sin(ang) * dist,
        ang + Math.sin(now * 0.02 + i) * 0.5,
        7 * tb,
        se.rainbow ? pickRainbow(now, i + 1) : cOuter,
        '#ffffff'
      );
    }
  }
  }
  } finally {
    ctx.restore();
  }
  return true;
}

// ============================================================================
// 2. FOUR HIGH-RES PIXEL-ART INTERACTIVE GADGET RENDERERS
// ============================================================================

export interface BoomerangShieldEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  returning: boolean;
  damage: number;
  radius: number;
  colorOuter: string;
  colorCore: string;
  hitCooldowns: Map<string, number>;
}

/**
 * Renders a spinning pixel-art round/kite boomerang shield with #0f172a border,
 * metallic outer rim, glowing star/crest center, and 2 spinning motion-arc streaks.
 */
export function drawBoomerangShield(
  ctx: CanvasRenderingContext2D,
  sh: BoomerangShieldEntity,
  now: number
): void {
  if (!Number.isFinite(sh.x) || !Number.isFinite(sh.y) || !Number.isFinite(sh.life)) return;
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const r = Number.isFinite(sh.radius) ? Math.max(10, sh.radius) : 14;
  const safeMaxLife = Math.max(1, Number.isFinite(sh.maxLife) ? sh.maxLife : 1);
  const lifeRatio = Math.max(0.15, Math.min(1, sh.life / safeMaxLife));
  const spin = safeNow * (sh.returning ? -0.024 : 0.019);

  ctx.save();
  try {
  ctx.translate(Math.round(sh.x), Math.round(sh.y));

  // 2 spinning motion-arc streaks orbiting outside the shield
  const streakR = r + 5;
  for (let i = 0; i < 2; i++) {
    const a0 = spin + i * Math.PI;
    const a1 = a0 + (sh.returning ? -1.45 : 1.45);
    const startA = Math.min(a0, a1);
    const endA = Math.max(a0, a1);

    ctx.beginPath();
    ctx.arc(0, 0, streakR, startA, endA);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.65 * lifeRatio;
    ctx.stroke();

    ctx.strokeStyle = sh.colorOuter;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.9 * lifeRatio;
    ctx.stroke();

    // Bright leading tip on each motion arc
    const leadStart = sh.returning ? a0 - 0.45 : a0 + 1.0;
    const leadEnd = sh.returning ? a0 : a0 + 1.45;
    ctx.beginPath();
    ctx.arc(0, 0, streakR, Math.min(leadStart, leadEnd), Math.max(leadStart, leadEnd));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.95 * lifeRatio;
    ctx.stroke();
  }

  // Trailing pixel sparks opposite velocity
  const spd = Math.hypot(sh.vx, sh.vy);
  if (spd > 15) {
    const ux = -sh.vx / spd;
    const uy = -sh.vy / spd;
    for (let k = 0; k < 2; k++) {
      const dist = r + 6 + k * 7 + ((Math.floor(now / 45) + k * 3) % 5);
      const jitter = (k === 0 ? 1 : -1) * 4;
      ctx.globalAlpha = (0.85 - k * 0.25) * lifeRatio;
      drawPixelSpark(
        ctx,
        ux * dist - uy * jitter,
        uy * dist + ux * jitter,
        k === 0 ? 3 : 2,
        k === 0 ? '#ffffff' : sh.colorCore
      );
    }
  }

  ctx.globalAlpha = 1;
  ctx.rotate(spin);

  // Outer octagonal-round pixel shield silhouette with crisp #0f172a ink border
  const drawOctagon = (rad: number) => {
    const c = rad * 0.92;
    const s = rad * 0.42;
    ctx.beginPath();
    ctx.moveTo(c, -s);
    ctx.lineTo(c, s);
    ctx.lineTo(s, c);
    ctx.lineTo(-s, c);
    ctx.lineTo(-c, s);
    ctx.lineTo(-c, -s);
    ctx.lineTo(-s, -c);
    ctx.lineTo(s, -c);
    ctx.closePath();
  };

  // Dark #0f172a outer border
  drawOctagon(r + 2);
  ctx.fillStyle = INK;
  ctx.fill();

  // Metallic outer rim (beveled steel tones)
  drawOctagon(r);
  ctx.fillStyle = '#cbd5e1';
  ctx.fill();

  // Subtle lower-right metallic shadow half on rim
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.94, 0.15, Math.PI * 0.85);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Inner ink divider ring
  drawOctagon(r * 0.76);
  ctx.fillStyle = INK;
  ctx.fill();

  // Painted shield face plate
  drawOctagon(r * 0.67);
  ctx.fillStyle = sh.colorOuter;
  ctx.fill();

  // 4 cardinal metallic rivets on the rim
  const rivetD = Math.round(r * 0.84);
  rect(ctx, rivetD - 1, -1, 2, 2, '#f8fafc');
  rect(ctx, -rivetD - 1, -1, 2, 2, '#f8fafc');
  rect(ctx, -1, rivetD - 1, 2, 2, '#f8fafc');
  rect(ctx, -1, -rivetD - 1, 2, 2, '#f8fafc');

  // Glowing pixel star / crest center
  const starR = Math.max(4, Math.round(r * 0.44));
  const starW = Math.max(2, Math.round(r * 0.18));
  rect(ctx, -starR - 1, -starW - 1, starR * 2 + 2, starW * 2 + 2, INK);
  rect(ctx, -starW - 1, -starR - 1, starW * 2 + 2, starR * 2 + 2, INK);
  rect(ctx, -starR, -starW, starR * 2, starW * 2, sh.colorCore);
  rect(ctx, -starW, -starR, starW * 2, starR * 2, sh.colorCore);

  // Pure white boss core (pulses slightly larger when returning)
  const coreSz = sh.returning ? Math.max(4, Math.round(r * 0.28)) : Math.max(3, Math.round(r * 0.2));
  rect(ctx, -Math.floor(coreSz * 0.5), -Math.floor(coreSz * 0.5), coreSz, coreSz, '#ffffff');
  } finally {
    ctx.restore();
  }
}

export interface GrapplingHookState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: 'extend' | 'pull' | 'retract';
  targetEnemyId: string | null;
  anchorX: number;
  anchorY: number;
  lifeMs: number;
  colorOuter: string;
  colorCore: string;
}

/**
 * Renders a taut pixel-art grappling chain from (px, py - 18) to (hook.x, hook.y),
 * a 3-pronged barbed pixel grappling claw at the tip, and a bright lock-on spark when pulling.
 */
export function drawGrapplingHook(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  hook: GrapplingHookState,
  now: number
): void {
  if (!hook.active) return;

  const ox = px;
  const oy = py - 18;
  const hx = hook.x;
  const hy = hook.y;
  const dx = hx - ox;
  const dy = hy - oy;
  const dist = Math.hypot(dx, dy);
  const ang = dist > 0.5 ? Math.atan2(dy, dx) : Math.atan2(hook.vy, hook.vx || 1);

  ctx.save();
  try {
  // 1. Taut pixel chain links from launcher (ox, oy) to claw (hx, hy)
  if (dist > 4) {
    const linkStep = 7;
    const count = Math.max(1, Math.floor(dist / linkStep));
    const ux = dx / dist;
    const uy = dy / dist;
    const perpX = -uy;
    const perpY = ux;
    const vibAmp = hook.state === 'pull' ? 0 : 1.4;

    for (let i = 0; i < count; i++) {
      const f = (i + 0.5) / count;
      const sway = vibAmp > 0 ? Math.sin(f * Math.PI) * Math.sin(now * 0.04 + i * 0.9) * vibAmp : 0;
      const lx = ox + dx * f + perpX * sway;
      const ly = oy + dy * f + perpY * sway;

      ctx.save();
      try {
        ctx.translate(Math.round(lx), Math.round(ly));
        ctx.rotate(ang);
        if (i % 2 === 0) {
          // Metallic horizontal chain link with #0f172a outline
          rect(ctx, -4, -3, 8, 6, INK);
          rect(ctx, -3, -2, 6, 4, '#cbd5e1');
          rect(ctx, -2, -1, 4, 2, INK);
          rect(ctx, -3, -2, 5, 1, '#f8fafc');
        } else {
          // Energy-infused connector link
          rect(ctx, -3, -2, 6, 4, INK);
          rect(ctx, -2, -1, 4, 2, hook.state === 'pull' ? hook.colorCore : '#94a3b8');
        }
      } finally {
        ctx.restore();
      }
    }
  }

  // Launcher cuff glint at player hand origin
  rect(ctx, Math.round(ox) - 3, Math.round(oy) - 3, 6, 6, INK);
  rect(ctx, Math.round(ox) - 2, Math.round(oy) - 2, 4, 4, hook.colorOuter);
  rect(ctx, Math.round(ox) - 1, Math.round(oy) - 1, 2, 2, '#ffffff');

  // 2. Three-pronged pixel barbed grappling claw at (hx, hy)
  ctx.save();
  try {
    ctx.translate(Math.round(hx), Math.round(hy));
    ctx.rotate(ang);

    // Claw collar / shank
    rect(ctx, -9, -4, 11, 8, INK);
    rect(ctx, -8, -3, 9, 6, '#94a3b8');
    rect(ctx, -7, -2, 3, 4, hook.colorOuter);
    rect(ctx, -3, -2, 4, 2, '#f8fafc');

    // Central forward barbed prong
    ctx.beginPath();
    ctx.moveTo(1, -3);
    ctx.lineTo(13, 0);
    ctx.lineTo(1, 3);
    ctx.closePath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    rect(ctx, 7, -1, 4, 2, '#ffffff');

    // Upper & lower swept barbed grappling prongs
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, sgn * 2);
      ctx.lineTo(7, sgn * 9);
      ctx.lineTo(-1, sgn * 12);
      ctx.lineTo(-3, sgn * 10);
      ctx.lineTo(2, sgn * 7);
      ctx.lineTo(-3, sgn * 3);
      ctx.closePath();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();

      // Neon barb highlight edge
      rect(ctx, 3, sgn > 0 ? 7 : -9, 3, 2, hook.colorCore);
      rect(ctx, -1, sgn > 0 ? 10 : -11, 2, 2, '#ffffff');
    }
  } finally {
    ctx.restore();
  }

  // 3. Bright anchor lock-on spark when pulling
  if (hook.state === 'pull') {
    const pulse = 0.8 + Math.sin(now * 0.03) * 0.25;
    const ax = Math.round(hx);
    const ay = Math.round(hy);

    // Pulsing lock-on diamond ring
    const ringR = Math.round(13 * pulse);
    ctx.beginPath();
    ctx.moveTo(ax, ay - ringR);
    ctx.lineTo(ax + ringR, ay);
    ctx.lineTo(ax, ay + ringR);
    ctx.lineTo(ax - ringR, ay);
    ctx.closePath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = hook.colorOuter;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Bright center starburst & corner lock ticks
    drawPixelStarburst(ctx, ax, ay, Math.round(10 * pulse), '#ffffff', hook.colorCore);

    const b = ringR + 3;
    rect(ctx, ax - b - 1, ay - 2, 4, 4, INK);
    rect(ctx, ax - b, ay - 1, 2, 2, '#ffffff');
    rect(ctx, ax + b - 3, ay - 2, 4, 4, INK);
    rect(ctx, ax + b - 2, ay - 1, 2, 2, '#ffffff');
  }
  } finally {
    ctx.restore();
  }
}

/**
 * Renders a crisp pixel neon skateboard under (px, py) that tilts with vx,
 * executes a smooth 360° spin during kickflipMs > 0, spins its 2 pixel wheels,
 * and trails blazing speed-streak lines behind the tail when turboActive.
 */
export function drawRidingSkateboard(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  vx: number,
  grounded: boolean,
  turboActive: boolean,
  kickflipMs: number,
  colorOuter: string,
  colorCore: string,
  now: number
): void {
  const dir = vx < -6 ? -1 : 1;
  const speedAbs = Math.abs(vx);

  ctx.save();
  try {
  ctx.translate(Math.round(px), Math.round(py));

  // Ground contact shadow when grounded
  if (grounded) {
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(0, 7, 17, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Turbo blazing speed-streak lines behind the tail
  if (turboActive) {
    const tailDir = -dir;
    const flick = Math.sin(now * 0.045) * 4;
    const streakYs = [-4, 0, 4];
    for (let i = 0; i < streakYs.length; i++) {
      const sy = streakYs[i];
      const len = (24 + (i === 1 ? 14 : 4) + flick * (i % 2 === 0 ? 1 : -1)) * (speedAbs > 40 ? 1.15 : 0.9);
      const sx0 = tailDir * 15;
      const sx1 = tailDir * (15 + len);

      ctx.strokeStyle = INK;
      ctx.lineWidth = i === 1 ? 6 : 4;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(sx0, sy);
      ctx.lineTo(sx1, sy);
      ctx.stroke();

      ctx.strokeStyle = i === 1 ? colorCore : colorOuter;
      ctx.lineWidth = i === 1 ? 3.5 : 2.2;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.moveTo(sx0, sy);
      ctx.lineTo(sx1, sy);
      ctx.stroke();

      if (i === 1) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx0, sy);
        ctx.lineTo(tailDir * (15 + len * 0.65), sy);
        ctx.stroke();
      }
    }

    // Neon exhaust pixel sparks behind tail
    for (let k = 0; k < 3; k++) {
      const phase = ((now * 0.06 + k * 9) % 24);
      const ex = tailDir * (18 + phase);
      const ey = -2 + ((k * 5 + Math.floor(now / 60)) % 7) - 2;
      ctx.globalAlpha = Math.max(0.25, 1 - phase / 24);
      drawPixelSpark(ctx, ex, ey, k === 0 ? 3 : 2, k === 0 ? '#ffffff' : colorCore);
    }
    ctx.globalAlpha = 1;
  }

  // Board tilt with horizontal velocity + smooth 360° kickflip spin when kickflipMs > 0
  const baseTilt = grounded
    ? Math.max(-0.08, Math.min(0.08, vx * 0.00022))
    : Math.max(-0.26, Math.min(0.26, vx * 0.00055));
  const kickAngle = kickflipMs > 0 ? -(kickflipMs / 360) * Math.PI * 2 * dir : 0;

  // Kickflip spin-swoosh highlight arc when flipping
  if (kickflipMs > 0) {
    ctx.strokeStyle = colorCore;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, 18, kickAngle - 1.1, kickAngle + 0.4);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.rotate(baseTilt + kickAngle);

  // Upturned nose & tail pixel skateboard deck
  // Outer #0f172a outline silhouette
  ctx.beginPath();
  ctx.moveTo(-18, -3);
  ctx.lineTo(-13, 0);
  ctx.lineTo(13, 0);
  ctx.lineTo(18, -3);
  ctx.lineTo(19, 0);
  ctx.lineTo(14, 4);
  ctx.lineTo(-14, 4);
  ctx.lineTo(-19, 0);
  ctx.closePath();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Vibrant neon under-deck fill
  ctx.fillStyle = colorOuter;
  ctx.fill();

  // Dark grip-tape top deck surface
  rect(ctx, -13, -1, 26, 2, '#1e293b');
  rect(ctx, -17, -3, 4, 2, '#1e293b');
  rect(ctx, 13, -3, 4, 2, '#1e293b');

  // Bright neon grip stripe & center specular glint
  rect(ctx, -11, 0, 22, 2, colorCore);
  rect(ctx, -5, 0, 10, 1, '#ffffff');
  // Nose & tail accent tips
  rect(ctx, dir > 0 ? 14 : -17, -2, 3, 2, turboActive ? '#ffffff' : colorCore);

  // Metallic trucks
  rect(ctx, -11, 3, 4, 2, INK);
  rect(ctx, -10, 3, 2, 2, '#94a3b8');
  rect(ctx, 7, 3, 4, 2, INK);
  rect(ctx, 8, 3, 2, 2, '#94a3b8');

  // 2 spinning pixel wheels
  const wheelSpin = now * (0.012 + Math.min(0.035, speedAbs * 0.00012)) * dir;
  for (const wx of [-9, 9]) {
    ctx.save();
    try {
      ctx.translate(wx, 5);
      rect(ctx, -3, -3, 6, 6, INK);
      rect(ctx, -2, -2, 4, 4, turboActive ? colorCore : '#f8fafc');
      ctx.rotate(wheelSpin);
      rect(ctx, -2, 0, 4, 1, colorOuter);
      rect(ctx, 0, -1, 1, 2, INK);
    } finally {
      ctx.restore();
    }
  }
  } finally {
    ctx.restore();
  }
}

export interface CameraFlashConeVfx {
  x: number;
  y: number;
  angle: number;
  radius: number;
  life: number;
  maxLife: number;
  colorOuter: string;
}

/**
 * Renders a bounded directional camera flash cone (never full-screen!)
 * with warm amber/white layered flash wedges, crisp camera viewfinder
 * corner brackets [ + ], and a shutter starburst at the lens origin.
 */
export function drawCameraFlashCone(
  ctx: CanvasRenderingContext2D,
  fl: CameraFlashConeVfx,
  now: number
): void {
  if (
    !Number.isFinite(fl.x) ||
    !Number.isFinite(fl.y) ||
    !Number.isFinite(fl.angle) ||
    !Number.isFinite(fl.life)
  ) {
    return;
  }
  const safeNow = Number.isFinite(now) ? Math.max(0, now) : 0;
  const reducedMotion = isPixelcoreReducedMotion();
  const maxLife = Math.max(1, Number.isFinite(fl.maxLife) ? fl.maxLife : 1);
  const t = Math.max(0, Math.min(1, fl.life / maxLife));
  if (t <= 0.01) return;

  const progress = 1 - t;
  // Strictly bounded cone radius (never full-screen)
  const safeRadius = Number.isFinite(fl.radius) ? fl.radius : 120;
  const coneR = Math.max(36, Math.min(420, safeRadius)) * (0.86 + progress * 0.14);
  const halfFov = 0.44; // ~50° directional camera flash fan
  const flashGain = reducedMotion ? 0.55 : 1;

  ctx.save();
  try {
  ctx.translate(fl.x, fl.y);
  ctx.rotate(fl.angle);

  // 1. Directional translucent amber / colorOuter flash fan (outer layer)
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, coneR, -halfFov, halfFov);
  ctx.closePath();
  ctx.fillStyle = fl.colorOuter || '#f59e0b';
  ctx.globalAlpha = t * 0.24 * flashGain;
  ctx.fill();

  // Warm amber mid flash cone
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, coneR * 0.88, -halfFov * 0.84, halfFov * 0.84);
  ctx.closePath();
  ctx.fillStyle = '#fef3c7';
  ctx.globalAlpha = t * 0.34 * flashGain;
  ctx.fill();

  // Bright white inner flash core concentrated near lens
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, coneR * 0.64, -halfFov * 0.6, halfFov * 0.6);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = t * 0.48 * flashGain;
  ctx.fill();

  // Crisp cone edge rim lines & internal shutter light rays
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = t * 0.68 * flashGain;
  for (const rayA of [-halfFov, -halfFov * 0.35, 0, halfFov * 0.35, halfFov]) {
    const rLen = rayA === 0 ? coneR * 0.96 : coneR * (Math.abs(rayA) >= halfFov ? 1.0 : 0.82);
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(Math.cos(rayA) * rLen, Math.sin(rayA) * rLen);
    ctx.stroke();
  }

  // 2. Crisp camera viewfinder corner brackets [  +  ] projected inside the cone
  const vfDist = coneR * 0.58;
  const vfHalfW = Math.max(16, Math.min(46, coneR * 0.2));
  const vfHalfH = Math.max(14, Math.min(38, coneR * 0.17));
  const brLen = Math.max(6, Math.round(vfHalfH * 0.45));
  const brThick = 2;

  ctx.save();
  try {
    ctx.translate(Math.round(vfDist), 0);
    ctx.globalAlpha = Math.min(1, t * 1.25);

    // Four L-shaped viewfinder corners with dark #0f172a outline backing
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const cx = Math.round(sx * vfHalfW);
        const cy = Math.round(sy * vfHalfH);
        const hx = sx < 0 ? cx : cx - brLen;
        const vy = sy < 0 ? cy : cy - brLen;

        // Ink backing
        rect(ctx, hx - 1, cy - 1, brLen + 2, brThick + 2, INK);
        rect(ctx, cx - 1, vy - 1, brThick + 2, brLen + 2, INK);
        // Bright viewfinder bracket
        rect(ctx, hx, cy, brLen, brThick, '#ffffff');
        rect(ctx, cx, vy, brThick, brLen, '#ffffff');
      }
    }

    // Central viewfinder focus reticle [ + ]
    rect(ctx, -6, -2, 12, 4, INK);
    rect(ctx, -2, -6, 4, 12, INK);
    rect(ctx, -5, -1, 10, 2, '#facc15');
    rect(ctx, -1, -5, 2, 10, '#facc15');
    rect(ctx, -1, -1, 2, 2, '#ffffff');

    // Tiny AF-lock indicator pip on top-left corner of viewfinder (steady when reduced motion is enabled)
    if (reducedMotion || Math.floor(safeNow / 65) % 2 === 0 || t > 0.6) {
      rect(ctx, -vfHalfW + 3, -vfHalfH + 3, 4, 4, INK);
      rect(ctx, -vfHalfW + 4, -vfHalfH + 4, 2, 2, fl.colorOuter || '#ef4444');
    }
  } finally {
    ctx.restore();
  }

  // 3. Shutter flash starburst at the lens origin (0, 0)
  const starArm = Math.max(8, Math.round((14 + t * 14) * Math.min(1.4, coneR / 110)));
  ctx.globalAlpha = Math.min(1, t * 1.35 * flashGain);

  // Diagonal amber starburst rays
  const diagLen = starArm * 0.72;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-diagLen, -diagLen);
  ctx.lineTo(diagLen, diagLen);
  ctx.moveTo(-diagLen, diagLen);
  ctx.lineTo(diagLen, -diagLen);
  ctx.stroke();

  ctx.strokeStyle = fl.colorOuter || '#facc15';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Crisp cardinal pixel starburst at lens
  drawPixelStarburst(ctx, 0, 0, starArm, '#ffffff', '#fde047');
  } finally {
    ctx.restore();
  }
}
