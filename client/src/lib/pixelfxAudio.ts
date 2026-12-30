/**
 * pixelfxAudio.ts — Zero-Latency 8-Bit OGG Sound Effects Engine
 *
 * Plays the 48 curated 8-bit `.ogg` SFX from `winkidney/pixelfx-godot` (`./sfx/pixelfx/*.ogg`)
 * using pre-decoded Web Audio `AudioBuffer` instances for < 2ms instant response,
 * per-effect anti-spam throttling, polyphony protection, subtle organic pitch variation,
 * and automatic synchronization with `soundEngine.getSfxVolume()`.
 *
 * 100% relative `./sfx/pixelfx/...` URLs — works identically on localhost, GitHub Pages,
 * and Offline Android Capacitor APK.
 */

import { soundEngine } from './sound';
import { resolvePublicAudioUrl } from './studioAudioPlayer';

export type PixelFxSfxId =
  | 'sword_slash'
  | 'double_slash'
  | 'claw_swipe'
  | 'heavy_cleave'
  | 'scythe_reap'
  | 'spin_slash'
  | 'dagger_flurry'
  | 'hammer_smash'
  | 'spear_sweep'
  | 'thrust'
  | 'whip_crack'
  | 'uppercut'
  | 'hit_spark'
  | 'crit_hit'
  | 'blunt_hit'
  | 'shield_block'
  | 'parry'
  | 'bullet_impact'
  | 'ground_slam'
  | 'fire_ring'
  | 'flame_pillar'
  | 'small_explosion'
  | 'plasma_explosion'
  | 'firework_burst'
  | 'frost_nova'
  | 'ice_shatter'
  | 'zap_hit'
  | 'thunderclap'
  | 'chain_lightning'
  | 'mana_burst'
  | 'magic_missile'
  | 'muzzle_pistol'
  | 'muzzle_shotgun'
  | 'cannonball'
  | 'arrow_shot'
  | 'dark_explosion'
  | 'grasping_hands'
  | 'curse'
  | 'emp_blast'
  | 'poof'
  | 'coin_drop'
  | 'holy_pillar'
  | 'heal'
  | 'heal_aoe'
  | 'collect_burst'
  | 'chest_open'
  | 'coin_collect'
  | 'achievement';

/** Default base gain & anti-spam cooldown (ms) per 8-bit SFX */
const SFX_MIX: Partial<Record<PixelFxSfxId, { gain: number; cooldownMs: number; detune?: number }>> = {
  sword_slash: { gain: 0.34, cooldownMs: 65, detune: 0.06 },
  double_slash: { gain: 0.36, cooldownMs: 75, detune: 0.05 },
  claw_swipe: { gain: 0.38, cooldownMs: 80, detune: 0.06 },
  heavy_cleave: { gain: 0.42, cooldownMs: 90, detune: 0.04 },
  scythe_reap: { gain: 0.38, cooldownMs: 90, detune: 0.05 },
  spin_slash: { gain: 0.38, cooldownMs: 90, detune: 0.05 },
  hit_spark: { gain: 0.28, cooldownMs: 65, detune: 0.09 },
  crit_hit: { gain: 0.42, cooldownMs: 70, detune: 0.05 },
  blunt_hit: { gain: 0.36, cooldownMs: 75, detune: 0.06 },
  shield_block: { gain: 0.36, cooldownMs: 85, detune: 0.05 },
  parry: { gain: 0.44, cooldownMs: 80, detune: 0.04 },
  fire_ring: { gain: 0.38, cooldownMs: 140, detune: 0.04 },
  small_explosion: { gain: 0.36, cooldownMs: 120, detune: 0.06 },
  plasma_explosion: { gain: 0.38, cooldownMs: 130, detune: 0.05 },
  firework_burst: { gain: 0.34, cooldownMs: 140, detune: 0.07 },
  frost_nova: { gain: 0.38, cooldownMs: 140, detune: 0.04 },
  zap_hit: { gain: 0.3, cooldownMs: 75, detune: 0.08 },
  thunderclap: { gain: 0.42, cooldownMs: 150, detune: 0.04 },
  mana_burst: { gain: 0.36, cooldownMs: 120, detune: 0.05 },
  dark_explosion: { gain: 0.42, cooldownMs: 140, detune: 0.04 },
  grasping_hands: { gain: 0.38, cooldownMs: 160, detune: 0.04 },
  curse: { gain: 0.38, cooldownMs: 160, detune: 0.04 },
  emp_blast: { gain: 0.4, cooldownMs: 150, detune: 0.04 },
  poof: { gain: 0.26, cooldownMs: 85, detune: 0.08 },
  holy_pillar: { gain: 0.4, cooldownMs: 180, detune: 0.03 },
  heal: { gain: 0.32, cooldownMs: 140, detune: 0.04 },
  heal_aoe: { gain: 0.36, cooldownMs: 160, detune: 0.04 },
  collect_burst: { gain: 0.32, cooldownMs: 80, detune: 0.06 },
  chest_open: { gain: 0.38, cooldownMs: 120, detune: 0.03 },
  coin_collect: { gain: 0.3, cooldownMs: 55, detune: 0.07 },
  achievement: { gain: 0.42, cooldownMs: 250, detune: 0.02 },
};

