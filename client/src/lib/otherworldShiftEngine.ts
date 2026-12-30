// ============================================================================
// 表里世界实时蜕变演出引擎 (Normal World <-> Bloody/Decayed Otherworld Engine)
// Shared across all 6 Supernatural / Horror Mystery Instances:
//   Snowstorm Manor · Midnight Zoo · Ghost Ship · Tidefog Lighthouse ·
//   Maple Night Parade · K404 Midnight Train
//
// Craftsmanship Rules:
//  - Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect.
//  - Crisp 16-bit integer pixel-art blood eclipse, peeling rust girders,
//    jagged wall fissures, dripping crimson stains, dangling iron chains,
//    blinking shadow eyes, anti-gravity ash embers, and reality-tear shockwaves.
//  - 100% local zero-latency WebAudio reality-shatter & industrial siren SFX.
//  - Smooth dt <= 0.045 clamping + deduplicated triggers (never repeats/snaps).
// ============================================================================

import { soundEngine } from './sound';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';
import { loadGameSettings } from './gameSettings';

export type OtherworldVariant =
  | 'manor'
  | 'zoo'
  | 'ship'
  | 'lighthouse'
  | 'maple'
  | 'train';

export interface OtherworldState {
  /** Whether currently shifted into the Otherworld (里世界) */
  active: boolean;
  /** Smoothed blend factor: 0 = 表世界 (Normal), 1 = 里世界 (Otherworld) */
  level: number;
  /** Target blend factor (0 or 1) */
  targetLevel: number;
  /** Elapsed time in current transition shockwave (seconds) */
  transitionT: number;
  /** Total duration of reality-tear shockwave (seconds) */
  transitionDur: number;
  /** Logical 640x360 epicenter of the mechanism that triggered the shift */
  epicenterX: number;
  epicenterY: number;
  /** Scene-specific decay motif */
  variant: OtherworldVariant;
  /** Brief dramatic banner displayed at top-center upon shift */
  bannerTitle: string;
  bannerSub: string;
  bannerTimer: number;
  bannerMaxTimer: number;
  /** Brief flash pulse on shift moment */
  flashAlpha: number;
  /** Deterministic glitch seed */
  seed: number;
  /** Last trigger timestamp to prevent double-click re-triggers */
  lastTriggerAt: number;
}

export interface OtherworldShiftConfig {
  toOtherworld: boolean;
  variant: OtherworldVariant;
  epicenterX?: number;
  epicenterY?: number;
  bannerTitle?: string;
  bannerSub?: string;
  durationSec?: number;
  silent?: boolean;
}

export function createOtherworldState(variant: OtherworldVariant = 'manor'): OtherworldState {
  return {
    active: false,
    level: 0,
    targetLevel: 0,
    transitionT: 99,
    transitionDur: 1.5,
    epicenterX: 320,
    epicenterY: 180,
    variant,
    bannerTitle: '',
    bannerSub: '',
    bannerTimer: 0,
    bannerMaxTimer: 3.4,
    flashAlpha: 0,
    seed: 404,
    lastTriggerAt: 0,
  };
}

export function resetOtherworldState(ow: OtherworldState): void {
  ow.active = false;
  ow.level = 0;
  ow.targetLevel = 0;
  ow.transitionT = 99;
  ow.bannerTimer = 0;
  ow.flashAlpha = 0;
}

// ----------------------------------------------------------------------------
// Zero-Latency Procedural WebAudio: Reality-Tear Siren + Sub-Bass Drop
// ----------------------------------------------------------------------------
const MAX_OW_VOICES = 10;
let owAudioCtx: AudioContext | null = null;
let owMasterGain: GainNode | null = null;
let owNoiseBuffer: AudioBuffer | null = null;
let owActiveVoices = 0;
const owVoiceReleaseTimers = new Set<number>();
let owHiddenSuspended = false;
let owDisposeGen = 0;
const owPendingResumeFns: Array<{ fn: (ctx: AudioContext) => void; at: number }> = [];
let owResumePromiseActive = false;
let owVisibilityCleanup: (() => void) | null = null;
let owVolumeCleanup: (() => void) | null = null;

function clearOwVoiceReleaseTimers(): void {
  if (typeof window !== 'undefined') {
    for (const id of owVoiceReleaseTimers) {
      window.clearTimeout(id);
    }
  }
  owVoiceReleaseTimers.clear();
}

function getOtherworldMasterGainValue(): number {
  try {
    if (soundEngine.isSfxMuted()) return 0;
    const v = soundEngine.getEffectiveSfxVolume();
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
  } catch {
    return 0;
  }
}

function syncOtherworldMasterGain(): void {
  if (!owAudioCtx || !owMasterGain || owAudioCtx.state === 'closed') return;
  const target = getOtherworldMasterGainValue();
  const now = owAudioCtx.currentTime;
  try {
    owMasterGain.gain.cancelScheduledValues(now);
    owMasterGain.gain.setTargetAtTime(target, now, 0.012);
  } catch {
    try {
      owMasterGain.gain.value = target;
    } catch {
      // Ignore closed AudioParam errors
    }
  }
}

