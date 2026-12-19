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
  setInstanceAmbientMuted,
  startInstanceAmbient,
  stopInstanceAmbient,
  syncInstanceAmbientVolume,
  unlockInstanceAmbient,
} from './instanceAmbientAudio';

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
  volume: number;
  playing: boolean;
  sourceTitle?: string;
  attribution?: string;
  usingOfflineFallback?: boolean;
}

function formatDurationMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

class DungeonBgmEngine {
  private player: StudioAudioPlayer;
  private customTrackMap: Record<string, string> = {};

  private currentBiome: BiomeBackdropStyle | null = null;
  private currentMood: BgmMood = 'explore';
  private desiredBiome: BiomeBackdropStyle | null = null;
  private desiredMood: BgmMood = 'explore';
  private usingOfflineFallback = false;
  private muted = false;
  private volume = 0.5;
  private isRunning = false;
  private gestureHooked = false;
  private listeners = new Set<(info: ActiveBgmStatus) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedMute = window.localStorage.getItem('dongdong_dungeon_bgm_muted');
        if (savedMute === '1') this.muted = true;
        const savedVol = Number(window.localStorage.getItem('dongdong_dungeon_bgm_vol'));
        if (Number.isFinite(savedVol) && savedVol >= 0.05 && savedVol <= 1) {
          this.volume = savedVol;
        }
      } catch {
        // Ignore restricted storage
      }

      // Optional: discover user-dropped tracks in client/public/bgm/ (local server mode only)
      if (import.meta.env.VITE_STATIC_MODE !== 'true') {
        fetch('/api/bgm/list')
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && data.tracks && typeof data.tracks === 'object') {
              this.customTrackMap = data.tracks as Record<string, string>;
              if (this.desiredBiome && this.isRunning) {
                const key = `${this.desiredBiome}_${this.desiredMood}`;
                if (this.customTrackMap[key]) {
                  const b = this.desiredBiome;
                  const m = this.desiredMood;
                  this.currentBiome = null;
                  this.setTrack(b, m);
                }
              }
            }
          })
          .catch(() => {});
      }
    }

    this.player = new StudioAudioPlayer({
      volume: this.volume,
      volumeCeiling: 0.85,
      muted: this.muted,
      callbacks: {
        onPlaybackChange: (info) => {
          this.usingOfflineFallback = info.usingFallback;
          this.emit();
        },
      },
    });
  }

  public subscribe(fn: (info: ActiveBgmStatus) => void): () => void {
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

    const bpm = this.usingOfflineFallback
      ? fallbackTrack.bpm
      : studioTrack?.bpm ?? 104;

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
      volume: this.volume,
      playing: this.isRunning && !this.muted,
      sourceTitle: activeSourceTitle,
      attribution: STUDIO_MUSIC_ATTRIBUTION,
      usingOfflineFallback: this.usingOfflineFallback,
    };
  }

  private getAmbientScale(): number {
    return Math.min(1.2, Math.max(0.12, this.volume * 1.25));
  }

  private hookFirstUserGesture(): void {
    if (this.gestureHooked || typeof window === 'undefined') return;
    const nav = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean; isActive?: boolean } })
      : null;
    if (nav?.userActivation?.hasBeenActive || nav?.userActivation?.isActive) return;

    this.gestureHooked = true;
    const onGesture = () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('touchstart', onGesture, true);
      this.gestureHooked = false;
      this.unlock();
    };
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('touchstart', onGesture, true);
  }

  public unlock(): void {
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

  public setMuted(mute: boolean): void {
    this.muted = Boolean(mute);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('dongdong_dungeon_bgm_muted', this.muted ? '1' : '0');
      } catch {
        // ignore
      }
    }
    if (!this.muted) {
      try {
        this.player.unlock();
        unlockInstanceAmbient();
      } catch {
        // Ignore autoplay lock errors
      }
    }
    this.player.setMuted(this.muted, 0.14);
    setInstanceAmbientMuted(this.muted);
    if (!this.muted && this.desiredBiome && !this.isRunning) {
      this.setTrack(this.desiredBiome, this.desiredMood);
    } else if (!this.muted && this.desiredBiome && this.isRunning) {
      startInstanceAmbient(resolveDungeonBiomeAmbient(this.desiredBiome), this.getAmbientScale());
    }
    this.emit();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return !this.muted;
  }

  public setVolume(vol: number): void {
    if (!Number.isFinite(vol)) return;
    this.volume = Math.max(0.05, Math.min(1, vol));
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('dongdong_dungeon_bgm_vol', String(this.volume));
      } catch {
        // ignore
      }
    }
    this.player.setVolume(this.volume, 0.08);
    syncInstanceAmbientVolume(this.getAmbientScale());
    this.emit();
  }

  public setTrack(biome: BiomeBackdropStyle, mood: BgmMood, crossfadeSec = 0.85): void {
    this.desiredBiome = biome;
    this.desiredMood = mood;

    const studioTrack = STUDIO_DUNGEON_TRACKS[biome]?.[mood];
    if (!studioTrack) return;

    const key = `${biome}_${mood}`;
    if (this.isRunning && this.currentBiome === biome && this.currentMood === mood) {
      return;
    }

    const safeCrossfade = Number.isFinite(crossfadeSec) ? Math.max(0.035, crossfadeSec) : 0.85;
    const customUrl = this.customTrackMap[key];
    const primaryUrl =
      customUrl || (EDITION.allowExternalAudio ? studioTrack.remoteUrl : studioTrack.fallbackLocalPath);
    const fallbackUrl =
      customUrl || EDITION.allowExternalAudio ? studioTrack.fallbackLocalPath : undefined;

    this.currentBiome = biome;
    this.currentMood = mood;
    this.usingOfflineFallback = !customUrl && !EDITION.allowExternalAudio;
    this.isRunning = true;

    this.hookFirstUserGesture();
    this.player.setVolume(this.volume, 0.08);
    this.player.setMuted(this.muted, 0.08);
    this.player.play(
      {
        id: customUrl ? `custom_${key}` : key,
        primaryUrl,
        fallbackUrl,
      },
      safeCrossfade
    );
    setInstanceAmbientMuted(this.muted);
    startInstanceAmbient(resolveDungeonBiomeAmbient(biome), this.getAmbientScale());
    this.emit();
  }

  public stop(fadeSec = 0.4): void {
    const safeFade = Number.isFinite(fadeSec) ? Math.max(0.035, fadeSec) : 0.4;
    this.isRunning = false;
    this.desiredBiome = null;
    this.usingOfflineFallback = false;
    this.player.stop(safeFade);
    stopInstanceAmbient(safeFade);
    this.emit();
  }
}

export const dungeonBgmEngine = new DungeonBgmEngine();
