import { rect } from './pixelRenderer';

export type PixelfxKind =
  | 'dashCone'          // Directional Shadow Dash sonic-boom cone + speed ribbon + stepped air smoke
  | 'doubleJumpWings'   // Symmetric pixel-art air-wing double-jump burst + rising feather/spark pixels
  | 'jumpSmoke'         // Ground jump twin rolling pixel dust puffs kicking outward
  | 'landSmoke'         // Heavy landing wide stepped smoke wave + bouncing pixel pebbles
  | 'weaponExplosion'   // Pixelfx billowing 3-tone fireball/energy explosion -> hollowing smoke ring + embers
  | 'magicNova'         // Pixelfx rotating 8-point pixel starburst + expanding dithered rune ring + floating sparks
  | 'critImpact';       // Pixelfx razor diagonal pixel cross-flash + comic POW spark clusters + white core

export interface PixelfxEffectEntity {
  kind: PixelfxKind;
  x: number;
  y: number;
  angle: number;        // Facing/direction angle in radians (e.g. 0 or Math.PI for dash, aimAngle for impacts)
  colorOuter: string;
  colorCore: string;
  scale: number;        // 0.7..1.8
  life: number;
  maxLife: number;
  seed: number;         // Deterministic per-instance seed so no jitter between frames
}

const OUTLINE = '#0f172a';
const WHITE = '#ffffff';
const SMOKE_LIGHT = '#e2e8f0';
const SMOKE_MID = '#94a3b8';
const SMOKE_DARK = '#475569';

const snap = (v: number): number => Math.round(v / 2) * 2;

const clamp = (v: number, min: number, max: number): number =>
  v < min ? min : v > max ? max : v;

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

/** Deterministic per-instance PRNG in [0, 1) keyed by fx.seed and integer salt */
function seeded(seed: number, salt: number): number {
  const s = Math.floor(seed * 9973) | 0;
  let n = Math.imul(s ^ 0x9e3779b9, 2654435761);
  n = Math.imul(n ^ Math.imul(salt + 1, 374761393), 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Single 2px-snapped pixel block */
function px2(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  rect(ctx, snap(x), snap(y), 2, 2, color);
}

/** 4x4 snapped pixel chunk with optional crisp 2px dark shadow rim */
function px4(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  outline = false
): void {
  const sx = snap(x);
  const sy = snap(y);
  if (outline) {
    rect(ctx, sx - 2, sy, 8, 4, OUTLINE);
    rect(ctx, sx, sy - 2, 4, 8, OUTLINE);
  }
  rect(ctx, sx, sy, 4, 4, color);
}

/** Snapped pixel-art circle/disc using horizontal 2px scanlines (rc = radius in 2px cells) */
function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rc: number,
  color: string
): void {
  if (rc < 0) return;
  const scx = snap(cx);
  const scy = snap(cy);
  if (rc === 0) {
    rect(ctx, scx, scy, 2, 2, color);
    return;
  }
  const rSq = (rc + 0.25) * (rc + 0.25);
  for (let ry = -rc; ry <= rc; ry++) {
    const rem = rSq - ry * ry;
    if (rem < 0) continue;
    const span = Math.floor(Math.sqrt(rem));
    rect(ctx, scx - span * 2, scy + ry * 2, (span * 2 + 1) * 2, 2, color);
  }
}

/** Exact pixel-art hollow ring: Disc(outerCells) \ Disc(innerCells) */
function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerCells: number,
  innerCells: number,
  color: string
): void {
  if (outerCells < 0) return;
  if (innerCells < 0) {
    drawPixelDisc(ctx, cx, cy, outerCells, color);
    return;
  }
  if (innerCells >= outerCells) return;
  const scx = snap(cx);
  const scy = snap(cy);
  const oSq = (outerCells + 0.25) * (outerCells + 0.25);
  const iSq = (innerCells + 0.25) * (innerCells + 0.25);
  for (let ry = -outerCells; ry <= outerCells; ry++) {
    const oRem = oSq - ry * ry;
    if (oRem < 0) continue;
    const oSpan = Math.floor(Math.sqrt(oRem));
    const iRem = iSq - ry * ry;
    if (iRem < 0) {
      rect(ctx, scx - oSpan * 2, scy + ry * 2, (oSpan * 2 + 1) * 2, 2, color);
    } else {
      const iSpan = Math.floor(Math.sqrt(iRem));
      const segCells = oSpan - iSpan;
      if (segCells > 0) {
        rect(ctx, scx - oSpan * 2, scy + ry * 2, segCells * 2, 2, color);
        rect(ctx, scx + (iSpan + 1) * 2, scy + ry * 2, segCells * 2, 2, color);
      }
    }
  }
}

/** Crisp pixel-snapped diamond using horizontal 2px scanlines */
function drawPixelDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rxCells: number,
  ryCells: number,
  color: string
): void {
  const scx = snap(cx);
  const scy = snap(cy);
  if (rxCells <= 0 || ryCells <= 0) {
    rect(ctx, scx, scy, 2, 2, color);
    return;
  }
  for (let ry = -ryCells; ry <= ryCells; ry++) {
    const span = Math.floor(rxCells * (1 - Math.abs(ry) / ryCells) + 0.001);
    rect(ctx, scx - span * 2, scy + ry * 2, (span * 2 + 1) * 2, 2, color);
  }
}

/**
 * Pixel-snapped stepped line on the 2px grid (fast-paths axis-aligned segments).
 * thicknessCells=1 -> 2px, thicknessCells=3 -> 6px centered symmetrically around thicknessCells=1.
 */
function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thicknessCells: number,
  color: string
): void {
  const sx0 = snap(x0);
  const sy0 = snap(y0);
  const sx1 = snap(x1);
  const sy1 = snap(y1);
  const tc = Math.max(1, Math.round(thicknessCells));
  const thick = tc * 2;
  const off = Math.floor((tc - 1) / 2) * 2;

  if (sy0 === sy1) {
    const minX = Math.min(sx0, sx1);
    rect(ctx, minX - off, sy0 - off, Math.abs(sx1 - sx0) + thick, thick, color);
    return;
  }
  if (sx0 === sx1) {
    const minY = Math.min(sy0, sy1);
    rect(ctx, sx0 - off, minY - off, thick, Math.abs(sy1 - sy0) + thick, color);
    return;
  }

  const dx = sx1 - sx0;
  const dy = sy1 - sy0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy)) / 2;
  let lastX = Number.NaN;
  let lastY = Number.NaN;
  for (let i = 0; i <= steps; i++) {
    const px = snap(sx0 + (dx * i) / steps);
    const py = snap(sy0 + (dy * i) / steps);
    if (px === lastX && py === lastY) continue;
    lastX = px;
    lastY = py;
    rect(ctx, px - off, py - off, thick, thick, color);
  }
}

/**
 * Reusable pixelfx stepped cartoon smoke puff:
 *  - stage 0..0.44: solid outlined puff with underside shading + top highlight crescent
 *  - stage 0.44..0.78: hollowing smoke ring
 *  - stage 0.78..1.0: crisp 2px pixel-dither flecks
 */
