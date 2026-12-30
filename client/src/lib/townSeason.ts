export type TownSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export type SeasonTimePhase = 'day' | 'dusk' | 'sunset' | 'evening' | 'night';

export type LanternPoolAnchor = readonly [x: number, y: number, radius: number, alpha?: number];

export interface SeasonalParticleOptions {
  reducedMotion?: boolean;
  density?: number;
  seedOffset?: number;
}

export const TOWN_SEASONS: readonly {
  id: TownSeason;
  /** Deprecated raw emoji field kept empty for backwards-compatibility; render PixelUiIcon(iconId) instead. */
  emoji: string;
  iconId: TownSeason;
  label: string;
  shortLabel: string;
  desc: string;
}[] = [
  {
    id: 'spring',
    emoji: '',
    iconId: 'spring',
    label: '樱花春日',
    shortLabel: '春',
    desc: '粉樱漫舞 · 和煦微风',
  },
  {
    id: 'summer',
    emoji: '',
    iconId: 'summer',
    label: '仲夏萤火',
    shortLabel: '夏',
    desc: '蝉鸣暖阳 · 流萤点点',
  },
  {
    id: 'autumn',
    emoji: '',
    iconId: 'autumn',
    label: '枫叶金秋',
    shortLabel: '秋',
    desc: '红枫飒飒 · 暖金落晖',
  },
  {
    id: 'winter',
    emoji: '',
    iconId: 'winter',
    label: '初雪星夜',
    shortLabel: '冬',
    desc: '碎雪轻扬 · 冰晶微光',
  },
];

const SEASON_STORAGE_KEY = 'dongdong_town_season_v1';
const SEASON_ORDER: readonly TownSeason[] = ['spring', 'summer', 'autumn', 'winter'];

function isTownSeason(value: unknown): value is TownSeason {
  return value === 'spring' || value === 'summer' || value === 'autumn' || value === 'winter';
}

export function loadTownSeason(): TownSeason {
  if (typeof window === 'undefined') return 'spring';
  try {
    const raw = window.localStorage.getItem(SEASON_STORAGE_KEY);
    if (isTownSeason(raw)) return raw;
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return 'spring';
}

export function saveTownSeason(season: TownSeason): TownSeason {
  const next: TownSeason = isTownSeason(season) ? season : 'spring';
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SEASON_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors in restricted environments
    }
    try {
      window.dispatchEvent(new CustomEvent<TownSeason>('dongdong:season-changed', { detail: next }));
    } catch {
      // Ignore event dispatch errors
    }
  }
  return next;
}

export function cycleTownSeason(): TownSeason {
  const current = loadTownSeason();
  const idx = SEASON_ORDER.indexOf(current);
  const next = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
  return saveTownSeason(next);
}

export function getTownSeasonMeta(season: TownSeason) {
  for (let i = 0; i < TOWN_SEASONS.length; i++) {
    if (TOWN_SEASONS[i].id === season) return TOWN_SEASONS[i];
  }
  return TOWN_SEASONS[0];
}

// ============================================================================
// ZERO-ALLOCATION INTEGER-PIXEL SEASONAL LIGHTING & WEATHER PARTICLE PASSES
// ============================================================================

// Pre-allocated static tables (zero per-frame heap allocations)
const DUSK_SHAFT_DEFS: readonly (readonly [xFrac: number, width: number, drift: number, phase: number, alpha: number])[] = [
  [0.58, 18, 8, 0.3, 0.036],
  [0.72, 26, 10, 1.7, 0.044],
  [0.84, 22, 9, 3.1, 0.038],
  [0.95, 16, 7, 4.5, 0.032],
];

const DAY_SHAFT_DEFS: readonly (readonly [xFrac: number, width: number, drift: number, phase: number, alpha: number])[] = [
  [0.64, 20, 7, 0.5, 0.024],
  [0.80, 26, 9, 2.1, 0.028],
  [0.93, 16, 6, 3.8, 0.022],
];

const NIGHT_SHAFT_DEFS: readonly (readonly [xFrac: number, width: number, drift: number, phase: number, alpha: number])[] = [
  [0.70, 20, 6, 0.8, 0.022],
  [0.88, 24, 7, 2.9, 0.026],
];

