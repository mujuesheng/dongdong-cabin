/**
 * Professional 2D Game Camera Engine for "东东的小屋" Roguelike Dungeon.
 *
 * Features:
 * - Deadzone tracking (eliminates jitter from micro-movements)
 * - Frame-rate independent exponential smooth damping
 * - Separately smoothed velocity + mouse-aim look-ahead
 * - Strict world-bounds clamping
 * - Multi-layer trauma + directional kick pixel-snapped screen shake
 * - Smooth cubic ease-in-out cinematic cutscene panning with hold & return
 */

import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

export const VIEW_W = 800;
export const VIEW_H = 450;

export interface CameraKeyframe {
  /** Target world X coordinate to center the camera on. */
  x: number;
  /** Target world Y coordinate to center the camera on. */
  y: number;
  /** Duration in milliseconds to hold at this target. */
  holdMs: number;
  /** Duration in milliseconds to pan into this target. */
  panMs: number;
  /** Optional cinematic banner label displayed during this keyframe. */
  label?: string;
}

export interface CameraShakeLayer {
  power: number;
  durationMs: number;
  elapsedMs: number;
  dirX?: number;
  dirY?: number;
  seed: number;
}

export interface CameraCutsceneState {
  active: boolean;
  keyframes: CameraKeyframe[];
  index: number;
  phase: 'pan' | 'hold' | 'return';
  elapsedMs: number;
  startX: number;
  startY: number;
  returnMs: number;
}

export interface CameraState {
  /** Current smoothed camera top-left world X. */
  x: number;
  /** Current smoothed camera top-left world Y. */
  y: number;
  /** Deadzone anchor world X (tracks player outside deadzone). */
  focusX: number;
  /** Deadzone anchor world Y (tracks player outside deadzone). */
  focusY: number;
  /** Separately smoothed horizontal look-ahead offset in pixels. */
  lookAheadX: number;
  /** Separately smoothed vertical look-ahead offset in pixels. */
  lookAheadY: number;
  /** Width of central deadzone box in pixels. */
  deadzoneW: number;
  /** Height of central deadzone box in pixels. */
  deadzoneH: number;
  /** Exponential damping coefficient for main camera follow. */
  damping: number;
  /** Exponential damping coefficient for look-ahead smoothing. */
  lookAheadDamping: number;
  /** Maximum mouse-aim look-ahead distance in pixels. */
  aimLookAheadDist: number;
  /** Active shake layers. */
  shakes: CameraShakeLayer[];
  /** Accumulated trauma [0..1] for tactile multi-hit rumble. */
  trauma: number;
  /** Player accessibility shake strength multiplier (0 = off, 0.5 = soft, 1 = full). */
  shakeStrength: number;
  /** Elapsed time accumulator for deterministic shake oscillation. */
  shakeTime: number;
  /** Last frame pixel-rounded shake X offset. */
  shakeOffsetX: number;
  /** Last frame pixel-rounded shake Y offset. */
  shakeOffsetY: number;
  /** Active cinematic cutscene state, or null when following player. */
  cutscene: CameraCutsceneState | null;
  /** Last known player position (used for cutscene return/skip). */
  lastPlayerX: number;
  lastPlayerY: number;
  /** Last known room bounds. */
  worldW: number;
  worldH: number;
}

export interface CameraUpdateParams {
  px: number;
  py: number;
  vx?: number;
  vy?: number;
  aimAngle?: number;
  mouseActive?: boolean;
  facing?: 'left' | 'right' | number;
  worldW: number;
  worldH: number;
  /** Frame delta in milliseconds. */
  dtMs: number;
  /** Optional vertical bias in pixels (e.g. -16 to frame slightly above player feet). */
  verticalBias?: number;
}

export interface CameraUpdateResult {
  viewX: number;
  viewY: number;
  renderX: number;
  renderY: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  cutsceneActive: boolean;
  cutsceneLabel: string | null;
}

