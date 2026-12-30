/**
 * Koi-Fish-Density Micro-Pixel Particle & Kinetic VFX Engine (`koiParticleEngine.ts`)
 * for 《东东的小屋》 Mini-Games & Arcade Hub.
 *
 * Strictly ZERO `ctx.shadowBlur` — achieves rich, jewel-like koi-fish pixel artistry
 * through 1px–2px sculpted multi-tone sprites, curved specular highlights, velocity-aligned
 * tapered streaks, 3D tumbling petals/ribbons, fractal micro-arcs, and translucent radial
 * glow halos at locked 60 FPS.
 */

import { shadeHex } from './pixelRenderer';

export type KoiParticleKind =
  | 'waterDrop'
  | 'petal'
  | 'ember'
  | 'crystalShard'
  | 'starGlint'
  | 'pawPrint'
  | 'confettiRibbon'
  | 'shockRing'
  | 'electricArc'
  | 'goldCoin'
  | 'bubble'
  | 'slashSpark';

export interface KoiParticle {
  kind: KoiParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  coreColor: string;
  size: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  rot: number;
  vRot: number;
  seed: number;
}

const DEFAULT_MAX_PARTICLES = 260;

const SHADE_HEX_CACHE_MAX = 128;
const shadeHexCache = new Map<string, string>();

function cachedShadeHex(hex: string, factor: number): string {
  const key = `${hex}|${factor}`;
  const hit = shadeHexCache.get(key);
  if (hit !== undefined) return hit;
  const shaded = shadeHex(hex, factor);
  if (shadeHexCache.size >= SHADE_HEX_CACHE_MAX) {
    const oldestKey = shadeHexCache.keys().next().value;
    if (oldestKey !== undefined) {
      shadeHexCache.delete(oldestKey);
    }
  }
  shadeHexCache.set(key, shaded);
  return shaded;
}

const PAW_TOES: ReadonlyArray<readonly [number, number]> = [
  [-0.5, -0.14],
  [-0.18, -0.38],
  [0.18, -0.38],
  [0.5, -0.14],
];

function trimPool(pool: KoiParticle[], maxCount = DEFAULT_MAX_PARTICLES): void {
  const limit = Number.isFinite(maxCount) ? Math.max(0, Math.floor(maxCount)) : DEFAULT_MAX_PARTICLES;
  if (pool.length > limit) {
    pool.splice(0, pool.length - limit);
  }
}

export function spawnKoiParticle(
  pool: KoiParticle[],
  partial: Partial<KoiParticle> & {
    kind: KoiParticleKind;
    x: number;
    y: number;
    color: string;
  },
  maxCount = DEFAULT_MAX_PARTICLES
): void {
  if (!Number.isFinite(partial.x) || !Number.isFinite(partial.y)) return;
  const maxLife =
    Number.isFinite(partial.maxLife) && (partial.maxLife as number) > 0
      ? (partial.maxLife as number)
      : 0.65;
  const life =
    Number.isFinite(partial.life) && (partial.life as number) > 0
      ? (partial.life as number)
      : maxLife;
  const vx = typeof partial.vx === 'number' && Number.isFinite(partial.vx) ? partial.vx : 0;
  const vy = typeof partial.vy === 'number' && Number.isFinite(partial.vy) ? partial.vy : 0;
  const size =
    typeof partial.size === 'number' && Number.isFinite(partial.size)
      ? Math.min(64, Math.max(0.5, partial.size))
      : 5;
  const gravity =
    typeof partial.gravity === 'number' && Number.isFinite(partial.gravity) ? partial.gravity : 0;
  const drag =
    typeof partial.drag === 'number' && Number.isFinite(partial.drag)
      ? Math.min(1, Math.max(0, partial.drag))
      : 0.96;
  const rot =
    typeof partial.rot === 'number' && Number.isFinite(partial.rot)
      ? partial.rot
      : Math.random() * Math.PI * 2;
  const vRot =
    typeof partial.vRot === 'number' && Number.isFinite(partial.vRot)
      ? partial.vRot
      : (Math.random() - 0.5) * 9;
  const seed =
    typeof partial.seed === 'number' && Number.isFinite(partial.seed)
      ? partial.seed
      : Math.random() * 1000;
  pool.push({
    kind: partial.kind,
    x: partial.x,
    y: partial.y,
    vx,
    vy,
    color: partial.color,
    coreColor: partial.coreColor ?? '#ffffff',
    size,
    life,
    maxLife,
    gravity,
    drag,
    rot,
    vRot,
    seed,
  });
  trimPool(pool, maxCount);
}

