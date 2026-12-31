// ============================================================================
// 《东东的小屋》 Studio-Recorded Dungeon BGM Engine (120 Unique Tracks!)
// ============================================================================
// • Streams the exact 1-of-120 biome × mood studio-recorded CC BY 4.0 MP3
//   from `studioMusicCatalog.ts` via dual-deck crossfade (`StudioAudioPlayer`).
// • Automatically and instantaneously falls back to the 5 locally bundled
//   mood MP3s (`./music/dungeon_<mood>.mp3`) whenever offline or unreachable.
// • Also honors optional user-supplied files in `client/public/bgm/` via
//   `/api/bgm/list` in local server mode.
// • Preserves 100% public API compatibility (`ActiveBgmStatus`, `dungeonBgmEngine`).
// ============================================================================

import type { BiomeBackdropStyle } from './dungeonBiomes';
import { BIOME_BGM_CATALOG, MOOD_LABELS, type BgmMood } from './dungeonBgmTracks';
import { StudioAudioPlayer } from './studioAudioPlayer';
import {
  STUDIO_DUNGEON_FALLBACK_TRACKS,
  STUDIO_DUNGEON_TRACKS,
  STUDIO_MUSIC_ATTRIBUTION,
} from './studioMusicCatalog';
import { EDITION } from './editionConfig';
import {
  resolveDungeonBiomeAmbient,
  setInstanceAmbientExternalMuted,
  setInstanceAmbientMuted,
  startInstanceAmbient,
  stopInstanceAmbient,
  syncInstanceAmbientVolume,
  unlockInstanceAmbient,
} from './instanceAmbientAudio';
import { playBossPhaseShiftSfx } from './weaponSfx';

export type DungeonBossPhase = 1 | 2 | 3;

const AUDIO_PREFS_KEY = 'dongdong_audio_prefs_v1';
const SUB_BGM_PREFS_EVENT = 'dongdong:sub-bgm-prefs';
const RELOAD_AUDIO_PREFS_EVENT = 'furrytown:reload-audio-prefs';
const BOSS_PHASE_EVENT_NAME = 'furry-dungeon-boss-phase';
const BOSS_PHASE_TEMPO_MULTIPLIERS: Record<DungeonBossPhase, number> = {
  1: 1.0,
  2: 1.06,
  3: 1.12,
};
const TEMPO_RAMP_TICK_MS = 25;
const DEFAULT_TEMPO_RAMP_MS = 420;
const IS_COMPILE_TIME_STATIC_OR_PURE_GAME =
  import.meta.env.VITE_STATIC_MODE === 'true' ||
  import.meta.env.VITE_APP_TARGET === 'steam' ||
  import.meta.env.VITE_APP_TARGET === 'mobile-game' ||
  import.meta.env.VITE_APP_TARGET === 'mobile-study';

export interface ActiveBgmStatus {
  biome: BiomeBackdropStyle | null;
  mood: BgmMood;
  moodLabel: string;
  title: string;
  instrumentLabel: string;
  bpm: number;
  durationSec: number;
  durationText: string;
  sectionLabel: string;
  usingCustomAudio: boolean;
  muted: boolean;
  externalMuted?: boolean;
  volume: number;
  playing: boolean;
  sourceTitle?: string;
  attribution?: string;
  usingOfflineFallback?: boolean;
  bossPhase?: DungeonBossPhase;
  tempoMultiplier?: number;
}

function formatDurationMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

class DungeonBgmEngine {
  private player: StudioAudioPlayer;
  private playerDisposed = false;
  private customTrackMap: Record<string, string> = Object.create(null);

