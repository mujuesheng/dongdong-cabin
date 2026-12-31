// ============================================================================
// Cinematic Camera Close-Up Zoom, Screen Shake & Mechanism Director
// Shared across all 5 Mystery Theater 2D Canvas Renderers (640x360 logical / 1280x720 native)
//
// Craftsmanship Rules:
//  - Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect.
//  - Crisp ease-in-out cubic zoom locked onto exact mechanism coordinates (focusX, focusY).
//  - Organic damped mechanical rumble shake (window edge tremor) + cinema letterbox bars
//    + floating dust/spark motes + dramatic caption bar during architectural reveals!
// ============================================================================

import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

export interface CinematicShotConfig {
  /** Logical 640x360 focus center X of the mechanism (e.g., cellar hatch, sliding bookshelf) */
  focusX: number;
  /** Logical 640x360 focus center Y of the mechanism */
  focusY: number;
  /** Target close-up magnification (recommended 1.45 - 1.85) */
  zoom?: number;
  /** Total cinematic reveal duration in seconds (recommended 2.2 - 3.2) */
  durationSec?: number;
  /** Peak camera tremor amplitude in logical pixels (recommended 2.0 - 4.5) */
  shakeAmp?: number;
  /** Dramatic Chinese caption displayed inside bottom letterbox bar */
  caption?: string;
  /** Accent hex color for dust/spark motes & caption trim */
  accentHex?: string;
  /** Optional subtle edge-vignette tint (e.g., '#38bdf8' or '#fbbf24') */
  rimTint?: string;
  /** Optional deduplication key; identical shots ignore re-triggers while active or cooling down */
  shotKey?: string;
  /** Force restart even if another shot is active */
  force?: boolean;
}

export interface CinematicCameraState {
  active: boolean;
  elapsed: number;
  duration: number;
  focusX: number;
  focusY: number;
  startZoom: number;
  startLetterbox: number;
  targetZoom: number;
  shakeAmp: number;
  caption: string;
  accentHex: string;
  rimTint: string;
  /** Live smoothed zoom factor (1.0 when idle) */
  currentZoom: number;
  /** Live smoothed shake offsets in logical pixels */
  shakeX: number;
  shakeY: number;
  /** 0..1 cinema letterbox bar progress */
  letterbox: number;
  /** 0..1 normalized progress of the active reveal (handy for syncing dust/flash) */
  progress: number;
  /** Seed for deterministic particles */
  seed: number;
  /** Last shot key & wall-clock timestamp to prevent accidental double-triggers / repeated zooms */
  lastShotKey: string;
  lastShotEndedAt: number;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function createCinematicCameraState(): CinematicCameraState {
  return {
    active: false,
    elapsed: 0,
    duration: 2.5,
    focusX: 320,
    focusY: 180,
    startZoom: 1,
    startLetterbox: 0,
    targetZoom: 1.6,
    shakeAmp: 2.8,
    caption: '',
    accentHex: '#fbbf24',
    rimTint: '#0f172a',
    currentZoom: 1,
    shakeX: 0,
    shakeY: 0,
    letterbox: 0,
    progress: 0,
    seed: 1,
    lastShotKey: '',
    lastShotEndedAt: 0,
  };
}

/** Cleanly cancel any active close-up shot (e.g. when changing rooms or opening a modal/death overlay). */
export function cancelCinematicShot(cam: CinematicCameraState): void {
  cam.active = false;
  cam.elapsed = 0;
  cam.startZoom = 1;
  cam.startLetterbox = 0;
  cam.currentZoom = 1;
  cam.shakeX = 0;
  cam.shakeY = 0;
  cam.letterbox = 0;
  cam.progress = 0;
}

/** Trigger a dramatic close-up camera pan, zoom, and mechanical screen-shake reveal (deduplicated against double-clicks & snap resets). */
export function triggerCinematicShot(
  cam: CinematicCameraState,
  cfg: CinematicShotConfig
): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const focusX = Number.isFinite(cfg.focusX) ? cfg.focusX : 320;
  const focusY = Number.isFinite(cfg.focusY) ? cfg.focusY : 180;
  const durationSec =
    typeof cfg.durationSec === 'number' && Number.isFinite(cfg.durationSec)
      ? cfg.durationSec
      : 2.6;
  const zoom =
    typeof cfg.zoom === 'number' && Number.isFinite(cfg.zoom) ? cfg.zoom : 1.62;
  const shakeAmp =
    typeof cfg.shakeAmp === 'number' && Number.isFinite(cfg.shakeAmp)
      ? cfg.shakeAmp
      : 2.8;
  const key =
    cfg.shotKey ?? `${Math.round(focusX / 24)}_${Math.round(focusY / 24)}_${cfg.caption ?? ''}`;