export type CameraConfigOptions = Partial<
  Pick<
    CameraState,
    'deadzoneW' | 'deadzoneH' | 'damping' | 'lookAheadDamping' | 'aimLookAheadDist'
  >
>;

let nextShakeSeed = 1;

const DEFAULT_DEADZONE_W = 72;
const DEFAULT_DEADZONE_H = 44;
const DEFAULT_DAMPING = 7.8;
const DEFAULT_LOOKAHEAD_DAMPING = 4.2;
const DEFAULT_AIM_LOOKAHEAD_DIST = 44;

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function sanitizeNonNegative(v: number | undefined, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : fallback;
}

function easeInOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Creates a fresh initialized CameraState with sensible defaults for 640x360 pixel art.
 */
export function createCameraState(options?: CameraConfigOptions): CameraState {
  return {
    x: 0,
    y: 0,
    focusX: VIEW_W * 0.5,
    focusY: VIEW_H * 0.5,
    lookAheadX: 0,
    lookAheadY: 0,
    deadzoneW: sanitizeNonNegative(options?.deadzoneW, DEFAULT_DEADZONE_W),
    deadzoneH: sanitizeNonNegative(options?.deadzoneH, DEFAULT_DEADZONE_H),
    damping: sanitizeNonNegative(options?.damping, DEFAULT_DAMPING),
    lookAheadDamping: sanitizeNonNegative(options?.lookAheadDamping, DEFAULT_LOOKAHEAD_DAMPING),
    aimLookAheadDist: sanitizeNonNegative(options?.aimLookAheadDist, DEFAULT_AIM_LOOKAHEAD_DIST),
    shakes: [],
    trauma: 0,
    shakeStrength: 1,
    shakeTime: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    cutscene: null,
    lastPlayerX: VIEW_W * 0.5,
    lastPlayerY: VIEW_H * 0.5,
    worldW: VIEW_W,
    worldH: VIEW_H,
  };
}

/**
 * Strictly clamps top-left camera coordinates inside room world bounds.
 */
export function clampCameraToWorld(
  x: number,
  y: number,
  worldW: number,
  worldH: number
): { x: number; y: number } {
  const safeWorldW = Number.isFinite(worldW) ? worldW : VIEW_W;
  const safeWorldH = Number.isFinite(worldH) ? worldH : VIEW_H;
  const maxX = Math.max(0, safeWorldW - VIEW_W);
  const maxY = Math.max(0, safeWorldH - VIEW_H);
  return {
    x: clamp(x, 0, maxX),
    y: clamp(y, 0, maxY),
  };
}

/**
 * Instantly snaps the camera onto the player (for room transitions and respawns).
 * Clears look-ahead drift and cancels any active cutscene.
 */
export function snapCameraToPlayer(
  cam: CameraState,
  px: number,
  py: number,
  worldW: number,
  worldH: number
): void {
  const safeWorldW = Number.isFinite(worldW)
    ? worldW
    : Number.isFinite(cam.worldW)
      ? cam.worldW
      : VIEW_W;
  const safeWorldH = Number.isFinite(worldH)
    ? worldH
    : Number.isFinite(cam.worldH)
      ? cam.worldH
      : VIEW_H;
  const safePx = Number.isFinite(px)
    ? px
    : Number.isFinite(cam.lastPlayerX)
      ? cam.lastPlayerX
      : VIEW_W * 0.5;
  const safePy = Number.isFinite(py)
    ? py
    : Number.isFinite(cam.lastPlayerY)
      ? cam.lastPlayerY
      : VIEW_H * 0.5;

  cam.worldW = safeWorldW;
  cam.worldH = safeWorldH;
  cam.lastPlayerX = safePx;
  cam.lastPlayerY = safePy;
  cam.focusX = safePx;
  cam.focusY = safePy;
  cam.lookAheadX = 0;
  cam.lookAheadY = 0;
  cam.cutscene = null;

  const clamped = clampCameraToWorld(
    safePx - VIEW_W * 0.5,
    safePy - VIEW_H * 0.5,
    safeWorldW,
    safeWorldH
  );
  cam.x = clamped.x;
  cam.y = clamped.y;
}