function drawSteppedSmokePuff(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radiusPx: number,
  stage: number,
  seed: number,
  salt: number,
  bodyColor: string,
  highlightColor: string,
  midRingColor: string
): void {
  const p = clamp01(stage);
  if (p >= 1) return;
  const rc = Math.max(1, Math.round(radiusPx / 2));

  if (p < 0.44) {
    drawPixelDisc(ctx, cx, cy, rc + 1, OUTLINE);
    drawPixelDisc(ctx, cx, cy + 2, rc, OUTLINE); // extra bottom weight
    drawPixelDisc(ctx, cx, cy, rc, bodyColor);
    if (rc >= 2) {
      drawPixelDisc(ctx, cx - 2, cy - 2, rc - 1, highlightColor);
    } else {
      px2(ctx, cx, cy - 2, highlightColor);
    }
    return;
  }

  if (p < 0.78) {
    const tHollow = (p - 0.44) / 0.34;
    const inner = Math.max(0, Math.floor(rc * (0.28 + 0.52 * tHollow)));
    const outer = Math.max(inner + 1, rc);
    // Dark underside rim + hollowing midtone smoke ring
    drawPixelRing(ctx, cx, cy + 2, outer, Math.max(0, inner), OUTLINE);
    drawPixelRing(ctx, cx, cy, outer, inner, midRingColor);
    if (tHollow < 0.55) {
      px2(ctx, cx - outer * 2 + 2, cy - outer * 2 + 2, highlightColor);
      px2(ctx, cx, cy - outer * 2, highlightColor);
    }
    return;
  }

  // Stepped dither breakdown into 2px disappearing pixel flecks
  const tDith = (p - 0.78) / 0.22;
  const fleckCount = 5;
  const rad = rc * 2;
  for (let i = 0; i < fleckCount; i++) {
    const threshold = 0.25 + seeded(seed, salt + i * 7) * 0.72;
    if (tDith > threshold) continue;
    const ang = (i / fleckCount) * Math.PI * 2 + seeded(seed, salt + i * 13) * 0.9;
    const dist = rad * (0.85 + 0.45 * tDith);
    const fx = cx + Math.cos(ang) * dist;
    const fy = cy + Math.sin(ang) * dist - tDith * 3;
    px2(ctx, fx, fy + 2, OUTLINE);
    px2(ctx, fx, fy, i % 2 === 0 ? midRingColor : bodyColor);
  }
}

/**
 * 1. dashCone:
 * Directional Shadow Dash sonic-boom cone + speed ribbon + stepped air smoke
 */
function drawDashCone(
  ctx: CanvasRenderingContext2D,
  fx: PixelfxEffectEntity,
  p: number,
  s: number,
  tick: number
): void {
  const cos = Math.cos(fx.angle);
  const sin = Math.sin(fx.angle);
  // Backward along -angle, plus perpendicular axis
  const bx = -cos;
  const by = -sin;
  const px = -sin;
  const py = cos;

  const toX = (alongBack: number, perp: number) => alongBack * bx + perp * px;
  const toY = (alongBack: number, perp: number) => alongBack * by + perp * py;

  // --- Frame 0..0.32: Blazing white-hot directional wedge/cone + vertical sonic shock-oval rim ---
  if (p < 0.34) {
    const t = clamp01(p / 0.34);
    const coneLen = (20 + 12 * t) * s;
    const maxHalfW = (11 + 5 * t) * s;
    const tipBack = -6 * s;
    const sliceCount = Math.max(5, Math.round(coneLen / 4));

    // Pass 1: #0f172a outline cone wedge
    for (let i = 0; i <= sliceCount; i++) {
      const f = i / sliceCount;
      const along = tipBack + f * coneLen;
      const hw = Math.max(2, f * maxHalfW) + 2;
      drawPixelLine(
        ctx,
        toX(along, -hw),
        toY(along, -hw),
        toX(along, hw),
        toY(along, hw),
        2,
        OUTLINE
      );
    }

    // Pass 2: colorOuter wedge shell
    for (let i = 0; i <= sliceCount; i++) {
      const f = i / sliceCount;
      const along = tipBack + f * coneLen;
      const hw = Math.max(1, f * maxHalfW);
      drawPixelLine(
        ctx,
        toX(along, -hw),
        toY(along, -hw),
        toX(along, hw),
        toY(along, hw),
        1,
        fx.colorOuter
      );
    }

    // Pass 3: colorCore inner chevron
    const coreSlices = Math.max(4, Math.floor(sliceCount * 0.78));
    for (let i = 0; i <= coreSlices; i++) {
      const f = i / Math.max(1, coreSlices);
      const along = tipBack + 2 + f * (coneLen * 0.72);
      const hw = Math.max(1, f * maxHalfW * 0.62);
      drawPixelLine(
        ctx,
        toX(along, -hw),
        toY(along, -hw),
        toX(along, hw),
        toY(along, hw),
        1,
        fx.colorCore
      );
    }

    // Pass 4: Pure-white blazing inner spearhead hotspot (frames 0..0.24)
    if (p < 0.24) {
      drawPixelLine(
        ctx,
        toX(tipBack + 2, 0),
        toY(tipBack + 2, 0),
        toX(tipBack + coneLen * 0.56, 0),
        toY(tipBack + coneLen * 0.56, 0),
        2,
        WHITE
      );
      drawPixelLine(
        ctx,
        toX(tipBack + coneLen * 0.35, -maxHalfW * 0.32),
        toY(tipBack + coneLen * 0.35, -maxHalfW * 0.32),
        toX(tipBack + coneLen * 0.35, maxHalfW * 0.32),
        toY(tipBack + coneLen * 0.35, maxHalfW * 0.32),
        1,
        WHITE
      );
    }

    // Vertical sonic shock-oval rim perpendicular to dash vector
    const ovalCenter = (5 + 9 * t) * s;
    const ovalRx = (3 + 2 * t) * s;
    const ovalRy = (11 + 9 * t) * s;
    const ringPts = 16;
    for (let i = 0; i < ringPts; i++) {
      const a = (i / ringPts) * Math.PI * 2;
      const along = ovalCenter + Math.cos(a) * ovalRx;
      const perp = Math.sin(a) * ovalRy;
      const wx = toX(along, perp);
      const wy = toY(along, perp);
      px4(ctx, wx - 2, wy - 2, OUTLINE, false);
    }
    for (let i = 0; i < ringPts; i++) {
      const a = (i / ringPts) * Math.PI * 2;
      const along = ovalCenter + Math.cos(a) * ovalRx;
      const perp = Math.sin(a) * ovalRy;
      const wx = toX(along, perp);
      const wy = toY(along, perp);
      const isHotEdge = Math.abs(Math.sin(a)) > 0.72 && p < 0.2;
      px2(ctx, wx, wy, isHotEdge ? WHITE : fx.colorCore);
    }
  }

  // --- Frame 0.18..0.86: Three stepped horizontal speed-ribbon streaks + 2 rolling pixel smoke puffs ---
  if (p >= 0.18 && p < 0.86) {
    const tRib = clamp01((p - 0.18) / 0.68);
    const ease = 1 - (1 - tRib) * (1 - tRib);
    const ribbonSpecs: ReadonlyArray<{
      perp: number;
      start: number;
      len: number;
      color: string;
      thick: number;
      endFade: number;
    }> = [
      { perp: -8 * s, start: (4 + 14 * ease) * s, len: (24 - 14 * tRib) * s, color: fx.colorOuter, thick: 1, endFade: 0.84 },
      { perp: 8 * s, start: (6 + 15 * ease) * s, len: (22 - 13 * tRib) * s, color: fx.colorOuter, thick: 1, endFade: 0.82 },
      { perp: 0, start: (2 + 12 * ease) * s, len: (34 - 18 * tRib) * s, color: fx.colorCore, thick: tRib < 0.45 ? 2 : 1, endFade: 0.86 },
    ];

    for (let r = 0; r < ribbonSpecs.length; r++) {
      const spec = ribbonSpecs[r];
      if (tRib > spec.endFade) continue;
      const x0 = toX(spec.start, spec.perp);
      const y0 = toY(spec.start, spec.perp);
      const x1 = toX(spec.start + Math.max(4, spec.len), spec.perp);
      const y1 = toY(spec.start + Math.max(4, spec.len), spec.perp);

      // Crisp #0f172a underside/rim backing
      drawPixelLine(ctx, x0, y0 + 2, x1, y1 + 2, spec.thick, OUTLINE);

      // Stepped break-up into trailing pixel chunks late in life
      if (tRib < 0.56) {
        drawPixelLine(ctx, x0, y0, x1, y1, spec.thick, spec.color);
      } else {
        const mid = spec.start + spec.len * 0.46;
        const gap = spec.start + spec.len * 0.68;
        drawPixelLine(ctx, x0, y0, toX(mid, spec.perp), toY(mid, spec.perp), 1, spec.color);
        drawPixelLine(ctx, toX(gap, spec.perp), toY(gap, spec.perp), x1, y1, 1, spec.color);
      }
    }

    // Pure-white center razor streak (0.18..0.64)
    if (p < 0.64) {
      const tw = clamp01((p - 0.18) / 0.46);
      const wStart = (2 + 10 * tw) * s;
      const wEnd = wStart + (22 * (1 - tw * 0.65)) * s;
      drawPixelLine(ctx, toX(wStart, 0), toY(wStart, 0), toX(wEnd, 0), toY(wEnd, 0), 1, WHITE);
    }

    // 2 rolling stepped pixel smoke puffs drifting off top & bottom edges
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const jitterAlong = (seeded(fx.seed, 10 + i) - 0.5) * 6 * s;
      const jitterPerp = (seeded(fx.seed, 20 + i) - 0.5) * 3 * s;
      const along = (10 + 18 * ease) * s + jitterAlong;
      const perp = side * (9 + 9 * ease) * s + jitterPerp;
      const puffStage = clamp01(tRib * 1.05 + i * 0.08);
      drawSteppedSmokePuff(
        ctx,
        toX(along, perp),
        toY(along, perp),
        (5.5 + 2.5 * ease) * s,
        puffStage,
        fx.seed,
        30 + i * 17,
        SMOKE_LIGHT,
        WHITE,
        SMOKE_MID
      );
    }
  }

  // --- Frame 0.68..1.0: Dissolves into crisp 2px pixel-dither sparks ---
  if (p >= 0.68) {
    const td = clamp01((p - 0.68) / 0.32);
    const sparkCount = 10;
    for (let i = 0; i < sparkCount; i++) {
      const vanishAt = 0.28 + seeded(fx.seed, 50 + i) * 0.72;
      if (td > vanishAt) continue;
      const baseAlong = (6 + seeded(fx.seed, 70 + i) * 34) * s;
      const basePerp = (seeded(fx.seed, 90 + i) - 0.5) * 22 * s;
      const along = baseAlong + td * 10 * s;
      const perp = basePerp + Math.sign(basePerp || 1) * td * 5 * s;
      const sx = toX(along, perp);
      const sy = toY(along, perp);
      const colChoice = (i + tick) % 3;
      const col = colChoice === 0 ? WHITE : colChoice === 1 ? fx.colorCore : fx.colorOuter;
      if (i % 2 === 0) px2(ctx, sx, sy + 2, OUTLINE);
      px2(ctx, sx, sy, col);
    }
  }
}