function bindOtherworldVolumeListener(): void {
  if (typeof window === 'undefined' || owVolumeCleanup) return;
  const onSfxVolumeChanged = () => {
    syncOtherworldMasterGain();
  };
  window.addEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
  owVolumeCleanup = () => {
    window.removeEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
  };
}

function bindOtherworldVisibilityListener(): void {
  if (typeof document === 'undefined' || owVisibilityCleanup) return;
  const onVisibilityChange = () => {
    if (document.hidden) {
      if (owAudioCtx && owAudioCtx.state === 'running') {
        const ctx = owAudioCtx;
        owHiddenSuspended = true;
        try {
          const res = ctx.suspend();
          if (res && typeof res.then === 'function') {
            res
              .then(() => {
                const isResumable =
                  ctx.state === 'suspended' || (ctx.state as string) === 'interrupted';
                if (
                  typeof document !== 'undefined' &&
                  !document.hidden &&
                  ctx === owAudioCtx &&
                  isResumable
                ) {
                  owHiddenSuspended = false;
                  if (getOtherworldMasterGainValue() > 0.001) {
                    try {
                      ctx.resume().catch(() => {});
                    } catch {
                      // Ignore resume errors
                    }
                  }
                }
              })
              .catch(() => {});
          }
        } catch {
          // Ignore suspend errors
        }
      }
      return;
    }
    if (
      owAudioCtx &&
      owHiddenSuspended &&
      (owAudioCtx.state === 'suspended' ||
        (owAudioCtx.state as string) === 'interrupted') &&
      getOtherworldMasterGainValue() > 0.001
    ) {
      owHiddenSuspended = false;
      try {
        owAudioCtx.resume().catch(() => {});
      } catch {
        // Ignore resume errors
      }
    } else {
      owHiddenSuspended = false;
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  owVisibilityCleanup = () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

function getOtherworldAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (getOtherworldMasterGainValue() <= 0.001) return null;
  bindOtherworldVisibilityListener();
  bindOtherworldVolumeListener();
  try {
    if (owAudioCtx && owAudioCtx.state === 'closed') {
      clearOwVoiceReleaseTimers();
      owActiveVoices = 0;
      owAudioCtx = null;
      owMasterGain = null;
      owNoiseBuffer = null;
      owHiddenSuspended = false;
    }
    if (!owAudioCtx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      try {
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(getOtherworldMasterGainValue(), ctx.currentTime);
        masterGain.connect(ctx.destination);
        owAudioCtx = ctx;
        owMasterGain = masterGain;
      } catch {
        owAudioCtx = null;
        owMasterGain = null;
        try {
          void ctx.close().catch(() => {});
        } catch {
          // Ignore close errors
        }
        return null;
      }
    }
    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      (owAudioCtx.state === 'suspended' ||
        (owAudioCtx.state as string) === 'interrupted')
    ) {
      owAudioCtx.resume().catch(() => {});
    }
    return owAudioCtx;
  } catch {
    return null;
  }
}

/** Releases visibility & volume listeners, masterGain, and closes the Otherworld shift AudioContext. */
export function disposeOtherworldAudio(): void {
  owDisposeGen += 1;
  owPendingResumeFns.length = 0;
  owResumePromiseActive = false;
  clearOwVoiceReleaseTimers();
  owActiveVoices = 0;
  owNoiseBuffer = null;
  if (owVisibilityCleanup) {
    owVisibilityCleanup();
    owVisibilityCleanup = null;
  }
  if (owVolumeCleanup) {
    owVolumeCleanup();
    owVolumeCleanup = null;
  }
  owHiddenSuspended = false;
  if (owMasterGain) {
    try {
      owMasterGain.disconnect();
    } catch {
      // Ignore teardown errors
    }
    owMasterGain = null;
  }
  if (owAudioCtx) {
    const ctxToClose = owAudioCtx;
    owAudioCtx = null;
    if (ctxToClose.state !== 'closed') {
      try {
        void ctxToClose.close().catch(() => {});
      } catch {
        // Ignore teardown errors
      }
    }
  }
}

export const dispose = disposeOtherworldAudio;

function withRunningCtx(
  ctx: AudioContext | null,
  fn: (runningCtx: AudioContext) => void
): void {
  if (!ctx || ctx !== owAudioCtx || ctx.state === 'closed') return;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (ctx.state === 'running') {
    fn(ctx);
    return;
  }
  if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
    owPendingResumeFns.push({ fn, at: Date.now() });
    if (owPendingResumeFns.length > 3) {
      owPendingResumeFns.shift();
    }
    if (owResumePromiseActive) return;
    const gen = owDisposeGen;
    owResumePromiseActive = true;
    try {
      ctx
        .resume()
        .then(() => {
          owResumePromiseActive = false;
          const queued = owPendingResumeFns.splice(0);
          if (
            owDisposeGen === gen &&
            owAudioCtx === ctx &&
            owMasterGain !== null &&
            !(typeof document !== 'undefined' && document.hidden) &&
            ctx.state === 'running' &&
            getOtherworldMasterGainValue() > 0.001
          ) {
            const nowMs = Date.now();
            for (const item of queued) {
              if (nowMs - item.at <= 300) {
                item.fn(ctx);
              }
            }
          }
        })
        .catch(() => {
          owResumePromiseActive = false;
          owPendingResumeFns.length = 0;
        });
    } catch {
      owResumePromiseActive = false;
      owPendingResumeFns.length = 0;
    }
  }
}

function getOtherworldNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (owNoiseBuffer && owNoiseBuffer.sampleRate === ctx.sampleRate) {
    return owNoiseBuffer;
  }
  const dur = 0.42;
  const count = Math.max(1024, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, count, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < count; i++) {
    const env = Math.pow(1 - i / count, 1.5);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  owNoiseBuffer = buf;
  return buf;
}

function tryAcquireOwVoice(durationSec: number): (() => void) | null {
  if (owActiveVoices >= MAX_OW_VOICES) return null;
  const gen = owDisposeGen;
  owActiveVoices += 1;
  let released = false;
  let timerId: number | null = null;
  const release = () => {
    if (released) return;
    released = true;
    if (timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerId);
      owVoiceReleaseTimers.delete(timerId);
      timerId = null;
    }
    if (owDisposeGen === gen) {
      owActiveVoices = Math.max(0, owActiveVoices - 1);
    }
  };
  if (typeof window !== 'undefined') {
    const safetyMs = Math.max(150, Math.ceil((Math.max(0.05, durationSec) + 0.35) * 1000));
    timerId = window.setTimeout(() => {
      if (timerId !== null) {
        owVoiceReleaseTimers.delete(timerId);
        timerId = null;
      }
      release();
    }, safetyMs);
    owVoiceReleaseTimers.add(timerId);
  }
  return release;
}

function disconnectOwNodesOnEnded(
  source: AudioScheduledSourceNode,
  nodes: AudioNode[],
  onRelease?: () => void
): void {
  source.onended = () => {
    onRelease?.();
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
  };
}

export function playOtherworldShiftSfx(entering: boolean): void {
  const vol = getOtherworldMasterGainValue();
  if (vol <= 0.001) return;
  withRunningCtx(getOtherworldAudioCtx(), (ctx) => {
    syncOtherworldMasterGain();
    const dest = owMasterGain ?? ctx.destination;
    const voiceScale = owMasterGain ? 1 : vol;
    try {
      const now = ctx.currentTime;

      if (entering) {
        // 1. Sub-bass reality collapse drop (110Hz -> 32Hz)
        const subRelease = tryAcquireOwVoice(1.2);
        if (subRelease) {
          let sub: OscillatorNode | null = null;
          let subGain: GainNode | null = null;
          try {
            sub = ctx.createOscillator();
            subGain = ctx.createGain();
            sub.type = 'sine';
            sub.frequency.setValueAtTime(118, now);
            sub.frequency.exponentialRampToValueAtTime(32, now + 0.95);
            subGain.gain.setValueAtTime(0.001, now);
            subGain.gain.linearRampToValueAtTime(voiceScale * 0.42, now + 0.04);
            subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
            sub.connect(subGain);
            subGain.connect(dest);
            disconnectOwNodesOnEnded(sub, [sub, subGain], subRelease);
            sub.start(now);
            sub.stop(now + 1.2);
          } catch {
            subRelease();
            try { sub?.disconnect(); } catch { /* ignore */ }
            try { subGain?.disconnect(); } catch { /* ignore */ }
          }
        }

        // 2. Dissonant iron air-raid siren swell (tritone sawtooth filtered)
        for (const [fStart, fPeak, fEnd, amp] of [
          [185, 311, 146, 0.13],
          [262, 440, 207, 0.09],
        ] as const) {
          const sirenRelease = tryAcquireOwVoice(1.45);
          if (!sirenRelease) break;
          let osc: OscillatorNode | null = null;
          let filt: BiquadFilterNode | null = null;
          let g: GainNode | null = null;
          try {
            osc = ctx.createOscillator();
            filt = ctx.createBiquadFilter();
            g = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(fStart, now);
            osc.frequency.linearRampToValueAtTime(fPeak, now + 0.35);
            osc.frequency.exponentialRampToValueAtTime(fEnd, now + 1.35);
            filt.type = 'bandpass';
            filt.frequency.setValueAtTime(720, now);
            filt.Q.setValueAtTime(2.6, now);
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(voiceScale * amp, now + 0.14);
            g.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
            osc.connect(filt);
            filt.connect(g);
            g.connect(dest);
            disconnectOwNodesOnEnded(osc, [osc, filt, g], sirenRelease);
            osc.start(now);
            osc.stop(now + 1.45);
          } catch {
            sirenRelease();
            try { osc?.disconnect(); } catch { /* ignore */ }
            try { filt?.disconnect(); } catch { /* ignore */ }
            try { g?.disconnect(); } catch { /* ignore */ }
          }
        }

        // 3. Reality-tear static crackle burst (cached 0.42s buffer per sampleRate)
        const noiseRelease = tryAcquireOwVoice(0.45);
        if (noiseRelease) {
          let noise: AudioBufferSourceNode | null = null;
          let hp: BiquadFilterNode | null = null;
          let ng: GainNode | null = null;
          try {
            const dur = 0.42;
            const buf = getOtherworldNoiseBuffer(ctx);
            noise = ctx.createBufferSource();
            noise.buffer = buf;
            hp = ctx.createBiquadFilter();
            hp.type = 'bandpass';
            hp.frequency.setValueAtTime(1650, now);
            hp.Q.setValueAtTime(0.9, now);
            ng = ctx.createGain();
            ng.gain.setValueAtTime(voiceScale * 0.28, now);
            ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
            noise.connect(hp);
            hp.connect(ng);
            ng.connect(dest);
            disconnectOwNodesOnEnded(noise, [noise, hp, ng], noiseRelease);
            noise.start(now);
          } catch {
            noiseRelease();
            try { noise?.disconnect(); } catch { /* ignore */ }
            try { hp?.disconnect(); } catch { /* ignore */ }
            try { ng?.disconnect(); } catch { /* ignore */ }
          }
        }
      } else {
        // Returning to Normal World: crystalline harmonic chime + pressure release
        for (const [freq, delay, amp] of [
          [392, 0.0, 0.14],
          [523.25, 0.09, 0.14],
          [659.25, 0.18, 0.12],
        ] as const) {
          const chimeRelease = tryAcquireOwVoice(delay + 0.6);
          if (!chimeRelease) break;
          let osc: OscillatorNode | null = null;
          let g: GainNode | null = null;
          try {
            osc = ctx.createOscillator();
            g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now + delay);
            g.gain.setValueAtTime(0.001, now + delay);
            g.gain.linearRampToValueAtTime(voiceScale * amp, now + delay + 0.04);
            g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.55);
            osc.connect(g);
            g.connect(dest);
            disconnectOwNodesOnEnded(osc, [osc, g], chimeRelease);
            osc.start(now + delay);
            osc.stop(now + delay + 0.6);
          } catch {
            chimeRelease();
            try { osc?.disconnect(); } catch { /* ignore */ }
            try { g?.disconnect(); } catch { /* ignore */ }
          }
        }
      }
    } catch {
      // Guard against WebAudio InvalidStateError in suspended/closed contexts
    }
  });
}

