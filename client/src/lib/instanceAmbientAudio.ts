// ============================================================================
// 《东东的小屋》 Procedural Web Audio Instance Ambient Soundscape Engine
// ============================================================================
// • Zero external audio assets — 100% Web Audio API procedural synthesis
// • 15 bespoke atmospheric ambient beds for Mystery Instances, Dorm Defense,
//   all 24 Dungeon Biomes, and Town Overworld Zones
// • Single lazy AudioContext unlocked safely on first user gesture (zero
//   "AudioContext was not allowed to start" console warnings)
// • Click-free 0.55s fade-in, 0.4s fade-out, smooth dialogue ducking (~42%),
//   and deterministic node/timer teardown (zero leaked oscillators or timers)
// • Subtle master ceiling (<= 0.14) so ambient beds enrich BGM & SFX without
//   ever overpowering dialogue or combat
// ============================================================================

export type InstanceAmbientId =
  | 'midnight_train'
  | 'snowstorm'
  | 'lighthouse'
  | 'ghostship'
  | 'maple_parade'
  | 'midnight_zoo'
  | 'honey_mill'
  | 'dorm_corridor'
  | 'dungeon_cavern'
  | 'dungeon_wind'
  | 'dungeon_magma'
  | 'dungeon_cyber'
  | 'town_breeze'
  | 'town_waves'
  | 'town_stream'
  | 'town_hearth';

const MAX_MASTER_GAIN = 0.14;
const BASE_AMBIENT_GAIN = 0.115;
const DUCKED_GAIN_MULTIPLIER = 0.42;
const DEFAULT_FADE_IN_SEC = 0.55;
const DEFAULT_FADE_OUT_SEC = 0.4;
const MUTE_RAMP_SEC = 0.18;
const DUCK_ATTACK_RAMP_SEC = 0.24;
const DUCK_RELEASE_RAMP_SEC = 0.36;
const NOISE_DURATION_SEC = 4.0;
const NOISE_CROSSFADE_SEC = 0.16;
const RELOAD_AUDIO_PREFS_EVENT = 'furrytown:reload-audio-prefs';

const DUNGEON_BIOME_AMBIENT_MAP: Readonly<Record<string, InstanceAmbientId>> = {
  // Stage 1
  forest: 'dungeon_wind',
  temple: 'dungeon_cavern',
  snow: 'dungeon_wind',
  fungal: 'dungeon_cavern',
  swamp: 'dungeon_cavern',
  candy: 'dungeon_wind',
  sakura: 'dungeon_wind',
  toybox: 'dungeon_cavern',
  // Stage 2
  castle: 'dungeon_cavern',
  crystal: 'dungeon_cavern',
  school: 'dungeon_cavern',
  office: 'dungeon_cyber',
  prison: 'dungeon_cavern',
  pyramid: 'dungeon_cavern',
  steampunk: 'dungeon_magma',
  library: 'dungeon_cavern',
  // Stage 3
  volcano: 'dungeon_magma',
  alien: 'dungeon_cyber',
  cyber: 'dungeon_cyber',
  ocean: 'dungeon_cavern',
  astral: 'dungeon_wind',
  graveyard: 'dungeon_wind',
  palace: 'dungeon_wind',
  matrix: 'dungeon_cyber',
};

/**
 * Maps all 24 dungeon biome IDs (and any future biome style IDs) to one of
 * the 4 tailored dungeon ambient beds.
 */
export function resolveDungeonBiomeAmbient(biomeId: string): InstanceAmbientId {
  const key = (typeof biomeId === 'string' ? biomeId : '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(DUNGEON_BIOME_AMBIENT_MAP, key)) {
    return DUNGEON_BIOME_AMBIENT_MAP[key];
  }

  if (
    key.includes('volcan') ||
    key.includes('lava') ||
    key.includes('magma') ||
    key.includes('fire') ||
    key.includes('steam')
  ) {
    return 'dungeon_magma';
  }
  if (
    key.includes('cyber') ||
    key.includes('matrix') ||
    key.includes('alien') ||
    key.includes('neon') ||
    key.includes('office') ||
    key.includes('tech')
  ) {
    return 'dungeon_cyber';
  }
  if (
    key.includes('wind') ||
    key.includes('snow') ||
    key.includes('ice') ||
    key.includes('forest') ||
    key.includes('sakura') ||
    key.includes('astral') ||
    key.includes('star') ||
    key.includes('sky') ||
    key.includes('palace') ||
    key.includes('grave')
  ) {
    return 'dungeon_wind';
  }
  return 'dungeon_cavern';
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function hasBrowserUserActivation(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    userActivation?: { hasBeenActive?: boolean; isActive?: boolean };
  };
  return Boolean(nav.userActivation?.hasBeenActive || nav.userActivation?.isActive);
}

/**
 * Generates a seamlessly loopable Pink or Brown noise AudioBuffer (equal-power
 * wrap crossfade prevents any audible seam on loop restart).
 */
function createSeamlessNoiseBuffer(
  ctx: AudioContext,
  kind: 'pink' | 'brown'
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1024, Math.floor(sampleRate * NOISE_DURATION_SEC));
  const fadeSamples = Math.min(
    Math.floor(length * 0.1),
    Math.floor(sampleRate * NOISE_CROSSFADE_SEC)
  );
  const totalGen = length + fadeSamples;
  const raw = new Float32Array(totalGen);

  if (kind === 'pink') {
    // Paul Kellet's refined 7-stage pink noise filter
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < totalGen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.153852;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  } else {
    // Warm leaky-integrator brown noise
    let last = 0;
    for (let i = 0; i < totalGen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.024 * white) / 1.024;
      raw[i] = clamp(last * 3.1, -1, 1);
    }
  }

  const buffer = ctx.createBuffer(1, length, sampleRate);
  const out = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    out[i] = raw[i];
  }
  // Equal-power crossfade tail into head so loop boundary is click-free
  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples;
    const headWeight = Math.sin(t * Math.PI * 0.5);
    const tailWeight = Math.cos(t * Math.PI * 0.5);
    out[i] = raw[i] * headWeight + raw[length + i] * tailWeight;
  }

  return buffer;
}

interface AmbientVoiceGraph {
  id: InstanceAmbientId;
  busGain: GainNode;
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
  transients: Set<{ source: AudioScheduledSourceNode; nodes: AudioNode[] }>;
  timers: number[];
  recurringPauseFns: Array<() => void>;
  recurringResumeFns: Array<() => void>;
  disposed: boolean;
  cleanupTimer: number | null;
}

function readPersistedGlobalMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const prefsRaw = window.localStorage.getItem('dongdong_audio_prefs_v1');
    if (prefsRaw) {
      try {
        const prefs = JSON.parse(prefsRaw) as { bgmMuted?: unknown } | null;
        if (
          prefs &&
          typeof prefs === 'object' &&
          !Array.isArray(prefs) &&
          typeof prefs.bgmMuted === 'boolean'
        ) {
          return prefs.bgmMuted;
        }
      } catch {
        // Ignore malformed global audio prefs so legacy fallback key still loads
      }
    }
    const raw = window.localStorage.getItem('dongdong_world_bgm_v1');
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw) as { muted?: unknown } | null;
      return Boolean(
        parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.muted === true
      );
    } catch {
      return false;
    }
  } catch {
    return false;
  }
}

class InstanceAmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;

  private activeGraph: AmbientVoiceGraph | null = null;
  private retiringGraphs = new Set<AmbientVoiceGraph>();

  private desiredId: InstanceAmbientId | null = null;
  private volumeScale = 1.0;
  private muted = false;
  private externalMuted = false;
  private townMutedOverride = false;
  private ducked = false;
  private userGestureSeen = false;
  private gestureListenersBound = false;
  private suspendedByVisibility = false;
  private visibilityCleanup: (() => void) | null = null;
  private reloadAudioPrefsCleanup: (() => void) | null = null;
  private idleSuspendTimer: number | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.muted = readPersistedGlobalMuted();
      this.userGestureSeen = hasBrowserUserActivation();
      this.bindGestureListeners();
      this.bindVisibilityListener();
      this.bindReloadAudioPrefsSync();
    }
  }

  private bindReloadAudioPrefsSync(): void {
    if (typeof window === 'undefined' || this.reloadAudioPrefsCleanup) return;
    const onReloadAudioPrefs = (e: Event) => {
      const detail = (e as CustomEvent<{ directCalled?: boolean }>).detail;
      if (detail?.directCalled) return;
      this.reloadPersistence();
    };
    window.addEventListener(RELOAD_AUDIO_PREFS_EVENT, onReloadAudioPrefs);
    this.reloadAudioPrefsCleanup = () => {
      window.removeEventListener(RELOAD_AUDIO_PREFS_EVENT, onReloadAudioPrefs);
    };
  }

  private isEffectivelyMuted(): boolean {
    const townBlocked =
      this.townMutedOverride && Boolean(this.desiredId && this.desiredId.startsWith('town_'));
    return this.muted || this.externalMuted || townBlocked;
  }

  public reloadPersistence(): void {
    this.muted = readPersistedGlobalMuted();
    this.applyMasterGain(MUTE_RAMP_SEC);
    if (
      !this.isEffectivelyMuted() &&
      this.volumeScale > 0.001 &&
      this.desiredId &&
      !this.activeGraph &&
      this.canStartAudioContext()
    ) {
      this.activateGraph(this.desiredId, DEFAULT_FADE_IN_SEC);
    }
  }

  private isResumableState(ctx: AudioContext): boolean {
    const state = ctx.state as string;
    return state === 'suspended' || state === 'interrupted';
  }

  private pauseActiveGraphTimers(): void {
    const graph = this.activeGraph;
    if (!graph || graph.disposed) return;
    for (const pauseFn of graph.recurringPauseFns) {
      try {
        pauseFn();
      } catch {
        // Ignore timer pause errors
      }
    }
  }

  private resumeActiveGraphTimers(): void {
    if (
      (typeof document !== 'undefined' && document.hidden) ||
      this.isEffectivelyMuted() ||
      this.volumeScale <= 0.001
    ) {
      return;
    }
    const graph = this.activeGraph;
    if (!graph || graph.disposed) return;
    for (const resumeFn of graph.recurringResumeFns) {
      try {
        resumeFn();
      } catch {
        // Ignore timer resume errors
      }
    }
  }

  private suspendContextForHiddenTab(ctx: AudioContext): void {
    this.suspendedByVisibility = true;
    try {
      const res = ctx.suspend();
      if (res && typeof res.then === 'function') {
        res
          .then(() => {
            if (
              typeof document !== 'undefined' &&
              !document.hidden &&
              this.ctx === ctx &&
              this.isResumableState(ctx)
            ) {
              this.suspendedByVisibility = false;
              if (
                !this.isEffectivelyMuted() &&
                this.volumeScale > 0.001 &&
                this.activeGraph !== null
              ) {
                try {
                  const resumeRes = ctx.resume();
                  if (resumeRes && typeof resumeRes.then === 'function') {
                    resumeRes
                      .then(() => {
                        if (
                          typeof document !== 'undefined' &&
                          !document.hidden &&
                          this.ctx === ctx &&
                          ctx.state === 'running'
                        ) {
                          this.resumeActiveGraphTimers();
                        }
                      })
                      .catch(() => {});
                  } else if (ctx.state === 'running') {
                    this.resumeActiveGraphTimers();
                  }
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

  private bindVisibilityListener(): void {
    if (typeof document === 'undefined' || this.visibilityCleanup) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        this.pauseActiveGraphTimers();
        if (this.ctx && this.ctx.state === 'running') {
          this.suspendContextForHiddenTab(this.ctx);
        }
        return;
      }
      if (
        this.ctx &&
        this.isResumableState(this.ctx) &&
        !this.isEffectivelyMuted() &&
        this.volumeScale > 0.001 &&
        this.activeGraph !== null &&
        this.canStartAudioContext()
      ) {
        this.suspendedByVisibility = false;
        const ctx = this.ctx;
        try {
          const resumeRes = ctx.resume();
          if (resumeRes && typeof resumeRes.then === 'function') {
            resumeRes
              .then(() => {
                if (
                  typeof document !== 'undefined' &&
                  !document.hidden &&
                  this.ctx === ctx &&
                  ctx.state === 'running' &&
                  !this.isEffectivelyMuted() &&
                  this.volumeScale > 0.001 &&
                  this.activeGraph !== null
                ) {
                  this.resumeActiveGraphTimers();
                }
              })
              .catch(() => {});
          } else if (ctx.state === 'running') {
            this.resumeActiveGraphTimers();
          }
        } catch {
          // Ignore resume errors
        }
      } else {
        this.suspendedByVisibility = false;
        if (
          this.ctx &&
          this.ctx.state === 'running' &&
          !this.isEffectivelyMuted() &&
          this.volumeScale > 0.001 &&
          this.activeGraph !== null
        ) {
          this.resumeActiveGraphTimers();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private unbindVisibilityListener(): void {
    if (this.visibilityCleanup) {
      this.visibilityCleanup();
      this.visibilityCleanup = null;
    }
    this.suspendedByVisibility = false;
  }

  private bindGestureListeners(): void {
    if (typeof window === 'undefined' || this.gestureListenersBound) return;
    this.gestureListenersBound = true;

    const onGesture = (event?: Event) => {
      if (
        typeof Element !== 'undefined' &&
        event?.target instanceof Element &&
        event.target.closest('[data-bgm-mute-toggle]')
      ) {
        return;
      }
      this.userGestureSeen = true;
      this.unbindGestureListeners();
      if (this.desiredId !== null && !this.isEffectivelyMuted()) {
        this.unlock();
      }
    };

    this.gestureHandlerRef = onGesture;
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
    window.addEventListener('mousedown', onGesture, { capture: true, passive: true });
  }

  private gestureHandlerRef: ((event?: Event) => void) | null = null;

  private unbindGestureListeners(): void {
    if (typeof window === 'undefined' || !this.gestureListenersBound || !this.gestureHandlerRef) {
      return;
    }
    const handler = this.gestureHandlerRef;
    window.removeEventListener('pointerdown', handler, { capture: true });
    window.removeEventListener('keydown', handler, { capture: true });
    window.removeEventListener('touchstart', handler, { capture: true });
    window.removeEventListener('mousedown', handler, { capture: true });
    this.gestureListenersBound = false;
    this.gestureHandlerRef = null;
  }

  private canStartAudioContext(): boolean {
    if (typeof window === 'undefined') return false;
    if (this.userGestureSeen) return true;
    if (hasBrowserUserActivation()) {
      this.userGestureSeen = true;
      this.unbindGestureListeners();
      return true;
    }
    return false;
  }

  private ensureContext(allowCreateWithoutGesture = false): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!allowCreateWithoutGesture && !this.canStartAudioContext()) {
      return null;
    }

    if (this.ctx && this.ctx.state === 'closed') {
      if (this.activeGraph) {
        this.clearGraphTimers(this.activeGraph);
        this.activeGraph.disposed = true;
        this.activeGraph = null;
      }
      this.ctx = null;
      this.masterGain = null;
      this.pinkBuffer = null;
      this.brownBuffer = null;
    }

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      let ctx: AudioContext;
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
      try {
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(this.computeTargetMasterGain(), ctx.currentTime);
        masterGain.connect(ctx.destination);
        const pinkBuffer = createSeamlessNoiseBuffer(ctx, 'pink');
        const brownBuffer = createSeamlessNoiseBuffer(ctx, 'brown');
        this.ctx = ctx;
        this.masterGain = masterGain;
        this.pinkBuffer = pinkBuffer;
        this.brownBuffer = brownBuffer;
      } catch {
        this.ctx = null;
        this.masterGain = null;
        this.pinkBuffer = null;
        this.brownBuffer = null;
        try {
          ctx.close().catch(() => {});
        } catch {
          // Ignore close errors
        }
        return null;
      }
    }

    if (
      typeof document !== 'undefined' &&
      document.hidden &&
      this.ctx &&
      this.ctx.state === 'running'
    ) {
      this.suspendContextForHiddenTab(this.ctx);
    } else if (
      this.isResumableState(this.ctx) &&
      (this.userGestureSeen || allowCreateWithoutGesture)
    ) {
      if (typeof document !== 'undefined' && document.hidden) {
        if (!this.isEffectivelyMuted() && this.volumeScale > 0.001) {
          this.suspendedByVisibility = true;
        }
      } else {
        this.ctx.resume().catch(() => {});
      }
    }

    return this.ctx;
  }

  private computeTargetMasterGain(): number {
    if (this.isEffectivelyMuted() || this.volumeScale <= 0.001) return 0.0001;
    const baseScaled = clamp(
      BASE_AMBIENT_GAIN * clamp(this.volumeScale, 0, 1.5),
      0.0001,
      MAX_MASTER_GAIN
    );
    const duckFactor = this.ducked ? DUCKED_GAIN_MULTIPLIER : 1.0;
    return clamp(baseScaled * duckFactor, 0.0001, MAX_MASTER_GAIN);
  }

  private rampGainSmoothly(
    param: AudioParam,
    target: number,
    now: number,
    rampSec: number,
    minVal = 0.0001,
    maxVal = 1.0
  ): void {
    if (!Number.isFinite(now)) return;
    const safeTarget = Number.isFinite(target) ? clamp(target, minVal, maxVal) : minVal;
    const safeRampSec = Number.isFinite(rampSec) ? Math.max(0, rampSec) : 0;
    const safeRamp = Math.max(0.02, safeRampSec);
    try {
      const paramWithHold = param as AudioParam & {
        cancelAndHoldAtTime?: (cancelTime: number) => AudioParam;
      };
      if (typeof paramWithHold.cancelAndHoldAtTime === 'function') {
        paramWithHold.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(clamp(param.value, minVal, maxVal), now);
      }
      param.linearRampToValueAtTime(safeTarget, now + safeRamp);
    } catch {
      try {
        param.setTargetAtTime(safeTarget, now, Math.max(0.015, safeRamp / 3));
      } catch {
        // Ignore if AudioContext is already closing/closed
      }
    }
  }

  private clearIdleSuspendTimer(): void {
    if (this.idleSuspendTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.idleSuspendTimer);
      this.idleSuspendTimer = null;
    }
  }

  private suspendContextWithRecovery(ctx: AudioContext): void {
    try {
      const res = ctx.suspend();
      if (res && typeof res.then === 'function') {
        res
          .then(() => {
            if (
              this.ctx === ctx &&
              this.isResumableState(ctx) &&
              !this.isEffectivelyMuted() &&
              this.volumeScale > 0.001 &&
              this.activeGraph !== null &&
              !(typeof document !== 'undefined' && document.hidden)
            ) {
              try {
                const resumeRes = ctx.resume();
                if (resumeRes && typeof resumeRes.then === 'function') {
                  resumeRes
                    .then(() => {
                      if (
                        this.ctx === ctx &&
                        ctx.state === 'running' &&
                        !this.isEffectivelyMuted() &&
                        this.volumeScale > 0.001 &&
                        this.activeGraph !== null &&
                        !(typeof document !== 'undefined' && document.hidden)
                      ) {
                        this.resumeActiveGraphTimers();
                      }
                    })
                    .catch(() => {});
                } else if (ctx.state === 'running') {
                  this.resumeActiveGraphTimers();
                }
              } catch {
                // Ignore resume errors
              }
            }
          })
          .catch(() => {});
      }
    } catch {
      // Ignore suspend errors
    }
  }

  private applyMasterGain(rampSec = MUTE_RAMP_SEC): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    this.clearIdleSuspendTimer();
    const now = this.ctx.currentTime;
    const target = this.computeTargetMasterGain();
    this.rampGainSmoothly(this.masterGain.gain, target, now, rampSec, 0.0001, MAX_MASTER_GAIN);

    if (this.isEffectivelyMuted() || this.volumeScale <= 0.001) {
      this.pauseActiveGraphTimers();
      const delayMs = Math.ceil((Math.max(0.02, rampSec) + 0.08) * 1000);
      const suspendIfSilent = () => {
        this.idleSuspendTimer = null;
        if (
          this.ctx &&
          this.ctx.state === 'running' &&
          (this.isEffectivelyMuted() ||
            this.volumeScale <= 0.001 ||
            (!this.activeGraph && this.retiringGraphs.size === 0 && !this.desiredId))
        ) {
          this.pauseActiveGraphTimers();
          this.suspendContextWithRecovery(this.ctx);
        }
      };
      if (typeof window === 'undefined') {
        suspendIfSilent();
      } else {
        this.idleSuspendTimer = window.setTimeout(suspendIfSilent, delayMs);
      }
    } else if (
      this.isResumableState(this.ctx) &&
      this.canStartAudioContext() &&
      this.activeGraph !== null
    ) {
      if (typeof document !== 'undefined' && document.hidden) {
        this.suspendedByVisibility = true;
      } else {
        const ctx = this.ctx;
        ctx
          .resume()
          .then(() => {
            if (
              typeof document !== 'undefined' &&
              !document.hidden &&
              this.ctx === ctx &&
              ctx.state === 'running' &&
              !this.isEffectivelyMuted() &&
              this.volumeScale > 0.001 &&
              this.activeGraph !== null
            ) {
              this.resumeActiveGraphTimers();
            }
          })
          .catch(() => {});
      }
    } else if (
      this.ctx.state === 'running' &&
      this.activeGraph !== null &&
      !(typeof document !== 'undefined' && document.hidden)
    ) {
      this.resumeActiveGraphTimers();
    }
  }

  /**
   * Safe unlock helper — call inside user-gesture handlers or let the global
   * first-gesture capture listener trigger it automatically.
   */
  public unlock(): void {
    this.userGestureSeen = true;
    this.clearIdleSuspendTimer();
    if (!this.desiredId || this.isEffectivelyMuted() || this.volumeScale <= 0.001) {
      return;
    }
    const ctx = this.ensureContext(true);
    if (!ctx) return;

    if (this.isResumableState(ctx)) {
      if (typeof document !== 'undefined' && document.hidden) {
        this.suspendedByVisibility = true;
      } else {
        const resumeRes = ctx.resume();
        if (resumeRes && typeof resumeRes.then === 'function') {
          resumeRes
            .then(() => {
              if (
                !this.isEffectivelyMuted() &&
                this.volumeScale > 0.001 &&
                this.ctx === ctx &&
                ctx.state === 'running' &&
                !(typeof document !== 'undefined' && document.hidden)
              ) {
                this.resumeActiveGraphTimers();
              }
            })
            .catch(() => {});
        } else if (
          !this.isEffectivelyMuted() &&
          this.volumeScale > 0.001 &&
          this.ctx === ctx &&
          ctx.state === 'running' &&
          !(typeof document !== 'undefined' && document.hidden)
        ) {
          this.resumeActiveGraphTimers();
        }
      }
    }

    if (this.desiredId && (!this.activeGraph || this.activeGraph.id !== this.desiredId)) {
      this.activateGraph(this.desiredId, DEFAULT_FADE_IN_SEC);
    } else {
      this.applyMasterGain(0.18);
    }
  }

  public getActiveId(): InstanceAmbientId | null {
    return this.desiredId;
  }

  public isMuted(): boolean {
    return this.isEffectivelyMuted();
  }

  public isDucked(): boolean {
    return this.ducked;
  }

  /**
   * Smoothly attenuates the ambient bed to ~42% during intense dialogue or
   * cutscenes and restores smoothly to 100% afterwards, always respecting
   * user mute and volume settings.
   */
  public setDucked(ducked: boolean): void {
    const next = Boolean(ducked);
    if (this.ducked === next) return;
    this.ducked = next;
    this.applyMasterGain(next ? DUCK_ATTACK_RAMP_SEC : DUCK_RELEASE_RAMP_SEC);
  }

  public setMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (this.muted === next) {
      this.applyMasterGain(MUTE_RAMP_SEC);
      return;
    }
    this.muted = next;
    this.applyMasterGain(MUTE_RAMP_SEC);
    if (
      !this.isEffectivelyMuted() &&
      this.volumeScale > 0.001 &&
      this.desiredId &&
      !this.activeGraph &&
      this.canStartAudioContext()
    ) {
      this.activateGraph(this.desiredId, DEFAULT_FADE_IN_SEC);
    }
  }

  /**
   * Transient external-mute override (e.g. Android background, Music Box, Story Theater,
   * Pomodoro ambient) kept separate from persisted global mute so reloadPersistence()
   * cannot clobber active overlay silences regardless of listener/call order.
   */
  public setExternalMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (this.externalMuted === next) {
      this.applyMasterGain(MUTE_RAMP_SEC);
      return;
    }
    this.externalMuted = next;
    this.applyMasterGain(MUTE_RAMP_SEC);
    if (
      !this.isEffectivelyMuted() &&
      this.volumeScale > 0.001 &&
      this.desiredId &&
      !this.activeGraph &&
      this.canStartAudioContext()
    ) {
      this.activateGraph(this.desiredId, DEFAULT_FADE_IN_SEC);
    }
  }

  /**
   * Transient town-only mute override (e.g. WorldBgmEngine paused or legacy chiptune active)
   * scoped strictly to `town_*` beds so non-town instance beds are never affected and
   * reloadPersistence() cannot unmute a paused town ambient bed.
   */
  public setTownMutedOverride(muted: boolean): void {
    const next = Boolean(muted);
    if (this.townMutedOverride === next) {
      this.applyMasterGain(MUTE_RAMP_SEC);
      return;
    }
    this.townMutedOverride = next;
    this.applyMasterGain(MUTE_RAMP_SEC);
    if (
      !this.isEffectivelyMuted() &&
      this.volumeScale > 0.001 &&
      this.desiredId &&
      !this.activeGraph &&
      this.canStartAudioContext()
    ) {
      this.activateGraph(this.desiredId, DEFAULT_FADE_IN_SEC);
    }
  }

  public syncVolume(volumeScale?: number): void {
    if (typeof volumeScale === 'number' && Number.isFinite(volumeScale)) {
      this.volumeScale = clamp(volumeScale, 0, 1.5);
    }
    if (
      !this.isEffectivelyMuted() &&
      this.volumeScale > 0.001 &&
      this.desiredId &&
      !this.activeGraph &&
      (this.userGestureSeen || this.canStartAudioContext())
    ) {
      this.activateGraph(this.desiredId, DEFAULT_FADE_IN_SEC);
      return;
    }
    this.applyMasterGain(MUTE_RAMP_SEC);
  }

  public start(id: InstanceAmbientId, volumeScale?: number): void {
    this.bindVisibilityListener();
    this.bindReloadAudioPrefsSync();
    if (typeof volumeScale === 'number' && Number.isFinite(volumeScale)) {
      this.volumeScale = clamp(volumeScale, 0, 1.5);
    }

    const alreadyActiveSame =
      this.desiredId === id && this.activeGraph !== null && this.activeGraph.id === id;
    this.desiredId = id;

    if (this.isEffectivelyMuted() || this.volumeScale <= 0.001) {
      if (this.activeGraph && this.activeGraph.id !== id) {
        this.retireGraph(this.activeGraph, DEFAULT_FADE_OUT_SEC);
        this.activeGraph = null;
      } else if (this.activeGraph) {
        this.applyMasterGain(MUTE_RAMP_SEC);
      }
      if (!this.canStartAudioContext()) {
        this.bindGestureListeners();
      }
      return;
    }

    if (alreadyActiveSame) {
      this.applyMasterGain(MUTE_RAMP_SEC);
      return;
    }

    // If no user gesture has occurred yet, defer AudioContext creation until
    // first interaction so Chromium never logs autoplay warnings.
    if (!this.canStartAudioContext()) {
      this.bindGestureListeners();
      return;
    }

    this.activateGraph(id, DEFAULT_FADE_IN_SEC);
  }

  public stop(fadeOutSec = DEFAULT_FADE_OUT_SEC): void {
    this.desiredId = null;
    if (this.activeGraph) {
      this.retireGraph(this.activeGraph, fadeOutSec);
      this.activeGraph = null;
    }
  }

  /**
   * Deterministic full teardown of all active & retiring graphs, timers,
   * transient voices, listeners, and the underlying AudioContext.
   */
  public dispose(): void {
    this.desiredId = null;
    this.ducked = false;
    this.externalMuted = false;
    this.townMutedOverride = false;
    this.clearIdleSuspendTimer();
    this.unbindGestureListeners();
    this.unbindVisibilityListener();
    if (this.reloadAudioPrefsCleanup) {
      this.reloadAudioPrefsCleanup();
      this.reloadAudioPrefsCleanup = null;
    }

    if (this.activeGraph) {
      const active = this.activeGraph;
      this.activeGraph = null;
      this.clearGraphTimers(active);
      active.disposed = true;
      this.finalizeGraphCleanup(active);
    }

    for (const retiring of Array.from(this.retiringGraphs)) {
      this.clearGraphTimers(retiring);
      retiring.disposed = true;
      this.finalizeGraphCleanup(retiring);
    }
    this.retiringGraphs.clear();

    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Already disconnected
      }
      this.masterGain = null;
    }

    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      if (ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }

    this.pinkBuffer = null;
    this.brownBuffer = null;
  }

  private clearGraphTimers(graph: AmbientVoiceGraph): void {
    if (typeof window !== 'undefined') {
      for (const timerId of graph.timers) {
        window.clearTimeout(timerId);
        window.clearInterval(timerId);
      }
      if (graph.cleanupTimer !== null) {
        window.clearTimeout(graph.cleanupTimer);
      }
    }
    graph.timers.length = 0;
    graph.recurringPauseFns.length = 0;
    graph.recurringResumeFns.length = 0;
    graph.cleanupTimer = null;
  }

  private trackTransient(
    graph: AmbientVoiceGraph,
    source: AudioScheduledSourceNode,
    nodes: AudioNode[]
  ): void {
    const entry = { source, nodes };
    graph.transients.add(entry);
    source.onended = () => {
      graph.transients.delete(entry);
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
    };
  }

  private activateGraph(id: InstanceAmbientId, fadeInSec: number): void {
    this.clearIdleSuspendTimer();
    const ctx = this.ensureContext(false);
    if (!ctx || !this.masterGain) return;

    if (this.activeGraph) {
      if (this.activeGraph.id === id) {
        this.applyMasterGain(MUTE_RAMP_SEC);
        return;
      }
      this.retireGraph(this.activeGraph, DEFAULT_FADE_OUT_SEC);
      this.activeGraph = null;
    }

    let graph: AmbientVoiceGraph | null = null;
    try {
      const now = ctx.currentTime;
      const busGain = ctx.createGain();
      busGain.gain.setValueAtTime(0.0001, now);
      busGain.gain.linearRampToValueAtTime(1.0, now + Math.max(0.05, fadeInSec));
      busGain.connect(this.masterGain);

      graph = {
        id,
        busGain,
        nodes: [busGain],
        sources: [],
        transients: new Set(),
        timers: [],
        recurringPauseFns: [],
        recurringResumeFns: [],
        disposed: false,
        cleanupTimer: null,
      };

      this.buildProfile(ctx, graph, id);
      this.activeGraph = graph;
      this.applyMasterGain(0.18);
    } catch {
      if (graph) {
        graph.disposed = true;
        this.finalizeGraphCleanup(graph);
      }
    }
  }

  private retireGraph(graph: AmbientVoiceGraph, fadeOutSec: number): void {
    if (graph.disposed) return;
    graph.disposed = true;

    // Immediately clear periodic transient schedulers so nothing new fires during fade-out
    this.clearGraphTimers(graph);

    const safeFade = Number.isFinite(fadeOutSec)
      ? Math.max(0.04, Math.min(30, fadeOutSec))
      : DEFAULT_FADE_OUT_SEC;
    if (this.ctx && this.ctx.state !== 'closed') {
      const now = this.ctx.currentTime;
      this.rampGainSmoothly(graph.busGain.gain, 0.0001, now, safeFade, 0.0001, 1.0);
    }

    this.retiringGraphs.add(graph);
    if (typeof window === 'undefined') {
      this.finalizeGraphCleanup(graph);
    } else {
      graph.cleanupTimer = window.setTimeout(() => {
        graph.cleanupTimer = null;
        this.finalizeGraphCleanup(graph);
      }, Math.ceil((safeFade + 0.08) * 1000));
    }
  }

  private finalizeGraphCleanup(graph: AmbientVoiceGraph): void {
    this.clearGraphTimers(graph);
    this.retiringGraphs.delete(graph);

    for (const entry of Array.from(graph.transients)) {
      entry.source.onended = null;
      try {
        entry.source.stop();
      } catch {
        // Already stopped
      }
      for (const node of entry.nodes) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
    }
    graph.transients.clear();

    for (const src of graph.sources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
      try {
        src.disconnect();
      } catch {
        // Already disconnected
      }
    }
    graph.sources.length = 0;

    for (const node of graph.nodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
    graph.nodes.length = 0;

    if (
      !this.activeGraph &&
      this.retiringGraphs.size === 0 &&
      (!this.desiredId || this.isEffectivelyMuted() || this.volumeScale <= 0.001) &&
      this.ctx &&
      this.ctx.state === 'running'
    ) {
      this.suspendContextWithRecovery(this.ctx);
    }
  }

  // --------------------------------------------------------------------------
  // Synthesis Building Blocks
  // --------------------------------------------------------------------------

  private addLoopingNoise(
    ctx: AudioContext,
    graph: AmbientVoiceGraph,
    kind: 'pink' | 'brown'
  ): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = kind === 'pink' ? this.pinkBuffer : this.brownBuffer;
    src.loop = true;
    const offset = Math.random() * (NOISE_DURATION_SEC * 0.7);
    src.start(ctx.currentTime, offset);
    graph.sources.push(src);
    graph.nodes.push(src);
    return src;
  }

  private addOsc(
    ctx: AudioContext,
    graph: AmbientVoiceGraph,
    type: OscillatorType,
    freq: number
  ): OscillatorNode {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.start(ctx.currentTime);
    graph.sources.push(osc);
    graph.nodes.push(osc);
    return osc;
  }

  private addFilter(
    ctx: AudioContext,
    graph: AmbientVoiceGraph,
    type: BiquadFilterType,
    freq: number,
    q = 1.0
  ): BiquadFilterNode {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, ctx.currentTime);
    filter.Q.setValueAtTime(q, ctx.currentTime);
    graph.nodes.push(filter);
    return filter;
  }

  private addGain(ctx: AudioContext, graph: AmbientVoiceGraph, value: number): GainNode {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(value, ctx.currentTime);
    graph.nodes.push(gain);
    return gain;
  }

  private addLfo(
    ctx: AudioContext,
    graph: AmbientVoiceGraph,
    rateHz: number,
    depth: number,
    target: AudioParam
  ): void {
    const lfo = this.addOsc(ctx, graph, 'sine', rateHz);
    const lfoGain = this.addGain(ctx, graph, depth);
    lfo.connect(lfoGain);
    lfoGain.connect(target);
  }

  private scheduleRecurring(
    graph: AmbientVoiceGraph,
    minMs: number,
    maxMs: number,
    fn: () => void,
    initialMinMs?: number,
    initialMaxMs?: number
  ): void {
    let timerId: number | null = null;
    let pausedByHidden = false;

    const removeTimerId = (id: number) => {
      const idx = graph.timers.indexOf(id);
      if (idx >= 0) graph.timers.splice(idx, 1);
    };

    const scheduleNext = (lo: number, hi: number) => {
      if (graph.disposed || timerId !== null) return;
      if (
        (typeof document !== 'undefined' && document.hidden) ||
        this.isEffectivelyMuted() ||
        this.volumeScale <= 0.001
      ) {
        pausedByHidden = true;
        return;
      }
      pausedByHidden = false;
      const delay = Math.max(80, Math.round(randomBetween(lo, hi)));
      const id = window.setTimeout(() => {
        if (timerId === id) timerId = null;
        removeTimerId(id);
        if (graph.disposed) return;
        if (
          (typeof document !== 'undefined' && document.hidden) ||
          this.isEffectivelyMuted() ||
          this.volumeScale <= 0.001
        ) {
          pausedByHidden = true;
          return;
        }
        if (
          this.ctx &&
          this.ctx.state === 'running' &&
          !this.isEffectivelyMuted() &&
          this.volumeScale > 0.001
        ) {
          try {
            fn();
          } catch {
            // Guard against transient scheduling errors
          }
        }
        scheduleNext(minMs, maxMs);
      }, delay);
      timerId = id;
      graph.timers.push(id);
    };

    graph.recurringPauseFns.push(() => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        removeTimerId(timerId);
        timerId = null;
      }
      pausedByHidden = true;
    });

    graph.recurringResumeFns.push(() => {
      if (graph.disposed || !pausedByHidden || timerId !== null) return;
      if (
        (typeof document !== 'undefined' && document.hidden) ||
        this.isEffectivelyMuted() ||
        this.volumeScale <= 0.001
      ) {
        return;
      }
      scheduleNext(minMs * 0.45, maxMs * 0.85);
    });

    scheduleNext(initialMinMs ?? minMs * 0.45, initialMaxMs ?? maxMs * 0.75);
  }

  private triggerNoiseBurst(
    ctx: AudioContext,
    graph: AmbientVoiceGraph,
    dest: AudioNode,
    kind: 'pink' | 'brown',
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    peakGain: number,
    durationSec: number,
    delaySec = 0
  ): void {
    const buffer = kind === 'pink' ? this.pinkBuffer : this.brownBuffer;
    if (!buffer || graph.disposed) return;
    const now = ctx.currentTime + delaySec;
    const safePeak = Math.max(0.0002, peakGain);
    const safeDur = Math.max(0.012, durationSec);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(safePeak, now + Math.min(0.008, safeDur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

    src.connect(filter);
    filter.connect(env);
    env.connect(dest);

    const offset = Math.random() * Math.max(0.1, NOISE_DURATION_SEC - safeDur - 0.1);
    this.trackTransient(graph, src, [src, filter, env]);
    src.start(now, offset, safeDur + 0.03);
  }

  // --------------------------------------------------------------------------
  // 11 Bespoke Procedural Ambient Soundscapes
  // --------------------------------------------------------------------------

  private buildProfile(
    ctx: AudioContext,
    graph: AmbientVoiceGraph,
    id: InstanceAmbientId
  ): void {
    switch (id) {
      case 'midnight_train':
        this.buildMidnightTrain(ctx, graph);
        break;
      case 'snowstorm':
        this.buildSnowstorm(ctx, graph);
        break;
      case 'lighthouse':
        this.buildLighthouse(ctx, graph);
        break;
      case 'ghostship':
        this.buildGhostship(ctx, graph);
        break;
      case 'maple_parade':
        this.buildMapleParade(ctx, graph);
        break;
      case 'midnight_zoo':
        this.buildMidnightZoo(ctx, graph);
        break;
      case 'dorm_corridor':
        this.buildDormCorridor(ctx, graph);
        break;
      case 'dungeon_cavern':
        this.buildDungeonCavern(ctx, graph);
        break;
      case 'dungeon_wind':
        this.buildDungeonWind(ctx, graph);
        break;
      case 'dungeon_magma':
        this.buildDungeonMagma(ctx, graph);
        break;
      case 'dungeon_cyber':
        this.buildDungeonCyber(ctx, graph);
        break;
      case 'honey_mill':
      case 'town_breeze':
        this.buildTownBreeze(ctx, graph);
        break;
      case 'town_waves':
        this.buildTownWaves(ctx, graph);
        break;
      case 'town_stream':
        this.buildTownStream(ctx, graph);
        break;
      case 'town_hearth':
        this.buildTownHearth(ctx, graph);
        break;
    }
  }

  /**
   * 1. Midnight Train (K404): subtle muffled carriage wind + soft rhythmic
   *    steel rail "clack-clack ... clack-clack" (~1.35s cycle, warm lowpass).
   */
  private buildMidnightTrain(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Muffled exterior rush & bogie rumble
    const windSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const windLp = this.addFilter(ctx, graph, 'lowpass', 320, 0.8);
    const windGain = this.addGain(ctx, graph, 0.44);
    this.addLfo(ctx, graph, 0.17, 55, windLp.frequency);
    windSrc.connect(windLp);
    windLp.connect(windGain);
    windGain.connect(graph.busGain);

    // Subtle low bogie warmth
    const humOsc = this.addOsc(ctx, graph, 'sine', 56);
    const humGain = this.addGain(ctx, graph, 0.055);
    humOsc.connect(humGain);
    humGain.connect(graph.busGain);

    // Warm lowpassed rail clack-clack bus
    const clackLp = this.addFilter(ctx, graph, 'lowpass', 580, 0.7);
    clackLp.connect(graph.busGain);

    const fireRailPulse = (delaySec: number, strength: number) => {
      const now = ctx.currentTime + delaySec;
      // Soft muffled metallic click
      this.triggerNoiseBurst(
        ctx,
        graph,
        clackLp,
        'pink',
        'bandpass',
        310 + Math.random() * 45,
        2.1,
        0.24 * strength,
        0.075,
        delaySec
      );
      // Warm low wheel-joint thud
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(64, now + 0.07);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.11 * strength, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(env);
      env.connect(clackLp);
      this.trackTransient(graph, osc, [osc, env]);
      osc.start(now);
      osc.stop(now + 0.09);
    };

    // ~1.35s rail joint cycle: clack-clack ... pause ... clack-clack
    this.scheduleRecurring(
      graph,
      1315,
      1385,
      () => {
        fireRailPulse(0, 1.0);
        fireRailPulse(0.215, 0.78);
      },
      450,
      700
    );
  }

  /**
   * 2. Snowstorm Manor: slowly modulating band-pass howling blizzard wind +
   *    soft subtle warm fireplace crackle ticks.
   */
  private buildSnowstorm(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Howling exterior wind
    const howlSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const howlBp = this.addFilter(ctx, graph, 'bandpass', 520, 2.5);
    const howlGain = this.addGain(ctx, graph, 0.36);
    this.addLfo(ctx, graph, 0.13, 210, howlBp.frequency);
    this.addLfo(ctx, graph, 0.08, 0.1, howlGain.gain);
    howlSrc.connect(howlBp);
    howlBp.connect(howlGain);
    howlGain.connect(graph.busGain);

    // Cold low draft under the eaves
    const draftSrc = this.addLoopingNoise(ctx, graph, 'brown');
    const draftLp = this.addFilter(ctx, graph, 'lowpass', 240, 0.9);
    const draftGain = this.addGain(ctx, graph, 0.34);
    draftSrc.connect(draftLp);
    draftLp.connect(draftGain);
    draftGain.connect(graph.busGain);

    // Soft warm fireplace crackle ticks
    this.scheduleRecurring(
      graph,
      260,
      980,
      () => {
        const freq = randomBetween(1850, 3400);
        const dur = randomBetween(0.014, 0.032);
        const vol = randomBetween(0.05, 0.13);
        this.triggerNoiseBurst(ctx, graph, graph.busGain, 'pink', 'bandpass', freq, 2.8, vol, dur);
        if (Math.random() < 0.35) {
          this.triggerNoiseBurst(
            ctx,
            graph,
            graph.busGain,
            'pink',
            'bandpass',
            randomBetween(2200, 3800),
            3.0,
            vol * 0.65,
            0.016,
            randomBetween(0.04, 0.09)
          );
        }
      },
      300,
      650
    );
  }

  /**
   * 3. Lighthouse: slow rolling ocean surf wave swell (0.14 Hz LFO filtered
   *    pink noise) + gentle rain mist.
   */
  private buildLighthouse(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Ocean surf swell (exact 0.14 Hz LFO)
    const surfSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const surfLp = this.addFilter(ctx, graph, 'lowpass', 460, 0.85);
    const surfGain = this.addGain(ctx, graph, 0.42);
    this.addLfo(ctx, graph, 0.14, 240, surfLp.frequency);
    this.addLfo(ctx, graph, 0.14, 0.18, surfGain.gain);
    surfSrc.connect(surfLp);
    surfLp.connect(surfGain);
    surfGain.connect(graph.busGain);

    // Gentle rain mist shimmer
    const rainSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const rainBp = this.addFilter(ctx, graph, 'bandpass', 2850, 0.85);
    const rainGain = this.addGain(ctx, graph, 0.12);
    this.addLfo(ctx, graph, 0.21, 0.025, rainGain.gain);
    rainSrc.connect(rainBp);
    rainBp.connect(rainGain);
    rainGain.connect(graph.busGain);
  }

  /**
   * 4. Ghost Ship: deep oceanic hull swell + occasional distant low wooden
   *    timber creak.
   */
  private buildGhostship(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Deep oceanic hull swell
    const swellSrc = this.addLoopingNoise(ctx, graph, 'brown');
    const swellLp = this.addFilter(ctx, graph, 'lowpass', 210, 1.1);
    const swellGain = this.addGain(ctx, graph, 0.48);
    this.addLfo(ctx, graph, 0.11, 80, swellLp.frequency);
    this.addLfo(ctx, graph, 0.11, 0.14, swellGain.gain);
    swellSrc.connect(swellLp);
    swellLp.connect(swellGain);
    swellGain.connect(graph.busGain);

    // Subtle deep cabin resonance
    const hullOsc = this.addOsc(ctx, graph, 'sine', 52);
    const hullGain = this.addGain(ctx, graph, 0.065);
    hullOsc.connect(hullGain);
    hullGain.connect(graph.busGain);

    // Occasional distant low wooden timber creak
    this.scheduleRecurring(
      graph,
      3600,
      7800,
      () => {
        const now = ctx.currentTime;
        const dur = randomBetween(1.1, 1.75);
        const startFreq = randomBetween(145, 215);
        const midFreq = startFreq * randomBetween(0.76, 0.88);
        const endFreq = midFreq * randomBetween(1.04, 1.15);

        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.linearRampToValueAtTime(midFreq, now + dur * 0.6);
        osc.frequency.linearRampToValueAtTime(endFreq, now + dur);

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(randomBetween(220, 320), now);
        bp.Q.setValueAtTime(4.8, now);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.11, now + dur * 0.35);
        env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        osc.connect(bp);
        bp.connect(env);
        env.connect(graph.busGain);
        this.trackTransient(graph, osc, [osc, bp, env]);
        osc.start(now);
        osc.stop(now + dur + 0.04);
      },
      1800,
      3400
    );
  }

  /**
   * 5. Maple Night Parade: crisp autumn mountain breeze + occasional delicate
   *    high pentatonic temple wind-chime ping.
   */
  private buildMapleParade(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Crisp autumn mountain breeze
    const breezeSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const breezeBp = this.addFilter(ctx, graph, 'bandpass', 680, 1.4);
    const breezeGain = this.addGain(ctx, graph, 0.28);
    this.addLfo(ctx, graph, 0.19, 175, breezeBp.frequency);
    this.addLfo(ctx, graph, 0.12, 0.08, breezeGain.gain);
    breezeSrc.connect(breezeBp);
    breezeBp.connect(breezeGain);
    breezeGain.connect(graph.busGain);

    // Delicate high pentatonic temple wind-chime (D major / B minor pentatonic)
    const chimeNotes = [1174.66, 1318.51, 1479.98, 1760.0, 1975.53, 2349.32];
    this.scheduleRecurring(
      graph,
      2800,
      6400,
      () => {
        const now = ctx.currentTime;
        const baseFreq = chimeNotes[Math.floor(Math.random() * chimeNotes.length)];
        const decay = randomBetween(1.25, 1.75);

        const osc1 = ctx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(baseFreq, now);
        const env1 = ctx.createGain();
        env1.gain.setValueAtTime(0.0001, now);
        env1.gain.linearRampToValueAtTime(0.075, now + 0.012);
        env1.gain.exponentialRampToValueAtTime(0.0001, now + decay);

        const osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(baseFreq * 2.756, now);
        const env2 = ctx.createGain();
        env2.gain.setValueAtTime(0.0001, now);
        env2.gain.linearRampToValueAtTime(0.022, now + 0.008);
        env2.gain.exponentialRampToValueAtTime(0.0001, now + decay * 0.45);

        osc1.connect(env1);
        env1.connect(graph.busGain);
        osc2.connect(env2);
        env2.connect(graph.busGain);

        this.trackTransient(graph, osc1, [osc1, env1]);
        this.trackTransient(graph, osc2, [osc2, env2]);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + decay + 0.04);
        osc2.stop(now + decay * 0.5 + 0.04);
      },
      1200,
      2400
    );
  }

  /**
   * 6. Midnight Zoo: subtle nocturnal breeze + soft distant night insect
   *    shimmer.
   */
  private buildMidnightZoo(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Nocturnal breeze
    const airSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const airLp = this.addFilter(ctx, graph, 'lowpass', 360, 0.9);
    const airGain = this.addGain(ctx, graph, 0.3);
    this.addLfo(ctx, graph, 0.16, 70, airLp.frequency);
    airSrc.connect(airLp);
    airLp.connect(airGain);
    airGain.connect(graph.busGain);

    // Distant night insect shimmer (narrow high band with gentle cricket pulse + slow swell)
    const insectSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const insectBp = this.addFilter(ctx, graph, 'bandpass', 4300, 7.5);
    const pulseGain = this.addGain(ctx, graph, 0.055);
    const swellGain = this.addGain(ctx, graph, 0.65);
    this.addLfo(ctx, graph, 4.2, 0.032, pulseGain.gain);
    this.addLfo(ctx, graph, 0.18, 0.35, swellGain.gain);

    insectSrc.connect(insectBp);
    insectBp.connect(pulseGain);
    pulseGain.connect(swellGain);
    swellGain.connect(graph.busGain);
  }

  /**
   * 7. Dorm Corridor: eerie quiet midnight fluorescent low hum + gentle
   *    distant pendulum tick.
   */
  private buildDormCorridor(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Quiet corridor room tone
    const roomSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const roomLp = this.addFilter(ctx, graph, 'lowpass', 240, 0.7);
    const roomGain = this.addGain(ctx, graph, 0.18);
    roomSrc.connect(roomLp);
    roomLp.connect(roomGain);
    roomGain.connect(graph.busGain);

    // Midnight fluorescent tube hum (100Hz + subtle 200Hz harmonic)
    const humLp = this.addFilter(ctx, graph, 'lowpass', 320, 0.8);
    humLp.connect(graph.busGain);

    const osc100 = this.addOsc(ctx, graph, 'sine', 100);
    const gain100 = this.addGain(ctx, graph, 0.085);
    osc100.connect(gain100);
    gain100.connect(humLp);

    const osc200 = this.addOsc(ctx, graph, 'triangle', 200);
    const gain200 = this.addGain(ctx, graph, 0.032);
    osc200.connect(gain200);
    gain200.connect(humLp);

    // Gentle distant hallway pendulum tick-tock (~1.05s)
    let isTick = true;
    const tickLp = this.addFilter(ctx, graph, 'lowpass', 980, 1.0);
    tickLp.connect(graph.busGain);

    let tickIntervalId: number | null = null;
    const stopTickInterval = () => {
      if (tickIntervalId !== null) {
        window.clearInterval(tickIntervalId);
        const idx = graph.timers.indexOf(tickIntervalId);
        if (idx >= 0) graph.timers.splice(idx, 1);
        tickIntervalId = null;
      }
    };
    const startTickInterval = () => {
      if (graph.disposed || tickIntervalId !== null) return;
      if (
        (typeof document !== 'undefined' && document.hidden) ||
        this.isEffectivelyMuted() ||
        this.volumeScale <= 0.001
      ) {
        return;
      }
      const id = window.setInterval(() => {
        if (
          (typeof document !== 'undefined' && document.hidden) ||
          this.isEffectivelyMuted() ||
          this.volumeScale <= 0.001
        ) {
          stopTickInterval();
          return;
        }
        if (
          graph.disposed ||
          this.ctx !== ctx ||
          ctx.state !== 'running'
        ) {
          return;
        }
        let osc: OscillatorNode | null = null;
        let env: GainNode | null = null;
        try {
          const now = ctx.currentTime;
          const freq = isTick ? 740 : 610;
          isTick = !isTick;

          osc = ctx.createOscillator();
          env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.028);
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(0.085, now + 0.003);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
          osc.connect(env);
          env.connect(tickLp);
          this.trackTransient(graph, osc, [osc, env]);
          osc.start(now);
          osc.stop(now + 0.045);
        } catch {
          try {
            osc?.disconnect();
          } catch {
            // Ignore disconnect errors
          }
          try {
            env?.disconnect();
          } catch {
            // Ignore disconnect errors
          }
        }
      }, 1050);
      tickIntervalId = id;
      graph.timers.push(id);
    };
    graph.recurringPauseFns.push(stopTickInterval);
    graph.recurringResumeFns.push(startTickInterval);
    startTickInterval();
  }

  /**
   * 8. Dungeon Cavern: deep cavernous air resonance + occasional echoing
   *    water droplet plink.
   */
  private buildDungeonCavern(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Deep hollow cavern air
    const airSrc = this.addLoopingNoise(ctx, graph, 'brown');
    const airLp = this.addFilter(ctx, graph, 'lowpass', 185, 1.6);
    const airGain = this.addGain(ctx, graph, 0.44);
    this.addLfo(ctx, graph, 0.12, 42, airLp.frequency);
    airSrc.connect(airLp);
    airLp.connect(airGain);
    airGain.connect(graph.busGain);

    // Subtle stone vault resonance band
    const vaultSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const vaultBp = this.addFilter(ctx, graph, 'bandpass', 135, 3.0);
    const vaultGain = this.addGain(ctx, graph, 0.16);
    vaultSrc.connect(vaultBp);
    vaultBp.connect(vaultGain);
    vaultGain.connect(graph.busGain);

    const playDrop = (baseFreq: number, peakGain: number, delaySec: number) => {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.85, now + 0.068);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peakGain, now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(env);
      env.connect(graph.busGain);
      this.trackTransient(graph, osc, [osc, env]);
      osc.start(now);
      osc.stop(now + 0.14);
    };

    // Occasional echoing water droplet plink
    this.scheduleRecurring(
      graph,
      2200,
      5400,
      () => {
        const f = randomBetween(740, 1080);
        playDrop(f, 0.11, 0);
        playDrop(f * 0.99, 0.048, 0.24);
        playDrop(f * 0.98, 0.02, 0.51);
      },
      1000,
      2200
    );
  }

  /**
   * 9. Dungeon Wind: high-altitude icy/forest/astral airy breeze.
   */
  private buildDungeonWind(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Primary mid-air breeze
    const windA = this.addLoopingNoise(ctx, graph, 'pink');
    const bpA = this.addFilter(ctx, graph, 'bandpass', 460, 2.0);
    const gainA = this.addGain(ctx, graph, 0.34);
    this.addLfo(ctx, graph, 0.15, 160, bpA.frequency);
    this.addLfo(ctx, graph, 0.09, 0.09, gainA.gain);
    windA.connect(bpA);
    bpA.connect(gainA);
    gainA.connect(graph.busGain);

    // High airy astral/snow shimmer draft
    const windB = this.addLoopingNoise(ctx, graph, 'pink');
    const bpB = this.addFilter(ctx, graph, 'bandpass', 1120, 2.8);
    const gainB = this.addGain(ctx, graph, 0.16);
    this.addLfo(ctx, graph, 0.23, 260, bpB.frequency);
    windB.connect(bpB);
    bpB.connect(gainB);
    gainB.connect(graph.busGain);
  }

  /**
   * 10. Dungeon Magma: warm low sub-rumble + soft ember crackle.
   */
  private buildDungeonMagma(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Deep magma rumble
    const rumbleSrc = this.addLoopingNoise(ctx, graph, 'brown');
    const rumbleLp = this.addFilter(ctx, graph, 'lowpass', 118, 1.4);
    const rumbleGain = this.addGain(ctx, graph, 0.52);
    this.addLfo(ctx, graph, 0.14, 30, rumbleLp.frequency);
    this.addLfo(ctx, graph, 0.09, 0.1, rumbleGain.gain);
    rumbleSrc.connect(rumbleLp);
    rumbleLp.connect(rumbleGain);
    rumbleGain.connect(graph.busGain);

    // Subtle molten sub warmth
    const subOsc = this.addOsc(ctx, graph, 'sine', 48);
    const subGain = this.addGain(ctx, graph, 0.075);
    subOsc.connect(subGain);
    subGain.connect(graph.busGain);

    // Soft ember crackle & occasional lava bubble
    this.scheduleRecurring(
      graph,
      340,
      1150,
      () => {
        this.triggerNoiseBurst(
          ctx,
          graph,
          graph.busGain,
          'pink',
          'bandpass',
          randomBetween(1150, 2400),
          2.6,
          randomBetween(0.06, 0.14),
          randomBetween(0.016, 0.032)
        );
        if (Math.random() < 0.25) {
          const now = ctx.currentTime + 0.04;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(125, now);
          osc.frequency.exponentialRampToValueAtTime(220, now + 0.065);
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(0.055, now + 0.012);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
          osc.connect(env);
          env.connect(graph.busGain);
          this.trackTransient(graph, osc, [osc, env]);
          osc.start(now);
          osc.stop(now + 0.095);
        }
      },
      300,
      700
    );
  }

  /**
   * 11. Dungeon Cyber: subtle retro synth server-room low-frequency hum +
   *     soft data chirp.
   */
  private buildDungeonCyber(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    // Server-room hum bus
    const humLp = this.addFilter(ctx, graph, 'lowpass', 380, 0.9);
    humLp.connect(graph.busGain);

    const osc60 = this.addOsc(ctx, graph, 'sine', 60);
    const gain60 = this.addGain(ctx, graph, 0.1);
    osc60.connect(gain60);
    gain60.connect(humLp);

    const osc120 = this.addOsc(ctx, graph, 'triangle', 120);
    const gain120 = this.addGain(ctx, graph, 0.045);
    osc120.connect(gain120);
    gain120.connect(humLp);

    const osc181 = this.addOsc(ctx, graph, 'sine', 181.5);
    const gain181 = this.addGain(ctx, graph, 0.025);
    osc181.connect(gain181);
    gain181.connect(humLp);

    // Subtle cooling-fan airflow
    const fanSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const fanBp = this.addFilter(ctx, graph, 'bandpass', 520, 1.2);
    const fanGain = this.addGain(ctx, graph, 0.16);
    fanSrc.connect(fanBp);
    fanBp.connect(fanGain);
    fanGain.connect(graph.busGain);

    // Soft retro telemetry data chirp
    const chirpPairs: ReadonlyArray<readonly [number, number]> = [
      [1046.5, 1567.98],
      [1174.66, 1760.0],
      [1318.51, 987.77],
      [1567.98, 2093.0],
    ];
    this.scheduleRecurring(
      graph,
      2400,
      5600,
      () => {
        const [f1, f2] = chirpPairs[Math.floor(Math.random() * chirpPairs.length)];
        const playBlip = (freq: number, delaySec: number) => {
          const now = ctx.currentTime + delaySec;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(0.052, now + 0.006);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
          osc.connect(env);
          env.connect(graph.busGain);
          this.trackTransient(graph, osc, [osc, env]);
          osc.start(now);
          osc.stop(now + 0.06);
        };
        playBlip(f1, 0);
        playBlip(f2, 0.065);
      },
      1200,
      2600
    );
  }

  /**
   * 12. Town Breeze: soft sunlit meadow/foliage breeze with distant wooden wind-chime twinkles.
   */
  private buildTownBreeze(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    const src = this.addLoopingNoise(ctx, graph, 'pink');
    const bp = this.addFilter(ctx, graph, 'bandpass', 520, 0.7);
    const gain = this.addGain(ctx, graph, 0.14);
    this.addLfo(ctx, graph, 0.14, 170, bp.frequency);
    this.addLfo(ctx, graph, 0.09, 0.05, gain.gain);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(graph.busGain);

    const chimeNotes = [783.99, 880.0, 1046.5, 1174.66, 1318.51];
    this.scheduleRecurring(
      graph,
      4200,
      9200,
      () => {
        const now = ctx.currentTime + 0.02;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(
          chimeNotes[Math.floor(Math.random() * chimeNotes.length)],
          now
        );
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.026, now + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        osc.connect(env);
        env.connect(graph.busGain);
        this.trackTransient(graph, osc, [osc, env]);
        osc.start(now);
        osc.stop(now + 0.58);
      },
      1800,
      4000
    );
  }

  /**
   * 13. Town Waves: gentle rhythmic ocean surf rolling onto Seaside & Coral Island shores.
   */
  private buildTownWaves(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    const surfSrc = this.addLoopingNoise(ctx, graph, 'brown');
    const surfLp = this.addFilter(ctx, graph, 'lowpass', 380, 0.7);
    const surfGain = this.addGain(ctx, graph, 0.24);
    this.addLfo(ctx, graph, 0.11, 180, surfLp.frequency);
    this.addLfo(ctx, graph, 0.11, 0.11, surfGain.gain);
    surfSrc.connect(surfLp);
    surfLp.connect(surfGain);
    surfGain.connect(graph.busGain);

    const foamSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const foamBp = this.addFilter(ctx, graph, 'bandpass', 1150, 0.9);
    const foamGain = this.addGain(ctx, graph, 0.06);
    this.addLfo(ctx, graph, 0.11, 0.04, foamGain.gain);
    foamSrc.connect(foamBp);
    foamBp.connect(foamGain);
    foamGain.connect(graph.busGain);
  }

  /**
   * 14. Town Stream: bubbling sakura hot-spring & creek shimmer.
   */
  private buildTownStream(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    const waterSrc = this.addLoopingNoise(ctx, graph, 'pink');
    const waterBp = this.addFilter(ctx, graph, 'bandpass', 760, 1.1);
    const waterGain = this.addGain(ctx, graph, 0.16);
    this.addLfo(ctx, graph, 0.22, 210, waterBp.frequency);
    waterSrc.connect(waterBp);
    waterBp.connect(waterGain);
    waterGain.connect(graph.busGain);

    this.scheduleRecurring(
      graph,
      1400,
      3600,
      () => {
        const now = ctx.currentTime + 0.02;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const startHz = randomBetween(520, 820);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startHz, now);
        osc.frequency.exponentialRampToValueAtTime(startHz * 1.42, now + 0.07);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.028, now + 0.01);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        osc.connect(env);
        env.connect(graph.busGain);
        this.trackTransient(graph, osc, [osc, env]);
        osc.start(now);
        osc.stop(now + 0.1);
      },
      700,
      1600
    );
  }

  /**
   * 15. Town Hearth: cozy fireplace crackle & warm indoor tavern/cabin murmur.
   */
  private buildTownHearth(ctx: AudioContext, graph: AmbientVoiceGraph): void {
    const warmthSrc = this.addLoopingNoise(ctx, graph, 'brown');
    const warmthLp = this.addFilter(ctx, graph, 'lowpass', 240, 0.65);
    const warmthGain = this.addGain(ctx, graph, 0.18);
    warmthSrc.connect(warmthLp);
    warmthLp.connect(warmthGain);
    warmthGain.connect(graph.busGain);

    this.scheduleRecurring(
      graph,
      420,
      1450,
      () => {
        this.triggerNoiseBurst(
          ctx,
          graph,
          graph.busGain,
          'pink',
          'bandpass',
          randomBetween(1600, 3200),
          3.2,
          randomBetween(0.045, 0.11),
          randomBetween(0.012, 0.026)
        );
      },
      300,
      850
    );
  }
}