/**
 * 2. doubleJumpWings:
 * Symmetric pixel-art air-wing double-jump burst + rising feather/spark pixels
 */
function drawDoubleJumpWings(
  ctx: CanvasRenderingContext2D,
  fx: PixelfxEffectEntity,
  p: number,
  s: number,
  tick: number
): void {
  const easeOut = 1 - (1 - p) * (1 - p);

  // --- Center white-hot ring pulse on frames 0..0.35 ---
  if (p < 0.36) {
    const tPulse = clamp01(p / 0.36);
    const rx = (7 + 13 * tPulse) * s;
    const ry = (2.5 + 3.5 * tPulse) * s;
    const pts = 14;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const px = Math.cos(a) * rx;
      const py = 2 * s + Math.sin(a) * ry;
      px2(ctx, px, py + 2, OUTLINE);
      px2(ctx, px, py, tPulse < 0.45 ? WHITE : fx.colorCore);
    }
    if (p < 0.16) {
      const barHalf = snap((6 + 6 * tPulse) * s);
      rect(ctx, -barHalf, snap(2 * s), barHalf * 2 + 2, 2, WHITE);
    }
  }

  // --- Symmetric twin curved pixel air-wings (4 stepped feather-bars per wing) ---
  if (p < 0.88) {
    const flapArc = Math.sin(clamp01(p * 1.18) * Math.PI * 0.78);
    const wingOpen = clamp01(p / 0.35);
    const fadeBreak = p > 0.64 ? clamp01((p - 0.64) / 0.24) : 0;

    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const side = sideIdx === 0 ? -1 : 1;
      const rootX = side * (4 + 6 * easeOut) * s;
      const rootY = (3 - 4 * easeOut) * s;

      // 4 stepped pixel feather-bars from primary upper wingtip down to inner secondary feather
      for (let f = 0; f < 4; f++) {
        const featherLen = (18 - f * 3.2) * s * (0.42 + 0.68 * flapArc);
        const startX = rootX + side * (f * 1.2) * s;
        const startY = rootY + f * 3.2 * s;
        const segs = Math.max(3, Math.round(featherLen / (3.5 * s)));

        for (let k = 0; k < segs; k++) {
          const u = k / Math.max(1, segs - 1);
          // Stepped pixel dissolution from inner root outward late in animation
          if (fadeBreak > 0 && u < fadeBreak * 0.85 && (k + f) % 2 === 0) continue;

          const reach = (k + 1) * (featherLen / segs) * (0.55 + 0.45 * wingOpen);
          // Curved upward wing sweep that flaps upward as progress advances
          const curveUp = -(Math.pow(u, 1.35) * (6 + 5 * flapArc) - f * 0.8 * u) * s;
          const sx = snap(startX + side * reach);
          const sy = snap(startY + curveUp);
          const segW = 4;
          const drawX = side > 0 ? sx : sx - segW + 2;

          // 1. Dark #0f172a underside rim
          rect(ctx, drawX, sy + 2, segW, 2, OUTLINE);
          if (k === segs - 1) {
            rect(ctx, side > 0 ? drawX + segW : drawX - 2, sy, 2, 2, OUTLINE);
          }

          // 2. colorOuter main feather body
          rect(ctx, drawX, sy, segW, 2, fx.colorOuter);

          // 3. colorCore bright upper edge
          if (f <= 2 || u > 0.35) {
            rect(ctx, drawX, sy - 2, segW, 2, fx.colorCore);
          }

          // 4. #ffffff bright tip highlight
          if (k === segs - 1 && (p < 0.62 || (tick + f) % 2 === 0)) {
            rect(ctx, side > 0 ? drawX + 2 : drawX, sy - 2, 2, 2, WHITE);
            if (p < 0.42) {
              rect(ctx, drawX, sy, 2, 2, WHITE);
            }
          }
        }
      }
    }
  }

  // --- Twin curling air-vortex puffs (0.16..0.92) ---
  if (p >= 0.16 && p < 0.92) {
    const tVort = clamp01((p - 0.16) / 0.76);
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const side = sideIdx === 0 ? -1 : 1;
      const vx = side * (16 + 13 * tVort) * s;
      const vy = (5 + Math.sin(tVort * 3.2) * 3 - tVort * 4) * s;
      drawSteppedSmokePuff(
        ctx,
        vx,
        vy,
        (4.5 + 1.5 * (1 - tVort * 0.3)) * s,
        tVort,
        fx.seed,
        120 + sideIdx * 19,
        fx.colorCore,
        WHITE,
        SMOKE_LIGHT
      );
    }
  }

  // --- 6 rising sparkle/feather pixels (0.2..1.0) ---
  if (p >= 0.2) {
    const tSp = clamp01((p - 0.2) / 0.8);
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const idx = i % 3;
      const lifeEnd = 0.65 + seeded(fx.seed, 160 + i) * 0.35;
      if (tSp > lifeEnd) continue;
      const sway = Math.sin(tSp * 5.2 + seeded(fx.seed, 170 + i) * 6.28) * 3 * s;
      const spX = side * (5 + idx * 7 + seeded(fx.seed, 180 + i) * 4) * s + sway;
      const spY = (3 - (8 + idx * 5 + tSp * 16) * (0.45 + 0.55 * tSp)) * s;
      const twinkle = (tick + i) % 3 === 0;

      if (twinkle && tSp < 0.72) {
        // Crisp 6px pixel '+' glint
        px2(ctx, spX - 2, spY, fx.colorCore);
        px2(ctx, spX + 2, spY, fx.colorCore);
        px2(ctx, spX, spY - 2, fx.colorCore);
        px2(ctx, spX, spY + 2, fx.colorCore);
        px2(ctx, spX, spY, WHITE);
      } else {
        px2(ctx, spX, spY + 2, OUTLINE);
        px2(ctx, spX, spY, i % 2 === 0 ? WHITE : fx.colorCore);
      }
    }
  }
}

