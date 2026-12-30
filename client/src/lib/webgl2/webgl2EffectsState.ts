/**
 * webgl2EffectsState.ts — Zero-Overhead Per-Canvas WebGL2 Transition & LUT State Bridge
 *
 * Allows any game or town canvas (e.g. HollowDungeonGame, PixelTown, Mystery Dungeons)
 * to drive GPU-accelerated:
 *   1. Universal-Transition-Shader retro pixel wipes (8 GLSL recipes, CC0-inspired)
 *   2. LutLight2D palette-preserving 3-stop biome color ramps
 * directly inside GlobalWebGL2Runtime's 60fps `#version 300 es` composite pass
 * without triggering React re-renders or creating extra WebGL contexts.
 */

export type WebGL2TransitionStyle =
  | 'none'
  | 'diamondGrid'
  | 'pixelIris'
  | 'pixelDissolve'
  | 'pixelBlinds'
  | 'pixelClock'
  | 'pixelCurtain'
  | 'pixelZigzag'
  | 'pixelStar';

export const WEBGL2_TRANSITION_TYPE_ID: Record<WebGL2TransitionStyle, number> = {
  none: 0,
  diamondGrid: 1,
  pixelIris: 2,
  pixelDissolve: 3,
  pixelBlinds: 4,
  pixelClock: 5,
  pixelCurtain: 6,
  pixelZigzag: 7,
  pixelStar: 8,
};

export interface WebGL2TransitionUniforms {
  typeId: number;
  /** 0.0 = scene fully visible, 1.0 = scene fully covered by transition fill */
  progress: number;
  /** Top-down normalized origin UV [0..1, 0..1] */
  origin: [number, number];
  /** Cover fill RGB [0..1] */
  fillColor: [number, number, number];
  /** Crisp 1-pixel glowing accent edge RGB [0..1] */
  edgeColor: [number, number, number];
}

export interface WebGL2LutRamp {
  /** Cool/deep color steered into low luminance pixels (0..1 RGB) */
  shadow: [number, number, number];
  /** Subtle midtone atmospheric color bias (0..1 RGB) */
  mid: [number, number, number];
  /** Highlight kiss color bias (0..1 RGB) */
  highlight: [number, number, number];
  /** Blend intensity 0..0.45 (kept tasteful so pixel palettes stay vivid) */
  strength: number;
}

interface ActiveRevealAnim {
  style: WebGL2TransitionStyle;
  startMs: number;
  durationMs: number;
  origin: [number, number];
  fillColor: [number, number, number];
  edgeColor: [number, number, number];
}

const revealAnims = new WeakMap<HTMLCanvasElement, ActiveRevealAnim>();
const manualTransitions = new WeakMap<HTMLCanvasElement, WebGL2TransitionUniforms>();
const lutOverrides = new WeakMap<HTMLCanvasElement, WebGL2LutRamp>();
const activeSurfaces = new WeakSet<HTMLCanvasElement>();

export function setWebGL2SurfaceActive(canvas: HTMLCanvasElement, active: boolean): void {
  if (active) {
    activeSurfaces.add(canvas);
  } else {
    activeSurfaces.delete(canvas);
  }
}

export function isWebGL2SurfaceActive(canvas: HTMLCanvasElement | null): boolean {
  return Boolean(canvas && activeSurfaces.has(canvas));
}

export const EMPTY_TRANSITION: WebGL2TransitionUniforms = {
  typeId: 0,
  progress: 0,
  origin: [0.5, 0.5],
  fillColor: [0.02, 0.03, 0.08],
  edgeColor: [0.98, 0.8, 0.25],
};

export const EMPTY_LUT: WebGL2LutRamp = {
  shadow: [0.05, 0.05, 0.14],
  mid: [0.5, 0.5, 0.55],
  highlight: [1.0, 0.99, 0.96],
  strength: 0,
};