/**
 * Trigger an instant Normal <-> Otherworld reality shift!
 * Deduplicated so clicking the same mechanism twice will never re-fire or stutter.
 */
export function triggerOtherworldShift(
  ow: OtherworldState,
  cfg: OtherworldShiftConfig
): boolean {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nextTarget = cfg.toOtherworld ? 1 : 0;
  if (ow.targetLevel === nextTarget && now - ow.lastTriggerAt < 1200) {
    return false;
  }
  if (ow.active === cfg.toOtherworld && Math.abs(ow.level - nextTarget) < 0.05) {
    return false;
  }

  ow.active = cfg.toOtherworld;
  ow.targetLevel = nextTarget;
  ow.variant = cfg.variant;
  ow.epicenterX =
    typeof cfg.epicenterX === 'number' && Number.isFinite(cfg.epicenterX)
      ? cfg.epicenterX
      : 320;
  ow.epicenterY =
    typeof cfg.epicenterY === 'number' && Number.isFinite(cfg.epicenterY)
      ? cfg.epicenterY
      : 180;
  ow.transitionT = 0;
  const rawDuration =
    typeof cfg.durationSec === 'number' && Number.isFinite(cfg.durationSec)
      ? cfg.durationSec
      : 1.45;
  ow.transitionDur = Math.max(1.0, rawDuration);
  ow.bannerTitle =
    cfg.bannerTitle ??
    (cfg.toOtherworld ? '【里世界降临 · 血月侵蚀】' : '【表世界回归 · 空间稳固】');
  ow.bannerSub =
    cfg.bannerSub ??
    (cfg.toOtherworld
      ? '天色骤暗，四周建筑瞬间锈蚀破败，暗影中的真影正在苏醒……'
      : '刺耳的蜂鸣退去，腐朽的血斑如潮水般剥落消散。');
  ow.bannerMaxTimer = 3.5;
  ow.bannerTimer = ow.bannerMaxTimer;
  ow.flashAlpha = cfg.toOtherworld ? 0.68 : 0.42;
  ow.seed = (ow.seed + 79) % 9973;
  ow.lastTriggerAt = now;

  if (!cfg.silent) {
    playOtherworldShiftSfx(cfg.toOtherworld);
  }
  return true;
}