/**
 * 3. jumpSmoke:
 * Ground jump twin rolling pixel dust puffs kicking outward
 */
function drawJumpSmoke(
  ctx: CanvasRenderingContext2D,
  fx: PixelfxEffectEntity,
  p: number,
  s: number
): void {
  const easeOut = 1 - Math.pow(1 - p, 2.3);

  // Quick ground foot-push flash bar on early frames
  if (p < 0.2) {
    const hw = snap((6 + 6 * (p / 0.2)) * s);
    rect(ctx, -hw, 0, hw * 2 + 2, 2, OUTLINE);
    rect(ctx, -hw + 2, -2, Math.max(2, hw * 2 - 2), 2, p < 0.1 ? WHITE : fx.colorCore);
  }

  // Left and right twin rolling multi-circle pixel dust clouds
  for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
    const side = sideIdx === 0 ? -1 : 1;
    const jX = (seeded(fx.seed, 200 + sideIdx) - 0.5) * 2.5 * s;
    const jY = (seeded(fx.seed, 210 + sideIdx) - 0.5) * 1.5 * s;

    // 3 overlapping lobes: lead main puff, rear low puff, upper curl wisp
    const lobes = [
      {
        x: side * (5 + 15 * easeOut) * s + jX,
        y: -(2.5 + 6.5 * easeOut) * s + jY,
        r: (4.2 + 3.0 * Math.sin(clamp01(p * 1.35) * Math.PI * 0.72)) * s,
        stage: clamp01(p * 1.02),
      },
      {
        x: side * (2 + 8.5 * easeOut) * s,
        y: -(1.5 + 3.5 * easeOut) * s,
        r: (3.6 + 1.8 * (1 - p * 0.45)) * s,
        stage: clamp01(p * 1.12 + 0.06),
      },
      {
        x: side * (4 + 11 * easeOut) * s - jX * 0.5,
        y: -(4.5 + 11 * easeOut) * s,
        r: (3.0 + 1.4 * (1 - p * 0.5)) * s,
        stage: clamp01(p * 1.18 + 0.04),
      },
    ];

    if (p < 0.4) {
      // Painter's pass so lobes merge into one cohesive cartoon pixel dust cloud!
      for (let i = 0; i < lobes.length; i++) {
        const rc = Math.max(1, Math.round(lobes[i].r / 2));
        drawPixelDisc(ctx, lobes[i].x, lobes[i].y, rc + 1, OUTLINE);
        drawPixelDisc(ctx, lobes[i].x, lobes[i].y + 2, rc, OUTLINE); // crisp #0f172a bottom shading
      }
      for (let i = 0; i < lobes.length; i++) {
        const rc = Math.max(1, Math.round(lobes[i].r / 2));
        drawPixelDisc(ctx, lobes[i].x, lobes[i].y, rc, i === 0 ? SMOKE_LIGHT : fx.colorCore);
      }
      for (let i = 0; i < lobes.length; i++) {
        const rc = Math.max(1, Math.round(lobes[i].r / 2));
        if (rc >= 2) {
          drawPixelDisc(ctx, lobes[i].x - side * 2, lobes[i].y - 2, rc - 1, i === 0 ? WHITE : SMOKE_LIGHT);
        }
      }
    } else {
      // Transition cleanly into hollowing midtone smoke rings -> 2px disappearing flecks
      for (let i = 0; i < lobes.length; i++) {
        drawSteppedSmokePuff(
          ctx,
          lobes[i].x,
          lobes[i].y,
          lobes[i].r,
          lobes[i].stage,
          fx.seed,
          220 + sideIdx * 31 + i * 11,
          SMOKE_LIGHT,
          WHITE,
          i === 0 ? SMOKE_MID : fx.colorOuter
        );
      }
    }
  }
}

/**
 * 4. landSmoke:
 * Heavy landing wide stepped smoke wave + bouncing pixel pebbles
 */