  private currentBiome: BiomeBackdropStyle | null = null;
  private currentMood: BgmMood = 'explore';
  private desiredBiome: BiomeBackdropStyle | null = null;
  private desiredMood: BgmMood = 'explore';
  private usingOfflineFallback = false;
  private forcedOfflineFallback = false;
  private muted = false;
  private externalMuted = false;
  private volume = 0.5;
  private isRunning = false;
  private syncingPrefs = false;
  private gestureHooked = false;
  private gestureHandler: ((event: Event) => void) | null = null;
  private bossPhase: DungeonBossPhase = 1;
  private lastChimedBossPhase: DungeonBossPhase = 1;
  private currentTempoMultiplier = 1.0;
  private targetTempoMultiplier = 1.0;
  private tempoRampTimer: number | null = null;
  private bossPhaseListenerAttached = false;
  private reloadAudioPrefsCleanup: (() => void) | null = null;
  private customTrackDiscoveryAttempted = false;
  private discoveryGeneration = 0;
  private discoveryAbortController: AbortController | null = null;
  private discoveryTimeoutId: number | null = null;
  private listeners = new Set<(info: ActiveBgmStatus) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      this.loadPersistence();
      this.bindGlobalListeners();
    }

    this.player = this.createStudioPlayer();
  }

  private createStudioPlayer(): StudioAudioPlayer {
    return new StudioAudioPlayer({
      volume: this.volume,
      volumeCeiling: 0.85,
      muted: this.isEffectivelyMuted(),
      callbacks: {
        onPlaybackChange: (info) => {
          this.usingOfflineFallback = this.forcedOfflineFallback || info.usingFallback;
          if (this.isRunning) {
            this.applyPlaybackRateToPlayer(this.currentTempoMultiplier);
          }
          this.emit();
        },
      },
    });
  }

  private bindGlobalListeners(): void {
    this.bindReloadAudioPrefsSync();
  }

  private ensureActiveResources(): void {
    if (typeof window !== 'undefined') {
      this.bindGlobalListeners();
    }
    if (this.playerDisposed) {
      this.player = this.createStudioPlayer();
      this.playerDisposed = false;
    }
  }

  private loadPersistence(): void {
    this.muted = false;
    this.volume = 0.5;
    if (typeof window === 'undefined') return;
    try {
      let loadedMuted = false;
      let loadedVolume = false;
      const prefsRaw = window.localStorage.getItem(AUDIO_PREFS_KEY);
      if (prefsRaw) {
        try {
          const prefs = JSON.parse(prefsRaw) as {
            bgmMuted?: unknown;
            bgmVolume?: unknown;
          } | null;
          if (prefs && typeof prefs === 'object' && !Array.isArray(prefs)) {
            if (typeof prefs.bgmMuted === 'boolean') {
              this.muted = prefs.bgmMuted;
              loadedMuted = true;
            }
            if (typeof prefs.bgmVolume === 'number' && Number.isFinite(prefs.bgmVolume)) {
              this.volume = Math.max(0, Math.min(1, prefs.bgmVolume));
              loadedVolume = true;
            }
          }
        } catch {
          // Ignore malformed global audio prefs so legacy fallback keys still load
        }
      }
      if (!loadedMuted) {
        const savedMute = window.localStorage.getItem('dongdong_dungeon_bgm_muted');
        if (savedMute === '1') this.muted = true;
      }
      if (!loadedVolume) {
        const rawVol = window.localStorage.getItem('dongdong_dungeon_bgm_vol');
        if (rawVol !== null && rawVol.trim() !== '') {
          const savedVol = Number(rawVol);
          if (Number.isFinite(savedVol)) {
            this.volume = Math.max(0, Math.min(1, savedVol));
          }
        }
      }
    } catch {
      // Ignore restricted storage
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
    return this.muted || this.externalMuted;
  }

  public reloadPersistence(): void {
    this.loadPersistence();
    const effectiveMuted = this.isEffectivelyMuted();
    if (!this.playerDisposed) {
      try {
        this.player.setVolume(this.volume, 0.08);
        this.player.setMuted(effectiveMuted, 0.14);
      } catch {
        // Guard HTML5 audio errors
      }
    }
    if (this.isRunning) {
      setInstanceAmbientMuted(this.muted);
      setInstanceAmbientExternalMuted(this.externalMuted);
      syncInstanceAmbientVolume(this.getAmbientScale());
    }
    this.emit();
  }

  public subscribe(fn: (info: ActiveBgmStatus) => void): () => void {
    this.ensureActiveResources();
    this.listeners.add(fn);
    fn(this.getStatus());
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const info = this.getStatus();
    for (const fn of this.listeners) {
      try {
        fn(info);
      } catch {
        // Guard listener errors
      }
    }
  }

  public getStatus(): ActiveBgmStatus {
    const studioTrack =
      this.currentBiome && STUDIO_DUNGEON_TRACKS[this.currentBiome]
        ? STUDIO_DUNGEON_TRACKS[this.currentBiome][this.currentMood]
        : null;
    const legacyTrack =
      this.currentBiome && BIOME_BGM_CATALOG[this.currentBiome]
        ? BIOME_BGM_CATALOG[this.currentBiome][this.currentMood]
        : null;
    const fallbackTrack = STUDIO_DUNGEON_FALLBACK_TRACKS[this.currentMood];

    const activeSourceTitle = this.usingOfflineFallback
      ? fallbackTrack.sourceTitle
      : studioTrack?.sourceTitle ?? fallbackTrack.sourceTitle;

    const title = studioTrack
      ? legacyTrack
        ? `${legacyTrack.title} · ${activeSourceTitle}`
        : activeSourceTitle
      : '等待进入地牢';

    const baseBpm = this.usingOfflineFallback
      ? fallbackTrack.bpm
      : studioTrack?.bpm ?? 104;
    const activeBossPhase: DungeonBossPhase = this.currentMood === 'boss' ? this.bossPhase : 1;
    const effectiveTempo =
      this.currentMood === 'boss' ? this.targetTempoMultiplier : 1.0;
    const bpm = Math.round(baseBpm * effectiveTempo);

    const durationSec = this.usingOfflineFallback
      ? fallbackTrack.durationSec
      : studioTrack?.durationSec ?? 150;

    const instrumentLabel = this.usingOfflineFallback
      ? `${fallbackTrack.instruments} · CC BY 4.0`
      : studioTrack
      ? `${studioTrack.instruments} · CC BY 4.0`
      : '工作室原声 (CC BY 4.0)';

    return {
      biome: this.currentBiome,
      mood: this.currentMood,
      moodLabel: MOOD_LABELS[this.currentMood],
      title,
      instrumentLabel,
      bpm,
      durationSec,
      durationText: formatDurationMMSS(durationSec),
      sectionLabel: this.usingOfflineFallback
        ? '本地工作室原声 · 离线兜底'
        : '工作室原声 · CC BY 4.0',
      usingCustomAudio: true,
      muted: this.muted,
      externalMuted: this.externalMuted,
      volume: this.volume,
      playing: this.isRunning && !this.isEffectivelyMuted() && this.volume > 0.001,
      sourceTitle: activeSourceTitle,
      attribution: STUDIO_MUSIC_ATTRIBUTION,
      usingOfflineFallback: this.usingOfflineFallback,
      bossPhase: activeBossPhase,
      tempoMultiplier: Number(effectiveTempo.toFixed(3)),
    };
  }

  private getAmbientScale(): number {
    if (this.volume <= 0.001) return 0;
    return Math.min(1.2, Math.max(0.12, this.volume * 1.25));
  }

  private clearTempoRamp(): void {
    if (this.tempoRampTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.tempoRampTimer);
    }
    this.tempoRampTimer = null;
  }

  private applyPlaybackRateToPlayer(rate: number): void {
    const safeRate = Math.max(0.85, Math.min(1.25, Number.isFinite(rate) ? rate : 1.0));
    try {
      this.player.setPlaybackRate(safeRate, true);
    } catch {
      // Guard environments without full HTMLAudioElement support
    }
  }

  private rampTempoTo(targetRate: number, durationMs = DEFAULT_TEMPO_RAMP_MS): void {
    const clampedTarget = Math.max(0.85, Math.min(1.25, Number.isFinite(targetRate) ? targetRate : 1.0));
    this.clearTempoRamp();
    this.targetTempoMultiplier = clampedTarget;

    const startRate = this.currentTempoMultiplier;
    if (
      typeof window === 'undefined' ||
      durationMs <= TEMPO_RAMP_TICK_MS ||
      Math.abs(clampedTarget - startRate) < 0.0005
    ) {
      this.currentTempoMultiplier = clampedTarget;
      this.applyPlaybackRateToPlayer(clampedTarget);
      return;
    }

    const totalSteps = Math.max(2, Math.round(durationMs / TEMPO_RAMP_TICK_MS));
    let step = 0;
    this.tempoRampTimer = window.setInterval(() => {
      step += 1;
      const frac = Math.min(1, step / totalSteps);
      const eased = frac < 0.5 ? 2 * frac * frac : 1 - Math.pow(-2 * frac + 2, 2) / 2;
      const nextRate = startRate + (clampedTarget - startRate) * eased;
      this.currentTempoMultiplier = nextRate;
      this.applyPlaybackRateToPlayer(nextRate);
      if (frac >= 1) {
        this.clearTempoRamp();
        this.currentTempoMultiplier = clampedTarget;
        this.applyPlaybackRateToPlayer(clampedTarget);
      }
    }, TEMPO_RAMP_TICK_MS);
  }

  private resetBossPhaseTempoState(): void {
    this.clearTempoRamp();
    this.bossPhase = 1;
    this.lastChimedBossPhase = 1;
    this.currentTempoMultiplier = 1.0;
    this.targetTempoMultiplier = 1.0;
  }

  private normalizeBossPhase(phase: unknown): DungeonBossPhase | null {
    if (phase === 1 || phase === 2 || phase === 3) return phase;
    if (typeof phase === 'number' && Number.isFinite(phase)) {
      const rounded = Math.round(phase);
      if (rounded <= 1) return 1;
      if (rounded === 2) return 2;
      return 3;
    }
    return null;
  }

  private readonly handleBossPhaseEvent = (ev: Event): void => {
    if (!this.isRunning || this.currentMood !== 'boss') return;
    const detail = (ev as CustomEvent<unknown>).detail;
    const rawPhase =
      typeof detail === 'number'
        ? detail
        : detail && typeof detail === 'object' && 'phase' in detail
        ? (detail as { phase?: unknown }).phase
        : null;
    const phase = this.normalizeBossPhase(rawPhase);
    if (phase === null) return;

    const prevChimed = this.lastChimedBossPhase;
    this.setBossPhase(phase);

    if ((phase === 2 || phase === 3) && phase !== prevChimed) {
      this.lastChimedBossPhase = phase;
      if (this.isRunning && !this.isEffectivelyMuted()) {
        playBossPhaseShiftSfx(phase);
      }
    } else if (phase === 1) {
      this.lastChimedBossPhase = 1;
    }
  };

  private attachBossPhaseListener(): void {
    if (this.bossPhaseListenerAttached || typeof window === 'undefined') return;
    this.bossPhaseListenerAttached = true;
    window.addEventListener(BOSS_PHASE_EVENT_NAME, this.handleBossPhaseEvent);
  }

  private detachBossPhaseListener(): void {
    if (!this.bossPhaseListenerAttached || typeof window === 'undefined') return;
    window.removeEventListener(BOSS_PHASE_EVENT_NAME, this.handleBossPhaseEvent);
    this.bossPhaseListenerAttached = false;
  }

  private detachGestureListener(): void {
    if (!this.gestureHooked || !this.gestureHandler || typeof window === 'undefined') return;
    window.removeEventListener('pointerdown', this.gestureHandler, true);
    window.removeEventListener('keydown', this.gestureHandler, true);
    window.removeEventListener('touchstart', this.gestureHandler, true);
    this.gestureHandler = null;
    this.gestureHooked = false;
  }

  public getBossPhase(): DungeonBossPhase {
    return this.currentMood === 'boss' ? this.bossPhase : 1;
  }

  public setBossPhase(phase: DungeonBossPhase): void {
    const normalized = this.normalizeBossPhase(phase) ?? 1;
    if (!this.isRunning || this.currentMood !== 'boss') {
      const changed = this.bossPhase !== 1 || this.targetTempoMultiplier !== 1.0;
      if (!this.isRunning) {
        this.resetBossPhaseTempoState();
      } else {
        this.bossPhase = 1;
        this.rampTempoTo(1.0, 120);
      }
      if (changed) this.emit();
      return;
    }

    const nextTempo = BOSS_PHASE_TEMPO_MULTIPLIERS[normalized];
    const changed = this.bossPhase !== normalized || Math.abs(this.targetTempoMultiplier - nextTempo) > 0.0005;
    this.bossPhase = normalized;
    this.rampTempoTo(nextTempo, DEFAULT_TEMPO_RAMP_MS);
    if (changed) {
      this.emit();
    }
  }

  private hookFirstUserGesture(): void {
    if (this.gestureHooked || typeof window === 'undefined') return;
    const nav = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean; isActive?: boolean } })
      : null;
    if (nav?.userActivation?.hasBeenActive || nav?.userActivation?.isActive) return;

    this.gestureHooked = true;
    const onGesture = (event: Event) => {
      if (
        typeof Element !== 'undefined' &&
        event.target instanceof Element &&
        event.target.closest('[data-bgm-mute-toggle]')
      ) {
        return;
      }
      this.detachGestureListener();
      this.unlock();
    };
    this.gestureHandler = onGesture;
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('touchstart', onGesture, true);
  }

  public unlock(): void {
    this.ensureActiveResources();
    try {
      this.player.unlock();
    } catch {
      // Ignore autoplay lock errors
    }
    try {
      unlockInstanceAmbient();
    } catch {
      // Ignore AudioContext lock errors
    }
    if (
      this.desiredBiome &&
      (!this.isRunning ||
        this.currentBiome !== this.desiredBiome ||
        this.currentMood !== this.desiredMood)
    ) {
      this.setTrack(this.desiredBiome, this.desiredMood);
    }
  }

  private persistAndNotifyGlobalPrefs(patch: { muted?: boolean; volume?: number }): void {
    if (typeof window === 'undefined') return;
    try {
      let existing: Record<string, unknown> = {};
      const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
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
      if (patch.muted !== undefined) {
        existing.bgmMuted = patch.muted;
      }
      if (patch.volume !== undefined) {
        existing.bgmVolume = Number(patch.volume.toFixed(3));
      }
      window.localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(existing));
    } catch {
      // Ignore restricted storage
    }
    try {
      window.dispatchEvent(
        new CustomEvent<{ source: 'dungeon'; muted?: boolean; volume?: number }>(
          SUB_BGM_PREFS_EVENT,
          {
            detail: {
              source: 'dungeon',
              ...(patch.muted !== undefined ? { muted: patch.muted } : {}),
              ...(patch.volume !== undefined ? { volume: patch.volume } : {}),
            },
          }
        )
      );
    } catch {
      // Ignore environments without CustomEvent/dispatchEvent
    }
  }

  public setExternalMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (this.externalMuted === next) return;
    this.externalMuted = next;
    const effectiveMuted = this.isEffectivelyMuted();
    try {
      this.player.setMuted(effectiveMuted, 0.14);
    } catch {
      // Guard HTML5 audio errors
    }
    if (this.isRunning) {
      setInstanceAmbientExternalMuted(this.externalMuted);
    }
    if (!effectiveMuted && this.desiredBiome && !this.isRunning) {
      this.setTrack(this.desiredBiome, this.desiredMood);
    } else if (!effectiveMuted && this.desiredBiome && this.isRunning) {
      startInstanceAmbient(resolveDungeonBiomeAmbient(this.desiredBiome), this.getAmbientScale());
    }
    this.emit();
  }

  public setMuted(mute: boolean, fromSync = false): void {
    this.muted = Boolean(mute);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('dongdong_dungeon_bgm_muted', this.muted ? '1' : '0');
      } catch {
        // ignore
      }
    }
    const effectiveMuted = this.isEffectivelyMuted();
    if (!effectiveMuted) {
      try {
        this.player.unlock();
        if (this.isRunning) {
          unlockInstanceAmbient();
        }
      } catch {
        // Ignore autoplay lock errors
      }
    }
    this.player.setMuted(effectiveMuted, 0.14);
    if (this.isRunning) {
      setInstanceAmbientMuted(this.muted);
      setInstanceAmbientExternalMuted(this.externalMuted);
    }
    if (!effectiveMuted && this.desiredBiome && !this.isRunning) {
      this.setTrack(this.desiredBiome, this.desiredMood);
    } else if (!effectiveMuted && this.desiredBiome && this.isRunning) {
      startInstanceAmbient(resolveDungeonBiomeAmbient(this.desiredBiome), this.getAmbientScale());
    }
    if (!fromSync && !this.syncingPrefs) {
      this.syncingPrefs = true;
      try {
        this.persistAndNotifyGlobalPrefs({ muted: this.muted });
      } finally {
        this.syncingPrefs = false;
      }
    }
    this.emit();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return !this.muted;
  }

  public setVolume(vol: number, fromSync = false): void {
    if (!Number.isFinite(vol)) return;
    this.volume = Math.max(0, Math.min(1, vol));
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('dongdong_dungeon_bgm_vol', String(this.volume));
      } catch {
        // ignore
      }
    }
    this.player.setVolume(this.volume, 0.08);
    if (this.isRunning) {
      syncInstanceAmbientVolume(this.getAmbientScale());
    }
    if (!fromSync && !this.syncingPrefs) {
      this.syncingPrefs = true;
      try {
        this.persistAndNotifyGlobalPrefs({ volume: this.volume });
      } finally {
        this.syncingPrefs = false;
      }
    }
    this.emit();
  }

  private clearDiscoveryTimer(): void {
    if (this.discoveryTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.discoveryTimeoutId);
    }
    this.discoveryTimeoutId = null;
  }

  private abortCustomTrackDiscovery(): void {
    this.discoveryGeneration += 1;
    this.clearDiscoveryTimer();
    if (this.discoveryAbortController) {
      this.discoveryAbortController.abort();
      this.discoveryAbortController = null;
    }
  }

  private ensureCustomTrackDiscovery(): void {
    if (this.customTrackDiscoveryAttempted) return;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    if (IS_COMPILE_TIME_STATIC_OR_PURE_GAME || EDITION.isPureGame || EDITION.target !== 'web') {
      this.customTrackDiscoveryAttempted = true;
      return;
    }
    const isNativeCapacitor = Boolean(
      (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );
    if (isNativeCapacitor) {
      this.customTrackDiscoveryAttempted = true;
      return;
    }
    this.customTrackDiscoveryAttempted = true;

    const generation = ++this.discoveryGeneration;
    void import('./api')
      .then(({ IS_STATIC_MODE, isBackendOfflineFallbackActive }) => {
        if (
          this.discoveryGeneration !== generation ||
          IS_STATIC_MODE ||
          isBackendOfflineFallbackActive()
        ) {
          return;
        }
        const controller = new AbortController();
        this.discoveryAbortController = controller;
        this.clearDiscoveryTimer();
        this.discoveryTimeoutId = window.setTimeout(() => {
          this.discoveryTimeoutId = null;
          if (this.discoveryAbortController === controller) {
            controller.abort();
            this.discoveryAbortController = null;
          }
        }, 2500);

        return fetch('/api/bgm/list', { signal: controller.signal })
          .then((r) => {
            if (!r.ok) return null;
            const contentType = r.headers.get('content-type') || '';
            if (!contentType.toLowerCase().includes('application/json')) return null;
            return r.json();
          })
          .then((data) => {
            if (controller.signal.aborted || this.discoveryGeneration !== generation) return;
            if (data && data.tracks && typeof data.tracks === 'object' && !Array.isArray(data.tracks)) {
              const sanitizedTracks: Record<string, string> = Object.create(null);
              const rawTracks = data.tracks as Record<string, unknown>;
              for (const k of Object.keys(rawTracks)) {
                const v = rawTracks[k];
                if (typeof v === 'string') {
                  sanitizedTracks[k] = v;
                }
              }
              this.customTrackMap = sanitizedTracks;
              if (this.desiredBiome && this.isRunning) {
                const key = `${this.desiredBiome}_${this.desiredMood}`;
                if (
                  Object.prototype.hasOwnProperty.call(this.customTrackMap, key) &&
                  this.customTrackMap[key]
                ) {
                  const b = this.desiredBiome;
                  const m = this.desiredMood;
                  this.setTrack(b, m, 0.85, true);
                }
              }
            }
          })
          .catch(() => {})
          .finally(() => {
            if (this.discoveryAbortController === controller) {
              this.clearDiscoveryTimer();
              this.discoveryAbortController = null;
            }
          });
      })
      .catch(() => {});
  }

  public setTrack(
    biome: BiomeBackdropStyle,
    mood: BgmMood,
    crossfadeSec = 0.85,
    forceReload = false
  ): void {
    this.desiredBiome = biome;
    this.desiredMood = mood;

    const studioTrack = STUDIO_DUNGEON_TRACKS[biome]?.[mood];
    if (!studioTrack) return;

    this.ensureActiveResources();
    this.ensureCustomTrackDiscovery();

    const key = `${biome}_${mood}`;
    if (!forceReload && this.isRunning && this.currentBiome === biome && this.currentMood === mood) {
      return;
    }

    const safeCrossfade = Number.isFinite(crossfadeSec) ? Math.max(0.035, crossfadeSec) : 0.85;
    const customUrl = Object.prototype.hasOwnProperty.call(this.customTrackMap, key)
      ? this.customTrackMap[key]
      : undefined;
    const primaryUrl =
      customUrl || (EDITION.allowExternalAudio ? studioTrack.remoteUrl : studioTrack.fallbackLocalPath);
    const fallbackUrl =
      customUrl || EDITION.allowExternalAudio ? studioTrack.fallbackLocalPath : undefined;

    const prevBiome = this.currentBiome;
    const prevMood = this.currentMood;
    this.currentBiome = biome;
    this.currentMood = mood;
    this.forcedOfflineFallback = !customUrl && !EDITION.allowExternalAudio;
    this.usingOfflineFallback = this.forcedOfflineFallback;
    this.isRunning = true;

    if (mood !== 'boss' || prevMood !== 'boss' || prevBiome !== biome) {
      this.resetBossPhaseTempoState();
    }

    const effectiveMuted = this.isEffectivelyMuted();
    this.attachBossPhaseListener();
    this.hookFirstUserGesture();
    this.player.setVolume(this.volume, 0.08);
    this.player.setMuted(effectiveMuted, 0.08);
    this.player.play(
      {
        id: customUrl ? `custom_${key}` : key,
        primaryUrl,
        fallbackUrl,
      },
      safeCrossfade
    );
    this.applyPlaybackRateToPlayer(this.currentTempoMultiplier);
    setInstanceAmbientMuted(this.muted);
    setInstanceAmbientExternalMuted(this.externalMuted);
    startInstanceAmbient(resolveDungeonBiomeAmbient(biome), this.getAmbientScale());
    this.emit();
  }

  public stop(fadeSec = 0.4): void {
    const safeFade = Number.isFinite(fadeSec) ? Math.max(0.035, fadeSec) : 0.4;
    this.isRunning = false;
    this.desiredBiome = null;
    this.forcedOfflineFallback = false;
    this.usingOfflineFallback = false;
    this.detachBossPhaseListener();
    this.detachGestureListener();
    this.resetBossPhaseTempoState();
    this.player.stop(safeFade);
    stopInstanceAmbient(safeFade);
    this.emit();
  }

  public dispose(): void {
    this.externalMuted = false;
    this.abortCustomTrackDiscovery();
    if (this.reloadAudioPrefsCleanup) {
      this.reloadAudioPrefsCleanup();
      this.reloadAudioPrefsCleanup = null;
    }
    this.detachBossPhaseListener();
    this.detachGestureListener();
    this.clearTempoRamp();
    this.stop(0.05);
    this.playerDisposed = true;
    this.player.dispose(0.05);
    this.listeners.clear();
  }
}

export const dungeonBgmEngine = new DungeonBgmEngine();

/**
 * Escalates or resets the active Boss BGM intensity tempo multiplier
 * (Phase 1 -> 1.00x, Phase 2 -> 1.06x, Phase 3 -> 1.12x).
 * Safely resets to 1.00x when stopped or switched to a non-boss track.
 */
export function setDungeonBgmBossPhase(phase: DungeonBossPhase): void {
  dungeonBgmEngine.setBossPhase(phase);
}
