import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

// ============================================================================
// Koi-Fish-Density Bespoke Death Gags — Book 3: 《末世重生》 (14 Unique Pixel Gags)
// Logical canvas: 640×360 (rendered at 2× native 1280×720)
// Crisp #120b1e pixel outlines, integer coordinates, layered translucent halos only.
// ============================================================================

export interface MoshiDeathGagContext {
  deathId?: string;
  progress: number; // 0..1 animated over 1.45s
  targetX: number;
  targetY: number;
}

const STAGE_W = 640;
const STAGE_H = 360;
const OUTLINE = '#120b1e';
const DASH_5_4: number[] = [5, 4];
const DASH_EMPTY: number[] = [];

// ============================================================================
// Low-Level Koi-Density Pixel Helpers
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

function easeInQuad(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c;
}

function easeOutBack(t: number): number {
  const c = clamp(t, 0, 1);
  const s = 1.70158;
  const u = c - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string
): void {
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw === 0 || rh === 0) return;
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), rw, rh);
}

function fillPixelBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  thickness = 2
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const t = Math.max(1, Math.round(thickness));
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(rx, ry, rw, Math.min(t, rh));
  if (rh > t) {
    ctx.fillRect(rx, ry + rh - t, rw, Math.min(t, rh - t));
  }
  const innerH = rh - t * 2;
  if (innerH > 0) {
    ctx.fillRect(rx, ry + t, Math.min(t, rw), innerH);
    if (rw > t) {
      ctx.fillRect(rx + rw - t, ry + t, Math.min(t, rw - t), innerH);
    }
  }
}

function outlinedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = OUTLINE,
  highlight?: string,
  shade?: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = outline;
  ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
  ctx.fillStyle = fill;
  ctx.fillRect(rx, ry, rw, rh);
  if (highlight && rh >= 3 && rw >= 3) {
    ctx.fillStyle = highlight;
    ctx.fillRect(rx, ry, rw, 1);
  }
  if (shade && rh >= 4 && rw >= 3) {
    ctx.fillStyle = shade;
    ctx.fillRect(rx, ry + rh - 2, rw, 2);
  }
}

function drawOutlinedCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  outline = OUTLINE,
  highlight?: string
): void {
  const rad = Math.max(1, Math.round(r));
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  ctx.fillStyle = outline;
  ctx.beginPath();
  ctx.arc(rx, ry, rad + 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(rx, ry, rad, 0, Math.PI * 2);
  ctx.fill();
  if (highlight && rad >= 4) {
    ctx.fillStyle = highlight;
    ctx.fillRect(rx - Math.round(rad * 0.45), ry - Math.round(rad * 0.55), Math.max(2, Math.round(rad * 0.4)), Math.max(2, Math.round(rad * 0.25)));
  }
}

function drawOutlinedPoly(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  fill: string,
  outline = OUTLINE,
  lineWidth = 2
): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(Math.round(pts[0][0]), Math.round(pts[0][1]));
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(Math.round(pts[i][0]), Math.round(pts[i][1]));
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawLayeredHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number,
  layers = 4
): void {
  if (rx <= 0.5 || ry <= 0.5 || maxAlpha <= 0.005) return;
  for (let i = layers; i >= 1; i--) {
    const frac = i / layers;
    const alpha = (maxAlpha / layers) * (1.28 - frac * 0.55);
    ctx.fillStyle = `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(cx),
      Math.round(cy),
      Math.max(1, rx * frac),
      Math.max(1, ry * frac),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

function drawLayeredCone(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topY: number,
  topHalfW: number,
  botX: number,
  botY: number,
  botHalfW: number,
  r: number,
  g: number,
  b: number,
  maxAlpha: number,
  layers = 3
): void {
  if (maxAlpha <= 0.005) return;
  for (let i = layers; i >= 1; i--) {
    const frac = i / layers;
    const alpha = (maxAlpha / layers) * (1.22 - frac * 0.46);
    ctx.fillStyle = `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(topX - topHalfW * frac, topY);
    ctx.lineTo(topX + topHalfW * frac, topY);
    ctx.lineTo(botX + botHalfW * frac, botY);
    ctx.lineTo(botX - botHalfW * frac, botY);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPixelTextOutlined(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size = 11,
  align: CanvasTextAlign = 'center',
  outlineColor = OUTLINE
): void {
  ctx.save();
  try {
    ctx.font = `bold ${size}px "Microsoft YaHei", "PingFang SC", monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    const rx = Math.round(x);
    const ry = Math.round(y);
    ctx.fillStyle = outlineColor;
    ctx.fillText(text, rx - 1, ry);
    ctx.fillText(text, rx + 1, ry);
    ctx.fillText(text, rx, ry - 1);
    ctx.fillText(text, rx, ry + 1);
    ctx.fillText(text, rx - 1, ry - 1);
    ctx.fillText(text, rx + 1, ry + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, rx, ry);
  } finally {
    ctx.restore();
  }
}

function drawStarburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  spikes: number,
  fill: string,
  outline = OUTLINE,
  rot = 0
): void {
  if (outerR <= 1) return;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < spikes * 2; i++) {
    const ang = rot + (i * Math.PI) / spikes;
    const rad = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]);
  }
  drawOutlinedPoly(ctx, pts, fill, outline, 2);
}

function drawComicTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  bg: string,
  border: string,
  textColor: string,
  fontSize = 12,
  rot = 0,
  scale = 1
): void {
  if (scale <= 0.05) return;
  ctx.save();
  try {
    ctx.translate(Math.round(cx), Math.round(cy));
    if (rot !== 0) ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.font = `bold ${fontSize}px "Microsoft YaHei", "PingFang SC", monospace`;
    const w = Math.max(76, Math.round(ctx.measureText(text).width) + 22);
    const h = fontSize + 12;
    // Drop block shadow (pure pixel offset, crisp)
    rect(ctx, -w / 2 + 3, -h / 2 + 3, w, h, 'rgba(18,11,30,0.65)');
    outlinedRect(ctx, -w / 2, -h / 2, w, h, bg, OUTLINE);
    fillPixelBorder(ctx, -w / 2 + 2, -h / 2 + 2, w - 4, h - 4, border, 2);
    drawPixelTextOutlined(ctx, text, 0, 0.5, textColor, fontSize, 'center', OUTLINE);
  } finally {
    ctx.restore();
  }
}

// ============================================================================
// 1. moshi_oversleep_doom
// Bouncing ringing red alarm clock (72:00 -> 00:00!) exploding its springs
// while cozy quilt + floating Zzz turns into crimson zombie outbreak alarm!
// ============================================================================

function drawOversleepDoom(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const cx = clamp(tx, 140, STAGE_W - 140);
  const cy = clamp(ty, 195, 295);
  const stormT = clamp((p - 0.44) / 0.48, 0, 1);

  // Transition backdrop tint: warm dreamy snooze -> crimson zombie outbreak storm
  if (stormT < 0.99) {
    rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(251,146,60,${((1 - stormT) * 0.14).toFixed(3)})`);
  }
  if (stormT > 0.01) {
    const siren = 0.72 + 0.28 * Math.sin(time * 16);
    rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(24,10,22,${(stormT * 0.56).toFixed(3)})`);
    rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(185,28,28,${(stormT * 0.22 * siren).toFixed(3)})`);
  }

  // Cozy Patchwork Quilt draped over target -> shadowed under outbreak red alert in Phase 2
  const quiltX = cx - 64;
  const quiltY = cy - 28;
  const quiltW = 128;
  const quiltH = 44;
  outlinedRect(ctx, quiltX - 18, quiltY - 6, 34, 18, stormT > 0.5 ? '#94a3b8' : '#fef3c7', OUTLINE, '#ffffff');
  outlinedRect(ctx, quiltX, quiltY, quiltW, quiltH, stormT > 0.5 ? '#475569' : '#f472b6', OUTLINE, '#fbcfe8');
  const patchColors =
    stormT > 0.5
      ? ['#64748b', '#7f1d1d', '#581c87', '#94a3b8']
      : ['#f9a8d4', '#fde68a', '#fb7185', '#fed7aa'];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 5; col++) {
      const px = quiltX + 4 + col * 24;
      const py = quiltY + 4 + row * 18;
      rect(ctx, px, py, 20, 14, patchColors[(row * 3 + col) % patchColors.length]);
      rect(ctx, px, py, 20, 1, 'rgba(255,255,255,0.38)');
    }
  }
  // Crimson quarantine hazard tape sweeping across blanket when 00:00 hits!
  if (stormT > 0.05) {
    const tapeW = quiltW * easeOutCubic(stormT);
    rect(ctx, quiltX, quiltY + 14, tapeW, 10, '#facc15');
    for (let i = 0; i < 6; i++) {
      const tx0 = quiltX + 4 + i * 20;
      if (tx0 + 8 < quiltX + tapeW) {
        rect(ctx, tx0, quiltY + 14, 8, 10, '#18181b');
      }
    }
  }

  // Floating Zzz bubbles turning into panicked outbreak Z! alerts
  const reducedMotion = isPixelcoreReducedMotion();
  for (let i = 0; i < 4; i++) {
    const phase = (p * 1.4 + i * 0.24) % 1;
    const zx = cx - 42 + i * 16 + Math.sin(time * 5 + i * 2) * 8;
    const zy = cy - 42 - phase * 76;
    const shake = !reducedMotion && stormT > 0.3 ? Math.sin(time * 48 + i) * 3 * stormT : 0;
    const sz = 11 + (i % 3) * 3;
    const label = stormT > 0.45 ? 'Z!' : 'Z';
    const col = stormT > 0.45 ? '#fca5a5' : '#fef08a';
    const edge = stormT > 0.45 ? '#7f1d1d' : '#7c2d12';
    drawPixelTextOutlined(ctx, label, zx + shake, zy, col, sz, 'center', edge);
  }

  // Bouncing Ringing Red Alarm Clock (72:00 -> 00:00!) -> explodes at p = 0.44
  const explodeP = clamp((p - 0.44) / 0.56, 0, 1);
  const clockBaseX = lerp(STAGE_W - 110, cx + 24, easeOutCubic(Math.min(1, p * 2.5)));
  const bouncePhase = Math.abs(Math.sin(p * Math.PI * 7));
  const clockX = clockBaseX + (!reducedMotion && explodeP <= 0 ? Math.sin(time * 65) * 4 : 0);
  const clockY = cy - 96 - bouncePhase * 28 * (1 - explodeP);

  if (explodeP < 0.14) {
    // Ringing sonic arcs
    const ringPulse = reducedMotion ? true : Math.sin(time * 55) > 0;
    ctx.strokeStyle = ringPulse ? '#fef08a' : '#f87171';
    ctx.lineWidth = 2.5;
    for (let side = -1; side <= 1; side += 2) {
      for (let r = 0; r < 2; r++) {
        ctx.beginPath();
        ctx.arc(
          clockX + side * 36,
          clockY - 22,
          10 + r * 8,
          side < 0 ? Math.PI * 0.7 : -Math.PI * 0.3,
          side < 0 ? Math.PI * 1.3 : Math.PI * 0.3
        );
        ctx.stroke();
      }
    }

    // Twin Brass Bells & Vibrating Hammer
    const bellTilt = Math.sin(time * 70) * 3;
    drawOutlinedCircle(ctx, clockX - 24, clockY - 28 + bellTilt, 12, '#fbbf24', OUTLINE, '#fef9c3');
    drawOutlinedCircle(ctx, clockX + 24, clockY - 28 - bellTilt, 12, '#fbbf24', OUTLINE, '#fef9c3');
    outlinedRect(ctx, clockX - 3, clockY - 40, 6, 14, '#e2e8f0', OUTLINE);
    drawOutlinedCircle(ctx, clockX + bellTilt * 1.5, clockY - 40, 4, '#facc15', OUTLINE);

    // Legs
    outlinedRect(ctx, clockX - 22, clockY + 24, 8, 10, '#f59e0b', OUTLINE);
    outlinedRect(ctx, clockX + 14, clockY + 24, 8, 10, '#f59e0b', OUTLINE);

    // Chunky Crimson Clock Body
    drawOutlinedCircle(ctx, clockX, clockY, 34, '#dc2626', OUTLINE, '#f87171');
    drawOutlinedCircle(ctx, clockX, clockY, 27, '#fefce8', OUTLINE);

    // Spinning frantic clock hands
    const handA = time * 24;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(clockX, clockY);
    ctx.lineTo(clockX + Math.cos(handA) * 18, clockY + Math.sin(handA) * 18);
    ctx.moveTo(clockX, clockY);
    ctx.lineTo(clockX + Math.cos(handA * 0.25) * 12, clockY + Math.sin(handA * 0.25) * 12);
    ctx.stroke();

    // Digital Countdown Pill on Clock Face: 72:00 -> 00:00!
    const minsLeft = Math.max(0, Math.round(72 * (1 - p / 0.42)));
    const timeStr = minsLeft > 0 ? `${String(minsLeft).padStart(2, '0')}:00` : '00:00!';
    outlinedRect(ctx, clockX - 30, clockY + 6, 60, 16, '#0f172a', '#ef4444');
    drawPixelTextOutlined(ctx, timeStr, clockX, clockY + 14, minsLeft === 0 ? '#f87171' : '#fef08a', 10, 'center', '#450a0a');
  } else {
    // BOOM! Exploding Springs, Brass Bells, Gears & Shattered Clock Face!
    const burstR = (1 - Math.min(1, explodeP * 1.6)) * 68;
    if (burstR > 4) {
      drawLayeredHalo(ctx, clockX, clockY, burstR * 1.3, burstR, 251, 146, 60, 0.55, 3);
      drawStarburst(ctx, clockX, clockY, burstR, burstR * 0.52, 10, '#fef08a', '#b91c1c', explodeP * 1.4);
    }

    // Flying Zigzag Coiled Metal Springs
    for (let s = 0; s < 5; s++) {
      const ang = -Math.PI * 0.85 + s * 0.44 + (s % 2) * 0.15;
      const dist = 24 + easeOutCubic(explodeP) * (115 + (s % 3) * 28);
      const sx = clockX + Math.cos(ang) * dist;
      const sy = clockY + Math.sin(ang) * dist + explodeP * explodeP * 58;
      ctx.save();
      try {
        ctx.translate(Math.round(sx), Math.round(sy));
        ctx.rotate(ang + explodeP * 6 * (s % 2 === 0 ? 1 : -1));
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        for (let k = -12; k <= 16; k += 6) {
          ctx.lineTo(k, (k / 6) % 2 === 0 ? -6 : 6);
        }
        ctx.stroke();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.stroke();
      } finally {
        ctx.restore();
      }
    }

    // Flying Brass Bells & Red Casing Shards & Gears
    const debris = [
      { vx: -135, vy: -95, col: '#fbbf24', r: 10 },
      { vx: 140, vy: -85, col: '#fbbf24', r: 10 },
      { vx: -95, vy: -120, col: '#dc2626', r: 8 },
      { vx: 105, vy: -115, col: '#dc2626', r: 8 },
      { vx: -40, vy: -140, col: '#94a3b8', r: 6 },
      { vx: 48, vy: -130, col: '#fde047', r: 6 },
    ];
    for (let i = 0; i < debris.length; i++) {
      const d = debris[i];
      const dx = clockX + d.vx * explodeP;
      const dy = clockY + d.vy * explodeP + 135 * explodeP * explodeP;
      drawOutlinedCircle(ctx, dx, dy, d.r, d.col, OUTLINE, '#ffffff');
    }
  }

  // Swirling Crimson Outbreak Fog & Diagonal Storm Rain (Phase 2+)
  if (stormT > 0.05) {
    for (let b = 0; b < 7; b++) {
      const fy = 26 + b * 50 + Math.sin(time * 4 + b) * 10;
      const fx = ((b * 110 - time * (160 + (b % 3) * 45)) % (STAGE_W + 240)) + STAGE_W;
      const drawX = ((fx % (STAGE_W + 240)) + (STAGE_W + 240)) % (STAGE_W + 240) - 180;
      rect(ctx, drawX, fy, 175, 16, `rgba(127,29,29,${(stormT * 0.24).toFixed(3)})`);
      rect(ctx, drawX + 20, fy + 4, 120, 6, `rgba(248,113,113,${(stormT * 0.16).toFixed(3)})`);
    }
    ctx.strokeStyle = `rgba(147,197,253,${(stormT * 0.48).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 38; i++) {
      const sx = ((hash1(i * 19) * STAGE_W - time * (150 + (i % 4) * 35)) % STAGE_W + STAGE_W) % STAGE_W;
      const sy = ((hash1(i * 43) * STAGE_H + time * (240 + (i % 3) * 55)) % STAGE_H + STAGE_H) % STAGE_H;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 6, sy + 13);
      ctx.stroke();
    }
  }

  // Punchy Comic Tag
  const bannerScale = easeOutBack(clamp((p - 0.36) * 3.2, 0, 1));
  if (bannerScale > 0.05) {
    drawComicTag(
      ctx,
      '[!] 72:00 → 00:00! 丧尸爆发啦!',
      STAGE_W / 2,
      62,
      '#991b1b',
      '#fef08a',
      '#fef9c3',
      14,
      -0.04,
      bannerScale
    );
  }
}

// ============================================================================
// 2. moshi_asylum_prophet
// Vertical iron steel bars clanging down across the viewport + red `强制静养`
// padded-room stamp + spinning megaphone!
// ============================================================================

function drawAsylumProphet(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const padSlide = easeOutCubic(clamp(p * 2.2, 0, 1));

  // Quilted Padded-Room Panels closing in from Left & Right edges
  const sideW = Math.round(96 * padSlide);
  for (const isRight of [false, true]) {
    const px = isRight ? STAGE_W - sideW : 0;
    outlinedRect(ctx, px, 0, sideW, STAGE_H, '#f1f5f9', OUTLINE);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    for (let y = -32; y < STAGE_H + 32; y += 32) {
      for (let x = 0; x < sideW + 32; x += 32) {
        const bx = px + x;
        ctx.beginPath();
        ctx.moveTo(bx, y);
        ctx.lineTo(bx + 16, y + 16);
        ctx.lineTo(bx, y + 32);
        ctx.stroke();
        // Tufted button dimple
        drawOutlinedCircle(ctx, bx + 16, y + 16, 2.5, '#94a3b8', '#475569');
      }
    }
    // Inner leather trim edge
    const edgeX = isRight ? px : px + sideW - 6;
    rect(ctx, edgeX, 0, 6, STAGE_H, '#64748b');
    rect(ctx, edgeX + 1, 0, 2, STAGE_H, '#e2e8f0');
  }

  // Slight clinical blue-grey tint
  rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(15,23,42,${(0.32 * padSlide).toFixed(3)})`);

  // Spinning Red-and-White Megaphone tossed across the room + fluttering prophet flyer
  const megaX = lerp(clamp(tx - 40, 120, 420), clamp(tx + 95, 220, 510), clamp(p * 1.15, 0, 1));
  const megaY = clamp(ty - 75, 110, 230) - Math.sin(clamp(p * 1.15, 0, 1) * Math.PI) * 78;
  const megaRot = p * Math.PI * 5.5;
  ctx.save();
  try {
    ctx.translate(Math.round(megaX), Math.round(megaY));
    ctx.rotate(megaRot);
    // Handle
    outlinedRect(ctx, -10, 8, 8, 18, '#334155', OUTLINE, '#64748b');
    // Cone body
    drawOutlinedPoly(
      ctx,
      [
        [-22, -6],
        [18, -18],
        [18, 18],
        [-22, 6],
      ],
      '#f8fafc',
      OUTLINE,
      2
    );
    // Red cone rim & back cap
    outlinedRect(ctx, 15, -19, 7, 38, '#dc2626', OUTLINE, '#f87171');
    outlinedRect(ctx, -26, -7, 8, 14, '#dc2626', OUTLINE, '#fca5a5');
    // Sonic squawk bursts while flying
    if (p < 0.72) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(26, -12);
      ctx.lineTo(36, -18);
      ctx.moveTo(28, 0);
      ctx.lineTo(40, 0);
      ctx.moveTo(26, 12);
      ctx.lineTo(36, 18);
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }

  // Fluttering "末日要来啦!" leaflet
  const flyerX = clamp(tx - 90, 120, 440) + Math.sin(time * 7) * 18;
  const flyerY = lerp(80, 265, clamp(p * 1.05, 0, 1));
  ctx.save();
  try {
    ctx.translate(Math.round(flyerX), Math.round(flyerY));
    ctx.rotate(Math.sin(time * 9) * 0.4);
    outlinedRect(ctx, -22, -14, 44, 28, '#fef9c3', OUTLINE);
    drawPixelTextOutlined(ctx, '末日预言', 0, -4, '#dc2626', 8, 'center', '#fef9c3');
    rect(ctx, -14, 4, 28, 2, '#64748b');
    rect(ctx, -14, 8, 20, 2, '#94a3b8');
  } finally {
    ctx.restore();
  }

  // Vertical Iron Steel Bars Clanging Down Across Viewport!
  const barCount = 10;
  const barSpacing = STAGE_W / (barCount + 1);
  const overallDrop = clamp(p * 2.4, 0, 1);
  // Top & Bottom Crossbeams
  const beamY = lerp(-STAGE_H, 0, easeInQuad(overallDrop));
  const bounce = overallDrop >= 0.98 ? Math.sin((p - 0.41) * 42) * Math.exp(-(p - 0.41) * 9) * 10 : 0;
  const finalOffsetY = Math.round(beamY - Math.abs(bounce));

  for (let i = 1; i <= barCount; i++) {
    const bx = Math.round(i * barSpacing);
    const barP = clamp((p - i * 0.015) * 2.8, 0, 1);
    const dropY = lerp(-STAGE_H, 0, easeInQuad(barP)) - Math.abs(bounce) * (barP >= 0.98 ? 1 : 0);
    // Steel bar body with 3D cylindrical pixel shading
    outlinedRect(ctx, bx - 6, dropY, 12, STAGE_H + 8, '#475569', OUTLINE);
    rect(ctx, bx - 4, dropY, 3, STAGE_H + 8, '#94a3b8');
    rect(ctx, bx - 3, dropY, 1, STAGE_H + 8, '#e2e8f0');
    rect(ctx, bx + 3, dropY, 3, STAGE_H + 8, '#1e293b');
    // Clang impact sparks at floor when bar hits bottom!
    if (barP > 0.9 && p < 0.65) {
      const sparkA = clamp(1 - (p - 0.35) * 3.2, 0, 1);
      if (sparkA > 0.05) {
        for (let k = -2; k <= 2; k++) {
          const sx = bx + k * 9 * (1 - sparkA * 0.4);
          const sy = STAGE_H - 12 - Math.abs(k) * 5 - (1 - sparkA) * 16;
          rect(ctx, sx, sy, 3, 3, k % 2 === 0 ? '#fef08a' : '#fb923c');
        }
      }
    }
  }
  // Horizontal riveted iron crossbars
  outlinedRect(ctx, 0, finalOffsetY + 18, STAGE_W, 18, '#334155', OUTLINE, '#94a3b8', '#0f172a');
  outlinedRect(ctx, 0, finalOffsetY + STAGE_H - 36, STAGE_W, 20, '#334155', OUTLINE, '#94a3b8', '#0f172a');
  for (let rx = 20; rx < STAGE_W; rx += 58) {
    drawOutlinedCircle(ctx, rx, finalOffsetY + 27, 3, '#cbd5e1', OUTLINE);
    drawOutlinedCircle(ctx, rx, finalOffsetY + STAGE_H - 26, 3, '#cbd5e1', OUTLINE);
  }

  // Heavy Red `强制静养` Padded-Room Rubber Stamp Slam!
  if (p > 0.42) {
    const st = clamp((p - 0.42) / 0.24, 0, 1);
    const slamScale = st < 1 ? lerp(2.3, 1.0, easeOutCubic(st)) : 1.0;
    ctx.save();
    try {
      ctx.translate(STAGE_W / 2, STAGE_H / 2 - 14);
      ctx.rotate(-0.14);
      ctx.scale(slamScale, slamScale);
      // Red translucent stamp backing
      outlinedRect(ctx, -118, -42, 236, 84, 'rgba(220,38,38,0.22)', '#dc2626');
      fillPixelBorder(ctx, -118, -42, 236, 84, '#dc2626', 4);
      fillPixelBorder(ctx, -110, -34, 220, 68, '#dc2626', 2);
      // Distress ink dots
      for (let d = 0; d < 16; d++) {
        const dx = (hash1(d * 13) - 0.5) * 230;
        const dy = (hash1(d * 29) - 0.5) * 76;
        rect(ctx, dx, dy, 3, 2, 'rgba(220,38,38,0.55)');
      }
      drawPixelTextOutlined(ctx, '强制静养', 0, -6, '#ef4444', 34, 'center', '#450a0a');
      drawPixelTextOutlined(ctx, '★ 精神科VIP特护 · 禁止预言 ★', 0, 22, '#fca5a5', 10, 'center', '#450a0a');
    } finally {
      ctx.restore();
    }
  }
}

