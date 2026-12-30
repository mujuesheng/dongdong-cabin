// Lightweight 8-bit / cozy chiptune Web Audio synthesizer + pixelfx & Earshot studio OGG SFX bridge
import { pixelfxAudio, type PixelFxSfxId } from './pixelfxAudio';
import { earshotAudio, type EarshotSfxId } from './earshotAudio';

const AUDIO_PREFS_KEY = 'dongdong_audio_prefs_v1';
const LEGACY_BGM_STATE_EVENT = 'dongdong:legacy-bgm-state';
const WORLD_BGM_PREFS_EVENT = 'dongdong:world-bgm-prefs';
const RELOAD_AUDIO_PREFS_EVENT = 'furrytown:reload-audio-prefs';
const DEFAULT_SFX_VOLUME = 0.8;
const DEFAULT_BGM_VOLUME = 0.72;
const MAX_SYNTH_VOICES = 16;

function clampUnit(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export type FootstepSurface = 'grass' | 'wood' | 'stone' | 'sand' | 'snow' | 'water';

class PixelSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private bgmGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeSynthVoices = 0;
  private synthVoiceTimers = new Set<number>();
  private lastFootstepAt = 0;
  private lastSfxAt = new Map<string, number>();
  private lastOggAt = new Map<string, number>();
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmPausedByVisibility = false;
  private ctxSuspendedByVisibility = false;
  private sfxVolume = DEFAULT_SFX_VOLUME;
  private sfxMuted = false;
  private bgmVolume = DEFAULT_BGM_VOLUME;
  private bgmMuted = false;
  private bgmExternalMuted = false;
  private bgmPrefsCleanup: (() => void) | null = null;
  private reloadAudioPrefsCleanup: (() => void) | null = null;
  private visibilityCleanup: (() => void) | null = null;
  private bgmGestureUnlockCleanup: (() => void) | null = null;
  public bgmPlaying = false;

  private static readonly BGM_MELODY = [
    523.25, 659.25, 783.99, 659.25,
    587.33, 659.25, 523.25, 440.0,
    392.0, 523.25, 659.25, 587.33,
    523.25, 440.0, 493.88, 392.0,
  ] as const;

  private static readonly BGM_BASS = [
    261.63, 0, 196.0, 0,
    220.0, 0, 164.81, 0,
    174.61, 0, 261.63, 0,
    196.0, 0, 146.83, 0,
  ] as const;

  constructor() {
    this.loadAudioPrefs();
    this.bindBgmPrefsSync();
    this.bindReloadAudioPrefsSync();
    this.bindVisibilityListener();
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

  public reloadPersistence(): void {
    this.sfxVolume = DEFAULT_SFX_VOLUME;
    this.sfxMuted = false;
    this.bgmVolume = DEFAULT_BGM_VOLUME;
    this.bgmMuted = false;
    this.loadAudioPrefs();
    if (this.ctx && this.masterGain && this.ctx.state !== 'closed') {
      const effective = this.getEffectiveSfxVolume();
      const target = effective <= 0.001 ? 0.0001 : effective;
      this.smoothGainTo(this.masterGain.gain, target, 0.028);
    }
    this.syncBgmBusGain(0.06);
    this.dispatchEffectiveVolumeChanged();
  }

  private suspendContextForHiddenTab(ctx: AudioContext): void {
    this.ctxSuspendedByVisibility = true;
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
              this.ctxSuspendedByVisibility = false;
              if (this.isAudible() || this.isBgmAudible()) {
                try {
                  const resumeRes = ctx.resume();
                  if (resumeRes && typeof resumeRes.catch === 'function') {
                    void resumeRes.catch(() => {});
                  }
                } catch {
                  // Ignore autoplay lock errors
                }
              }
            }
          })
          .catch(() => {});
      } else if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {});
      }
    } catch {
      // Ignore suspend errors
    }
  }

  private bindVisibilityListener(): void {
    if (typeof document === 'undefined' || this.visibilityCleanup) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (this.bgmPlaying) {
          this.bgmPausedByVisibility = true;
          this.clearBgmTimer();
          if (this.ctx && this.bgmGain && this.ctx.state !== 'closed') {
            this.smoothGainTo(this.bgmGain.gain, 0.0001, 0.032);
          }
        }
        if (this.ctx && this.ctx.state === 'running') {
          this.suspendContextForHiddenTab(this.ctx);
        }
        return;
      }
      if (this.ctxSuspendedByVisibility) {
        this.ctxSuspendedByVisibility = false;
        if (
          this.ctx &&
          (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') &&
          (this.isAudible() || this.isBgmAudible())
        ) {
          try {
            const res = this.ctx.resume();
            if (res && typeof res.catch === 'function') {
              res.catch(() => {});
            }
          } catch {
            // Ignore autoplay lock errors
          }
        }
      }
      if (!this.bgmPausedByVisibility) return;
      this.bgmPausedByVisibility = false;
      if (this.bgmPlaying) {
        if (this.isBgmAudible()) {
          this.ensureContext();
        }
        this.syncBgmBusGain(0.06);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private clearBgmTimer(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private tickBgmStep = (): void => {
    if (!this.bgmPlaying) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.bgmPausedByVisibility = true;
      this.clearBgmTimer();
      return;
    }
    if (!this.isBgmAudible()) {
      this.clearBgmTimer();
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;
    const idx = this.bgmStep % PixelSoundEngine.BGM_MELODY.length;
    this.playTone(PixelSoundEngine.BGM_MELODY[idx], 0.34, 'triangle', 0.042, 0, this.bgmGain);
    if (PixelSoundEngine.BGM_BASS[idx]) {
      this.playTone(PixelSoundEngine.BGM_BASS[idx], 0.52, 'sine', 0.035, 0, this.bgmGain);
    }
    this.bgmStep++;
  };

  private startBgmTimer(): void {
    if (!this.bgmPlaying || !this.isBgmAudible() || this.bgmTimer !== null || typeof window === 'undefined') return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.bgmPausedByVisibility = true;
      return;
    }
    this.bgmTimer = window.setInterval(this.tickBgmStep, 420);
  }

  private bindBgmPrefsSync(): void {
    if (typeof window === 'undefined' || this.bgmPrefsCleanup) return;
    const onWorldBgmPrefs = (e: Event) => {
      const detail = (
        e as CustomEvent<{ muted?: unknown; volume?: unknown; externalMuted?: unknown }>
      ).detail;
      if (!detail || typeof detail !== 'object') return;
      if (typeof detail.muted === 'boolean') {
        this.bgmMuted = detail.muted;
      }
      if (typeof detail.volume === 'number' && Number.isFinite(detail.volume)) {
        this.bgmVolume = clampUnit(detail.volume);
      }
      if (typeof detail.externalMuted === 'boolean') {
        this.bgmExternalMuted = detail.externalMuted;
      }
      if (this.isBgmAudible() && !(typeof document !== 'undefined' && document.hidden)) {
        const ctx = this.ensureContext();
        if (ctx && ctx.state !== 'running') {
          this.bindBgmGestureUnlock();
        } else if (ctx && ctx.state === 'running') {
          this.clearBgmGestureUnlock();
        }
      }
      this.syncBgmBusGain(0.06);
    };
    window.addEventListener(WORLD_BGM_PREFS_EVENT, onWorldBgmPrefs);
    this.bgmPrefsCleanup = () => {
      window.removeEventListener(WORLD_BGM_PREFS_EVENT, onWorldBgmPrefs);
    };
  }

  private dispatchLegacyBgmState(playing: boolean): void {
    if (typeof window === 'undefined') return;
    try {
      window.dispatchEvent(
        new CustomEvent<{ playing: boolean }>(LEGACY_BGM_STATE_EVENT, {
          detail: { playing },
        })
      );
    } catch {
      // Ignore environments without CustomEvent/dispatchEvent
    }
  }

  private isBgmAudible(): boolean {
    return this.bgmPlaying && !this.bgmMuted && !this.bgmExternalMuted && this.bgmVolume > 0.001;
  }

  private syncBgmBusGain(rampSec = 0.03): void {
    const audible = this.isBgmAudible();
    if (!audible) {
      this.clearBgmTimer();
    } else if (this.bgmPlaying && !(typeof document !== 'undefined' && document.hidden)) {
      this.startBgmTimer();
    }
    if (!this.ctx || !this.bgmGain || this.ctx.state === 'closed') return;
    const target = audible ? this.bgmVolume : 0.0001;
    this.smoothGainTo(this.bgmGain.gain, target, rampSec);
  }

  private getSafeStorage(): Storage | null {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage ?? null;
    } catch {
      return null;
    }
  }

  private loadAudioPrefs(): void {
    const storage = this.getSafeStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(AUDIO_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      const prefs = parsed as {
        sfxVolume?: unknown;
        sfxMuted?: unknown;
        bgmVolume?: unknown;
        bgmMuted?: unknown;
      };
      if (typeof prefs.sfxVolume === 'number' && Number.isFinite(prefs.sfxVolume)) {
        this.sfxVolume = clampUnit(prefs.sfxVolume);
      }
      if (typeof prefs.sfxMuted === 'boolean') {
        this.sfxMuted = prefs.sfxMuted;
      }
      if (typeof prefs.bgmVolume === 'number' && Number.isFinite(prefs.bgmVolume)) {
        this.bgmVolume = clampUnit(prefs.bgmVolume);
      }
      if (typeof prefs.bgmMuted === 'boolean') {
        this.bgmMuted = prefs.bgmMuted;
      }
    } catch {
      // Ignore restricted or malformed storage
    }
  }

  private saveAudioPrefs(): void {
    const storage = this.getSafeStorage();
    if (!storage) return;
    try {
      let existing: Record<string, unknown> = {};
      const raw = storage.getItem(AUDIO_PREFS_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            existing = parsed as Record<string, unknown>;
          }
        } catch {
          existing = {};
        }
      }
      storage.setItem(
        AUDIO_PREFS_KEY,
        JSON.stringify({
          ...existing,
          sfxVolume: Number(this.sfxVolume.toFixed(3)),
          sfxMuted: this.sfxMuted,
        })
      );
    } catch {
      // Ignore restricted storage
    }
  }

  private dispatchEffectiveVolumeChanged(): void {
    if (typeof window === 'undefined') return;
    try {
      window.dispatchEvent(
        new CustomEvent<number>('dongdong:sfx-volume-changed', {
          detail: this.getEffectiveSfxVolume(),
        })
      );
    } catch {
      // Ignore environments without CustomEvent/dispatchEvent
    }
  }

  private isAudible(): boolean {
    return !this.sfxMuted && this.sfxVolume > 0.001;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public getEffectiveSfxVolume(): number {
    return this.sfxMuted ? 0 : this.sfxVolume;
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  private resumeContextIfResumable(): void {
    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      this.ctx &&
      (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
    ) {
      this.ctxSuspendedByVisibility = false;
      try {
        const res = this.ctx.resume();
        if (res && typeof res.catch === 'function') {
          void res.catch(() => {});
        }
      } catch {
        // Ignore autoplay lock errors
      }
    }
  }

  private clearBgmGestureUnlock(): void {
    if (this.bgmGestureUnlockCleanup) {
      this.bgmGestureUnlockCleanup();
      this.bgmGestureUnlockCleanup = null;
    }
  }

  private bindBgmGestureUnlock(): void {
    if (typeof window === 'undefined' || this.bgmGestureUnlockCleanup) return;
    const onGesture = (event?: Event) => {
      if (
        typeof Element !== 'undefined' &&
        event?.target instanceof Element &&
        event.target.closest('[data-bgm-mute-toggle]')
      ) {
        return;
      }
      this.clearBgmGestureUnlock();
      if (!this.bgmPlaying || !this.isBgmAudible()) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const ctx = this.ensureContext();
      if (ctx && (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')) {
        this.ctxSuspendedByVisibility = false;
        try {
          const res = ctx.resume();
          if (res && typeof res.catch === 'function') {
            void res.catch(() => {});
          }
        } catch {
          // Ignore autoplay lock errors
        }
      }
      this.syncBgmBusGain(0.03);
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
    window.addEventListener('mousedown', onGesture, { capture: true, passive: true });
    this.bgmGestureUnlockCleanup = () => {
      window.removeEventListener('pointerdown', onGesture, { capture: true });
      window.removeEventListener('keydown', onGesture, { capture: true });
      window.removeEventListener('touchstart', onGesture, { capture: true });
      window.removeEventListener('mousedown', onGesture, { capture: true });
    };
  }

  public setSfxMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (this.sfxMuted === next) return;
    this.sfxMuted = next;
    this.saveAudioPrefs();
    if (this.ctx && this.masterGain && this.ctx.state !== 'closed') {
      const effective = this.getEffectiveSfxVolume();
      const target = effective <= 0.001 ? 0.0001 : effective;
      this.smoothGainTo(this.masterGain.gain, target, 0.028);
    }
    if (!this.sfxMuted && this.isAudible()) {
      this.resumeContextIfResumable();
    }
    this.dispatchEffectiveVolumeChanged();
  }

  public toggleSfxMute(): boolean {
    this.setSfxMuted(!this.sfxMuted);
    return this.sfxMuted;
  }

  public setSfxVolume(v: number): void {
    if (!Number.isFinite(v)) return;
    this.sfxVolume = clampUnit(v);
    this.saveAudioPrefs();
    if (this.ctx && this.masterGain && this.ctx.state !== 'closed') {
      const effective = this.getEffectiveSfxVolume();
      const target = effective <= 0.001 ? 0.0001 : effective;
      this.smoothGainTo(this.masterGain.gain, target, 0.028);
    }
    if (this.isAudible()) {
      this.resumeContextIfResumable();
    }
    this.dispatchEffectiveVolumeChanged();
  }

  private nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private canTrigger(key: string, minIntervalMs: number): boolean {
    const now = this.nowMs();
    const prev = this.lastSfxAt.get(key) ?? -Infinity;
    if (now - prev < minIntervalMs) return false;
    this.lastSfxAt.set(key, now);
    return true;
  }

  /** Subtle organic pitch randomization factor, e.g. 0.035 => [0.965, 1.035] (±3.5%). */
  private pitchJitter(maxPct = 0.035): number {
    return 1 + (Math.random() * 2 - 1) * maxPct;
  }

  /**
   * Plays an Earshot studio OGG safely (never throws if AudioContext is blocked).
   */
  private safePlayEarshot(id: EarshotSfxId, volumeMultiplier = 1): boolean {
    if (!this.isAudible()) return false;
    try {
      return earshotAudio.play(id, volumeMultiplier);
    } catch {
      return false;
    }
  }

  /**
   * Plays a pixelfx OGG and remembers the timestamp so rapid multi-hit bursts
   * during OGG cooldown don't fall through into stacked harsh procedural synth.
   */
  private tryPixelSfx(id: PixelFxSfxId, volumeMultiplier: number, cooldownMs: number): boolean {
    if (!this.isAudible()) return false;
    try {
      if (pixelfxAudio.play(id, volumeMultiplier)) {
        this.lastOggAt.set(`px:${id}`, this.nowMs());
        return true;
      }
      if (pixelfxAudio.isReady(id)) {
        const prev = this.lastOggAt.get(`px:${id}`) ?? -Infinity;
        if (this.nowMs() - prev < cooldownMs) return true;
      }
    } catch {
      // Guard blocked AudioContext errors
    }
    return false;
  }

  private smoothGainTo(param: AudioParam, target: number, rampSec = 0.028): void {
    if (!this.ctx || this.ctx.state === 'closed' || !Number.isFinite(target)) return;
    const now = this.ctx.currentTime;
    const safeTarget = Math.max(0.0001, target);
    const dur = Math.max(0.018, Number.isFinite(rampSec) ? rampSec : 0.028);
    const tc = Math.max(0.006, dur / 3);
    try {
      const current = Number.isFinite(param.value) ? Math.max(0.0001, param.value) : safeTarget;
      const holdable = param as AudioParam & { cancelAndHoldAtTime?: (cancelTime: number) => AudioParam };
      if (typeof holdable.cancelAndHoldAtTime === 'function') {
        holdable.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(current, now);
      }
      param.setTargetAtTime(safeTarget, now, tc);
    } catch {
      try {
        param.setTargetAtTime(safeTarget, now, tc);
      } catch {
        // Ignore closed/locked AudioParam races
      }
    }
  }

  private clearSynthVoiceTimers(): void {
    if (typeof window !== 'undefined') {
      for (const timerId of this.synthVoiceTimers) {
        window.clearTimeout(timerId);
      }
    }
    this.synthVoiceTimers.clear();
  }

  private acquireSynthVoice(fallbackDelaySec: number): () => void {
    this.activeSynthVoices += 1;
    let released = false;
    let fallbackTimer: number | null = null;
    const release = () => {
      if (released) return;
      released = true;
      if (fallbackTimer !== null) {
        if (typeof window !== 'undefined') {
          window.clearTimeout(fallbackTimer);
        }
        this.synthVoiceTimers.delete(fallbackTimer);
        fallbackTimer = null;
      }
      this.activeSynthVoices = Math.max(0, this.activeSynthVoices - 1);
    };
    if (typeof window !== 'undefined') {
      const safeMs = Math.max(80, Math.ceil(fallbackDelaySec * 1000));
      fallbackTimer = window.setTimeout(() => {
        const id = fallbackTimer;
        fallbackTimer = null;
        if (id !== null) this.synthVoiceTimers.delete(id);
        release();
      }, safeMs);
      this.synthVoiceTimers.add(fallbackTimer);
    }
    return release;
  }

  public getSharedAudioContext(resumeIfSuspended = true): AudioContext | null {
    return this.ensureContext(resumeIfSuspended);
  }

  public resumeSharedAudioContext(): void {
    this.resumeContextIfResumable();
  }

  private ensureContext(resumeIfSuspended = true): AudioContext | null {
    if (typeof window === 'undefined') return null;
    this.bindVisibilityListener();
    if (this.ctx && this.ctx.state === 'closed') {
      this.clearSynthVoiceTimers();
      this.activeSynthVoices = 0;
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.bgmGain = null;
      this.noiseBuffer = null;
      this.ctxSuspendedByVisibility = false;
    }
    if (!this.ctx) {
      let AudioCtx: typeof AudioContext | undefined;
      try {
        AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      } catch {
        return null;
      }
      if (!AudioCtx) return null;
      let ctx: AudioContext;
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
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
        const effectiveVol = this.getEffectiveSfxVolume();
        const master = ctx.createGain();
        master.gain.setValueAtTime(effectiveVol <= 0.001 ? 0.0001 : effectiveVol, now);
        master.connect(compressor ?? ctx.destination);

        const bgmBus = ctx.createGain();
        bgmBus.gain.setValueAtTime(this.isBgmAudible() ? this.bgmVolume : 0.0001, now);
        bgmBus.connect(compressor ?? ctx.destination);

        this.ctx = ctx;
        this.masterGain = master;
        this.compressor = compressor;
        this.bgmGain = bgmBus;
      } catch {
        this.ctx = null;
        this.masterGain = null;
        this.compressor = null;
        this.bgmGain = null;
        this.noiseBuffer = null;
        try {
          void ctx.close().catch(() => {});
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
      resumeIfSuspended &&
      (this.isAudible() || this.isBgmAudible()) &&
      !(typeof document !== 'undefined' && document.hidden) &&
      (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
    ) {
      try {
        const res = this.ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore autoplay lock errors
      }
    }
    return this.ctx;
  }

  public playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.07,
    delay = 0,
    targetBus?: AudioNode | null
  ) {
    if (typeof document !== 'undefined' && document.hidden) return;
    const isBgmBus = targetBus != null && targetBus === this.bgmGain;
    let effectiveVol = 1;
    if (isBgmBus) {
      if (!this.isBgmAudible()) return;
      if (!Number.isFinite(volume) || volume <= 0.0002) return;
    } else {
      if (!this.isAudible()) return;
      effectiveVol = this.getEffectiveSfxVolume();
      if (!Number.isFinite(volume) || volume * effectiveVol <= 0.0002) return;
    }
    if (this.activeSynthVoices >= MAX_SYNTH_VOICES) return;

    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    let releaseVoice: (() => void) | null = null;
    let osc: OscillatorNode | null = null;
    let gain: GainNode | null = null;
    try {
      const dest = targetBus ?? this.masterGain ?? ctx.destination;
      const voiceVol = Math.max(
        0.0002,
        isBgmBus ? volume : this.masterGain ? volume : volume * effectiveVol
      );
      const safeFreq = Math.max(20, Math.min(20000, Number.isFinite(freq) ? freq : 440));
      const safeDur = Math.max(0.018, Number.isFinite(duration) ? duration : 0.08);
      const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 0;
      const now = ctx.currentTime + safeDelay;
      osc = ctx.createOscillator();
      gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(safeFreq, now);

      const attack = Math.min(0.015, Math.max(0.004, safeDur * 0.25));
      const startGain = 0.0001;
      const endGain = 0.0001;

      gain.gain.setValueAtTime(startGain, now);
      gain.gain.linearRampToValueAtTime(voiceVol, now + attack);
      gain.gain.exponentialRampToValueAtTime(endGain, now + safeDur);
      gain.gain.linearRampToValueAtTime(0.00001, now + safeDur + 0.016);

      osc.connect(gain);
      gain.connect(dest);
      releaseVoice = this.acquireSynthVoice(safeDelay + safeDur + 0.12);
      const release = releaseVoice;
      const startedOsc = osc;
      const startedGain = gain;
      osc.onended = () => {
        release();
        try {
          startedOsc.disconnect();
          startedGain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };
      osc.start(now);
      osc.stop(now + safeDur + 0.02);
    } catch {
      releaseVoice?.();
      try {
        osc?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      try {
        gain?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      // Guard blocked or closed AudioContext races
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    try {
      const len = Math.max(1024, Math.floor(ctx.sampleRate * 0.5));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
      return buf;
    } catch {
      return null;
    }
  }

  private playPitchSweep(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.06,
    delay = 0
  ) {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.isAudible()) return;
    const effectiveVol = this.getEffectiveSfxVolume();
    if (!Number.isFinite(volume) || volume * effectiveVol <= 0.0002) return;
    if (this.activeSynthVoices >= MAX_SYNTH_VOICES) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    let releaseVoice: (() => void) | null = null;
    let osc: OscillatorNode | null = null;
    let gain: GainNode | null = null;
    try {
      const dest = this.masterGain ?? ctx.destination;
      const voiceVol = Math.max(0.0002, this.masterGain ? volume : volume * effectiveVol);
      const safeDur = Math.max(0.018, Number.isFinite(duration) ? duration : 0.08);
      const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 0;
      const safeStart = Math.max(20, Math.min(20000, Number.isFinite(startFreq) ? startFreq : 440));
      const safeEnd = Math.max(20, Math.min(20000, Number.isFinite(endFreq) ? endFreq : 220));
      const now = ctx.currentTime + safeDelay;
      osc = ctx.createOscillator();
      gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(safeStart, now);
      osc.frequency.exponentialRampToValueAtTime(safeEnd, now + safeDur);

      const attack = Math.min(0.014, Math.max(0.004, safeDur * 0.25));
      const startGain = 0.0001;
      const endGain = 0.0001;
      gain.gain.setValueAtTime(startGain, now);
      gain.gain.linearRampToValueAtTime(voiceVol, now + attack);
      gain.gain.exponentialRampToValueAtTime(endGain, now + safeDur);
      gain.gain.linearRampToValueAtTime(0.00001, now + safeDur + 0.016);

      osc.connect(gain);
      gain.connect(dest);
      releaseVoice = this.acquireSynthVoice(safeDelay + safeDur + 0.12);
      const release = releaseVoice;
      const startedOsc = osc;
      const startedGain = gain;
      osc.onended = () => {
        release();
        try {
          startedOsc.disconnect();
          startedGain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };
      osc.start(now);
      osc.stop(now + safeDur + 0.02);
    } catch {
      releaseVoice?.();
      try {
        osc?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      try {
        gain?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      // Guard blocked or closed AudioContext races
    }
  }

  private playFilteredNoise(
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q = 1.5,
    volume = 0.045,
    delay = 0
  ) {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.isAudible()) return;
    const effectiveVol = this.getEffectiveSfxVolume();
    if (!Number.isFinite(volume) || volume * effectiveVol <= 0.0002) return;
    if (this.activeSynthVoices >= MAX_SYNTH_VOICES) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    let releaseVoice: (() => void) | null = null;
    let src: AudioBufferSourceNode | null = null;
    let filter: BiquadFilterNode | null = null;
    let gain: GainNode | null = null;
    try {
      const buf = this.getNoiseBuffer(ctx);
      if (!buf) return;
      const dest = this.masterGain ?? ctx.destination;
      const voiceVol = Math.max(0.0002, this.masterGain ? volume : volume * effectiveVol);
      const safeDur = Math.max(0.018, Number.isFinite(duration) ? duration : 0.06);
      const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 0;
      const safeFreq = Math.max(40, Math.min(18000, Number.isFinite(freq) ? freq : 1200));
      const safeQ = Math.max(0.1, Number.isFinite(q) ? q : 1.5);
      const now = ctx.currentTime + safeDelay;
      src = ctx.createBufferSource();
      src.buffer = buf;
      filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(safeFreq, now);
      filter.Q.setValueAtTime(safeQ, now);

      gain = ctx.createGain();
      const attack = Math.min(0.012, Math.max(0.004, safeDur * 0.2));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(voiceVol, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
      gain.gain.linearRampToValueAtTime(0.00001, now + safeDur + 0.016);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      releaseVoice = this.acquireSynthVoice(safeDelay + safeDur + 0.12);
      const release = releaseVoice;
      const startedSrc = src;
      const startedFilter = filter;
      const startedGain = gain;
      src.onended = () => {
        release();
        try {
          startedSrc.disconnect();
          startedFilter.disconnect();
          startedGain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };
      const maxOffset = Math.max(0, buf.duration - safeDur - 0.03);
      const offset = maxOffset > 0.01 ? Math.random() * maxOffset : 0;
      src.start(now, offset);
      src.stop(now + safeDur + 0.02);
    } catch {
      releaseVoice?.();
      try {
        src?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      try {
        filter?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      try {
        gain?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      // Guard blocked or closed AudioContext races
    }
  }

  public playClick() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('ui_click', 30)) return;
    if (this.safePlayEarshot('ui_click', 0.92)) return;
    const j = this.pitchJitter(0.035);
    this.playTone(587.33 * j, 0.07, 'square', 0.035);
    this.playTone(880 * j, 0.08, 'triangle', 0.04, 0.04);
  }

  public playDoorOpen() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('door_open', 0.95)) return;
    this.playTone(392.0, 0.11, 'triangle', 0.06, 0);
    this.playTone(523.25, 0.11, 'triangle', 0.06, 0.09);
    this.playTone(659.25, 0.16, 'triangle', 0.07, 0.18);
    this.playTone(783.99, 0.25, 'triangle', 0.07, 0.28);
  }

  public playCatMeow() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('cat_meow', 90)) return;
    if (this.safePlayEarshot('pet_chirp', 0.88)) return;
    this.playTone(740, 0.09, 'triangle', 0.06, 0);
    this.playTone(987.77, 0.13, 'sine', 0.06, 0.07);
    this.playTone(830.61, 0.14, 'triangle', 0.05, 0.17);
  }

  public playLampSwitch(on: boolean) {
    if (!this.isAudible()) return;
    if (!this.canTrigger('lamp_switch', 35)) return;
    if (this.safePlayEarshot(on ? 'lamp_on' : 'lamp_off', 0.9)) return;
    const j = this.pitchJitter(0.03);
    this.playTone((on ? 660 : 420) * j, 0.06, 'square', 0.035);
  }

  public playSleepChime() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('sleep_chime', 0.92)) return;
    this.playTone(523.25, 0.28, 'sine', 0.05, 0);
    this.playTone(440.0, 0.28, 'sine', 0.05, 0.2);
    this.playTone(392.0, 0.45, 'sine', 0.05, 0.4);
  }

  /** Play any curated Earshot procedural studio OGG SFX directly with zero latency. */
  public playEarshotSfx(id: EarshotSfxId, volumeMultiplier = 1): boolean {
    return this.safePlayEarshot(id, volumeMultiplier);
  }

  public playTavernClink() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('tavern_clink', 45)) return;
    if (this.safePlayEarshot('tavern_clink', 0.95)) return;
    // Crisp glass clink with high harmonic overtones
    const j = this.pitchJitter(0.03);
    this.playTone(1760 * j, 0.14, 'sine', 0.045, 0);
    this.playTone(2637 * j, 0.18, 'sine', 0.036, 0.006);
    this.playTone(3136 * j, 0.12, 'triangle', 0.022, 0.012);
  }

  public playHearthWarm() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('hearth_warm', 0.92)) return;
    // Warm hearth crackle burst + gentle low ember hum
    this.playFilteredNoise(0.055, 'bandpass', 1800, 2.2, 0.038, 0);
    this.playFilteredNoise(0.045, 'highpass', 2400, 1.4, 0.03, 0.075);
    this.playTone(146.8, 0.24, 'sine', 0.04, 0.01);
  }

  public playBountyStamp() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('bounty_stamp', 0.95)) return;
    // Heavy wax-stamp thud + crisp confirmation chime
    this.playPitchSweep(180, 62, 0.11, 'triangle', 0.07, 0);
    this.playFilteredNoise(0.05, 'lowpass', 720, 1.0, 0.045, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.04, 0.06);
  }

  public playMagicSparkle() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('magic_sparkle', 45)) return;
    if (this.safePlayEarshot('magic_sparkle', 0.92)) return;
    // Shimmering crystalline celesta arpeggio
    const j = this.pitchJitter(0.025);
    this.playTone(1046.5 * j, 0.12, 'sine', 0.036, 0);
    this.playTone(1318.5 * j, 0.14, 'sine', 0.036, 0.055);
    this.playTone(1567.98 * j, 0.16, 'triangle', 0.034, 0.11);
    this.playTone(2093.0 * j, 0.24, 'sine', 0.04, 0.165);
  }

  public playBossRoar() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('boss_roar', 120)) return;
    if (this.safePlayEarshot('boss_roar', 0.95)) return;
    // Deep ominous sub-bass growl + gritty mid-roar sweep
    this.playPitchSweep(140, 44, 0.42, 'sawtooth', 0.085, 0);
    this.playPitchSweep(240, 72, 0.38, 'square', 0.048, 0.03);
    this.playFilteredNoise(0.36, 'bandpass', 420, 1.8, 0.065, 0.02);
  }

  public playBossDefeat() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('boss_defeat', 0.96)) return;
    this.playBossKillSlowmo();
  }

  public playCoinPickup() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('coin_pickup', 32)) return;
    if (this.safePlayEarshot('coin_jingle', 0.92)) return;
    if (this.tryPixelSfx('coin_collect', 0.9, 55)) return;
    // Crisp tactile coin sparkle fallback with organic micro-pitch variation
    const j = this.pitchJitter(0.04);
    this.playTone(987.77 * j, 0.065, 'triangle', 0.044, 0);
    this.playTone(1318.51 * j, 0.12, 'sine', 0.048, 0.048);
  }

  public playChestOpen(rarity?: 'common' | 'fine' | 'epic' | 'legendary') {
    if (!this.isAudible()) return;
    if (!rarity) {
      if (this.safePlayEarshot('chest_unlock', 0.95)) return;
      this.playPixelSfx('chest_open', 0.9);
      return;
    }
    if (rarity === 'common') {
      // Crisp wooden latch clack
      this.playFilteredNoise(0.048, 'bandpass', 1250, 2.2, 0.068, 0);
      this.playPitchSweep(240, 120, 0.065, 'triangle', 0.056, 0);
      this.playTone(392.0, 0.08, 'triangle', 0.042, 0.036);
      return;
    }
    // Mechanical latch layer underneath musical tier motif
    this.safePlayEarshot('chest_unlock', rarity === 'legendary' ? 0.58 : 0.45);
    if (rarity === 'fine') {
      // 2-note major chime (C5 -> G5)
      this.playTone(523.25, 0.14, 'triangle', 0.06, 0.03);
      this.playTone(783.99, 0.24, 'sine', 0.066, 0.11);
      this.playTone(1567.98, 0.18, 'sine', 0.025, 0.12);
      return;
    }
    if (rarity === 'epic') {
      // 3-note ascending arpeggio (C5 -> E5 -> G5) with bright octave sheen
      this.playTone(523.25, 0.13, 'triangle', 0.06, 0.02);
      this.playTone(659.25, 0.15, 'triangle', 0.064, 0.095);
      this.playTone(783.99, 0.28, 'triangle', 0.07, 0.175);
      this.playTone(1567.98, 0.24, 'sine', 0.032, 0.185);
      return;
    }
    // Legendary: 4-note triumphant fanfare chord (C5 -> E5 -> G5 -> C6) + crystalline shimmer!
    this.playTone(523.25, 0.13, 'triangle', 0.064, 0.02);
    this.playTone(659.25, 0.13, 'triangle', 0.066, 0.09);
    this.playTone(783.99, 0.15, 'triangle', 0.07, 0.16);
    this.playTone(1046.5, 0.42, 'triangle', 0.078, 0.235);
    // Warm sustaining triad underneath the peak note
    this.playTone(523.25, 0.36, 'sine', 0.044, 0.235);
    this.playTone(659.25, 0.36, 'sine', 0.044, 0.235);
    this.playTone(783.99, 0.38, 'sine', 0.046, 0.235);
    // Crystalline high shimmer tail
    this.playTone(2093.0, 0.22, 'sine', 0.032, 0.29);
    this.playTone(2637.02, 0.22, 'sine', 0.028, 0.35);
    this.playTone(3135.96, 0.26, 'sine', 0.026, 0.41);
  }

  public playLevelUp() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('level_up', 100)) return;
    if (this.safePlayEarshot('level_up', 0.95)) return;
    this.playSecretUnlock();
  }

  public playPortalWarp() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('portal_warp', 0.95)) return;
    this.playDoorOpen();
  }

  public playShopBuy() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('shop_buy', 45)) return;
    if (this.safePlayEarshot('shop_buy', 0.95)) return;
    this.playCoinPickup();
  }

  public playHealPotion() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('heal_potion', 0.95)) return;
    this.playHeal();
  }

  public playEnemyPop() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('enemy_pop', 32)) return;
    if (this.safePlayEarshot('enemy_pop', 0.9)) return;
    this.playHit();
  }

  public playTrapSpike() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('trap_spike', 0.92)) return;
    this.playHurt();
  }

  public playDodge() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('dodge_whoosh', 0.92)) return;
    this.playDash();
  }

  public playLowHpBeat() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('low_hp_beat', 0.85)) return;
    this.playPitchSweep(92, 54, 0.11, 'sine', 0.065, 0);
    this.playPitchSweep(82, 48, 0.12, 'sine', 0.05, 0.15);
  }

  public playWaterSplash() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('water_splash', 0.95)) return;
    this.playFilteredNoise(0.18, 'bandpass', 1100, 1.1, 0.065, 0);
    this.playPitchSweep(420, 190, 0.13, 'sine', 0.042, 0.015);
  }

  public playFishCatch() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('fish_catch', 0.96)) return;
    this.playFilteredNoise(0.14, 'bandpass', 1450, 1.4, 0.05, 0);
    this.playTone(587.33, 0.09, 'triangle', 0.048, 0.04);
    this.playTone(880, 0.11, 'triangle', 0.052, 0.11);
    this.playTone(1174.66, 0.24, 'sine', 0.058, 0.19);
  }

  public playCookSizzle() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('cook_sizzle', 0.94)) return;
    // Crisp wok sizzle hiss + gentle bubble pop
    this.playFilteredNoise(0.28, 'highpass', 3200, 0.9, 0.055, 0);
    this.playFilteredNoise(0.18, 'bandpass', 5200, 1.8, 0.04, 0.06);
    this.playPitchSweep(280, 520, 0.06, 'sine', 0.028, 0.11);
  }

  public playPlantWater() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('plant_water', 0.94)) return;
    // Soft watering-can shower droplets
    this.playFilteredNoise(0.22, 'bandpass', 2400, 1.3, 0.042, 0);
    this.playPitchSweep(780, 540, 0.06, 'sine', 0.025, 0.04);
    this.playPitchSweep(920, 620, 0.06, 'sine', 0.025, 0.12);
  }

  public playPhotoShutter() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('photo_shutter', 0.96)) return;
    // Crisp mechanical Polaroid shutter click + film whir
    this.playFilteredNoise(0.032, 'highpass', 2600, 1.2, 0.075, 0);
    this.playTone(1320, 0.028, 'square', 0.032, 0.015);
    this.playPitchSweep(240, 420, 0.14, 'sawtooth', 0.02, 0.055);
  }

  public playGachaCrank() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('gacha_crank', 45)) return;
    if (this.safePlayEarshot('gacha_crank', 0.94)) return;
    // Mechanical ratchet crank ticks
    const j = this.pitchJitter(0.03);
    this.playTone(460 * j, 0.03, 'square', 0.038, 0);
    this.playTone(540 * j, 0.03, 'square', 0.038, 0.055);
    this.playTone(640 * j, 0.035, 'square', 0.04, 0.11);
    this.playFilteredNoise(0.04, 'bandpass', 1800 * j, 2.0, 0.03, 0.15);
  }

  public playTrainWhistle() {
    if (!this.isAudible()) return;
    if (this.safePlayEarshot('train_whistle', 0.94)) return;
    // Haunting dual-interval steam train whistle
    this.playTone(311.13, 0.42, 'triangle', 0.05, 0);
    this.playTone(392.0, 0.42, 'sine', 0.046, 0.01);
    this.playFilteredNoise(0.32, 'bandpass', 1600, 1.5, 0.025, 0.04);
  }

  public playBellChime() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('bell_chime', 80)) return;
    if (this.safePlayEarshot('bell_chime', 0.94)) return;
    // Clear windchime harmonic bell
    this.playTone(1318.51, 0.28, 'sine', 0.042, 0);
    this.playTone(1975.53, 0.34, 'sine', 0.032, 0.012);
    this.playTone(2637.02, 0.24, 'triangle', 0.018, 0.02);
  }

  // ── Wave 13 Commercial Combat Feel & Town Procedural Foley ──────────────

  /** Ascending 3-step melee combo slash with distinct Finisher (step 2) punch. */
  public playComboSlash(step: 0 | 1 | 2) {
    if (!this.isAudible()) return;
    if (!this.canTrigger('combo_slash', 28)) return;
    const j = this.pitchJitter(0.035);
    if (step === 0) {
      this.playPitchSweep(540 * j, 250 * j, 0.068, 'sawtooth', 0.038, 0);
      this.playFilteredNoise(0.055, 'bandpass', 1900 * j, 1.4, 0.035, 0);
      return;
    }
    if (step === 1) {
      this.playPitchSweep(660 * j, 310 * j, 0.075, 'sawtooth', 0.044, 0);
      this.playFilteredNoise(0.065, 'bandpass', 2400 * j, 1.5, 0.04, 0);
      this.playTone(880 * j, 0.045, 'triangle', 0.024, 0.015);
      return;
    }
    // Step 2: Heavy 3rd-hit Finisher — wide crimson/gold arc + sub-bass thump + steel ring
    this.playPitchSweep(860 * j, 290 * j, 0.115, 'sawtooth', 0.056, 0);
    this.playPitchSweep(165 * j, 68 * j, 0.12, 'triangle', 0.062, 0);
    this.playFilteredNoise(0.095, 'bandpass', 3000 * j, 1.2, 0.052, 0);
    this.playTone(1318.5 * j, 0.13, 'sine', 0.038, 0.02);
  }

  /** High-clarity metallic impact pop for critical hits and finisher strikes. */
  public playCritImpact() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('crit_impact', 35)) return;
    const j = this.pitchJitter(0.035);
    this.playPitchSweep(210 * j, 72 * j, 0.11, 'square', 0.058, 0);
    this.playTone(1174.66 * j, 0.11, 'triangle', 0.048, 0.008);
    this.playTone(1760.0 * j, 0.16, 'sine', 0.042, 0.022);
    this.playFilteredNoise(0.06, 'highpass', 2800 * j, 1.3, 0.042, 0);
  }

  /** Crystalline time-dilation shimmer + sonic pop on Perfect Dash Dodge (极限闪避). */
  public playPerfectDodge() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('perfect_dodge', 55)) return;
    const j = this.pitchJitter(0.025);
    this.playPitchSweep(880 * j, 320 * j, 0.08, 'sine', 0.05, 0);
    this.playPitchSweep(440 * j, 1480 * j, 0.17, 'triangle', 0.054, 0.03);
    this.playTone(1975.53 * j, 0.24, 'sine', 0.046, 0.06);
    this.playFilteredNoise(0.11, 'bandpass', 2600 * j, 2.2, 0.036, 0);
  }

  /** Resonant steel parry clang on pogo / counter-deflect. */
  public playParryClang() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('parry_clang', 40)) return;
    const j = this.pitchJitter(0.03);
    this.playTone(1046.5 * j, 0.16, 'square', 0.04, 0);
    this.playTone(1567.98 * j, 0.24, 'sine', 0.052, 0.01);
    this.playTone(2349.32 * j, 0.28, 'sine', 0.036, 0.02);
    this.playFilteredNoise(0.05, 'highpass', 3600 * j, 1.6, 0.045, 0);
  }

  /** Expanding sub-bass shockwave + ominous phase roar for Boss P2/P3 awakening. */
  public playBossPhaseShockwave() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('boss_phase_shockwave', 120)) return;
    this.playPitchSweep(130, 38, 0.48, 'sawtooth', 0.085, 0);
    this.playPitchSweep(310, 88, 0.42, 'triangle', 0.058, 0.04);
    this.playFilteredNoise(0.38, 'lowpass', 880, 1.2, 0.07, 0);
    this.playTone(220, 0.34, 'square', 0.032, 0.12);
  }

  /** Dramatic 480ms slow-motion Boss shatter + heroic victory brass-fifth chime. */
  public playBossKillSlowmo() {
    if (!this.isAudible()) return;
    // Deep slow-mo drop + radial shatter
    this.playPitchSweep(180, 42, 0.46, 'sawtooth', 0.085, 0);
    this.playFilteredNoise(0.32, 'bandpass', 1400, 0.9, 0.065, 0.02);
    // Heroic victorious chord swell
    this.playTone(392.0, 0.26, 'triangle', 0.055, 0.16);
    this.playTone(523.25, 0.32, 'triangle', 0.06, 0.26);
    this.playTone(659.25, 0.36, 'triangle', 0.06, 0.36);
    this.playTone(783.99, 0.55, 'sine', 0.068, 0.46);
  }

  /** Crisp paper rustle for Story Backlog, Passport, and Codex page flips. */
  public playPageTurn() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('page_turn', 35)) return;
    const j = this.pitchJitter(0.035);
    this.playFilteredNoise(0.075, 'bandpass', 2700 * j, 1.4, 0.038, 0);
    this.playPitchSweep(620 * j, 920 * j, 0.045, 'triangle', 0.016, 0.02);
  }

  /** Warm 4-note secret arpeggio when discovering a cross-scene Friend Cameo Easter Egg. */
  public playEasterEggChime() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('easter_egg_chime', 100)) return;
    this.playTone(587.33, 0.11, 'triangle', 0.048, 0);
    this.playTone(739.99, 0.11, 'triangle', 0.048, 0.075);
    this.playTone(880.0, 0.14, 'sine', 0.052, 0.15);
    this.playTone(1174.66, 0.34, 'sine', 0.06, 0.23);
  }

  /** Subtle throttled procedural footstep foley matched to ground surface. */
  public playFootstep(surface: FootstepSurface = 'grass') {
    if (!this.isAudible()) return;
    const now = this.nowMs();
    if (now - this.lastFootstepAt < 195) return;
    this.lastFootstepAt = now;

    const jitter = this.pitchJitter(0.045);
    const vel = 0.92 + Math.random() * 0.16;
    switch (surface) {
      case 'wood':
        this.playPitchSweep(175 * jitter, 98 * jitter, 0.042, 'triangle', 0.022 * vel, 0);
        this.playFilteredNoise(0.028, 'bandpass', 900 * jitter, 1.6, 0.014 * vel, 0);
        break;
      case 'stone':
        this.playFilteredNoise(0.032, 'highpass', 1800 * jitter, 1.4, 0.02 * vel, 0);
        this.playPitchSweep(280 * jitter, 150 * jitter, 0.032, 'triangle', 0.016 * vel, 0);
        break;
      case 'sand':
        this.playFilteredNoise(0.055, 'bandpass', 1500 * jitter, 0.9, 0.018 * vel, 0);
        break;
      case 'snow':
        this.playFilteredNoise(0.062, 'bandpass', 2600 * jitter, 1.1, 0.022 * vel, 0);
        break;
      case 'water':
        this.playFilteredNoise(0.075, 'bandpass', 1350 * jitter, 1.2, 0.026 * vel, 0);
        this.playPitchSweep(420 * jitter, 260 * jitter, 0.05, 'sine', 0.014 * vel, 0.01);
        break;
      case 'grass':
      default:
        this.playFilteredNoise(0.044, 'bandpass', 1200 * jitter, 1.0, 0.016 * vel, 0);
        break;
    }
  }

  /** Play any curated 8-bit pixelfx OGG sound effect directly with zero latency. */
  public playPixelSfx(id: PixelFxSfxId, volumeMultiplier = 1): boolean {
    if (!this.isAudible()) return false;
    try {
      return pixelfxAudio.play(id, volumeMultiplier);
    } catch {
      return false;
    }
  }

  public playSecretUnlock() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('secret_unlock', 100)) return;
    if (this.safePlayEarshot('bounty_stamp', 0.92)) return;
    if (this.playPixelSfx('achievement', 0.9)) return;
    this.playTone(523.25, 0.09, 'square', 0.04, 0);
    this.playTone(659.25, 0.09, 'square', 0.04, 0.08);
    this.playTone(783.99, 0.09, 'square', 0.04, 0.16);
    this.playTone(1046.5, 0.3, 'triangle', 0.07, 0.24);
  }

  public playSlash() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('slash', 32)) return;
    if (this.tryPixelSfx('sword_slash', 0.9, 65)) return;
    const j = this.pitchJitter(0.04);
    this.playTone(460 * j, 0.05, 'sawtooth', 0.035, 0);
    this.playTone(260 * j, 0.06, 'triangle', 0.03, 0.025);
  }

  public playHit() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('hit', 30)) return;
    if (this.tryPixelSfx('hit_spark', 0.9, 65)) return;
    const j = this.pitchJitter(0.042);
    this.playTone(150 * j, 0.08, 'square', 0.055, 0);
    this.playTone(95 * j, 0.1, 'sawtooth', 0.05, 0.03);
  }

  public playJump() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('jump', 45)) return;
    if (this.safePlayEarshot('jump_pop', 0.65)) return;
    const j = this.pitchJitter(0.038);
    this.playTone(300 * j, 0.06, 'triangle', 0.018, 0);
    this.playTone(460 * j, 0.07, 'triangle', 0.015, 0.035);
  }

  public playDash() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('dash', 45)) return;
    if (this.safePlayEarshot('dash_whoosh', 0.92)) return;
    const j = this.pitchJitter(0.035);
    this.playTone(220 * j, 0.09, 'sawtooth', 0.04, 0);
    this.playTone(520 * j, 0.08, 'sine', 0.04, 0.03);
  }

  public playHeal() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('heal', 80)) return;
    if (this.tryPixelSfx('heal', 0.9, 140)) return;
    this.playTone(523.25, 0.16, 'sine', 0.055, 0);
    this.playTone(659.25, 0.18, 'sine', 0.055, 0.1);
    this.playTone(783.99, 0.28, 'sine', 0.06, 0.2);
  }

  public playHurt() {
    if (!this.isAudible()) return;
    if (!this.canTrigger('hurt', 45)) return;
    if (this.tryPixelSfx('blunt_hit', 0.9, 75)) return;
    const j = this.pitchJitter(0.04);
    this.playTone(180 * j, 0.12, 'sawtooth', 0.065, 0);
    this.playTone(110 * j, 0.18, 'square', 0.055, 0.07);
  }

  /** Cozy Undertale / Animal-Crossing style soft character voice blip for typewriter dialogues */
  public playDialogueBlip(speakerId?: string | null) {
    if (!this.isAudible()) return;
    if (!this.canTrigger('dialogue_blip', 28)) return;
    const key = (speakerId ?? '').toLowerCase();
    let baseFreq = 460;
    let wave: OscillatorType = 'triangle';
    if (key.includes('dongdong')) {
      baseFreq = 540;
      wave = 'triangle';
    } else if (key.includes('cuicuisha')) {
      baseFreq = 430;
      wave = 'triangle';
    } else if (key.includes('mingsu')) {
      baseFreq = 350;
      wave = 'sine';
    } else if (key.includes('xiaoyu')) {
      baseFreq = 620;
      wave = 'sine';
    } else if (key.includes('lingxun')) {
      baseFreq = 390;
      wave = 'triangle';
    } else if (key.includes('ramian')) {
      baseFreq = 490;
      wave = 'triangle';
    } else if (key.includes('rf_cui') || key.includes('cui')) {
      baseFreq = 410;
      wave = 'sine';
    }
    this.playTone(baseFreq * this.pitchJitter(0.042), 0.042, wave, 0.026, 0);
  }

  public toggleBgm(): boolean {
    if (this.bgmPlaying) {
      this.stopBgm();
      return false;
    }
    this.startBgm();
    return true;
  }

  public startBgm() {
    if (this.bgmPlaying) return;
    this.bgmPlaying = true;
    this.bgmPausedByVisibility = false;
    if (this.isBgmAudible()) {
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') {
        this.bindBgmGestureUnlock();
      } else {
        this.clearBgmGestureUnlock();
      }
    }
    this.syncBgmBusGain(0.03);
    this.dispatchLegacyBgmState(true);
    if (typeof document !== 'undefined' && document.hidden) {
      this.bgmPausedByVisibility = true;
      return;
    }
    // Cozy pentatonic 8-bit music-box arpeggio (C major / A minor warm loop)
    if (this.isBgmAudible()) {
      this.tickBgmStep();
      this.startBgmTimer();
    }
  }

  /** Tasteful procedural dramatic audio cues for Main Story beats & live Cross-Examinations. */
  public playStoryBeatCue(
    cue: 'warm' | 'mystery' | 'tension' | 'sorrow' | 'action' | 'festival' | 'strike' | 'miss',
  ) {
    if (!this.isAudible()) return;
    if (cue === 'strike') {
      // Ace-Attorney style crisp contradiction strike stamp + bright triumph chord
      this.playBountyStamp();
      this.playTone(783.99, 0.14, 'triangle', 0.055, 0.03);
      this.playTone(1046.5, 0.22, 'sine', 0.055, 0.075);
      return;
    }
    if (cue === 'miss') {
      // Blunt low pushback thud when witness counters a wrong strike
      this.playPitchSweep(190, 110, 0.14, 'sawtooth', 0.048, 0);
      this.playTone(138.59, 0.16, 'triangle', 0.045, 0.04);
      return;
    }
    if (cue === 'tension' || cue === 'action') {
      // Subtle low cinematic heartbeat double-thump
      this.playPitchSweep(118, 54, 0.12, 'sine', 0.065, 0);
      this.playPitchSweep(104, 48, 0.14, 'sine', 0.05, 0.16);
      return;
    }
    if (cue === 'mystery') {
      // Haunting high crystalline harmonic ping
      this.playTone(987.77, 0.24, 'sine', 0.028, 0);
      this.playTone(1479.98, 0.28, 'triangle', 0.022, 0.08);
      return;
    }
    if (cue === 'sorrow') {
      // Soft descending minor interval sigh
      this.playTone(440.0, 0.3, 'sine', 0.034, 0);
      this.playTone(392.0, 0.36, 'sine', 0.03, 0.18);
      return;
    }
    if (cue === 'festival') {
      this.playMagicSparkle();
    }
  }

  public stopBgm() {
    const wasPlaying = this.bgmPlaying;
    this.bgmPlaying = false;
    this.bgmPausedByVisibility = false;
    this.clearBgmGestureUnlock();
    this.clearBgmTimer();
    if (this.ctx && this.bgmGain && this.ctx.state !== 'closed') {
      this.smoothGainTo(this.bgmGain.gain, 0.0001, 0.032);
    }
    if (wasPlaying) {
      this.dispatchLegacyBgmState(false);
    }
  }

  public dispose(): void {
    this.stopBgm();
    this.bgmExternalMuted = false;
    if (this.visibilityCleanup) {
      this.visibilityCleanup();
      this.visibilityCleanup = null;
    }
    this.ctxSuspendedByVisibility = false;
    if (this.bgmPrefsCleanup) {
      this.bgmPrefsCleanup();
      this.bgmPrefsCleanup = null;
    }
    if (this.reloadAudioPrefsCleanup) {
      this.reloadAudioPrefsCleanup();
      this.reloadAudioPrefsCleanup = null;
    }
    if (this.ctx && this.masterGain && this.ctx.state !== 'closed') {
      this.smoothGainTo(this.masterGain.gain, 0.0001, 0.025);
    }
    this.clearSynthVoiceTimers();
    this.activeSynthVoices = 0;
    if (this.compressor) {
      try {
        this.compressor.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.compressor = null;
    }
    const ctx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.noiseBuffer = null;
    if (ctx && ctx.state !== 'closed') {
      try {
        void ctx.close().catch(() => {});
      } catch {
        // Ignore close errors
      }
    }
  }
}

export const soundEngine = new PixelSoundEngine();

/**
 * Shared lazy Web Audio `AudioContext` for all SFX engines (`soundEngine`, `pixelfxAudio`,
 * `earshotAudio`) so browsers with strict per-tab `AudioContext` pool limits never exhaust
 * slots across multiple SFX buses.
 */
export function getSharedSfxAudioContext(resumeIfSuspended = true): AudioContext | null {
  return soundEngine.getSharedAudioContext(resumeIfSuspended);
}

/** Resumes the shared SFX `AudioContext` when suspended/interrupted in a visible tab. */
export function resumeSharedSfxAudioContext(): void {
  soundEngine.resumeSharedAudioContext();
}