function drawLandSmoke(
  ctx: CanvasRenderingContext2D,
  fx: PixelfxEffectEntity,
  p: number,
  s: number
): void {
  const easeOut = 1 - Math.pow(1 - p, 2.5);

  // --- Central white impact bar on frames 0..0.25 ---
  if (p < 0.26) {
    const tBar = clamp01(p / 0.26);
    const halfW = snap((9 + 14 * tBar) * s);
    const barH = p < 0.13 ? 4 : 2;
    // Crisp #0f172a outer frame
    rect(ctx, -halfW - 2, -barH, halfW * 2 + 6, barH + 2, OUTLINE);
    // colorOuter impact wings
    rect(ctx, -halfW, -barH + 2, halfW * 2 + 2, Math.max(2, barH - 2), fx.colorOuter);
    // Pure white core strip
    const coreHalf = snap(halfW * (0.78 - 0.25 * tBar));
    rect(ctx, -coreHalf, -barH + 2, coreHalf * 2 + 2, Math.max(2, barH - 2), WHITE);
    // Tiny central upward splash tick on first impact frames
    if (p < 0.14) {
      rect(ctx, -2, -barH - 4, 6, 4, OUTLINE);
      rect(ctx, 0, -barH - 2, 2, 4, WHITE);
    }
  }

  // --- Wider stepped horizontal smoke wave shooting left & right along floor ---
  if (p >= 0.04 && p < 0.96) {
    const tWave = clamp01((p - 0.04) / 0.92);
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const side = sideIdx === 0 ? -1 : 1;
      const puffs = [
        // Front leading roller
        {
          x: side * (10 + 26 * easeOut) * s,
          y: -(3 + 5.5 * easeOut) * s,
          r: (5.2 + 2.4 * Math.sin(clamp01(tWave * 1.4) * Math.PI * 0.7)) * s,
          stage: clamp01(tWave * 1.02),
        },
        // Mid ground billow
        {
          x: side * (6 + 17 * easeOut) * s,
          y: -(2.5 + 3.5 * easeOut) * s,
          r: (4.4 + 1.8 * (1 - tWave * 0.35)) * s,
          stage: clamp01(tWave * 1.08 + 0.05),
        },
        // Rear low trail
        {
          x: side * (3 + 9 * easeOut) * s,
          y: -(2 + 1.5 * easeOut) * s,
          r: (3.2 + 1.2 * (1 - tWave * 0.5)) * s,
          stage: clamp01(tWave * 1.18 + 0.08),
        },
      ];

      if (tWave < 0.38) {
        // Unified heavy cartoon dust wave silhouette
        for (let i = 0; i < puffs.length; i++) {
          const rc = Math.max(1, Math.round(puffs[i].r / 2));
          drawPixelDisc(ctx, puffs[i].x, puffs[i].y, rc + 1, OUTLINE);
          drawPixelDisc(ctx, puffs[i].x, puffs[i].y + 2, rc, OUTLINE);
        }
        // Flat ground-contact shadow bar
        const innerX = snap(side * 4 * s);
        const outerX = snap(puffs[0].x);
        rect(ctx, Math.min(innerX, outerX), 0, Math.abs(outerX - innerX) + 4, 2, OUTLINE);

        for (let i = 0; i < puffs.length; i++) {
          const rc = Math.max(1, Math.round(puffs[i].r / 2));
          drawPixelDisc(ctx, puffs[i].x, puffs[i].y, rc, i === 0 ? SMOKE_LIGHT : fx.colorCore);
        }
        for (let i = 0; i < 2; i++) {
          const rc = Math.max(1, Math.round(puffs[i].r / 2));
          if (rc >= 2) {
            drawPixelDisc(ctx, puffs[i].x - side * 2, puffs[i].y - 2, rc - 1, WHITE);
          }
        }
      } else {
        for (let i = 0; i < puffs.length; i++) {
          drawSteppedSmokePuff(
            ctx,
            puffs[i].x,
            puffs[i].y,
            puffs[i].r,
            puffs[i].stage,
            fx.seed,
            300 + sideIdx * 37 + i * 13,
            SMOKE_LIGHT,
            WHITE,
            i === 0 ? SMOKE_MID : fx.colorOuter
          );
        }
      }
    }
  }

  // --- 4 parabolic bouncing 2px/4px pixel pebbles ---
  if (p >= 0.04 && p < 0.96) {
    const tp = clamp01((p - 0.04) / 0.92);
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      const isBig = i % 2 === 0;
      const vx = (14 + seeded(fx.seed, 350 + i) * 18) * s;
      const peakH = (9 + seeded(fx.seed, 360 + i) * 8) * s;
      const x = side * (4 * s + vx * tp);

      // Two-hop parabolic bounce (first big arc 0..0.64, second rebound 0.64..1.0)
      let hopY: number;
      if (tp < 0.64) {
        const u = tp / 0.64;
        hopY = -4 * peakH * u * (1 - u);
      } else {
        const u = (tp - 0.64) / 0.36;
        hopY = -4 * (peakH * 0.38) * u * (1 - u);
      }

      if (tp > 0.88 && i % 2 === 1) continue;

      const sx = snap(x);
      const sy = snap(hopY - (isBig ? 2 : 0));
      if (isBig) {
        // 4x4 pebble with crisp #0f172a shadow & top-left highlight
        rect(ctx, sx, sy + 2, 4, 4, OUTLINE);
        rect(ctx, sx + 2, sy, 4, 4, OUTLINE);
        rect(ctx, sx, sy, 4, 4, SMOKE_DARK);
        rect(ctx, sx, sy, 2, 2, SMOKE_LIGHT);
      } else {
        // 2x2 bouncing chip
        rect(ctx, sx, sy + 2, 2, 2, OUTLINE);
        rect(ctx, sx, sy, 2, 2, SMOKE_MID);
      }
    }
  }
}

/**
 * 5. weaponExplosion:
 * Pixelfx billowing 3-tone fireball/energy explosion -> hollowing smoke ring + embers
 */