// ============================================================================
// 3. moshi_hoard_snacks_only
// Giant colorful potato-chip bags (99% 氮气!) cascading from ceiling and
// popping into empty air bubbles while a wooden plank snaps!
// ============================================================================

function drawChipBag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  mainCol: string,
  accentCol: string,
  label: string,
  popped: boolean
): void {
  ctx.save();
  try {
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(rot);
    if (!popped) {
      // Plump puffed-up pillow chip bag
      outlinedRect(ctx, -20, -26, 40, 52, mainCol, OUTLINE, '#ffffff');
      // Foil top & bottom crimped edges
      outlinedRect(ctx, -22, -30, 44, 6, '#e2e8f0', OUTLINE, '#ffffff');
      outlinedRect(ctx, -22, 24, 44, 6, '#e2e8f0', OUTLINE, '#ffffff');
      // Diagonal flavor band
      rect(ctx, -19, -8, 38, 18, accentCol);
      // Glossy puffed highlight bar
      rect(ctx, -15, -22, 6, 42, 'rgba(255,255,255,0.28)');
      // Tiny chip oval + label
      drawPixelTextOutlined(ctx, label, 0, -14, '#ffffff', 8, 'center', OUTLINE);
      drawPixelTextOutlined(ctx, '99%氮气', 0, 2, '#fef08a', 8, 'center', OUTLINE);
    } else {
      // Deflated crumpled flat wrapper
      drawOutlinedPoly(
        ctx,
        [
          [-22, -8],
          [-6, -12],
          [8, -5],
          [22, -10],
          [18, 9],
          [2, 5],
          [-14, 11],
        ],
        mainCol,
        OUTLINE,
        1.8
      );
      rect(ctx, -10, -3, 20, 4, accentCol);
    }
  } finally {
    ctx.restore();
  }
}

