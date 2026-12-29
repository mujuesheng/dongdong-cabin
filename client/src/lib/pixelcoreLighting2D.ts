/**
 * pixelcoreLighting2D.ts — Pixelcore-Craft 2D Pixel Lighting, Volumetric Shafts & Atmosphere Engine
 *
 * Translates the core aesthetic laws from `xikhar/pixelcore` (`SKILL.md`, `references/light.md`,
 * `references/style.md`) into a zero-blur, zero-strokeRect, integer-snapped Canvas 2D post-pass
 * safe for desktop, tablet, mobile, and offline Android WebView:
 *
 *  1. Cool-Indigo / Plum Atmospheric Shade ("darkness with pools, not murk")
 *  2. Flat-Topped Stepped Practical Light Pools (4-tier crisp pixel bands + seam stipple, zero circular ring artifacts)
 *  3. Diagonal Volumetric Window / Skylight / Beacon Shafts + Perspective Floor Landing Patches + 2px Drifting Motes
 *  4. Shared-Ink Crevice & Wall-Floor Contact Occlusion (`#0d0b18`, grounding architecture & props)
 *  5. Polished Floor / Wet-Stone Specular Bounce Streaks
 *  6. Asymmetric Broken Corner Framing Silhouettes (<= 7% frame edge, zero interactive overlap)
 */

export interface PixelcoreLightPool {
  /** Center X in logical canvas coordinates */
  x: number;
  /** Center Y in logical canvas coordinates */
  y: number;
  /** Horizontal radius in logical pixels */
  radius: number;
  /** RGB tuple string e.g. '255, 188, 92' */
  rgb: string;
  /** Peak intensity (0.06 – 0.45 recommended) */
  intensity: number;
  /** Vertical-to-horizontal ellipse aspect ratio (1.0 = circular wall glow, 0.34 = perspective floor pool) */
  aspect?: number;
  /** Flicker amplitude (0 = steady, 0.08 = candle/fire, 0.22 = failing fluorescent) */
  flicker?: number;
  /** Unique phase seed so multiple lamps don't pulse in lockstep */
  seed?: number;
  /** Render crisp 2px pixel-art seam stipple along outer transition band */
  ditherRim?: boolean;
}

export interface PixelcoreVolumetricShaft {
  /** Top-left X of aperture (window / skylight / lantern slit) */
  x: number;
  /** Top Y of aperture */
  y: number;
  /** Width of aperture */
  width: number;
  /** Horizontal slant shift from top to bottom (positive = leans right, negative = leans left) */
  slantX: number;
  /** Vertical drop height from aperture to floor landing */
  height: number;
  /** RGB tuple string e.g. '148, 206, 255' or '255, 224, 152' */
  rgb: string;
  /** Base opacity (0.05 – 0.22 recommended) */
  alpha: number;
  /** Draw perspective elliptical light landing patch on floor at (x + slantX + width/2, y + height) */
  floorLanding?: boolean;
  /** Number of 2px drifting emissive dust motes floating strictly inside the shaft (default 6) */
  motes?: number;
  /** Unique seed */
  seed?: number;
}

export interface PixelcoreCreviceSeam {
  /** Horizontal wall-floor seam Y (or ceiling beam Y) */
  y: number;
  /** Start X (default 0) */
  x0?: number;
  /** End X (default canvas width) */
  x1?: number;
  /** Thickness in logical pixels (2–5) */
  thickness?: number;
  /** Opacity (0.18–0.48) */
  alpha?: number;
  /** Seam color RGB (default shared ink '13, 11, 24') */
  rgb?: string;
}

export interface PixelcoreSpecularStreak {
  x: number;
  y: number;
  width: number;
  height: number;
  rgb: string;
  alpha: number;
  seed?: number;
}

export type PixelcoreCornerFraming =
  | 'none'
  | 'timber_eaves'
  | 'gothic_iron'
  | 'foliage_boughs'
  | 'maple_twigs'
  | 'ship_rigging'
  | 'carriage_pillars';