const DUSK_RIM_PALETTES: Readonly<Record<TownSeason, readonly [string, string, string, string]>> = {
  spring: ['#f472b6', '#fb923c', '#fbbf24', '#fde68a'],
  summer: ['#ea580c', '#f59e0b', '#fbbf24', '#fef08a'],
  autumn: ['#c2410c', '#ea580c', '#f59e0b', '#fde047'],
  winter: ['#c084fc', '#f472b6', '#fdba74', '#fef3c7'],
};

const DAY_SHAFT_COLORS: Readonly<Record<TownSeason, string>> = {
  spring: '#fffbeb',
  summer: '#fef9c3',
  autumn: '#fef3c7',
  winter: '#f0f9ff',
};

const MAPLE_DARK_COLORS = ['#dc2626', '#ea580c', '#d97706'] as const;
const MAPLE_LIGHT_COLORS = ['#f87171', '#fb923c', '#fbbf24'] as const;

/** Fast deterministic integer hash in [0, 1) with zero allocation. */
function seasonHash(index: number, salt: number): number {
  let n = Math.imul(index | 0, 374761393) + Math.imul(salt | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function isDuskPhase(phase: SeasonTimePhase): boolean {
  return phase === 'dusk' || phase === 'sunset';
}

function isNightPhase(phase: SeasonTimePhase): boolean {
  return phase === 'evening' || phase === 'night';
}

/** Pure integer stepped-pixel solid disc using 2px vertical steps (zero ctx.arc, zero allocation). */
function fillSteppedDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  step: number
): void {
  const r = radius | 0;
  if (r <= 0) return;
  const r2 = r * r;
  const s = step > 1 ? 2 : 1;
  for (let dy = -r; dy <= r; dy += s) {
    const span = Math.sqrt(Math.max(0, r2 - dy * dy)) | 0;
    if (span <= 0) continue;
    ctx.fillRect((cx - span) | 0, (cy + dy) | 0, (span * 2) | 0, s);
  }
}

/**
 * Draws a crisp stepped-pixel concentric warm gold lantern light pool with a subtle
 * checkerboard pixel-dithered outer skirt.
 * Strictly zero ctx.shadowBlur, zero createRadialGradient, zero ctx.arc, zero per-frame allocations.
 */
export function drawPixelLanternPool(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  now: number,
  phaseOffset = 0
): void {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(radius) ||
    !Number.isFinite(alpha) ||
    !Number.isFinite(now) ||
    !Number.isFinite(phaseOffset)
  ) {
    return;
  }
  const r = radius | 0;
  if (r < 3 || alpha <= 0.002) return;

  const cx = Math.round(x) | 0;
  const cy = Math.round(y) | 0;
  const breath = 0.88 + 0.12 * Math.sin(now * 0.0036 + phaseOffset);
  const a = Math.max(0, Math.min(1, alpha * breath));
  if (a <= 0.002) return;

  const prevAlpha = ctx.globalAlpha;
  const prevFill = ctx.fillStyle;

  // Ring 1: Outer warm amber stepped disc + checkerboard pixel-dithered fringe
  const rInnerOuter = Math.max(2, (r * 0.76) | 0);
  const r2 = r * r;
  const rInner2 = rInnerOuter * rInnerOuter;
  ctx.fillStyle = '#f59e0b';
  ctx.globalAlpha = prevAlpha * a * 0.24;
  for (let dy = -r; dy <= r; dy += 2) {
    const dy2 = dy * dy;
    const spanOuter = Math.sqrt(Math.max(0, r2 - dy2)) | 0;
    if (spanOuter <= 0) continue;
    const spanInner = dy2 < rInner2 ? (Math.sqrt(rInner2 - dy2) | 0) : 0;
    const py = (cy + dy) | 0;
    if (spanInner > 0) {
      ctx.fillRect((cx - spanInner) | 0, py, (spanInner * 2) | 0, 2);
    }
    // Crisp 2x2 checkerboard warm-gold pixel dither along the outer falloff rim
    const rowParity = (dy >> 1) & 1;
    const startDx = (spanInner & ~1);
    for (let dx = startDx; dx < spanOuter; dx += 2) {
      if ((((dx >> 1) + rowParity) & 1) === 0) {
        ctx.fillRect((cx + dx) | 0, py, 2, 2);
        ctx.fillRect((cx - dx - 2) | 0, py, 2, 2);
      }
    }
  }

  // Ring 2: Mid golden-amber stepped disc
  const rMid = Math.max(2, (r * 0.56) | 0);
  ctx.fillStyle = '#fbbf24';
  ctx.globalAlpha = prevAlpha * a * 0.36;
  fillSteppedDisc(ctx, cx, cy, rMid, rMid > 8 ? 2 : 1);

  // Ring 3: Inner warm lantern gold core
  const rCore = Math.max(2, (r * 0.28) | 0);
  ctx.fillStyle = '#fef08a';
  ctx.globalAlpha = prevAlpha * a * 0.58;
  fillSteppedDisc(ctx, cx, cy, rCore, 1);

  // Specular 2x2 hot cream pinpoint
  ctx.fillStyle = '#fffbeb';
  ctx.globalAlpha = prevAlpha * a * 0.78;
  ctx.fillRect((cx - 1) | 0, (cy - 1) | 0, 2, 2);

  ctx.globalAlpha = prevAlpha;
  ctx.fillStyle = prevFill;
}