function drawHoardSnacksOnly(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const cx = clamp(tx, 140, STAGE_W - 140);
  const plankY = clamp(ty - 14, 210, 290);

  // Subtle playful warning tint
  rect(ctx, 0, 0, STAGE_W, STAGE_H, 'rgba(15,10,28,0.28)');

  // Wooden Barricade Plank Snapping in Half!
  const snapP = clamp((p - 0.44) / 0.36, 0, 1);
  const bendAngle = snapP > 0 ? easeOutCubic(snapP) * 0.42 : Math.sin(p * 32) * 0.04;
  // Left plank half
  ctx.save();
  try {
    ctx.translate(cx - 120, plankY);
    ctx.rotate(bendAngle);
    outlinedRect(ctx, 0, -10, 120, 20, '#b45309', OUTLINE, '#f59e0b', '#78350f');
    rect(ctx, 6, -4, 102, 2, '#92400e');
    rect(ctx, 18, 3, 86, 2, '#78350f');
    drawOutlinedCircle(ctx, 10, 0, 3, '#cbd5e1', OUTLINE);
    // Jagged snap teeth at tip
    if (snapP > 0) {
      drawOutlinedPoly(
        ctx,
        [
          [118, -10],
          [128, -4],
          [120, 2],
          [127, 9],
          [118, 10],
        ],
        '#fde68a',
        OUTLINE,
        1.5
      );
    }
  } finally {
    ctx.restore();
  }

  // Right plank half
  ctx.save();
  try {
    ctx.translate(cx + 120, plankY);
    ctx.rotate(-bendAngle);
    outlinedRect(ctx, -120, -10, 120, 20, '#b45309', OUTLINE, '#f59e0b', '#78350f');
    rect(ctx, -108, -4, 98, 2, '#92400e');
    rect(ctx, -96, 3, 80, 2, '#78350f');
    drawOutlinedCircle(ctx, -10, 0, 3, '#cbd5e1', OUTLINE);
    if (snapP > 0) {
      drawOutlinedPoly(
        ctx,
        [
          [-118, -10],
          [-128, -3],
          [-119, 3],
          [-126, 10],
          [-118, 10],
        ],
        '#fde68a',
        OUTLINE,
        1.5
      );
    }
  } finally {
    ctx.restore();
  }

  // Flying wood splinters & snap burst at center
  if (snapP > 0.02) {
    if (snapP < 0.5) {
      drawStarburst(ctx, cx, plankY, 34 * (1 - snapP), 16 * (1 - snapP), 8, '#fef08a', '#92400e', snapP * 2);
      drawPixelTextOutlined(ctx, '咔嚓!!', cx, plankY - 22, '#fef08a', 15, 'center', '#78350f');
    }
    for (let s = 0; s < 8; s++) {
      const ang = -Math.PI + (s / 7) * Math.PI;
      const dist = snapP * (65 + (s % 3) * 24);
      const sx = cx + Math.cos(ang) * dist;
      const sy = plankY + Math.sin(ang) * dist + snapP * snapP * 54;
      ctx.save();
      try {
        ctx.translate(Math.round(sx), Math.round(sy));
        ctx.rotate(ang + snapP * 8);
        outlinedRect(ctx, -7, -2, 14, 4, s % 2 === 0 ? '#fde68a' : '#b45309', OUTLINE);
      } finally {
        ctx.restore();
      }
    }
  }

  // Cascading Giant Colorful Potato-Chip Bags (99% 氮气!)
  const bagDefs = [
    { ox: -155, delay: 0.0, col: '#ef4444', acc: '#991b1b', lbl: '烤肉味', popAt: 0.42 },
    { ox: -95, delay: 0.05, col: '#f59e0b', acc: '#b45309', lbl: '原味', popAt: 0.48 },
    { ox: -35, delay: 0.02, col: '#22c55e', acc: '#15803d', lbl: '黄瓜味', popAt: 0.45 },
    { ox: 32, delay: 0.07, col: '#a855f7', acc: '#6b21a8', lbl: '海苔味', popAt: 0.52 },
    { ox: 96, delay: 0.03, col: '#0ea5e9', acc: '#0369a1', lbl: '海盐味', popAt: 0.47 },
    { ox: 152, delay: 0.09, col: '#f97316', acc: '#c2410c', lbl: '芝士味', popAt: 0.56 },
    { ox: -62, delay: 0.14, col: '#ec4899', acc: '#9d174d', lbl: '番茄味', popAt: 0.60 },
    { ox: 64, delay: 0.16, col: '#eab308', acc: '#854d0e', lbl: '青柠味', popAt: 0.62 },
    { ox: 0, delay: 0.11, col: '#dc2626', acc: '#7f1d1d', lbl: '劲辣味', popAt: 0.50 },
  ];

  for (let i = 0; i < bagDefs.length; i++) {
    const b = bagDefs[i];
    const fallT = clamp((p - b.delay) / 0.38, 0, 1);
    const bx = clamp(cx + b.ox, 42, STAGE_W - 42);
    const landY = plankY - 26 - (i % 3) * 24 + (p > b.popAt ? 18 : 0);
    const by = lerp(-56 - (i % 3) * 28, landY, easeInQuad(fallT));
    const popped = p >= b.popAt;
    const rot = Math.sin(i * 2.1 + time * (popped ? 1 : 4)) * 0.25;
    drawChipBag(ctx, bx, by, rot, b.col, b.acc, b.lbl, popped);

    // POP burst + rising empty air bubbles + 2 lonely tiny chips!
    if (popped) {
      const popAge = clamp((p - b.popAt) / 0.35, 0, 1);
      if (popAge < 0.35) {
        const sr = 28 * (1 - popAge * 2.2);
        drawStarburst(ctx, bx, landY - 12, sr, sr * 0.48, 7, '#ffffff', '#0284c7', i);
        drawPixelTextOutlined(ctx, 'POP!', bx, landY - 18, '#fef08a', 11, 'center', OUTLINE);
      }
      // Rising glossy translucent nitrogen air bubbles
      for (let u = 0; u < 3; u++) {
        const bubY = landY - 18 - popAge * (90 + u * 34);
        const bubX = bx + Math.sin(time * 6 + i * 3 + u * 2) * 18 + (u - 1) * 14;
        const bubR = 9 + (u % 2) * 5;
        ctx.fillStyle = 'rgba(186,230,253,0.34)';
        ctx.beginPath();
        ctx.arc(Math.round(bubX), Math.round(bubY), bubR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        rect(ctx, bubX - bubR * 0.45, bubY - bubR * 0.45, 3, 3, '#ffffff');
      }
      // 2 tiny sad potato chips tumbling out
      const chipY = landY + popAge * 42;
      drawOutlinedCircle(ctx, bx - 10, chipY, 4, '#fde047', '#b45309');
      drawOutlinedCircle(ctx, bx + 11, chipY + 5, 3.5, '#facc15', '#b45309');
    }
  }

  // Headline Comic Tag
  const tagScale = easeOutBack(clamp((p - 0.34) * 3.0, 0, 1));
  drawComicTag(
    ctx,
    '◆ 99% 氮气! 门板一推就断!',
    STAGE_W / 2,
    56,
    '#7c2d12',
    '#fbbf24',
    '#fef08a',
    14,
    0.03,
    tagScale
  );
}

// ============================================================================
// 4. moshi_flash_wealth
// Glowing golden cash-stack radar beacon pulsing rings (`✦ 肥羊在此!`)
// as sneaky glowing pairs of bandit eyes close in from both edges!
// ============================================================================

function drawFlashWealth(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const cx = clamp(tx, 180, STAGE_W - 180);
  const cy = clamp(ty - 14, 175, 255);

  // Dark ambush alley vignette
  rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(9,6,20,${(0.25 + p * 0.45).toFixed(3)})`);

  // Pulsing Golden Radar Beacon Rings radiating across the whole stage
  drawLayeredHalo(ctx, cx, cy, 115, 76, 251, 191, 36, 0.34, 4);
  for (let r = 0; r < 4; r++) {
    const rp = (p * 2.1 + r * 0.25) % 1;
    const radX = 24 + rp * 270;
    const radY = 14 + rp * 155;
    const alpha = clamp((1 - rp) * 0.85, 0, 0.85);
    ctx.strokeStyle = `rgba(250,204,21,${alpha.toFixed(3)})`;
    ctx.lineWidth = r % 2 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radX, radY, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Rotating golden radar sweep wedge
  const sweepAng = time * 4.5;
  ctx.fillStyle = 'rgba(253,224,71,0.16)';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, 185, sweepAng, sweepAng + 0.55);
  ctx.closePath();
  ctx.fill();

  // Glowing Pyramid of Cash Stacks & Gold Coins
  const stackPositions = [
    [-32, 12],
    [0, 14],
    [32, 12],
    [-16, -2],
    [16, -2],
    [0, -16],
  ];
  for (const [ox, oy] of stackPositions) {
    const sx = cx + ox - 16;
    const sy = cy + oy - 8;
    outlinedRect(ctx, sx, sy, 32, 14, '#ef4444', OUTLINE, '#fca5a5', '#991b1b');
    // Golden paper currency band
    rect(ctx, sx + 11, sy, 10, 14, '#facc15');
    rect(ctx, sx + 12, sy + 1, 8, 2, '#fef9c3');
    drawPixelTextOutlined(ctx, '¥', sx + 16, sy + 7, '#78350f', 9, 'center', '#fef08a');
  }
  // Glittering pixel sparkles around cash
  for (let s = 0; s < 8; s++) {
    const sa = time * 3.5 + (s * Math.PI) / 4;
    const sx = cx + Math.cos(sa) * (46 + (s % 2) * 16);
    const sy = cy - 6 + Math.sin(sa) * 28;
    const twinkle = Math.sin(time * 16 + s * 2) > 0;
    if (twinkle) {
      rect(ctx, sx - 4, sy - 1, 9, 2, '#fef08a');
      rect(ctx, sx - 1, sy - 4, 2, 9, '#fef08a');
      rect(ctx, sx - 1, sy - 1, 2, 2, '#ffffff');
    }
  }

  // Flashing Overhead Beacon Callout: ✦ 肥羊在此!
  const bob = Math.sin(time * 14) * 4;
  drawComicTag(
    ctx,
    '✦ 肥羊在此! 快来抢! ✦',
    cx,
    Math.max(46, cy - 86 + bob),
    '#854d0e',
    '#fef08a',
    '#fef9c3',
    14,
    0,
    easeOutBack(clamp(p * 3, 0, 1))
  );
  // Downward blinking pointer chevron
  drawOutlinedPoly(
    ctx,
    [
      [cx - 10, Math.max(66, cy - 62 + bob)],
      [cx + 10, Math.max(66, cy - 62 + bob)],
      [cx, Math.max(78, cy - 48 + bob)],
    ],
    '#facc15',
    OUTLINE,
    2
  );

  // Sneaky Glowing Pairs of Bandit Eyes Closing In From Both Edges!
  const creep = easeOutCubic(clamp(p * 1.15, 0, 1));
  const banditDefs = [
    { side: -1, y: 95, reach: 165, col: '#f43f5e', scale: 1.0 },
    { side: -1, y: 165, reach: 205, col: '#fbbf24', scale: 1.2 },
    { side: -1, y: 235, reach: 180, col: '#fb923c', scale: 1.1 },
    { side: -1, y: 295, reach: 145, col: '#ef4444', scale: 0.95 },
    { side: 1, y: 102, reach: 160, col: '#fbbf24', scale: 1.0 },
    { side: 1, y: 174, reach: 208, col: '#f43f5e', scale: 1.25 },
    { side: 1, y: 242, reach: 185, col: '#facc15', scale: 1.1 },
    { side: 1, y: 300, reach: 148, col: '#fb7185', scale: 0.95 },
  ];

  for (let i = 0; i < banditDefs.length; i++) {
    const b = banditDefs[i];
    const ex = b.side < 0 ? lerp(-24, b.reach, creep) : lerp(STAGE_W + 24, STAGE_W - b.reach, creep);
    const ey = b.y + Math.sin(time * 5 + i * 1.7) * 4;
    const sc = b.scale;

    // Dark hooded bandit silhouette behind eyes
    ctx.fillStyle = 'rgba(10,6,22,0.88)';
    ctx.beginPath();
    ctx.arc(Math.round(ex), Math.round(ey + 6), 24 * sc, Math.PI, 0);
    ctx.lineTo(Math.round(ex + 28 * sc), Math.round(ey + 36 * sc));
    ctx.lineTo(Math.round(ex - 28 * sc), Math.round(ey + 36 * sc));
    ctx.closePath();
    ctx.fill();

    // Layered menacing eye glow (zero blur)
    drawLayeredHalo(ctx, ex, ey, 22 * sc, 10 * sc, 244, 63, 94, 0.28, 3);

    // Pair of slanted predatory pixel eyes
    const blink = Math.sin(time * 3.5 + i * 2.3) > 0.94 ? 0.25 : 1;
    for (const dx of [-8 * sc, 8 * sc]) {
      const slant = (dx < 0 ? 1 : -1) * 3 * sc;
      drawOutlinedPoly(
        ctx,
        [
          [ex + dx - 6 * sc, ey - 2 * sc * blink - slant * 0.4],
          [ex + dx + 6 * sc, ey - 2 * sc * blink + slant * 0.4],
          [ex + dx + 4 * sc, ey + 3 * sc * blink],
          [ex + dx - 4 * sc, ey + 3 * sc * blink],
        ],
        b.col,
        OUTLINE,
        1.5
      );
      // Slit pupil
      rect(ctx, ex + dx - 1, ey - 1 * sc * blink, 2, Math.max(1, 3 * sc * blink), '#ffffff');
    }
  }
}

// ============================================================================
// 5. moshi_hide_from_grandpa
// Fallen woven bamboo tofu basket & rolling white tofu cubes scattering
// in dark crimson-slate outbreak mist with solemn storm wind streaks!
// ============================================================================

function drawHideFromGrandpa(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const cx = clamp(tx, 160, STAGE_W - 180);
  const floorY = clamp(ty + 4, 230, 305);

  // Deep somber storm-crimson outbreak atmospheric tint
  rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(26,12,26,${(0.3 + p * 0.36).toFixed(3)})`);

  // Solemn Sweeping Curved Storm Wind Streaks across stage
  for (let w = 0; w < 9; w++) {
    const wy = 34 + w * 36;
    const progressShift = ((time * (130 + (w % 3) * 45) + w * 97) % (STAGE_W + 260)) - 130;
    const xStart = STAGE_W - progressShift;
    ctx.strokeStyle = w % 2 === 0 ? 'rgba(148,163,184,0.42)' : 'rgba(248,113,113,0.24)';
    ctx.lineWidth = w % 3 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(xStart, wy);
    ctx.quadraticCurveTo(xStart - 75, wy + Math.sin(time * 3 + w) * 14, xStart - 150, wy + 8);
    ctx.stroke();
  }

  // Swirling Crimson-Slate Outbreak Haze Ribbons along the ground
  for (let m = 0; m < 6; m++) {
    const mx = ((m * 130 - time * (65 + m * 12)) % (STAGE_W + 180) + (STAGE_W + 180)) % (STAGE_W + 180) - 90;
    const my = floorY - 24 + (m % 3) * 20;
    drawLayeredHalo(ctx, mx, my, 78, 22, 185, 28, 28, 0.2, 3);
  }

  // Fallen Woven Bamboo Tofu Basket tipping over!
  const tipT = easeOutCubic(clamp(p * 2.1, 0, 1));
  const basketX = cx - 44 - tipT * 18;
  const basketY = floorY - 22 + tipT * 10;
  ctx.save();
  try {
    ctx.translate(Math.round(basketX), Math.round(basketY));
    ctx.rotate(-0.15 - tipT * 1.18);
    // Arched bamboo handle
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -14, 24, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Trapezoid woven basket body
    drawOutlinedPoly(
      ctx,
      [
        [-28, -14],
        [28, -14],
        [21, 18],
        [-21, 18],
      ],
      '#d97706',
      OUTLINE,
      2
    );
    // Crosshatched woven bamboo strips
    for (let row = -10; row <= 12; row += 7) {
      rect(ctx, -22, row, 44, 3, row % 2 === 0 ? '#f59e0b' : '#b45309');
    }
    for (let col = -18; col <= 18; col += 9) {
      rect(ctx, col, -13, 3, 30, '#92400e');
      rect(ctx, col + 1, -13, 1, 30, '#fde68a');
    }
    // Thick woven rim
    outlinedRect(ctx, -31, -18, 62, 6, '#fbbf24', OUTLINE, '#fef3c7');
  } finally {
    ctx.restore();
  }

  // Scattered Rolling White Tofu Cubes spilling out & frosting over
  const tofuDefs = [
    { dist: 38, dy: 6, speed: 1.0, sz: 14, delay: 0.08 },
    { dist: 68, dy: -6, speed: 1.15, sz: 13, delay: 0.12 },
    { dist: 96, dy: 12, speed: 1.25, sz: 14, delay: 0.14 },
    { dist: 128, dy: -2, speed: 1.3, sz: 12, delay: 0.16 },
    { dist: 158, dy: 16, speed: 1.35, sz: 13, delay: 0.20 },
    { dist: 186, dy: 4, speed: 1.4, sz: 11, delay: 0.22 },
    { dist: 52, dy: 20, speed: 0.95, sz: 12, delay: 0.10 },
    { dist: 112, dy: 24, speed: 1.18, sz: 12, delay: 0.18 },
    { dist: 144, dy: -14, speed: 1.28, sz: 11, delay: 0.24 },
    { dist: 212, dy: 12, speed: 1.45, sz: 10, delay: 0.26 },
  ];

  for (let i = 0; i < tofuDefs.length; i++) {
    const td = tofuDefs[i];
    const rt = easeOutCubic(clamp((p - td.delay) * td.speed * 1.45, 0, 1));
    if (rt <= 0.01) continue;
    const ux = basketX + 18 + td.dist * rt;
    const hop = Math.abs(Math.sin(rt * Math.PI * 3)) * (1 - rt) * 26;
    const uy = floorY + td.dy - hop;
    const sz = td.sz;

    // Ground shadow
    rect(ctx, ux - sz * 0.5, floorY + td.dy + sz * 0.4, sz, 3, 'rgba(15,23,42,0.45)');

    ctx.save();
    try {
      ctx.translate(Math.round(ux), Math.round(uy));
      ctx.rotate(rt * Math.PI * (i % 2 === 0 ? 2 : -1.5));
      // Soft white isometric pixel tofu cube
      outlinedRect(ctx, -sz / 2, -sz / 2, sz, sz, '#fefce8', OUTLINE, '#ffffff', '#e2e8f0');
      // Subtle tofu bevel
      rect(ctx, -sz / 2 + 2, -sz / 2 + 2, sz - 4, 2, '#ffffff');
    } finally {
      ctx.restore();
    }
  }

  // Somber diagonal storm rain streaks & drifting ash dust
  ctx.strokeStyle = 'rgba(148,163,184,0.45)';
  ctx.lineWidth = 1.25;
  for (let i = 0; i < 28; i++) {
    const px = ((hash1(i * 31) * STAGE_W - time * (105 + (i % 4) * 26)) % STAGE_W + STAGE_W) % STAGE_W;
    const py = ((hash1(i * 61) * STAGE_H + time * (190 + (i % 3) * 40)) % STAGE_H + STAGE_H) % STAGE_H;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - 5, py + 11);
    ctx.stroke();
  }

  // Solemn Outbreak Warning Banner
  const tagScale = easeOutBack(clamp((p - 0.35) * 2.8, 0, 1));
  drawComicTag(
    ctx,
    '[!] 丧尸突至 · 豆腐篮翻落暗夜中 [!]',
    STAGE_W / 2,
    58,
    '#450a0a',
    '#fca5a5',
    '#fef3c7',
    13,
    0,
    tagScale
  );
}