  // Prevent repeated/stuttering re-zooms when player clicks the same mechanism twice or rapid-clicks dialogue!
  if (!cfg.force) {
    const curFocusX = Number.isFinite(cam.focusX) ? cam.focusX : 320;
    const curFocusY = Number.isFinite(cam.focusY) ? cam.focusY : 180;
    const sameSpot =
      Math.hypot(curFocusX - focusX, curFocusY - focusY) < 44 ||
      (key.length > 0 && key === cam.lastShotKey);
    if (cam.active && (sameSpot || cam.elapsed < cam.duration * 0.65)) {
      return;
    }
    if (!cam.active && sameSpot && now - cam.lastShotEndedAt < 900) {
      return;
    }
  }

  // Smoothly inherit current zoom/letterbox if already mid-transition (zero jarring snap back to 1.0!)
  cam.startZoom = cam.active && Number.isFinite(cam.currentZoom) ? cam.currentZoom : 1;
  cam.startLetterbox = cam.active && Number.isFinite(cam.letterbox) ? clamp01(cam.letterbox) : 0;
  cam.active = true;
  cam.elapsed = 0;
  cam.duration = Math.max(1.4, durationSec);
  cam.focusX = focusX;
  cam.focusY = focusY;
  cam.targetZoom = Math.min(2.0, Math.max(1.2, zoom));
  cam.shakeAmp = Math.max(0, shakeAmp);
  cam.caption = cfg.caption ?? '';
  cam.accentHex = cfg.accentHex ?? '#fbbf24';
  cam.rimTint = cfg.rimTint ?? '#0f172a';
  cam.progress = 0;
  cam.seed = (cam.seed + 137) % 9999;
  cam.lastShotKey = key;
}

/** Advance camera transform & mechanical vibration every animation frame (`dt` in seconds). */
export function stepCinematicCamera(cam: CinematicCameraState, dt: number): void {
  if (!cam.active) {
    cam.currentZoom = 1;
    cam.shakeX = 0;
    cam.shakeY = 0;
    cam.letterbox = 0;
    cam.progress = 0;
    return;
  }

  // Strict dt clamp (<= 45ms) so tab-switches or GC spikes NEVER cut an animation short halfway!
  const safeDuration = Number.isFinite(cam.duration) && cam.duration > 0 ? cam.duration : 2.5;
  cam.duration = safeDuration;
  const safeElapsed = Number.isFinite(cam.elapsed) && cam.elapsed >= 0 ? cam.elapsed : 0;
  const safeDt = Number.isFinite(dt) ? Math.min(0.045, Math.max(0, dt)) : 0;
  cam.elapsed = safeElapsed + safeDt;
  const u = clamp01(cam.elapsed / safeDuration);
  cam.progress = u;

  const startZoom = Number.isFinite(cam.startZoom) ? cam.startZoom : 1;
  const targetZoom = Number.isFinite(cam.targetZoom)
    ? Math.min(2.0, Math.max(1.2, cam.targetZoom))
    : 1.6;
  const startLetterbox = clamp01(cam.startLetterbox);
  const shakeAmp = Number.isFinite(cam.shakeAmp) ? Math.max(0, cam.shakeAmp) : 0;

  // Envelope: 0..0.22 smooth zoom-in from startZoom, 0.22..0.78 hold close-up, 0.78..1.0 smooth zoom-out to 1.0
  if (u < 0.22) {
    const e = easeInOutCubic(u / 0.22);
    cam.currentZoom = startZoom + (targetZoom - startZoom) * e;
    cam.letterbox = startLetterbox + (1 - startLetterbox) * e;
  } else if (u > 0.78) {
    const e = 1 - easeInOutCubic((u - 0.78) / 0.22);
    cam.currentZoom = 1 + (targetZoom - 1) * e;
    cam.letterbox = e;
  } else {
    cam.currentZoom = targetZoom;
    cam.letterbox = 1;
  }

  // Rumble shake peaks during active mechanism sliding (0.10..0.78), then settles crisply
  if (isPixelcoreReducedMotion()) {
    cam.shakeX = 0;
    cam.shakeY = 0;
  } else {
    let shakeEnv = 0;
    if (u >= 0.1 && u <= 0.78) {
      const local = (u - 0.1) / 0.68;
      shakeEnv = Math.sin(local * Math.PI) * (0.65 + 0.35 * Math.cos(local * Math.PI * 5));
    }
    const amp = shakeAmp * shakeEnv;
    const t = cam.elapsed;
    const seed = Number.isFinite(cam.seed) ? cam.seed : 1;
    cam.shakeX = Math.sin(t * 43.7 + seed) * amp + Math.cos(t * 29.1) * amp * 0.45;
    cam.shakeY = Math.cos(t * 51.3 + seed * 0.7) * amp * 0.85;
  }

  if (cam.elapsed >= safeDuration) {
    cam.active = false;
    cam.startZoom = 1;
    cam.startLetterbox = 0;
    cam.currentZoom = 1;
    cam.shakeX = 0;
    cam.shakeY = 0;
    cam.letterbox = 0;
    cam.progress = 1;
    cam.lastShotEndedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }
}

