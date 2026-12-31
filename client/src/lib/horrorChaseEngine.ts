// ============================================================================
// 16-Bit Pixel Horror Real-Time Pursuit & Room-Escape Engine
// Inspired by classic indie pixel horror chase cinematography:
//   - Restricted flickering flashlight light-cone around the player
//   - Towering blood-eyed monstrosity emerging from props (e.g. fireplace)
//   - Uncanny erratic low-FPS lurching stride + trailing crimson drips
//   - Accelerating proximity heartbeat + guttural roar + door-slam escape
//   - Leaving the room cleanly breaks pursuit and resets the haunt!
//   - Getting caught triggers bespoke direct in-scene Neck-Snap Crimson CG!
//
// Craftsmanship Rules:
//   - Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect.
//   - 100% crisp integer pixel art + zero-latency local WebAudio SFX.
// ============================================================================

import { soundEngine } from './sound';
import { isPixelcoreReducedMotion } from './pixelcoreLighting2D';

export type ChaseMonsterKind = 'fireplace_wraith' | 'abyss_crawler';

export type ChasePhase = 'idle' | 'emerging' | 'chasing' | 'caught';

export interface BloodDrop {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
}

export interface HorrorChaseState {
  phase: ChasePhase;
  kind: ChaseMonsterKind;
  roomId: string;
  originX: number;
  originY: number;
  x: number;
  y: number;
  facing: -1 | 1;
  elapsed: number;
  emergeDur: number;
  speed: number;
  heartbeatCd: number;
  roarCd: number;
  proximity: number; // 0 (far) -> 1 (right behind player)
  bannerText: string;
  /** Pre-allocated blood drop pool (active entries are [0..bloodDropCount-1]) */
  bloodDrops: BloodDrop[];
  /** Number of active entries currently used in `bloodDrops` */
  bloodDropCount: number;
  /** Brief flash/tremor when monster bursts out */
  burstShake: number;
  /** Current pursuer-to-player pixel distance */
  lastDist: number;
  /** Previous frame player X for zero-boilerplate panic-sprint velocity detection */
  lastPlayerX: number;
  /** Smoothed player horizontal speed (px/s) */
  playerSpeed: number;
  /** Last horizontal movement direction (-1 left, 0 idle, 1 right) */
  lastMoveDir: -1 | 0 | 1;
  /** Whether the player is currently panic-sprinting */
  isSprinting: boolean;
  /** Panic-sprint stamina ratio (0..1) */
  stamina: number;
}

export interface ChaseStepOpts {
  /** Optional explicit sprint flag from host game */
  sprinting?: boolean;
  /** Optional explicit stamina ratio (0..1) from host game */
  stamina?: number;
  /** When true, suppresses proximity heartbeat, roar, and escape-slam WebAudio SFX */
  muted?: boolean;
}

export interface ChaseRenderOpts {
  /** Optional explicit sprint flag override */
  sprinting?: boolean;
  /** Optional explicit stamina ratio (0..1) override */
  stamina?: number;
  /** Optional override for reduced-motion gating (defaults to OS prefers-reduced-motion) */
  reducedMotion?: boolean;
}

const MAX_BLOOD_DROPS = 36;
const SIDES: readonly (-1 | 1)[] = [-1, 1];
const BLOOD_DROP_MAIN_STYLE = 'rgba(136, 19, 55, 0.82)';
const BLOOD_DROP_HI_STYLE = 'rgba(220, 38, 38, 0.55)';
const FONT_HUD_BOLD = 'bold 11px "Microsoft YaHei", monospace';
const FONT_HUD_MICRO = 'bold 10px "Microsoft YaHei", monospace';

// Precomputed static RGBA & label tables (STRICT ZERO per-frame string/gradient allocations)
const DARK_OUTER_STYLES: readonly string[] = Array.from({ length: 16 }, (_, i) => {
  const a = 0.54 + (i / 15) * 0.36;
  return `rgba(5, 1, 6, ${a.toFixed(3)})`;
});

const DARK_MID_STYLES: readonly string[] = Array.from({ length: 16 }, (_, i) => {
  const a = 0.24 + (i / 15) * 0.24;
  return `rgba(10, 2, 8, ${a.toFixed(3)})`;
});

const PULSE_RED_STYLES: readonly string[] = Array.from({ length: 16 }, (_, i) => {
  const a = 0.08 + (i / 15) * 0.58;
  return `rgba(185, 28, 28, ${a.toFixed(3)})`;
});

const EMERALD_FG_STYLES: readonly string[] = Array.from({ length: 12 }, (_, i) => {
  const a = 0.48 + (i / 11) * 0.48;
  return `rgba(52, 211, 153, ${a.toFixed(3)})`;
});

const EMERALD_BG_STYLES: readonly string[] = Array.from({ length: 12 }, (_, i) => {
  const a = 0.62 + (i / 11) * 0.26;
  return `rgba(4, 24, 18, ${a.toFixed(3)})`;
});

const DIST_METER_LABELS: readonly string[] = Array.from(
  { length: 100 },
  (_, i) => `${(i / 10).toFixed(1)}m`
);

const _stalkDrawOpts: HorrorFurryDrawOpts = {
  kind: 'fireplace_wraith',
  facing: 1,
  t: 0,
  scale: 1,
  emergeFrac: 1,
  mode: 'stalk',
};

function createBloodDropPool(): BloodDrop[] {
  const pool: BloodDrop[] = new Array<BloodDrop>(MAX_BLOOD_DROPS);
  for (let i = 0; i < MAX_BLOOD_DROPS; i++) {
    pool[i] = { x: 0, y: 0, w: 0, h: 0, alpha: 0.82 };
  }
  return pool;
}

export function createHorrorChaseState(): HorrorChaseState {
  return {
    phase: 'idle',
    kind: 'fireplace_wraith',
    roomId: '',
    originX: 320,
    originY: 230,
    x: 320,
    y: 230,
    facing: 1,
    elapsed: 0,
    emergeDur: 0.92,
    speed: 96,
    heartbeatCd: 0,
    roarCd: 0,
    proximity: 0,
    bannerText: '',
    bloodDrops: createBloodDropPool(),
    bloodDropCount: 0,
    burstShake: 0,
    lastDist: 280,
    lastPlayerX: -1,
    playerSpeed: 0,
    lastMoveDir: 0,
    isSprinting: false,
    stamina: 1,
  };
}

// ----------------------------------------------------------------------------
// Zero-Latency Procedural Chase Audio (Roar, Proximity Heartbeat, Door Slam)
// ----------------------------------------------------------------------------
let chaseAudioCtx: AudioContext | null = null;
let chaseMasterGain: GainNode | null = null;
let chaseHiddenSuspended = false;
let chaseVisibilityCleanup: (() => void) | null = null;
let chaseVolumeListenerCleanup: (() => void) | null = null;

interface ActiveChaseVoice {
  sources: AudioScheduledSourceNode[];
  gain: GainNode;
  nodes: AudioNode[];
}

const MAX_CHASE_VOICES = 12;
const activeChaseVoices = new Set<ActiveChaseVoice>();