// ============================================================================
// 6. moshi_almost_done
// Flashing yellow `缺口 2m!` warning arrow pointing at a snapping electric
// breaker box spitting crackling blue sparks & billowing smoke!
// ============================================================================

function drawAlmostDone(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const bx = clamp(tx + 36, 190, STAGE_W - 150);
  const by = clamp(ty - 46, 130, 210);

  // Flickering short-circuit dimness
  const reducedMotion = isPixelcoreReducedMotion();
  const flicker = reducedMotion ? 0.33 : Math.sin(time * 48) > 0.25 ? 0.22 : 0.44;
  rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(10,14,28,${flicker.toFixed(2)})`);

  // Perimeter Steel Fence Wall with a Glaring Unfinished 2m Gap!
  outlinedRect(ctx, 20, by + 26, bx - 90, 52, '#334155', OUTLINE, '#64748b');
  outlinedRect(ctx, bx + 44, by + 26, STAGE_W - (bx + 64), 52, '#334155', OUTLINE, '#64748b');
  // Exposed rebar & red-white hazard tape across the 2m gap
  for (let r = 0; r < 4; r++) {
    rect(ctx, bx - 70, by + 34 + r * 12, 16, 2, '#94a3b8');
    rect(ctx, bx + 28, by + 34 + r * 12, 16, 2, '#94a3b8');
  }
  // Dashed measurement line for "2m" breach
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.setLineDash(DASH_5_4);
  ctx.beginPath();
  ctx.moveTo(bx - 66, by + 88);
  ctx.lineTo(bx + 42, by + 88);
  ctx.stroke();
  ctx.setLineDash(DASH_EMPTY);
  rect(ctx, bx - 66, by + 82, 2, 12, '#facc15');
  rect(ctx, bx + 42, by + 82, 2, 12, '#facc15');

  // Billowing Charcoal & Ash Smoke Clouds from the Breaker Box
  const snapP = clamp((p - 0.16) / 0.84, 0, 1);
  if (snapP > 0.02) {
    for (let s = 0; s < 11; s++) {
      const sp = (snapP * 1.5 + s * 0.13) % 1;
      const sx = bx + Math.sin(time * 3.5 + s * 1.9) * (14 + sp * 32) + sp * 24;
      const sy = by - 14 - sp * 112;
      const sr = 10 + sp * 24;
      const col = s % 3 === 0 ? 'rgba(51,65,85,0.72)' : s % 3 === 1 ? 'rgba(100,116,139,0.62)' : 'rgba(148,163,184,0.48)';
      drawOutlinedCircle(ctx, sx, sy, sr, col, 'rgba(18,11,30,0.45)');
    }
  }

  // Industrial Steel Electric Breaker Box
  outlinedRect(ctx, bx - 26, by - 34, 52, 64, '#475569', OUTLINE, '#94a3b8', '#1e293b');
  // Open hinged metal door swung right
  outlinedRect(ctx, bx + 26, by - 32, 22, 60, '#64748b', OUTLINE, '#cbd5e1');
  // Warning lightning triangle on door
  drawOutlinedPoly(
    ctx,
    [
      [bx + 37, by - 12],
      [bx + 45, by + 4],
      [bx + 29, by + 4],
    ],
    '#facc15',
    OUTLINE,
    1.5
  );
  // Inner circuit switches (snapped tripped red!)
  outlinedRect(ctx, bx - 20, by - 26, 40, 48, '#0f172a', OUTLINE);
  for (let row = 0; row < 3; row++) {
    const tripped = snapP > 0.05 && row !== 0;
    outlinedRect(ctx, bx - 14, by - 20 + row * 14, 14, 9, tripped ? '#ef4444' : '#22c55e', OUTLINE);
    outlinedRect(ctx, bx + 2, by - 20 + row * 14, 14, 9, tripped ? '#dc2626' : '#38bdf8', OUTLINE);
  }
  // Snapped whipping copper cables dangling below
  for (let c = 0; c < 3; c++) {
    const whip = Math.sin(time * 28 + c * 2) * (6 + snapP * 12);
    ctx.strokeStyle = c === 0 ? '#ef4444' : c === 1 ? '#38bdf8' : '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx - 12 + c * 12, by + 28);
    ctx.quadraticCurveTo(bx - 12 + c * 12 + whip, by + 48, bx - 6 + c * 12 - whip * 0.8, by + 62);
    ctx.stroke();
  }

  // Crackling Blue Electric Arcs & Showering Sparks!
  if (snapP > 0.02) {
    drawLayeredHalo(ctx, bx, by, 54, 48, 56, 189, 248, 0.48, 4);
    for (let bolt = 0; bolt < 5; bolt++) {
      const ang = (bolt / 5) * Math.PI * 2 + Math.floor(time * 20) * 0.7;
      const len = 34 + (bolt % 3) * 18;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      const mx1 = bx + Math.cos(ang + 0.3) * (len * 0.45);
      const my1 = by + Math.sin(ang + 0.3) * (len * 0.45);
      const mx2 = bx + Math.cos(ang - 0.25) * (len * 0.78);
      const my2 = by + Math.sin(ang - 0.25) * (len * 0.78);
      const ex = bx + Math.cos(ang) * len;
      const ey = by + Math.sin(ang) * len;
      ctx.lineTo(mx1, my1);
      ctx.lineTo(mx2, my2);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    // Flying glowing blue/yellow sparks
    for (let k = 0; k < 16; k++) {
      const ka = hash1(k * 17) * Math.PI * 2;
      const kp = (snapP * 2.4 + hash1(k * 29)) % 1;
      const sx = bx + Math.cos(ka) * kp * 78;
      const sy = by + Math.sin(ka) * kp * 64 + kp * kp * 45;
      rect(ctx, sx, sy, 3, 3, k % 3 === 0 ? '#ffffff' : k % 2 === 0 ? '#38bdf8' : '#fef08a');
    }
  }

  // Giant Flashing Yellow `缺口 2m!` Warning Arrow pointing straight at the breaker & gap!
  const flashOn = reducedMotion ? true : Math.sin(time * 22) > -0.2;
  const arrowBob = reducedMotion ? 0 : Math.sin(time * 16) * 8;
  const ax = bx - 122 + arrowBob;
  const ay = by - 22;
  if (flashOn) {
    drawLayeredHalo(ctx, ax + 34, ay, 66, 30, 250, 204, 21, 0.35, 3);
  }
  drawOutlinedPoly(
    ctx,
    [
      [ax - 44, ay - 16],
      [ax + 44, ay - 16],
      [ax + 44, ay - 28],
      [ax + 84, ay],
      [ax + 44, ay + 28],
      [ax + 44, ay + 16],
      [ax - 44, ay + 16],
    ],
    flashOn ? '#facc15' : '#f59e0b',
    OUTLINE,
    2.5
  );
  // Black hazard diagonal stripes on tail
  for (let st = 0; st < 3; st++) {
    rect(ctx, ax - 36 + st * 12, ay - 14, 5, 28, '#1e293b');
  }
  drawPixelTextOutlined(ctx, '缺口 2m!', ax + 24, ay, '#991b1b', 14, 'center', '#fef9c3');

  // Top Comic Warning
  drawComicTag(
    ctx,
    '[!] 电箱炸裂 · 「差不多」害死猫! [!]',
    STAGE_W / 2,
    46,
    '#7f1d1d',
    '#facc15',
    '#fef08a',
    13,
    -0.02,
    easeOutBack(clamp(p * 3, 0, 1))
  );
}

// ============================================================================
// 7. moshi_open_door_neighbor
// Heavy steel door swinging wide open + comical whirlwind tornado of flying
// canned-meat tins, toilet paper rolls & crowbar sweeping the screen clean (`搬空!`)!
// ============================================================================

function drawOpenDoorNeighbor(
  ctx: CanvasRenderingContext2D,
  p: number,
  _tx: number,
  ty: number,
  time: number
): void {
  const doorBaseX = 64;
  const doorTopY = 92;
  const doorH = 196;

  // Heavy Steel Fortress Door Frame on Left
  outlinedRect(ctx, doorBaseX - 10, doorTopY - 10, 96, doorH + 16, '#1e293b', OUTLINE);
  // Bright outside glare pouring through open doorway
  const openT = easeOutCubic(clamp(p * 3.2, 0, 1));
  rect(ctx, doorBaseX, doorTopY, 76, doorH, '#0f172a');
  drawLayeredCone(
    ctx,
    doorBaseX + 36,
    doorTopY,
    24,
    doorBaseX + 185,
    doorTopY + doorH + 24,
    120 * openT,
    186,
    230,
    253,
    0.34,
    3
  );

  // Heavy Riveted Steel Door Swinging Wide Open!
  const swingW = Math.round(lerp(76, 18, openT));
  const swingSkew = Math.round(openT * 24);
  drawOutlinedPoly(
    ctx,
    [
      [doorBaseX, doorTopY],
      [doorBaseX + swingW, doorTopY - swingSkew],
      [doorBaseX + swingW, doorTopY + doorH + swingSkew],
      [doorBaseX, doorTopY + doorH],
    ],
    '#64748b',
    OUTLINE,
    2.5
  );
  // Steel door reinforcement rib & vault wheel
  rect(ctx, doorBaseX + 4, doorTopY + 20, Math.max(4, swingW - 8), 8, '#94a3b8');
  rect(ctx, doorBaseX + 4, doorTopY + doorH - 30, Math.max(4, swingW - 8), 8, '#475569');
  drawOutlinedCircle(ctx, doorBaseX + swingW * 0.65, doorTopY + doorH * 0.5, 8, '#f59e0b', OUTLINE);

  // Comical Whirlwind Tornado Sweeping Left -> Right Across the Screen!
  const vortexX = lerp(90, STAGE_W + 90, clamp((p - 0.08) / 0.88, 0, 1));
  const vortexBotY = clamp(ty + 18, 255, 316);
  const vortexTopY = 48;

  // Motion wind lines trailing behind tornado
  for (let l = 0; l < 12; l++) {
    const ly = 64 + l * 24;
    const lx = vortexX - 110 - (l % 4) * 38;
    rect(ctx, lx, ly, 72 + (l % 3) * 28, 2, 'rgba(226,232,240,0.62)');
  }

  // Stacked Swirling Tornado Funnel Rings
  const ringCount = 13;
  for (let i = 0; i < ringCount; i++) {
    const frac = i / (ringCount - 1); // 0 = bottom tip, 1 = wide top
    const ry = lerp(vortexBotY, vortexTopY, frac);
    const rx = vortexX + Math.sin(time * 18 + i * 0.85) * (10 + frac * 18);
    const rw = 16 + frac * frac * 98;
    const rh = 7 + frac * 11;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(226,232,240,0.48)' : 'rgba(148,163,184,0.44)';
    ctx.beginPath();
    ctx.ellipse(Math.round(rx), Math.round(ry), rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = i % 2 === 0 ? '#f8fafc' : '#475569';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(Math.round(rx), Math.round(ry), rw, rh, 0, 0.2, Math.PI * 1.45);
    ctx.stroke();
  }

  // Flying Loot Orbiting the Tornado: Canned-Meat Tins, Toilet Paper Rolls & Crowbar!
  for (let k = 0; k < 12; k++) {
    const frac = ((k * 0.19 + p * 0.45) % 0.88) + 0.1;
    const ang = time * (10 + (k % 3) * 2.5) + k * 1.4;
    const orbitR = 26 + frac * 96;
    const ix = vortexX + Math.cos(ang) * orbitR;
    const iy = lerp(vortexBotY - 12, vortexTopY + 18, frac) + Math.sin(ang) * 14;
    ctx.save();
    try {
      ctx.translate(Math.round(ix), Math.round(iy));
      ctx.rotate(ang * 1.3);

      if (k % 3 === 0) {
        // Canned-meat tin (红罐午餐肉)
        outlinedRect(ctx, -11, -8, 22, 16, '#dc2626', OUTLINE, '#fca5a5');
        rect(ctx, -11, -8, 22, 3, '#cbd5e1');
        rect(ctx, -11, 5, 22, 3, '#94a3b8');
        drawPixelTextOutlined(ctx, '肉', 0, 0, '#fef08a', 8, 'center', '#7f1d1d');
      } else if (k % 3 === 1) {
        // Unspooling Toilet Paper Roll with trailing ribbon!
        outlinedRect(ctx, -9, -9, 18, 18, '#ffffff', OUTLINE, '#f8fafc', '#cbd5e1');
        drawOutlinedCircle(ctx, 0, -5, 3, '#94a3b8', OUTLINE);
        // Trailing paper streamer
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(8, 2);
        ctx.quadraticCurveTo(22, -6, 30, 8);
        ctx.stroke();
      } else {
        // Glinting Red-Tipped Bandit Crowbar!
        outlinedRect(ctx, -18, -3, 34, 6, '#64748b', OUTLINE, '#e2e8f0');
        outlinedRect(ctx, 12, -8, 8, 10, '#ef4444', OUTLINE, '#fca5a5');
        outlinedRect(ctx, -22, -4, 6, 8, '#dc2626', OUTLINE);
      }
    } finally {
      ctx.restore();
    }
  }

  // Big Cheeky `搬空!` Stamp Slam
  if (p > 0.42) {
    const sc = easeOutBack(clamp((p - 0.42) * 3.2, 0, 1));
    drawComicTag(
      ctx,
      '◆ 搬空! 连卷纸和罐头都不留! ◆',
      STAGE_W / 2,
      72,
      '#991b1b',
      '#fef08a',
      '#ffffff',
      15,
      -0.05,
      sc
    );
  }
}

// ============================================================================
// 8. moshi_cold_island
// Lonely flickering stove flame shrinking and puffing out into dark storm rain
// & heavy iron chains locking a solitary steel bunker silhouette!
// ============================================================================

function drawColdIsland(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const cx = clamp(tx, 160, STAGE_W - 160);
  const cy = clamp(ty - 10, 195, 275);
  const snuffAt = 0.54;
  const darkT = clamp((p - 0.35) / 0.65, 0, 1);

  // Gathering stormy indigo solitude veil
  rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(12,14,28,${(0.28 + darkT * 0.52).toFixed(3)})`);

  // Solitary Steel Fortress Silhouette in Midground
  const fx = cx;
  const fy = cy - 42;
  // Barren dark hillside mound
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(fx, fy + 44, 118, 26, 0, Math.PI, 0);
  ctx.fill();
  // Concrete/Steel Bunker Silhouette
  outlinedRect(ctx, fx - 54, fy - 18, 108, 62, '#1e293b', OUTLINE, '#475569');
  outlinedRect(ctx, fx - 64, fy - 24, 128, 10, '#334155', OUTLINE, '#64748b');
  // Rooftop watchtower & chimney silhouette
  outlinedRect(ctx, fx + 22, fy - 46, 14, 24, '#1e293b', OUTLINE);
  outlinedRect(ctx, fx - 38, fy - 38, 26, 16, '#334155', OUTLINE);
  // Single tiny lonely window dimming from amber -> dark blue
  const winGlow = clamp(1 - p / snuffAt, 0, 1);
  const winCol = winGlow > 0.1 ? '#fbbf24' : '#0f172a';
  outlinedRect(ctx, fx - 8, fy + 2, 16, 14, winCol, OUTLINE);
  if (winGlow > 0.1) {
    drawLayeredHalo(ctx, fx, fy + 9, 28 * winGlow, 22 * winGlow, 251, 146, 60, 0.32 * winGlow, 3);
  }

  // Foreground Cast-Iron Heating Stove
  const sx = cx;
  const sy = cy + 28;
  outlinedRect(ctx, sx - 28, sy - 30, 56, 46, '#1e293b', OUTLINE, '#475569', '#090d16');
  outlinedRect(ctx, sx - 32, sy - 34, 64, 6, '#334155', OUTLINE, '#64748b');
  outlinedRect(ctx, sx - 20, sy + 16, 8, 8, '#0f172a', OUTLINE);
  outlinedRect(ctx, sx + 12, sy + 16, 8, 8, '#0f172a', OUTLINE);
  // Stove fire grate window
  outlinedRect(ctx, sx - 16, sy - 20, 32, 24, '#090612', '#475569');

  // Lonely Flickering Flame Shrinking -> Puffing Out into Smoke!
  if (p < snuffAt) {
    const flameLife = clamp(1 - p / snuffAt, 0.08, 1);
    const flickerW = (14 + Math.sin(time * 28) * 3) * flameLife;
    const flickerH = (26 + Math.cos(time * 34) * 5) * flameLife;
    const sway = Math.sin(time * 19) * 3;
    drawLayeredHalo(ctx, sx, sy - 6, 64 * flameLife, 48 * flameLife, 251, 146, 60, 0.38 * flameLife, 4);
    // Outer orange flame
    drawOutlinedPoly(
      ctx,
      [
        [sx - flickerW, sy + 2],
        [sx - flickerW * 0.5 + sway, sy - flickerH * 0.7],
        [sx + sway, sy - flickerH],
        [sx + flickerW * 0.6 + sway, sy - flickerH * 0.6],
        [sx + flickerW, sy + 2],
      ],
      '#f97316',
      '#7c2d12',
      1.5
    );
    // Inner yellow core
    drawOutlinedPoly(
      ctx,
      [
        [sx - flickerW * 0.5, sy + 2],
        [sx + sway * 0.6, sy - flickerH * 0.65],
        [sx + flickerW * 0.5, sy + 2],
      ],
      '#fef08a',
      '#f59e0b',
      1
    );
  } else {
    // Puff of curling grey-blue smoke rising from extinguished stove!
    const smokeT = clamp((p - snuffAt) / (1 - snuffAt), 0, 1);
    for (let i = 0; i < 6; i++) {
      const sp = clamp(smokeT * 1.4 - i * 0.12, 0, 1);
      if (sp <= 0) continue;
      const mx = sx + Math.sin(time * 5 + i * 1.6) * (6 + sp * 14);
      const my = sy - 8 - sp * 68;
      drawOutlinedCircle(
        ctx,
        mx,
        my,
        4 + sp * 7,
        `rgba(148,163,184,${((1 - sp) * 0.65).toFixed(3)})`,
        'rgba(51,65,85,0.4)'
      );
    }
    if (smokeT < 0.45) {
      drawPixelTextOutlined(ctx, '噗...', sx + 26, sy - 26, '#cbd5e1', 12, 'center', OUTLINE);
    }
  }

  // Heavy Storm Rain & Iron Padlock Chains Closing Over the Solitary Steel Fortress!
  if (p > 0.46) {
    const lockT = easeOutCubic(clamp((p - 0.46) / 0.5, 0, 1));
    // Pouring lonely night storm rain streaks
    ctx.strokeStyle = `rgba(148,163,184,${(0.45 * lockT).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 34; r++) {
      const rx = ((hash1(r * 23) * STAGE_W - time * 110) % STAGE_W + STAGE_W) % STAGE_W;
      const ry = ((hash1(r * 47) * STAGE_H + time * 240) % STAGE_H + STAGE_H) % STAGE_H;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 13);
      ctx.stroke();
    }
    // Crossed heavy steel chains wrapping the solitary bunker
    const chainAlpha = lockT;
    ctx.strokeStyle = `rgba(100,116,139,${chainAlpha.toFixed(2)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(fx - 92 * lockT, cy - 86);
    ctx.lineTo(fx + 92 * lockT, cy + 52);
    ctx.moveTo(fx + 92 * lockT, cy - 86);
    ctx.lineTo(fx - 92 * lockT, cy + 52);
    ctx.stroke();
    // Heavy steel padlock slamming into center
    const padScale = easeOutBack(clamp((p - 0.56) * 3.0, 0, 1));
    if (padScale > 0.05) {
      ctx.save();
      try {
        ctx.translate(fx, cy - 16);
        ctx.scale(padScale, padScale);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, -14, 12, Math.PI, 0);
        ctx.stroke();
        outlinedRect(ctx, -18, -14, 36, 30, '#334155', OUTLINE, '#64748b');
        drawOutlinedCircle(ctx, 0, -2, 4, '#0f172a', OUTLINE);
        rect(ctx, -2, 0, 4, 8, '#0f172a');
      } finally {
        ctx.restore();
      }
    }
  }

  // Banner
  const tagScale = easeOutBack(clamp((p - 0.5) * 3.0, 0, 1));
  drawComicTag(
    ctx,
    '◆ 心火熄灭 · 孤岛困守 ◆',
    STAGE_W / 2,
    54,
    '#1e293b',
    '#94a3b8',
    '#f1f5f9',
    14,
    0,
    tagScale
  );
}