/**
 * Multi-layered koi-density impact burst: expanding dual shockRing + crystal shards +
 * razor slash sparks + twinkling star glints!
 */
export function emitKoiBurst(
  pool: KoiParticle[],
  x: number,
  y: number,
  color: string,
  opts: {
    count?: number;
    speed?: number;
    coreColor?: string;
    kind?: KoiParticleKind;
    gravity?: number;
    ringRadius?: number;
    withPaw?: boolean;
  } = {}
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const rawCount = opts.count ?? 14;
  const count = Number.isFinite(rawCount)
    ? Math.max(0, Math.min(DEFAULT_MAX_PARTICLES, Math.floor(rawCount)))
    : 14;
  const speed = opts.speed !== undefined && Number.isFinite(opts.speed) ? opts.speed : 140;
  const core = opts.coreColor ?? '#ffffff';
  const mainKind = opts.kind ?? 'crystalShard';
  const gravity = opts.gravity !== undefined && Number.isFinite(opts.gravity) ? opts.gravity : 210;

  // 1. Crisp dual concentric shockwave ring
  spawnKoiParticle(pool, {
    kind: 'shockRing',
    x,
    y,
    color,
    coreColor: core,
    size: opts.ringRadius ?? 22,
    maxLife: 0.34,
    drag: 1,
  });

  // 2. Main sculpted micro-sprites radiating outward
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const spd = speed * (0.45 + Math.random() * 0.75);
    const kind: KoiParticleKind =
      i % 4 === 0 ? 'starGlint' : i % 3 === 0 ? 'slashSpark' : mainKind;
    spawnKoiParticle(pool, {
      kind,
      x: x + Math.cos(ang) * 2,
      y: y + Math.sin(ang) * 2,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - (gravity > 0 ? 28 : 0),
      color,
      coreColor: core,
      size: kind === 'starGlint' ? 4 + Math.random() * 2.5 : 3.5 + Math.random() * 3,
      maxLife: 0.38 + Math.random() * 0.36,
      gravity: kind === 'slashSpark' ? gravity * 0.35 : gravity,
      drag: kind === 'slashSpark' ? 0.92 : 0.955,
    });
  }

  // 3. Optional adorable glowing furry paw-print accent on big combos!
  if (opts.withPaw) {
    spawnKoiParticle(pool, {
      kind: 'pawPrint',
      x,
      y: y - 4,
      vx: (Math.random() - 0.5) * 22,
      vy: -48,
      color,
      coreColor: '#fef9c3',
      size: 9,
      maxLife: 0.72,
      gravity: 35,
      drag: 0.96,
      rot: (Math.random() - 0.5) * 0.4,
      vRot: (Math.random() - 0.5) * 1.5,
    });
  }
}