export const instanceAmbientAudio = new InstanceAmbientAudioEngine();

export function startInstanceAmbient(id: InstanceAmbientId, volumeScale?: number): void {
  instanceAmbientAudio.start(id, volumeScale);
}

export function stopInstanceAmbient(fadeOutSec?: number): void {
  instanceAmbientAudio.stop(fadeOutSec);
}

export function setInstanceAmbientMuted(muted: boolean): void {
  instanceAmbientAudio.setMuted(muted);
}

export function setInstanceAmbientExternalMuted(muted: boolean): void {
  instanceAmbientAudio.setExternalMuted(muted);
}

export function setInstanceAmbientTownMutedOverride(muted: boolean): void {
  instanceAmbientAudio.setTownMutedOverride(muted);
}

export function syncInstanceAmbientVolume(volumeScale?: number): void {
  instanceAmbientAudio.syncVolume(volumeScale);
}

export function unlockInstanceAmbient(): void {
  instanceAmbientAudio.unlock();
}

export function getActiveInstanceAmbient(): InstanceAmbientId | null {
  return instanceAmbientAudio.getActiveId();
}

export function isInstanceAmbientMuted(): boolean {
  return instanceAmbientAudio.isMuted();
}

export function setInstanceAmbientDucked(ducked: boolean): void {
  instanceAmbientAudio.setDucked(ducked);
}

export function isInstanceAmbientDucked(): boolean {
  return instanceAmbientAudio.isDucked();
}

export function reloadInstanceAmbientPersistence(): void {
  instanceAmbientAudio.reloadPersistence();
}

export function disposeInstanceAmbient(): void {
  instanceAmbientAudio.dispose();
}