/**
 * Apply camera zoom + clamped viewport framing + mechanical shake BEFORE drawing the scene.
 * Pair with `endCinematicCameraTransform(ctx, cam, stageW, stageH)`.
 */
export function beginCinematicCameraTransform(
  ctx: CanvasRenderingContext2D,
  cam: CinematicCameraState | undefined,
  stageW = 640,
  stageH = 360
): boolean {
  const safeStageW = Number.isFinite(stageW) && stageW > 0 ? stageW : 640;
  const safeStageH = Number.isFinite(stageH) && stageH > 0 ? stageH : 360;
  if (!cam || !cam.active || !Number.isFinite(cam.currentZoom) || cam.currentZoom <= 1.001) {
    return false;
  }

  const z = cam.currentZoom;
  const focusX = Number.isFinite(cam.focusX) ? cam.focusX : safeStageW / 2;
  const focusY = Number.isFinite(cam.focusY) ? cam.focusY : safeStageH / 2;
  const shakeX = Number.isFinite(cam.shakeX) ? cam.shakeX : 0;
  const shakeY = Number.isFinite(cam.shakeY) ? cam.shakeY : 0;
  // Clamp focus center so zoomed canvas never reveals black void outside [0..stageW, 0..stageH]
  const halfViewW = safeStageW / (2 * z);
  const halfViewH = safeStageH / (2 * z);
  const clampedX = Math.max(halfViewW, Math.min(safeStageW - halfViewW, focusX));
  const clampedY = Math.max(halfViewH, Math.min(safeStageH - halfViewH, focusY));

  ctx.save();
  ctx.translate(safeStageW / 2 + shakeX, safeStageH / 2 + shakeY);
  ctx.scale(z, z);
  ctx.translate(-clampedX, -clampedY);
  return true;
}

/**
 * Exact inverse of `beginCinematicCameraTransform`: converts logical screen coordinates `(sx, sy)`
 * into unzoomed world coordinates when a close-up camera shot is active.
 */
export function screenToCinematicWorld(
  cam: CinematicCameraState | undefined,
  sx: number,
  sy: number,
  stageW = 640,
  stageH = 360
): { x: number; y: number } {
  const safeSx = Number.isFinite(sx) ? sx : 0;
  const safeSy = Number.isFinite(sy) ? sy : 0;
  const safeStageW = Number.isFinite(stageW) && stageW > 0 ? stageW : 640;
  const safeStageH = Number.isFinite(stageH) && stageH > 0 ? stageH : 360;

  if (!cam || !cam.active || !Number.isFinite(cam.currentZoom) || cam.currentZoom <= 1.001) {
    return { x: safeSx, y: safeSy };
  }

  const z = cam.currentZoom;
  const focusX = Number.isFinite(cam.focusX) ? cam.focusX : safeStageW / 2;
  const focusY = Number.isFinite(cam.focusY) ? cam.focusY : safeStageH / 2;
  const shakeX = Number.isFinite(cam.shakeX) ? cam.shakeX : 0;
  const shakeY = Number.isFinite(cam.shakeY) ? cam.shakeY : 0;
  const halfViewW = safeStageW / (2 * z);
  const halfViewH = safeStageH / (2 * z);
  const clampedX = Math.max(halfViewW, Math.min(safeStageW - halfViewW, focusX));
  const clampedY = Math.max(halfViewH, Math.min(safeStageH - halfViewH, focusY));

  const wx = (safeSx - safeStageW / 2 - shakeX) / z + clampedX;
  const wy = (safeSy - safeStageH / 2 - shakeY) / z + clampedY;
  return {
    x: Number.isFinite(wx) ? wx : clampedX,
    y: Number.isFinite(wy) ? wy : clampedY,
  };
}