function drawWeaponExplosion(
  ctx: CanvasRenderingContext2D,
  fx: PixelfxEffectEntity,
  p: number,
  s: number,
  tick: number
): void {
  // --- Stage 1 (0..0.22): Blazing pure-white core flash block + crisp 8-way pixel rays ---
  if (p < 0.22) {
    const tf = clamp01(p / 0.22);
    const coreRc = Math.max(2, Math.round(((9 + 5 * tf) * s) / 2));

    // Crisp 8-way pixel rays
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const isCardinal = i % 2 === 0;
      const rayLen = (isCardinal ? 16 + 15 * tf : 11 + 11 * tf) * s;
      const x1 = Math.cos(ang) * rayLen;
      const y1 = Math.sin(ang) * rayLen;
      drawPixelLine(ctx, 0, 0, x1, y1, isCardinal ? 3 : 1, OUTLINE);
      drawPixelLine(ctx, 0, 0, x1, y1, 1, fx.colorOuter);
      drawPixelLine(ctx, 0, 0, x1 * 0.72, y1 * 0.72, 1, WHITE);
    }

    // Central white-hot octagonal flash block
    drawPixelDisc(ctx, 0, 0, coreRc + 1, OUTLINE);
    drawPixelDisc(ctx, 0, 0, coreRc, fx.colorCore);
    drawPixelDisc(ctx, 0, 0, Math.max(1, coreRc - 1), WHITE);
  }

  // Deterministic parameters for the 5 billowing fireball / smoke spheres
  const expand = 1 - Math.pow(1 - clamp01((p - 0.1) / 0.85), 2.1);
  const spheres: Array<{ x: number; y: number; rc: number }> = [];
  for (let i = 0; i < 5; i++) {
    if (i === 0) {
      const jx = (seeded(fx.seed, 400) - 0.5) * 4 * s;
      const jy = (seeded(fx.seed, 401) - 0.5) * 4 * s - p * 4 * s;
      const rPx = (10.5 + 3.5 * expand) * s;
      spheres.push({ x: jx, y: jy, rc: Math.max(2, Math.round(rPx / 2)) });
    } else {
      const baseAng = ((i - 1) / 4) * Math.PI * 2 + (seeded(fx.seed, 410 + i) - 0.5) * 0.7 + 0.35;
      const dist = (4 + (10 + seeded(fx.seed, 420 + i) * 6) * expand) * s;
      const rPx = (6.8 + seeded(fx.seed, 430 + i) * 3.0 + 2.0 * expand) * s;
      spheres.push({
        x: Math.cos(baseAng) * dist,
        y: Math.sin(baseAng) * dist - p * 5 * s,
        rc: Math.max(2, Math.round(rPx / 2)),
      });
    }
  }

  // --- Stage 2 (0.14..0.66): 5 overlapping stepped pixel fire/energy spheres (painter's passes!) ---
  if (p >= 0.14 && p < 0.66) {
    const tFire = clamp01((p - 0.14) / 0.52);

    // Pass A: #0f172a outer border across all 5 spheres (merged cartoon outline)
    for (let i = 0; i < spheres.length; i++) {
      drawPixelDisc(ctx, spheres[i].x, spheres[i].y, spheres[i].rc + 1, OUTLINE);
    }

    // Pass B: colorOuter midtone body
    for (let i = 0; i < spheres.length; i++) {
      drawPixelDisc(ctx, spheres[i].x, spheres[i].y, spheres[i].rc, fx.colorOuter);
    }

    // Pass C: colorCore bright crescent shifted toward blast center/top-left
    for (let i = 0; i < spheres.length; i++) {
      const sp = spheres[i];
      const cresRc = Math.max(1, sp.rc - 1);
      const offX = sp.x === 0 ? -2 : -Math.sign(sp.x) * 2;
      const offY = -2;
      drawPixelDisc(ctx, sp.x + offX, sp.y + offY, cresRc, fx.colorCore);
    }

    // Pass D: Pure-white hot core (strongest 0.14..0.46)
    if (tFire < 0.68) {
      const hotShrink = tFire > 0.38 ? 1 : 0;
      for (let i = 0; i < spheres.length; i++) {
        const sp = spheres[i];
        const hotRc = sp.rc - 2 - hotShrink;
        if (hotRc >= 0) {
          drawPixelDisc(ctx, sp.x * 0.72, sp.y * 0.72 - 2, hotRc, WHITE);
        }
      }
    }
  }

  // --- Stage 3 (0.55..1.0): Spheres hollow out into dark-rimmed smoke curls & flying embers ---
  if (p >= 0.55) {
    const tSmoke = clamp01((p - 0.55) / 0.45);
    for (let i = 0; i < spheres.length; i++) {
      const sp = spheres[i];
      const cx = sp.x * (1 + tSmoke * 0.18);
      const cy = sp.y - tSmoke * 6 * s;

      if (tSmoke < 0.62) {
        const u = tSmoke / 0.62;
        const outer = sp.rc;
        const inner = Math.max(0, Math.floor(outer * (0.3 + 0.55 * u)));
        // Dark outer rim + hollowing smoke body
        drawPixelRing(ctx, cx, cy, outer + 1, Math.max(0, inner), OUTLINE);
        drawPixelRing(
          ctx,
          cx,
          cy,
          outer,
          inner,
          u < 0.35 && i % 2 === 0 ? fx.colorOuter : SMOKE_DARK
        );
        if (u < 0.45) {
          px2(ctx, cx - outer * 2 + 2, cy - outer * 2 + 2, SMOKE_MID);
        }
      } else {
        // Final dithered smoke-curl flecks
        const u = (tSmoke - 0.62) / 0.38;
        const rad = sp.rc * 2;
        for (let k = 0; k < 4; k++) {
          const drop = 0.25 + seeded(fx.seed, 450 + i * 11 + k * 3) * 0.72;
          if (u > drop) continue;
          const a = (k / 4) * Math.PI * 2 + i * 0.7;
          const fxPos = cx + Math.cos(a) * rad;
          const fyPos = cy + Math.sin(a) * rad - u * 4;
          px2(ctx, fxPos, fyPos + 2, OUTLINE);
          px2(ctx, fxPos, fyPos, k % 2 === 0 ? SMOKE_DARK : SMOKE_MID);
        }
      }
    }
  }

  // --- Scattered 2px flying ember pixels (0.3..1.0) ---
  if (p >= 0.3) {
    const te = clamp01((p - 0.3) / 0.7);
    const emberCount = 10;
    for (let i = 0; i < emberCount; i++) {
      const vanishAt = 0.45 + seeded(fx.seed, 490 + i) * 0.55;
      if (te > vanishAt) continue;
      const ang = (i / emberCount) * Math.PI * 2 + seeded(fx.seed, 510 + i) * 0.65;
      const speed = (14 + seeded(fx.seed, 530 + i) * 20) * s;
      const dist = 8 * s + speed * Math.pow(te, 0.78);
      const ex = Math.cos(ang) * dist;
      const ey = Math.sin(ang) * dist + te * te * 9 * s;
      const isBright = te < 0.42 || (tick + i) % 3 === 0;
      const col = isBright ? (i % 2 === 0 ? WHITE : fx.colorCore) : fx.colorOuter;
      px2(ctx, ex, ey + 2, OUTLINE);
      px2(ctx, ex, ey, col);
    }
  }
}

/**
 * 6. magicNova:
 * Pixelfx rotating 8-point pixel starburst + expanding dithered rune ring + floating sparks
 */