/** Advance Otherworld transition & decay timers each animation frame. */
export function stepOtherworldState(ow: OtherworldState, rawDt: number): void {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return;
  const dt = Math.min(0.045, rawDt);
  if (ow.transitionT < ow.transitionDur) {
    ow.transitionT = Math.min(ow.transitionDur, ow.transitionT + dt);
  }
  // Smooth fast ramp: ~0.65s full visual collapse into Otherworld!
  const speed = ow.targetLevel > ow.level ? 1.85 : 1.6;
  if (ow.level < ow.targetLevel) {
    ow.level = Math.min(ow.targetLevel, ow.level + dt * speed);
  } else if (ow.level > ow.targetLevel) {
    ow.level = Math.max(ow.targetLevel, ow.level - dt * speed);
  }
  if (ow.bannerTimer > 0) {
    ow.bannerTimer = Math.max(0, ow.bannerTimer - dt);
  }
  if (ow.flashAlpha > 0) {
    ow.flashAlpha = Math.max(0, ow.flashAlpha - dt * 2.4);
  }
}

// ----------------------------------------------------------------------------
// Deterministic pseudo-random helper for crisp pixel cracks & stains
// ----------------------------------------------------------------------------
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function drawPixelBorderRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  t = 1
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, t);
  ctx.fillRect(x, y + h - t, w, t);
  ctx.fillRect(x, y, t, h);
  ctx.fillRect(x + w - t, y, t, h);
}

function drawJaggedPixelCrack(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  steps: number,
  dirX: number,
  dirY: number,
  seed: number,
  alpha: number
): void {
  let x = Math.round(startX);
  let y = Math.round(startY);
  for (let i = 0; i < steps; i++) {
    const jitterX = Math.round((hash01(seed + i * 3.1) - 0.5) * 8);
    const jitterY = Math.round((hash01(seed + i * 7.3) - 0.5) * 6);
    const nx = x + Math.round(dirX * 7) + jitterX;
    const ny = y + Math.round(dirY * 7) + jitterY;
    const segSteps = Math.max(Math.abs(nx - x), Math.abs(ny - y), 1);
    for (let s = 0; s <= segSteps; s += 2) {
      const px = Math.round(x + ((nx - x) * s) / segSteps);
      const py = Math.round(y + ((ny - y) * s) / segSteps);
      ctx.fillStyle = `rgba(10, 4, 8, ${(0.82 * alpha).toFixed(3)})`;
      ctx.fillRect(px, py, 2, 2);
      if (i % 2 === 0) {
        ctx.fillStyle = `rgba(153, 27, 27, ${(0.48 * alpha).toFixed(3)})`;
        ctx.fillRect(px + 1, py + 1, 2, 1);
      }
    }
    x = nx;
    y = ny;
  }
}

function drawDanglingRustChain(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  length: number,
  t: number,
  phase: number,
  alpha: number
): void {
  const sway = Math.sin(t * 1.45 + phase) * 4.5;
  const links = Math.floor(length / 7);
  for (let i = 0; i < links; i++) {
    const frac = i / Math.max(1, links);
    const lx = Math.round(anchorX + sway * frac * frac);
    const ly = i * 7;
    const w = i % 2 === 0 ? 4 : 2;
    const ox = i % 2 === 0 ? -2 : -1;
    ctx.fillStyle = `rgba(38, 18, 18, ${(0.88 * alpha).toFixed(3)})`;
    ctx.fillRect(lx + ox, ly, w, 6);
    ctx.fillStyle = `rgba(124, 45, 18, ${(0.72 * alpha).toFixed(3)})`;
    ctx.fillRect(lx + ox, ly, 1, 4);
  }
  // Rusted hook at bottom of chain
  const hx = Math.round(anchorX + sway);
  const hy = links * 7;
  ctx.fillStyle = `rgba(127, 29, 29, ${(0.85 * alpha).toFixed(3)})`;
  ctx.fillRect(hx - 2, hy, 4, 3);
  ctx.fillRect(hx + 1, hy + 2, 2, 4);
  ctx.fillRect(hx - 1, hy + 5, 3, 2);
}

const otherworldGradientCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();
const MAX_OTHERWORLD_GRADIENTS_PER_CTX = 24;

function getCachedOtherworldGradient(
  ctx: CanvasRenderingContext2D,
  key: string,
  build: (c: CanvasRenderingContext2D) => CanvasGradient
): CanvasGradient {
  let map = otherworldGradientCache.get(ctx);
  if (!map) {
    map = new Map<string, CanvasGradient>();
    otherworldGradientCache.set(ctx, map);
  }
  const existing = map.get(key);
  if (existing) {
    map.delete(key);
    map.set(key, existing);
    return existing;
  }
  if (map.size >= MAX_OTHERWORLD_GRADIENTS_PER_CTX) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) {
      map.delete(oldest);
    }
  }
  const grad = build(ctx);
  map.set(key, grad);
  return grad;
}

/**
 * Render the full-screen 16-bit Otherworld transformation overlay directly on top of
 * any 640x360 logical scene canvas (called INSIDE the canvas frame before HUD/bubbles!).
 *
 * Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect.
 */