function evictOldestChaseVoiceIfFull(): void {
  while (activeChaseVoices.size >= MAX_CHASE_VOICES) {
    const oldest = activeChaseVoices.values().next().value as ActiveChaseVoice | undefined;
    if (!oldest) break;
    activeChaseVoices.delete(oldest);
    const ctx = chaseAudioCtx;
    const now = ctx && ctx.state !== 'closed' ? ctx.currentTime : 0;
    try {
      if (ctx && ctx.state !== 'closed') {
        const param = oldest.gain.gain;
        const current = Math.max(0.0001, Number.isFinite(param.value) ? param.value : 0.0001);
        param.cancelScheduledValues(now);
        param.setValueAtTime(current, now);
        param.linearRampToValueAtTime(0.0001, now + 0.015);
      }
    } catch {
      // Ignore gain fade errors
    }
    for (const src of oldest.sources) {
      src.onended = null;
      try {
        if (ctx && ctx.state !== 'closed') {
          src.stop(now + 0.02);
        } else {
          src.stop();
        }
      } catch {
        // Already stopped
      }
    }
    for (const node of oldest.nodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
  }
}

function stopActiveChaseVoices(fadeSec = 0.03): void {
  if (activeChaseVoices.size === 0) return;
  const ctx = chaseAudioCtx;
  const hasLiveCtx = Boolean(ctx && ctx.state !== 'closed');
  const isRunning = Boolean(hasLiveCtx && ctx && ctx.state === 'running');
  const now = hasLiveCtx && ctx ? ctx.currentTime : 0;
  const safeFade = Number.isFinite(fadeSec) ? Math.max(0, fadeSec) : 0.03;
  const immediateTeardown = !isRunning || safeFade <= 0;
  const voices = Array.from(activeChaseVoices);
  activeChaseVoices.clear();
  for (const voice of voices) {
    try {
      if (hasLiveCtx) {
        const param = voice.gain.gain;
        const current = Math.max(0.0001, Number.isFinite(param.value) ? param.value : 0.0001);
        param.cancelScheduledValues(now);
        if (immediateTeardown) {
          param.setValueAtTime(0.0001, now);
        } else {
          param.setValueAtTime(current, now);
          param.linearRampToValueAtTime(0.0001, now + safeFade);
        }
      }
    } catch {
      // Ignore gain fade errors
    }
    for (const src of voice.sources) {
      if (immediateTeardown) {
        src.onended = null;
      }
      try {
        if (!immediateTeardown) {
          src.stop(now + safeFade + 0.005);
        } else {
          src.stop();
        }
      } catch {
        // Already stopped
      }
      if (immediateTeardown) {
        try {
          src.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
    }
    if (immediateTeardown) {
      for (const node of voice.nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
      try {
        voice.gain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
  }
}

/** Cleanly fades out and stops all active horror-chase SFX voices (roars, heartbeats, slams). */
export function stopActiveHorrorChaseVoices(fadeSec = 0.03): void {
  chasePendingResumeFn = null;
  stopActiveChaseVoices(fadeSec);
}

function syncChaseMasterGain(vol: number): void {
  if (!chaseAudioCtx || !chaseMasterGain || chaseAudioCtx.state === 'closed') return;
  const safeVol = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0));
  const now = chaseAudioCtx.currentTime;
  const param = chaseMasterGain.gain;
  try {
    param.cancelScheduledValues(now);
    param.setTargetAtTime(safeVol, now, 0.012);
  } catch {
    try {
      param.value = safeVol;
    } catch {
      // Ignore closed AudioParam errors
    }
  }
}

function bindChaseVolumeListener(): void {
  if (typeof window === 'undefined' || chaseVolumeListenerCleanup) return;
  const onVolumeChanged = (ev: Event) => {
    const detail = (ev as CustomEvent<number> | undefined)?.detail;
    const vol =
      typeof detail === 'number' && Number.isFinite(detail)
        ? Math.max(0, Math.min(1, detail))
        : Math.max(0, Math.min(1, soundEngine.getEffectiveSfxVolume()));
    syncChaseMasterGain(vol);
  };
  window.addEventListener('dongdong:sfx-volume-changed', onVolumeChanged);
  chaseVolumeListenerCleanup = () => {
    window.removeEventListener('dongdong:sfx-volume-changed', onVolumeChanged);
  };
}

function bindChaseVisibilityListener(): void {
  if (typeof document === 'undefined' || chaseVisibilityCleanup) return;
  const onVisibilityChange = () => {
    if (document.hidden) {
      if (chaseAudioCtx && chaseAudioCtx.state === 'running') {
        const ctx = chaseAudioCtx;
        chaseHiddenSuspended = true;
        try {
          const res = ctx.suspend();
          if (res && typeof res.then === 'function') {
            res
              .then(() => {
                if (
                  typeof document !== 'undefined' &&
                  !document.hidden &&
                  chaseAudioCtx === ctx &&
                  (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
                ) {
                  chaseHiddenSuspended = false;
                  let effVol = 0;
                  try {
                    const v = soundEngine.getEffectiveSfxVolume();
                    effVol = Number.isFinite(v) ? v : 0;
                  } catch {
                    effVol = 0;
                  }
                  if (effVol > 0.001) {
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
    let effVol = 0;
    try {
      const v = soundEngine.getEffectiveSfxVolume();
      effVol = Number.isFinite(v) ? v : 0;
    } catch {
      effVol = 0;
    }
    if (
      chaseAudioCtx &&
      chaseHiddenSuspended &&
      (chaseAudioCtx.state === 'suspended' ||
        (chaseAudioCtx.state as string) === 'interrupted') &&
      effVol > 0.001
    ) {
      chaseHiddenSuspended = false;
      try {
        chaseAudioCtx.resume().catch(() => {});
      } catch {
        // Ignore resume errors
      }
    } else {
      chaseHiddenSuspended = false;
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  chaseVisibilityCleanup = () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

function getChaseAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const effVol = Math.max(0, Math.min(1, soundEngine.getEffectiveSfxVolume()));
  if (effVol <= 0.001) return null;
  bindChaseVisibilityListener();
  bindChaseVolumeListener();
  let createdCtx: AudioContext | null = null;
  try {
    if (chaseAudioCtx && chaseAudioCtx.state === 'closed') {
      chaseAudioCtx = null;
      chaseMasterGain = null;
      chaseHiddenSuspended = false;
    }
    if (!chaseAudioCtx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      createdCtx = new AC();
      const masterGain = createdCtx.createGain();
      masterGain.gain.setValueAtTime(effVol, createdCtx.currentTime);
      masterGain.connect(createdCtx.destination);
      chaseAudioCtx = createdCtx;
      chaseMasterGain = masterGain;
      createdCtx = null;
    } else {
      syncChaseMasterGain(effVol);
    }
    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      (chaseAudioCtx.state === 'suspended' ||
        (chaseAudioCtx.state as string) === 'interrupted')
    ) {
      chaseAudioCtx.resume().catch(() => {});
    }
    return chaseAudioCtx;
  } catch {
    if (createdCtx && createdCtx.state !== 'closed') {
      try {
        const closeRes = createdCtx.close();
        if (closeRes && typeof closeRes.catch === 'function') {
          void closeRes.catch(() => {});
        }
      } catch {
        // Ignore partial-init close errors
      }
    }
    return null;
  }
}

/** Releases listeners, master bus, and closes the horror chase AudioContext. */
export function disposeHorrorChaseAudio(): void {
  chaseDisposeGen += 1;
  chasePendingResumeFn = null;
  chaseResumePromiseActive = false;
  stopActiveChaseVoices(0);
  if (chaseVolumeListenerCleanup) {
    chaseVolumeListenerCleanup();
    chaseVolumeListenerCleanup = null;
  }
  if (chaseVisibilityCleanup) {
    chaseVisibilityCleanup();
    chaseVisibilityCleanup = null;
  }
  chaseHiddenSuspended = false;
  if (chaseMasterGain) {
    try {
      chaseMasterGain.disconnect();
    } catch {
      // Ignore teardown errors
    }
    chaseMasterGain = null;
  }
  if (chaseAudioCtx) {
    const ctxToClose = chaseAudioCtx;
    chaseAudioCtx = null;
    if (ctxToClose.state !== 'closed') {
      try {
        void ctxToClose.close().catch(() => {});
      } catch {
        // Ignore teardown errors
      }
    }
  }
}

export const dispose = disposeHorrorChaseAudio;

function disconnectChaseNodesOnEnded(
  source: AudioScheduledSourceNode,
  nodes: AudioNode[],
  trackedVoice?: ActiveChaseVoice
): void {
  if (trackedVoice) {
    evictOldestChaseVoiceIfFull();
    activeChaseVoices.add(trackedVoice);
  }
  source.onended = () => {
    if (trackedVoice) {
      activeChaseVoices.delete(trackedVoice);
    }
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
  };
}

let chaseDisposeGen = 0;
let chasePendingResumeFn: ((ctx: AudioContext) => void) | null = null;
let chasePendingResumeAt = 0;
let chaseResumePromiseActive = false;

function withRunningCtx(
  ctx: AudioContext | null,
  fn: (runningCtx: AudioContext) => void
): void {
  if (!ctx || ctx !== chaseAudioCtx || ctx.state === 'closed') return;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (ctx.state === 'running') {
    fn(ctx);
    return;
  }
  if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
    chasePendingResumeFn = fn;
    chasePendingResumeAt = Date.now();
    if (chaseResumePromiseActive) return;
    const gen = chaseDisposeGen;
    chaseResumePromiseActive = true;
    ctx
      .resume()
      .then(() => {
        chaseResumePromiseActive = false;
        const queued = chasePendingResumeFn;
        const queuedAt = chasePendingResumeAt;
        chasePendingResumeFn = null;
        if (
          queued &&
          Date.now() - queuedAt <= 300 &&
          chaseDisposeGen === gen &&
          chaseAudioCtx === ctx &&
          chaseMasterGain !== null &&
          !(typeof document !== 'undefined' && document.hidden) &&
          ctx.state === 'running' &&
          soundEngine.getEffectiveSfxVolume() > 0.001
        ) {
          queued(ctx);
        }
      })
      .catch(() => {
        chaseResumePromiseActive = false;
        chasePendingResumeFn = null;
      });
  }
}

/** Deep guttural demonic roar + stone crumble when the blood-eyed entity crawls out! */
export function playMonsterSpawnRoar(): void {
  const vol = Math.max(0, Math.min(1, soundEngine.getEffectiveSfxVolume()));
  if (vol <= 0.001) return;
  withRunningCtx(getChaseAudioCtx(), (ctx) => {
    try {
      const now = ctx.currentTime;
      const dest = chaseMasterGain ?? ctx.destination;
      const scale = chaseMasterGain ? 1 : vol;

      // Waveshaper for raw monstrous vocal grit
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i * 2) / 256 - 1;
        curve[i] = Math.tanh(x * 4.4);
      }
      shaper.curve = curve;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(scale * 0.48, now + 0.005);
      master.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      shaper.connect(master);
      master.connect(dest);

      // FM growl carrier + modulator
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      mod.type = 'sawtooth';
      mod.frequency.setValueAtTime(34, now);
      mod.frequency.linearRampToValueAtTime(19, now + 1.0);
      modGain.gain.setValueAtTime(68, now);
      mod.connect(modGain);

      const car = ctx.createOscillator();
      car.type = 'sawtooth';
      car.frequency.setValueAtTime(142, now);
      car.frequency.exponentialRampToValueAtTime(52, now + 0.95);
      modGain.connect(car.frequency);

      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(520, now);
      filt.frequency.exponentialRampToValueAtTime(210, now + 0.95);
      filt.Q.setValueAtTime(2.4, now);

      car.connect(filt);
      filt.connect(shaper);
      const growlVoice: ActiveChaseVoice = {
        sources: [car, mod],
        gain: master,
        nodes: [car, mod, modGain, filt, shaper, master],
      };
      disconnectChaseNodesOnEnded(mod, [mod, modGain]);
      disconnectChaseNodesOnEnded(car, growlVoice.nodes, growlVoice);
      mod.start(now);
      car.start(now);
      mod.stop(now + 1.15);
      car.stop(now + 1.15);

      // High metallic vocal rasp overlay
      const dur = 0.72;
      const count = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, count, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < count; i++) {
        const env = Math.sin((i / count) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const n = ctx.createBufferSource();
      n.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980, now);
      bp.Q.setValueAtTime(1.8, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(scale * 0.28, now + 0.005);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      const raspVoice: ActiveChaseVoice = {
        sources: [n],
        gain: ng,
        nodes: [n, bp, ng],
      };
      disconnectChaseNodesOnEnded(n, raspVoice.nodes, raspVoice);
      n.start(now);
    } catch {
      // Guard against WebAudio InvalidStateError in RAF / suspended contexts
    }
  });
}

/** Accelerating double-thump proximity heartbeat + heavy scraping step during pursuit. */
function playProximityHeartbeat(proximity: number): void {
  const baseVol = Math.max(0, Math.min(1, soundEngine.getEffectiveSfxVolume()));
  if (baseVol <= 0.001) return;
  const safeProximity = Number.isFinite(proximity) ? Math.max(0, Math.min(1, proximity)) : 0;
  withRunningCtx(getChaseAudioCtx(), (ctx) => {
    try {
      const now = ctx.currentTime;
      const dest = chaseMasterGain ?? ctx.destination;
      const scale = chaseMasterGain ? 1 : baseVol;
      const vol = scale * (0.26 + safeProximity * 0.36);

      for (let i = 0; i < 2; i++) {
        const offset = i === 0 ? 0 : 0.14;
        const amp = i === 0 ? vol : vol * 0.68;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(62 + safeProximity * 14, now + offset);
        osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.13);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(amp, now + offset + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
        osc.connect(g);
        g.connect(dest);
        const beatVoice: ActiveChaseVoice = {
          sources: [osc],
          gain: g,
          nodes: [osc, g],
        };
        disconnectChaseNodesOnEnded(osc, beatVoice.nodes, beatVoice);
        osc.start(now + offset);
        osc.stop(now + offset + 0.18);
      }
    } catch {
      // Guard against WebAudio InvalidStateError in RAF / suspended contexts
    }
  });
}

/** Heavy wooden/iron door slam when player escapes into another room! */
export function playChaseEscapeSlam(): void {
  const vol = Math.max(0, Math.min(1, soundEngine.getEffectiveSfxVolume()));
  if (vol <= 0.001) return;
  withRunningCtx(getChaseAudioCtx(), (ctx) => {
    try {
      const now = ctx.currentTime;
      const dest = chaseMasterGain ?? ctx.destination;
      const scale = chaseMasterGain ? 1 : vol;

      const thud = ctx.createOscillator();
      const g = ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(118, now);
      thud.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(scale * 0.55, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      thud.connect(g);
      g.connect(dest);
      const slamVoice: ActiveChaseVoice = {
        sources: [thud],
        gain: g,
        nodes: [thud, g],
      };
      disconnectChaseNodesOnEnded(thud, slamVoice.nodes, slamVoice);
      thud.start(now);
      thud.stop(now + 0.28);

      // Sharp door latch bolt click
      const click = ctx.createOscillator();
      const cg = ctx.createGain();
      click.type = 'square';
      click.frequency.setValueAtTime(840, now + 0.06);
      click.frequency.exponentialRampToValueAtTime(280, now + 0.11);
      cg.gain.setValueAtTime(0.0001, now + 0.06);
      cg.gain.linearRampToValueAtTime(scale * 0.22, now + 0.065);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      click.connect(cg);
      cg.connect(dest);
      const clickVoice: ActiveChaseVoice = {
        sources: [click],
        gain: cg,
        nodes: [click, cg],
      };
      disconnectChaseNodesOnEnded(click, clickVoice.nodes, clickVoice);
      click.start(now + 0.06);
      click.stop(now + 0.13);
    } catch {
      // Guard against WebAudio InvalidStateError in RAF / suspended contexts
    }
  });
}

// ----------------------------------------------------------------------------
// State Transitions
// ----------------------------------------------------------------------------

export function spawnHorrorChaser(
  chase: HorrorChaseState,
  opts: {
    kind: ChaseMonsterKind;
    roomId: string;
    originX: number;
    originY: number;
    playerX: number;
    speed?: number;
    bannerText?: string;
    muted?: boolean;
  }
): boolean {
  if (chase.phase === 'emerging' || chase.phase === 'chasing') {
    return false;
  }
  const originX = Number.isFinite(opts.originX) ? opts.originX : 320;
  const originY = Number.isFinite(opts.originY) ? opts.originY : 260;
  const playerX = Number.isFinite(opts.playerX) ? opts.playerX : originX;
  const speed =
    typeof opts.speed === 'number' && Number.isFinite(opts.speed)
      ? Math.max(0, opts.speed)
      : 102;
  chase.phase = 'emerging';
  chase.kind = opts.kind;
  chase.roomId = opts.roomId;
  chase.originX = originX;
  chase.originY = originY;
  chase.x = originX;
  chase.y = originY;
  chase.facing = playerX >= originX ? 1 : -1;
  chase.elapsed = 0;
  chase.emergeDur = 0.95;
  chase.speed = speed;
  chase.heartbeatCd = 0.35;
  chase.roarCd = 2.6;
  chase.proximity = 0.3;
  chase.bannerText =
    opts.bannerText ?? '! 诡异破壁而出！快逃向左右房门离开当前场景！';
  chase.bloodDropCount = 0;
  chase.burstShake = 1.0;
  chase.lastDist = Math.abs(playerX - originX);
  chase.lastPlayerX = playerX;
  chase.playerSpeed = 0;
  chase.lastMoveDir = 0;
  chase.isSprinting = false;
  chase.stamina = 1;

  if (!opts.muted) {
    playMonsterSpawnRoar();
  }
  return true;
}

/**
 * Cleanly terminate the chase when the player flees the room (or retries/exits).
 * Returns true if an active chase was just shaken off!
 */
export function resetHorrorChase(
  chase: HorrorChaseState,
  playEscapeSound = false
): boolean {
  const wasActive = chase.phase === 'emerging' || chase.phase === 'chasing';
  chase.phase = 'idle';
  chase.elapsed = 0;
  chase.proximity = 0;
  chase.burstShake = 0;
  chase.bloodDropCount = 0;
  chase.lastDist = 280;
  chase.lastPlayerX = -1;
  chase.playerSpeed = 0;
  chase.lastMoveDir = 0;
  chase.isSprinting = false;
  chase.stamina = 1;
  chasePendingResumeFn = null;
  stopActiveChaseVoices(0.03);
  if (wasActive && playEscapeSound) {
    playChaseEscapeSlam();
  }
  return wasActive;
}

/**
 * Advance the real-time pursuit every frame (`rawDt` in seconds).
 * Returns `'caught'` on the exact frame the monster grabs the player!
 */
export function stepHorrorChase(
  chase: HorrorChaseState,
  rawDt: number,
  playerX: number,
  playerY: number,
  currentRoomId: string,
  opts?: ChaseStepOpts
): 'idle' | 'emerging' | 'chasing' | 'caught' {
  if (chase.phase === 'idle' || chase.phase === 'caught') {
    return chase.phase;
  }

  // Automatic escape safety check if room changed
  if (currentRoomId !== chase.roomId) {
    resetHorrorChase(chase, !opts?.muted);
    return 'idle';
  }

  if (!Number.isFinite(playerX) || !Number.isFinite(playerY)) {
    return chase.phase;
  }
  if (!Number.isFinite(rawDt) || rawDt <= 0) {
    return chase.phase;
  }
  const dt = Math.min(0.045, rawDt);
  chase.elapsed += dt;
  chase.burstShake = Math.max(0, chase.burstShake - dt * 1.6);

  // Track player sprint velocity & stamina with zero per-frame allocations
  if (!Number.isFinite(chase.playerSpeed)) {
    chase.playerSpeed = 0;
  }
  if (chase.lastPlayerX >= 0) {
    const moveDelta = playerX - chase.lastPlayerX;
    const rawInstSpeed = Math.abs(moveDelta) / dt;
    const instSpeed = Number.isFinite(rawInstSpeed) ? Math.min(2000, rawInstSpeed) : 0;
    chase.playerSpeed += (instSpeed - chase.playerSpeed) * Math.min(1, dt * 12);
    if (moveDelta > 0.35) {
      chase.lastMoveDir = 1;
    } else if (moveDelta < -0.35) {
      chase.lastMoveDir = -1;
    } else if (chase.playerSpeed < 18) {
      chase.lastMoveDir = 0;
    }
  }
  chase.lastPlayerX = playerX;

  const sprinting = opts?.sprinting !== undefined ? opts.sprinting : chase.playerSpeed > 115;
  chase.isSprinting = sprinting;
  if (typeof opts?.stamina === 'number' && Number.isFinite(opts.stamina)) {
    chase.stamina = opts.stamina < 0 ? 0 : opts.stamina > 1 ? 1 : opts.stamina;
  } else if (sprinting) {
    chase.stamina = Math.max(0.14, chase.stamina - dt * 0.24);
  } else {
    chase.stamina = Math.min(1, chase.stamina + dt * 0.36);
  }

  const dx = playerX - chase.x;
  const dy = playerY - chase.y;
  const dist = Math.hypot(dx, dy);
  if (Number.isFinite(dist)) {
    chase.lastDist = dist;
  }
  chase.facing = dx >= 0 ? 1 : -1;
  chase.proximity = Number.isFinite(dist) ? Math.max(0, Math.min(1, 1 - dist / 280)) : 0;

  if (chase.phase === 'emerging') {
    // Crawls slightly forward out of the hearth/hatch while roaring (fair reaction window!)
    const emergeFrac = Math.min(1, chase.elapsed / chase.emergeDur);
    chase.y = chase.originY + emergeFrac * 18;
    if (chase.elapsed >= chase.emergeDur) {
      chase.phase = 'chasing';
      chase.heartbeatCd = 0.1;
    }
    return chase.phase;
  }

  // Phase: 'chasing' — relentless rubber-banded pursuit (escapable if player flees!)
  const rubberSpeed =
    dist > 180 ? chase.speed * 1.18 : dist < 72 ? chase.speed * 0.94 : chase.speed;
  // Uncanny stutter-lunge cadence (surges forward on jerky half-second beats!)
  const lungeSin = Math.sin(chase.elapsed * 7.5);
  const lungePos = lungeSin > 0 ? lungeSin : 0;
  const lungePulse = 0.78 + 0.44 * lungePos * lungePos;
  const stepDist = rubberSpeed * lungePulse * dt;

  if (Number.isFinite(dist) && dist > 1) {
    chase.x += (dx / dist) * stepDist;
    // Align gently to player's walkway Y
    const dyAbs = Math.abs(playerY - chase.y);
    if (Number.isFinite(dyAbs) && dyAbs > 0.01) {
      chase.y += ((playerY - chase.y) / dyAbs) * Math.min(dyAbs, 48 * dt);
    }
  }

  // Drip crimson blood drops along the floor behind the stalker (zero-allocation pool reuse)
  if (Math.random() < dt * 8.5 && chase.bloodDropCount < chase.bloodDrops.length) {
    const slot = chase.bloodDrops[chase.bloodDropCount];
    slot.x = Math.round(chase.x + (Math.random() - 0.5) * 20);
    slot.y = Math.round(chase.y + 8 + (Math.random() - 0.5) * 10);
    slot.w = 3 + Math.floor(Math.random() * 5);
    slot.h = 2 + Math.floor(Math.random() * 2);
    slot.alpha = 0.82;
    chase.bloodDropCount += 1;
  }

  // Accelerating heartbeat + occasional roar
  chase.heartbeatCd -= dt;
  if (chase.heartbeatCd <= 0) {
    if (!opts?.muted) {
      playProximityHeartbeat(chase.proximity);
    }
    chase.heartbeatCd = Math.max(0.24, 0.78 - chase.proximity * 0.52);
  }
  chase.roarCd -= dt;
  if (chase.roarCd <= 0) {
    if (!opts?.muted) {
      playMonsterSpawnRoar();
    }
    chase.roarCd = 3.2;
  }

  // Catch radius check (24px horizontal collision on same walkway)
  if (Math.abs(playerX - chase.x) < 25 && Math.abs(playerY - chase.y) < 34) {
    chase.phase = 'caught';
    return 'caught';
  }

  return 'chasing';
}

// ----------------------------------------------------------------------------
// Koi-Grade 16-Bit Corrupted Horror Furry Entity Renderer
// (Tattered Victorian Ashen Stag-Wolf Wraith — jagged broken antlers, torn wolf
//  ears, layered matted fur tufts, snarling fanged furry muzzle, deep hollow
//  bleeding eye sockets, gaunt clawed wolf-paws & dragging shadow tail!)
// Strictly ZERO ctx.shadowBlur and ZERO ctx.strokeRect!
// ----------------------------------------------------------------------------

function p(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: string
): void {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

export interface HorrorFurryDrawOpts {
  kind?: ChaseMonsterKind;
  facing: -1 | 1;
  t: number;
  scale?: number;
  emergeFrac?: number;
  /** 'stalk' = chasing lunge; 'execute_grab' = clamping victim; 'execute_loom' = looming after snap */
  mode?: 'stalk' | 'execute_grab' | 'execute_loom';
}

/**
 * Shared Koi-grade corrupted horror Furry sprite (usable both in real-time chase
 * AND in-scene execution CG so the visual continuity is 100% seamless!).
 */
export function drawKoiHorrorFurryWraith(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  opts: HorrorFurryDrawOpts
): void {
  const kind = opts.kind ?? 'fireplace_wraith';
  const facing = opts.facing;
  const t = opts.t;
  const sc = opts.scale ?? 1;
  const mode = opts.mode ?? 'stalk';
  const emergeFrac = opts.emergeFrac ?? 1;

  // Uncanny low-FPS erratic horror frame cadence (~8.5 fps twitchy lurch!)
  const tick = Math.floor(t * 8.5);
  const twitchX = mode === 'execute_loom' ? (tick % 5 === 0 ? 1 : 0) : ((tick * 7) % 3) - 1;
  const stride = mode === 'stalk' ? (tick % 2 === 0 ? 3 : -3) : 0;
  const breathe = Math.round(Math.sin(t * 4.2) * 1.2);

  // Palette: gothic ash-slate corrupted wolf/stag vs abyssal drowned shark-wolf
  const furDark = kind === 'abyss_crawler' ? '#13202d' : '#231d29';
  const furMid = kind === 'abyss_crawler' ? '#25384a' : '#3a3242';
  const furLight = kind === 'abyss_crawler' ? '#49667e' : '#5e536b';
  const furRim = kind === 'abyss_crawler' ? '#7ea2bc' : '#857894';
  const coatDark = kind === 'abyss_crawler' ? '#091119' : '#160c14';
  const coatMid = kind === 'abyss_crawler' ? '#122230' : '#2a121d';
  const coatLining = '#5c0e1c';
  const boneLight = '#e5dccb';
  const boneShade = '#9b8f7d';
  const bloodDark = '#7f1d1d';
  const bloodBright = '#dc2626';

  ctx.save();
  try {
    ctx.translate(Math.round(cx + twitchX), Math.round(footY));
    if (sc !== 1) {
      ctx.scale(sc, sc);
    }

    if (emergeFrac < 0.99) {
      ctx.beginPath();
      ctx.rect(-52, -96, 104, Math.round(98 * emergeFrac) + 4);
      ctx.clip();
    }

    // 1. Dark creeping mist & crimson floor pool beneath clawed feet
    p(ctx, -20, -4, 40, 7, 'rgba(8, 2, 7, 0.78)');
    p(ctx, -14, -2, 28, 4, 'rgba(136, 19, 55, 0.52)');

    // 2. Matted ragged wolf tail dragging behind opposite to facing direction
    const tailDir = -facing;
    const tailSway = Math.round(Math.sin(t * 5.1) * 2);
    p(ctx, tailDir * 10 - (tailDir < 0 ? 18 : 0), -24 + tailSway, 18, 9, '#09040a');
    p(ctx, tailDir * 11 - (tailDir < 0 ? 15 : 0), -23 + tailSway, 15, 7, furDark);
    p(ctx, tailDir * 15 - (tailDir < 0 ? 13 : 0), -25 + tailSway, 11, 5, furMid);
    p(ctx, tailDir * 22 - (tailDir < 0 ? 6 : 0), -22 + tailSway, 6, 4, bloodDark);

    // 3. Digitigrade gaunt wolf legs & dark-red clawed hind paws
    const legL = -10 + stride;
    const legR = 3 - stride;
    // Left leg
    p(ctx, legL - 1, -22, 9, 21, '#09040a');
    p(ctx, legL, -21, 7, 19, furDark);
    p(ctx, legL + 1, -18, 4, 11, furMid);
    p(ctx, legL - 1, -4, 9, 4, furLight);
    p(ctx, legL + (facing > 0 ? 5 : -2), -3, 4, 3, bloodBright);
    // Right leg
    p(ctx, legR - 1, -22, 9, 21, '#09040a');
    p(ctx, legR, -21, 7, 19, furDark);
    p(ctx, legR + 1, -18, 4, 11, furMid);
    p(ctx, legR - 1, -4, 9, 4, furLight);
    p(ctx, legR + (facing > 0 ? 5 : -2), -3, 4, 3, bloodBright);

    // 4. Hunched tattered aristocratic Victorian tailcoat & exposed shaggy chest fur
    const torsoY = -56 + breathe;
    // Shredded coattails swaying at hem
    p(ctx, -17, torsoY + 24, 34, 14, '#09040a');
    p(ctx, -15, torsoY + 25, 9, 13, coatDark);
    p(ctx, -4, torsoY + 25, 8, 10, coatLining);
    p(ctx, 6, torsoY + 25, 9, 14, coatDark);
    // Main hunched torso
    p(ctx, -17, torsoY, 34, 28, '#09040a');
    p(ctx, -15, torsoY + 2, 30, 25, coatDark);
    p(ctx, -13, torsoY + 3, 10, 22, coatMid);
    p(ctx, 3, torsoY + 3, 10, 22, coatMid);
    // Torn jagged crimson coat lapels + shaggy ash-fur chest ruff & blood-stained ribs
    p(ctx, -5, torsoY + 4, 10, 18, furDark);
    p(ctx, -3, torsoY + 5, 6, 13, furMid);
    p(ctx, -2, torsoY + 6, 4, 6, furLight);
    p(ctx, -6, torsoY + 4, 2, 16, coatLining);
    p(ctx, 4, torsoY + 4, 2, 16, coatLining);
    // Tarnished brass buttons & blood stains on coat front
    p(ctx, -9, torsoY + 9, 2, 2, '#b45309');
    p(ctx, -9, torsoY + 15, 2, 2, '#b45309');
    p(ctx, 7, torsoY + 10, 3, 5, bloodDark);
    p(ctx, -1, torsoY + 11, 3, 4, bloodBright);
    // Broad hunched fur collar shoulders
    p(ctx, -20, torsoY - 2, 40, 8, '#09040a');
    p(ctx, -18, torsoY, 36, 5, furDark);
    p(ctx, -16, torsoY - 1, 10, 3, furLight);
    p(ctx, 6, torsoY - 1, 10, 3, furLight);

    // 5. Long gaunt furry wolf arms with blood-drenched splayed claws!
    const armY = torsoY + 5;
    if (mode === 'execute_grab' || mode === 'execute_loom') {
      const spread = mode === 'execute_loom' ? 18 : 14;
      for (let si = 0; si < 2; si++) {
        const side = SIDES[si];
        const ax = side * spread;
        p(ctx, ax - 4, armY, 8, 22, '#09040a');
        p(ctx, ax - 3, armY + 1, 6, 18, coatMid);
        // Shaggy fur wrist & bloody claws reaching down
        p(ctx, ax - 4, armY + 17, 8, 6, furLight);
        p(ctx, ax - 4, armY + 23, 2, 5, bloodBright);
        p(ctx, ax - 1, armY + 24, 2, 5, bloodBright);
        p(ctx, ax + 2, armY + 23, 2, 5, bloodBright);
      }
    } else {
      // Trailing back arm
      const backX = -facing * 15;
      p(ctx, backX - 4, armY + 4, 8, 17, '#09040a');
      p(ctx, backX - 3, armY + 5, 6, 14, coatDark);
      p(ctx, backX - 3, armY + 17, 6, 4, furMid);
      // Lunging front wolf-claw arm stretching aggressively toward player!
      const reachLen = 20 + (tick % 2) * 3;
      const fx = facing > 0 ? 11 : -11 - reachLen;
      p(ctx, fx, armY + 1, reachLen, 8, '#09040a');
      p(ctx, fx + 1, armY + 2, reachLen - 2, 6, coatMid);
      // Paw + razor crimson-stained wolf claws
      const pawX = facing > 0 ? 11 + reachLen - 4 : -11 - reachLen - 3;
      p(ctx, pawX, armY, 7, 9, furLight);
      p(ctx, pawX + (facing > 0 ? 6 : -4), armY - 1, 5, 2, bloodBright);
      p(ctx, pawX + (facing > 0 ? 7 : -5), armY + 3, 5, 2, bloodBright);
      p(ctx, pawX + (facing > 0 ? 6 : -4), armY + 7, 5, 2, bloodBright);
    }

    // 6. KOI-GRADE CORRUPTED FURRY HEAD (Pointed Wolf Ears, Broken Stag Antlers,
    //    Cheek Fur Tufts, Tapered Snarling Muzzle, Hollow Bleeding Eyes!)
    const hx = facing * 3;
    const hy = torsoY - 26;

    // 6a. Jagged Asymmetrical Broken Bone Antlers (Wendigo-Stag horror silhouette!)
    // Left antler (tall jagged 3-tine branch)
    p(ctx, hx - 12, hy - 14, 3, 14, '#09040a');
    p(ctx, hx - 11, hy - 13, 2, 12, boneLight);
    p(ctx, hx - 18, hy - 18, 7, 3, boneLight);
    p(ctx, hx - 19, hy - 23, 3, 6, boneLight);
    p(ctx, hx - 14, hy - 11, 4, 2, boneShade);
    p(ctx, hx - 19, hy - 24, 3, 2, bloodDark);
    // Right antler (snapped violently mid-branch with crimson stain!)
    p(ctx, hx + 9, hy - 10, 3, 10, '#09040a');
    p(ctx, hx + 10, hy - 9, 2, 9, boneLight);
    p(ctx, hx + 12, hy - 13, 6, 3, boneShade);
    p(ctx, hx + 16, hy - 15, 3, 3, bloodBright);

    // 6b. Pointed Torn Furry Wolf Ears (distinctly Furry, notched tip!)
    // Left ear
    p(ctx, hx - 17, hy - 10, 9, 13, '#09040a');
    p(ctx, hx - 16, hy - 9, 7, 11, furDark);
    p(ctx, hx - 15, hy - 8, 5, 8, furMid);
    p(ctx, hx - 14, hy - 6, 3, 6, '#4c1422'); // inner torn ear flesh
    p(ctx, hx - 17, hy - 7, 2, 2, '#09040a'); // ear notch!
    // Right ear
    p(ctx, hx + 8, hy - 10, 9, 13, '#09040a');
    p(ctx, hx + 9, hy - 9, 7, 11, furDark);
    p(ctx, hx + 10, hy - 8, 5, 8, furMid);
    p(ctx, hx + 11, hy - 6, 3, 6, '#4c1422');
    p(ctx, hx + 15, hy - 5, 2, 2, '#09040a');

    // 6c. Shaggy Layered Furry Cranium + Flared Cheek Fur Tufts (zero square box!)
    p(ctx, hx - 15, hy, 30, 24, '#09040a');
    // Rounded stepped furry dome
    p(ctx, hx - 12, hy - 2, 24, 4, '#09040a');
    p(ctx, hx - 11, hy - 1, 22, 22, furDark);
    p(ctx, hx - 13, hy + 2, 26, 17, furMid);
    // Moonlight brow highlight & matted tuft streaks
    p(ctx, hx - 10, hy, 20, 4, furLight);
    p(ctx, hx - 6, hy - 1, 12, 2, furRim);
    // Flared pointed cheek-fur ruffs extending left & right!
    p(ctx, hx - 19, hy + 11, 6, 4, '#09040a');
    p(ctx, hx - 18, hy + 12, 5, 2, furLight);
    p(ctx, hx - 17, hy + 15, 5, 3, furMid);
    p(ctx, hx + 13, hy + 11, 6, 4, '#09040a');
    p(ctx, hx + 13, hy + 12, 5, 2, furLight);
    p(ctx, hx + 12, hy + 15, 5, 3, furMid);

    // 6d. Deep Hollow Shadow Eye Sockets + Burning Crimson Pinpricks + Wet Blood Tears!
    for (let si = 0; si < 2; si++) {
      const side = SIDES[si];
      const ex = hx + side * 6;
      const ey = hy + 7;
      // Furrowed angry brow ridge
      p(ctx, ex - 4, ey - 4, 8, 2, '#09040a');
      p(ctx, ex - 3, ey - 3, 6, 1, furRim);
      // Deep sunken black orbital hollow
      p(ctx, ex - 4, ey - 2, 8, 6, '#030105');
      // Glowing crimson iris + 1px white predator glint locked onto player!
      p(ctx, ex - 2, ey, 4, 2, bloodBright);
      p(ctx, ex + (facing > 0 ? 1 : -1), ey, 1, 1, '#ffffff');
      // Streaming wet crimson blood tears coursing down through cheek fur!
      const dripH = 8 + ((tick * 3 + (side > 0 ? 4 : 0)) % 8);
      p(ctx, ex - 1, ey + 4, 2, dripH, bloodDark);
      p(ctx, ex, ey + 5, 1, Math.max(3, dripH - 3), bloodBright);
    }

    // 6e. Tapered Snarling Furry Wolf Snout + Wide Ripped Jaw Packed with Sharp Fangs!
    const snoutX = hx + facing * 2;
    const snoutY = hy + 13;
    // Upper furry muzzle bridge + dark wolf nose
    p(ctx, snoutX - 8, snoutY, 16, 6, furLight);
    p(ctx, snoutX - 6, snoutY + 1, 12, 4, furRim);
    p(ctx, snoutX - 3, snoutY + 1, 6, 3, '#09040a'); // dark wolf nose
    p(ctx, snoutX - 2, snoutY + 1, 2, 1, '#64748b'); // wet nose glint
    // Unhinged snarling crimson jaw & jagged ivory fangs!
    const jawOpen = mode === 'execute_loom' ? 7 : 6 + (tick % 2) * 3;
    p(ctx, snoutX - 9, snoutY + 5, 18, jawOpen + 2, '#09040a');
    p(ctx, snoutX - 7, snoutY + 6, 14, jawOpen, '#3b0712');
    // Upper & lower needle-sharp wolf canines + fangs
    p(ctx, snoutX - 7, snoutY + 5, 2, 4, '#f8fafc'); // left upper canine
    p(ctx, snoutX + 5, snoutY + 5, 2, 4, '#f8fafc'); // right upper canine
    p(ctx, snoutX - 3, snoutY + 5, 2, 2, '#e2e8f0');
    p(ctx, snoutX + 1, snoutY + 5, 2, 2, '#e2e8f0');
    p(ctx, snoutX - 5, snoutY + 5 + jawOpen - 3, 2, 3, '#f8fafc'); // lower canine
    p(ctx, snoutX + 3, snoutY + 5 + jawOpen - 3, 2, 3, '#f8fafc');
    // Dripping crimson saliva from jaws
    p(ctx, snoutX - 2, snoutY + 6 + jawOpen, 2, 5 + (tick % 3), bloodBright);
    p(ctx, snoutX + 4, snoutY + 6 + jawOpen, 1, 4, bloodDark);
  } finally {
    ctx.restore();
  }
}

/** Draw a crisp integer-pixel stepped flashlight aperture (ZERO gradient/string allocations). */
function drawSteppedFlashlightDarkness(
  ctx: CanvasRenderingContext2D,
  rw: number,
  rh: number,
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  outerStyle: string,
  midStyle: string
): void {
  const step = 4;
  const topY = Math.max(0, Math.floor((cy - outerR) / step) * step);
  const botY = Math.min(rh, Math.ceil((cy + outerR) / step) * step);

  // Solid outer darkness above and below the vertical aperture span
  if (topY > 0) {
    ctx.fillStyle = outerStyle;
    ctx.fillRect(0, 0, rw, topY);
  }
  if (botY < rh) {
    ctx.fillStyle = outerStyle;
    ctx.fillRect(0, botY, rw, rh - botY);
  }

  const innerR2 = innerR * innerR;
  const outerR2 = outerR * outerR;

  for (let y = topY; y < botY; y += step) {
    const bandH = y + step > rh ? rh - y : step;
    const dy = y + 2 - cy;
    const dy2 = dy * dy;
    const outerRem = outerR2 - dy2;
    if (outerRem <= 0) {
      ctx.fillStyle = outerStyle;
      ctx.fillRect(0, y, rw, bandH);
      continue;
    }

    const rxOuter = (Math.floor(Math.sqrt(outerRem)) & ~1);
    const outLeft = cx - rxOuter;
    const outRight = cx + rxOuter;

    ctx.fillStyle = outerStyle;
    if (outLeft > 0) {
      ctx.fillRect(0, y, outLeft, bandH);
    }
    if (outRight < rw) {
      ctx.fillRect(outRight, y, rw - outRight, bandH);
    }

    const innerRem = innerR2 - dy2;
    ctx.fillStyle = midStyle;
    if (innerRem <= 0) {
      const spanL = outLeft < 0 ? 0 : outLeft;
      const spanR = outRight > rw ? rw : outRight;
      if (spanR > spanL) {
        ctx.fillRect(spanL, y, spanR - spanL, bandH);
      }
    } else {
      const rxInner = (Math.floor(Math.sqrt(innerRem)) & ~1);
      const inLeft = cx - rxInner;
      const inRight = cx + rxInner;

      const penLL = outLeft < 0 ? 0 : outLeft;
      const penLR = inLeft > rw ? rw : inLeft;
      if (penLR > penLL) {
        ctx.fillRect(penLL, y, penLR - penLL, bandH);
      }

      const penRL = inRight < 0 ? 0 : inRight;
      const penRR = outRight > rw ? rw : outRight;
      if (penRR > penRL) {
        ctx.fillRect(penRL, y, penRR - penRL, bandH);
      }
    }
  }
}

/** Crisp integer-pixel chevron glyph (`left` = -1, `right` = 1) drawn solely via fillRect. */
function drawPixelChevron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: -1 | 1,
  color: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = color;
  if (dir < 0) {
    ctx.fillRect(rx, ry, 2, 2);
    ctx.fillRect(rx + 2, ry - 2, 2, 2);
    ctx.fillRect(rx + 2, ry + 2, 2, 2);
    ctx.fillRect(rx + 4, ry - 4, 2, 2);
    ctx.fillRect(rx + 4, ry + 4, 2, 2);
  } else {
    ctx.fillRect(rx + 4, ry, 2, 2);
    ctx.fillRect(rx + 2, ry - 2, 2, 2);
    ctx.fillRect(rx + 2, ry + 2, 2, 2);
    ctx.fillRect(rx, ry - 4, 2, 2);
    ctx.fillRect(rx, ry + 4, 2, 2);
  }
}

/** Crisp integer-pixel `!` danger glyph above the stalker. */
function drawPixelDangerBang(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  critical: boolean
): void {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  ctx.fillStyle = '#090206';
  ctx.fillRect(rx - 6, ry - 8, 12, 16);
  ctx.fillStyle = critical ? '#ef4444' : '#f59e0b';
  ctx.fillRect(rx - 5, ry - 7, 10, 14);
  ctx.fillStyle = '#090206';
  ctx.fillRect(rx - 4, ry - 6, 8, 12);
  ctx.fillStyle = critical ? '#fef2f2' : '#fef3c7';
  ctx.fillRect(rx - 1, ry - 5, 2, 6);
  ctx.fillRect(rx - 1, ry + 3, 2, 2);
}

/**
 * Render the blood trail, roaring Koi-grade horror Furry stalker, classic pixel-horror
 * stepped flashlight aperture, proximity red pulse, sprint/stamina/danger-distance HUD,
 * and escape cues — with ZERO per-frame allocations and STRICT ZERO ctx.shadowBlur!
 */
export function renderHorrorChaseOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  chase: HorrorChaseState,
  playerX: number,
  playerY: number,
  opts?: ChaseRenderOpts
): void {
  // Hide live chase overlay once caught so the in-scene execution takes over cleanly (zero duplicate monster!)
  if (chase.phase === 'idle' || chase.phase === 'caught') return;
  if (
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    !Number.isFinite(t) ||
    !Number.isFinite(playerX) ||
    !Number.isFinite(playerY) ||
    w <= 0 ||
    h <= 0 ||
    (ctx.canvas && (ctx.canvas.width <= 0 || ctx.canvas.height <= 0))
  ) {
    return;
  }

  const rw = Math.round(w);
  const rh = Math.round(h);
  const pxCenter = Math.round(playerX);
  const pyCenter = Math.round(playerY);
  const chaseX = Number.isFinite(chase.x) ? Math.round(chase.x) : pxCenter;
  const chaseY = Number.isFinite(chase.y) ? Math.round(chase.y + 14) : pyCenter;
  const safeProximity = Number.isFinite(chase.proximity)
    ? Math.max(0, Math.min(1, chase.proximity))
    : 0;
  const sprinting = opts?.sprinting !== undefined ? opts.sprinting : chase.isSprinting;
  const staminaRaw = opts?.stamina !== undefined ? opts.stamina : chase.stamina;
  const stamina = !Number.isFinite(staminaRaw) ? 0 : staminaRaw < 0 ? 0 : staminaRaw > 1 ? 1 : staminaRaw;
  const reducedMotion = opts?.reducedMotion ?? isPixelcoreReducedMotion();

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;

    // 1. Floor crimson blood-trail drops left by the pursuer (zero-allocation pool iteration)
    const dropCount =
      chase.bloodDropCount < chase.bloodDrops.length
        ? chase.bloodDropCount
        : chase.bloodDrops.length;
    for (let i = 0; i < dropCount; i++) {
      const drop = chase.bloodDrops[i];
      const dx = Math.round(drop.x);
      const dy = Math.round(drop.y);
      const dw = Math.max(1, Math.round(drop.w));
      const dh = Math.max(1, Math.round(drop.h));
      ctx.fillStyle = BLOOD_DROP_MAIN_STYLE;
      ctx.fillRect(dx, dy, dw, dh);
      ctx.fillStyle = BLOOD_DROP_HI_STYLE;
      ctx.fillRect(dx + 1, dy, dw > 2 ? dw - 2 : 1, 1);
    }

    // 2. Crisp integer-pixel sprint speed lines trailing behind player boots while fleeing
    if (sprinting && chase.lastMoveDir !== 0) {
      const trailDir = -chase.lastMoveDir;
      const phaseShift = Math.floor(t * 24) % 4;
      ctx.fillStyle = '#a7f3d0';
      for (let s = 0; s < 3; s++) {
        const len = 8 - s * 2;
        const sx =
          trailDir > 0
            ? pxCenter + 12 + s * 4 + phaseShift
            : pxCenter - 12 - len - s * 4 - phaseShift;
        const sy = pyCenter - 2 - s * 5;
        ctx.fillRect(Math.round(sx), Math.round(sy), len, 1);
      }
    }

    // 3. Render the Koi-grade Corrupted Horror Furry Stag-Wolf Wraith (integer 1:1 pixel scale)
    const emergeFrac =
      chase.phase === 'emerging'
        ? Math.min(1, chase.elapsed / Math.max(0.1, chase.emergeDur))
        : 1;
    _stalkDrawOpts.kind = chase.kind;
    _stalkDrawOpts.facing = chase.facing;
    _stalkDrawOpts.t = t;
    _stalkDrawOpts.scale = 1;
    _stalkDrawOpts.emergeFrac = emergeFrac;
    _stalkDrawOpts.mode = 'stalk';
    drawKoiHorrorFurryWraith(ctx, chaseX, chaseY, _stalkDrawOpts);

    // 4. Diegetic danger indicator above the pursuer & directional threat bracket beside player
    if (chase.phase === 'emerging' || chase.proximity > 0.48) {
      const bob = Math.floor(t * 8) % 2 === 0 ? 0 : -2;
      drawPixelDangerBang(ctx, chaseX, chaseY - 110 + bob, chase.proximity > 0.68);
    }
    if (chase.proximity > 0.45) {
      const threatSide: -1 | 1 = chaseX < pxCenter ? -1 : 1;
      const bracketX = pxCenter + threatSide * 24;
      const bracketY = pyCenter - 24;
      const flash = !reducedMotion && Math.floor(t * (8 + chase.proximity * 8)) % 2 === 0;
      drawPixelChevron(
        ctx,
        bracketX - (threatSide > 0 ? 0 : 6),
        bracketY,
        threatSide,
        chase.proximity > 0.72 && flash ? '#fef2f2' : '#ef4444'
      );
    }

    // 5. Classic 16-Bit Indie Pixel Horror Stepped Flashlight Aperture (ZERO RadialGradient allocation)
    const flicker =
      !reducedMotion && Math.sin(t * 31.4) * Math.sin(t * 11.7) > 0.72 ? 1 : 0;
    const innerR = Math.round(Math.max(54, 92 - safeProximity * 24 - flicker * 16));
    const outerR = Math.round(Math.max(118, 178 - safeProximity * 38 - flicker * 24));
    const darkLevel = Math.min(
      15,
      Math.max(0, Math.round((safeProximity * 0.72 + flicker * 0.28) * 15))
    );
    drawSteppedFlashlightDarkness(
      ctx,
      rw,
      rh,
      pxCenter,
      pyCenter - 14,
      innerR,
      outerR,
      DARK_OUTER_STYLES[darkLevel],
      DARK_MID_STYLES[darkLevel]
    );

    // 6. Proximity blood-edge panic pulse (quantized static RGBA LUT, integer edges)
    const pulseNorm = reducedMotion
      ? (0.18 + safeProximity * 0.52) * 0.62
      : (0.18 + safeProximity * 0.82) *
        (0.62 + 0.38 * Math.sin(t * (7 + safeProximity * 10)));
    const pulseIdx = Math.min(15, Math.max(0, Math.round(pulseNorm * 15)));
    const edgeW = 14 + Math.round(safeProximity * 16);
    ctx.fillStyle = PULSE_RED_STYLES[pulseIdx];
    ctx.fillRect(0, 0, rw, edgeW);
    ctx.fillRect(0, rh - edgeW, rw, edgeW);
    ctx.fillRect(0, edgeW, edgeW, rh - edgeW * 2);
    ctx.fillRect(rw - edgeW, edgeW, edgeW, rh - edgeW * 2);

    // 7. Pulsing Framed Pixel Escape Door Cues at far left & far right edges
    const arrowPulse = reducedMotion ? 0.75 : 0.5 + 0.5 * Math.sin(t * 10);
    const arrowIdx = Math.min(11, Math.max(0, Math.round(arrowPulse * 11)));
    const arrowFg = EMERALD_FG_STYLES[arrowIdx];
    const arrowBg = EMERALD_BG_STYLES[arrowIdx];
    const arrowMidY = Math.round(rh * 0.56);
    const badgeW = 74;
    const badgeH = 22;
    const badgeTop = arrowMidY - 11;
    const leftShift = reducedMotion ? 0 : Math.floor(t * 6) % 2 === 0 ? 0 : -2;
    const rightShift = -leftShift;

    // Left escape badge
    const lx = 10 + leftShift;
    ctx.fillStyle = arrowBg;
    ctx.fillRect(lx, badgeTop, badgeW, badgeH);
    ctx.fillStyle = arrowFg;
    ctx.fillRect(lx, badgeTop, badgeW, 1);
    ctx.fillRect(lx, badgeTop + badgeH - 1, badgeW, 1);
    ctx.fillRect(lx, badgeTop, 2, badgeH);
    ctx.fillRect(lx + badgeW - 1, badgeTop, 1, badgeH);
    drawPixelChevron(ctx, lx + 6, arrowMidY - 1, -1, arrowFg);
    ctx.font = FONT_HUD_BOLD;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = arrowFg;
    ctx.fillText('逃离房门', lx + 16, arrowMidY);

    // Right escape badge
    const rx = rw - 10 - badgeW + rightShift;
    ctx.fillStyle = arrowBg;
    ctx.fillRect(rx, badgeTop, badgeW, badgeH);
    ctx.fillStyle = arrowFg;
    ctx.fillRect(rx, badgeTop, badgeW, 1);
    ctx.fillRect(rx, badgeTop + badgeH - 1, badgeW, 1);
    ctx.fillRect(rx, badgeTop, 1, badgeH);
    ctx.fillRect(rx + badgeW - 2, badgeTop, 2, badgeH);
    drawPixelChevron(ctx, rx + badgeW - 12, arrowMidY - 1, 1, arrowFg);
    ctx.textAlign = 'right';
    ctx.fillStyle = arrowFg;
    ctx.fillText('逃离房门', rx + badgeW - 16, arrowMidY);

    // 8. Urgent top-center panic strip (integer coordinates, 2px stepped border)
    const bw = 360;
    const bx = Math.round((rw - bw) / 2);
    ctx.fillStyle = 'rgba(24, 4, 10, 0.94)';
    ctx.fillRect(bx, 10, bw, 24);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(bx, 10, bw, 2);
    ctx.fillRect(bx, 32, bw, 2);
    ctx.fillRect(bx, 10, 2, 24);
    ctx.fillRect(bx + bw - 2, 10, 2, 24);
    // Pulsing pixel alarm beacon left of headline
    const beaconBright = !reducedMotion && Math.floor(t * 10) % 2 === 0;
    ctx.fillStyle = beaconBright ? '#fef2f2' : '#dc2626';
    ctx.fillRect(bx + 8, 19, 6, 6);

    ctx.fillStyle = '#fecaca';
    ctx.font = FONT_HUD_BOLD;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chase.bannerText, Math.round(rw / 2) + 4, 22);

    // 9. Crisp Integer-Pixel Chase Telemetry Strip: Sprint/Stamina + Danger Distance
    const hudY = 38;
    const hudH = 20;
    ctx.fillStyle = 'rgba(9, 4, 10, 0.9)';
    ctx.fillRect(bx, hudY, bw, hudH);
    ctx.fillStyle = '#475569';
    ctx.fillRect(bx, hudY, bw, 1);
    ctx.fillRect(bx, hudY + hudH - 1, bw, 1);
    ctx.fillRect(bx, hudY, 1, hudH);
    ctx.fillRect(bx + bw - 1, hudY, 1, hudH);
    // Center divider
    const midX = bx + 178;
    ctx.fillStyle = '#334155';
    ctx.fillRect(midX, hudY + 3, 2, hudH - 6);

    // 9a. Left half: Sprint state + 10-segment integer-pixel stamina bar
    ctx.font = FONT_HUD_MICRO;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const staminaColor =
      stamina > 0.5 ? '#10b981' : stamina > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillStyle = sprinting ? '#6ee7b7' : '#cbd5e1';
    ctx.fillText(sprinting ? '冲刺中' : '体力', bx + 8, hudY + 10);

    // Crisp pixel sprint chevron when actively fleeing
    if (sprinting) {
      const chColor = !reducedMotion && Math.floor(t * 12) % 2 === 0 ? '#6ee7b7' : '#10b981';
      drawPixelChevron(ctx, bx + 44, hudY + 9, 1, chColor);
    }

    const barX = bx + 56;
    const barY = hudY + 6;
    const segCount = 10;
    const segW = 8;
    const segGap = 2;
    const filledSegs = Math.round(stamina * segCount);
    ctx.fillStyle = '#020617';
    ctx.fillRect(barX - 1, barY - 1, segCount * (segW + segGap), 10);
    for (let i = 0; i < segCount; i++) {
      ctx.fillStyle = i < filledSegs ? staminaColor : '#1e293b';
      ctx.fillRect(barX + i * (segW + segGap), barY, segW, 8);
    }

    // 9b. Right half: Danger distance readout + 8-segment proximity bar + threat tier
    const fallbackDist = Math.hypot(playerX - chaseX, playerY - chaseY);
    const rawDist =
      Number.isFinite(chase.lastDist) && chase.lastDist > 0
        ? chase.lastDist
        : Number.isFinite(fallbackDist)
          ? fallbackDist
          : 0;
    const meterTenths = Math.min(99, Math.max(0, Math.round((rawDist / 36) * 10)));
    const distLabel = DIST_METER_LABELS[meterTenths];
    const dangerCritical = safeProximity > 0.68;
    const dangerWarn = safeProximity > 0.38;
    const dangerColor = dangerCritical
      ? !reducedMotion && Math.floor(t * 14) % 2 === 0
        ? '#fef2f2'
        : '#ef4444'
      : dangerWarn
        ? '#f97316'
        : '#f59e0b';

    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('距敌', midX + 8, hudY + 10);
    ctx.fillStyle = dangerColor;
    ctx.fillText(distLabel, midX + 34, hudY + 10);

    const dBarX = midX + 68;
    const dSegCount = 8;
    const dSegW = 7;
    const dSegGap = 2;
    const dFilled = Math.min(dSegCount, Math.max(1, Math.ceil(safeProximity * dSegCount)));
    ctx.fillStyle = '#020617';
    ctx.fillRect(dBarX - 1, barY - 1, dSegCount * (dSegW + dSegGap), 10);
    for (let i = 0; i < dSegCount; i++) {
      ctx.fillStyle =
        i < dFilled
          ? i >= 5
            ? '#ef4444'
            : i >= 3
              ? '#f97316'
              : '#f59e0b'
          : '#1e293b';
      ctx.fillRect(dBarX + i * (dSegW + dSegGap), barY, dSegW, 8);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = dangerColor;
    ctx.fillText(
      dangerCritical ? '极危' : dangerWarn ? '逼近' : '警戒',
      bx + bw - 8,
      hudY + 10
    );
  } finally {
    ctx.restore();
  }
}