function drawMagicNova(
  ctx: CanvasRenderingContext2D,
  fx: PixelfxEffectEntity,
  p: number,
  s: number,
  tick: number
): void {
  const easeOut = 1 - Math.pow(1 - p, 2.2);

  // --- Early arcane shock ring pulse (0..0.32) ---
  if (p < 0.32) {
    const ts = clamp01(p / 0.32);
    const outerCells = Math.max(2, Math.round(((6 + 14 * ts) * s) / 2));
    const innerCells = Math.max(0, outerCells - (ts < 0.5 ? 2 : 1));
    drawPixelRing(ctx, 0, 0, outerCells + 1, outerCells, OUTLINE);
    drawPixelRing(ctx, 0, 0, outerCells, innerCells, ts < 0.42 ? WHITE : fx.colorCore);
  }

  // --- Pixel-snapped 8-point rotating diamond starburst (0..0.8) ---
  if (p < 0.8) {
    const tStar = clamp01(p / 0.8);
    const rot = fx.angle + tStar * 1.15;
    const envelope =
      tStar < 0.28
        ? 0.45 + 0.55 * (tStar / 0.28)
        : 1 - ((tStar - 0.28) / 0.72) * 0.82;
    const longLen = (21 * envelope) * s;
    const shortLen = (13 * envelope) * s;
    const coreDiag = Math.max(1, Math.round((5.5 * envelope * s) / 2));

    // Pass 1: #0f172a outline rays + center diamond
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      const len = i % 2 === 0 ? longLen : shortLen;
      drawPixelLine(ctx, 0, 0, Math.cos(a) * len, Math.sin(a) * len, i % 2 === 0 ? 3 : 1, OUTLINE);
    }
    drawPixelDiamond(ctx, 0, 0, coreDiag + 1, coreDiag + 1, OUTLINE);

    // Pass 2: colorOuter outer rays + diamond
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      const len = i % 2 === 0 ? longLen : shortLen;
      drawPixelLine(ctx, 0, 0, Math.cos(a) * len, Math.sin(a) * len, 1, fx.colorOuter);
    }
    drawPixelDiamond(ctx, 0, 0, coreDiag, coreDiag, fx.colorOuter);

    // Pass 3: colorCore inner arms + diamond
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      const len = (i % 2 === 0 ? longLen : shortLen) * 0.68;
      drawPixelLine(ctx, 0, 0, Math.cos(a) * len, Math.sin(a) * len, 1, fx.colorCore);
    }
    drawPixelDiamond(ctx, 0, 0, Math.max(1, coreDiag - 1), Math.max(1, coreDiag - 1), fx.colorCore);

    // Pass 4: Pure-white blazing center glint
    if (p < 0.56) {
      const wDiag = Math.max(0, coreDiag - 2);
      drawPixelDiamond(ctx, 0, 0, wDiag, wDiag, WHITE);
      px2(ctx, 0, 0, WHITE);
    }
  }

  // --- Expanding dotted/dithered pixel rune ring (16 orbiting snapped 2px/4px squares) ---
  if (p >= 0.04 && p < 0.96) {
    const tr = clamp01((p - 0.04) / 0.92);
    const ringR = (7 + 23 * easeOut) * s;
    const nodeCount = 16;
    const seedRot = seeded(fx.seed, 600) * Math.PI * 2;
    const orbit = seedRot + tr * 0.95;

    for (let i = 0; i < nodeCount; i++) {
      // Staggered dither dissolve in final quarter
      if (tr > 0.72) {
        const dropAt = 0.72 + seeded(fx.seed, 610 + i) * 0.28;
        if (tr > dropAt) continue;
      }

      const a = orbit + (i / nodeCount) * Math.PI * 2;
      const rx = Math.cos(a) * ringR;
      const ry = Math.sin(a) * ringR;
      const isMajor = i % 2 === 0;

      if (isMajor && tr < 0.7) {
        // 4x4 outlined pixel rune node with bright inner pip
        px4(ctx, rx - 2, ry - 2, fx.colorOuter, true);
        px2(ctx, rx, ry, (tick + i) % 3 === 0 ? WHITE : fx.colorCore);
      } else {
        // 2x2 orbiting dither spark node
        px2(ctx, rx, ry + 2, OUTLINE);
        px2(ctx, rx, ry, (tick + i) % 2 === 0 ? WHITE : fx.colorCore);
      }
    }
  }

  // --- 4 rising arcane diamond glyphs (0.12..1.0) ---
  if (p >= 0.12) {
    const tg = clamp01((p - 0.12) / 0.88);
    for (let i = 0; i < 4; i++) {
      const dropAt = 0.76 + seeded(fx.seed, 650 + i) * 0.24;
      if (tg > dropAt) continue;
      const baseAng = (i / 4) * Math.PI * 2 + Math.PI * 0.25 + (seeded(fx.seed, 660 + i) - 0.5) * 0.35;
      const dist = (10 + 13 * easeOut) * s;
      const gx = Math.cos(baseAng) * dist + Math.sin(tg * 4.5 + i) * 2 * s;
      const gy = Math.sin(baseAng) * dist * 0.72 - (4 + 18 * tg) * s;

      if (tg < 0.65) {
        const size = tg < 0.38 ? 2 : 1;
        drawPixelDiamond(ctx, gx, gy, size + 1, size + 1, OUTLINE);
        drawPixelDiamond(ctx, gx, gy, size, size, fx.colorOuter);
        px2(ctx, gx, gy, (tick + i) % 2 === 0 ? WHITE : fx.colorCore);
      } else {
        px2(ctx, gx, gy + 2, OUTLINE);
        px2(ctx, gx, gy, WHITE);
      }
    }
  }

  // --- Floating arcane sparks (0.24..1.0) ---
  if (p >= 0.24) {
    const ts = clamp01((p - 0.24) / 0.76);
    for (let i = 0; i < 6; i++) {
      const vanish = 0.4 + seeded(fx.seed, 680 + i) * 0.6;
      if (ts > vanish) continue;
      const a = seeded(fx.seed, 690 + i) * Math.PI * 2;
      const r = (9 + seeded(fx.seed, 700 + i) * 20) * s;
      const fxPos = Math.cos(a) * r;
      const fyPos = Math.sin(a) * r - ts * 12 * s;
      px2(ctx, fxPos, fyPos, (tick + i) % 2 === 0 ? WHITE : fx.colorCore);
    }
  }
}

/**
 * 7. critImpact:
 * Pixelfx razor diagonal pixel cross-flash + comic POW spark clusters + white core
 */