/** Fiery layered explosion: shockwave + cooling embers + crystal/shrapnel + hot flash stars */
export function emitKoiExplosion(
  pool: KoiParticle[],
  x: number,
  y: number,
  color = '#f97316',
  scale = 1
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeScale = Number.isFinite(scale) ? Math.min(4, Math.max(0.2, scale)) : 1;
  spawnKoiParticle(pool, {
    kind: 'shockRing',
    x,
    y,
    color,
    coreColor: '#fef08a',
    size: 28 * safeScale,
    maxLife: 0.38,
  });
  const total = Math.min(72, Math.max(1, Math.round(18 * safeScale)));
  for (let i = 0; i < total; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = (55 + Math.random() * 165) * safeScale;
    const kind: KoiParticleKind =
      i % 5 === 0 ? 'starGlint' : i % 3 === 0 ? 'slashSpark' : 'ember';
    spawnKoiParticle(pool, {
      kind,
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 20 * safeScale,
      color,
      coreColor: '#fef9c3',
      size: (3.5 + Math.random() * 3.5) * safeScale,
      maxLife: 0.4 + Math.random() * 0.45,
      gravity: kind === 'ember' ? -38 : 110,
      drag: 0.93,
    });
  }
}

/** Sculpted koi-pond water splash: curved teardrops + iridescent bubbles + expanding ripple ring */
export function emitKoiSplash(
  pool: KoiParticle[],
  x: number,
  y: number,
  color = '#38bdf8',
  count = 14
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeCount = Number.isFinite(count)
    ? Math.max(0, Math.min(DEFAULT_MAX_PARTICLES, Math.floor(count)))
    : 14;
  spawnKoiParticle(pool, {
    kind: 'shockRing',
    x,
    y,
    color,
    coreColor: '#e0f2fe',
    size: 24,
    maxLife: 0.46,
  });
  for (let i = 0; i < safeCount; i++) {
    const spread = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
    const spd = 75 + Math.random() * 135;
    const isBub = i % 4 === 0;
    spawnKoiParticle(pool, {
      kind: isBub ? 'bubble' : 'waterDrop',
      x: x + (Math.random() - 0.5) * 14,
      y,
      vx: Math.cos(spread) * spd,
      vy: Math.sin(spread) * spd,
      color,
      coreColor: '#ffffff',
      size: isBub ? 4 + Math.random() * 3 : 4 + Math.random() * 2.5,
      maxLife: isBub ? 0.65 + Math.random() * 0.35 : 0.45 + Math.random() * 0.35,
      gravity: isBub ? -26 : 310,
      drag: isBub ? 0.95 : 0.985,
    });
  }
}

/** Crackling micro-lightning arcs + bright cyan star sparks */
export function emitKoiElectricHit(
  pool: KoiParticle[],
  x: number,
  y: number,
  color = '#38bdf8',
  count = 8
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeCount = Number.isFinite(count)
    ? Math.max(0, Math.min(DEFAULT_MAX_PARTICLES, Math.floor(count)))
    : 8;
  spawnKoiParticle(pool, {
    kind: 'shockRing',
    x,
    y,
    color,
    coreColor: '#ffffff',
    size: 20,
    maxLife: 0.28,
  });
  for (let i = 0; i < safeCount; i++) {
    const ang = (Math.PI * 2 * i) / safeCount + (Math.random() - 0.5) * 0.5;
    const spd = 65 + Math.random() * 95;
    spawnKoiParticle(pool, {
      kind: i % 2 === 0 ? 'electricArc' : 'starGlint',
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      color,
      coreColor: '#e0f2fe',
      size: 6 + Math.random() * 4,
      maxLife: 0.24 + Math.random() * 0.2,
      gravity: 0,
      drag: 0.9,
      rot: ang,
    });
  }
}