/**
 * Adds a shake layer (trauma-backed omnidirectional rumble or directional kick).
 */
export function addShake(
  cam: CameraState,
  power: number,
  durationMs: number,
  dirX?: number,
  dirY?: number
): void {
  if (isPixelcoreReducedMotion()) return;
  if (!Number.isFinite(power) || !Number.isFinite(durationMs) || power <= 0 || durationMs <= 0) {
    return;
  }

  let normDirX: number | undefined = undefined;
  let normDirY: number | undefined = undefined;
  if (dirX !== undefined || dirY !== undefined) {
    const dx = dirX !== undefined && Number.isFinite(dirX) ? dirX : 0;
    const dy = dirY !== undefined && Number.isFinite(dirY) ? dirY : 0;
    const len = Math.hypot(dx, dy);
    if (Number.isFinite(len) && len > 0.0001) {
      normDirX = dx / len;
      normDirY = dy / len;
    }
  }

  if (cam.shakes.length >= 16) {
    cam.shakes.shift();
  }

  cam.shakes.push({
    power,
    durationMs,
    elapsedMs: 0,
    dirX: normDirX,
    dirY: normDirY,
    seed: (nextShakeSeed++ * 1.6180339) % 100,
  });

  cam.trauma = clamp(cam.trauma + Math.min(0.6, power / 15), 0, 1);
}

/**
 * Starts a cinematic cutscene pan sequence through one or more world-space keyframes,
 * then smoothly pans back to the player.
 */
export function startCutscene(
  cam: CameraState,
  keyframes: CameraKeyframe[],
  returnMs = 680
): void {
  if (!Array.isArray(keyframes) || keyframes.length === 0) return;

  const safeStartX = Number.isFinite(cam.x) ? cam.x : 0;
  const safeStartY = Number.isFinite(cam.y) ? cam.y : 0;
  const fallbackWorldX = Number.isFinite(cam.lastPlayerX)
    ? cam.lastPlayerX
    : safeStartX + VIEW_W * 0.5;
  const fallbackWorldY = Number.isFinite(cam.lastPlayerY)
    ? cam.lastPlayerY
    : safeStartY + VIEW_H * 0.5;

  cam.x = safeStartX;
  cam.y = safeStartY;
  cam.cutscene = {
    active: true,
    keyframes: keyframes.map((kf) => ({
      ...kf,
      x: typeof kf.x === 'number' && Number.isFinite(kf.x) ? kf.x : fallbackWorldX,
      y: typeof kf.y === 'number' && Number.isFinite(kf.y) ? kf.y : fallbackWorldY,
      panMs: typeof kf.panMs === 'number' && Number.isFinite(kf.panMs) ? Math.max(0, kf.panMs) : 450,
      holdMs: typeof kf.holdMs === 'number' && Number.isFinite(kf.holdMs) ? Math.max(0, kf.holdMs) : 0,
    })),
    index: 0,
    phase: 'pan',
    elapsedMs: 0,
    startX: safeStartX,
    startY: safeStartY,
    returnMs: Number.isFinite(returnMs) ? Math.max(120, returnMs) : 450,
  };
}

/**
 * Returns true while a cinematic cutscene pan is in progress.
 */
export function isCutsceneActive(cam: CameraState): boolean {
  return Boolean(cam.cutscene?.active);
}

/**
 * Cancels the active cutscene and smoothly returns control to player tracking
 * (or snaps immediately when `snapImmediate` is true).
 */
export function skipCutscene(cam: CameraState, snapImmediate = false): void {
  if (!cam.cutscene) return;
  cam.cutscene = null;
  cam.focusX = cam.lastPlayerX;
  cam.focusY = cam.lastPlayerY;
  cam.lookAheadX = 0;
  cam.lookAheadY = 0;

  if (snapImmediate) {
    const clamped = clampCameraToWorld(
      cam.lastPlayerX - VIEW_W * 0.5,
      cam.lastPlayerY - VIEW_H * 0.5,
      cam.worldW,
      cam.worldH
    );
    cam.x = clamped.x;
    cam.y = clamped.y;
  }
}

