import type { PetConfig, PetOutfit, PetSpecies } from './character';

// ============================================================================
//  HI-RES 68x52 PIXEL PET SPRITE ENGINE (2x native 1280x720 pixel density)
//  - 8 radically distinct pet species with unique anatomies, faces, fur/feather/
//    scale shading, 4-frame species-specific walk gaits, curled sleeping poses,
//    and bouncy happy animations.
//  - All 9 outfits dynamically anchored to each species' live head/eye/neck/back.
//  - Pure integer fillRect pixel primitives, 5-tone hue-shifted color ramps,
//    crisp 1px dark pixel outline (#23140e), 240-entry LRU cache, pure crisp pixels.
// ============================================================================

export const HIRES_PET_W = 68;
export const HIRES_PET_H = 52;

export type PetAnimState = 'idle' | 'walking' | 'sleeping' | 'happy';

interface ColorRamp {
  hi2: string;
  hi: string;
  base: string;
  sh: string;
  sh2: string;
}

interface PetAnchors {
  headCx: number;
  headTopY: number;
  eyeLeftX: number;
  eyeRightX: number;
  eyeY: number;
  neckX: number;
  neckY: number;
  neckW: number;
  backX: number;
  backY: number;
  backSpan: number;
  isUpright?: boolean;
  sleeping: boolean;
}

interface GaitParams {
  bob: number;
  breath: number;
  fNearX: number;
  fNearLift: number;
  fFarX: number;
  fFarLift: number;
  bNearX: number;
  bNearLift: number;
  bFarX: number;
  bFarLift: number;
  tailWag: number;
  earBounce: number;
  wingFlap: number;
}