/**
 * Renders a static list of outdoor lantern glow pools with time-of-day scaling.
 * Fast no-op during daytime; warm cozy intensity at dusk/sunset and full evening/night glow.
 */
export function drawEveningLanternPools(
  ctx: CanvasRenderingContext2D,
  anchors: readonly LanternPoolAnchor[],
  timePhase: SeasonTimePhase,
  now: number,
  reducedMotion = false
): void {
  if (timePhase === 'day' || anchors.length === 0) return;
  const phaseScale = isDuskPhase(timePhase) ? 0.68 : 1.0;
  const animNow = reducedMotion ? 0 : now;
  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i];
    const baseAlpha = anchor[3] !== undefined ? anchor[3] : 0.30;
    drawPixelLanternPool(ctx, anchor[0], anchor[1], anchor[2], baseAlpha * phaseScale, animNow, i * 1.37);
  }
}

/**
 * Draws crisp, subtle integer-pixel horizon warmth bands and slanted light shafts
 * for golden-hour dusk/sunset (plus ultra-light daylight shafts / cool moonlit sky rim).
 * Never obscures foreground characters and never draws dark/black dot stippling.
 */
export function drawGoldenHourRimPass(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  season: TownSeason,
  timePhase: SeasonTimePhase,
  now: number,
  reducedMotion = false
): void {
  const w = width | 0;
  const h = height | 0;
  if (w <= 0 || h <= 0) return;

  const prevAlpha = ctx.globalAlpha;
  const prevFill = ctx.fillStyle;
  const safeNow = Number.isFinite(now) ? now : 0;
  const tSec = reducedMotion ? 0 : safeNow * 0.001;
  const safeSeason: TownSeason = Object.prototype.hasOwnProperty.call(DUSK_RIM_PALETTES, season)
    ? season
    : 'spring';

  if (isDuskPhase(timePhase)) {
    const pal = DUSK_RIM_PALETTES[safeSeason];
    const y0 = (h * 0.22) | 0;
    const bandH = Math.max(8, (h * 0.055) | 0);

    // 3 thin integer-pixel sky-edge warm amber bands above the terrain horizon
    ctx.fillStyle = pal[0];
    ctx.globalAlpha = prevAlpha * 0.032;
    ctx.fillRect(0, y0, w, bandH);

    ctx.fillStyle = pal[1];
    ctx.globalAlpha = prevAlpha * 0.050;
    ctx.fillRect(0, (y0 + bandH) | 0, w, bandH);

    ctx.fillStyle = pal[2];
    ctx.globalAlpha = prevAlpha * 0.044;
    ctx.fillRect(0, (y0 + bandH * 2) | 0, w, bandH);

    // Sparse golden horizon pixel-dither shimmer edge (light gold pixels only)
    const yEdge = (y0 + bandH * 3) | 0;
    ctx.fillStyle = pal[3];
    ctx.globalAlpha = prevAlpha * 0.042;
    for (let x = 0; x < w; x += 4) {
      ctx.fillRect(x, yEdge, 2, 2);
    }

    // 4 subtle slanted integer-pixel golden-hour light shafts descending from upper-right
    const maxShaftY = (h * 0.52) | 0;
    for (let b = 0; b < DUSK_SHAFT_DEFS.length; b++) {
      const def = DUSK_SHAFT_DEFS[b];
      const baseX = (w * def[0]) | 0;
      const shaftW = def[1];
      const driftX = Math.sin(tSec * 0.35 + def[3]) * def[2];
      const pulse = 0.88 + 0.12 * Math.sin(tSec * 0.55 + def[3]);

      for (let y = 0; y < maxShaftY; y += 4) {
        const progress = y / maxShaftY;
        const fade = 1 - progress;
        const a = def[4] * pulse * fade;
        if (a < 0.008) continue;
        const sx = (baseX + driftX - y * 0.64) | 0;
        const sw = Math.max(4, (shaftW * (0.76 + progress * 0.44)) | 0);
        ctx.fillStyle = progress < 0.42 ? pal[3] : pal[2];
        ctx.globalAlpha = prevAlpha * a;
        ctx.fillRect(sx, y, sw, 4);
      }
    }
  } else if (isNightPhase(timePhase)) {
    // Crisp subtle moonlit horizon rim & quiet diagonal moonbeams in upper sky
    const yRim = (h * 0.25) | 0;
    ctx.fillStyle = '#93c5fd';
    ctx.globalAlpha = prevAlpha * 0.022;
    ctx.fillRect(0, yRim, w, 6);
    ctx.fillStyle = '#bfdbfe';
    ctx.globalAlpha = prevAlpha * 0.016;
    ctx.fillRect(0, (yRim + 6) | 0, w, 4);

    const maxShaftY = (h * 0.44) | 0;
    for (let b = 0; b < NIGHT_SHAFT_DEFS.length; b++) {
      const def = NIGHT_SHAFT_DEFS[b];
      const baseX = (w * def[0]) | 0;
      const driftX = Math.sin(tSec * 0.25 + def[3]) * def[2];
      for (let y = 0; y < maxShaftY; y += 4) {
        const progress = y / maxShaftY;
        const a = def[4] * (1 - progress);
        if (a < 0.007) continue;
        const sx = (baseX + driftX - y * 0.58) | 0;
        const sw = Math.max(4, (def[1] * (0.8 + progress * 0.35)) | 0);
        ctx.fillStyle = '#e0f2fe';
        ctx.globalAlpha = prevAlpha * a;
        ctx.fillRect(sx, y, sw, 4);
      }
    }
  } else {
    // Daylight: whisper-subtle diagonal upper-sky sun shafts
    const shaftCol = DAY_SHAFT_COLORS[safeSeason];
    const maxShaftY = (h * 0.44) | 0;
    ctx.fillStyle = shaftCol;
    for (let b = 0; b < DAY_SHAFT_DEFS.length; b++) {
      const def = DAY_SHAFT_DEFS[b];
      const baseX = (w * def[0]) | 0;
      const driftX = Math.sin(tSec * 0.32 + def[3]) * def[2];
      const pulse = 0.90 + 0.10 * Math.sin(tSec * 0.48 + def[3]);
      for (let y = 0; y < maxShaftY; y += 4) {
        const progress = y / maxShaftY;
        const a = def[4] * pulse * (1 - progress);
        if (a < 0.007) continue;
        const sx = (baseX + driftX - y * 0.62) | 0;
        const sw = Math.max(4, (def[1] * (0.78 + progress * 0.40)) | 0);
        ctx.globalAlpha = prevAlpha * a;
        ctx.fillRect(sx, y, sw, 4);
      }
    }
  }

  ctx.globalAlpha = prevAlpha;
  ctx.fillStyle = prevFill;
}