const CORE_PRELOAD_IDS: readonly PixelFxSfxId[] = [
  'sword_slash',
  'double_slash',
  'claw_swipe',
  'heavy_cleave',
  'scythe_reap',
  'spin_slash',
  'hit_spark',
  'crit_hit',
  'blunt_hit',
  'shield_block',
  'parry',
  'fire_ring',
  'small_explosion',
  'plasma_explosion',
  'frost_nova',
  'zap_hit',
  'thunderclap',
  'mana_burst',
  'dark_explosion',
  'grasping_hands',
  'curse',
  'emp_blast',
  'poof',
  'holy_pillar',
  'heal',
  'collect_burst',
  'firework_burst',
  'achievement',
];

class PixelFxAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private warmFilter: BiquadFilterNode | null = null;
  private buffers: Map<PixelFxSfxId, AudioBuffer> = new Map();
  private trimOffsets: Map<PixelFxSfxId, number> = new Map();
  private loading: Set<PixelFxSfxId> = new Set();
  private failCounts: Map<PixelFxSfxId, number> = new Map();
  private retryAfterMs: Map<PixelFxSfxId, number> = new Map();
  private lastPlayedAt: Map<PixelFxSfxId, number> = new Map();
  private voiceReleaseTimers = new Set<number>();
  private activeVoices = 0;
  private preloadedCore = false;
  private readonly maxVoices = 8;
  private cachedSfxVolume: number | null = null;
  private volumeListenerBound = false;
  private volumeListenerCleanup: (() => void) | null = null;
  private hiddenSuspendedCtx = false;
  private visibilityCleanup: (() => void) | null = null;
  private warmListenersCleanup: (() => void) | null = null;
  private generation = 0;

  constructor() {
    this.bindVolumeListener();
    this.bindVisibilityListener();
    this.bindWarmListeners();
  }

  private bindWarmListeners(): void {
    if (typeof window === 'undefined' || this.warmListenersCleanup) return;
    const warmOnce = () => {
      this.unbindWarmListeners();
      this.ensureContext();
      this.preloadCore();
    };
    window.addEventListener('pointerdown', warmOnce, { passive: true, once: true });
    window.addEventListener('keydown', warmOnce, { passive: true, once: true });
    this.warmListenersCleanup = () => {
      window.removeEventListener('pointerdown', warmOnce);
      window.removeEventListener('keydown', warmOnce);
    };
  }

  private unbindWarmListeners(): void {
    if (this.warmListenersCleanup) {
      this.warmListenersCleanup();
      this.warmListenersCleanup = null;
    }
  }

  private syncMasterGain(vol: number): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    const safeVol = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0));
    const now = this.ctx.currentTime;
    const param = this.masterGain.gain;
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

  private bindVolumeListener(): void {
    if (typeof window === 'undefined' || this.volumeListenerBound) return;
    this.volumeListenerBound = true;
    const onVolumeChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<number> | undefined)?.detail;
      if (typeof detail === 'number' && Number.isFinite(detail)) {
        this.cachedSfxVolume = Math.max(0, Math.min(1, detail));
        this.syncMasterGain(this.cachedSfxVolume);
      } else {
        try {
          const v = soundEngine.getEffectiveSfxVolume();
          if (Number.isFinite(v)) {
            this.cachedSfxVolume = Math.max(0, Math.min(1, v));
            this.syncMasterGain(this.cachedSfxVolume);
          }
        } catch {
          // Ignore if soundEngine is unavailable
        }
      }
      if (
        this.cachedSfxVolume !== null &&
        this.cachedSfxVolume > 0.001 &&
        !(typeof document !== 'undefined' && document.hidden) &&
        this.ctx &&
        (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
      ) {
        this.hiddenSuspendedCtx = false;
        try {
          this.ctx.resume().catch(() => {});
        } catch {
          // Ignore resume errors
        }
      }
    };
    window.addEventListener('dongdong:sfx-volume-changed', onVolumeChanged);
    this.volumeListenerCleanup = () => {
      window.removeEventListener('dongdong:sfx-volume-changed', onVolumeChanged);
    };
  }

  private suspendContextForHiddenTab(ctx: AudioContext): void {
    this.hiddenSuspendedCtx = true;
    try {
      const res = ctx.suspend();
      if (res && typeof res.then === 'function') {
        res
          .then(() => {
            if (
              typeof document !== 'undefined' &&
              !document.hidden &&
              this.ctx === ctx &&
              (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')
            ) {
              this.hiddenSuspendedCtx = false;
              if (this.getEffectiveSfxVolume() > 0.001) {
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

  private bindVisibilityListener(): void {
    if (typeof document === 'undefined' || this.visibilityCleanup) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (this.ctx && this.ctx.state === 'running') {
          this.suspendContextForHiddenTab(this.ctx);
        }
        return;
      }
      if (
        this.ctx &&
        this.hiddenSuspendedCtx &&
        (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') &&
        this.getEffectiveSfxVolume() > 0.001
      ) {
        this.hiddenSuspendedCtx = false;
        try {
          this.ctx.resume().catch(() => {});
        } catch {
          // Ignore resume errors
        }
      } else {
        this.hiddenSuspendedCtx = false;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private getEffectiveSfxVolume(): number {
    this.bindVolumeListener();
    if (this.cachedSfxVolume === null) {
      try {
        const v = soundEngine.getEffectiveSfxVolume();
        this.cachedSfxVolume = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8;
      } catch {
        return 0.8;
      }
    }
    return this.cachedSfxVolume;
  }

  private clearVoiceReleaseTimers(): void {
    if (typeof window !== 'undefined') {
      for (const id of this.voiceReleaseTimers) {
        window.clearTimeout(id);
      }
    }
    this.voiceReleaseTimers.clear();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    this.bindVisibilityListener();
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.warmFilter = null;
      this.activeVoices = 0;
      this.hiddenSuspendedCtx = false;
      this.clearVoiceReleaseTimers();
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      let ctx: AudioContext;
      try {
        ctx = new AudioCtx({ latencyHint: 'interactive' });
      } catch {
        try {
          ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
      try {
        const now = ctx.currentTime;
        let compressor: DynamicsCompressorNode | null = null;
        if (typeof ctx.createDynamicsCompressor === 'function') {
          try {
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.setValueAtTime(-14, now);
            comp.knee.setValueAtTime(16, now);
            comp.ratio.setValueAtTime(6, now);
            comp.attack.setValueAtTime(0.003, now);
            comp.release.setValueAtTime(0.12, now);
            comp.connect(ctx.destination);
            compressor = comp;
          } catch {
            compressor = null;
          }
        }
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(this.getEffectiveSfxVolume(), now);
        masterGain.connect(compressor ?? ctx.destination);
        // Warm analog low-pass bus: removes shrill 3kHz-10kHz 8-bit fizz so combat SFX sit warmly below BGM
        const warmFilter = ctx.createBiquadFilter();
        warmFilter.type = 'lowpass';
        warmFilter.frequency.setValueAtTime(2050, now);
        warmFilter.Q.setValueAtTime(0.65, now);
        warmFilter.connect(masterGain);
        this.ctx = ctx;
        this.masterGain = masterGain;
        this.compressor = compressor;
        this.warmFilter = warmFilter;
      } catch {
        try {
          void ctx.close().catch(() => {});
        } catch {
          // Ignore close errors
        }
        this.ctx = null;
        this.masterGain = null;
        this.compressor = null;
        this.warmFilter = null;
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
      !(typeof document !== 'undefined' && document.hidden) &&
      this.getEffectiveSfxVolume() > 0.001 &&
      (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
    ) {
      try {
        this.ctx.resume().catch(() => {});
      } catch {
        // Ignore resume errors
      }
    }
    return this.ctx;
  }

  /** Trim leading windup silence from OGG clips so playback syncs at 0ms exact transient onset. */
  private computeTrimOffsetSec(buffer: AudioBuffer): number {
    const chCount = buffer.numberOfChannels;
    const len = buffer.length;
    if (chCount === 0 || len === 0 || buffer.sampleRate <= 0) return 0;
    let peak = 0;
    for (let c = 0; c < chCount; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < len; i += 2) {
        const a = Math.abs(data[i]);
        if (a > peak) peak = a;
      }
    }
    if (peak < 0.01) return 0;
    const threshold = Math.max(0.014, peak * 0.1);
    let firstIdx = 0;
    outer: for (let i = 0; i < len; i++) {
      for (let c = 0; c < chCount; c++) {
        if (Math.abs(buffer.getChannelData(c)[i]) >= threshold) {
          firstIdx = i;
          break outer;
        }
      }
    }
    const rawSec = firstIdx / buffer.sampleRate;
    const maxSafe = Math.max(0, buffer.duration - 0.05);
    return Math.max(0, Math.min(maxSafe, rawSec - 0.0015));
  }

  private getAssetUrl(id: PixelFxSfxId): string {
    return resolvePublicAudioUrl(`./sfx/pixelfx/${id}.ogg`);
  }

  private loadBuffer(id: PixelFxSfxId): void {
    if (this.buffers.has(id) || this.loading.has(id)) return;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const retryAfter = this.retryAfterMs.get(id) ?? -Infinity;
    if (nowMs < retryAfter) return;

    const gen = this.generation;
    this.loading.add(id);
    fetch(this.getAssetUrl(id))
      .then((res) => {
        if (gen !== this.generation) return null;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType = (res.headers.get('content-type') ?? '').trim().toLowerCase();
        if (contentType.startsWith('text/html')) {
          throw new Error(`SPA HTML fallback (${contentType})`);
        }
        return res.arrayBuffer();
      })
      .then((arr) => {
        if (!arr || gen !== this.generation) return null;
        const ctx = this.ensureContext();
        if (!ctx) throw new Error('No AudioContext');
        return ctx.decodeAudioData(arr);
      })
      .then((decoded) => {
        if (!decoded || gen !== this.generation) return;
        this.buffers.set(id, decoded);
        this.trimOffsets.set(id, this.computeTrimOffsetSec(decoded));
        this.failCounts.delete(id);
        this.retryAfterMs.delete(id);
      })
      .catch(() => {
        if (gen !== this.generation) return;
        const nextFails = (this.failCounts.get(id) ?? 0) + 1;
        this.failCounts.set(id, nextFails);
        const backoffMs = nextFails >= 3 ? 30000 : 2500 * nextFails;
        const failNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.retryAfterMs.set(id, failNow + backoffMs);
      })
      .finally(() => {
        if (gen === this.generation) {
          this.loading.delete(id);
        }
      });
  }

  /** Pre-decode all core combat/skill/celebration OGG buffers cleanly in the background. */
  public preloadCore(): void {
    if (this.preloadedCore || typeof window === 'undefined') return;
    this.preloadedCore = true;
    for (const id of CORE_PRELOAD_IDS) {
      this.loadBuffer(id);
    }
  }

  /** Returns true if the pre-decoded 8-bit OGG buffer is already cached in memory. */
  public isReady(id: PixelFxSfxId): boolean {
    return this.buffers.has(id);
  }

  /**
   * Play a pre-decoded 8-bit `.ogg` SFX with < 2ms latency.
   * Returns `true` if played cleanly, or `false` if muted, throttled, or still warming up.
   */
  public play(id: PixelFxSfxId, volumeMultiplier = 1): boolean {
    if (typeof window === 'undefined') return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (!Number.isFinite(volumeMultiplier) || volumeMultiplier <= 0) return false;
    const master = this.getEffectiveSfxVolume();
    if (master <= 0.001) return false;

    const mix = SFX_MIX[id] ?? { gain: 0.34, cooldownMs: 80, detune: 0.05 };
    const nowMs = performance.now();
    const prevMs = this.lastPlayedAt.get(id) ?? -Infinity;
    if (nowMs - prevMs < mix.cooldownMs) return false;

    // Trigger background warm-up on first interaction
    if (!this.preloadedCore) {
      this.preloadCore();
    }

    const buf = this.buffers.get(id);
    if (!buf) {
      this.loadBuffer(id);
      return false;
    }

    if (this.activeVoices >= this.maxVoices) return false;

    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return false;
    this.syncMasterGain(master);

    let src: AudioBufferSourceNode | null = null;
    let gainNode: GainNode | null = null;
    try {
      src = ctx.createBufferSource();
      src.buffer = buf;
      const detuneRange = mix.detune ?? 0.05;
      const rate = detuneRange > 0 ? 1 + (Math.random() * 2 - 1) * detuneRange : 1;
      src.playbackRate.value = rate;

      gainNode = ctx.createGain();
      // Balanced slightly below BGM so repeated combat effects remain warm, dark & non-fatiguing
      const targetGain = this.masterGain
        ? Math.min(0.36, Math.max(0.008, mix.gain * 0.44 * volumeMultiplier))
        : Math.min(0.36, Math.max(0.008, mix.gain * 0.44 * master * volumeMultiplier));
      const rawTrimOffset = this.trimOffsets.get(id) ?? 0;
      const trimOffset = Math.max(0, Math.min(rawTrimOffset, Math.max(0, buf.duration - 0.005)));
      const now = ctx.currentTime;
      if (trimOffset > 0.002) {
        gainNode.gain.setValueAtTime(0.0008, now);
        gainNode.gain.linearRampToValueAtTime(targetGain, now + 0.0025);
      } else {
        gainNode.gain.setValueAtTime(targetGain, now);
      }

      src.connect(gainNode);
      gainNode.connect(this.warmFilter ?? this.masterGain ?? ctx.destination);

      let released = false;
      let fallbackTimer: number | null = null;
      const startedSrc = src;
      const startedGain = gainNode;
      const releaseVoice = () => {
        if (released) return;
        released = true;
        if (fallbackTimer !== null) {
          if (typeof window !== 'undefined') {
            window.clearTimeout(fallbackTimer);
          }
          this.voiceReleaseTimers.delete(fallbackTimer);
          fallbackTimer = null;
        }
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          startedSrc.disconnect();
          startedGain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };

      src.onended = releaseVoice;

      src.start(now, trimOffset);
      this.activeVoices++;
      if (typeof window !== 'undefined') {
        const timeoutMs = Math.max(
          150,
          Math.ceil((buf.duration / Math.max(0.25, rate) + 0.25) * 1000)
        );
        fallbackTimer = window.setTimeout(releaseVoice, timeoutMs);
        this.voiceReleaseTimers.add(fallbackTimer);
      }
      this.lastPlayedAt.set(id, nowMs);
      return true;
    } catch {
      try {
        src?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      try {
        gainNode?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      return false;
    }
  }

  /** Releases listeners, cached buffers, and closes the AudioContext cleanly. */
  public dispose(): void {
    this.generation += 1;
    this.unbindWarmListeners();
    if (this.volumeListenerCleanup) {
      this.volumeListenerCleanup();
      this.volumeListenerCleanup = null;
    }
    this.volumeListenerBound = false;
    this.cachedSfxVolume = null;
    if (this.visibilityCleanup) {
      this.visibilityCleanup();
      this.visibilityCleanup = null;
    }
    this.hiddenSuspendedCtx = false;
    this.clearVoiceReleaseTimers();
    this.activeVoices = 0;
    this.preloadedCore = false;
    this.buffers.clear();
    this.trimOffsets.clear();
    this.loading.clear();
    this.failCounts.clear();
    this.retryAfterMs.clear();
    this.lastPlayedAt.clear();
    if (this.warmFilter) {
      try {
        this.warmFilter.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.warmFilter = null;
    }
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.masterGain = null;
    }
    if (this.compressor) {
      try {
        this.compressor.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.compressor = null;
    }
    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      if (ctxToClose.state !== 'closed') {
        try {
          void ctxToClose.close().catch(() => {});
        } catch {
          // Ignore teardown errors
        }
      }
    }
  }
}

export const pixelfxAudio = new PixelFxAudioEngine();
