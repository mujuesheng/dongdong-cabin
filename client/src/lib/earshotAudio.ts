/**
 * earshotAudio.ts — Zero-Latency Studio OGG Sound Effects Engine
 * Powered by `Leonxlnx/earshot` (MIT License, local CPU procedural & CC0 audio synthesis).
 *
 * Pre-decodes 22 lightweight Vorbis `.ogg` SFX (`./sfx/earshot/*.ogg`, 215 KB total!)
 * into Web Audio `AudioBuffer` instances for < 2ms instant response, organic micro-pitch
 * variation, anti-spam cooldown throttling, polyphony protection, and automatic sync
 * with `soundEngine.getSfxVolume()`.
 *
 * 100% relative `./sfx/earshot/...` URLs — works identically on localhost, GitHub Pages,
 * and Offline Android Capacitor APK.
 */

import { soundEngine } from './sound';
import { resolvePublicAudioUrl } from './studioAudioPlayer';

export type EarshotSfxId =
  | 'ui_click'
  | 'door_open'
  | 'lamp_on'
  | 'lamp_off'
  | 'sleep_chime'
  | 'pet_chirp'
  | 'magic_sparkle'
  | 'tavern_clink'
  | 'hearth_warm'
  | 'bounty_stamp'
  | 'footstep_step'
  | 'jump_pop'
  | 'dash_whoosh'
  | 'acid_splash'
  | 'quake_slam'
  | 'status_burn'
  | 'status_stun'
  | 'status_haste'
  | 'boss_roar'
  | 'boss_defeat'
  | 'boss_laser_charge'
  | 'boss_laser_fire'
  | 'boss_shield_break'
  | 'coin_jingle'
  | 'chest_unlock'
  | 'level_up'
  | 'portal_warp'
  | 'shop_buy'
  | 'heal_potion'
  | 'enemy_pop'
  | 'trap_spike'
  | 'dodge_whoosh'
  | 'low_hp_beat'
  | 'water_splash'
  | 'fish_catch'
  | 'cook_sizzle'
  | 'plant_water'
  | 'photo_shutter'
  | 'gacha_crank'
  | 'train_whistle'
  | 'bell_chime'
  | 'break_stone'
  | 'break_glass'
  | 'break_wood'
  | 'break_pottery'
  | 'break_crystal';

const EARSHOT_VER = '20261216es4_boss24';