export function hexToRgb01(hex: string, fallback: [number, number, number] = [0.98, 0.8, 0.25]): [number, number, number] {
  if (!hex || typeof hex !== 'string') return fallback;
  let clean = hex.trim();
  if (clean.startsWith('#')) clean = clean.slice(1);
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  if (clean.length !== 6) return fallback;
  const num = Number.parseInt(clean, 16);
  if (!Number.isFinite(num)) return fallback;
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function sanitizeOriginUv(originUv?: [number, number]): [number, number] {
  if (!originUv) return [0.5, 0.5];
  const ox = Number.isFinite(originUv[0]) ? Math.max(0, Math.min(1, originUv[0])) : 0.5;
  const oy = Number.isFinite(originUv[1]) ? Math.max(0, Math.min(1, originUv[1])) : 0.5;
  return [ox, oy];
}

function resolveTransitionTypeId(style: WebGL2TransitionStyle): number {
  return Object.prototype.hasOwnProperty.call(WEBGL2_TRANSITION_TYPE_ID, style)
    ? WEBGL2_TRANSITION_TYPE_ID[style]
    : 0;
}

/**
 * Trigger a crisp GPU retro pixel reveal wipe (progress 1.0 -> 0.0) on a scene canvas.
 * Ideal for room-to-room dungeon doors, minimap warps, and instant restarts.
 */
export function triggerWebGL2Reveal(
  canvas: HTMLCanvasElement | null | undefined,
  opts: {
    style: WebGL2TransitionStyle;
    durationMs?: number;
    accentHex?: string;
    fillHex?: string;
    originUv?: [number, number];
  }
): void {
  if (!canvas || !opts || resolveTransitionTypeId(opts.style) === 0) return;
  const rawDurationMs =
    typeof opts.durationMs === 'number' && Number.isFinite(opts.durationMs)
      ? opts.durationMs
      : 290;
  revealAnims.set(canvas, {
    style: opts.style,
    startMs: performance.now(),
    durationMs: Math.max(140, rawDurationMs),
    origin: sanitizeOriginUv(opts.originUv),
    fillColor: hexToRgb01(opts.fillHex ?? '#050814', [0.02, 0.03, 0.08]),
    edgeColor: hexToRgb01(opts.accentHex ?? '#facc15', [0.98, 0.8, 0.25]),
  });
}

/**
 * Drive a manual transition progress (e.g., Floor Descent close 0->1 and open 1->0).
 * Pass `null` to clear.
 */
export function setWebGL2ManualTransition(
  canvas: HTMLCanvasElement | null | undefined,
  opts: {
    style: WebGL2TransitionStyle;
    progress: number;
    accentHex?: string;
    fillHex?: string;
    originUv?: [number, number];
  } | null
): void {
  if (!canvas) return;
  const typeId = opts ? resolveTransitionTypeId(opts.style) : 0;
  if (
    !opts ||
    typeId === 0 ||
    !Number.isFinite(opts.progress) ||
    opts.progress <= 0.001
  ) {
    manualTransitions.delete(canvas);
    return;
  }
  manualTransitions.set(canvas, {
    typeId,
    progress: Math.max(0, Math.min(1, opts.progress)),
    origin: sanitizeOriginUv(opts.originUv),
    fillColor: hexToRgb01(opts.fillHex ?? '#050814', [0.02, 0.03, 0.08]),
    edgeColor: hexToRgb01(opts.accentHex ?? '#facc15', [0.98, 0.8, 0.25]),
  });
}

function sanitizeRgb01(
  rgb: [number, number, number] | undefined,
  fallback: [number, number, number]
): [number, number, number] {
  if (!rgb) return [fallback[0], fallback[1], fallback[2]];
  const r = Number.isFinite(rgb[0]) ? Math.max(0, Math.min(1, rgb[0])) : fallback[0];
  const g = Number.isFinite(rgb[1]) ? Math.max(0, Math.min(1, rgb[1])) : fallback[1];
  const b = Number.isFinite(rgb[2]) ? Math.max(0, Math.min(1, rgb[2])) : fallback[2];
  return [r, g, b];
}

/**
 * Set a palette-preserving 3-stop LutLight2D color ramp for a specific canvas (e.g., dungeon biome).
 */
export function setWebGL2LutOverride(
  canvas: HTMLCanvasElement | null | undefined,
  lut: WebGL2LutRamp | null
): void {
  if (!canvas) return;
  if (!lut || !Number.isFinite(lut.strength) || lut.strength <= 0.001) {
    lutOverrides.delete(canvas);
    return;
  }
  lutOverrides.set(canvas, {
    shadow: sanitizeRgb01(lut.shadow, EMPTY_LUT.shadow),
    mid: sanitizeRgb01(lut.mid, EMPTY_LUT.mid),
    highlight: sanitizeRgb01(lut.highlight, EMPTY_LUT.highlight),
    strength: Math.max(0, Math.min(1, lut.strength)),
  });
}

/**
 * Build a balanced LutLight2D-style 3-stop palette ramp from any dungeon biome palette + room mood.
 */
export function buildDungeonBiomeLut(
  palette: { skyTop: string; skyBot: string; midAccent: string; farHi: string },
  roomKind?: string
): WebGL2LutRamp {
  const skyDark = hexToRgb01(palette.skyTop, [0.05, 0.05, 0.16]);
  const accent = hexToRgb01(palette.midAccent, [0.55, 0.65, 0.95]);
  const hi = hexToRgb01(palette.farHi, [0.95, 0.92, 0.85]);

  if (roomKind === 'boss') {
    return {
      shadow: [
        Math.min(0.28, skyDark[0] * 0.7 + 0.11),
        Math.min(0.14, skyDark[1] * 0.45 + 0.02),
        Math.min(0.24, skyDark[2] * 0.6 + 0.08),
      ],
      mid: [0.64, 0.44, 0.52],
      highlight: [1.0, 0.9, 0.82],
      strength: 0.24,
    };
  }
  if (roomKind === 'treasure') {
    return {
      shadow: [skyDark[0] * 0.7 + 0.05, skyDark[1] * 0.6 + 0.04, skyDark[2] * 0.7 + 0.08],
      mid: [0.62, 0.56, 0.42],
      highlight: [1.0, 0.96, 0.82],
      strength: 0.2,
    };
  }
  if (roomKind === 'secret') {
    return {
      shadow: [0.08, 0.04, 0.2],
      mid: [0.52, 0.44, 0.72],
      highlight: [0.94, 0.88, 1.0],
      strength: 0.22,
    };
  }

  return {
    shadow: [
      Math.min(0.26, skyDark[0] * 0.85 + 0.04),
      Math.min(0.26, skyDark[1] * 0.85 + 0.04),
      Math.min(0.32, skyDark[2] * 0.9 + 0.06),
    ],
    mid: [
      0.42 + accent[0] * 0.22,
      0.42 + accent[1] * 0.22,
      0.42 + accent[2] * 0.22,
    ],
    highlight: [
      0.86 + hi[0] * 0.14,
      0.86 + hi[1] * 0.14,
      0.86 + hi[2] * 0.14,
    ],
    strength: 0.18,
  };
}

/**
 * Sample the active GPU transition uniforms for a canvas at `nowMs`.
 * Manual transition (e.g., multi-phase floor warp) takes priority over quick reveal wipes.
 */
export function resolveWebGL2Transition(
  canvas: HTMLCanvasElement,
  nowMs: number
): WebGL2TransitionUniforms {
  const manual = manualTransitions.get(canvas);
  if (manual && manual.typeId > 0 && manual.progress > 0.001) {
    return manual;
  }

  const anim = revealAnims.get(canvas);
  if (!anim) return EMPTY_TRANSITION;

  const typeId = resolveTransitionTypeId(anim.style);
  if (typeId === 0) {
    revealAnims.delete(canvas);
    return EMPTY_TRANSITION;
  }
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : performance.now();
  const t = (safeNowMs - anim.startMs) / anim.durationMs;
  if (t >= 1) {
    revealAnims.delete(canvas);
    return EMPTY_TRANSITION;
  }
  const clamped = Math.max(0, t);
  // Crisp ease-out reveal: progress slides cleanly from 1.0 -> 0.0
  const eased = 1 - Math.pow(1 - clamped, 2.15);
  return {
    typeId,
    progress: Math.max(0, 1 - eased),
    origin: anim.origin,
    fillColor: anim.fillColor,
    edgeColor: anim.edgeColor,
  };
}

export function resolveWebGL2Lut(canvas: HTMLCanvasElement): WebGL2LutRamp {
  return lutOverrides.get(canvas) ?? EMPTY_LUT;
}