/**
 * Sets accessibility camera shake strength multiplier (0..1).
 */
export function setCameraShakeStrength(cam: CameraState, strength: number): void {
  if (!Number.isFinite(strength)) return;
  cam.shakeStrength = clamp(strength, 0, 1);
  if (cam.shakeStrength <= 0) {
    cam.shakes = [];
    cam.trauma = 0;
    cam.shakeOffsetX = 0;
    cam.shakeOffsetY = 0;
  }
}

/**
 * Advances ONLY camera shake & trauma decay in real time (called during hit-stop freezes
 * so the camera shudders crisply and never stalls off-center!).
 */
export function stepCameraShakeOnly(
  cam: CameraState,
  dtMs: number
): { renderX: number; renderY: number; shakeOffsetX: number; shakeOffsetY: number } {
  if (!Number.isFinite(cam.x)) cam.x = 0;
  if (!Number.isFinite(cam.y)) cam.y = 0;
  const safeDtMs = clamp(dtMs, 0, 100);
  const { sx, sy } = stepShake(cam, safeDtMs, safeDtMs / 1000);
  const viewX = Math.round(cam.x);
  const viewY = Math.round(cam.y);
  return {
    renderX: viewX + sx,
    renderY: viewY + sy,
    shakeOffsetX: sx,
    shakeOffsetY: sy,
  };
}

/**
 * Updates shake layers and trauma decay, returning crisp pixel-rounded offsets.
 */
function stepShake(cam: CameraState, dtMs: number, dtSec: number): { sx: number; sy: number } {
  const safeDtMs = clamp(dtMs, 0, 100);
  const safeDtSec = Number.isFinite(dtSec) && dtSec >= 0 ? dtSec : safeDtMs / 1000;
  if (!Number.isFinite(cam.shakeTime)) cam.shakeTime = 0;
  if (!Number.isFinite(cam.trauma)) cam.trauma = 0;
  if (!Number.isFinite(cam.shakeStrength)) cam.shakeStrength = 1;

  cam.shakeTime += safeDtSec;
  cam.trauma = clamp(cam.trauma - safeDtSec * 1.85, 0, 1);

  if (cam.shakeStrength <= 0 || isPixelcoreReducedMotion()) {
    cam.shakes.length = 0;
    cam.trauma = 0;
    cam.shakeOffsetX = 0;
    cam.shakeOffsetY = 0;
    return { sx: 0, sy: 0 };
  }

  let rawX = 0;
  let rawY = 0;

  for (let i = cam.shakes.length - 1; i >= 0; i--) {
    const layer = cam.shakes[i];
    if (
      !layer ||
      !Number.isFinite(layer.elapsedMs) ||
      !Number.isFinite(layer.durationMs) ||
      layer.durationMs <= 0 ||
      !Number.isFinite(layer.power) ||
      !Number.isFinite(layer.seed)
    ) {
      cam.shakes.splice(i, 1);
      continue;
    }
    layer.elapsedMs += safeDtMs;
    if (layer.elapsedMs >= layer.durationMs) {
      cam.shakes.splice(i, 1);
      continue;
    }

    const remain = 1 - layer.elapsedMs / layer.durationMs;
    const decay = remain * remain;
    const amp = layer.power * decay;
    const t = layer.elapsedMs * 0.055 + layer.seed;

    if (
      layer.dirX !== undefined &&
      layer.dirY !== undefined &&
      Number.isFinite(layer.dirX) &&
      Number.isFinite(layer.dirY)
    ) {
      // Crisp directional kick + light perpendicular shudder
      const kick = Math.cos(layer.elapsedMs * 0.032) * amp;
      const perp = Math.sin(t * 2.1) * amp * 0.28;
      rawX += layer.dirX * kick - layer.dirY * perp;
      rawY += layer.dirY * kick + layer.dirX * perp;
    } else {
      // Layered pseudo-noise rumble (summed incommensurate sines — never noisy random buzz!)
      rawX += (Math.sin(t * 1.9) * 0.65 + Math.cos(t * 3.7) * 0.35) * amp;
      rawY += (Math.cos(t * 2.3) * 0.65 + Math.sin(t * 4.1) * 0.35) * amp;
    }
  }

  // Add subtle trauma² harmonic rumble when active
  if (cam.trauma > 0.01 && cam.shakes.length > 0) {
    const traumaAmp = cam.trauma * cam.trauma * 3.2;
    rawX += Math.sin(cam.shakeTime * 53.1) * traumaAmp;
    rawY += Math.cos(cam.shakeTime * 47.7) * traumaAmp;
  }

  // Guarantee clean rest snap when shake has finished
  if (cam.shakes.length === 0 && cam.trauma <= 0.01) {
    cam.trauma = 0;
    cam.shakeOffsetX = 0;
    cam.shakeOffsetY = 0;
    return { sx: 0, sy: 0 };
  }

  if (!Number.isFinite(rawX)) rawX = 0;
  if (!Number.isFinite(rawY)) rawY = 0;
  const strength = clamp(cam.shakeStrength, 0, 1);
  const sx = Math.round(clamp(rawX * strength, -22, 22));
  const sy = Math.round(clamp(rawY * strength, -18, 18));
  cam.shakeOffsetX = sx;
  cam.shakeOffsetY = sy;
  return { sx, sy };
}