/** Festive victory / jackpot fountain: fluttering ribbons + spinning gold coins + petals + paw prints! */
export function emitKoiVictoryShower(
  pool: KoiParticle[],
  x: number,
  y: number,
  count = 26
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeCount = Number.isFinite(count)
    ? Math.max(0, Math.min(DEFAULT_MAX_PARTICLES, Math.floor(count)))
    : 26;
  const palette = ['#f43f5e', '#facc15', '#34d399', '#38bdf8', '#c084fc', '#f472b6'];
  for (let i = 0; i < safeCount; i++) {
    const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
    const spd = 95 + Math.random() * 190;
    const col = palette[i % palette.length];
    const kind: KoiParticleKind =
      i % 6 === 0
        ? 'goldCoin'
        : i % 5 === 0
          ? 'pawPrint'
          : i % 3 === 0
            ? 'petal'
            : i % 2 === 0
              ? 'confettiRibbon'
              : 'starGlint';
    spawnKoiParticle(pool, {
      kind,
      x: x + (Math.random() - 0.5) * 40,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      color: col,
      coreColor: '#fef9c3',
      size: kind === 'pawPrint' ? 8 : 5 + Math.random() * 2.5,
      maxLife: 0.85 + Math.random() * 0.65,
      gravity: kind === 'petal' ? 75 : 220,
      drag: kind === 'petal' || kind === 'confettiRibbon' ? 0.96 : 0.985,
    });
  }
}

/** Lightweight glittering trail mote (great for balls, arrows, snakes, cars, notes!) */
export function emitKoiTrail(
  pool: KoiParticle[],
  x: number,
  y: number,
  color: string,
  kind: KoiParticleKind = 'starGlint',
  size = 3.5
): void {
  spawnKoiParticle(pool, {
    kind,
    x: x + (Math.random() - 0.5) * 4,
    y: y + (Math.random() - 0.5) * 4,
    vx: (Math.random() - 0.5) * 24,
    vy: (Math.random() - 0.5) * 24,
    color,
    coreColor: '#ffffff',
    size,
    maxLife: 0.26 + Math.random() * 0.16,
    gravity: kind === 'ember' ? -25 : 0,
    drag: 0.92,
  });
}

/** Advance particle physics in-place (dtSec in seconds, e.g. 0.016) */
export function updateKoiParticles(pool: KoiParticle[], dtSec: number): void {
  const dt = Number.isFinite(dtSec) ? Math.min(0.05, Math.max(0.001, dtSec)) : 1 / 60;
  const dragPow = dt * 60;
  for (let i = pool.length - 1; i >= 0; i--) {
    const p = pool[i];
    if (
      !Number.isFinite(p.life) ||
      p.life <= 0 ||
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      !Number.isFinite(p.vx) ||
      !Number.isFinite(p.vy)
    ) {
      pool.splice(i, 1);
      continue;
    }
    p.life -= dt;
    if (!Number.isFinite(p.life) || p.life <= 0) {
      pool.splice(i, 1);
      continue;
    }
    const safeDrag = Number.isFinite(p.drag) ? Math.max(0, Math.min(1, p.drag)) : 1;
    const safeGravity = Number.isFinite(p.gravity) ? p.gravity : 0;
    const safeVRot = Number.isFinite(p.vRot) ? p.vRot : 0;
    const d = Math.pow(safeDrag, dragPow);
    p.vx *= d;
    p.vy = p.vy * d + safeGravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot = (Number.isFinite(p.rot) ? p.rot : 0) + safeVRot * dt;
  }
}

/**
 * Renders all particles in `pool` at crisp koi-fish micro-pixel fidelity (ZERO `shadowBlur`!).
 */