// ============================================================================
// 9. moshi_ignore_solar
// Red firecracker strings popping (`噼里啪啦!`) sending pulsing GPS red
// location pins (`◈ 免费开饭!`) across a radar grid!
// ============================================================================

function drawGpsPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  label?: string
): void {
  if (scale <= 0.05) return;
  ctx.save();
  try {
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    // Ground shadow oval
    ctx.fillStyle = 'rgba(18,11,30,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Pin teardrop body
    drawOutlinedPoly(
      ctx,
      [
        [0, 0],
        [-12, -18],
        [-13, -28],
        [0, -36],
        [13, -28],
        [12, -18],
      ],
      '#ef4444',
      OUTLINE,
      2
    );
    drawOutlinedCircle(ctx, 0, -24, 13, '#ef4444', OUTLINE, '#fca5a5');
    drawOutlinedCircle(ctx, 0, -24, 5.5, '#ffffff', OUTLINE);
    if (label) {
      outlinedRect(ctx, -44, -56, 88, 17, '#991b1b', '#fef08a');
      drawPixelTextOutlined(ctx, label, 0, -47, '#fef08a', 9, 'center', OUTLINE);
    }
  } finally {
    ctx.restore();
  }
}

function drawIgnoreSolar(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const cx = clamp(tx, 160, STAGE_W - 160);
  const cy = clamp(ty - 10, 175, 250);

  // Tactical Satellite Radar Grid Overlay
  rect(ctx, 0, 0, STAGE_W, STAGE_H, 'rgba(6,28,24,0.46)');
  ctx.strokeStyle = 'rgba(52,211,153,0.22)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < STAGE_W; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, STAGE_H);
    ctx.stroke();
  }
  for (let gy = 0; gy < STAGE_H; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(STAGE_W, gy);
    ctx.stroke();
  }
  // Radar concentric rings + rotating scanner line
  for (let r = 1; r <= 4; r++) {
    ctx.strokeStyle = 'rgba(52,211,153,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 58, 0, Math.PI * 2);
    ctx.stroke();
  }
  const sweep = time * 3.8;
  ctx.fillStyle = 'rgba(52,211,153,0.14)';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, 240, sweep, sweep + 0.45);
  ctx.closePath();
  ctx.fill();

  // Pulsing Red GPS Broadcast Waves radiating from target
  for (let w = 0; w < 3; w++) {
    const wp = (p * 2.4 + w * 0.33) % 1;
    ctx.strokeStyle = `rgba(248,113,113,${((1 - wp) * 0.85).toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 18 + wp * 230, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Hanging Red Firecracker Strings Popping (`噼里啪啦!`) on Left & Right!
  const stringXs = [82, STAGE_W - 82];
  for (let s = 0; s < stringXs.length; s++) {
    const sx = stringXs[s];
    const burnCount = Math.floor(p * 9);
    // Fuse cord
    rect(ctx, sx - 1, 0, 2, Math.max(24, 210 - burnCount * 18), '#fbbf24');
    for (let k = 0; k < 8; k++) {
      const fy = 26 + k * 22;
      const idxFromBottom = 7 - k;
      const popped = idxFromBottom < burnCount;
      const poppingNow = idxFromBottom === burnCount;
      if (!popped) {
        // Pair of red firecrackers angled outward
        for (const side of [-1, 1]) {
          ctx.save();
          try {
            ctx.translate(sx + side * 10, fy);
            ctx.rotate(side * 0.45);
            outlinedRect(ctx, -10, -4, 20, 8, '#dc2626', OUTLINE, '#f87171');
            rect(ctx, -10, -4, 3, 8, '#fbbf24');
            rect(ctx, 7, -4, 3, 8, '#fbbf24');
          } finally {
            ctx.restore();
          }
        }
      }
      if (poppingNow) {
        drawLayeredHalo(ctx, sx, fy, 36, 36, 251, 146, 60, 0.55, 3);
        drawStarburst(ctx, sx, fy, 26, 12, 8, '#fef08a', '#dc2626', time * 8 + s);
        drawPixelTextOutlined(ctx, s === 0 ? '噼里!' : '啪啦!', sx + (s === 0 ? 44 : -44), fy, '#fef08a', 12, 'center', '#991b1b');
      }
    }
    // Red firecracker confetti shreds fluttering down
    for (let c = 0; c < 10; c++) {
      const cxp = sx + Math.sin(time * 7 + c * 2.1 + s) * 42;
      const cyp = (c * 28 + p * 180) % STAGE_H;
      rect(ctx, cxp, cyp, 5, 3, c % 2 === 0 ? '#ef4444' : '#facc15');
    }
  }

  // Hostile red radar blips converging toward the broadcast pins!
  for (let e = 0; e < 8; e++) {
    const ang = (e / 8) * Math.PI * 2 + 0.35;
    const dist = lerp(245, 58, clamp(p * 1.1, 0, 1));
    const ex = cx + Math.cos(ang) * dist;
    const ey = cy + Math.sin(ang) * dist * 0.62;
    drawOutlinedCircle(ctx, ex, ey, 4, '#ef4444', '#fef08a');
  }

  // Bouncing Red GPS Location Pins planting across the radar grid!
  const pinDefs = [
    { x: cx - 120, y: cy - 34, delay: 0.24, sc: 0.85, lbl: '开饭!' },
    { x: cx + 126, y: cy - 22, delay: 0.30, sc: 0.85, lbl: '速来!' },
    { x: cx - 96, y: cy + 56, delay: 0.36, sc: 0.8, lbl: '位置共享' },
    { x: cx + 104, y: cy + 52, delay: 0.42, sc: 0.8, lbl: '有肉吃!' },
    { x: cx, y: cy + 4, delay: 0.14, sc: 1.25, lbl: '◈ 免费开饭!' },
  ];
  for (const pin of pinDefs) {
    const pt = clamp((p - pin.delay) * 3.2, 0, 1);
    if (pt <= 0) continue;
    const dropY = lerp(pin.y - 44, pin.y, easeOutBack(pt));
    drawGpsPin(ctx, pin.x, dropY, pin.sc * Math.min(1, pt * 2), pin.lbl);
  }

  // Banner
  drawComicTag(
    ctx,
    '[!] 噼里啪啦! 全城 GPS 广播: 免费开饭! ◈',
    STAGE_W / 2,
    46,
    '#991b1b',
    '#fef08a',
    '#fef9c3',
    13,
    0,
    easeOutBack(clamp(p * 2.8, 0, 1))
  );
}

// ============================================================================
// 10. moshi_foot_bait
// Spilled steaming meat-broth bucket tumbling + cartoon speedlines + giant
// comical turbo-running paw-print dust cloud overtaking targetX!
// ============================================================================

function drawFootBait(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const targetFloorY = clamp(ty + 6, 225, 305);

  // High-velocity Cartoon Speedlines across the whole viewport!
  rect(ctx, 0, 0, STAGE_W, STAGE_H, 'rgba(20,12,28,0.22)');
  for (let i = 0; i < 26; i++) {
    const ly = (i * 14 + 5) % STAGE_H;
    const speed = 420 + (i % 4) * 140;
    const lx = ((STAGE_W - ((time * speed + i * 91) % (STAGE_W + 220))) + STAGE_W + 220) % (STAGE_W + 220) - 140;
    const lw = 70 + (i % 5) * 34;
    rect(ctx, lx, ly, lw, i % 3 === 0 ? 3 : 2, i % 4 === 0 ? 'rgba(254,240,138,0.68)' : 'rgba(255,255,255,0.58)');
  }

  // Spilled Steaming Meat-Broth Bucket Tumbling Near targetX!
  const bucketT = easeOutCubic(clamp(p * 1.8, 0, 1));
  const bx = clamp(tx + 38, 180, STAGE_W - 110) + bucketT * 46;
  const by = targetFloorY - 22 - Math.abs(Math.sin(bucketT * Math.PI * 2.5)) * 42 * (1 - bucketT);
  const brot = 0.4 + bucketT * 3.8;

  // Splashed amber meat-broth puddle & floating bone + meat chunks + steam!
  const puddleW = 36 + bucketT * 92;
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.ellipse(bx - 16, targetFloorY + 4, puddleW * 0.55, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.ellipse(bx - 18, targetFloorY + 2, puddleW * 0.42, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Flying broth droplets & cartoon white bone
  for (let d = 0; d < 8; d++) {
    const dt = clamp(p * 1.7 - d * 0.04, 0, 1);
    const dx = bx - 10 + (d - 3.5) * 22 * dt;
    const dy = targetFloorY - 26 - Math.sin(dt * Math.PI) * (36 + (d % 3) * 16);
    drawOutlinedCircle(ctx, dx, dy, 4 + (d % 2) * 2, d % 3 === 0 ? '#b45309' : '#f59e0b', OUTLINE);
  }
  // Cartoon bone tumbling in air
  ctx.save();
  try {
    ctx.translate(Math.round(bx - 22 - bucketT * 26), Math.round(targetFloorY - 46 - Math.sin(bucketT * Math.PI) * 32));
    ctx.rotate(-bucketT * 6);
    outlinedRect(ctx, -12, -3, 24, 6, '#fefce8', OUTLINE);
    drawOutlinedCircle(ctx, -12, -3, 3.5, '#fefce8', OUTLINE);
    drawOutlinedCircle(ctx, -12, 3, 3.5, '#fefce8', OUTLINE);
    drawOutlinedCircle(ctx, 12, -3, 3.5, '#fefce8', OUTLINE);
    drawOutlinedCircle(ctx, 12, 3, 3.5, '#fefce8', OUTLINE);
  } finally {
    ctx.restore();
  }

  // Rising savory steam wisps
  for (let st = 0; st < 5; st++) {
    const sx = bx - 38 + st * 18 + Math.sin(time * 7 + st) * 6;
    const sy = targetFloorY - 12 - ((time * 42 + st * 18) % 58);
    rect(ctx, sx, sy, 4, 9, 'rgba(255,255,255,0.68)');
  }

  // Tumbling Steel Bucket
  ctx.save();
  try {
    ctx.translate(Math.round(bx), Math.round(by));
    ctx.rotate(brot);
    drawOutlinedPoly(
      ctx,
      [
        [-18, -16],
        [18, -16],
        [13, 16],
        [-13, 16],
      ],
      '#94a3b8',
      OUTLINE,
      2
    );
    rect(ctx, -14, -12, 6, 24, '#e2e8f0');
    outlinedRect(ctx, -20, -18, 40, 5, '#cbd5e1', OUTLINE);
  } finally {
    ctx.restore();
  }

  // Giant Comical Turbo-Running Paw-Print Dust Cloud Overtaking targetX!
  const cloudX = lerp(-120, Math.min(STAGE_W - 70, tx + 165), easeInQuad(clamp(p * 1.12, 0, 1)));
  const cloudY = targetFloorY - 38;

  // Stamping Giant Pixel Paw Prints left along the ground behind the cloud!
  for (let paw = 0; paw < 6; paw++) {
    const pawX = 34 + paw * 92;
    if (pawX > cloudX - 24) continue;
    const py = targetFloorY + (paw % 2 === 0 ? -4 : 8);
    // Main pad
    drawOutlinedCircle(ctx, pawX, py, 11, '#78350f', OUTLINE, '#b45309');
    // 4 toe pads
    drawOutlinedCircle(ctx, pawX - 11, py - 11, 5, '#78350f', OUTLINE);
    drawOutlinedCircle(ctx, pawX - 3, py - 15, 5, '#78350f', OUTLINE);
    drawOutlinedCircle(ctx, pawX + 5, py - 15, 5, '#78350f', OUTLINE);
    drawOutlinedCircle(ctx, pawX + 12, py - 10, 5, '#78350f', OUTLINE);
  }

  // Fiery Turbo Exhaust Flame Jet behind dust cloud!
  drawStarburst(ctx, cloudX - 66, cloudY + 6, 36 + Math.sin(time * 40) * 6, 16, 7, '#f97316', '#7c2d12', time * 12);
  drawStarburst(ctx, cloudX - 58, cloudY + 6, 20, 9, 6, '#fef08a', '#f59e0b', -time * 10);

  // Massive Billowing Cartoon Dust Cloud Ball
  const puffs = [
    [-42, 10, 32],
    [-18, -20, 36],
    [18, -16, 38],
    [44, 6, 34],
    [14, 22, 34],
    [-22, 24, 30],
    [0, 0, 44],
  ];
  for (let i = 0; i < puffs.length; i++) {
    const [ox, oy, r] = puffs[i];
    const jitter = Math.sin(time * 24 + i * 2.1) * 5;
    drawOutlinedCircle(ctx, cloudX + ox + jitter, cloudY + oy, r, i % 2 === 0 ? '#fef3c7' : '#fde68a', OUTLINE, '#ffffff');
  }
  // Swirling cartoon vortex lines & fierce glowing hound eyes inside the dust cloud!
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cloudX - 14, cloudY + 6, 16, 0, Math.PI * 1.4);
  ctx.stroke();
  // Fierce glowing mutant hound eyes peeking out the front of the turbo cloud
  drawOutlinedPoly(
    ctx,
    [
      [cloudX + 12, cloudY - 12],
      [cloudX + 28, cloudY - 6],
      [cloudX + 14, cloudY - 2],
    ],
    '#ef4444',
    OUTLINE,
    1.5
  );
  drawOutlinedPoly(
    ctx,
    [
      [cloudX + 34, cloudY - 6],
      [cloudX + 48, cloudY - 12],
      [cloudX + 44, cloudY - 2],
    ],
    '#ef4444',
    OUTLINE,
    1.5
  );
  // Giant comic paw stamp badge on dust cloud
  drawPixelTextOutlined(ctx, '» TURBO!', cloudX - 6, cloudY - 28, '#dc2626', 12, 'center', '#fef9c3');

  // Top Comic Tag
  drawComicTag(
    ctx,
    '◆ 肉汤撒地 · 腿短被涡轮狗追平! ◆',
    STAGE_W / 2,
    48,
    '#7c2d12',
    '#facc15',
    '#fef08a',
    14,
    -0.03,
    easeOutBack(clamp(p * 3, 0, 1))
  );
}

// ============================================================================
// 11. moshi_fire_self
// Strong curved north-wind gusts blowing fiery orange embers right back across
// a stack of firewood logs with giant `逆风点火!` comic warning!
// ============================================================================

function drawFireSelf(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const stackX = clamp(tx + 54, 240, STAGE_W - 125);
  const stackY = clamp(ty + 8, 235, 305);
  const blazeT = easeOutCubic(clamp((p - 0.14) / 0.65, 0, 1));

  // Warm fiery orange-red atmosphere glow
  rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(124,45,18,${(0.18 + blazeT * 0.28).toFixed(3)})`);
  drawLayeredHalo(ctx, stackX, stackY - 36, 150 * blazeT + 30, 105 * blazeT + 25, 249, 115, 22, 0.42, 4);

  // Stacked Pyramid of Pixel Firewood Logs
  const logRows = [
    { count: 5, y: 0 },
    { count: 4, y: -15 },
    { count: 3, y: -30 },
    { count: 2, y: -45 },
  ];
  for (const row of logRows) {
    const startX = stackX - ((row.count - 1) * 24) / 2;
    for (let i = 0; i < row.count; i++) {
      const lx = startX + i * 24;
      const ly = stackY + row.y;
      // Log bark length
      outlinedRect(ctx, lx - 12, ly - 8, 24, 16, '#78350f', OUTLINE, '#b45309');
      // Cut end ring face
      drawOutlinedCircle(ctx, lx - 10, ly, 8, '#fde68a', OUTLINE);
      drawOutlinedCircle(ctx, lx - 10, ly, 4, '#d97706', '#92400e');
    }
  }

  // Strong Curved North-Wind Gust Ribbons Sweeping Left -> Right!
  for (let w = 0; w < 6; w++) {
    const wy = 92 + w * 38;
    const shift = ((time * (260 + w * 32) + w * 110) % (STAGE_W + 240)) - 140;
    ctx.strokeStyle = w % 2 === 0 ? 'rgba(224,242,254,0.78)' : 'rgba(125,211,252,0.58)';
    ctx.lineWidth = w % 2 === 0 ? 4 : 2.5;
    ctx.beginPath();
    ctx.moveTo(shift - 110, wy - 12);
    ctx.quadraticCurveTo(shift, wy + 18, shift + 115, wy - 8);
    // Classic curled wind gust spiral tip!
    ctx.quadraticCurveTo(shift + 134, wy - 20, shift + 118, wy - 30);
    ctx.stroke();
  }
  // North-wind indicator tag on the left
  drawComicTag(ctx, '» 北风 8级 ➔➔', 92, 124, '#0c4a6e', '#7dd3fc', '#e0f2fe', 11, -0.05, 1);

  // Roaring Pixel Fire Wall Blown Right Back Across the Firewood Logs!
  const flameCount = 9;
  for (let f = 0; f < flameCount; f++) {
    const fx = stackX - 58 + f * 16;
    const fy = stackY - 22 - (f % 3) * 14;
    const h = (24 + (f % 4) * 16 + Math.sin(time * 24 + f * 1.9) * 10) * (0.35 + blazeT * 1.15);
    const windLean = 32 + blazeT * 44; // Blown strongly rightward by north wind!
    // Outer crimson/orange tongue
    drawOutlinedPoly(
      ctx,
      [
        [fx - 14, fy + 14],
        [fx - 6 + windLean * 0.45, fy - h * 0.55],
        [fx + windLean, fy - h],
        [fx + 16 + windLean * 0.55, fy - h * 0.35],
        [fx + 14, fy + 14],
      ],
      f % 2 === 0 ? '#ef4444' : '#f97316',
      '#7f1d1d',
      2
    );
    // Inner golden core
    drawOutlinedPoly(
      ctx,
      [
        [fx - 7, fy + 12],
        [fx + windLean * 0.65, fy - h * 0.65],
        [fx + 7, fy + 12],
      ],
      '#fef08a',
      '#f59e0b',
      1
    );
  }

  // Fiery Orange Embers Blowing Violently Across the Screen!
  for (let e = 0; e < 36; e++) {
    const ep = (p * 1.9 + hash1(e * 17)) % 1;
    const ex = lerp(stackX - 160, STAGE_W + 30, ep);
    const ey = stackY - 12 - hash1(e * 41) * 165 - Math.sin(ep * Math.PI * 2 + e) * 24;
    const sz = 3 + (e % 3);
    rect(ctx, ex, ey, sz + 4, sz, e % 3 === 0 ? '#fef08a' : e % 2 === 0 ? '#fb923c' : '#ef4444');
  }

  // Giant `逆风点火!` Comic Warning Banner
  const warnScale = easeOutBack(clamp((p - 0.22) * 3.0, 0, 1));
  drawComicTag(
    ctx,
    '[!] 逆风点火! 柴棚原地升天! [!]',
    STAGE_W / 2,
    58,
    '#991b1b',
    '#fef08a',
    '#fef9c3',
    16,
    -0.04,
    warnScale
  );
}