/**
 * Advances the camera by one frame (handling cutscenes, deadzone follow,
 * velocity/aim look-ahead, world clamping, and layered screen shake).
 */
export function updateCamera(cam: CameraState, params: CameraUpdateParams): CameraUpdateResult {
  const {
    px,
    py,
    vx = 0,
    vy = 0,
    aimAngle,
    mouseActive = false,
    facing,
    worldW,
    worldH,
    dtMs,
    verticalBias = 0,
  } = params;

  const safeDtMs = Number.isFinite(dtMs) ? clamp(dtMs, 0, 100) : 0;
  const dtSec = safeDtMs / 1000;

  const safeWorldW = Number.isFinite(worldW)
    ? worldW
    : Number.isFinite(cam.worldW)
      ? cam.worldW
      : VIEW_W;
  const safeWorldH = Number.isFinite(worldH)
    ? worldH
    : Number.isFinite(cam.worldH)
      ? cam.worldH
      : VIEW_H;
  const safePx = Number.isFinite(px)
    ? px
    : Number.isFinite(cam.lastPlayerX)
      ? cam.lastPlayerX
      : VIEW_W * 0.5;
  const safePy = Number.isFinite(py)
    ? py
    : Number.isFinite(cam.lastPlayerY)
      ? cam.lastPlayerY
      : VIEW_H * 0.5;
  const safeVx = Number.isFinite(vx) ? vx : 0;
  const safeVy = Number.isFinite(vy) ? vy : 0;
  const safeVerticalBias = Number.isFinite(verticalBias) ? verticalBias : 0;

  cam.deadzoneW = sanitizeNonNegative(cam.deadzoneW, DEFAULT_DEADZONE_W);
  cam.deadzoneH = sanitizeNonNegative(cam.deadzoneH, DEFAULT_DEADZONE_H);
  cam.damping = sanitizeNonNegative(cam.damping, DEFAULT_DAMPING);
  cam.lookAheadDamping = sanitizeNonNegative(cam.lookAheadDamping, DEFAULT_LOOKAHEAD_DAMPING);
  cam.aimLookAheadDist = sanitizeNonNegative(cam.aimLookAheadDist, DEFAULT_AIM_LOOKAHEAD_DIST);

  if (!Number.isFinite(cam.focusX)) cam.focusX = safePx;
  if (!Number.isFinite(cam.focusY)) cam.focusY = safePy;
  if (!Number.isFinite(cam.lookAheadX)) cam.lookAheadX = 0;
  if (!Number.isFinite(cam.lookAheadY)) cam.lookAheadY = 0;
  if (!Number.isFinite(cam.x) || !Number.isFinite(cam.y)) {
    const fallbackCam = clampCameraToWorld(
      safePx - VIEW_W * 0.5,
      safePy - VIEW_H * 0.5,
      safeWorldW,
      safeWorldH
    );
    if (!Number.isFinite(cam.x)) cam.x = fallbackCam.x;
    if (!Number.isFinite(cam.y)) cam.y = fallbackCam.y;
  }

  cam.worldW = safeWorldW;
  cam.worldH = safeWorldH;
  cam.lastPlayerX = safePx;
  cam.lastPlayerY = safePy;

  let cutsceneLabel: string | null = null;

  if (cam.cutscene && cam.cutscene.active) {
    const cs = cam.cutscene;
    cs.elapsedMs += safeDtMs;

    if (cs.phase === 'pan') {
      const kf = cs.keyframes[cs.index];
      cutsceneLabel = kf.label ?? null;
      const target = clampCameraToWorld(
        kf.x - VIEW_W * 0.5,
        kf.y - VIEW_H * 0.5,
        safeWorldW,
        safeWorldH
      );
      const duration = Math.max(1, Number.isFinite(kf.panMs) ? kf.panMs : 1);
      const t = easeInOutCubic(cs.elapsedMs / duration);
      cam.x = cs.startX + (target.x - cs.startX) * t;
      cam.y = cs.startY + (target.y - cs.startY) * t;

      if (cs.elapsedMs >= duration) {
        cam.x = target.x;
        cam.y = target.y;
        cs.phase = 'hold';
        cs.elapsedMs = 0;
      }
    } else if (cs.phase === 'hold') {
      const kf = cs.keyframes[cs.index];
      cutsceneLabel = kf.label ?? null;
      const target = clampCameraToWorld(
        kf.x - VIEW_W * 0.5,
        kf.y - VIEW_H * 0.5,
        safeWorldW,
        safeWorldH
      );
      cam.x = target.x;
      cam.y = target.y;

      const holdDuration = Math.max(0, Number.isFinite(kf.holdMs) ? kf.holdMs : 0);
      if (cs.elapsedMs >= holdDuration) {
        cs.startX = cam.x;
        cs.startY = cam.y;
        cs.elapsedMs = 0;
        if (cs.index + 1 < cs.keyframes.length) {
          cs.index += 1;
          cs.phase = 'pan';
        } else {
          cs.phase = 'return';
        }
      }
    } else {
      // Smoothly return to player
      const playerTarget = clampCameraToWorld(
        safePx - VIEW_W * 0.5,
        safePy + safeVerticalBias - VIEW_H * 0.5,
        safeWorldW,
        safeWorldH
      );
      const duration = Math.max(1, Number.isFinite(cs.returnMs) ? cs.returnMs : 1);
      const t = easeInOutCubic(cs.elapsedMs / duration);
      cam.x = cs.startX + (playerTarget.x - cs.startX) * t;
      cam.y = cs.startY + (playerTarget.y - cs.startY) * t;

      if (cs.elapsedMs >= duration) {
        cam.x = playerTarget.x;
        cam.y = playerTarget.y;
        cam.focusX = safePx;
        cam.focusY = safePy;
        cam.lookAheadX = 0;
        cam.lookAheadY = 0;
        cam.cutscene = null;
      }
    }
  } else {
    // 1. Deadzone update: only move focus anchor when player exits the central deadzone
    const halfDzW = cam.deadzoneW * 0.5;
    const halfDzH = cam.deadzoneH * 0.5;

    if (safePx < cam.focusX - halfDzW) {
      cam.focusX = safePx + halfDzW;
    } else if (safePx > cam.focusX + halfDzW) {
      cam.focusX = safePx - halfDzW;
    }

    if (safePy < cam.focusY - halfDzH) {
      cam.focusY = safePy + halfDzH;
    } else if (safePy > cam.focusY + halfDzH) {
      cam.focusY = safePy - halfDzH;
    }

    // 2. Smooth velocity + mouse-aim look-ahead (damped separately to prevent aim jerks)
    const velLookX = clamp(safeVx * 14, -60, 60);
    const velLookY = clamp(safeVy * 5.5, -30, 30);

    let aimLookX = 0;
    let aimLookY = 0;
    if (mouseActive && aimAngle !== undefined && Number.isFinite(aimAngle)) {
      aimLookX = Math.cos(aimAngle) * cam.aimLookAheadDist;
      aimLookY = Math.sin(aimAngle) * (cam.aimLookAheadDist * 0.52);
    } else if (Math.abs(safeVx) < 0.25 && facing !== undefined) {
      const dir =
        typeof facing === 'number'
          ? Number.isFinite(facing)
            ? Math.sign(facing)
            : 0
          : facing === 'left'
          ? -1
          : 1;
      aimLookX = dir * 16;
    }

    const desiredLookX = clamp(velLookX * 0.72 + aimLookX, -88, 88);
    const desiredLookY = clamp(velLookY * 0.65 + aimLookY, -46, 46);

    const lookAlpha = 1 - Math.exp(-cam.lookAheadDamping * dtSec);
    cam.lookAheadX += (desiredLookX - cam.lookAheadX) * lookAlpha;
    cam.lookAheadY += (desiredLookY - cam.lookAheadY) * lookAlpha;

    // 3. Clamp desired camera target inside world bounds BEFORE damping so walls don't cause lag
    const desiredTopLeft = clampCameraToWorld(
      cam.focusX + cam.lookAheadX - VIEW_W * 0.5,
      cam.focusY + safeVerticalBias + cam.lookAheadY - VIEW_H * 0.5,
      safeWorldW,
      safeWorldH
    );

    // 4. Frame-rate independent exponential smoothing
    const followAlpha = 1 - Math.exp(-cam.damping * dtSec);
    cam.x += (desiredTopLeft.x - cam.x) * followAlpha;
    cam.y += (desiredTopLeft.y - cam.y) * followAlpha;
  }

  // Final world bounds clamp
  const clamped = clampCameraToWorld(cam.x, cam.y, safeWorldW, safeWorldH);
  cam.x = clamped.x;
  cam.y = clamped.y;

  // 5. Layered screen shake
  const { sx, sy } = stepShake(cam, safeDtMs, dtSec);

  const viewX = cam.x;
  const viewY = cam.y;
  const renderX = Math.round(viewX + sx);
  const renderY = Math.round(viewY + sy);

  return {
    viewX,
    viewY,
    renderX,
    renderY,
    shakeOffsetX: sx,
    shakeOffsetY: sy,
    cutsceneActive: isCutsceneActive(cam),
    cutsceneLabel,
  };
}

/**
 * Class wrapper around CameraState for callers preferring an object-oriented API.
 */
export class DungeonCamera {
  public readonly state: CameraState;

  constructor(options?: CameraConfigOptions) {
    this.state = createCameraState(options);
  }

  snapToPlayer(px: number, py: number, worldW: number, worldH: number): void {
    snapCameraToPlayer(this.state, px, py, worldW, worldH);
  }

  addShake(power: number, durationMs: number, dirX?: number, dirY?: number): void {
    addShake(this.state, power, durationMs, dirX, dirY);
  }

  startCutscene(keyframes: CameraKeyframe[], returnMs?: number): void {
    startCutscene(this.state, keyframes, returnMs);
  }

  isCutsceneActive(): boolean {
    return isCutsceneActive(this.state);
  }

  skipCutscene(snapImmediate = false): void {
    skipCutscene(this.state, snapImmediate);
  }

  update(params: CameraUpdateParams): CameraUpdateResult {
    return updateCamera(this.state, params);
  }
}