/**
 * Restore camera transform AND paint cinematic letterbox bars, trembling edge frame glow,
 * dust/spark burst motes, and caption subtitle cleanly on top of the 640x360 logical frame.
 */
export function endCinematicCameraTransform(
  ctx: CanvasRenderingContext2D,
  cam: CinematicCameraState | undefined,
  wasApplied: boolean,
  stageW = 640,
  stageH = 360
): void {
  if (wasApplied) {
    ctx.restore();
  }
  const safeStageW = Number.isFinite(stageW) && stageW > 0 ? stageW : 640;
  const safeStageH = Number.isFinite(stageH) && stageH > 0 ? stageH : 360;
  const lb = cam && Number.isFinite(cam.letterbox) ? clamp01(cam.letterbox) : 0;
  if (!cam || !cam.active || lb <= 0.01) return;

  const u = Number.isFinite(cam.progress) ? clamp01(cam.progress) : 0;
  const seed = Number.isFinite(cam.seed) ? cam.seed : 1;

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    const barH = Math.round(22 * lb);

    // Subtle trembling vignette border strips along canvas edges (zero shadowBlur!)
    const borderAlpha = (0.28 * lb).toFixed(3);
    ctx.fillStyle = `rgba(6, 10, 20, ${borderAlpha})`;
    ctx.fillRect(0, barH, 10, safeStageH - barH * 2);
    ctx.fillRect(safeStageW - 10, barH, 10, safeStageH - barH * 2);

    // Rising mechanical dust / golden spark motes drifting across the zoomed frame
    if (u > 0.08 && u < 0.92) {
      const moteAlpha = Math.sin(((u - 0.08) / 0.84) * Math.PI);
      for (let i = 0; i < 16; i++) {
        const h1 = Math.abs(Math.sin((i + 1) * 19.37 + seed));
        const h2 = Math.abs(Math.cos((i + 1) * 31.73 + seed));
        const mx = Math.round((h1 * 0.82 + 0.09) * safeStageW + Math.sin(u * 9 + i) * 12);
        const my = Math.round((h2 * 0.68 + 0.16) * safeStageH - u * 26);
        const sz = i % 3 === 0 ? 3 : 2;
        ctx.globalAlpha = moteAlpha * (i % 2 === 0 ? 0.85 : 0.55);
        ctx.fillStyle = i % 3 === 0 ? '#fef9c3' : cam.accentHex;
        ctx.fillRect(mx, my, sz, sz);
      }
      ctx.globalAlpha = 1;
    }

    // Top & bottom cinema letterbox bars
    ctx.fillStyle = 'rgba(7, 10, 20, 0.94)';
    ctx.fillRect(0, 0, safeStageW, barH);
    ctx.fillRect(0, safeStageH - barH, safeStageW, barH);

    // Crisp 1px accent trim lines along the cinema bars
    ctx.fillStyle = cam.accentHex;
    ctx.globalAlpha = 0.72 * lb;
    ctx.fillRect(0, barH - 1, safeStageW, 1);
    ctx.fillRect(0, safeStageH - barH, safeStageW, 1);
    ctx.globalAlpha = 1;

    // Dramatic close-up caption centered cleanly inside bottom cinema bar
    if (cam.caption && lb > 0.35) {
      ctx.globalAlpha = clamp01((lb - 0.35) / 0.45);
      ctx.font = 'bold 10px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#090d1a';
      ctx.fillText(cam.caption, Math.round(safeStageW / 2) + 1, safeStageH - Math.round(barH / 2) + 1);
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(cam.caption, Math.round(safeStageW / 2), safeStageH - Math.round(barH / 2));
    }
  } finally {
    ctx.restore();
  }
}

/** Smoothly advance a 0..1 architectural mechanism progress toward its target (`0` or `1`). */
export function approachMechanismProgress(
  current: number,
  targetOpen: boolean,
  dt: number,
  speed = 0.55
): number {
  const target = targetOpen ? 1 : 0;
  const safeCurrent = clamp01(current);
  if (Math.abs(safeCurrent - target) < 0.002) return target;
  const safeDt = Number.isFinite(dt) ? Math.min(0.08, Math.max(0, dt)) : 0;
  const safeSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 0.55;
  const step = safeDt * safeSpeed;
  return safeCurrent < target
    ? Math.min(target, safeCurrent + step)
    : Math.max(target, safeCurrent - step);
}