// ============================================================================
// 12. moshi_drunk_blizzard
// Clinking green liquor bottles + huge floating pink Zzz bubbles while a
// crowbar pries open a steel vent louver & steals a steaming copper hotpot!
// ============================================================================

function drawLiquorBottle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number
): void {
  ctx.save();
  try {
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(rot);
    // Bottle body (emerald glass)
    outlinedRect(ctx, -11, -12, 22, 34, '#15803d', OUTLINE, '#4ade80', '#14532d');
    // Bottle neck & red cap
    outlinedRect(ctx, -5, -28, 10, 16, '#16a34a', OUTLINE, '#86efac');
    outlinedRect(ctx, -6, -33, 12, 6, '#dc2626', OUTLINE, '#fca5a5');
    // Glossy specular glass stripe
    rect(ctx, -8, -10, 3, 28, 'rgba(255,255,255,0.45)');
    // Red-cream label
    outlinedRect(ctx, -9, -2, 18, 14, '#fef3c7', '#991b1b');
    drawPixelTextOutlined(ctx, '酒', 0, 5, '#dc2626', 9, 'center', '#fef3c7');
  } finally {
    ctx.restore();
  }
}

function drawCopperHotpot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  // Rising savory steam
  for (let s = 0; s < 4; s++) {
    const sx = rx - 14 + s * 9 + Math.sin(time * 7 + s * 1.5) * 4;
    const sy = ry - 26 - ((time * 36 + s * 14) % 30);
    rect(ctx, sx, sy, 3, 7, 'rgba(255,255,255,0.75)');
  }
  // Ornate central copper chimney
  outlinedRect(ctx, rx - 6, ry - 28, 12, 20, '#d97706', OUTLINE, '#fde68a');
  outlinedRect(ctx, rx - 8, ry - 31, 16, 4, '#f59e0b', OUTLINE, '#fef3c7');
  // Bubbling red soup ring
  outlinedRect(ctx, rx - 22, ry - 11, 44, 7, '#dc2626', OUTLINE, '#fca5a5');
  // Copper pot bowl & brass twin handles & pedestal
  drawOutlinedPoly(
    ctx,
    [
      [rx - 24, ry - 5],
      [rx + 24, ry - 5],
      [rx + 18, ry + 12],
      [rx - 18, ry + 12],
    ],
    '#ea580c',
    OUTLINE,
    2
  );
  rect(ctx, rx - 16, ry - 2, 10, 10, '#fb923c');
  rect(ctx, rx - 14, ry, 4, 6, '#fed7aa');
  // Handles
  drawOutlinedCircle(ctx, rx - 26, ry, 4, '#fbbf24', OUTLINE);
  drawOutlinedCircle(ctx, rx + 26, ry, 4, '#fbbf24', OUTLINE);
  // Base foot
  outlinedRect(ctx, rx - 14, ry + 12, 28, 8, '#b45309', OUTLINE, '#f59e0b');
}