/**
 * Draws distinct, layered, pure integer-pixel seasonal weather particles with zero allocations:
 *  - Spring: tumbling 2-tone sakura petals (#fbcfe8 / #f472b6) with gentle sine drift
 *  - Summer: dusk/night fireflies (#fef08a core + stepped pixel halo blink) + daytime sun-motes
 *  - Autumn: drifting crimson/amber maple leaves (3x2 / 2x3 rotated pixel silhouettes)
 *  - Winter: layered crisp pixel snowflakes (foreground 2x2 + background 1x1 parallax drift)
 */
export function drawSeasonalWeatherParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  season: TownSeason,
  timePhase: SeasonTimePhase,
  now: number,
  opts?: SeasonalParticleOptions
): void {
  const w = width | 0;
  const h = height | 0;
  if (w <= 0 || h <= 0) return;

  const reduced = Boolean(opts?.reducedMotion);
  const rawDensity = opts?.density;
  const safeDensity =
    typeof rawDensity === 'number' && Number.isFinite(rawDensity) ? rawDensity : 1.0;
  const density = Math.max(0.25, Math.min(2.0, safeDensity)) * (reduced ? 0.55 : 1.0);
  const seed = (opts?.seedOffset ?? 0) | 0;
  const safeNow = Number.isFinite(now) ? now : 0;
  const t = reduced ? 1200 : safeNow;
  const tSec = t * 0.001;

  const prevAlpha = ctx.globalAlpha;
  const prevFill = ctx.fillStyle;

  if (season === 'spring') {
    // Background distant 2x1 petals + foreground tumbling 2-tone sakura petals
    const bgCount = Math.max(4, (10 * density) | 0);
    const fgCount = Math.max(5, (12 * density) | 0);

    ctx.globalAlpha = prevAlpha * 0.62;
    for (let i = 0; i < bgCount; i++) {
      const idx = i + seed;
      const h1 = seasonHash(idx, 103);
      const h2 = seasonHash(idx, 211);
      const h3 = seasonHash(idx, 307);
      const rawX = h1 * w + t * (0.011 + h3 * 0.006) + Math.sin(tSec * 1.1 + idx * 1.4) * 10;
      const px = (((rawX % w) + w) % w) | 0;
      const rawY = h2 * h + t * (0.010 + h3 * 0.005);
      const py = (((rawY % h) + h) % h) | 0;
      ctx.fillStyle = (i & 1) === 0 ? '#fbcfe8' : '#f9a8d4';
      ctx.fillRect(px, py, 2, 1);
    }

    ctx.globalAlpha = prevAlpha * 0.90;
    for (let i = 0; i < fgCount; i++) {
      const idx = i + 50 + seed;
      const h1 = seasonHash(idx, 131);
      const h2 = seasonHash(idx, 241);
      const h3 = seasonHash(idx, 353);
      const rawX = h1 * w + t * (0.018 + h3 * 0.011) + Math.sin(tSec * 1.45 + idx * 1.7) * 16;
      const px = (((rawX % w) + w) % w) | 0;
      const rawY = h2 * h + t * (0.014 + h3 * 0.008);
      const py = (((rawY % h) + h) % h) | 0;
      const tumble = ((tSec * (2.2 + h3 * 1.2) + idx) | 0) & 3;

      if (tumble === 0) {
        // Horizontal 3x2 cupped petal
        ctx.fillStyle = '#fbcfe8';
        ctx.fillRect(px, py, 3, 1);
        ctx.fillStyle = '#f472b6';
        ctx.fillRect((px + 1) | 0, (py + 1) | 0, 2, 1);
      } else if (tumble === 1) {
        // Diagonal tumbling 2x2 petal with highlight tip
        ctx.fillStyle = '#fff1f2';
        ctx.fillRect(px, py, 1, 1);
        ctx.fillStyle = '#fbcfe8';
        ctx.fillRect((px + 1) | 0, py, 1, 1);
        ctx.fillStyle = '#f472b6';
        ctx.fillRect((px + 1) | 0, (py + 1) | 0, 1, 1);
      } else if (tumble === 2) {
        // Vertical 2x3 tumbling petal
        ctx.fillStyle = '#fbcfe8';
        ctx.fillRect(px, py, 1, 2);
        ctx.fillStyle = '#f472b6';
        ctx.fillRect((px + 1) | 0, (py + 1) | 0, 1, 2);
      } else {
        // Flipped 3x2 flutter
        ctx.fillStyle = '#f472b6';
        ctx.fillRect(px, py, 2, 1);
        ctx.fillStyle = '#fbcfe8';
        ctx.fillRect((px + 1) | 0, (py + 1) | 0, 2, 1);
      }
    }
  } else if (season === 'summer') {
    const duskOrNight = isDuskPhase(timePhase) || isNightPhase(timePhase);
    if (duskOrNight) {
      // Warm dusk/night fireflies: #fef08a core + stepped pixel halo blink
      const ffCount = Math.max(6, (16 * density) | 0);
      const minY = (h * 0.28) | 0;
      const spanY = Math.max(20, (h * 0.62) | 0);
      const baseStrength = isNightPhase(timePhase) ? 1.0 : 0.78;

      for (let i = 0; i < ffCount; i++) {
        const idx = i + 100 + seed;
        const h1 = seasonHash(idx, 151);
        const h2 = seasonHash(idx, 263);
        const h3 = seasonHash(idx, 389);
        const fx = (24 + h1 * (w - 48) + Math.sin(tSec * (0.65 + h3 * 0.55) + idx * 1.9) * 24) | 0;
        const fy = (minY + h2 * spanY + Math.cos(tSec * (0.85 + h3 * 0.45) + idx * 1.3) * 12) | 0;
        const blinkRaw = Math.sin(tSec * (2.4 + h3 * 1.8) + idx * 2.3);
        const blink = 0.22 + 0.78 * Math.max(0, blinkRaw);

        // Stepped pixel cross halo when glowing bright
        if (blink > 0.45) {
          ctx.fillStyle = (i & 2) === 0 ? '#fde047' : '#bef264';
          ctx.globalAlpha = prevAlpha * blink * 0.26 * baseStrength;
          ctx.fillRect((fx - 1) | 0, (fy - 2) | 0, 4, 6);
          ctx.fillRect((fx - 2) | 0, (fy - 1) | 0, 6, 4);
        }

        // Crisp 2x2 warm yellow core
        ctx.fillStyle = '#fef08a';
        ctx.globalAlpha = prevAlpha * blink * 0.92 * baseStrength;
        ctx.fillRect(fx, fy, 2, 2);

        // White-hot pinpoint at peak pulse
        if (blink > 0.78) {
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = prevAlpha * 0.92 * baseStrength;
          ctx.fillRect(fx, fy, 1, 1);
        }
      }
    } else {
      // Daytime subtle rising golden sun-motes
      const moteCount = Math.max(5, (14 * density) | 0);
      for (let i = 0; i < moteCount; i++) {
        const idx = i + 140 + seed;
        const h1 = seasonHash(idx, 157);
        const h2 = seasonHash(idx, 271);
        const h3 = seasonHash(idx, 401);
        const rawX = h1 * w + Math.sin(tSec * (0.55 + h3 * 0.35) + idx * 1.6) * 14;
        const mx = (((rawX % w) + w) % w) | 0;
        const rawY = h2 * h - t * (0.005 + h3 * 0.004);
        const my = (((rawY % h) + h) % h) | 0;
        const shimmer = 0.30 + 0.48 * (0.5 + 0.5 * Math.sin(tSec * (1.8 + h3 * 1.2) + idx * 2.1));
        ctx.fillStyle = (i & 1) === 0 ? '#fef9c3' : '#fde68a';
        ctx.globalAlpha = prevAlpha * shimmer;
        ctx.fillRect(mx, my, (i % 3 === 0) ? 2 : 1, 1);
      }
    }
  } else if (season === 'autumn') {
    // Drifting crimson/amber maple leaves (3x2 / 2x3 rotated integer-pixel silhouettes)
    const leafCount = Math.max(6, (15 * density) | 0);
    for (let i = 0; i < leafCount; i++) {
      const idx = i + 200 + seed;
      const h1 = seasonHash(idx, 173);
      const h2 = seasonHash(idx, 283);
      const h3 = seasonHash(idx, 419);
      const gust = Math.sin(tSec * (1.1 + h3 * 0.5) + idx * 1.5) * 18;
      const rawX = h1 * w + t * (0.022 + h3 * 0.012) + gust;
      const lx = (((rawX % w) + w) % w) | 0;
      const rawY = h2 * h + t * (0.014 + h3 * 0.009);
      const ly = (((rawY % h) + h) % h) | 0;
      const rot = ((tSec * (2.0 + h3 * 1.4) + idx) | 0) & 3;
      const colIdx = i % 3;
      const darkCol = MAPLE_DARK_COLORS[colIdx];
      const lightCol = MAPLE_LIGHT_COLORS[colIdx];

      ctx.globalAlpha = prevAlpha * (i < 4 ? 0.68 : 0.92);
      if (rot === 0) {
        // 3x2 horizontal silhouette with notched leaf crown
        ctx.fillStyle = darkCol;
        ctx.fillRect(lx, ly, 3, 2);
        ctx.fillStyle = lightCol;
        ctx.fillRect((lx + 1) | 0, ly, 2, 1);
      } else if (rot === 1) {
        // 2x3 tilted silhouette
        ctx.fillStyle = darkCol;
        ctx.fillRect(lx, ly, 2, 3);
        ctx.fillStyle = lightCol;
        ctx.fillRect(lx, ly, 1, 2);
      } else if (rot === 2) {
        // 3x2 inverted flutter with bright bottom lobe
        ctx.fillStyle = darkCol;
        ctx.fillRect(lx, ly, 3, 2);
        ctx.fillStyle = lightCol;
        ctx.fillRect(lx, (ly + 1) | 0, 2, 1);
      } else {
        // 2x3 opposite tilt with crisp notched top pixel
        ctx.fillStyle = darkCol;
        ctx.fillRect(lx, ly, 2, 3);
        ctx.fillStyle = lightCol;
        ctx.fillRect((lx + 1) | 0, (ly + 1) | 0, 1, 2);
      }
    }
  } else {
    // Winter: layered crisp pixel snowflakes (background 1x1 + foreground 2x2 parallax drift)
    const bgSnow = Math.max(8, (20 * density) | 0);
    const fgSnow = Math.max(6, (14 * density) | 0);

    // Background distant 1x1 parallax layer
    ctx.globalAlpha = prevAlpha * 0.58;
    for (let i = 0; i < bgSnow; i++) {
      const idx = i + 300 + seed;
      const h1 = seasonHash(idx, 191);
      const h2 = seasonHash(idx, 313);
      const h3 = seasonHash(idx, 443);
      const rawX = h1 * w - t * (0.006 + h3 * 0.004) + Math.sin(tSec * 0.85 + idx) * 6;
      const sx = (((rawX % w) + w) % w) | 0;
      const rawY = h2 * h + t * (0.011 + h3 * 0.005);
      const sy = (((rawY % h) + h) % h) | 0;
      ctx.fillStyle = (i & 1) === 0 ? '#bae6fd' : '#e0f2fe';
      ctx.fillRect(sx, sy, 1, 1);
    }

    // Foreground crisp 2x2 parallax layer (with occasional 3x3 cross crystal sparkle)
    ctx.globalAlpha = prevAlpha * 0.90;
    for (let i = 0; i < fgSnow; i++) {
      const idx = i + 360 + seed;
      const h1 = seasonHash(idx, 197);
      const h2 = seasonHash(idx, 331);
      const h3 = seasonHash(idx, 461);
      const rawX = h1 * w - t * (0.013 + h3 * 0.008) + Math.sin(tSec * 1.2 + idx * 1.3) * 10;
      const sx = (((rawX % w) + w) % w) | 0;
      const rawY = h2 * h + t * (0.019 + h3 * 0.009);
      const sy = (((rawY % h) + h) % h) | 0;
      if (i % 6 === 0) {
        // Crisp 3x3 pixel snowflake cross
        ctx.fillStyle = '#ffffff';
        ctx.fillRect((sx - 1) | 0, sy, 3, 1);
        ctx.fillRect(sx, (sy - 1) | 0, 1, 3);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(sx, sy, 1, 1);
      } else {
        ctx.fillStyle = (i & 1) === 0 ? '#ffffff' : '#f0f9ff';
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  }

  ctx.globalAlpha = prevAlpha;
  ctx.fillStyle = prevFill;
}

/**
 * Combined zero-allocation seasonal atmosphere pass:
 * golden-hour / twilight horizon rim warmth + crisp layered seasonal weather particles.
 */
export function drawSeasonalAtmospherePass(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  season: TownSeason,
  timePhase: SeasonTimePhase,
  now: number,
  reducedMotion = false
): void {
  drawGoldenHourRimPass(ctx, width, height, season, timePhase, now, reducedMotion);
  drawSeasonalWeatherParticles(ctx, width, height, season, timePhase, now, { reducedMotion });
}