function drawCritImpact(
  ctx: CanvasRenderingContext2D,
  fx: PixelfxEffectEntity,
  p: number,
  s: number,
  tick: number
): void {
  const easeOut = 1 - Math.pow(1 - p, 2.6);

  // --- Blazing diagonal pixel-snapped X-slash flash (0..0.72) ---
  if (p < 0.72) {
    const tx = clamp01(p / 0.72);
    const punch = tx < 0.22 ? 0.55 + 0.45 * (tx / 0.22) : 1 - ((tx - 0.22) / 0.78) * 0.35;
    const lenA = 25 * punch * s;
    const lenB = 20 * punch * s;
    const a1 = fx.angle + Math.PI * 0.25;
    const a2 = fx.angle - Math.PI * 0.25;
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const c2 = Math.cos(a2);
    const s2 = Math.sin(a2);

    const drawSlash = (
      cx: number,
      cy: number,
      len: number,
      outerThick: number,
      midThick: number,
      hasWhite: boolean
    ) => {
      if (tx < 0.52) {
        // Full razor cross-slash with tapered pixel tips
        drawPixelLine(ctx, -cx * len * 0.85, -cy * len * 0.85, cx * len * 0.85, cy * len * 0.85, outerThick, OUTLINE);
        drawPixelLine(ctx, -cx * len, -cy * len, cx * len, cy * len, 1, OUTLINE);
        drawPixelLine(ctx, -cx * len * 0.92, -cy * len * 0.92, cx * len * 0.92, cy * len * 0.92, midThick, fx.colorOuter);
        drawPixelLine(ctx, -cx * len * 0.76, -cy * len * 0.76, cx * len * 0.76, cy * len * 0.76, 1, fx.colorCore);
        if (hasWhite) {
          drawPixelLine(ctx, -cx * len * 0.62, -cy * len * 0.62, cx * len * 0.62, cy * len * 0.62, 1, WHITE);
        }
      } else {
        // Late-frame snap-apart into receding razor tips!
        const gap = len * (0.35 + (tx - 0.52) * 1.4);
        const end = len * 1.05;
        if (gap < end) {
          drawPixelLine(ctx, cx * gap, cy * gap, cx * end, cy * end, 1, fx.colorOuter);
          drawPixelLine(ctx, -cx * gap, -cy * gap, -cx * end, -cy * end, 1, fx.colorOuter);
          px2(ctx, cx * end, cy * end, fx.colorCore);
          px2(ctx, -cx * end, -cy * end, fx.colorCore);
        }
      }
    };

    const outlineThick = tx < 0.34 ? 3 : 2;
    const midThick = tx < 0.25 ? 2 : 1;
    drawSlash(c1, s1, lenA, outlineThick, midThick, tx < 0.52);
    drawSlash(c2, s2, lenB, outlineThick, midThick, tx < 0.46);
  }

  // --- 6 radiating kinetic speed needles (0.06..0.88) ---
  if (p >= 0.06 && p < 0.88) {
    const tn = clamp01((p - 0.06) / 0.82);
    for (let i = 0; i < 6; i++) {
      const ang =
        fx.angle + (i / 6) * Math.PI * 2 + (seeded(fx.seed, 750 + i) - 0.5) * 0.42;
      const rStart = (6 + 19 * easeOut + seeded(fx.seed, 760 + i) * 4) * s;
      const needleLen = (11 - 7.5 * tn) * s;
      const rEnd = rStart + Math.max(2, needleLen);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const x0 = ca * rStart;
      const y0 = sa * rStart;
      const x1 = ca * rEnd;
      const y1 = sa * rEnd;

      drawPixelLine(ctx, x0, y0 + 2, x1, y1 + 2, 1, OUTLINE);
      drawPixelLine(ctx, x0, y0, x1, y1, 1, i % 2 === 0 ? fx.colorCore : fx.colorOuter);
      if (tn < 0.55) {
        px2(ctx, x1, y1, WHITE);
      }
    }
  }

  // --- Comic POW spark clusters (0.14..1.0) ---
  if (p >= 0.14) {
    const tc = clamp01((p - 0.14) / 0.86);
    for (let c = 0; c < 4; c++) {
      const vanish = 0.62 + seeded(fx.seed, 800 + c) * 0.38;
      if (tc > vanish) continue;
      // Sit in the 4 quadrants between the X-slash arms
      const ang = fx.angle + (c * Math.PI) / 2 + (seeded(fx.seed, 810 + c) - 0.5) * 0.3;
      const dist = (9 + 16 * easeOut) * s;
      const bx = Math.cos(ang) * dist;
      const by = Math.sin(ang) * dist;

      if (tc < 0.58) {
        // Bold comic POW 3-pixel cluster
        px4(ctx, bx - 2, by - 2, fx.colorOuter, true);
        px2(ctx, bx, by, (tick + c) % 2 === 0 ? WHITE : fx.colorCore);
        px2(ctx, bx + Math.cos(ang + 0.6) * 5 * s, by + Math.sin(ang + 0.6) * 5 * s, fx.colorCore);
      } else {
        // Late single 2px disappearing flecks
        px2(ctx, bx, by + 2, OUTLINE);
        px2(ctx, bx, by, c % 2 === 0 ? WHITE : fx.colorCore);
      }
    }
  }

  // --- Central 4-point white starburst glint (0..0.58) ---
  if (p < 0.58) {
    const tg = clamp01(p / 0.58);
    const arm = Math.max(2, snap((13 * (1 - tg * 0.72)) * s));
    const coreSize = tg < 0.28 ? 2 : 1;

    // #0f172a halo behind glint
    rect(ctx, -arm - 2, -2, arm * 2 + 6, 6, OUTLINE);
    rect(ctx, -2, -arm - 2, 6, arm * 2 + 6, OUTLINE);
    drawPixelDiamond(ctx, 0, 0, coreSize + 1, coreSize + 1, OUTLINE);

    // colorCore outer arms
    rect(ctx, -arm, 0, arm * 2 + 2, 2, fx.colorCore);
    rect(ctx, 0, -arm, 2, arm * 2 + 2, fx.colorCore);

    // Pure-white razor inner cross + core diamond
    const whiteArm = Math.max(2, snap(arm * 0.72));
    rect(ctx, -whiteArm, 0, whiteArm * 2 + 2, 2, WHITE);
    rect(ctx, 0, -whiteArm, 2, whiteArm * 2 + 2, WHITE);
    drawPixelDiamond(ctx, 0, 0, coreSize, coreSize, WHITE);
  }
}

export function drawPixelfxEffect(
  ctx: CanvasRenderingContext2D,
  fx: PixelfxEffectEntity,
  now: number
): void {
  if (
    !Number.isFinite(fx.life) ||
    !Number.isFinite(fx.maxLife) ||
    !Number.isFinite(fx.x) ||
    !Number.isFinite(fx.y) ||
    !Number.isFinite(fx.angle) ||
    !Number.isFinite(now) ||
    fx.life <= 0 ||
    fx.maxLife <= 0
  ) {
    return;
  }
  const progress = clamp01(1 - fx.life / fx.maxLife);
  if (progress >= 1) return;

  const s = clamp(Number.isFinite(fx.scale) && fx.scale > 0 ? fx.scale : 1, 0.7, 1.8);
  const tick = Math.floor(now / 70);

  ctx.save();
  try {
    ctx.translate(snap(fx.x), snap(fx.y));
    switch (fx.kind) {
      case 'dashCone':
        drawDashCone(ctx, fx, progress, s, tick);
        break;
      case 'doubleJumpWings':
        drawDoubleJumpWings(ctx, fx, progress, s, tick);
        break;
      case 'jumpSmoke':
        drawJumpSmoke(ctx, fx, progress, s);
        break;
      case 'landSmoke':
        drawLandSmoke(ctx, fx, progress, s);
        break;
      case 'weaponExplosion':
        drawWeaponExplosion(ctx, fx, progress, s, tick);
        break;
      case 'magicNova':
        drawMagicNova(ctx, fx, progress, s, tick);
        break;
      case 'critImpact':
        drawCritImpact(ctx, fx, progress, s, tick);
        break;
    }
  } finally {
    ctx.restore();
  }
}