// ============================================================================
//  COLOR RAMPS & INTEGER PIXEL PRIMITIVES (PURE CRISP PIXELS)
// ============================================================================

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full || '888888', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${cl(r).toString(16).padStart(2, '0')}${cl(g).toString(16).padStart(2, '0')}${cl(b).toString(16).padStart(2, '0')}`;
}

/**
 * 5-tone hue-shifted pixel-art ramp: warm sunlit highlights, cool deeper shadows.
 */
function makeRamp(hex: string): ColorRamp {
  const [r, g, b] = hexToRgb(hex);
  const lift = (f: number, warm: number) =>
    rgbToHex(
      r + (255 - r) * f + warm,
      g + (255 - g) * f + warm * 0.45,
      b + (255 - b) * (f * 0.86)
    );
  const drop = (f: number, cool: number) =>
    rgbToHex(
      r * (1 - f) - cool * 0.45,
      g * (1 - f) - cool * 0.2,
      b * (1 - f) + cool * 0.72
    );
  return {
    hi2: lift(0.44, 6),
    hi: lift(0.22, 4),
    base: hex,
    sh: drop(0.22, 7),
    sh2: drop(0.42, 11),
  };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), rw, rh);
}

function hline(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, color: string) {
  const ix1 = Math.round(Math.min(x1, x2));
  const ix2 = Math.round(Math.max(x1, x2));
  ctx.fillStyle = color;
  ctx.fillRect(ix1, Math.round(y), ix2 - ix1 + 1, 1);
}

function fillEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
) {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const ry2 = iry * iry + 0.35;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = 1 - (dy * dy) / ry2;
    if (t <= 0) continue;
    const span = Math.round(irx * Math.sqrt(t));
    if (span > 0) ctx.fillRect(icx - span, icy + dy, span * 2, 1);
  }
}

/**
 * Shaded organic pixel ellipse with sunlit upper-left crescent and cool bottom-right rim.
 */
function fillShadedEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ramp: ColorRamp,
  opts?: { hiBand?: number; shBand?: number; specular?: boolean }
) {
  if (rx <= 0 || ry <= 0) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.round(rx);
  const iry = Math.round(ry);
  const hiBand = opts?.hiBand ?? 2;
  const shBand = opts?.shBand ?? 2;
  const ry2 = iry * iry + 0.35;

  for (let dy = -iry; dy <= iry; dy++) {
    const t = 1 - (dy * dy) / ry2;
    if (t <= 0) continue;
    const span = Math.round(irx * Math.sqrt(t));
    if (span <= 0) continue;
    const y = icy + dy;
    const lx = icx - span;
    const rxEdge = icx + span - 1;

    hline(ctx, lx, rxEdge, y, ramp.base);

    // Top-left sunlit highlight
    const fromTop = dy + iry;
    if (fromTop < hiBand && span >= 2) {
      const insetL = fromTop === 0 ? 1 : 1;
      const insetR = Math.max(1, Math.floor(span * 0.45));
      if (lx + insetL <= rxEdge - insetR) {
        hline(ctx, lx + insetL, rxEdge - insetR, y, fromTop === 0 ? ramp.hi2 : ramp.hi);
      }
    } else if (dy < 0 && span >= 4) {
      px(ctx, lx + 1, y, ramp.hi);
    }

    // Bottom-right core shadow
    const fromBot = iry - dy;
    if (fromBot < shBand && span >= 2) {
      hline(ctx, lx + 1, rxEdge - 1, y, fromBot === 0 ? ramp.sh2 : ramp.sh);
    } else if (dy > -Math.floor(iry * 0.3) && span >= 3) {
      px(ctx, rxEdge, y, ramp.sh);
      if (span >= 6 && dy > 0) px(ctx, rxEdge - 1, y, ramp.sh);
    }
  }

  if (opts?.specular && irx >= 4 && iry >= 4) {
    rect(ctx, icx - Math.floor(irx * 0.45), icy - Math.floor(iry * 0.65), 2, 1, ramp.hi2);
  }
}

/**
 * Asymmetric sculpted horizontal-scanline shape for side-profile animal bodies,
 * arched backs, necks, snoots, and sleeping curled forms.
 */
function fillAsymShape(
  ctx: CanvasRenderingContext2D,
  yTop: number,
  yBot: number,
  boundsFn: (t: number) => [number, number],
  ramp: ColorRamp,
  opts?: { hiRows?: number; shRows?: number }
) {
  const h = Math.max(1, yBot - yTop);
  const hiRows = opts?.hiRows ?? 2;
  const shRows = opts?.shRows ?? 2;
  for (let y = yTop; y <= yBot; y++) {
    const t = (y - yTop) / h;
    const [rawL, rawR] = boundsFn(t);
    const lx = Math.round(rawL);
    const rxEdge = Math.round(rawR);
    if (rxEdge < lx) continue;
    const w = rxEdge - lx + 1;
    hline(ctx, lx, rxEdge, y, ramp.base);

    const fromTop = y - yTop;
    if (fromTop < hiRows && w >= 4) {
      const hiEnd = Math.max(lx + 1, rxEdge - Math.floor(w * 0.2));
      hline(ctx, lx + 1, hiEnd, y, fromTop === 0 ? ramp.hi2 : ramp.hi);
    } else if (t < 0.7 && w >= 5) {
      px(ctx, lx + 1, y, ramp.hi);
    }

    const fromBot = yBot - y;
    if (fromBot < shRows && w >= 3) {
      hline(ctx, lx + 1, rxEdge - 1, y, fromBot === 0 ? ramp.sh2 : ramp.sh);
    } else if (t > 0.25 && w >= 4) {
      px(ctx, rxEdge, y, ramp.sh);
      if (w >= 8 && t > 0.45) px(ctx, rxEdge - 1, y, ramp.sh);
    }
  }
}

/**
 * Draws a tapered pixel curve (Bezier-like quadratic path) with directional shading
 * for lush S-tails, fox plumes, curled tails, horns, and dragon tails.
 */
function drawTaperedCurve(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  rStart: number,
  rEnd: number,
  ramp: ColorRamp,
  steps = 20,
  tipOverride?: { startT: number; ramp: ColorRamp }
) {
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const x = inv * inv * x0 + 2 * inv * t * cx + t * t * x1;
    const y = inv * inv * y0 + 2 * inv * t * cy + t * t * y1;
    const r = rStart + (rEnd - rStart) * t;
    const activeRamp = tipOverride && t >= tipOverride.startT ? tipOverride.ramp : ramp;
    const ir = Math.max(1, Math.round(r));
    fillEllipse(ctx, x, y, ir, ir, activeRamp.base);
    if (ir >= 2) {
      px(ctx, x - Math.floor(ir * 0.4), y - Math.floor(ir * 0.55), activeRamp.hi);
      px(ctx, x + Math.floor(ir * 0.45), y + Math.floor(ir * 0.5), activeRamp.sh);
    }
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const off = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let i = 0; i < 100; i++) {
    ctx.fillRect(ix0 - off, iy0 - off, thickness, thickness);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

/**
 * Draws a sculpted pixel triangle ear with sunlit edge and inner pink/cream hollow.
 */
function drawPointedEar(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  baseL: number,
  baseR: number,
  baseY: number,
  outerRamp: ColorRamp,
  innerColor?: string,
  tipDarkColor?: string
) {
  const h = Math.max(1, baseY - tipY);
  for (let y = tipY; y <= baseY; y++) {
    const t = (y - tipY) / h;
    const lx = Math.round(tipX + (baseL - tipX) * t);
    const rxEdge = Math.round(tipX + (baseR - tipX) * t);
    if (rxEdge < lx) continue;

    const isTip = tipDarkColor && t < 0.36;
    hline(ctx, lx, rxEdge, y, isTip ? tipDarkColor : outerRamp.base);
    if (!isTip && rxEdge - lx >= 2) {
      px(ctx, lx, y, outerRamp.hi);
      px(ctx, rxEdge, y, outerRamp.sh);
    }
    if (innerColor && t >= 0.32 && t <= 0.9 && rxEdge - lx >= 3) {
      hline(ctx, lx + 1, rxEdge - 2, y, innerColor);
    }
  }
}

/**
 * Draws expressive hi-res pixel eyes across all 4 animation states.
 */
function drawPetEyes(
  ctx: CanvasRenderingContext2D,
  leftX: number,
  rightX: number,
  eyeY: number,
  state: PetAnimState,
  opts?: {
    irisColor?: string;
    sleepColor?: string;
    big?: boolean;
    almond?: boolean;
    brightSparkle?: boolean;
  }
) {
  const sleepCol = opts?.sleepColor ?? '#23140e';
  const irisCol = opts?.irisColor ?? '#38bdf8';

  if (state === 'sleeping') {
    // Cozy curved 'u u' closed eyes
    for (const ex of [leftX, rightX]) {
      px(ctx, ex - 2, eyeY, sleepCol);
      rect(ctx, ex - 1, eyeY + 1, 3, 1, sleepCol);
      px(ctx, ex + 2, eyeY, sleepCol);
    }
    return;
  }

  if (state === 'happy') {
    // Joyful '^ ^' happy arches
    for (const ex of [leftX, rightX]) {
      px(ctx, ex - 2, eyeY + 1, sleepCol);
      rect(ctx, ex - 1, eyeY, 3, 1, sleepCol);
      px(ctx, ex + 2, eyeY + 1, sleepCol);
      px(ctx, ex, eyeY - 1, sleepCol);
    }
    return;
  }

  const eyeH = opts?.big ? 5 : 4;
  const eyeW = opts?.almond ? 3 : 3;
  for (const ex of [leftX, rightX]) {
    const x0 = Math.round(ex - Math.floor(eyeW / 2));
    const y0 = Math.round(eyeY - Math.floor(eyeH / 2));
    rect(ctx, x0, y0, eyeW, eyeH, '#161124');
    if (opts?.almond) {
      px(ctx, x0 - 1, y0 + 1, '#23140e');
    }
    // Luminous specular catchlight
    px(ctx, x0, y0, '#ffffff');
    if (opts?.big || opts?.brightSparkle) {
      px(ctx, x0 + 1, y0, '#e0f2fe');
    }
    // Lower iris glint
    px(ctx, x0 + eyeW - 1, y0 + eyeH - 1, irisCol);
    if (opts?.brightSparkle) {
      px(ctx, x0, y0 + eyeH - 1, '#f8fafc');
    }
  }
}

/**
 * Draws a sculpted quadruped paw/leg with joint shading and cute toe pads/socks.
 */
function drawQuadLeg(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  botY: number,
  w: number,
  legRamp: ColorRamp,
  pawRamp: ColorRamp,
  opts?: { sockHeight?: number; isFar?: boolean; pawExtendLeft?: number }
) {
  const sockH = opts?.sockHeight ?? 3;
  const colMain = opts?.isFar ? legRamp.sh : legRamp.base;
  const colHi = opts?.isFar ? legRamp.base : legRamp.hi;
  const colSh = opts?.isFar ? legRamp.sh2 : legRamp.sh;
  const pawMain = opts?.isFar ? pawRamp.sh : pawRamp.base;
  const pawHi = opts?.isFar ? pawRamp.base : pawRamp.hi;
  const extL = opts?.pawExtendLeft ?? 1;

  const h = Math.max(2, botY - topY);
  const legH = Math.max(1, h - sockH);
  rect(ctx, x, topY, w, legH, colMain);
  if (w >= 3) {
    rect(ctx, x, topY, 1, legH, colHi);
    rect(ctx, x + w - 1, topY, 1, legH, colSh);
  }
  // Paw footpad slightly extended forward (left)
  const pawY = topY + legH;
  rect(ctx, x - extL, pawY, w + extL, sockH, pawMain);
  rect(ctx, x - extL, pawY, Math.max(1, w), 1, pawHi);
  px(ctx, x + w - 1, pawY + sockH - 1, pawRamp.sh);
}

// ============================================================================
//  GAIT & ANIMATION TIMING CALCULATOR
// ============================================================================

function computeGait(state: PetAnimState, phase: number): GaitParams {
  const p = ((phase % 4) + 4) % 4;
  if (state === 'sleeping') {
    const breath = p % 2 === 1 ? -1 : 0;
    return {
      bob: 0,
      breath,
      fNearX: 0,
      fNearLift: 0,
      fFarX: 0,
      fFarLift: 0,
      bNearX: 0,
      bNearLift: 0,
      bFarX: 0,
      bFarLift: 0,
      tailWag: p % 2 === 1 ? 1 : 0,
      earBounce: 0,
      wingFlap: 0,
    };
  }
  if (state === 'happy') {
    const up = p % 2 === 1;
    return {
      bob: up ? -2 : 0,
      breath: 0,
      fNearX: up ? -2 : 0,
      fNearLift: up ? 2 : 0,
      fFarX: up ? 1 : 0,
      fFarLift: up ? 1 : 0,
      bNearX: up ? 2 : 0,
      bNearLift: up ? 2 : 0,
      bFarX: up ? -1 : 0,
      bFarLift: up ? 1 : 0,
      tailWag: up ? -3 : 2,
      earBounce: up ? -1 : 0,
      wingFlap: up ? -4 : 1,
    };
  }
  if (state === 'idle') {
    const alt = p % 2 === 1;
    return {
      bob: 0,
      breath: alt ? -1 : 0,
      fNearX: 0,
      fNearLift: 0,
      fFarX: 0,
      fFarLift: 0,
      bNearX: 0,
      bNearLift: 0,
      bFarX: 0,
      bFarLift: 0,
      tailWag: alt ? -2 : 0,
      earBounce: alt ? -1 : 0,
      wingFlap: alt ? -1 : 0,
    };
  }
  // 4-frame smooth quadruped trot / lively gait
  const bobArr = [0, -2, 0, -1];
  const fNearXArr = [-3, 0, 3, 0];
  const fNearLiftArr = [1, 2, 0, 0];
  const fFarXArr = [3, 0, -3, 0];
  const fFarLiftArr = [0, 0, 1, 2];
  const bNearXArr = [3, 0, -3, 0];
  const bNearLiftArr = [0, 1, 2, 0];
  const bFarXArr = [-3, 0, 3, 0];
  const bFarLiftArr = [2, 0, 0, 1];
  const tailArr = [0, -2, 1, -1];
  const wingArr = [0, -4, -6, -2];
  return {
    bob: bobArr[p],
    breath: 0,
    fNearX: fNearXArr[p],
    fNearLift: fNearLiftArr[p],
    fFarX: fFarXArr[p],
    fFarLift: fFarLiftArr[p],
    bNearX: bNearXArr[p],
    bNearLift: bNearLiftArr[p],
    bFarX: bFarXArr[p],
    bFarLift: bFarLiftArr[p],
    tailWag: tailArr[p],
    earBounce: p % 2 === 1 ? -1 : 0,
    wingFlap: wingArr[p],
  };
}

// ============================================================================
//  SPECIES 1: CAT (Sleek curved feline, dainty arched back, S-tail, whiskers)
// ============================================================================

function drawCat(
  c: CanvasRenderingContext2D,
  fur: ColorRamp,
  acc: ColorRamp,
  state: PetAnimState,
  gait: GaitParams
): PetAnchors {
  const b = gait.bob;
  const br = gait.breath;

  if (state === 'sleeping') {
    // Cozy curled cat loaf on ground y=31..48
    fillShadedEllipse(c, 35, 40 + br, 17, 8, fur, { hiBand: 2, shBand: 2 });
    // Tabby stripes on curled back
    rect(c, 30, 33 + br, 2, 5, fur.sh);
    rect(c, 36, 32 + br, 2, 6, fur.sh);
    rect(c, 42, 33 + br, 2, 5, fur.sh);
    // Tail wrapped gracefully around haunch to front
    drawTaperedCurve(c, 50, 41, 56, 46, 31, 47, 3, 2, fur, 18);
    px(c, 31, 46, acc.hi);
    // Tucked front paws under chin
    fillEllipse(c, 22, 46, 4, 2, acc.base);
    px(c, 20, 45, acc.hi);
    // Curled resting head
    const hx = 21;
    const hy = 35 + br;
    drawPointedEar(c, hx - 6, hy - 12, hx - 9, hx - 3, hy - 5, fur, '#fda4af');
    drawPointedEar(c, hx + 6, hy - 12, hx + 2, hx + 9, hy - 5, fur, '#fda4af');
    fillShadedEllipse(c, hx, hy, 10, 8, fur, { hiBand: 2, shBand: 2 });
    fillEllipse(c, hx - 1, hy + 3, 5, 3, acc.hi);
    // Forehead tabby M
    rect(c, hx - 2, hy - 7, 1, 3, fur.sh);
    rect(c, hx, hy - 7, 1, 4, fur.sh);
    rect(c, hx + 2, hy - 7, 1, 3, fur.sh);
    drawPetEyes(c, hx - 4, hx + 3, hy, 'sleeping');
    rect(c, hx - 1, hy + 2, 2, 1, '#fb7185');
    // Subtle cheek whiskers (drawn inside cheek so outline stays delicate)
    hline(c, hx - 9, hx - 6, hy + 2, '#5c3a28');
    hline(c, hx - 9, hx - 6, hy + 4, '#5c3a28');
    hline(c, hx + 6, hx + 9, hy + 2, '#5c3a28');
    hline(c, hx + 6, hx + 9, hy + 4, '#5c3a28');
    return {
      headCx: hx,
      headTopY: hy - 8,
      eyeLeftX: hx - 4,
      eyeRightX: hx + 3,
      eyeY: hy,
      neckX: hx + 6,
      neckY: hy + 6,
      neckW: 11,
      backX: 37,
      backY: 32 + br,
      backSpan: 15,
      sleeping: true,
    };
  }

  // Graceful upright S-curved feline tail (sweeps up to y=9..13!)
  const tw = gait.tailWag;
  drawTaperedCurve(c, 46, 30 + b, 58, 28 + b + tw, 57, 12 + b + tw, 3.1, 2.1, fur, 20);
  // Curved tail tip curl
  drawTaperedCurve(c, 57, 12 + b + tw, 56, 8 + b + tw, 62, 10 + b + tw, 2.2, 1.5, fur, 8, {
    startT: 0.45,
    ramp: acc,
  });

  // Far-side slender legs
  drawQuadLeg(c, 24 + gait.fFarX, 36 + b, 48 - gait.fFarLift, 4, fur, acc, {
    sockHeight: 3,
    isFar: true,
  });
  drawQuadLeg(c, 41 + gait.bFarX, 36 + b, 48 - gait.bFarLift, 4, fur, acc, {
    sockHeight: 3,
    isFar: true,
  });

  // Sleek arched feline body
  fillAsymShape(
    c,
    25 + b + br,
    40 + b,
    (t) => {
      const arch = Math.sin(t * Math.PI);
      const l = 21 + (1 - arch) * 3;
      const r = 48 - (1 - arch) * 2 + (t > 0.55 ? 1 : 0);
      return [l, r];
    },
    fur,
    { hiRows: 2, shRows: 2 }
  );
  // Soft plush chest bib & tummy shading
  fillShadedEllipse(c, 25, 34 + b, 5, 5, acc, { hiBand: 2, shBand: 1 });
  fillEllipse(c, 35, 38 + b, 7, 2, acc.base);
  // Dainty tabby back stripes
  rect(c, 32, 26 + b + br, 2, 5, fur.sh);
  rect(c, 37, 25 + b + br, 2, 6, fur.sh);
  rect(c, 42, 26 + b + br, 2, 5, fur.sh);

  // Near-side dainty legs with cute white/accent paws
  drawQuadLeg(c, 26 + gait.fNearX, 37 + b, 48 - gait.fNearLift, 4, fur, acc, { sockHeight: 3 });
  drawQuadLeg(c, 43 + gait.bNearX, 36 + b, 48 - gait.bNearLift, 4, fur, acc, { sockHeight: 3 });

  // Head + perky sculpted triangular ears
  const hx = 20;
  const hy = 23 + b + br;
  const eb = gait.earBounce;
  drawPointedEar(c, hx - 7, hy - 13 + eb, hx - 10, hx - 3, hy - 6, fur, '#fda4af');
  drawPointedEar(c, hx + 6, hy - 13 + eb, hx + 2, hx + 10, hy - 6, fur, '#fda4af');

  // Round feline head with soft cheek tufts
  fillShadedEllipse(c, hx, hy, 10, 9, fur, { hiBand: 2, shBand: 2, specular: true });
  // Cheek fluff
  rect(c, hx - 11, hy + 1, 2, 3, fur.base);
  rect(c, hx + 10, hy + 1, 2, 3, fur.sh);
  // Muzzle pad
  fillEllipse(c, hx - 1, hy + 4, 5, 3, acc.hi);
  // Tabby forehead "M" markings
  rect(c, hx - 2, hy - 8, 1, 3, fur.sh);
  rect(c, hx, hy - 8, 1, 4, fur.sh);
  rect(c, hx + 2, hy - 8, 1, 3, fur.sh);

  // Expressive feline eyes, rosy blush, cute pink nose & cat 'w' mouth
  drawPetEyes(c, hx - 4, hx + 3, hy, state, {
    irisColor: '#f59e0b',
    almond: true,
    brightSparkle: true,
  });
  rect(c, hx - 8, hy + 3, 2, 1, '#fda4af');
  rect(c, hx + 5, hy + 3, 2, 1, '#fda4af');
  // Tiny pink triangle nose
  rect(c, hx - 2, hy + 2, 3, 1, '#fb7185');
  px(c, hx - 1, hy + 3, '#f43f5e');
  // Cute 'w' mouth
  px(c, hx - 3, hy + 4, '#5c3a28');
  px(c, hx - 2, hy + 5, '#5c3a28');
  px(c, hx - 1, hy + 4, '#5c3a28');
  px(c, hx, hy + 5, '#5c3a28');
  px(c, hx + 1, hy + 4, '#5c3a28');
  if (state === 'happy') {
    px(c, hx - 1, hy + 5, '#fb7185');
  }
  // Fine delicate pixel whiskers right across the cheeks
  hline(c, hx - 10, hx - 7, hy + 2, '#5c3a28');
  hline(c, hx - 10, hx - 7, hy + 4, '#5c3a28');
  hline(c, hx + 6, hx + 9, hy + 2, '#5c3a28');
  hline(c, hx + 6, hx + 9, hy + 4, '#5c3a28');

  return {
    headCx: hx,
    headTopY: hy - 9,
    eyeLeftX: hx - 4,
    eyeRightX: hx + 3,
    eyeY: hy,
    neckX: hx + 4,
    neckY: hy + 9,
    neckW: 12,
    backX: 36,
    backY: 25 + b + br,
    backSpan: 15,
    sleeping: false,
  };
}

// ============================================================================
//  SPECIES 2: SHIBA (Plump broad-chested pup, maro eyebrow dots, donut tail!)
// ============================================================================

function drawShiba(
  c: CanvasRenderingContext2D,
  fur: ColorRamp,
  acc: ColorRamp,
  state: PetAnimState,
  gait: GaitParams
): PetAnchors {
  const b = gait.bob;
  const br = gait.breath;

  if (state === 'sleeping') {
    // Plump cozy shiba loaf with curled donut tail perched on rump
    fillShadedEllipse(c, 36, 40 + br, 17, 9, fur, { hiBand: 2, shBand: 2 });
    fillEllipse(c, 34, 44 + br, 12, 4, acc.base);
    // Curled plush donut tail
    fillShadedEllipse(c, 52, 34 + br, 6, 6, fur, { hiBand: 2, shBand: 2 });
    fillEllipse(c, 51, 35 + br, 3, 3, acc.hi);
    px(c, 51, 35 + br, fur.sh2);
    // Crossed cream front paws
    fillShadedEllipse(c, 20, 46, 6, 2, acc, { hiBand: 1, shBand: 1 });
    // Head resting peacefully on paws
    const hx = 21;
    const hy = 35 + br;
    drawPointedEar(c, hx - 7, hy - 12, hx - 10, hx - 4, hy - 5, fur, acc.hi);
    drawPointedEar(c, hx + 7, hy - 12, hx + 3, hx + 11, hy - 5, fur, acc.hi);
    fillShadedEllipse(c, hx, hy, 11, 9, fur, { hiBand: 2, shBand: 2 });
    // Cream lower cheeks & muzzle
    fillEllipse(c, hx - 2, hy + 3, 8, 4, acc.hi);
    fillEllipse(c, hx - 4, hy + 2, 4, 3, acc.hi2);
    // Unmistakable shiba maro eyebrow dots!
    rect(c, hx - 6, hy - 4, 2, 2, acc.hi2);
    rect(c, hx + 2, hy - 4, 2, 2, acc.hi2);
    drawPetEyes(c, hx - 5, hx + 3, hy, 'sleeping');
    // Glossy button nose
    rect(c, hx - 6, hy + 2, 3, 2, '#23140e');
    px(c, hx - 6, hy + 2, '#94a3b8');
    return {
      headCx: hx,
      headTopY: hy - 9,
      eyeLeftX: hx - 5,
      eyeRightX: hx + 3,
      eyeY: hy,
      neckX: hx + 6,
      neckY: hy + 7,
      neckW: 13,
      backX: 37,
      backY: 31 + br,
      backSpan: 16,
      sleeping: true,
    };
  }

  // Curled plush donut tail perched high over rump!
  const tw = gait.tailWag;
  fillShadedEllipse(c, 53, 22 + b + tw, 7, 7, fur, { hiBand: 2, shBand: 2 });
  fillEllipse(c, 52, 24 + b + tw, 4, 4, acc.hi);
  fillEllipse(c, 52, 23 + b + tw, 2, 2, fur.sh);
  px(c, 51, 22 + b + tw, fur.sh2);

  // Far sturdy shiba legs
  drawQuadLeg(c, 23 + gait.fFarX, 36 + b, 48 - gait.fFarLift, 5, fur, acc, {
    sockHeight: 4,
    isFar: true,
  });
  drawQuadLeg(c, 42 + gait.bFarX, 36 + b, 48 - gait.bFarLift, 5, fur, acc, {
    sockHeight: 4,
    isFar: true,
  });

  // Broad-chested plump shiba body
  fillAsymShape(
    c,
    24 + b + br,
    41 + b,
    (t) => {
      const curve = Math.sin(t * Math.PI);
      const l = 19 + (1 - curve) * 3;
      const r = 51 - (1 - curve) * 3;
      return [l, r];
    },
    fur,
    { hiRows: 2, shRows: 2 }
  );
  // Fluffy plush white/cream chest ruff & belly!
  fillShadedEllipse(c, 24, 34 + b, 7, 6, acc, { hiBand: 2, shBand: 1, specular: true });
  fillEllipse(c, 36, 39 + b, 9, 3, acc.base);
  // Fluffy cheek-neck ruff tufts
  px(c, 18, 33 + b, acc.hi2);
  px(c, 18, 35 + b, acc.hi);

  // Near sturdy shiba legs
  drawQuadLeg(c, 25 + gait.fNearX, 36 + b, 48 - gait.fNearLift, 5, fur, acc, { sockHeight: 4 });
  drawQuadLeg(c, 44 + gait.bNearX, 36 + b, 48 - gait.bNearLift, 5, fur, acc, { sockHeight: 4 });

  // Plump wide shiba head + thick triangular ears
  const hx = 20;
  const hy = 22 + b + br;
  const eb = gait.earBounce;
  drawPointedEar(c, hx - 7, hy - 13 + eb, hx - 11, hx - 3, hy - 5, fur, acc.hi);
  drawPointedEar(c, hx + 7, hy - 13 + eb, hx + 3, hx + 11, hy - 5, fur, acc.hi);

  // Plush broad cheeks
  fillShadedEllipse(c, hx, hy, 11, 9, fur, { hiBand: 2, shBand: 2, specular: true });
  fillEllipse(c, hx - 9, hy + 2, 3, 4, acc.hi);
  fillEllipse(c, hx + 8, hy + 2, 3, 4, fur.base);
  // Iconic shiba cream mask & muzzle
  fillShadedEllipse(c, hx - 2, hy + 4, 8, 4, acc, { hiBand: 1, shBand: 1 });
  fillShadedEllipse(c, hx - 6, hy + 3, 5, 3, acc, { hiBand: 1, shBand: 1 });
  // Iconic cream maro eyebrow dots!
  rect(c, hx - 6, hy - 5, 2, 2, acc.hi2);
  rect(c, hx + 2, hy - 5, 2, 2, acc.hi2);

  // Eyes, button nose, happy panting tongue!
  drawPetEyes(c, hx - 5, hx + 3, hy - 1, state, { irisColor: '#fbbf24', big: true });
  rect(c, hx - 9, hy + 2, 2, 1, '#fda4af');
  rect(c, hx + 5, hy + 2, 2, 1, '#fda4af');
  // Glossy black puppy nose
  rect(c, hx - 8, hy + 1, 4, 2, '#23140e');
  px(c, hx - 8, hy + 1, '#94a3b8');
  // Puppy smile
  px(c, hx - 7, hy + 4, '#3b2214');
  hline(c, hx - 6, hx - 2, hy + 5, '#3b2214');
  px(c, hx - 1, hy + 4, '#3b2214');
  if (state === 'happy') {
    // Adorable panting pink tongue!
    rect(c, hx - 5, hy + 5, 3, 4, '#fb7185');
    rect(c, hx - 4, hy + 6, 1, 2, '#fda4af');
    px(c, hx - 5, hy + 8, '#e11d48');
  }

  return {
    headCx: hx,
    headTopY: hy - 9,
    eyeLeftX: hx - 5,
    eyeRightX: hx + 3,
    eyeY: hy - 1,
    neckX: hx + 4,
    neckY: hy + 9,
    neckW: 14,
    backX: 37,
    backY: 24 + b + br,
    backSpan: 16,
    sleeping: false,
  };
}

// ============================================================================
//  SPECIES 3: BUNNY (Chubby pear-shaped bunny, tall sculpted twin ears, hop!)
// ============================================================================

function drawBunny(
  c: CanvasRenderingContext2D,
  fur: ColorRamp,
  acc: ColorRamp,
  state: PetAnimState,
  gait: GaitParams,
  phase: number
): PetAnchors {
  const p = ((phase % 4) + 4) % 4;
  // Real bunny hop cycle when walking!
  const hopBob =
    state === 'walking' ? [0, -3, -2, 0][p] : state === 'happy' ? gait.bob : 0;
  const br = gait.breath;
  const pinkInner = '#fbcfe8';
  const pinkDeep = '#f472b6';

  if (state === 'sleeping') {
    // Round marshmallow bunny loaf with both long ears folded gently back!
    fillShadedEllipse(c, 34, 39 + br, 16, 9, fur, { hiBand: 2, shBand: 2, specular: true });
    // Fluffy cotton-ball pom-pom tail
    fillShadedEllipse(c, 50, 41 + br, 5, 5, acc, { hiBand: 2, shBand: 1 });
    px(c, 49, 39 + br, '#ffffff');
    // Round resting bunny head
    const hx = 21;
    const hy = 36 + br;
    fillShadedEllipse(c, hx, hy, 9, 8, fur, { hiBand: 2, shBand: 2 });
    // Both long bunny ears folded smoothly back over the loaf!
    drawTaperedCurve(c, hx + 2, hy - 6, hx + 12, hy - 9, hx + 22, hy - 4, 3.2, 2.2, fur, 14);
    drawTaperedCurve(c, hx + 4, hy - 5, hx + 12, hy - 7, hx + 20, hy - 3, 1.5, 1, makeRamp(pinkInner), 10);
    // Tucked chest fluff
    fillEllipse(c, hx - 2, hy + 6, 5, 2, acc.hi);
    drawPetEyes(c, hx - 4, hx + 3, hy, 'sleeping');
    rect(c, hx - 2, hy + 2, 2, 1, '#fb7185');
    rect(c, hx - 7, hy + 2, 2, 1, '#fda4af');
    return {
      headCx: hx,
      headTopY: hy - 8,
      eyeLeftX: hx - 4,
      eyeRightX: hx + 3,
      eyeY: hy,
      neckX: hx + 5,
      neckY: hy + 6,
      neckW: 11,
      backX: 37,
      backY: 30 + br,
      backSpan: 14,
      sleeping: true,
    };
  }

  // Plump cotton-ball pom-pom tail!
  const tailX = 50;
  const tailY = 34 + hopBob + (state === 'happy' ? gait.tailWag : 0);
  fillShadedEllipse(c, tailX, tailY, 6, 6, acc, { hiBand: 2, shBand: 1, specular: true });
  fillEllipse(c, tailX - 1, tailY - 2, 3, 2, '#ffffff');

  // Far-side big padded hind foot & tiny front paw
  const hindKick = state === 'walking' ? [0, 4, 2, -1][p] : 0;
  const frontTuck = state === 'walking' ? [0, -2, -1, 0][p] : 0;
  fillEllipse(c, 38 + hindKick, 45 + hopBob, 7, 3, fur.sh);
  rect(c, 22 + frontTuck, 42 + hopBob, 4, 6, fur.sh);

  // Chubby pear-shaped bunny body (higher rounded haunches!)
  fillAsymShape(
    c,
    24 + hopBob + br,
    43 + hopBob,
    (t) => {
      const l = 21 + Math.pow(1 - Math.sin(t * Math.PI), 1.4) * 5;
      const r = 49 - Math.pow(1 - Math.sin(t * Math.PI), 1.3) * 4;
      return [l, r];
    },
    fur,
    { hiRows: 3, shRows: 2 }
  );
  // Fluffy snowy chest ruff & soft underbelly
  fillShadedEllipse(c, 24, 36 + hopBob, 6, 5, acc, { hiBand: 2, shBand: 1 });
  fillEllipse(c, 35, 41 + hopBob, 8, 2, acc.hi);

  // Big padded near-side hind hopping foot + thigh curve!
  fillShadedEllipse(c, 41, 38 + hopBob, 7, 6, fur, { hiBand: 1, shBand: 2 });
  fillShadedEllipse(c, 40 + hindKick, 46 + Math.min(0, hopBob + 1), 8, 3, acc, {
    hiBand: 1,
    shBand: 1,
  });
  px(c, 34 + hindKick, 46 + Math.min(0, hopBob + 1), '#fda4af');
  // Tiny delicate front paw
  drawQuadLeg(c, 23 + frontTuck, 39 + hopBob, 48 + Math.min(0, hopBob), 4, fur, acc, {
    sockHeight: 2,
    pawExtendLeft: 2,
  });

  // Round chubby bunny head
  const hx = 21;
  const hy = 25 + hopBob + br;
  const earStream = state === 'walking' && (p === 1 || p === 2) ? 2 : 0;
  const earBounce = gait.earBounce;

  // Far-side tall ear (softly tilted/drooped playfully!)
  drawTaperedCurve(
    c,
    hx - 4,
    hy - 6,
    hx - 9 + earStream,
    hy - 13 + earBounce,
    hx - 3 + earStream * 2,
    hy - 17 + earBounce,
    3.0,
    2.2,
    fur,
    14
  );
  drawTaperedCurve(
    c,
    hx - 4,
    hy - 8,
    hx - 7 + earStream,
    hy - 12 + earBounce,
    hx - 3 + earStream * 2,
    hy - 15 + earBounce,
    1.3,
    1,
    makeRamp(pinkInner),
    10
  );

  // Near-side tall sculpted perked bunny ear!
  drawTaperedCurve(
    c,
    hx + 4,
    hy - 6,
    hx + 5 + earStream,
    hy - 14 + earBounce,
    hx + 8 + earStream * 2,
    hy - 18 + earBounce,
    3.2,
    2.3,
    fur,
    16
  );
  drawTaperedCurve(
    c,
    hx + 4,
    hy - 8,
    hx + 5 + earStream,
    hy - 13 + earBounce,
    hx + 7 + earStream * 2,
    hy - 16 + earBounce,
    1.5,
    1.0,
    makeRamp(pinkInner),
    10
  );
  px(c, hx + 5 + earStream, hy - 12 + earBounce, pinkDeep);

  // Plump round cheek-puffed head
  fillShadedEllipse(c, hx, hy, 10, 9, fur, { hiBand: 2, shBand: 2, specular: true });
  fillEllipse(c, hx - 5, hy + 3, 5, 3, acc.hi);

  // Dewy sparkling bunny eyes, rosy blush & twitching pink nose!
  drawPetEyes(c, hx - 4, hx + 3, hy, state, {
    irisColor: '#f472b6',
    big: true,
    brightSparkle: true,
  });
  rect(c, hx - 8, hy + 3, 2, 2, '#fda4af');
  rect(c, hx + 5, hy + 3, 2, 2, '#fda4af');
  const noseTwitch = p % 2 === 1 ? -1 : 0;
  rect(c, hx - 3, hy + 2 + noseTwitch, 3, 2, '#fb7185');
  px(c, hx - 2, hy + 2 + noseTwitch, '#fda4af');
  // Cute bunny Y-mouth
  px(c, hx - 2, hy + 4, '#5c3a28');
  px(c, hx - 3, hy + 5, '#5c3a28');
  px(c, hx - 1, hy + 5, '#5c3a28');

  return {
    headCx: hx,
    headTopY: hy - 9,
    eyeLeftX: hx - 4,
    eyeRightX: hx + 3,
    eyeY: hy,
    neckX: hx + 4,
    neckY: hy + 8,
    neckW: 12,
    backX: 36,
    backY: 25 + hopBob + br,
    backSpan: 14,
    sleeping: false,
  };
}

// ============================================================================
//  SPECIES 4: FOX (Pointed V-muzzle, huge dark-tipped ears, MASSIVE plume tail!)
// ============================================================================

function drawFox(
  c: CanvasRenderingContext2D,
  fur: ColorRamp,
  acc: ColorRamp,
  state: PetAnimState,
  gait: GaitParams
): PetAnchors {
  const b = gait.bob;
  const br = gait.breath;
  const charcoal = makeRamp('#1e293b');
  const snowWhite = makeRamp('#ffffff');

  if (state === 'sleeping') {
    // Classic curled fox donut with GIANT white-tipped plume tail wrapped in front!
    fillShadedEllipse(c, 36, 40 + br, 16, 8, fur, { hiBand: 2, shBand: 2 });
    // Resting fox head with pointed snout tucked left
    const hx = 22;
    const hy = 35 + br;
    drawPointedEar(c, hx - 6, hy - 14, hx - 9, hx - 2, hy - 5, fur, acc.hi, '#1e293b');
    drawPointedEar(c, hx + 6, hy - 14, hx + 2, hx + 10, hy - 5, fur, acc.hi, '#1e293b');
    fillShadedEllipse(c, hx, hy, 10, 7, fur, { hiBand: 2, shBand: 2 });
    // Pointed white-cheeked V-muzzle
    fillShadedEllipse(c, hx - 7, hy + 2, 5, 3, snowWhite, { hiBand: 1, shBand: 1 });
    fillEllipse(c, hx + 1, hy + 3, 6, 3, snowWhite.base);
    rect(c, hx - 12, hy + 1, 3, 2, '#1e293b');
    drawPetEyes(c, hx - 4, hx + 3, hy, 'sleeping');
    // Massive plush tail wrapped forward like a warm blanket!
    drawTaperedCurve(c, 50, 41, 53, 47, 25, 45, 5.2, 4.0, fur, 20, {
      startT: 0.62,
      ramp: snowWhite,
    });
    return {
      headCx: hx,
      headTopY: hy - 8,
      eyeLeftX: hx - 4,
      eyeRightX: hx + 3,
      eyeY: hy,
      neckX: hx + 6,
      neckY: hy + 6,
      neckW: 11,
      backX: 37,
      backY: 32 + br,
      backSpan: 15,
      sleeping: true,
    };
  }

  // MASSIVE lush curving fox plume tail with snowy-white tip!
  const tw = gait.tailWag;
  drawTaperedCurve(c, 44, 33 + b, 57, 36 + b + tw, 60, 17 + b + tw, 4.2, 6.2, fur, 22, {
    startT: 0.64,
    ramp: snowWhite,
  });
  // Flared white tip tuft
  fillShadedEllipse(c, 61, 16 + b + tw, 4, 4, snowWhite, { hiBand: 1, shBand: 1 });
  px(c, 64, 14 + b + tw, '#ffffff');
  px(c, 63, 13 + b + tw, '#ffffff');

  // Slender dark-stocking far legs
  drawQuadLeg(c, 24 + gait.fFarX, 36 + b, 48 - gait.fFarLift, 4, fur, charcoal, {
    sockHeight: 6,
    isFar: true,
  });
  drawQuadLeg(c, 41 + gait.bFarX, 36 + b, 48 - gait.bFarLift, 4, fur, charcoal, {
    sockHeight: 6,
    isFar: true,
  });

  // Lithe tapered woodland fox body
  fillAsymShape(
    c,
    26 + b + br,
    40 + b,
    (t) => {
      const arch = Math.sin(t * Math.PI);
      const l = 21 + (1 - arch) * 3;
      const r = 47 - (1 - arch) * 3;
      return [l, r];
    },
    fur,
    { hiRows: 2, shRows: 2 }
  );
  // Crisp snowy-white chest ruff
  fillShadedEllipse(c, 25, 34 + b, 6, 5, snowWhite, { hiBand: 1, shBand: 1 });
  fillEllipse(c, 34, 38 + b, 7, 2, acc.hi);

  // Slender dark-stocking near legs
  drawQuadLeg(c, 26 + gait.fNearX, 36 + b, 48 - gait.fNearLift, 4, fur, charcoal, {
    sockHeight: 6,
  });
  drawQuadLeg(c, 43 + gait.bNearX, 36 + b, 48 - gait.bNearLift, 4, fur, charcoal, {
    sockHeight: 6,
  });

  // Pointed fox head + HUGE dark-tipped triangular ears!
  const hx = 21;
  const hy = 23 + b + br;
  const eb = gait.earBounce;
  drawPointedEar(c, hx - 6, hy - 15 + eb, hx - 10, hx - 2, hy - 5, fur, acc.hi, '#1e293b');
  drawPointedEar(c, hx + 7, hy - 15 + eb, hx + 2, hx + 11, hy - 5, fur, acc.hi, '#1e293b');

  // Head dome + flared white cheek ruffs + pointed V-muzzle!
  fillShadedEllipse(c, hx, hy, 9, 8, fur, { hiBand: 2, shBand: 2, specular: true });
  // White lower cheek sweep (classic fox mask)
  fillShadedEllipse(c, hx + 2, hy + 4, 7, 4, snowWhite, { hiBand: 1, shBand: 1 });
  // Flared cheek fur spikes
  rect(c, hx + 8, hy + 2, 3, 2, snowWhite.base);
  px(c, hx + 11, hy + 3, snowWhite.hi);
  // Pointed V-muzzle protruding left!
  fillAsymShape(
    c,
    hy,
    hy + 7,
    (t) => {
      const tipShift = Math.abs(t - 0.45) * 6;
      return [hx - 14 + tipShift, hx - 3];
    },
    fur,
    { hiRows: 1, shRows: 1 }
  );
  // White lower jaw on pointed snout
  hline(c, hx - 12, hx - 3, hy + 4, '#ffffff');
  hline(c, hx - 10, hx - 3, hy + 5, '#ffffff');
  hline(c, hx - 8, hx - 3, hy + 6, '#e2e8f0');
  // Pointed charcoal nose tip
  rect(c, hx - 14, hy + 2, 3, 2, '#1e293b');
  px(c, hx - 14, hy + 2, '#94a3b8');

  // Clever luminous fox eyes & smile
  drawPetEyes(c, hx - 5, hx + 2, hy - 1, state, {
    irisColor: '#f59e0b',
    almond: true,
    brightSparkle: true,
  });
  rect(c, hx + 4, hy + 3, 2, 1, '#fda4af');
  if (state === 'happy') {
    hline(c, hx - 10, hx - 6, hy + 5, '#3b2214');
    px(c, hx - 8, hy + 6, '#fb7185');
  }

  return {
    headCx: hx,
    headTopY: hy - 8,
    eyeLeftX: hx - 5,
    eyeRightX: hx + 2,
    eyeY: hy - 1,
    neckX: hx + 3,
    neckY: hy + 8,
    neckW: 12,
    backX: 35,
    backY: 26 + b + br,
    backSpan: 14,
    sleeping: false,
  };
}

// ============================================================================
//  SPECIES 5: DUCK (Plump waddling waterfowl, orange bill, layered wing, NO 4 legs!)
// ============================================================================

function drawDuck(
  c: CanvasRenderingContext2D,
  fur: ColorRamp,
  acc: ColorRamp,
  state: PetAnimState,
  gait: GaitParams,
  phase: number
): PetAnchors {
  const p = ((phase % 4) + 4) % 4;
  const waddleBob = state === 'walking' ? [0, -1, 0, -1][p] : state === 'happy' ? gait.bob : 0;
  const br = gait.breath;
  // Use accent ramp for bright sculpted bill & webbed feet (default #f97316 orange!)
  const billRamp = acc;

  if (state === 'sleeping') {
    // Plump sitting duck loaf on ground, webbed feet tucked underneath!
    // Perky tail feathers at back
    drawPointedEar(c, 55, 31 + br, 46, 51, 41 + br, fur);
    // Boat-shaped plump body resting low on ground
    fillAsymShape(
      c,
      30 + br,
      48,
      (t) => {
        const l = 17 + Math.pow(Math.abs(t - 0.55), 1.6) * 8;
        const r = 52 - Math.pow(Math.abs(t - 0.45), 1.5) * 9;
        return [l, r];
      },
      fur,
      { hiRows: 3, shRows: 2 }
    );
    // Layered folded wing resting smoothly on side
    fillShadedEllipse(c, 37, 40 + br, 10, 5, fur, { hiBand: 1, shBand: 2 });
    hline(c, 31, 43, 39 + br, fur.hi2);
    hline(c, 32, 44, 42 + br, fur.sh);
    // Tucked sleeping head nestled back onto shoulder
    const hx = 22;
    const hy = 29 + br;
    fillShadedEllipse(c, hx, hy, 9, 8, fur, { hiBand: 2, shBand: 2, specular: true });
    // Little duck crown tuft
    rect(c, hx - 1, hy - 10, 2, 3, fur.hi2);
    px(c, hx + 1, hy - 9, fur.hi);
    // Sculpted flat orange bill
    fillAsymShape(
      c,
      hy,
      hy + 5,
      (t) => [hx - 14 + (t > 0.6 ? 2 : 0), hx - 6],
      billRamp,
      { hiRows: 2, shRows: 1 }
    );
    px(c, hx - 10, hy + 1, billRamp.sh2);
    drawPetEyes(c, hx - 4, hx + 2, hy - 1, 'sleeping');
    rect(c, hx - 1, hy + 2, 3, 2, '#fda4af');
    return {
      headCx: hx,
      headTopY: hy - 8,
      eyeLeftX: hx - 4,
      eyeRightX: hx + 2,
      eyeY: hy - 1,
      neckX: hx + 3,
      neckY: hy + 8,
      neckW: 11,
      backX: 37,
      backY: 31 + br,
      backSpan: 15,
      sleeping: true,
    };
  }

  // Cute alternating webbed orange paddling feet (ONLY 2 bird feet — NO mammal legs!)
  const f1X = state === 'walking' ? [-3, 0, 3, 0][p] : 0;
  const f1Lift = state === 'walking' ? [0, 2, 0, 0][p] : state === 'happy' ? gait.fNearLift : 0;
  const f2X = state === 'walking' ? [3, 0, -3, 0][p] : 0;
  const f2Lift = state === 'walking' ? [0, 0, 0, 2][p] : state === 'happy' ? gait.bNearLift : 0;

  // Far webbed foot
  rect(c, 31 + f2X, 41 + waddleBob, 3, 5 - f2Lift, billRamp.sh);
  rect(c, 26 + f2X, 46 - f2Lift, 9, 2, billRamp.sh);
  px(c, 25 + f2X, 47 - f2Lift, billRamp.sh2);

  // Perky layered duck tail feathers!
  const tailLift = state === 'happy' ? -2 : state === 'walking' ? (p % 2 === 1 ? -1 : 0) : 0;
  drawPointedEar(c, 57, 22 + waddleBob + tailLift, 46, 53, 33 + waddleBob, fur);
  drawPointedEar(c, 54, 26 + waddleBob + tailLift, 45, 51, 36 + waddleBob, fur);

  // Graceful plump boat-shaped duck body + neck!
  fillAsymShape(
    c,
    25 + waddleBob + br,
    43 + waddleBob,
    (t) => {
      const belly = Math.sin(t * Math.PI);
      const l = 17 + (1 - belly) * 5 + (t < 0.25 ? 2 : 0);
      const r = 52 - (1 - belly) * 6;
      return [l, r];
    },
    fur,
    { hiRows: 3, shRows: 2 }
  );
  // Warm sunlit breast highlight
  fillEllipse(c, 24, 34 + waddleBob, 5, 5, fur.hi2);

  // Near webbed orange paddling foot
  rect(c, 35 + f1X, 41 + waddleBob, 3, 5 - f1Lift, billRamp.base);
  rect(c, 29 + f1X, 46 - f1Lift, 10, 2, billRamp.base);
  hline(c, 30 + f1X, 37 + f1X, 46 - f1Lift, billRamp.hi);
  px(c, 28 + f1X, 47 - f1Lift, billRamp.sh);

  // Sculpted layered folded duck wing (flutters during waddle & happy!)
  const wingLift =
    state === 'happy' ? -4 : state === 'walking' ? [0, -2, 0, -1][p] : 0;
  fillShadedEllipse(c, 37, 34 + waddleBob + wingLift, 10, 5, fur, { hiBand: 1, shBand: 2 });
  // 3 scalloped overlapping feather tiers!
  hline(c, 30, 42, 31 + waddleBob + wingLift, fur.hi2);
  hline(c, 31, 44, 34 + waddleBob + wingLift, fur.sh);
  hline(c, 33, 45, 36 + waddleBob + wingLift, fur.sh);
  px(c, 45, 33 + waddleBob + wingLift, fur.hi);
  px(c, 46, 35 + waddleBob + wingLift, fur.sh2);

  // Smooth neck connecting body to duck head
  rect(c, 19, 23 + waddleBob + br, 9, 7, fur.base);
  rect(c, 20, 23 + waddleBob + br, 2, 6, fur.hi);

  // Smooth round duck head + adorable head feather tuft
  const hx = 21;
  const hy = 20 + waddleBob + br;
  fillShadedEllipse(c, hx, hy, 9, 8, fur, { hiBand: 2, shBand: 2, specular: true });
  // Cute 2-feather duck crest tuft
  rect(c, hx - 1, hy - 10, 2, 3, fur.hi2);
  rect(c, hx + 1, hy - 9, 2, 2, fur.hi);

  // Sculpted flat orange duck bill!
  fillAsymShape(
    c,
    hy,
    hy + 4,
    (t) => [hx - 15 + (t === 0 ? 2 : 0), hx - 6],
    billRamp,
    { hiRows: 2, shRows: 1 }
  );
  px(c, hx - 11, hy + 1, billRamp.sh2); // tiny nostril
  if (state === 'happy') {
    // Open happy quacking lower bill!
    rect(c, hx - 13, hy + 4, 7, 2, '#fb7185');
    rect(c, hx - 14, hy + 5, 8, 2, billRamp.sh);
  } else {
    hline(c, hx - 14, hx - 7, hy + 4, billRamp.sh);
  }

  // Sparkling duck eyes & rosy cheeks
  drawPetEyes(c, hx - 4, hx + 2, hy - 1, state, {
    irisColor: '#38bdf8',
    big: true,
    brightSparkle: true,
  });
  rect(c, hx - 2, hy + 3, 3, 2, '#fda4af');
  rect(c, hx + 5, hy + 2, 2, 2, '#fda4af');

  return {
    headCx: hx,
    headTopY: hy - 8,
    eyeLeftX: hx - 4,
    eyeRightX: hx + 2,
    eyeY: hy - 1,
    neckX: hx + 2,
    neckY: hy + 8,
    neckW: 11,
    backX: 37,
    backY: 25 + waddleBob + br,
    backSpan: 15,
    sleeping: false,
  };
}

// ============================================================================
//  SPECIES 6: DRAGON (Elongated snout, golden horns, ribbed belly, flapping bat-wings, spaded tail!)
// ============================================================================

function drawDragon(
  c: CanvasRenderingContext2D,
  fur: ColorRamp,
  acc: ColorRamp,
  state: PetAnimState,
  gait: GaitParams
): PetAnchors {
  const b = gait.bob;
  const br = gait.breath;
  const wingMembrane = makeRamp(acc.base);

  if (state === 'sleeping') {
    // Curled sleeping baby dragon with wings folded over back & spaded tail wrapped!
    fillShadedEllipse(c, 36, 40 + br, 16, 8, fur, { hiBand: 2, shBand: 2 });
    // Folded bat-wing draped snugly on side
    fillAsymShape(
      c,
      33 + br,
      43 + br,
      (t) => [29 + t * 4, 48 - t * 3],
      wingMembrane,
      { hiRows: 1, shRows: 2 }
    );
    drawPixelLine(c, 29, 34 + br, 47, 36 + br, 2, fur.sh2);
    // Dorsal spine nubs along back
    rect(c, 33, 31 + br, 3, 2, acc.hi);
    rect(c, 39, 31 + br, 3, 2, acc.hi);
    // Long spaded tail curled around front
    drawTaperedCurve(c, 50, 41, 57, 46, 33, 47, 3.0, 1.6, fur, 16);
    // Heart/spade arrowhead tip
    rect(c, 29, 45, 4, 4, acc.base);
    px(c, 28, 46, acc.hi2);
    // Resting elongated dragon head with curved horns
    const hx = 22;
    const hy = 35 + br;
    drawTaperedCurve(c, hx + 1, hy - 6, hx + 6, hy - 12, hx + 10, hy - 11, 2.0, 1.0, acc, 8);
    drawTaperedCurve(c, hx - 3, hy - 6, hx + 1, hy - 11, hx + 4, hy - 10, 1.8, 1.0, acc, 8);
    fillShadedEllipse(c, hx, hy, 9, 7, fur, { hiBand: 2, shBand: 2 });
    fillShadedEllipse(c, hx - 7, hy + 1, 6, 4, fur, { hiBand: 1, shBand: 1 });
    hline(c, hx - 12, hx - 2, hy + 4, acc.base);
    px(c, hx - 11, hy, fur.sh2);
    drawPetEyes(c, hx - 4, hx + 3, hy - 1, 'sleeping');
    return {
      headCx: hx,
      headTopY: hy - 7,
      eyeLeftX: hx - 4,
      eyeRightX: hx + 3,
      eyeY: hy - 1,
      neckX: hx + 6,
      neckY: hy + 6,
      neckW: 11,
      backX: 37,
      backY: 32 + br,
      backSpan: 15,
      sleeping: true,
    };
  }

  const wf = Math.round(gait.wingFlap * 0.7);
  const tw = gait.tailWag;

  // Far-side bat-wing behind shoulder
  fillAsymShape(
    c,
    13 + b + wf,
    25 + b + Math.round(wf * 0.4),
    (t) => [27 + t * 2, 39 - Math.abs(t - 0.35) * 8],
    wingMembrane,
    { hiRows: 1, shRows: 2 }
  );
  drawPixelLine(c, 27, 24 + b, 30, 13 + b + wf, 2, fur.sh2);

  // Long sweeping spaded dragon tail!
  drawTaperedCurve(c, 45, 34 + b, 55, 38 + b + tw, 60, 26 + b + tw, 3.2, 1.6, fur, 18);
  // Tail dorsal spines
  px(c, 50, 33 + b + tw, acc.hi);
  px(c, 54, 32 + b + tw, acc.hi);
  // Iconic spaded dragon tail tip!
  fillShadedEllipse(c, 61, 25 + b + tw, 3, 3, acc, { hiBand: 1, shBand: 1 });
  px(c, 63, 22 + b + tw, acc.hi2);
  px(c, 64, 23 + b + tw, acc.base);

  // Far clawed dragon legs
  drawQuadLeg(c, 24 + gait.fFarX, 36 + b, 48 - gait.fFarLift, 4, fur, fur, {
    sockHeight: 2,
    isFar: true,
  });
  drawQuadLeg(c, 40 + gait.bFarX, 36 + b, 48 - gait.bFarLift, 4, fur, fur, {
    sockHeight: 2,
    isFar: true,
  });

  // Arched baby dragon body + dorsal spines + ribbed pale belly scales!
  fillAsymShape(
    c,
    25 + b + br,
    40 + b,
    (t) => {
      const arch = Math.sin(t * Math.PI);
      const l = 21 + (1 - arch) * 3;
      const r = 47 - (1 - arch) * 2;
      return [l, r];
    },
    fur,
    { hiRows: 2, shRows: 2 }
  );
  // Dorsal spines along back
  rect(c, 29, 23 + b + br, 3, 3, acc.hi);
  rect(c, 35, 22 + b + br, 3, 3, acc.hi);
  rect(c, 41, 24 + b + br, 3, 2, acc.base);
  // Segmented ribbed pale belly scales!
  fillShadedEllipse(c, 33, 37 + b, 10, 4, acc, { hiBand: 1, shBand: 1 });
  for (let rx = 25; rx <= 41; rx += 3) {
    rect(c, rx, 35 + b, 1, 5, acc.sh);
  }
  // Ribbed neck scales
  rect(c, 20, 29 + b, 5, 8, acc.base);
  hline(c, 20, 24, 31 + b, acc.sh);
  hline(c, 20, 24, 34 + b, acc.sh);

  // Near clawed dragon legs with tiny golden claws!
  drawQuadLeg(c, 26 + gait.fNearX, 36 + b, 48 - gait.fNearLift, 4, fur, fur, { sockHeight: 2 });
  px(c, 24 + gait.fNearX, 47 - gait.fNearLift, acc.hi2);
  drawQuadLeg(c, 42 + gait.bNearX, 36 + b, 48 - gait.bNearLift, 4, fur, fur, { sockHeight: 2 });
  px(c, 40 + gait.bNearX, 47 - gait.bNearLift, acc.hi2);

  // Sculpted foreground flapping pixel bat-wing!
  const wx0 = 31;
  const wy0 = 26 + b;
  const wTopY = 11 + b + wf;
  fillAsymShape(
    c,
    wTopY,
    wy0 + 2,
    (t) => {
      const spread = Math.sin(t * Math.PI * 0.85);
      const l = wx0 + (1 - t) * 4;
      const r = wx0 + 18 - (1 - spread) * 7;
      return [l, r];
    },
    wingMembrane,
    { hiRows: 2, shRows: 2 }
  );
  // Wing bone arm & finger ribs
  drawPixelLine(c, wx0, wy0, wx0 + 8, wTopY, 2, fur.sh2);
  drawPixelLine(c, wx0 + 8, wTopY, wx0 + 17, wTopY + 5, 1, fur.sh2);
  drawPixelLine(c, wx0 + 8, wTopY + 1, wx0 + 14, wy0 - 2, 1, fur.sh);
  drawPixelLine(c, wx0 + 8, wTopY + 2, wx0 + 10, wy0, 1, fur.sh);

  // Elongated friendly dragon head + curved golden horns!
  const hx = 21;
  const hy = 22 + b + br;
  // Curved horns sweeping back
  drawTaperedCurve(c, hx - 2, hy - 6, hx + 1, hy - 12, hx + 5, hy - 13, 2.0, 1.0, acc, 10);
  drawTaperedCurve(c, hx + 3, hy - 6, hx + 8, hy - 12, hx + 12, hy - 11, 2.2, 1.1, acc, 10);

  fillShadedEllipse(c, hx, hy, 9, 8, fur, { hiBand: 2, shBand: 2, specular: true });
  // Elongated sculpted dragon snout protruding left
  fillShadedEllipse(c, hx - 8, hy + 2, 7, 4, fur, { hiBand: 2, shBand: 1 });
  // Pale jaw underside
  hline(c, hx - 13, hx - 2, hy + 5, acc.hi);
  hline(c, hx - 11, hx - 2, hy + 6, acc.base);
  // Cute nostril & cheek ridge
  px(c, hx - 12, hy + 1, fur.sh2);
  px(c, hx - 12, hy, fur.hi2);
  // Tiny cute ivory fang peek
  px(c, hx - 10, hy + 5, '#ffffff');
  if (state === 'happy') {
    // Cheerful tiny warm dragon spark floating by snout!
    rect(c, hx - 17, hy, 2, 2, '#fde047');
    px(c, hx - 18, hy - 1, '#fb923c');
    px(c, hx - 16, hy - 1, '#fef9c3');
  }

  // Jewel-like dragon eyes
  drawPetEyes(c, hx - 5, hx + 2, hy - 1, state, {
    irisColor: '#facc15',
    almond: true,
    brightSparkle: true,
  });
  rect(c, hx + 4, hy + 3, 2, 1, '#fda4af');

  return {
    headCx: hx,
    headTopY: hy - 8,
    eyeLeftX: hx - 5,
    eyeRightX: hx + 2,
    eyeY: hy - 1,
    neckX: hx + 3,
    neckY: hy + 8,
    neckW: 12,
    backX: 35,
    backY: 25 + b + br,
    backSpan: 14,
    sleeping: false,
  };
}

// ============================================================================
//  SPECIES 7: PANDA (Extra-round roly-poly bamboo bear, angled eye patches, black saddle!)
// ============================================================================

function drawPanda(
  c: CanvasRenderingContext2D,
  fur: ColorRamp,
  acc: ColorRamp,
  state: PetAnimState,
  gait: GaitParams
): PetAnchors {
  const b = gait.bob;
  const br = gait.breath;
  // Canonical character.ts Panda palette: fur = '#1e293b' (charcoal-black), acc = '#f1f5f9' (snow-white)
  const dark = fur;
  const bodyLight = acc;

  if (state === 'sleeping') {
    // Giant round roly-poly mochi-ball sleeping panda!
    fillShadedEllipse(c, 37, 38 + br, 17, 10, bodyLight, { hiBand: 2, shBand: 2, specular: true });
    // Iconic dark shoulder saddle band
    fillShadedEllipse(c, 29, 38 + br, 6, 9, dark, { hiBand: 1, shBand: 1 });
    // Tiny dark round puff tail
    fillShadedEllipse(c, 54, 41 + br, 4, 4, dark, { hiBand: 1, shBand: 1 });
    // Stubby dark front paws under chin
    fillShadedEllipse(c, 20, 46, 5, 3, dark, { hiBand: 1, shBand: 1 });
    // Oversized round panda head
    const hx = 21;
    const hy = 34 + br;
    fillShadedEllipse(c, hx - 8, hy - 8, 4, 4, dark, { hiBand: 1, shBand: 1 });
    fillShadedEllipse(c, hx + 8, hy - 8, 4, 4, dark, { hiBand: 1, shBand: 1 });
    fillShadedEllipse(c, hx, hy, 11, 9, bodyLight, { hiBand: 2, shBand: 2, specular: true });
    // Angled charcoal eye patches
    fillEllipse(c, hx - 5, hy, 4, 3, dark.base);
    px(c, hx - 7, hy + 2, dark.base);
    fillEllipse(c, hx + 4, hy, 4, 3, dark.base);
    px(c, hx + 6, hy + 2, dark.base);
    // Bright sleeping curves visible on dark patches
    drawPetEyes(c, hx - 5, hx + 4, hy, 'sleeping', { sleepColor: '#f8fafc' });
    rect(c, hx - 2, hy + 3, 3, 2, dark.sh2);
    rect(c, hx - 9, hy + 3, 2, 1, '#fda4af');
    rect(c, hx + 6, hy + 3, 2, 1, '#fda4af');
    return {
      headCx: hx,
      headTopY: hy - 9,
      eyeLeftX: hx - 5,
      eyeRightX: hx + 4,
      eyeY: hy,
      neckX: hx + 6,
      neckY: hy + 7,
      neckW: 14,
      backX: 38,
      backY: 28 + br,
      backSpan: 16,
      sleeping: true,
    };
  }

  // Tiny round dark panda puff tail
  fillShadedEllipse(c, 53, 34 + b + (state === 'happy' ? gait.tailWag : 0), 4, 4, dark, {
    hiBand: 1,
    shBand: 1,
  });

  // Chunky stubby dark far legs
  drawQuadLeg(c, 22 + gait.fFarX, 36 + b, 48 - gait.fFarLift, 6, dark, dark, {
    sockHeight: 3,
    isFar: true,
  });
  drawQuadLeg(c, 41 + gait.bFarX, 36 + b, 48 - gait.bFarLift, 6, dark, dark, {
    sockHeight: 3,
    isFar: true,
  });

  // Extra-round roly-poly chubby panda body!
  fillShadedEllipse(c, 36, 33 + b + br, 16, 10, bodyLight, { hiBand: 3, shBand: 2, specular: true });
  // Iconic charcoal-black shoulder saddle / chest band!
  fillAsymShape(
    c,
    24 + b + br,
    41 + b,
    (t) => [21 + Math.abs(t - 0.5) * 3, 33 - Math.abs(t - 0.5) * 2],
    dark,
    { hiRows: 2, shRows: 2 }
  );
  // Crisp white lower belly peeking cleanly behind saddle
  fillShadedEllipse(c, 41, 35 + b + br, 9, 7, bodyLight, { hiBand: 2, shBand: 2 });

  // Chunky stubby dark near paws (front paw waves cheerfully when happy!)
  if (state === 'happy') {
    fillShadedEllipse(c, 22, 37 + b, 4, 5, dark, { hiBand: 1, shBand: 1 });
    px(c, 20, 36 + b, '#fda4af');
  } else {
    drawQuadLeg(c, 24 + gait.fNearX, 36 + b, 48 - gait.fNearLift, 6, dark, dark, {
      sockHeight: 3,
    });
  }
  drawQuadLeg(c, 43 + gait.bNearX, 36 + b, 48 - gait.bNearLift, 6, dark, dark, {
    sockHeight: 3,
  });

  // Oversized round snow-white panda head + round black bear ears!
  const hx = 21;
  const hy = 22 + b + br;
  const eb = gait.earBounce;
  fillShadedEllipse(c, hx - 8, hy - 8 + eb, 4, 4, dark, { hiBand: 1, shBand: 1 });
  fillShadedEllipse(c, hx + 8, hy - 8 + eb, 4, 4, dark, { hiBand: 1, shBand: 1 });

  fillShadedEllipse(c, hx, hy, 12, 10, bodyLight, { hiBand: 3, shBand: 2, specular: true });

  // Unmistakable ANGLED oval charcoal eye patches!
  fillEllipse(c, hx - 5, hy + 1, 4, 4, dark.base);
  px(c, hx - 8, hy + 3, dark.sh);
  px(c, hx - 3, hy - 2, dark.hi);
  fillEllipse(c, hx + 4, hy + 1, 4, 4, dark.base);
  px(c, hx + 7, hy + 3, dark.sh);
  px(c, hx + 2, hy - 2, dark.hi);

  // Expressive glowing eyes inside dark patches
  if (state === 'happy') {
    drawPetEyes(c, hx - 5, hx + 4, hy, 'happy', { sleepColor: '#ffffff' });
  } else {
    drawPetEyes(c, hx - 5, hx + 4, hy, state, {
      irisColor: '#38bdf8',
      brightSparkle: true,
    });
  }

  // Soft rosy cheeks + cute triangular bear nose + smiling bear mouth!
  rect(c, hx - 9, hy + 5, 2, 2, '#fda4af');
  rect(c, hx + 6, hy + 5, 2, 2, '#fda4af');
  rect(c, hx - 2, hy + 3, 4, 2, dark.sh2);
  px(c, hx - 1, hy + 5, dark.sh2);
  px(c, hx - 3, hy + 6, dark.sh2);
  px(c, hx + 1, hy + 6, dark.sh2);
  if (state === 'happy') {
    rect(c, hx - 2, hy + 6, 3, 2, '#fb7185');
  }

  return {
    headCx: hx,
    headTopY: hy - 10,
    eyeLeftX: hx - 5,
    eyeRightX: hx + 4,
    eyeY: hy,
    neckX: hx + 5,
    neckY: hy + 10,
    neckW: 14,
    backX: 38,
    backY: 23 + b + br,
    backSpan: 16,
    sleeping: false,
  };
}

// ============================================================================
//  SPECIES 8: PENGUIN (Upright waddling oval tuxedo silhouette! Totally distinct!)
// ============================================================================

function drawPenguin(
  c: CanvasRenderingContext2D,
  fur: ColorRamp,
  acc: ColorRamp,
  state: PetAnimState,
  gait: GaitParams,
  phase: number
): PetAnchors {
  const p = ((phase % 4) + 4) % 4;
  const waddleBob = state === 'walking' ? [0, -1, 0, -1][p] : state === 'happy' ? gait.bob : 0;
  const br = gait.breath;
  const orange = makeRamp('#f97316');
  const cx = 34;

  if (state === 'sleeping') {
    // Cozy hunched oval sleeping penguin puffball!
    fillShadedEllipse(c, cx, 33 + br, 13, 14, fur, { hiBand: 2, shBand: 2, specular: true });
    // Snow-white plump oval belly & face mask
    fillShadedEllipse(c, cx - 2, 36 + br, 9, 10, acc, { hiBand: 2, shBand: 1 });
    fillEllipse(c, cx - 5, 25 + br, 4, 4, acc.hi);
    fillEllipse(c, cx + 1, 25 + br, 4, 4, acc.hi);
    // Snugly folded side flipper
    fillShadedEllipse(c, cx + 9, 36 + br, 4, 8, fur, { hiBand: 1, shBand: 2 });
    // Pointed golden-orange beak tucked gently
    rect(c, cx - 10, 26 + br, 5, 3, orange.base);
    hline(c, cx - 9, cx - 6, 26 + br, '#facc15');
    // Tucked orange feet peeking slightly at bottom
    rect(c, cx - 7, 46, 5, 2, orange.base);
    rect(c, cx + 1, 46, 5, 2, orange.base);
    drawPetEyes(c, cx - 6, cx + 1, 24 + br, 'sleeping');
    rect(c, cx - 9, 27 + br, 2, 1, '#fda4af');
    rect(c, cx + 3, 27 + br, 2, 1, '#fda4af');
    return {
      headCx: cx - 1,
      headTopY: 19 + br,
      eyeLeftX: cx - 6,
      eyeRightX: cx + 1,
      eyeY: 24 + br,
      neckX: cx - 2,
      neckY: 29 + br,
      neckW: 15,
      backX: cx + 10,
      backY: 32 + br,
      backSpan: 10,
      isUpright: true,
      sleeping: true,
    };
  }

  // Alternating webbed orange waddling feet!
  const lStep = state === 'walking' ? [-2, 0, 2, 0][p] : 0;
  const lLift = state === 'walking' ? [0, 2, 0, 0][p] : state === 'happy' ? gait.fNearLift : 0;
  const rStep = state === 'walking' ? [2, 0, -2, 0][p] : 0;
  const rLift = state === 'walking' ? [0, 0, 0, 2][p] : state === 'happy' ? gait.bNearLift : 0;

  // Far left webbed foot
  rect(c, cx - 9 + lStep, 44 - lLift, 8, 4, orange.sh);
  hline(c, cx - 8 + lStep, cx - 2 + lStep, 44 - lLift, orange.base);

  // Stubby tuxedo tail feather triangle at lower back
  drawPointedEar(c, cx + 17, 39 + waddleBob, cx + 10, cx + 13, 44 + waddleBob, fur);

  // Far-side left flipper wing peeking forward-left (flaps enthusiastically!)
  const flipUp = state === 'happy' ? -6 : state === 'walking' ? [-2, 1, -2, 1][p] : 0;
  drawTaperedCurve(
    c,
    cx - 10,
    27 + waddleBob,
    cx - 15,
    30 + waddleBob + flipUp,
    cx - 17,
    25 + waddleBob + flipUp,
    3.2,
    2.0,
    fur,
    10
  );

  // Upright plump egg/oval tuxedo body!
  fillAsymShape(
    c,
    12 + waddleBob + br,
    45 + waddleBob,
    (t) => {
      // Narrower round head at top, plump oval tummy toward bottom!
      const hw = t < 0.35 ? 6 + Math.sin((t / 0.35) * (Math.PI / 2)) * 5 : 11 + Math.sin(((t - 0.35) / 0.65) * Math.PI) * 3.5;
      return [cx - hw, cx + hw];
    },
    fur,
    { hiRows: 3, shRows: 2 }
  );

  // Snow-white plump oval belly + heart-shaped penguin face mask!
  fillShadedEllipse(c, cx - 2, 35 + waddleBob + br, 9, 9, acc, {
    hiBand: 2,
    shBand: 2,
    specular: true,
  });
  // Heart-shaped face arches
  fillEllipse(c, cx - 6, 22 + waddleBob + br, 5, 5, acc.hi);
  fillEllipse(c, cx + 1, 22 + waddleBob + br, 5, 5, acc.hi);
  // Subtle forehead widow's peak in tuxedo color
  rect(c, cx - 3, 16 + waddleBob + br, 2, 3, fur.base);

  // Near right webbed orange foot
  rect(c, cx + 1 + rStep, 44 - rLift, 9, 4, orange.base);
  hline(c, cx + 2 + rStep, cx + 8 + rStep, 44 - rLift, '#facc15');
  px(c, cx + rStep, 47 - rLift, orange.sh);

  // Near-side sculpted tuxedo flipper wing (flapping out when happy or waddling!)
  if (state === 'happy') {
    drawTaperedCurve(
      c,
      cx + 9,
      27 + waddleBob,
      cx + 15,
      23 + waddleBob + flipUp,
      cx + 18,
      19 + waddleBob + flipUp,
      3.5,
      2.2,
      fur,
      10
    );
  } else {
    drawTaperedCurve(
      c,
      cx + 8,
      26 + waddleBob,
      cx + 14,
      31 + waddleBob - flipUp,
      cx + 14,
      38 + waddleBob - flipUp,
      3.8,
      2.3,
      fur,
      12
    );
  }

  // Bright golden-orange pointed beak pointing left!
  const beakY = 22 + waddleBob + br;
  fillAsymShape(
    c,
    beakY,
    beakY + 4,
    (t) => [cx - 14 + Math.abs(t - 0.35) * 6, cx - 6],
    orange,
    { hiRows: 1, shRows: 1 }
  );
  hline(c, cx - 12, cx - 7, beakY + 1, '#facc15');
  if (state === 'happy') {
    // Open happy chirping lower beak!
    rect(c, cx - 11, beakY + 4, 5, 2, '#fb7185');
    hline(c, cx - 12, cx - 7, beakY + 5, orange.sh);
  }

  // Sparkling penguin eyes & rosy cheeks
  drawPetEyes(c, cx - 7, cx, 20 + waddleBob + br, state, {
    irisColor: '#38bdf8',
    big: true,
    brightSparkle: true,
  });
  rect(c, cx - 10, 24 + waddleBob + br, 2, 2, '#fda4af');
  rect(c, cx + 3, 23 + waddleBob + br, 3, 2, '#fda4af');

  return {
    headCx: cx - 1,
    headTopY: 12 + waddleBob + br,
    eyeLeftX: cx - 7,
    eyeRightX: cx,
    eyeY: 20 + waddleBob + br,
    neckX: cx - 2,
    neckY: 27 + waddleBob + br,
    neckW: 16,
    backX: cx + 10,
    backY: 28 + waddleBob + br,
    backSpan: 10,
    isUpright: true,
    sleeping: false,
  };
}

// ============================================================================
//  ALL 9 DYNAMICALLY ANCHORED HI-RES PET OUTFITS
// ============================================================================

function drawPetOutfit(
  c: CanvasRenderingContext2D,
  outfit: PetOutfit,
  a: PetAnchors,
  state: PetAnimState,
  phase: number
) {
  if (outfit === 'none') return;
  const p = ((phase % 4) + 4) % 4;
  const flutter = state === 'sleeping' ? 0 : p % 2 === 1 ? -1 : 1;

  if (outfit === 'scarf') {
    // Knitted striped crimson scarf with fluttering tasseled tail!
    const x0 = Math.round(a.neckX - a.neckW / 2);
    const y0 = Math.round(a.neckY - 2);
    const w = Math.max(10, Math.round(a.neckW));
    // Wrapped knitted neck collar
    rect(c, x0, y0, w, 5, '#e11d48');
    hline(c, x0 + 1, x0 + w - 2, y0, '#fb7185');
    hline(c, x0 + 1, x0 + w - 2, y0 + 4, '#9f1239');
    // Cozy knit stripes
    for (let sx = x0 + 2; sx < x0 + w - 2; sx += 4) {
      rect(c, sx, y0 + 1, 2, 3, '#fef08a');
    }
    // Knot & fluttering scarf tail
    const tailX = a.isUpright ? x0 + w - 5 : x0 + w - 4;
    rect(c, tailX - 1, y0 + 1, 5, 4, '#f43f5e');
    rect(c, tailX + flutter, y0 + 4, 4, 6, '#e11d48');
    rect(c, tailX + flutter, y0 + 5, 1, 5, '#fb7185');
    rect(c, tailX + flutter, y0 + 7, 4, 1, '#fef08a');
    // Tassel fringe pixels
    px(c, tailX + flutter, y0 + 10, '#fef08a');
    px(c, tailX + flutter + 2, y0 + 10, '#fef08a');
    px(c, tailX + flutter + 3, y0 + 10, '#fb7185');
    return;
  }

  if (outfit === 'bowtie') {
    // Sculpted satin bowtie with golden silk knot & collar strap
    const cx = Math.round(a.neckX - (a.isUpright ? 1 : 2));
    const cy = Math.round(a.neckY);
    // Subtle collar band
    hline(c, cx - 5, cx + 6, cy, '#991b1b');
    // Left bow wing
    rect(c, cx - 6, cy - 3, 5, 6, '#ef4444');
    rect(c, cx - 5, cy - 2, 3, 2, '#f87171');
    rect(c, cx - 6, cy + 2, 5, 1, '#b91c1c');
    // Right bow wing
    rect(c, cx + 2, cy - 3, 5, 6, '#ef4444');
    rect(c, cx + 3, cy - 2, 3, 2, '#f87171');
    rect(c, cx + 2, cy + 2, 5, 1, '#b91c1c');
    // Satin golden center knot
    rect(c, cx - 1, cy - 2, 3, 4, '#eab308');
    rect(c, cx - 1, cy - 2, 2, 2, '#fef08a');
    return;
  }

  if (outfit === 'crown') {
    // Jeweled 3-pronged gold crown resting snugly on headTopY (clamped safely for 1px outline)
    const cx = Math.round(a.headCx);
    const by = Math.max(10, Math.round(a.headTopY + 1));
    // Crown base rim
    rect(c, cx - 7, by - 4, 14, 5, '#eab308');
    hline(c, cx - 6, cx + 5, by - 4, '#fde047');
    hline(c, cx - 7, cx + 6, by, '#a16207');
    // 3 sculpted prongs with pearl/gold tips
    rect(c, cx - 7, by - 7, 3, 3, '#eab308');
    px(c, cx - 6, by - 8, '#fef9c3');
    rect(c, cx - 2, by - 8, 4, 4, '#facc15');
    rect(c, cx - 1, by - 9, 2, 1, '#fef9c3');
    rect(c, cx + 4, by - 7, 3, 3, '#eab308');
    px(c, cx + 5, by - 8, '#fef9c3');
    // Sparkling ruby & sapphire jewels!
    rect(c, cx - 1, by - 3, 2, 2, '#f43f5e');
    px(c, cx - 1, by - 3, '#fda4af');
    px(c, cx - 5, by - 2, '#38bdf8');
    px(c, cx + 4, by - 2, '#34d399');
    return;
  }

  if (outfit === 'hat') {
    // Cozy woven golden-straw / sailor sun hat with crimson ribbon & tiny flower!
    const cx = Math.round(a.headCx);
    const by = Math.max(10, Math.round(a.headTopY + 1));
    const straw = makeRamp('#f59e0b');
    // Wide curved brim
    rect(c, cx - 11, by - 2, 22, 3, straw.base);
    hline(c, cx - 10, cx + 9, by - 2, straw.hi2);
    hline(c, cx - 10, cx + 9, by, straw.sh);
    // Rounded woven dome crown
    fillShadedEllipse(c, cx, by - 5, 7, 4, straw, { hiBand: 2, shBand: 1 });
    // Subtle woven straw texture ticks
    px(c, cx - 4, by - 6, straw.sh);
    px(c, cx + 2, by - 6, straw.sh);
    // Crimson ribbon band
    rect(c, cx - 7, by - 4, 14, 2, '#ef4444');
    hline(c, cx - 6, cx + 5, by - 4, '#f87171');
    // Cute tiny sailor bow / daisy accent on right side
    rect(c, cx + 4, by - 5, 3, 3, '#fef9c3');
    px(c, cx + 5, by - 4, '#facc15');
    return;
  }

  if (outfit === 'shades') {
    // Sleek pixel sunglasses aligned directly over both eyes with diagonal glare!
    const lx = Math.round(a.eyeLeftX);
    const rx = Math.round(a.eyeRightX);
    const ey = Math.round(a.eyeY);
    // Bridge bar
    hline(c, lx + 2, rx - 2, ey - 1, '#09090b');
    // Left lens
    rect(c, lx - 3, ey - 2, 6, 5, '#09090b');
    rect(c, lx - 2, ey - 1, 4, 3, '#1e293b');
    px(c, lx - 2, ey - 1, '#e0f2fe');
    px(c, lx - 1, ey, '#38bdf8');
    // Right lens
    rect(c, rx - 3, ey - 2, 6, 5, '#09090b');
    rect(c, rx - 2, ey - 1, 4, 3, '#1e293b');
    px(c, rx - 2, ey - 1, '#e0f2fe');
    px(c, rx - 1, ey, '#38bdf8');
    // Temple arm extending back along side of head
    hline(c, rx + 3, rx + 6, ey - 1, '#09090b');
    return;
  }

  if (outfit === 'backpack') {
    // Leather & canvas adventurer mini-backpack (adapts to quadruped & upright penguin!)
    const bx = Math.round(a.backX);
    const by = Math.round(a.backY);
    const pack = makeRamp('#2563eb');
    const leather = makeRamp('#d97706');

    if (a.isUpright) {
      // Mounted cleanly on penguin's right-side upright back!
      rect(c, bx, by, 8, 12, pack.base);
      rect(c, bx + 1, by, 6, 2, pack.hi);
      rect(c, bx + 6, by + 1, 2, 11, pack.sh);
      // Top flap + brass buckle
      rect(c, bx, by + 1, 8, 4, leather.base);
      hline(c, bx + 1, bx + 6, by + 1, leather.hi);
      rect(c, bx + 3, by + 4, 2, 2, '#facc15');
      // Shoulder strap wrapping forward
      rect(c, bx - 3, by + 2, 3, 2, leather.sh);
      return;
    }

    // Horizontal quadruped adventurer saddle-pack with rolled bedroll!
    const px0 = bx - 6;
    const py0 = by - 3;
    // Straps wrapping down chest/belly
    rect(c, px0 + 1, py0 + 6, 2, 6, leather.sh);
    rect(c, px0 + 9, py0 + 6, 2, 6, leather.sh);
    // Main canvas pack body
    rect(c, px0, py0, 12, 9, pack.base);
    hline(c, px0 + 1, px0 + 10, py0, pack.hi);
    rect(c, px0 + 10, py0 + 1, 2, 8, pack.sh);
    hline(c, px0, px0 + 11, py0 + 8, pack.sh2);
    // Rolled amber sleeping pad on top
    rect(c, px0 + 1, py0 - 3, 10, 3, leather.base);
    hline(c, px0 + 2, px0 + 9, py0 - 3, leather.hi2);
    // Leather flap & brass buckle
    rect(c, px0 + 1, py0 + 1, 10, 4, pack.hi);
    rect(c, px0 + 5, py0 + 4, 2, 2, '#facc15');
    return;
  }

  if (outfit === 'tophat') {
    // Dapper tall silk gentleman top hat with gold satin band, ruby clasp & white plume!
    const cx = Math.round(a.headCx);
    const by = Math.max(11, Math.round(a.headTopY + 1));
    // Wide curved obsidian brim
    rect(c, cx - 11, by - 2, 22, 3, '#0f172a');
    hline(c, cx - 10, cx + 9, by - 2, '#334155');
    // Tall silk cylinder crown
    rect(c, cx - 7, by - 10, 14, 8, '#1e293b');
    hline(c, cx - 6, cx + 5, by - 10, '#475569');
    // Vertical silk highlight sheen
    rect(c, cx - 5, by - 9, 2, 6, '#475569');
    px(c, cx - 5, by - 9, '#64748b');
    // Gold satin ribbon band & glowing ruby clasp
    rect(c, cx - 7, by - 4, 14, 2, '#eab308');
    hline(c, cx - 6, cx + 5, by - 4, '#fde047');
    rect(c, cx - 1, by - 4, 2, 2, '#f43f5e');
    px(c, cx - 1, by - 4, '#fda4af');
    // Dapper tucked feather plume
    rect(c, cx + 6, by - 8, 3, 4, '#ffffff');
    px(c, cx + 8, by - 9, '#fef08a');
    px(c, cx + 7, by - 9, '#e0f2fe');
    return;
  }

  if (outfit === 'wings') {
    // Luminous feathered pixel angel wings with fluttering motion!
    const bx = Math.round(a.backX);
    const by = Math.round(a.backY);
    const flap = a.sleeping ? 2 : state === 'happy' ? (p % 2 === 1 ? -5 : -1) : p % 2 === 1 ? -3 : 0;

    // Far-side peeking upper wing feather crest
    const fx = a.isUpright ? bx - 1 : bx - 3;
    const fy = by - 9 + flap;
    rect(c, fx, fy, 8, 5, '#e0f2fe');
    hline(c, fx + 1, fx + 7, fy, '#ffffff');
    rect(c, fx + 2, fy + 5, 6, 3, '#bae6fd');

    // Near-side sculpted layered feathered angel wing!
    const nx = a.isUpright ? bx + 1 : bx - 1;
    const ny = by - 7 + flap;
    // Primary upper feather arc
    rect(c, nx, ny, 13, 4, '#ffffff');
    rect(c, nx + 3, ny - 2, 11, 3, '#ffffff');
    px(c, nx + 14, ny - 1, '#fef9c3');
    // Mid-wing scalloped feather tier
    rect(c, nx + 1, ny + 4, 11, 3, '#e0f2fe');
    px(c, nx + 12, ny + 4, '#ffffff');
    // Lower soft ice-blue covert feathers
    rect(c, nx + 2, ny + 7, 8, 3, '#bae6fd');
    px(c, nx + 10, ny + 7, '#e0f2fe');
    // Warm starlight gold pinion accent
    rect(c, nx + 1, ny + 2, 3, 2, '#fde047');
    px(c, nx + 12, ny - 2, '#fef08a');
  }
}

// ============================================================================
//  CRISP 1PX DARK PIXEL OUTLINE & 240-ENTRY LRU CACHE
// ============================================================================

function applyPetOutline(src: HTMLCanvasElement, outlineHex = '#23140e'): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sCtx = src.getContext('2d');
  if (!sCtx) return src;
  let sData: Uint8ClampedArray;
  try {
    sData = sCtx.getImageData(0, 0, w, h).data;
  } catch {
    return src;
  }
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  if (!oCtx) {
    out.width = 0;
    out.height = 0;
    return src;
  }
  const [or, og, ob] = hexToRgb(outlineHex);
  const dImg = oCtx.createImageData(w, h);
  const dData = dImg.data;

  const isOpaque = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return sData[(y * w + x) * 4 + 3] > 128;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (isOpaque(x, y)) {
        dData[i] = sData[i];
        dData[i + 1] = sData[i + 1];
        dData[i + 2] = sData[i + 2];
        dData[i + 3] = sData[i + 3];
      } else if (
        isOpaque(x - 1, y) ||
        isOpaque(x + 1, y) ||
        isOpaque(x, y - 1) ||
        isOpaque(x, y + 1)
      ) {
        dData[i] = or;
        dData[i + 1] = og;
        dData[i + 2] = ob;
        dData[i + 3] = 255;
      }
    }
  }
  oCtx.putImageData(dImg, 0, 0);
  return out;
}

const MAX_PET_CACHE = 240;
const hiResPetCache = new Map<string, HTMLCanvasElement>();

function getCachedPet(key: string): HTMLCanvasElement | undefined {
  const hit = hiResPetCache.get(key);
  if (!hit) return undefined;
  // Refresh LRU recency
  hiResPetCache.delete(key);
  hiResPetCache.set(key, hit);
  return hit;
}

function setCachedPet(key: string, canvas: HTMLCanvasElement): void {
  if (hiResPetCache.has(key)) {
    const prev = hiResPetCache.get(key);
    hiResPetCache.delete(key);
    if (prev && prev !== canvas) {
      prev.width = 0;
      prev.height = 0;
    }
  } else if (hiResPetCache.size >= MAX_PET_CACHE) {
    const oldestKey = hiResPetCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = hiResPetCache.get(oldestKey);
      hiResPetCache.delete(oldestKey);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
    }
  }
  hiResPetCache.set(key, canvas);
}

// ============================================================================
//  PUBLIC ENTRY POINT
// ============================================================================

export function getHiResPetSpriteCanvas(
  config: PetConfig,
  state: PetAnimState,
  walkPhase: number
): HTMLCanvasElement {
  const normPhase = Number.isFinite(walkPhase) ? ((Math.floor(walkPhase) % 4) + 4) % 4 : 0;
  const key = `pet68_${config.species}_${config.furColor}_${config.accentColor}_${config.outfit}_${state}_${normPhase}`;
  const cached = getCachedPet(key);
  if (cached) return cached;

  const raw = document.createElement('canvas');
  raw.width = HIRES_PET_W;
  raw.height = HIRES_PET_H;
  const c = raw.getContext('2d');
  if (!c) {
    raw.width = 0;
    raw.height = 0;
    return raw;
  }
  c.imageSmoothingEnabled = false;

  const fur = makeRamp(config.furColor);
  const acc = makeRamp(config.accentColor);
  const gait = computeGait(state, normPhase);

  let anchors: PetAnchors;
  const species: PetSpecies = config.species;

  switch (species) {
    case 'cat':
      anchors = drawCat(c, fur, acc, state, gait);
      break;
    case 'shiba':
      anchors = drawShiba(c, fur, acc, state, gait);
      break;
    case 'bunny':
      anchors = drawBunny(c, fur, acc, state, gait, normPhase);
      break;
    case 'fox':
      anchors = drawFox(c, fur, acc, state, gait);
      break;
    case 'duck':
      anchors = drawDuck(c, fur, acc, state, gait, normPhase);
      break;
    case 'dragon':
      anchors = drawDragon(c, fur, acc, state, gait);
      break;
    case 'panda':
      anchors = drawPanda(c, fur, acc, state, gait);
      break;
    case 'penguin':
      anchors = drawPenguin(c, fur, acc, state, gait, normPhase);
      break;
    default:
      anchors = drawCat(c, fur, acc, state, gait);
      break;
  }

  drawPetOutfit(c, config.outfit, anchors, state, normPhase);

  const outlined = applyPetOutline(raw, '#23140e');
  if (outlined !== raw) {
    raw.width = 0;
    raw.height = 0;
  }
  setCachedPet(key, outlined);
  return outlined;
}