function drawDrunkBlizzard(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const drunkX = clamp(tx - 68, 115, 290);
  const drunkY = clamp(ty - 10, 210, 280);

  // Cozy boozy rosy-indigo vignette
  rect(ctx, 0, 0, STAGE_W, STAGE_H, 'rgba(28,12,42,0.34)');

  // Clinking Green Liquor Bottles (Left Foreground)
  const clinkPhase = clamp(p * 3.2, 0, 1);
  const clinkAng = clinkPhase < 0.5 ? lerp(-0.55, 0.22, clinkPhase * 2) : lerp(0.22, -0.35, (clinkPhase - 0.5) * 2);
  drawLiquorBottle(ctx, drunkX - 24, drunkY, clinkAng);
  drawLiquorBottle(ctx, drunkX + 24, drunkY, -clinkAng);
  // Clink starburst right when necks touch!
  if (p > 0.11 && p < 0.34) {
    const st = 1 - Math.abs(p - 0.2) * 8;
    if (st > 0.1) {
      drawStarburst(ctx, drunkX, drunkY - 28, 22 * st, 9 * st, 6, '#fef08a', '#f59e0b', time * 6);
      drawPixelTextOutlined(ctx, '叮当! 干杯!', drunkX, drunkY - 48, '#fef08a', 11, 'center', OUTLINE);
    }
  }

  // Huge Dreamy Floating Pink `Zzz` Bubbles!
  for (let i = 0; i < 5; i++) {
    const bp = (p * 1.15 + i * 0.21) % 1;
    const bx = drunkX - 24 + i * 22 + Math.sin(time * 4 + i * 1.7) * 14;
    const by = drunkY - 36 - bp * 155;
    const br = 14 + (i % 3) * 7;
    ctx.fillStyle = 'rgba(244,114,182,0.34)';
    ctx.beginPath();
    ctx.arc(Math.round(bx), Math.round(by), br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f9a8d4';
    ctx.lineWidth = 2;
    ctx.stroke();
    rect(ctx, bx - br * 0.45, by - br * 0.45, 4, 4, '#ffffff');
    drawPixelTextOutlined(ctx, 'Zzz', bx, by + 1, '#fce7f3', 10 + (i % 2) * 2, 'center', '#831843');
  }

  // Right Side: Steel Vent Louver Being Pried Open by a Crowbar!
  const ventX = STAGE_W - 154;
  const ventY = 128;
  const pryT = easeOutCubic(clamp((p - 0.22) / 0.34, 0, 1));
  // Dark ventilation shaft opening behind louver
  outlinedRect(ctx, ventX - 54, ventY - 40, 108, 80, '#090612', '#64748b');
  // Steel frame + bending/pried louver slats
  for (let slat = 0; slat < 5; slat++) {
    const sy = ventY - 30 + slat * 14;
    const bentAngle = slat >= 2 ? pryT * (0.28 + (slat - 2) * 0.16) : 0;
    ctx.save();
    try {
      ctx.translate(ventX - 48, sy);
      ctx.rotate(-bentAngle);
      outlinedRect(ctx, 0, -4, 96, 8, '#64748b', OUTLINE, '#cbd5e1', '#334155');
    } finally {
      ctx.restore();
    }
  }
  // Red-tipped Steel Crowbar wedged into the vent prying upward!
  if (p > 0.16 && p < 0.72) {
    const leverWiggle = Math.sin(time * 26) * 0.14;
    ctx.save();
    try {
      ctx.translate(ventX + 18, ventY + 18);
      ctx.rotate(-0.65 - pryT * 0.45 + leverWiggle);
      outlinedRect(ctx, -46, -4, 72, 8, '#94a3b8', OUTLINE, '#f8fafc');
      outlinedRect(ctx, -54, -9, 12, 12, '#ef4444', OUTLINE, '#fca5a5');
      outlinedRect(ctx, 22, -5, 10, 10, '#dc2626', OUTLINE);
    } finally {
      ctx.restore();
    }
    if (pryT > 0.2 && pryT < 0.85) {
      drawPixelTextOutlined(ctx, '嘎吱!!', ventX + 4, ventY - 46, '#fbbf24', 11, 'center', OUTLINE);
    }
  }

  // Sneaky Bandit Arm + Hook Stealing the Steaming Copper Hotpot Out the Vent!
  const stealT = easeOutCubic(clamp((p - 0.42) / 0.54, 0, 1));
  const potX = lerp(ventX - 115, ventX + 52, stealT);
  const potY = lerp(drunkY - 6, ventY + 6, stealT);
  if (stealT > 0.02) {
    // Bandit gloved paw & steel hook reaching from vent
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(ventX + 40, ventY - 8);
    ctx.lineTo(potX, potY - 26);
    ctx.stroke();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.stroke();
    drawOutlinedCircle(ctx, potX, potY - 24, 7, '#475569', OUTLINE, '#94a3b8');
  }
  drawCopperHotpot(ctx, potX, potY, time);

  // Comic Headline Banner
  drawComicTag(
    ctx,
    '◆ 宿醉呼呼大睡 · 铜火锅连锅端走! ◆',
    STAGE_W / 2,
    46,
    '#831843',
    '#f9a8d4',
    '#fef9c3',
    14,
    0.02,
    easeOutBack(clamp((p - 0.28) * 3, 0, 1))
  );
}

// ============================================================================
// 13. moshi_dawn_careless
// Dawn sunbeam interrupted by snapping tripwire flare + cartoon bandit net
// dropping from above (`大意失荆州!`)!
// ============================================================================

function drawDawnCareless(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const cx = clamp(tx, 140, STAGE_W - 140);
  const floorY = clamp(ty + 8, 228, 305);
  const snapAt = 0.26;
  const snapped = p >= snapAt;

  // Hopeful Golden Dawn Sunbeams Slanting Down (interrupted after flare!)
  const beamAlpha = snapped ? Math.max(0.08, 0.34 - (p - snapAt) * 0.45) : 0.34;
  drawLayeredCone(ctx, 130, 0, 42, cx - 20, STAGE_H, 115, 253, 224, 71, beamAlpha, 4);
  drawLayeredCone(ctx, 290, 0, 30, cx + 110, STAGE_H, 92, 251, 146, 60, beamAlpha * 0.85, 3);

  // Crimson Flare Flash Vignette once tripwire snaps!
  if (snapped) {
    const flareFlash = Math.max(0, 1 - (p - snapAt) * 2.5);
    rect(ctx, 0, 0, STAGE_W, STAGE_H, `rgba(220,38,38,${(0.16 + flareFlash * 0.28).toFixed(3)})`);
  }

  // Floor Tripwire between Two Iron Stakes near targetX
  const stakeL = cx - 96;
  const stakeR = cx + 96;
  outlinedRect(ctx, stakeL - 3, floorY - 22, 6, 26, '#475569', OUTLINE, '#94a3b8');
  outlinedRect(ctx, stakeR - 3, floorY - 22, 6, 26, '#475569', OUTLINE, '#94a3b8');

  if (!snapped) {
    // Taut shimmering tripwire
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(stakeL, floorY - 14);
    ctx.lineTo(stakeR, floorY - 14);
    ctx.stroke();
  } else {
    // Snapped recoiling wire ends!
    const sp = clamp((p - snapAt) * 3.5, 0, 1);
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(stakeL, floorY - 14);
    ctx.quadraticCurveTo(stakeL + 22, floorY - 24 - sp * 12, stakeL + 34, floorY - 6);
    ctx.moveTo(stakeR, floorY - 14);
    ctx.quadraticCurveTo(stakeR - 22, floorY - 26 - sp * 10, stakeR - 34, floorY - 4);
    ctx.stroke();

    // Screaming Crimson Signal Flare shooting upward from right stake!
    const flareT = clamp((p - snapAt) / 0.42, 0, 1);
    const flareX = stakeR - 8 + Math.sin(flareT * 14) * 6;
    const flareY = lerp(floorY - 18, 56, easeOutCubic(flareT));
    // Thick crimson smoke trail
    for (let t = 0; t < 8; t++) {
      const tp = clamp(flareT - t * 0.08, 0, 1);
      const tyTrail = lerp(floorY - 18, 56, easeOutCubic(tp));
      drawOutlinedCircle(ctx, flareX + Math.sin(t * 2) * 5, tyTrail, 4 + t * 1.4, 'rgba(244,63,94,0.42)', 'rgba(136,19,55,0.28)');
    }
    drawLayeredHalo(ctx, flareX, flareY, 46, 46, 244, 63, 94, 0.56, 4);
    drawStarburst(ctx, flareX, flareY, 24, 10, 8, '#fef08a', '#be123c', time * 14);
    if (flareT < 0.75) {
      drawPixelTextOutlined(ctx, '啪! 信号弹!', flareX - 24, flareY - 22, '#fef08a', 11, 'center', '#881337');
    }
  }

  // Cartoon Woven-Rope Bandit Capture Net Dropping From Above!
  if (p > 0.34) {
    const netT = clamp((p - 0.34) / 0.36, 0, 1);
    const netEase = easeInQuad(netT);
    const netBotY = lerp(-20, floorY + 14, netEase);
    const netTopY = netBotY - 148;
    const cinch = netT >= 0.98 ? easeOutCubic(clamp((p - 0.7) * 3.3, 0, 1)) : 0;
    const halfW = lerp(96, 62, cinch);
    const cols = 7;
    const rows = 6;

    // Slight darkening inside captured net
    ctx.fillStyle = `rgba(18,11,30,${(0.26 * netEase).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(cx, netBotY - 64, halfW, 74, 0, 0, Math.PI * 2);
    ctx.fill();

    // Woven rope grid with crisp outline + warm hemp rope highlight
    for (const pass of ['outline', 'rope'] as const) {
      ctx.strokeStyle = pass === 'outline' ? OUTLINE : '#d97706';
      ctx.lineWidth = pass === 'outline' ? 5 : 2.5;
      // Vertical curved cords
      for (let c = 0; c <= cols; c++) {
        const cf = (c / cols) * 2 - 1; // -1..1
        const topX = cx + cf * halfW * 0.42;
        const midX = cx + cf * halfW * 1.12;
        const botX = cx + cf * halfW;
        ctx.beginPath();
        ctx.moveTo(topX, netTopY);
        ctx.quadraticCurveTo(midX, (netTopY + netBotY) * 0.5, botX, netBotY);
        ctx.stroke();
      }
      // Horizontal sagging cords
      for (let r = 0; r <= rows; r++) {
        const rf = r / rows;
        const y = lerp(netTopY, netBotY, rf);
        const wAtRow = halfW * (0.42 + Math.sin(rf * Math.PI * 0.72) * 0.68);
        ctx.beginPath();
        ctx.moveTo(cx - wAtRow, y);
        ctx.quadraticCurveTo(cx, y + 12, cx + wAtRow, y);
        ctx.stroke();
      }
    }

    // Heavy Iron Sinker Weights along the bottom rim of the net
    for (let w = 0; w <= cols; w++) {
      const wf = (w / cols) * 2 - 1;
      const wx = cx + wf * halfW;
      const wy = netBotY + (1 - Math.abs(wf)) * 9;
      drawOutlinedCircle(ctx, wx, wy, 5, '#475569', OUTLINE, '#cbd5e1');
    }

    // Landing dust puffs when net hits the ground
    if (netT >= 0.96) {
      const dustT = clamp((p - 0.68) * 3.5, 0, 1);
      for (let d = -2; d <= 2; d++) {
        const dx = cx + d * 36 * (0.7 + dustT * 0.5);
        const dy = floorY + 6 - dustT * 14;
        drawOutlinedCircle(
          ctx,
          dx,
          dy,
          (12 - Math.abs(d) * 2) * (1 - dustT * 0.45),
          'rgba(226,232,240,0.68)',
          'rgba(71,85,105,0.4)'
        );
      }
    }
  }

  // Bold Comic Stamp: 大意失荆州!
  const tagScale = easeOutBack(clamp((p - 0.48) * 3.2, 0, 1));
  drawComicTag(
    ctx,
    '[!] 大意失荆州! 黎明前翻车! [!]',
    STAGE_W / 2,
    54,
    '#7f1d1d',
    '#facc15',
    '#fef08a',
    15,
    -0.03,
    tagScale
  );
}

// ============================================================================
// 14. moshi_greedy_merchant
// Clicking wooden abacus beads showering coins onto a cold solitary chair
// while everyone else's cheerful silhouettes walk away toward the sunrise!
// ============================================================================

function drawGreedyMerchant(
  ctx: CanvasRenderingContext2D,
  p: number,
  tx: number,
  ty: number,
  time: number
): void {
  const chairX = clamp(tx - 60, 115, 250);
  const floorY = clamp(ty + 12, 240, 308);

  // Split Emotional Backdrop: Cold Lonely Shadow on Left vs Golden Sunrise on Right!
  rect(ctx, 0, 0, STAGE_W * 0.5, STAGE_H, 'rgba(15,23,42,0.58)');
  rect(ctx, STAGE_W * 0.5, 0, STAGE_W * 0.5, STAGE_H, 'rgba(249,115,22,0.22)');

  // Warm Golden Sunrise Horizon on the Right!
  const sunX = STAGE_W - 108;
  const sunY = lerp(186, 134, easeOutCubic(p));
  drawLayeredHalo(ctx, sunX, sunY, 165, 118, 253, 224, 71, 0.36, 5);
  drawLayeredHalo(ctx, sunX, sunY, 96, 72, 251, 146, 60, 0.32, 4);
  drawOutlinedCircle(ctx, sunX, sunY, 34, '#fef08a', '#f59e0b', '#ffffff');
  // Pixel sunbeams
  for (let r = 0; r < 7; r++) {
    const a = -Math.PI + (r / 6) * Math.PI;
    ctx.strokeStyle = 'rgba(254,240,138,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sunX + Math.cos(a) * 42, sunY + Math.sin(a) * 42);
    ctx.lineTo(sunX + Math.cos(a) * 76, sunY + Math.sin(a) * 76);
    ctx.stroke();
  }
  // Distant warm sunrise ridge
  drawOutlinedPoly(
    ctx,
    [
      [STAGE_W * 0.44, 214],
      [STAGE_W * 0.62, 182],
      [STAGE_W * 0.84, 198],
      [STAGE_W, 174],
      [STAGE_W, 226],
      [STAGE_W * 0.44, 226],
    ],
    '#9a3412',
    '#431407',
    1.5
  );

  // Cheerful Villager/Companion Silhouettes Walking Away Toward the Sunrise!
  const walkerDefs = [
    { startX: 345, speed: 125, y: 212, sc: 0.92, ear: true },
    { startX: 386, speed: 138, y: 204, sc: 0.84, ear: false },
    { startX: 424, speed: 118, y: 218, sc: 0.96, ear: true },
    { startX: 462, speed: 132, y: 208, sc: 0.86, ear: false },
  ];
  for (let i = 0; i < walkerDefs.length; i++) {
    const w = walkerDefs[i];
    const wx = w.startX + p * w.speed;
    if (wx > STAGE_W + 20) continue;
    const bounce = Math.abs(Math.sin(time * 9 + i * 1.6)) * 5;
    const wy = w.y - bounce;
    const s = w.sc;
    // Warm sunlit silhouette with golden rim highlight
    drawOutlinedCircle(ctx, wx, wy - 20 * s, 9 * s, '#451a03', '#fbbf24');
    if (w.ear) {
      drawOutlinedPoly(
        ctx,
        [
          [wx - 7 * s, wy - 26 * s],
          [wx - 4 * s, wy - 36 * s],
          [wx - 1 * s, wy - 27 * s],
        ],
        '#451a03',
        '#fbbf24',
        1
      );
      drawOutlinedPoly(
        ctx,
        [
          [wx + 1 * s, wy - 27 * s],
          [wx + 4 * s, wy - 36 * s],
          [wx + 7 * s, wy - 26 * s],
        ],
        '#451a03',
        '#fbbf24',
        1
      );
    }
    outlinedRect(ctx, wx - 7 * s, wy - 11 * s, 14 * s, 18 * s, '#451a03', '#fbbf24');
    // Cheerfully waving arm
    const waveY = wy - 14 * s + Math.sin(time * 12 + i) * 4;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(wx + 6 * s, wy - 6 * s);
    ctx.lineTo(wx + 15 * s, waveY);
    ctx.stroke();
    // Walking legs
    const stride = Math.sin(time * 9 + i * 1.6) * 5;
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(wx - 3 * s, wy + 7 * s);
    ctx.lineTo(wx - 3 * s - stride, wy + 18 * s);
    ctx.moveTo(wx + 3 * s, wy + 7 * s);
    ctx.lineTo(wx + 3 * s + stride, wy + 18 * s);
    ctx.stroke();
    // Tiny joyful floating heart / music note
    if (i % 2 === 0) {
      drawPixelTextOutlined(ctx, '♪', wx + 12, wy - 34 - ((time * 18 + i * 7) % 14), '#fef08a', 10, 'center', '#7c2d12');
    }
  }

  // Cold Blue Spotlight onto the Solitary Chair (Left)
  drawLayeredCone(ctx, chairX, 0, 22, chairX, floorY + 26, 78, 125, 211, 252, 0.24, 3);

  // Cold Solitary Chair
  outlinedRect(ctx, chairX - 24, floorY - 56, 8, 56, '#334155', OUTLINE, '#64748b'); // tall backrest post
  outlinedRect(ctx, chairX - 20, floorY - 50, 32, 8, '#475569', OUTLINE, '#94a3b8'); // backrest slat 1
  outlinedRect(ctx, chairX - 20, floorY - 36, 32, 8, '#475569', OUTLINE, '#94a3b8'); // backrest slat 2
  outlinedRect(ctx, chairX - 26, floorY - 22, 52, 8, '#334155', OUTLINE, '#64748b'); // seat
  outlinedRect(ctx, chairX - 22, floorY - 14, 7, 26, '#1e293b', OUTLINE); // left leg
  outlinedRect(ctx, chairX + 15, floorY - 14, 7, 26, '#1e293b', OUTLINE); // right leg

  // Clicking Wooden Chinese Abacus (`算盘`) above the chair!
  const abX = chairX;
  const abY = 114;
  outlinedRect(ctx, abX - 66, abY - 34, 132, 68, '#451a03', OUTLINE, '#92400e');
  outlinedRect(ctx, abX - 58, abY - 26, 116, 52, '#1c1917', OUTLINE);
  // Central divider beam
  outlinedRect(ctx, abX - 58, abY - 6, 116, 6, '#78350f', OUTLINE, '#b45309');
  // 7 vertical rods with animated clicking beads
  for (let rod = 0; rod < 7; rod++) {
    const rx = abX - 48 + rod * 16;
    rect(ctx, rx - 1, abY - 26, 2, 52, '#a8a29e');
    // Upper heaven bead snapping up/down
    const snap = Math.floor(time * 9 + rod * 1.7) % 2 === 0;
    const topBeadY = snap ? abY - 13 : abY - 21;
    outlinedRect(ctx, rx - 6, topBeadY, 12, 6, '#f59e0b', OUTLINE, '#fef08a');
    // Lower earth beads snapping up/down
    for (let b = 0; b < 3; b++) {
      const lift = (Math.floor(time * 7 + rod + b) % 3 === 0) ? -5 : 0;
      const by = abY + 4 + b * 7 + lift;
      outlinedRect(ctx, rx - 6, by, 12, 6, '#d97706', OUTLINE, '#fde68a');
    }
  }
  // Clicking comic sound text
  if (Math.sin(time * 24) > 0) {
    drawPixelTextOutlined(ctx, '噼啪!', abX + 82, abY - 18, '#fef08a', 11, 'center', OUTLINE);
  }

  // Showering Cold Gold Coins falling from the Abacus onto the Solitary Chair!
  for (let c = 0; c < 20; c++) {
    const cp = (p * 1.65 + hash1(c * 23)) % 1;
    const coinX = chairX + (hash1(c * 37) - 0.5) * 86;
    const coinY = lerp(abY + 34, floorY - 20, easeInQuad(cp));
    const spinW = Math.max(3, Math.round(Math.abs(Math.cos(time * 12 + c)) * 8));
    outlinedRect(ctx, coinX - spinW / 2, coinY - 4, spinW, 8, '#facc15', '#854d0e', '#fef9c3');
  }
  // Growing cold piles of coins sitting on the empty seat & floor
  const pileGrow = easeOutCubic(p);
  for (let st = 0; st < 5; st++) {
    const sx = chairX - 20 + st * 10;
    const sh = Math.round((6 + (st % 3) * 5) * pileGrow);
    if (sh > 1) {
      outlinedRect(ctx, sx, floorY - 22 - sh, 9, sh, '#eab308', '#713f12', '#fef08a');
    }
  }
  for (let st = 0; st < 7; st++) {
    const sx = chairX - 42 + st * 14;
    const sh = Math.round((5 + ((st + 1) % 3) * 4) * pileGrow);
    if (sh > 1) {
      outlinedRect(ctx, sx, floorY + 12 - sh, 10, sh, '#ca8a04', '#713f12', '#fde047');
    }
  }

  // Poignant Contrast Banner
  const tagScale = easeOutBack(clamp((p - 0.3) * 3.0, 0, 1));
  drawComicTag(
    ctx,
    '✦ 算盘噼啪响 · 独守空仓望晨光 ✦',
    STAGE_W / 2,
    46,
    '#1e293b',
    '#fbbf24',
    '#fef3c7',
    13,
    0,
    tagScale
  );
}

// ============================================================================
// Main Dispatcher — Returns true when gag.deathId matches one of the 14 Moshi IDs
// ============================================================================

export function drawMoshiDeathGag(
  ctx: CanvasRenderingContext2D,
  gag: MoshiDeathGagContext,
  time: number
): boolean {
  const id = gag?.deathId;
  if (!id) return false;
  const p = clamp01(gag.progress);
  const tx = Number.isFinite(gag.targetX) ? gag.targetX : STAGE_W * 0.5;
  const ty = Number.isFinite(gag.targetY) ? gag.targetY : STAGE_H * 0.72;
  const safeTime = Number.isFinite(time) ? Math.max(0, time) : 0;

  ctx.save();
  let matched = true;
  try {
    switch (id) {
      case 'moshi_oversleep_doom':
        drawOversleepDoom(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_asylum_prophet':
        drawAsylumProphet(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_hoard_snacks_only':
        drawHoardSnacksOnly(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_flash_wealth':
        drawFlashWealth(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_hide_from_grandpa':
        drawHideFromGrandpa(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_almost_done':
        drawAlmostDone(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_open_door_neighbor':
        drawOpenDoorNeighbor(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_cold_island':
        drawColdIsland(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_ignore_solar':
        drawIgnoreSolar(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_foot_bait':
        drawFootBait(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_fire_self':
        drawFireSelf(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_drunk_blizzard':
        drawDrunkBlizzard(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_dawn_careless':
        drawDawnCareless(ctx, p, tx, ty, safeTime);
        break;
      case 'moshi_greedy_merchant':
        drawGreedyMerchant(ctx, p, tx, ty, safeTime);
        break;
      default:
        matched = false;
        break;
    }
  } finally {
    ctx.restore();
  }
  return matched;
}