export function renderOtherworldOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  ow: OtherworldState,
  opts?: { reducedMotion?: boolean }
): void {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return;
  const lv = ow.level;
  const inTrans = ow.transitionT < ow.transitionDur;
  if (lv <= 0.004 && !inTrans && ow.bannerTimer <= 0 && ow.flashAlpha <= 0.004) {
    return;
  }
  const reducedMotion = opts?.reducedMotion ?? isPixelcoreReducedMotion();
  const safeT = Number.isFinite(t) ? Math.max(0, t) : 0;
  const animT = reducedMotion ? 0 : safeT;

  ctx.save();
  try {
  // ── LAYER 1: Instant Sky Darkening + Blood-Eclipse Sky Vault ──────────────
  if (lv > 0.01) {
    // Oppressive crimson-charcoal sky & upper ceiling darkening (cached unit-alpha gradient)
    const skyH = Math.round(h * 0.62);
    const skyGrad = getCachedOtherworldGradient(ctx, `sky:${skyH}`, (c) => {
      const g = c.createLinearGradient(0, 0, 0, skyH);
      g.addColorStop(0, 'rgba(14, 2, 8, 0.78)');
      g.addColorStop(0.45, 'rgba(48, 6, 16, 0.44)');
      g.addColorStop(1, 'rgba(18, 4, 10, 0)');
      return g;
    });
    const prevSkyAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevSkyAlpha * lv;
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, skyH);
    ctx.globalAlpha = prevSkyAlpha;

    // Overall desaturated crimson-abyss mood wash (preserves crisp character visibility!)
    ctx.fillStyle = `rgba(42, 4, 14, ${(0.22 * lv).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);

    // Pixelated Bleeding Eclipse Moon in upper sky (visible in outdoor/windowed top zone)
    const moonX = ow.variant === 'lighthouse' || ow.variant === 'ship' ? Math.round(w * 0.78) : Math.round(w * 0.5);
    const moonY = 38;
    const moonR = ow.variant === 'maple' || ow.variant === 'ship' ? 22 : 17;
    // Stepped pixel halo
    for (let dy = -moonR - 5; dy <= moonR + 5; dy += 2) {
      for (let dx = -moonR - 5; dx <= moonR + 5; dx += 2) {
        const d = Math.hypot(dx, dy);
        if (d <= moonR + 5 && d > moonR) {
          ctx.fillStyle = `rgba(185, 28, 28, ${(0.26 * lv).toFixed(3)})`;
          ctx.fillRect(moonX + dx, moonY + dy, 2, 2);
        } else if (d <= moonR && d > moonR - 3) {
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.86 * lv).toFixed(3)})`;
          ctx.fillRect(moonX + dx, moonY + dy, 2, 2);
        } else if (d <= moonR - 3) {
          ctx.fillStyle = `rgba(14, 3, 9, ${(0.92 * lv).toFixed(3)})`;
          ctx.fillRect(moonX + dx, moonY + dy, 2, 2);
        }
      }
    }
    // Bleeding vertical crimson streaks dripping from the eclipse moon
    for (let s = 0; s < 5; s++) {
      const sx = moonX - moonR + 4 + s * Math.round((moonR * 1.7) / 4);
      const dripLen = 10 + Math.round(((animT * 14 + s * 11) % 24));
      ctx.fillStyle = `rgba(153, 27, 27, ${(0.58 * lv).toFixed(3)})`;
      ctx.fillRect(sx, moonY + moonR - 2, 2, dripLen);
    }

    // ── LAYER 2: Architectural Decay, Rust Girders, Cracks & Blood Trails ──
    // Top & side rusted industrial iron grating / decayed framing
    const borderThick = 10;
    ctx.fillStyle = `rgba(28, 10, 12, ${(0.76 * lv).toFixed(3)})`;
    ctx.fillRect(0, 0, w, borderThick);
    ctx.fillRect(0, 0, borderThick, h);
    ctx.fillRect(w - borderThick, 0, borderThick, h);
    // Rust rivets & flaking crimson corrosion along frame
    for (let x = 6; x < w; x += 20) {
      ctx.fillStyle = `rgba(124, 45, 18, ${(0.74 * lv).toFixed(3)})`;
      ctx.fillRect(x, 3, 4, 4);
      if (hash01(x * 0.17 + ow.seed) > 0.45) {
        const rustDrop = 6 + Math.round(hash01(x * 0.31) * 18);
        ctx.fillStyle = `rgba(127, 29, 29, ${(0.62 * lv).toFixed(3)})`;
        ctx.fillRect(x + 1, borderThick, 2, rustDrop);
      }
    }

    // Dangling rusted iron chains swaying from ceiling rafters
    const chainSpecs =
      ow.variant === 'ship' || ow.variant === 'train'
        ? [
            [44, 72, 0.3],
            [148, 52, 1.4],
            [496, 60, 2.2],
            [596, 84, 3.1],
          ]
        : [
            [36, 68, 0.5],
            [118, 44, 1.8],
            [522, 48, 2.6],
            [604, 76, 0.9],
          ];
    for (const [cx, clen, cphase] of chainSpecs) {
      drawDanglingRustChain(ctx, cx, clen, animT, cphase, lv);
    }

    // Jagged fractured wall fissures creeping inward from edges & corners
    drawJaggedPixelCrack(ctx, 18, 36, 8, 1.1, 0.9, ow.seed + 1, lv);
    drawJaggedPixelCrack(ctx, w - 22, 42, 8, -1.1, 0.85, ow.seed + 19, lv);
    drawJaggedPixelCrack(ctx, 26, h - 54, 7, 1.2, -0.45, ow.seed + 37, lv);
    drawJaggedPixelCrack(ctx, w - 28, h - 48, 7, -1.2, -0.5, ow.seed + 53, lv);

    // Dried & fresh crimson blood splatters + floor trails (strictly non-blocking margins & lower walkway)
    const stains = [
      [58, h - 38, 28, 7],
      [182, h - 22, 34, 6],
      [442, h - 28, 32, 6],
      [554, h - 42, 26, 7],
      [88, 108, 14, 24],
      [540, 114, 12, 26],
    ];
    for (let i = 0; i < stains.length; i++) {
      const [sx, sy, sw, sh] = stains[i];
      ctx.fillStyle = `rgba(96, 12, 20, ${(0.64 * lv).toFixed(3)})`;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = `rgba(153, 27, 27, ${(0.56 * lv).toFixed(3)})`;
      ctx.fillRect(sx + 3, sy + 1, Math.max(4, sw - 6), Math.max(2, sh - 2));
      // Dripping tail
      if (i >= 4) {
        const dripH = 12 + Math.round(Math.sin(animT * 1.2 + i) * 3);
        ctx.fillStyle = `rgba(185, 28, 28, ${(0.58 * lv).toFixed(3)})`;
        ctx.fillRect(sx + 5, sy + sh, 2, dripH);
      }
    }

    // Variant-specific supernatural signature detail
    if (ow.variant === 'maple') {
      // Fluttering crimson curse-talismans hanging along the top eaves
      for (let i = 0; i < 6; i++) {
        const tx = 72 + i * 96;
        const sway = Math.round(Math.sin(animT * 2.4 + i) * 3);
        ctx.fillStyle = `rgba(254, 226, 226, ${(0.78 * lv).toFixed(3)})`;
        ctx.fillRect(tx + sway, 14, 8, 18);
        ctx.fillStyle = `rgba(185, 28, 28, ${(0.92 * lv).toFixed(3)})`;
        ctx.fillRect(tx + sway + 2, 17, 4, 2);
        ctx.fillRect(tx + sway + 3, 20, 2, 8);
        ctx.fillRect(tx + sway + 1, 24, 6, 2);
      }
    } else if (ow.variant === 'zoo') {
      // Cracked glass fracture webs across aquarium edges
      drawJaggedPixelCrack(ctx, 160, 16, 7, 0.4, 1.3, ow.seed + 71, lv);
      drawJaggedPixelCrack(ctx, 470, 16, 7, -0.4, 1.3, ow.seed + 89, lv);
    }

    // ── LAYER 3: Blinking Shadow Eyes Peering from Dark Corners ───────────
    const eyeSpots: Array<[number, number, string, number]> = [
      [26, 86, '#ef4444', 0.2],
      [w - 40, 92, '#f87171', 1.7],
      [30, 198, '#fbbf24', 2.9],
      [w - 42, 188, '#ef4444', 4.1],
      [92, 46, '#fca5a5', 5.0],
      [w - 108, 50, '#ef4444', 3.4],
    ];
    for (const [ex, ey, col, phase] of eyeSpots) {
      const blinkCycle = (animT * 0.55 + phase) % 4.5;
      const open = blinkCycle > 0.18;
      if (!open) continue;
      ctx.fillStyle = `rgba(8, 2, 6, ${(0.8 * lv).toFixed(3)})`;
      ctx.fillRect(ex - 2, ey - 2, 15, 7);
      const prevEyeAlpha = ctx.globalAlpha;
      ctx.fillStyle = col;
      ctx.globalAlpha = prevEyeAlpha * 0.85 * lv;
      ctx.fillRect(ex, ey, 4, 3);
      ctx.fillRect(ex + 7, ey, 4, 3);
      ctx.fillStyle = '#09030a';
      ctx.fillRect(ex + 1, ey + 1, 2, 1);
      ctx.fillRect(ex + 8, ey + 1, 2, 1);
      ctx.globalAlpha = prevEyeAlpha;
    }

    // ── LAYER 4: Anti-Gravity Blood-Ash & Reality Embers (drifting UPWARD) ─
    if (loadGameSettings().weatherParticlesEnabled) {
      const emberCount = 26;
      for (let i = 0; i < emberCount; i++) {
        const rx = hash01(i * 19.3 + ow.seed);
        const speedY = 18 + hash01(i * 7.7) * 28;
        const py = h - (((animT * speedY + hash01(i * 3.9) * h) % (h + 20)) - 10);
        const px = Math.round((rx * w + Math.sin(animT * 1.7 + i) * 14 + w) % w);
        const sz = i % 3 === 0 ? 3 : 2;
        ctx.fillStyle =
          i % 4 === 0
            ? `rgba(248, 113, 113, ${(0.82 * lv).toFixed(3)})`
            : `rgba(203, 213, 225, ${(0.45 * lv).toFixed(3)})`;
        ctx.fillRect(px, Math.round(py), sz, sz);
      }
    }

    // Subtle dead-bulb strobe flicker every ~5s (gated under reduced motion)
    if (!reducedMotion) {
      const flickerWave = Math.sin(animT * 27.3) * Math.sin(animT * 7.1);
      if (flickerWave > 0.92) {
        ctx.fillStyle = `rgba(8, 2, 8, ${(0.34 * lv).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    // Edge blood-vignette frames (cached unit-alpha gradients — zero shadowBlur!)
    const vTop = getCachedOtherworldGradient(ctx, 'vTop:38', (c) => {
      const g = c.createLinearGradient(0, 0, 0, 38);
      g.addColorStop(0, 'rgba(18, 2, 8, 0.72)');
      g.addColorStop(1, 'rgba(18, 2, 8, 0)');
      return g;
    });
    const vBot = getCachedOtherworldGradient(ctx, `vBot:${h}`, (c) => {
      const g = c.createLinearGradient(0, h - 42, 0, h);
      g.addColorStop(0, 'rgba(18, 2, 8, 0)');
      g.addColorStop(1, 'rgba(18, 2, 8, 0.76)');
      return g;
    });
    const prevVigAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevVigAlpha * lv;
    ctx.fillStyle = vTop;
    ctx.fillRect(0, 0, w, 38);
    ctx.fillStyle = vBot;
    ctx.fillRect(0, h - 42, w, 42);
    ctx.globalAlpha = prevVigAlpha;
  }

  // ── LAYER 5: Instant Reality-Tear Shockwave & Glitch Slice Pass ───────────
  if (inTrans) {
    const p = ow.transitionT / ow.transitionDur;
    const invP = 1 - p;
    // Expanding stepped pixel ring from mechanism epicenter
    const radius = p * Math.hypot(w, h) * 0.95;
    const ringPoints = 48;
    const ringCol = ow.active ? `rgba(239, 68, 68, ${(0.88 * invP).toFixed(3)})` : `rgba(56, 189, 248, ${(0.82 * invP).toFixed(3)})`;
    ctx.fillStyle = ringCol;
    for (let i = 0; i < ringPoints; i++) {
      const ang = (i / ringPoints) * Math.PI * 2;
      const rx = Math.round(ow.epicenterX + Math.cos(ang) * radius);
      const ry = Math.round(ow.epicenterY + Math.sin(ang) * radius);
      ctx.fillRect(rx - 3, ry - 3, 6, 6);
    }

    // Horizontal scanline reality-tear bars during first 55% of transition
    if (!reducedMotion && p < 0.55) {
      const tearStrength = (1 - p / 0.55);
      for (let i = 0; i < 9; i++) {
        const ty = Math.round(hash01(i * 11.7 + Math.floor(animT * 24)) * h);
        const th = 2 + Math.round(hash01(i * 5.3) * 7);
        const tw = 80 + Math.round(hash01(i * 9.1) * 260);
        const tx = Math.round(hash01(i * 13.3 + Math.floor(animT * 18)) * (w - tw));
        ctx.fillStyle =
          i % 2 === 0
            ? `rgba(220, 38, 38, ${(0.52 * tearStrength).toFixed(3)})`
            : `rgba(15, 23, 42, ${(0.68 * tearStrength).toFixed(3)})`;
        ctx.fillRect(tx, ty, tw, th);
      }
    }
  }

  // Brief impact flash (gated under reduced motion)
  if (!reducedMotion && ow.flashAlpha > 0.01) {
    ctx.fillStyle = ow.active
      ? `rgba(185, 28, 28, ${ow.flashAlpha.toFixed(3)})`
      : `rgba(224, 242, 254, ${ow.flashAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // ── LAYER 6: Diegetic Top-Center Reality-Shift Banner ─────────────────────
  if (ow.bannerTimer > 0 && ow.bannerTitle) {
    const fadeIn = Math.min(1, (ow.bannerMaxTimer - ow.bannerTimer) * 4);
    const fadeOut = Math.min(1, ow.bannerTimer * 1.8);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha > 0.02) {
      const bw = 340;
      const bh = 38;
      const bx = Math.round((w - bw) / 2);
      const by = 12;
      const prevBannerAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevBannerAlpha * alpha;
      ctx.fillStyle = ow.active ? 'rgba(24, 5, 12, 0.92)' : 'rgba(12, 26, 46, 0.92)';
      ctx.fillRect(bx, by, bw, bh);
      drawPixelBorderRect(
        ctx,
        bx,
        by,
        bw,
        bh,
        ow.active ? '#ef4444' : '#38bdf8',
        2
      );
      ctx.fillStyle = ow.active ? '#fca5a5' : '#bae6fd';
      ctx.font = 'bold 12px "Microsoft YaHei", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(ow.bannerTitle, w / 2, by + 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '10px "Microsoft YaHei", sans-serif';
      ctx.fillText(ow.bannerSub, w / 2, by + 22);
      ctx.globalAlpha = prevBannerAlpha;
    }
  }
  } finally {
    ctx.restore();
  }
}