export function renderKoiParticles(
  ctx: CanvasRenderingContext2D,
  pool: readonly KoiParticle[],
  nowMs = performance.now()
): void {
  if (pool.length === 0) return;
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : 0;

  ctx.save();
  try {
  const baseAlpha = Number.isFinite(ctx.globalAlpha) ? Math.max(0, Math.min(1, ctx.globalAlpha)) : 1;
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      !Number.isFinite(p.vx) ||
      !Number.isFinite(p.vy) ||
      !Number.isFinite(p.seed) ||
      !Number.isFinite(p.size) ||
      p.size <= 0 ||
      !Number.isFinite(p.rot) ||
      !(p.maxLife > 0) ||
      !Number.isFinite(p.maxLife) ||
      !Number.isFinite(p.life) ||
      p.life <= 0
    ) {
      continue;
    }
    const safeColor = typeof p.color === 'string' ? p.color : '#ffffff';
    const safeCoreColor = typeof p.coreColor === 'string' ? p.coreColor : '#ffffff';
    const t = Math.max(0, Math.min(1, p.life / p.maxLife)); // 1 -> 0
    const fade = t < 0.28 ? t / 0.28 : 1;
    const particleAlpha = baseAlpha * fade;
    const x = Math.round(p.x);
    const y = Math.round(p.y);

    if (p.kind === 'shockRing') {
      const progress = 1 - t;
      const r = Math.max(3, p.size * (0.28 + progress * 1.15));
      ctx.globalAlpha = particleAlpha * 0.85;
      ctx.strokeStyle = safeColor;
      ctx.lineWidth = Math.max(1.2, 3.2 * t);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();

      // Razor inner echo ring
      ctx.globalAlpha = particleAlpha * 0.72;
      ctx.strokeStyle = safeCoreColor;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, r * 0.76), 0, Math.PI * 2);
      ctx.stroke();

      // 4 cardinal pixel diamond ticks along ring
      const tr = Math.round(r);
      ctx.fillStyle = safeCoreColor;
      ctx.fillRect(x - tr - 1, y - 1, 2, 2);
      ctx.fillRect(x + tr - 1, y - 1, 2, 2);
      ctx.fillRect(x - 1, y - tr - 1, 2, 2);
      ctx.fillRect(x - 1, y + tr - 1, 2, 2);
      continue;
    }

    if (p.kind === 'slashSpark') {
      const ang = Math.atan2(p.vy, p.vx);
      const spd = Math.hypot(p.vx, p.vy);
      const len = Math.max(5, Math.min(20, p.size * 1.8 + spd * 0.045)) * (0.45 + 0.55 * t);
      const w = Math.max(1.5, p.size * 0.42 * t);
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.globalAlpha = particleAlpha;
        // Outer colored tapered diamond streak
        ctx.fillStyle = safeColor;
        ctx.beginPath();
        ctx.moveTo(len * 0.55, 0);
        ctx.lineTo(0, -w);
        ctx.lineTo(-len, 0);
        ctx.lineTo(0, w);
        ctx.closePath();
        ctx.fill();
        // Razor hot white core
        ctx.fillStyle = safeCoreColor;
        ctx.beginPath();
        ctx.moveTo(len * 0.35, 0);
        ctx.lineTo(0, -w * 0.45);
        ctx.lineTo(-len * 0.55, 0);
        ctx.lineTo(0, w * 0.45);
        ctx.closePath();
        ctx.fill();
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'ember') {
      // Multi-stage cooling ember: white-gold -> tangerine -> crimson -> dark smoke!
      const col =
        t > 0.72 ? '#fef08a' : t > 0.42 ? safeColor : t > 0.18 ? '#dc2626' : '#64748b';
      const s = Math.max(1.5, p.size * (0.45 + 0.55 * t));
      const ang = Math.atan2(p.vy, p.vx);
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.globalAlpha = particleAlpha * 0.38;
        ctx.fillStyle = col;
        ctx.fillRect(-s * 1.6, -s * 0.8, s * 3, s * 1.6);
        ctx.globalAlpha = particleAlpha;
        ctx.fillStyle = typeof col === 'string' ? cachedShadeHex(col, -0.35) : '#64748b';
        ctx.fillRect(-s, -s * 0.65, s * 2, s * 1.3);
        ctx.fillStyle = col;
        ctx.fillRect(-s * 0.75, -s * 0.45, s * 1.5, s * 0.9);
        if (t > 0.35) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-s * 0.25, -s * 0.25, Math.max(1, s * 0.6), Math.max(1, s * 0.5));
        }
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'waterDrop') {
      const ang = Math.atan2(p.vy, p.vx);
      const r = Math.max(2, p.size * (0.55 + 0.45 * t));
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.globalAlpha = particleAlpha;
        // Dark aqua rim + teardrop silhouette
        ctx.fillStyle = typeof p.color === 'string' ? cachedShadeHex(p.color, -0.4) : '#0284c7';
        ctx.beginPath();
        ctx.moveTo(-r * 1.5, 0);
        ctx.quadraticCurveTo(0, -r * 1.05, r, 0);
        ctx.quadraticCurveTo(0, r * 1.05, -r * 1.5, 0);
        ctx.fill();
        // Bright translucent cyan body
        ctx.fillStyle = safeColor;
        ctx.beginPath();
        ctx.moveTo(-r * 1.1, 0);
        ctx.quadraticCurveTo(0, -r * 0.72, r * 0.72, 0);
        ctx.quadraticCurveTo(0, r * 0.72, -r * 1.1, 0);
        ctx.fill();
        // Curved koi-density white specular crescent
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, -Math.max(1, r * 0.42), Math.max(1.5, r * 0.55), Math.max(1, r * 0.26));
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'bubble') {
      const r = Math.max(2.5, p.size * (0.7 + 0.35 * (1 - t)));
      ctx.save();
      try {
        ctx.translate(x, y);
        const bubbleAlpha = particleAlpha * 0.85;
        // Translucent soap fill
        ctx.globalAlpha = bubbleAlpha * 0.2;
        ctx.fillStyle = safeColor;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        // Thin iridescent rim
        ctx.globalAlpha = bubbleAlpha;
        ctx.strokeStyle = safeColor;
        ctx.lineWidth = 1.15;
        ctx.stroke();
        // Upper-left specular window reflection + bottom-right rim catchlight
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(-r * 0.48), Math.round(-r * 0.48), Math.max(1.5, r * 0.36), Math.max(1.5, r * 0.3));
        ctx.fillStyle = '#f5d0fe';
        ctx.fillRect(Math.round(r * 0.25), Math.round(r * 0.28), 1.5, 1.5);
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'crystalShard') {
      const r = Math.max(2.5, p.size * (0.55 + 0.45 * t));
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = particleAlpha;
        // Shaded right facet
        ctx.fillStyle = typeof p.color === 'string' ? cachedShadeHex(p.color, -0.35) : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.25);
        ctx.lineTo(r * 0.72, 0);
        ctx.lineTo(0, r * 1.1);
        ctx.lineTo(-r * 0.72, 0);
        ctx.closePath();
        ctx.fill();
        // Lit left facet
        ctx.fillStyle = safeColor;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.05);
        ctx.lineTo(-r * 0.52, 0);
        ctx.lineTo(0, r * 0.85);
        ctx.lineTo(r * 0.12, 0);
        ctx.closePath();
        ctx.fill();
        // Razor specular ridge
        ctx.fillStyle = safeCoreColor;
        ctx.fillRect(-1, -Math.round(r * 0.65), 1.5, Math.max(2, r * 0.7));
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'starGlint') {
      const pulse = 0.75 + 0.25 * Math.sin(safeNowMs * 0.02 + p.seed);
      const r = Math.max(2.5, p.size * pulse * (0.45 + 0.55 * t));
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.rotate(p.rot * 0.35);
        // Soft halo disc
        ctx.globalAlpha = particleAlpha * 0.22;
        ctx.fillStyle = safeColor;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
        ctx.fill();
        // 4-point diamond star
        ctx.globalAlpha = particleAlpha;
        ctx.fillStyle = safeColor;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.35);
        ctx.lineTo(r * 0.3, -r * 0.3);
        ctx.lineTo(r * 1.35, 0);
        ctx.lineTo(r * 0.3, r * 0.3);
        ctx.lineTo(0, r * 1.35);
        ctx.lineTo(-r * 0.3, r * 0.3);
        ctx.lineTo(-r * 1.35, 0);
        ctx.lineTo(-r * 0.3, -r * 0.3);
        ctx.closePath();
        ctx.fill();
        // Bright white center cross
        ctx.fillStyle = safeCoreColor;
        ctx.fillRect(-r * 0.5, -0.75, r, 1.5);
        ctx.fillRect(-0.75, -r * 0.5, 1.5, r);
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'petal') {
      const flip = 0.45 + 0.55 * Math.abs(Math.cos(p.rot * 0.8 + p.seed));
      const r = Math.max(2.5, p.size * (0.65 + 0.35 * t));
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        ctx.scale(1, flip);
        ctx.globalAlpha = particleAlpha;
        // Notched sakura petal silhouette
        ctx.fillStyle = typeof p.color === 'string' ? cachedShadeHex(p.color, -0.25) : '#f472b6';
        ctx.fillRect(-r, -r * 0.55, r * 2, r * 1.1);
        ctx.fillStyle = safeColor;
        ctx.fillRect(-r * 0.82, -r * 0.42, r * 1.55, r * 0.84);
        ctx.fillStyle = '#fff1f2';
        ctx.fillRect(-r * 0.5, -r * 0.25, r * 0.75, r * 0.45);
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'pawPrint') {
      const s = Math.max(3, p.size * (0.6 + 0.4 * t));
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        const pawAlpha = particleAlpha * 0.92;
        // Soft halo behind paw
        ctx.globalAlpha = pawAlpha * 0.19;
        ctx.fillStyle = safeColor;
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.15, 0, Math.PI * 2);
        ctx.fill();
        // Main palm pad + 4 sculpted toe beans
        ctx.globalAlpha = pawAlpha;
        ctx.fillStyle = safeColor;
        ctx.beginPath();
        ctx.ellipse(0, s * 0.22, s * 0.46, s * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let j = 0; j < PAW_TOES.length; j++) {
          const [tx, ty] = PAW_TOES[j];
          ctx.beginPath();
          ctx.arc(tx * s, ty * s, s * 0.18, 0, Math.PI * 2);
          ctx.fill();
        }
        // Cream inner bean highlights
        ctx.fillStyle = safeCoreColor;
        ctx.fillRect(-s * 0.16, s * 0.1, s * 0.32, s * 0.18);
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'confettiRibbon') {
      const twist = Math.cos(safeNowMs * 0.015 + p.seed);
      const w = Math.max(3, p.size * 1.35);
      const h = Math.max(1.5, p.size * 0.55 * (0.3 + 0.7 * Math.abs(twist)));
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = particleAlpha;
        ctx.fillStyle =
          twist >= 0 ? safeColor : typeof p.color === 'string' ? cachedShadeHex(p.color, -0.28) : '#94a3b8';
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-w * 0.2, -h * 0.5, w * 0.28, Math.max(1, h * 0.45));
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'goldCoin') {
      const spinX = Math.max(0.25, Math.abs(Math.cos(safeNowMs * 0.014 + p.seed)));
      const r = Math.max(3, p.size * 0.75);
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.scale(spinX, 1);
        ctx.globalAlpha = particleAlpha;
        // Rim + bright gold face + inner shine
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.arc(0, 0, r + 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-r * 0.45, -r * 0.5, r * 0.4, r);
      } finally {
        ctx.restore();
      }
      continue;
    }

    if (p.kind === 'electricArc') {
      const len = Math.max(6, p.size * 1.9);
      const zig = Math.sin(safeNowMs * 0.06 + p.seed) * 4.5;
      ctx.save();
      try {
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = particleAlpha;
        ctx.strokeStyle = safeColor;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(-len * 0.12, zig);
        ctx.lineTo(len * 0.18, -zig * 0.85);
        ctx.lineTo(len * 0.5, 0);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } finally {
        ctx.restore();
      }
      continue;
    }
  }
  } finally {
    ctx.restore();
  }
}