export interface PixelcoreLightingPreset {
  /** Unified cool-shadow fill tint (RGB tuple, e.g. '12, 14, 34') */
  ambientRgb?: string;
  /** Overall shade depth (0.0 = bright day, 0.14 = dusk/cozy interior, 0.28 = eerie night) */
  ambientAlpha?: number;
  /** Stepped horizontal depth vignette at top/bottom edges (0 = off, 0.18 = crisp cinematic frame) */
  edgeVignetteAlpha?: number;
  /** Shared-ink vignette RGB (default '10, 9, 22') */
  edgeVignetteRgb?: string;
  /** Practical flat-topped stepped light pools */
  pools?: PixelcoreLightPool[];
  /** Diagonal volumetric window / skylight / lamp shafts */
  shafts?: PixelcoreVolumetricShaft[];
  /** Wall-floor / ceiling crevice contact occlusion seams */
  crevices?: PixelcoreCreviceSeam[];
  /** Polished wood / wet stone / aquarium floor specular bounce streaks */
  speculars?: PixelcoreSpecularStreak[];
  /** Subtle asymmetric corner framing silhouette (<= 7% frame corners) */
  framing?: PixelcoreCornerFraming;
  /** Optional framing silhouette color (default '#0d0b18') */
  framingColor?: string;
  /** Optional warm/cool final palette glaze RGB + alpha (keeps darks cool & lights warm) */
  gradeRgb?: string;
  gradeAlpha?: number;
}

function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Cached reactive `prefers-reduced-motion: reduce` check (SSR/Node-safe)
let reducedMotionCached: boolean | null = null;
let reducedMotionMql: MediaQueryList | null = null;
let reducedMotionListener: ((e: MediaQueryListEvent) => void) | null = null;

/**
 * Returns true when the OS/browser requests reduced motion (`prefers-reduced-motion: reduce`).
 * Used to calm decorative candle/fluorescent flicker, drifting motes, and specular shimmer.
 */
export function isPixelcoreReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  if (reducedMotionCached !== null) {
    return reducedMotionCached;
  }
  try {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionCached = Boolean(mql.matches);
    reducedMotionMql = mql;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionCached = Boolean(e.matches);
    };
    reducedMotionListener = onChange;
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(onChange);
    }
    return reducedMotionCached;
  } catch {
    return false;
  }
}

// Bounded 64-slot offscreen sprite cache for unit-intensity Pixelcore light pools:
// replaces 4 ellipses + 20 dither rects per pool per frame with 1 fast drawImage modulated by globalAlpha!
const lightPoolSpriteCache = new Map<string, HTMLCanvasElement>();
const MAX_LIGHT_POOL_SPRITES = 64;

/**
 * Releases cached offscreen light-pool canvases and detaches the reduced-motion media listener.
 */
export function disposePixelcoreLightingResources(): void {
  for (const canvas of lightPoolSpriteCache.values()) {
    canvas.width = 0;
    canvas.height = 0;
  }
  lightPoolSpriteCache.clear();
  if (reducedMotionMql && reducedMotionListener) {
    try {
      if (typeof reducedMotionMql.removeEventListener === 'function') {
        reducedMotionMql.removeEventListener('change', reducedMotionListener);
      } else if (typeof reducedMotionMql.removeListener === 'function') {
        reducedMotionMql.removeListener(reducedMotionListener);
      }
    } catch {
      // Ignore cleanup errors
    }
  }
  reducedMotionMql = null;
  reducedMotionListener = null;
  reducedMotionCached = null;
}