const SFX_MIX: Record<EarshotSfxId, { gain: number; cooldownMs: number; detune?: number }> = {
  ui_click: { gain: 0.34, cooldownMs: 45, detune: 0.05 },
  door_open: { gain: 0.42, cooldownMs: 180, detune: 0.03 },
  lamp_on: { gain: 0.34, cooldownMs: 70, detune: 0.04 },
  lamp_off: { gain: 0.32, cooldownMs: 70, detune: 0.04 },
  sleep_chime: { gain: 0.40, cooldownMs: 320, detune: 0.01 },
  pet_chirp: { gain: 0.38, cooldownMs: 260, detune: 0.06 },
  magic_sparkle: { gain: 0.40, cooldownMs: 140, detune: 0.04 },
  tavern_clink: { gain: 0.42, cooldownMs: 200, detune: 0.05 },
  hearth_warm: { gain: 0.36, cooldownMs: 360, detune: 0.03 },
  bounty_stamp: { gain: 0.44, cooldownMs: 220, detune: 0.02 },
  footstep_step: { gain: 0.20, cooldownMs: 140, detune: 0.09 },
  jump_pop: { gain: 0.14, cooldownMs: 110, detune: 0.08 },
  dash_whoosh: { gain: 0.26, cooldownMs: 100, detune: 0.06 },
  acid_splash: { gain: 0.40, cooldownMs: 110, detune: 0.06 },
  quake_slam: { gain: 0.48, cooldownMs: 180, detune: 0.04 },
  status_burn: { gain: 0.34, cooldownMs: 220, detune: 0.06 },
  status_stun: { gain: 0.32, cooldownMs: 220, detune: 0.05 },
  status_haste: { gain: 0.36, cooldownMs: 200, detune: 0.04 },
  boss_roar: { gain: 0.52, cooldownMs: 500, detune: 0.03 },
  boss_defeat: { gain: 0.54, cooldownMs: 500, detune: 0.02 },
  boss_laser_charge: { gain: 0.36, cooldownMs: 260, detune: 0.03 },
  boss_laser_fire: { gain: 0.44, cooldownMs: 220, detune: 0.04 },
  boss_shield_break: { gain: 0.50, cooldownMs: 320, detune: 0.03 },
  coin_jingle: { gain: 0.34, cooldownMs: 55, detune: 0.07 },
  chest_unlock: { gain: 0.44, cooldownMs: 220, detune: 0.02 },
  level_up: { gain: 0.46, cooldownMs: 280, detune: 0.02 },
  portal_warp: { gain: 0.44, cooldownMs: 320, detune: 0.03 },
  shop_buy: { gain: 0.40, cooldownMs: 140, detune: 0.05 },
  heal_potion: { gain: 0.42, cooldownMs: 180, detune: 0.03 },
  enemy_pop: { gain: 0.34, cooldownMs: 65, detune: 0.08 },
  trap_spike: { gain: 0.40, cooldownMs: 140, detune: 0.05 },
  dodge_whoosh: { gain: 0.36, cooldownMs: 90, detune: 0.06 },
  low_hp_beat: { gain: 0.32, cooldownMs: 650, detune: 0.02 },
  water_splash: { gain: 0.42, cooldownMs: 160, detune: 0.06 },
  fish_catch: { gain: 0.46, cooldownMs: 240, detune: 0.02 },
  cook_sizzle: { gain: 0.40, cooldownMs: 260, detune: 0.04 },
  plant_water: { gain: 0.38, cooldownMs: 200, detune: 0.05 },
  photo_shutter: { gain: 0.44, cooldownMs: 180, detune: 0.02 },
  gacha_crank: { gain: 0.38, cooldownMs: 90, detune: 0.07 },
  train_whistle: { gain: 0.46, cooldownMs: 600, detune: 0.02 },
  bell_chime: { gain: 0.42, cooldownMs: 240, detune: 0.03 },
  break_stone: { gain: 0.48, cooldownMs: 65, detune: 0.08 },
  break_glass: { gain: 0.42, cooldownMs: 60, detune: 0.09 },
  break_wood: { gain: 0.44, cooldownMs: 60, detune: 0.08 },
  break_pottery: { gain: 0.44, cooldownMs: 55, detune: 0.09 },
  break_crystal: { gain: 0.44, cooldownMs: 65, detune: 0.07 },
};

const CORE_PRELOAD: readonly EarshotSfxId[] = [
  'ui_click',
  'door_open',
  'jump_pop',
  'dash_whoosh',
  'pet_chirp',
  'magic_sparkle',
  'tavern_clink',
  'bounty_stamp',
  'coin_jingle',
  'chest_unlock',
  'acid_splash',
  'quake_slam',
  'boss_roar',
  'break_stone',
  'break_glass',
  'break_wood',
  'break_pottery',
  'break_crystal',
];

class EarshotAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private buffers = new Map<EarshotSfxId, AudioBuffer>();
  private rawBuffers = new Map<EarshotSfxId, ArrayBuffer>();
  private loading = new Set<EarshotSfxId>();
  private retryAfterMs = new Map<EarshotSfxId, number>();
  private failCount = new Map<EarshotSfxId, number>();
  private lastPlayedAt = new Map<EarshotSfxId, number>();
  private voiceReleaseTimers = new Set<number>();
  private activeVoices = 0;
  private preloaded = false;
  private readonly maxVoices = 8;
  private cachedSfxVolume: number | null = null;
  private volumeListenerCleanup: (() => void) | null = null;
  private visibilityCleanup: (() => void) | null = null;
  private hiddenSuspended = false;
  private generation = 0;

  constructor() {
    this.bindVolumeListener();
    this.bindVisibilityListener();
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
    if (typeof window === 'undefined' || this.volumeListenerCleanup) return;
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
        this.hiddenSuspended = false;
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
    this.hiddenSuspended = true;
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
              this.hiddenSuspended = false;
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
      if (!this.ctx || this.ctx.state === 'closed') return;
      if (document.hidden) {
        if (this.ctx.state === 'running') {
          this.suspendContextForHiddenTab(this.ctx);
        }
        return;
      }
      if (!this.hiddenSuspended) return;
      this.hiddenSuspended = false;
      if (
        (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') &&
        this.getEffectiveSfxVolume() > 0.001
      ) {
        try {
          this.ctx.resume().catch(() => {});
        } catch {
          // Ignore resume errors
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private clearVoiceReleaseTimers(): void {
    if (typeof window !== 'undefined') {
      for (const id of this.voiceReleaseTimers) {
        window.clearTimeout(id);
      }
    }
    this.voiceReleaseTimers.clear();
  }

  public dispose(): void {
    this.generation += 1;
    this.hiddenSuspended = false;
    this.clearVoiceReleaseTimers();
    if (this.volumeListenerCleanup) {
      this.volumeListenerCleanup();
      this.volumeListenerCleanup = null;
    }
    if (this.visibilityCleanup) {
      this.visibilityCleanup();
      this.visibilityCleanup = null;
    }
    this.cachedSfxVolume = null;
    this.buffers.clear();
    this.rawBuffers.clear();
    this.loading.clear();
    this.retryAfterMs.clear();
    this.failCount.clear();
    this.lastPlayedAt.clear();
    this.activeVoices = 0;
    this.preloaded = false;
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
    const ctxToClose = this.ctx;
    this.ctx = null;
    if (ctxToClose && ctxToClose.state !== 'closed') {
      try {
        void ctxToClose.close().catch(() => {});
      } catch {
        // Ignore teardown errors
      }
    }
  }

  private hasUserActivation(): boolean {
    if (typeof navigator === 'undefined') return false;
    const nav = navigator as Navigator & {
      userActivation?: { hasBeenActive?: boolean; isActive?: boolean };
    };
    return Boolean(nav.userActivation?.hasBeenActive || nav.userActivation?.isActive);
  }

  private decodeRawBuffer(
    id: EarshotSfxId,
    raw: ArrayBuffer,
    ctx: AudioContext,
    gen: number
  ): void {
    if (gen !== this.generation || this.buffers.has(id) || this.loading.has(id)) return;
    this.loading.add(id);
    ctx
      .decodeAudioData(raw.slice(0))
      .then((decoded) => {
        if (gen !== this.generation) return;
        this.loading.delete(id);
        if (decoded) {
          this.rawBuffers.delete(id);
          this.buffers.set(id, decoded);
          this.failCount.delete(id);
          this.retryAfterMs.delete(id);
        }
      })
      .catch(() => {
        if (gen !== this.generation) return;
        this.loading.delete(id);
        this.rawBuffers.delete(id);
        const count = (this.failCount.get(id) ?? 0) + 1;
        this.failCount.set(id, count);
        const backoffMs = Math.min(60_000, 1500 * Math.pow(2, count - 1));
        this.retryAfterMs.set(id, Date.now() + backoffMs);
      });
  }

  private flushPendingRawBuffers(ctx: AudioContext): void {
    if (this.rawBuffers.size === 0) return;
    const gen = this.generation;
    const entries = Array.from(this.rawBuffers.entries());
    this.rawBuffers.clear();
    for (const [id, raw] of entries) {
      this.decodeRawBuffer(id, raw, ctx, gen);
    }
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

  private ensureContext(resumeIfSuspended = true): AudioContext | null {
    if (typeof window === 'undefined') return null;
    this.bindVolumeListener();
    this.bindVisibilityListener();
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.activeVoices = 0;
      this.hiddenSuspended = false;
      this.clearVoiceReleaseTimers();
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
        this.ctx = ctx;
        this.masterGain = masterGain;
        this.compressor = compressor;
      } catch {
        this.ctx = null;
        this.masterGain = null;
        this.compressor = null;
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
      this.getEffectiveSfxVolume() > 0.001 &&
      !(typeof document !== 'undefined' && document.hidden) &&
      (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
    ) {
      this.ctx.resume().catch(() => {});
    }
    if (this.rawBuffers.size > 0) {
      this.flushPendingRawBuffers(this.ctx);
    }
    return this.ctx;
  }

  public preloadCore(): void {
    if (this.preloaded || typeof window === 'undefined') return;
    this.preloaded = true;
    for (const id of CORE_PRELOAD) {
      this.loadBuffer(id);
    }
  }

  private loadBuffer(id: EarshotSfxId): void {
    if (this.buffers.has(id) || this.loading.has(id)) return;
    const nowMs = Date.now();
    const retryAt = this.retryAfterMs.get(id) ?? -Infinity;
    if (retryAt > nowMs) return;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;

    const gen = this.generation;
    const existingRaw = this.rawBuffers.get(id);
    if (existingRaw) {
      const canDecodeNow = Boolean(
        (this.ctx && this.ctx.state !== 'closed') || this.hasUserActivation()
      );
      if (canDecodeNow) {
        const ctx = this.ensureContext(false);
        if (ctx && this.rawBuffers.has(id)) {
          this.rawBuffers.delete(id);
          this.decodeRawBuffer(id, existingRaw, ctx, gen);
        }
      }
      return;
    }

    this.loading.add(id);
    const url = resolvePublicAudioUrl(`./sfx/earshot/${id}.ogg?v=${EARSHOT_VER}`);
    fetch(url)
      .then((res) => {
        if (gen !== this.generation) return null;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('text/html')) {
          throw new Error('Unexpected text/html response for audio asset');
        }
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (!buf || gen !== this.generation) {
          return null;
        }
        // Avoid instantiating a blocked AudioContext before user gesture; defer decode until gesture/playback.
        const canCreateCtx = Boolean(
          (this.ctx && this.ctx.state !== 'closed') || this.hasUserActivation()
        );
        if (!canCreateCtx) {
          this.rawBuffers.set(id, buf);
          return null;
        }
        const ctx = this.ensureContext(false);
        if (!ctx) {
          this.rawBuffers.set(id, buf);
          return null;
        }
        return ctx.decodeAudioData(buf);
      })
      .then((decoded) => {
        if (gen !== this.generation) return;
        this.loading.delete(id);
        if (decoded) {
          this.rawBuffers.delete(id);
          this.buffers.set(id, decoded);
          this.failCount.delete(id);
          this.retryAfterMs.delete(id);
        }
      })
      .catch(() => {
        if (gen !== this.generation) return;
        this.loading.delete(id);
        const count = (this.failCount.get(id) ?? 0) + 1;
        this.failCount.set(id, count);
        const backoffMs = Math.min(60_000, 1500 * Math.pow(2, count - 1));
        this.retryAfterMs.set(id, Date.now() + backoffMs);
      });
  }

  public play(id: EarshotSfxId, volumeMultiplier = 1): boolean {
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (!Number.isFinite(volumeMultiplier) || volumeMultiplier <= 0) return false;
    const userVol = this.getEffectiveSfxVolume();
    if (userVol <= 0.001) return false;
    const ctx = this.ensureContext();
    this.preloadCore();

    const buffer = this.buffers.get(id);
    if (!buffer) {
      this.loadBuffer(id);
      return false;
    }

    const mix = SFX_MIX[id];
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this.lastPlayedAt.get(id) ?? -Infinity;
    if (nowMs - last < mix.cooldownMs) return true;
    if (this.activeVoices >= this.maxVoices) return true;

    if (!ctx || ctx.state !== 'running') return false;
    this.syncMasterGain(userVol);

    const finalGain = this.masterGain
      ? Math.min(1, mix.gain * volumeMultiplier)
      : Math.min(1, mix.gain * volumeMultiplier * userVol);
    if (!Number.isFinite(finalGain) || finalGain <= 0.001) return false;

    const gen = this.generation;
    let src: AudioBufferSourceNode | null = null;
    let gainNode: GainNode | null = null;
    try {
      src = ctx.createBufferSource();
      src.buffer = buffer;
      const rate =
        mix.detune && mix.detune > 0 ? 1 + (Math.random() * 2 - 1) * mix.detune : 1;
      src.playbackRate.value = rate;

      gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(finalGain, ctx.currentTime);
      src.connect(gainNode);
      gainNode.connect(this.masterGain ?? ctx.destination);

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
        if (gen === this.generation) {
          this.activeVoices = Math.max(0, this.activeVoices - 1);
        }
        try {
          startedSrc.disconnect();
          startedGain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };

      src.onended = releaseVoice;

      src.start(0);
      this.activeVoices++;
      if (typeof window !== 'undefined') {
        const timeoutMs = Math.max(
          150,
          Math.ceil((buffer.duration / Math.max(0.25, rate) + 0.25) * 1000)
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
}

export const earshotAudio = new EarshotAudioEngine();