function getOrBuildLightPoolSprite(
  r: number,
  aspect: number,
  rgb: string,
  ditherRim: boolean,
  seedBucket: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const aspectKey = Math.round(aspect * 50);
  const key = `${r}|${aspectKey}|${rgb}|${ditherRim ? 1 : 0}|${seedBucket}`;
  const hit = lightPoolSpriteCache.get(key);
  if (hit) {
    lightPoolSpriteCache.delete(key);
    lightPoolSpriteCache.set(key, hit);
    return hit;
  }

  if (lightPoolSpriteCache.size >= MAX_LIGHT_POOL_SPRITES) {
    const oldest = lightPoolSpriteCache.keys().next().value;
    if (oldest !== undefined) {
      const evicted = lightPoolSpriteCache.get(oldest);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
      lightPoolSpriteCache.delete(oldest);
    }
  }

  const rxMax = Math.min(576, Math.max(4, Math.ceil(r * 1.12)) + 4);
  const ryMax = Math.min(576, Math.max(4, Math.ceil(r * aspect * 1.12)) + 4);
  const cw = rxMax * 2;
  const ch = ryMax * 2;
  const off = document.createElement('canvas');
  off.width = cw;
  off.height = ch;
  const c = off.getContext('2d');
  if (!c) {
    off.width = 0;
    off.height = 0;
    return null;
  }
  c.imageSmoothingEnabled = false;
  c.globalCompositeOperation = 'lighter';

  const tiers: readonly [number, number][] = [
    [1.0, 0.22],
    [0.78, 0.28],
    [0.56, 0.34],
    [0.36, 0.26],
  ];
  for (const [scale, a] of tiers) {
    const rx = Math.max(2, Math.round(r * scale));
    const ry = Math.max(2, Math.round(r * scale * aspect));
    c.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
    c.beginPath();
    c.ellipse(rxMax, ryMax, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  }

  if (ditherRim && r >= 26) {
    const dots = Math.min(20, Math.max(8, Math.floor(r * 0.24)));
    c.fillStyle = `rgba(${rgb}, 0.36)`;
    for (let i = 0; i < dots; i++) {
      const ang = (i / dots) * Math.PI * 2 + (seedBucket * 0.125);
      const radJitter = 0.84 + hash01(i * 19 + seedBucket * 7) * 0.2;
      const dx = Math.round((rxMax + Math.cos(ang) * r * radJitter) / 2) * 2;
      const dy = Math.round((ryMax + Math.sin(ang) * r * aspect * radJitter) / 2) * 2;
      c.fillRect(dx, dy, 2, 2);
    }
  }

  lightPoolSpriteCache.set(key, off);
  return off;
}

/**
 * Draw a Pixelcore flat-topped stepped elliptical light pool with zero blur and zero harsh ring edges.
 * Uses 4 stepped plateau bands (inner 44% flat bright plateau -> 68% -> 86% -> 100%) plus optional
 * 2px Bayer-inspired rim stipple dots cached into a unit-intensity offscreen sprite for 60fps performance.
 */
export function drawPixelcoreLightPool(
  ctx: CanvasRenderingContext2D,
  pool: PixelcoreLightPool,
  timeSec: number
): void {
  if (
    !Number.isFinite(pool.x) ||
    !Number.isFinite(pool.y) ||
    !Number.isFinite(pool.radius) ||
    !Number.isFinite(pool.intensity) ||
    pool.intensity <= 0
  ) {
    return;
  }
  const safeTimeSec = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  const rawAspect = pool.aspect ?? 0.68;
  const aspect = Math.min(4.0, Math.max(0.1, Number.isFinite(rawAspect) ? rawAspect : 0.68));
  const rawSeed = pool.seed ?? pool.x * 0.13 + pool.y * 0.29;
  const seed = Number.isFinite(rawSeed) ? rawSeed : 0;
  const flickerAmp =
    typeof pool.flicker === 'number' && Number.isFinite(pool.flicker) && pool.flicker > 0
      ? pool.flicker
      : 0;
  const reducedMotion = isPixelcoreReducedMotion();
  let flick = 1;
  if (!reducedMotion && flickerAmp > 0) {
    const wave =
      Math.sin(safeTimeSec * 6.7 + seed * 3.1) * 0.55 +
      Math.sin(safeTimeSec * 14.3 + seed * 7.7) * 0.3 +
      Math.cos(safeTimeSec * 2.3 + seed) * 0.15;
    flick = Math.max(0.45, 1 + wave * flickerAmp);
  }

  const baseAlpha = Math.min(0.65, Math.max(0.01, pool.intensity * flick));
  const cx = Math.round(pool.x);
  const cy = Math.round(pool.y);
  const r = Math.min(512, Math.max(8, Math.round(pool.radius)));

  const sprite = getOrBuildLightPoolSprite(
    r,
    aspect,
    pool.rgb,
    pool.ditherRim !== false,
    Math.abs(Math.floor(seed)) & 7
  );
  if (sprite) {
    const prevAlpha = ctx.globalAlpha;
    try {
      ctx.globalAlpha = prevAlpha * baseAlpha;
      ctx.drawImage(sprite, cx - Math.floor(sprite.width / 2), cy - Math.floor(sprite.height / 2));
    } finally {
      ctx.globalAlpha = prevAlpha;
    }
    return;
  }

  // Fallback (non-DOM): direct draw
  const tiers: readonly [number, number][] = [
    [1.0, baseAlpha * 0.22],
    [0.78, baseAlpha * 0.28],
    [0.56, baseAlpha * 0.34],
    [0.36, baseAlpha * 0.26],
  ];
  for (const [scale, a] of tiers) {
    const rx = Math.max(2, Math.round(r * scale));
    const ry = Math.max(2, Math.round(r * scale * aspect));
    ctx.fillStyle = `rgba(${pool.rgb}, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draw a Pixelcore diagonal volumetric light shaft (e.g. from window, skylight, or lantern cone),
 * paired with a grounded perspective floor landing patch and drifting 2px emissive dust motes.
 */
export function drawPixelcoreVolumetricShaft(
  ctx: CanvasRenderingContext2D,
  shaft: PixelcoreVolumetricShaft,
  timeSec: number
): void {
  if (
    !Number.isFinite(shaft.x) ||
    !Number.isFinite(shaft.y) ||
    !Number.isFinite(shaft.width) ||
    !Number.isFinite(shaft.height) ||
    !Number.isFinite(shaft.slantX) ||
    !Number.isFinite(shaft.alpha) ||
    shaft.alpha <= 0
  ) {
    return;
  }
  const safeTimeSec = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  const rawSeed = shaft.seed ?? shaft.x * 0.37 + shaft.y * 0.19;
  const seed = Number.isFinite(rawSeed) ? rawSeed : 0;
  const reducedMotion = isPixelcoreReducedMotion();
  const effectiveTime = reducedMotion ? 0 : safeTimeSec;
  const pulse = reducedMotion ? 0.96 : 0.92 + 0.08 * Math.sin(effectiveTime * 0.9 + seed);
  const aOuter = shaft.alpha * 0.45 * pulse;
  const aInner = shaft.alpha * 0.62 * pulse;

  const x0 = Math.round(shaft.x);
  const y0 = Math.round(shaft.y);
  const w0 = Math.max(8, Math.round(shaft.width));
  const h = Math.max(20, Math.round(shaft.height));
  const slant = Math.round(shaft.slantX);
  const spread = Math.round(w0 * 0.36);

  // Outer volumetric trapezoid
  ctx.fillStyle = `rgba(${shaft.rgb}, ${aOuter.toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0 + w0, y0);
  ctx.lineTo(x0 + w0 + slant + spread, y0 + h);
  ctx.lineTo(x0 + slant - spread * 0.4, y0 + h);
  ctx.closePath();
  ctx.fill();

  // Inner bright beam core (stepped pixel-art double-tier shaft)
  const inset = Math.max(2, Math.round(w0 * 0.22));
  ctx.fillStyle = `rgba(${shaft.rgb}, ${aInner.toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(x0 + inset, y0);
  ctx.lineTo(x0 + w0 - inset, y0);
  ctx.lineTo(x0 + w0 - inset + slant + spread * 0.45, y0 + h);
  ctx.lineTo(x0 + inset + slant - spread * 0.15, y0 + h);
  ctx.closePath();
  ctx.fill();

  // Perspective floor landing patch where the light actually strikes floorboards/cobbles
  if (shaft.floorLanding !== false) {
    const landX = Math.round(x0 + w0 * 0.5 + slant + spread * 0.22);
    const landY = Math.round(y0 + h);
    const landRx = Math.round(w0 * 0.72 + spread * 0.55);
    const landRy = Math.max(5, Math.round(landRx * 0.28));
    ctx.fillStyle = `rgba(${shaft.rgb}, ${(aInner * 0.75).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(landX, landY, landRx, landRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(${shaft.rgb}, ${(aInner * 0.58).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(landX, landY, Math.round(landRx * 0.58), Math.max(3, Math.round(landRy * 0.55)), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting 2px emissive light motes strictly inside the volumetric beam
  const rawMotes = shaft.motes ?? 6;
  const moteCount = Number.isFinite(rawMotes)
    ? Math.min(64, Math.max(0, Math.round(rawMotes)))
    : 6;
  for (let i = 0; i < moteCount; i++) {
    const u = (hash01(seed + i * 17.3) + effectiveTime * (0.04 + (i % 3) * 0.015)) % 1;
    const v = 0.1 + hash01(seed + i * 31.7) * 0.8;
    const drift = reducedMotion ? 0 : Math.sin(effectiveTime * 1.4 + i * 2.3 + seed) * 4;
    const leftEdge = x0 + (slant - spread * 0.25) * u;
    const rightEdge = x0 + w0 + (slant + spread * 0.75) * u;
    const mx = Math.round((leftEdge + (rightEdge - leftEdge) * v + drift) / 2) * 2;
    const my = Math.round((y0 + h * u) / 2) * 2;
    const twinkle = Math.sin(u * Math.PI) * (reducedMotion ? 0.72 : 0.45 + 0.55 * Math.sin(effectiveTime * 3.2 + i * 4.1));
    if (twinkle > 0.12) {
      ctx.fillStyle = `rgba(${shaft.rgb}, ${Math.min(0.88, twinkle * (shaft.alpha * 4.2 + 0.25)).toFixed(3)})`;
      ctx.fillRect(mx, my, 2, 2);
    }
  }
}

/**
 * Draw subtle asymmetric 2-tone foreground corner framing silhouettes strictly inside <= 7% edge corners.
 */
function drawCornerFraming(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: PixelcoreCornerFraming,
  color: string
): void {
  if (style === 'none') return;
  ctx.fillStyle = color;

  if (style === 'timber_eaves') {
    // Upper-left & upper-right asymmetrical dark timber roof rafters + diagonal braces
    ctx.fillRect(0, 0, Math.round(w * 0.09), 6);
    ctx.fillRect(0, 6, Math.round(w * 0.055), 5);
    ctx.fillRect(0, 0, 7, Math.round(h * 0.16));
    ctx.beginPath();
    ctx.moveTo(7, 11);
    ctx.lineTo(Math.round(w * 0.055), 11);
    ctx.lineTo(7, Math.round(h * 0.12));
    ctx.closePath();
    ctx.fill();

    const rw = Math.round(w * 0.075);
    ctx.fillRect(w - rw, 0, rw, 6);
    ctx.fillRect(w - 6, 0, 6, Math.round(h * 0.13));
    ctx.beginPath();
    ctx.moveTo(w - 6, 6);
    ctx.lineTo(w - Math.round(w * 0.045), 6);
    ctx.lineTo(w - 6, Math.round(h * 0.1));
    ctx.closePath();
    ctx.fill();
  } else if (style === 'gothic_iron') {
    // Upper arched wrought-iron corner spandrels (404 Zoo / Manor)
    const spanW = Math.round(w * 0.075);
    const spanH = Math.round(h * 0.15);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(spanW, 0);
    ctx.quadraticCurveTo(spanW * 0.22, spanH * 0.22, 0, spanH);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w - spanW * 0.85, 0);
    ctx.quadraticCurveTo(w - spanW * 0.2, spanH * 0.2, w, spanH * 0.88);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'foliage_boughs' || style === 'maple_twigs') {
    // Stepped pixel-notched corner bough clusters (never rounded ovals!)
    const blocksLeft: readonly [number, number, number, number][] = [
      [0, 0, 28, 10],
      [0, 10, 18, 10],
      [22, 0, 18, 6],
      [0, 20, 10, 12],
      [14, 14, 10, 6],
    ];
    for (const [bx, by, bw, bh] of blocksLeft) {
      ctx.fillRect(bx, by, bw, bh);
    }
    const blocksRight: readonly [number, number, number, number][] = [
      [w - 24, 0, 24, 8],
      [w - 14, 8, 14, 10],
      [w - 36, 0, 14, 5],
      [w - 8, 18, 8, 10],
    ];
    for (const [bx, by, bw, bh] of blocksRight) {
      ctx.fillRect(bx, by, bw, bh);
    }
  } else if (style === 'ship_rigging') {
    // Subtle dark timber beam + rope diagonal in top-left & top-right corners
    ctx.fillRect(0, 0, Math.round(w * 0.065), 6);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(14, 0);
    ctx.lineTo(0, Math.round(h * 0.14));
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(w - Math.round(w * 0.055), 0, Math.round(w * 0.055), 5);
    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w - 12, 0);
    ctx.lineTo(w, Math.round(h * 0.12));
    ctx.closePath();
    ctx.fill();
  } else if (style === 'carriage_pillars') {
    // Crisp dark train-carriage vertical frame columns on extreme left/right 5px edges
    ctx.fillRect(0, 0, 5, h);
    ctx.fillRect(w - 5, 0, 5, h);
    ctx.fillRect(0, 0, w, 4);
  }
}

/**
 * Apply the complete Pixelcore-grade lighting, crevice occlusion, volumetric shafts,
 * specular floor reflections, and broken corner framing pass onto an active 2D canvas.
 *
 * Call at the END of your scene renderer (right before HUD / floating text overlays).
 * Always cleans up globalCompositeOperation and state via save()/restore().
 */
export function applyPixelcoreSceneLighting(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  preset: PixelcoreLightingPreset
): void {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return;
  const safeTimeSec = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. Post-process full-width crevice seams intentionally omitted:
    //    `applyPixelcoreSceneLighting` runs on top of characters, pets, and furniture,
    //    so drawing horizontal dark bands here sliced visibly across foreground sprites
    //    at y ≈ 197..258 across indoor rooms, story theaters, landmarks, and mystery scenes.
    //    Scene background renderers already draw wall-floor baseboards beneath actors.

    // 2. Unified Cool-Indigo / Plum Atmospheric Shade ("darkness with pools, not murk")
    if (
      typeof preset.ambientAlpha === 'number' &&
      Number.isFinite(preset.ambientAlpha) &&
      preset.ambientAlpha > 0.005
    ) {
      const rgb = preset.ambientRgb ?? '14, 16, 38';
      ctx.fillStyle = `rgba(${rgb}, ${preset.ambientAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    // 3. Stepped Edge Depth Vignette (crisp 3-band pixel border framing, zero muddy smooth gradients)
    if (
      typeof preset.edgeVignetteAlpha === 'number' &&
      Number.isFinite(preset.edgeVignetteAlpha) &&
      preset.edgeVignetteAlpha > 0.005
    ) {
      const vRgb = preset.edgeVignetteRgb ?? '10, 9, 22';
      const va = preset.edgeVignetteAlpha;
      const bandH1 = Math.max(8, Math.round(h * 0.06));
      const bandH2 = Math.max(16, Math.round(h * 0.13));
      const bandW1 = Math.max(8, Math.round(w * 0.035));
      // Top & bottom stepped shadow bands
      ctx.fillStyle = `rgba(${vRgb}, ${(va * 0.62).toFixed(3)})`;
      ctx.fillRect(0, 0, w, bandH1);
      ctx.fillRect(0, h - bandH1, w, bandH1);
      ctx.fillStyle = `rgba(${vRgb}, ${(va * 0.3).toFixed(3)})`;
      ctx.fillRect(0, bandH1, w, bandH2 - bandH1);
      ctx.fillRect(0, h - bandH2, w, bandH2 - bandH1);
      // Left & right slim framing bands
      ctx.fillStyle = `rgba(${vRgb}, ${(va * 0.42).toFixed(3)})`;
      ctx.fillRect(0, 0, bandW1, h);
      ctx.fillRect(w - bandW1, 0, bandW1, h);
    }

    // 4. Additive Practical Light Pools, Volumetric Shafts & Specular Floor Bounce
    const hasAdditive =
      (preset.pools && preset.pools.length > 0) ||
      (preset.shafts && preset.shafts.length > 0) ||
      (preset.speculars && preset.speculars.length > 0);

    if (hasAdditive) {
      ctx.save();
      try {
        ctx.globalCompositeOperation = 'lighter';

        if (preset.shafts) {
          for (const shaft of preset.shafts) {
            drawPixelcoreVolumetricShaft(ctx, shaft, safeTimeSec);
          }
        }

        if (preset.pools) {
          for (const pool of preset.pools) {
            drawPixelcoreLightPool(ctx, pool, safeTimeSec);
          }
        }

        if (preset.speculars) {
          const reducedMotion = isPixelcoreReducedMotion();
          for (const sp of preset.speculars) {
            if (
              !Number.isFinite(sp.x) ||
              !Number.isFinite(sp.y) ||
              !Number.isFinite(sp.width) ||
              !Number.isFinite(sp.height) ||
              !Number.isFinite(sp.alpha) ||
              sp.alpha <= 0
            ) {
              continue;
            }
            const rawSeed = sp.seed ?? sp.x * 0.17;
            const seed = Number.isFinite(rawSeed) ? rawSeed : 0;
            const shimmer = reducedMotion ? 0.88 : 0.8 + 0.2 * Math.sin(safeTimeSec * 2.6 + seed);
            const rows = Math.max(2, Math.min(5, Math.floor(sp.height / 4)));
            for (let r = 0; r < rows; r++) {
              const frac = r / Math.max(1, rows - 1);
              const rw = Math.round(sp.width * (1 - frac * 0.42));
              const jitterX = reducedMotion ? 0 : Math.sin(safeTimeSec * 1.8 + r * 2.1 + seed) * 2;
              const rx = Math.round(sp.x - rw * 0.5 + jitterX);
              const ry = Math.round(sp.y + frac * sp.height);
              const ra = sp.alpha * (1 - frac * 0.45) * shimmer;
              ctx.fillStyle = `rgba(${sp.rgb}, ${ra.toFixed(3)})`;
              ctx.fillRect(rx, ry, rw, 2);
            }
          }
        }
      } finally {
        ctx.restore();
      }
    }

    // 5. Optional Unified Warm/Cool Palette Glaze
    if (
      preset.gradeRgb &&
      typeof preset.gradeAlpha === 'number' &&
      Number.isFinite(preset.gradeAlpha) &&
      preset.gradeAlpha > 0.003
    ) {
      ctx.fillStyle = `rgba(${preset.gradeRgb}, ${preset.gradeAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    // 6. Subtle Asymmetric Broken Foreground Corner Silhouettes
    if (preset.framing && preset.framing !== 'none') {
      drawCornerFraming(ctx, w, h, preset.framing, preset.framingColor ?? '#0d0b18');
    }
  } finally {
    ctx.restore();
  }
}
