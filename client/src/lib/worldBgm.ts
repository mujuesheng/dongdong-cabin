// ============================================================================
// 《东东的小屋》 Studio-Recorded World BGM Engine (CC BY 4.0 · Kevin MacLeod)
// ============================================================================
// • Plays 11 real, studio-recorded, loudness-normalized (-16 LUFS) bundled MP3
//   soundtracks (`./music/<zone>.mp3`) via dual-deck 0.85s crossfade engine
//   (`StudioAudioPlayer`), with automatic remote URL fallback.
// • Preserves the rich Web Audio cozy ambient soundscape mixer overlay
//   (窗外细雨 / 暖炉噼啪 / 溪风微浪 / 冬夜风铃) and gentle night-sky breeze bed.
// • Preserves 100% public API compatibility with Jukebox, CabinPage, Room,
//   Outdoor, Arcade, Seaside, Pomodoro & MusicBox consumers.
// ============================================================================

import { StudioAudioPlayer } from './studioAudioPlayer';
import {
  STUDIO_CABIN_THEME_TRACKS,
  STUDIO_MUSIC_ATTRIBUTION,
  STUDIO_WORLD_TRACKS,
  type StudioWorldTrackDef,
} from './studioMusicCatalog';
import type { FurnitureStyleId } from './world';
import { EDITION } from './editionConfig';
import {
  getActiveInstanceAmbient,
  setInstanceAmbientDucked,
  setInstanceAmbientExternalMuted,
  setInstanceAmbientMuted,
  setInstanceAmbientTownMutedOverride,
  syncInstanceAmbientVolume,
} from './instanceAmbientAudio';
import { dungeonBgmEngine } from './dungeonBgm';
import { lyingFlatBgm } from './lyingFlatBgm';

export type WorldBgmZone =
  | 'yard'
  | 'living'
  | 'loft'
  | 'sunroom'
  | 'arcade'
  | 'pond'
  | 'farm'
  | 'station'
  | 'seaside'
  | 'hotspring'
  | 'market';

export type WorldBgmSky = 'day' | 'sunset' | 'night';

export type TownAmbienceId = 'off' | 'rain' | 'fireplace' | 'breeze' | 'windchime';

export type JukeboxPlaybackMode = 'single' | 'sequence' | 'shuffle';

export const JUKEBOX_MODE_STORAGE_KEY = 'dongdong_jukebox_mode_v1';

export const TOWN_AMBIENCE_OPTIONS: readonly {
  id: TownAmbienceId;
  emoji: string;
  label: string;
  desc: string;
}[] = Object.freeze([
  {
    id: 'off',
    emoji: '◆',
    label: '关闭',
    desc: '仅播放工作室原声，不叠加环境白噪音',
  },
  {
    id: 'rain',
    emoji: '◆',
    label: '窗外细雨',
    desc: '柔润粉红噪声绵绵细雨，伴随屋檐微滴答',
  },
  {
    id: 'fireplace',
    emoji: '◆',
    label: '暖炉噼啪',
    desc: '低通温暖壁炉底鸣与随机木柴轻脆噼啪',
  },
  {
    id: 'breeze',
    emoji: '◆',
    label: '溪风微浪',
    desc: '慢速 LFO 呼吸感带通滤波，溪畔清风拂浪',
  },
  {
    id: 'windchime',
    emoji: '◆',
    label: '冬夜风铃',
    desc: '轻柔冬夜空气微风与零星五声晶莹风铃',
  },
]);

export interface WorldBgmCatalogItem {
  readonly id: WorldBgmZone;
  readonly zoneLabel: string;
  readonly title: string;
  readonly instruments: string;
  readonly moodDesc: string;
  readonly bpm: number;
  readonly durationSec?: number;
  readonly sourceTitle?: string;
  readonly composer?: string;
  readonly license?: string;
}

export interface WorldBgmStatus {
  zone: WorldBgmZone | null;
  lockedZone: WorldBgmZone | null;
  sky: WorldBgmSky;
  title: string;
  instruments: string;
  skyLabel: string;
  bpm?: number;
  durationSec?: number;
  muted: boolean;
  paused: boolean;
  externalMuted?: boolean;
  externalMuteSources?: string[];
  volume: number;
  playing: boolean;
  ducked?: boolean;
  ambience: TownAmbienceId;
  ambienceVolume: number;
  playbackMode: JukeboxPlaybackMode;
  attribution?: string;
}

const AUDIO_PREFS_KEY = 'dongdong_audio_prefs_v1';
const LEGACY_STORAGE_KEY = 'dongdong_world_bgm_v1';
const LEGACY_BGM_STATE_EVENT = 'dongdong:legacy-bgm-state';
const WORLD_BGM_PREFS_EVENT = 'dongdong:world-bgm-prefs';
const SUB_BGM_PREFS_EVENT = 'dongdong:sub-bgm-prefs';
const RELOAD_AUDIO_PREFS_EVENT = 'furrytown:reload-audio-prefs';
const CROSSFADE_SEC = 0.85;
const DEFAULT_VOLUME = 0.75;
const DEFAULT_AMBIENCE: TownAmbienceId = 'off';
const DEFAULT_AMBIENCE_VOLUME = 0.45;
const AMBIENCE_GAIN_CEILING = 0.48;
const DUCK_GAIN_SCALE = 0.45;
const DUCK_DOWN_RAMP_SEC = 0.28;
const DUCK_UP_RAMP_SEC = 0.42;

const INSTANCE_AMBIENT_OWNED_MUTE_SOURCES: ReadonlySet<string> = new Set([
  'cloud_observatory',
  'amber_museum',
  'midnight_cinema',
  'honey_mill',
]);

const VALID_PLAYBACK_MODES: readonly JukeboxPlaybackMode[] = [
  'single',
  'sequence',
  'shuffle',
];

function isValidPlaybackMode(value: unknown): value is JukeboxPlaybackMode {
  return (
    typeof value === 'string' &&
    (VALID_PLAYBACK_MODES as readonly string[]).includes(value)
  );
}

const VALID_AMBIENCE_IDS: readonly TownAmbienceId[] = [
  'off',
  'rain',
  'fireplace',
  'breeze',
  'windchime',
];

function isValidAmbienceId(value: unknown): value is TownAmbienceId {
  return typeof value === 'string' && (VALID_AMBIENCE_IDS as readonly string[]).includes(value);
}

const VALID_BGM_ZONES: readonly WorldBgmZone[] = [
  'yard',
  'living',
  'loft',
  'sunroom',
  'arcade',
  'pond',
  'farm',
  'station',
  'seaside',
  'hotspring',
  'market',
];

function isValidBgmZone(value: unknown): value is WorldBgmZone {
  return typeof value === 'string' && (VALID_BGM_ZONES as readonly string[]).includes(value);
}

function isValidBgmSky(value: unknown): value is WorldBgmSky {
  return value === 'day' || value === 'sunset' || value === 'night';
}

const SKY_LABELS: Record<WorldBgmSky, string> = {
  day: '晴朗白昼',
  sunset: '暖阳黄昏',
  night: '静谧星夜',
};

const SKY_VOLUME_SCALE: Record<WorldBgmSky, number> = {
  day: 1.0,
  sunset: 0.94,
  night: 0.86,
};

function toCatalogItem(zone: WorldBgmZone): WorldBgmCatalogItem {
  const tr: StudioWorldTrackDef = STUDIO_WORLD_TRACKS[zone];
  return Object.freeze({
    id: zone,
    zoneLabel: tr.zoneLabel,
    title: tr.title,
    instruments: tr.instruments,
    moodDesc: tr.moodDesc,
    bpm: tr.bpm,
    durationSec: tr.durationSec,
    sourceTitle: tr.sourceTitle,
    composer: tr.composer,
    license: tr.license,
  });
}

export const WORLD_BGM_CATALOG: readonly WorldBgmCatalogItem[] = Object.freeze(
  VALID_BGM_ZONES.map(toCatalogItem)
);

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

interface ActiveAmbienceRig {
  preset: Exclude<TownAmbienceId, 'off'>;
  rigGain: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  timers: number[];
  pauseTimers: () => void;
  resumeTimers: () => void;
  disposed: boolean;
}

class WorldBgmEngine {
  // Real Studio MP3 Dual-Deck Crossfade Player
  private player: StudioAudioPlayer;
  private playerDisposed = false;

  // Web Audio Ambience Soundscape Bus (Rain / Fireplace / Breeze / Windchime + Night Bed)
  private ctx: AudioContext | null = null;
  private ambienceGain: GainNode | null = null;
  private nightMasterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserBins: Uint8Array<ArrayBuffer> | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private nightBedSource: AudioBufferSourceNode | null = null;
  private nightBedLfo: OscillatorNode | null = null;
  private nightBedGain: GainNode | null = null;
  private nightBedNodes: AudioNode[] = [];
  private nightBedStopTimer: number | null = null;
  private pauseSuspendTimer: number | null = null;

  private activeAmbienceRig: ActiveAmbienceRig | null = null;
  private ambience: TownAmbienceId = DEFAULT_AMBIENCE;
  private ambienceVolume = DEFAULT_AMBIENCE_VOLUME;

  private currentZone: WorldBgmZone | null = null;
  private mapZone: WorldBgmZone | null = null;
  private lockedZone: WorldBgmZone | null = null;
  private cabinDecorTheme: FurnitureStyleId | null = null;
  private currentSky: WorldBgmSky = 'day';
  private muted = false;
  private paused = false;
  private externalMuteSources = new Set<string>();
  private duckSources = new Set<string>();
  private legacyBgmActive = false;
  private legacyBgmCleanup: (() => void) | null = null;
  private subBgmPrefsCleanup: (() => void) | null = null;
  private reloadAudioPrefsCleanup: (() => void) | null = null;
  private visibilityCleanup: (() => void) | null = null;
  private ctxStateChangeCleanup: (() => void) | null = null;
  private syncingSubEngines = false;
  private ambienceSuspendedByVisibility = false;
  private ducked = false;
  private duckedInstanceAmbient = false;
  private volume = DEFAULT_VOLUME;
  private isPlaying = false;
  private gestureHooked = false;
  private gestureCleanup: (() => void) | null = null;
  private pendingCleanupTimers = new Map<number, () => void>();
  private playbackMode: JukeboxPlaybackMode = 'single';
  private trackHistory: WorldBgmZone[] = [];
  private autoAdvanceTimer: number | null = null;
  private lastObservedTime = 0;
  private lastObservedTrackId: string | null = null;
  private autoAdvanceCooldownUntil = 0;
  private listeners = new Set<(status: WorldBgmStatus) => void>();

  constructor() {
    const { loadedLegacyMuted, loadedBgmVolume } = this.loadPersistence();
    this.player = this.createStudioPlayer();
    this.bindGlobalListeners();
    if (loadedLegacyMuted) {
      this.syncSubBgmEngines({
        muted: this.muted,
        ...(loadedBgmVolume ? { volume: this.volume } : {}),
      });
    }
  }

  private createStudioPlayer(): StudioAudioPlayer {
    return new StudioAudioPlayer({
      volume: this.getEffectivePlayerVolume(),
      volumeCeiling: 0.78,
      muted: this.isEffectivelyMuted(),
      callbacks: {
        onPlaybackChange: () => {
          this.emit();
        },
      },
    });
  }

  private bindGlobalListeners(): void {
    this.bindLegacyBgmSync();
    this.bindSubBgmPrefsSync();
    this.bindReloadAudioPrefsSync();
    this.bindVisibilityListener();
  }

  private ensureActiveResources(): void {
    this.bindGlobalListeners();
    if (this.playerDisposed) {
      this.player = this.createStudioPlayer();
      this.playerDisposed = false;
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

  public reloadPersistence(): void {
    this.muted = false;
    this.volume = DEFAULT_VOLUME;
    this.lockedZone = null;
    this.ambience = DEFAULT_AMBIENCE;
    this.ambienceVolume = DEFAULT_AMBIENCE_VOLUME;
    this.playbackMode = 'single';
    const { loadedLegacyMuted, loadedBgmVolume } = this.loadPersistence();
    if (!this.playerDisposed) {
      try {
        this.player.setVolume(this.getEffectivePlayerVolume(), 0.08);
        this.player.setMuted(this.isEffectivelyMuted(), 0.14);
      } catch {
        // Guard HTML5 audio errors
      }
    }
    try {
      setInstanceAmbientExternalMuted(this.shouldExternallyMuteInstanceAmbient());
      setInstanceAmbientTownMutedOverride(this.paused || this.legacyBgmActive);
      const activeAmbient = getActiveInstanceAmbient();
      const isTownAmbient = Boolean(activeAmbient && activeAmbient.startsWith('town_'));
      if (isTownAmbient) {
        syncInstanceAmbientVolume(Math.max(0, Math.min(1, this.ambienceVolume * 0.72)));
      }
      setInstanceAmbientMuted(this.muted);
    } catch {
      // Guard external ambient volume/mute sync
    }
    if (loadedLegacyMuted) {
      this.syncSubBgmEngines({
        muted: this.muted,
        ...(loadedBgmVolume ? { volume: this.volume } : {}),
      });
    }
    this.applyNightGain(0.08);
    this.applyAmbienceGain(0.08);
    if (this.isPlaying) {
      const desiredZone = this.lockedZone ?? this.mapZone;
      if (desiredZone && desiredZone !== this.currentZone) {
        this.playEffectiveZone(desiredZone);
        this.dispatchBgmPrefsSync();
        return;
      }
    }
    if (this.hasAudibleWebAudioBed()) {
      this.clearPauseSuspendTimer();
      this.ensureAmbienceAudio();
      if (this.ctx && this.isAmbienceContextResumable()) {
        this.safeResumeAmbienceContext(() => {
          this.syncNightAmbience(0.14);
          this.syncAmbienceLayer(0.14);
        });
      }
    } else {
      this.scheduleIdleAmbienceSuspend(0.14);
    }
    this.syncNightAmbience(0.14);
    this.syncAmbienceLayer(0.14);
    this.syncAutoAdvanceTimer();
    this.dispatchBgmPrefsSync();
    this.emit();
  }

  private bindSubBgmPrefsSync(): void {
    if (typeof window === 'undefined' || this.subBgmPrefsCleanup) return;
    const onSubBgmPrefs = (e: Event) => {
      if (this.syncingSubEngines) return;
      const detail = (
        e as CustomEvent<{
          source?: 'dungeon' | 'lyingFlat';
          muted?: unknown;
          volume?: unknown;
        }>
      ).detail;
      if (!detail || typeof detail !== 'object') return;
      const patch: { muted?: boolean; volume?: number } = {};
      if (typeof detail.muted === 'boolean') patch.muted = detail.muted;
      if (typeof detail.volume === 'number' && Number.isFinite(detail.volume)) {
        patch.volume = clamp(detail.volume, 0, 1);
      }
      if (patch.muted === undefined && patch.volume === undefined) return;
      this.syncExternalBgmPrefs(patch, detail.source);
    };
    window.addEventListener(SUB_BGM_PREFS_EVENT, onSubBgmPrefs);
    this.subBgmPrefsCleanup = () => {
      window.removeEventListener(SUB_BGM_PREFS_EVENT, onSubBgmPrefs);
    };
  }

  private suspendAmbienceForHiddenTab(): void {
    if (
      typeof document === 'undefined' ||
      !document.hidden ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const ctx = this.ctx;
    this.ambienceSuspendedByVisibility = true;
    try {
      const res = ctx.suspend();
      if (res && typeof res.then === 'function') {
        res
          .then(() => {
            if (
              typeof document !== 'undefined' &&
              !document.hidden &&
              this.ctx === ctx &&
              this.isAmbienceContextResumable()
            ) {
              this.ambienceSuspendedByVisibility = false;
              if (this.hasAudibleWebAudioBed()) {
                this.clearPauseSuspendTimer();
                this.safeResumeAmbienceContext(() => {
                  this.syncNightAmbience(0.18);
                  this.syncAmbienceLayer(0.18);
                  this.activeAmbienceRig?.resumeTimers();
                });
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
        this.clearAutoAdvanceTimer();
        this.activeAmbienceRig?.pauseTimers();
        this.suspendAmbienceForHiddenTab();
        return;
      }
      this.syncAutoAdvanceTimer();
      if (!this.ambienceSuspendedByVisibility) {
        if (this.hasAudibleWebAudioBed() && this.ctx && this.ctx.state === 'running') {
          this.syncNightAmbience(0.18);
          this.syncAmbienceLayer(0.18);
          this.activeAmbienceRig?.resumeTimers();
        }
        return;
      }
      this.ambienceSuspendedByVisibility = false;
      if (this.hasAudibleWebAudioBed() && this.isAmbienceContextResumable()) {
        this.clearPauseSuspendTimer();
        this.safeResumeAmbienceContext(() => {
          this.syncNightAmbience(0.18);
          this.syncAmbienceLayer(0.18);
          this.activeAmbienceRig?.resumeTimers();
        });
      } else if (this.hasAudibleWebAudioBed() && this.ctx && this.ctx.state === 'running') {
        this.syncNightAmbience(0.18);
        this.syncAmbienceLayer(0.18);
        this.activeAmbienceRig?.resumeTimers();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  private isAmbienceContextResumable(): boolean {
    const state = this.ctx?.state as string | undefined;
    return state === 'suspended' || state === 'interrupted';
  }

  private syncSubBgmEngines(
    patch: { muted?: boolean; volume?: number },
    excludeSource?: 'dungeon' | 'lyingFlat'
  ): void {
    if (this.syncingSubEngines) return;
    this.syncingSubEngines = true;
    try {
      if (excludeSource !== 'dungeon') {
        try {
          if (
            patch.volume !== undefined &&
            Math.abs(dungeonBgmEngine.getStatus().volume - patch.volume) > 0.001
          ) {
            dungeonBgmEngine.setVolume(patch.volume, true);
          }
          if (patch.muted !== undefined && dungeonBgmEngine.getStatus().muted !== patch.muted) {
            dungeonBgmEngine.setMuted(patch.muted, true);
          }
        } catch {
          // Guard dungeon BGM sync errors
        }
      }
      if (excludeSource !== 'lyingFlat') {
        try {
          if (
            patch.volume !== undefined &&
            Math.abs(lyingFlatBgm.getStatus().volume - patch.volume) > 0.001
          ) {
            lyingFlatBgm.setVolume(patch.volume, true);
          }
          if (patch.muted !== undefined && lyingFlatBgm.getStatus().muted !== patch.muted) {
            lyingFlatBgm.setMuted(patch.muted, true);
          }
        } catch {
          // Guard dorm BGM sync errors
        }
      }
    } finally {
      this.syncingSubEngines = false;
    }
  }

  public syncExternalBgmPrefs(
    patch: { muted?: boolean; volume?: number },
    source?: 'dungeon' | 'lyingFlat'
  ): void {
    if (this.syncingSubEngines) return;
    let changed = false;
    if (patch.muted !== undefined && this.muted !== patch.muted) {
      this.muted = patch.muted;
      changed = true;
    }
    if (patch.volume !== undefined && Number.isFinite(patch.volume)) {
      const clampedVol = clamp(patch.volume, 0, 1);
      if (Math.abs(this.volume - clampedVol) > 0.0005) {
        this.volume = clampedVol;
        changed = true;
      }
    }
    this.savePersistence();
    this.dispatchBgmPrefsSync();
    if (patch.volume !== undefined) {
      try {
        this.player.setVolume(this.getEffectivePlayerVolume(), 0.08);
      } catch {
        // Guard HTML5 audio volume errors
      }
      this.applyNightGain(0.08);
      if (this.hasAudibleWebAudioBed()) {
        this.clearPauseSuspendTimer();
        this.ensureAmbienceAudio();
        if (this.isAmbienceContextResumable()) {
          this.safeResumeAmbienceContext(() => {
            this.syncNightAmbience(0.08);
            this.syncAmbienceLayer(0.08);
          });
        }
      } else {
        this.scheduleIdleAmbienceSuspend(0.08);
      }
      this.syncNightAmbience(0.08);
    }
    if (patch.muted !== undefined) {
      this.applyEffectiveMuteState(0.14, true);
    } else if (changed) {
      this.syncAutoAdvanceTimer();
      this.emit();
    }
    this.syncSubBgmEngines(patch, source);
  }

  private bindLegacyBgmSync(): void {
    if (typeof window === 'undefined' || this.legacyBgmCleanup) return;
    const onLegacyBgmState = (e: Event) => {
      const detail = (e as CustomEvent<{ playing?: unknown }>).detail;
      const next = Boolean(detail?.playing);
      if (this.legacyBgmActive === next) return;
      this.legacyBgmActive = next;
      this.applyEffectiveMuteState(0.14);
    };
    window.addEventListener(LEGACY_BGM_STATE_EVENT, onLegacyBgmState);
    this.legacyBgmCleanup = () => {
      window.removeEventListener(LEGACY_BGM_STATE_EVENT, onLegacyBgmState);
    };
  }

  private dispatchBgmPrefsSync(): void {
    if (typeof window === 'undefined') return;
    try {
      window.dispatchEvent(
        new CustomEvent<{ muted: boolean; volume: number; externalMuted: boolean }>(
          WORLD_BGM_PREFS_EVENT,
          {
            detail: {
              muted: this.muted,
              volume: this.volume,
              externalMuted: this.externalMuteSources.size > 0,
            },
          }
        )
      );
    } catch {
      // Ignore environments without CustomEvent/dispatchEvent
    }
  }

  private getDuckScale(): number {
    return this.ducked ? DUCK_GAIN_SCALE : 1.0;
  }

  private isEffectivelyMuted(): boolean {
    return this.muted || this.externalMuteSources.size > 0 || this.legacyBgmActive;
  }

  private shouldExternallyMuteInstanceAmbient(): boolean {
    for (const src of this.externalMuteSources) {
      if (!INSTANCE_AMBIENT_OWNED_MUTE_SOURCES.has(src)) {
        return true;
      }
    }
    return false;
  }

  private hasAudibleWebAudioBed(): boolean {
    return (
      this.isPlaying &&
      !this.paused &&
      !this.isEffectivelyMuted() &&
      ((this.ambience !== 'off' && this.ambienceVolume > 0.001) ||
        (this.currentSky === 'night' && this.volume > 0.001))
    );
  }

  public hasExternalMuteOtherThan(source: string, ...extraIgnored: string[]): boolean {
    for (const s of this.externalMuteSources) {
      if (s !== source && !extraIgnored.includes(s)) return true;
    }
    return false;
  }

  private getEffectivePlayerVolume(): number {
    const skyScale = Object.prototype.hasOwnProperty.call(SKY_VOLUME_SCALE, this.currentSky)
      ? SKY_VOLUME_SCALE[this.currentSky]
      : 1.0;
    return clamp(this.volume * skyScale * this.getDuckScale(), 0, 1);
  }

  private getSafeStorage(): Storage | null {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage ?? null;
    } catch {
      return null;
    }
  }

  private clearGestureHook(): void {
    if (this.gestureCleanup) {
      try {
        this.gestureCleanup();
      } catch {
        // Ignore listener removal errors
      }
      this.gestureCleanup = null;
    }
    this.gestureHooked = false;
  }

  private flushPendingCleanupTimers(): void {
    const entries = Array.from(this.pendingCleanupTimers.entries());
    this.pendingCleanupTimers.clear();
    for (const [id, cleanup] of entries) {
      if (typeof window !== 'undefined') {
        window.clearTimeout(id);
      }
      try {
        cleanup();
      } catch {
        // Ignore teardown cleanup errors
      }
    }
  }

  // --------------------------------------------------------------------------
  // Persistence (`dongdong_audio_prefs_v1`, with legacy fallback)
  // --------------------------------------------------------------------------

  private loadPersistence(): { loadedLegacyMuted: boolean; loadedBgmVolume: boolean } {
    const storage = this.getSafeStorage();
    if (!storage) return { loadedLegacyMuted: false, loadedBgmVolume: false };
    try {
      const modeRaw = storage.getItem(JUKEBOX_MODE_STORAGE_KEY);
      if (modeRaw) {
        const trimmed = modeRaw.trim();
        if (isValidPlaybackMode(trimmed)) {
          this.playbackMode = trimmed;
        } else {
          try {
            const parsedMode = JSON.parse(trimmed);
            if (isValidPlaybackMode(parsedMode)) {
              this.playbackMode = parsedMode;
            }
          } catch {
            // Ignore malformed mode storage
          }
        }
      }
    } catch {
      // Ignore restricted storage
    }

    let loadedBgmVolume = false;
    let loadedMuted = false;
    try {
      const raw = storage.getItem(AUDIO_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const prefs = parsed as {
            bgmVolume?: unknown;
            bgmMuted?: unknown;
            lockedZone?: unknown;
            ambience?: unknown;
            ambienceVolume?: unknown;
          };
          if (typeof prefs.bgmMuted === 'boolean') {
            this.muted = prefs.bgmMuted;
            loadedMuted = true;
          }
          if (typeof prefs.bgmVolume === 'number' && Number.isFinite(prefs.bgmVolume)) {
            this.volume = clamp(prefs.bgmVolume, 0, 1);
            loadedBgmVolume = true;
          }
          if (prefs.lockedZone === null) {
            this.lockedZone = null;
          } else if (isValidBgmZone(prefs.lockedZone)) {
            this.lockedZone = prefs.lockedZone;
          }
          if (isValidAmbienceId(prefs.ambience)) {
            this.ambience = prefs.ambience;
          }
          if (
            typeof prefs.ambienceVolume === 'number' &&
            Number.isFinite(prefs.ambienceVolume)
          ) {
            this.ambienceVolume = clamp(prefs.ambienceVolume, 0, 1);
          }
        }
      }
    } catch {
      // Ignore restricted or malformed primary audio prefs storage
    }

    if (loadedMuted) {
      return { loadedLegacyMuted: false, loadedBgmVolume };
    }

    try {
      const legacyRaw = storage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw) as unknown;
        if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
          const legacyObj = legacy as { muted?: unknown };
          if (typeof legacyObj.muted === 'boolean') {
            this.muted = legacyObj.muted;
            return { loadedLegacyMuted: true, loadedBgmVolume };
          }
        }
      }
    } catch {
      // Ignore restricted or malformed legacy storage
    }
    return { loadedLegacyMuted: false, loadedBgmVolume };
  }

  private savePersistence(): void {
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
          bgmMuted: this.muted,
          bgmVolume: Number(this.volume.toFixed(3)),
          lockedZone: this.lockedZone,
          ambience: this.ambience,
          ambienceVolume: Number(this.ambienceVolume.toFixed(3)),
        })
      );
    } catch {
      // Ignore restricted storage
    }
  }

  private savePlaybackModePersistence(): void {
    const storage = this.getSafeStorage();
    if (!storage) return;
    try {
      storage.setItem(JUKEBOX_MODE_STORAGE_KEY, this.playbackMode);
    } catch {
      // Ignore restricted storage
    }
  }

  // --------------------------------------------------------------------------
  // Subscription & Status
  // --------------------------------------------------------------------------

  public subscribe(cb: (status: WorldBgmStatus) => void): () => void {
    this.ensureActiveResources();
    this.listeners.add(cb);
    cb(this.getStatus());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(): void {
    const status = this.getStatus();
    for (const cb of this.listeners) {
      try {
        cb(status);
      } catch {
        // Guard listener errors
      }
    }
  }

  private resolveActiveTrack(zone: WorldBgmZone): {
    track: StudioWorldTrackDef;
    playerTrackId: string;
  } {
    if (
      zone === 'living' &&
      this.lockedZone === null &&
      this.cabinDecorTheme !== null &&
      this.cabinDecorTheme !== 'stardew'
    ) {
      const themeTrack = STUDIO_CABIN_THEME_TRACKS[this.cabinDecorTheme];
      if (themeTrack) {
        return {
          track: themeTrack,
          playerTrackId: `cabin-theme-${this.cabinDecorTheme}`,
        };
      }
    }
    return {
      track: STUDIO_WORLD_TRACKS[zone],
      playerTrackId: zone,
    };
  }

  public getStatus(): WorldBgmStatus {
    const active = this.currentZone ? this.resolveActiveTrack(this.currentZone) : null;
    const track = active?.track ?? null;
    return {
      zone: this.currentZone,
      lockedZone: this.lockedZone,
      sky: this.currentSky,
      title: track?.title ?? '静候入园',
      instruments: track?.instruments ?? '工作室原声 (CC BY 4.0)',
      skyLabel: Object.prototype.hasOwnProperty.call(SKY_LABELS, this.currentSky)
        ? SKY_LABELS[this.currentSky]
        : SKY_LABELS.day,
      bpm: track?.bpm,
      durationSec: track?.durationSec,
      muted: this.muted,
      paused: this.paused,
      externalMuted: this.externalMuteSources.size > 0,
      externalMuteSources: Array.from(this.externalMuteSources),
      volume: this.volume,
      playing:
        this.isPlaying &&
        !this.paused &&
        !this.isEffectivelyMuted() &&
        this.volume > 0.001 &&
        this.currentZone !== null,
      ducked: this.ducked,
      ambience: this.ambience,
      ambienceVolume: this.ambienceVolume,
      playbackMode: this.playbackMode,
      attribution: STUDIO_MUSIC_ATTRIBUTION,
    };
  }

  public getPlaybackMode(): JukeboxPlaybackMode {
    return this.playbackMode;
  }

  public setPlaybackMode(mode: JukeboxPlaybackMode): void {
    if (!isValidPlaybackMode(mode) || this.playbackMode === mode) return;
    this.playbackMode = mode;
    this.savePlaybackModePersistence();
    this.syncAutoAdvanceTimer();
    this.emit();
  }

  public getPlaybackProgress(): { currentTime: number; duration: number } {
    if (!this.currentZone) {
      return { currentTime: 0, duration: 0 };
    }
    const { track } = this.resolveActiveTrack(this.currentZone);
    let rawTime = 0;
    let rawDur = 0;
    try {
      rawTime = this.player.getCurrentTime();
      rawDur = this.player.getDuration();
    } catch {
      // Guard HTMLAudioElement access errors
    }
    const duration =
      Number.isFinite(rawDur) && rawDur > 0
        ? rawDur
        : Number.isFinite(track.durationSec) && track.durationSec > 0
          ? track.durationSec
          : 0;
    const currentTime =
      Number.isFinite(rawTime) && rawTime >= 0
        ? duration > 0
          ? Math.min(rawTime, duration)
          : rawTime
        : 0;
    return { currentTime, duration };
  }

  public getVolume(): number {
    return this.volume;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public isDucked(): boolean {
    return this.duckSources.size > 0;
  }

  public setDucked(ducked: boolean, rampSec = 0.25, source = 'default'): void {
    const key = source || 'default';
    const next = Boolean(ducked);
    const prevDucked = this.duckSources.size > 0;
    if (next) {
      this.duckSources.add(key);
    } else {
      this.duckSources.delete(key);
    }
    const isNowDucked = this.duckSources.size > 0;
    this.ducked = isNowDucked;
    if (prevDucked === isNowDucked) return;

    const ramp =
      typeof rampSec === 'number' && Number.isFinite(rampSec) && rampSec > 0
        ? Math.max(0.04, rampSec)
        : isNowDucked
          ? DUCK_DOWN_RAMP_SEC
          : DUCK_UP_RAMP_SEC;
    try {
      this.player.setVolume(this.getEffectivePlayerVolume(), ramp);
    } catch {
      // Guard HTML5 audio volume errors
    }
    try {
      if (isNowDucked) {
        const activeAmbient = getActiveInstanceAmbient();
        if (activeAmbient && activeAmbient.startsWith('town_')) {
          setInstanceAmbientDucked(true);
          this.duckedInstanceAmbient = true;
        }
      } else if (this.duckedInstanceAmbient) {
        this.duckedInstanceAmbient = false;
        setInstanceAmbientDucked(false);
      }
    } catch {
      // Guard external ambient duck sync
    }
    this.applyNightGain(ramp);
    this.applyAmbienceGain(ramp);
    this.emit();
  }

  public getLockedZone(): WorldBgmZone | null {
    return this.lockedZone;
  }

  public getAmbience(): TownAmbienceId {
    return this.ambience;
  }

  public getAmbienceVolume(): number {
    return this.ambienceVolume;
  }

  /** Returns normalized [0..1] energy bars for live Jukebox vinyl visualization. */
  public getVisualizerBars(barCount = 16): number[] {
    const count = Number.isFinite(barCount)
      ? Math.max(0, Math.min(128, Math.floor(barCount)))
      : 16;
    const out = new Array<number>(count).fill(0);
    if (
      count === 0 ||
      !this.isPlaying ||
      this.paused ||
      this.isEffectivelyMuted() ||
      this.volume <= 0.001 ||
      !this.currentZone
    ) {
      return out;
    }

    const { track } = this.resolveActiveTrack(this.currentZone);
    const t = this.player.getCurrentTime() || performance.now() * 0.001;
    const beatPhase = (t * track.bpm) / 60;
    const volScale = 0.42 + this.volume * this.getDuckScale() * 0.58;

    let ambienceEnergy = 0;
    if (this.analyser && this.analyserBins && this.ctx?.state === 'running') {
      try {
        this.analyser.getByteFrequencyData(this.analyserBins);
        for (let i = 0; i < Math.min(16, this.analyserBins.length); i++) {
          ambienceEnergy += this.analyserBins[i] / 255;
        }
        ambienceEnergy = Math.min(0.28, (ambienceEnergy / 16) * 0.5);
      } catch {
        ambienceEnergy = 0;
      }
    }

    for (let i = 0; i < count; i++) {
      const pos = i / Math.max(1, count - 1);
      const arch = 1 - Math.abs(pos - 0.42) * 0.62;
      const pulse =
        0.46 +
        0.24 * Math.sin(beatPhase * Math.PI * 2 + i * 0.62) +
        0.16 * Math.cos(beatPhase * Math.PI * 3.0 - i * 0.95) +
        0.10 * Math.sin(t * 2.7 + i * 1.37);
      out[i] = clamp(pulse * arch * volScale + ambienceEnergy, 0.04, 1);
    }
    return out;
  }

  // --------------------------------------------------------------------------
  // Web Audio Ambience Context Initialization & Autoplay-Safe `.unlock()`
  // --------------------------------------------------------------------------

  private detachAmbienceContextStateListener(): void {
    if (this.ctxStateChangeCleanup) {
      try {
        this.ctxStateChangeCleanup();
      } catch {
        // Ignore listener cleanup errors
      }
      this.ctxStateChangeCleanup = null;
    }
  }

  private attachAmbienceContextStateListener(ctx: AudioContext): void {
    this.detachAmbienceContextStateListener();
    if (typeof ctx.addEventListener !== 'function') return;
    const onStateChange = () => {
      if (this.ctx !== ctx) return;
      if (ctx.state === 'running' && !(typeof document !== 'undefined' && document.hidden)) {
        this.activeAmbienceRig?.resumeTimers();
      }
    };
    try {
      ctx.addEventListener('statechange', onStateChange);
      this.ctxStateChangeCleanup = () => {
        try {
          ctx.removeEventListener('statechange', onStateChange);
        } catch {
          // Ignore listener removal errors
        }
      };
    } catch {
      // Ignore environments without EventTarget support on AudioContext
    }
  }

  private resetAmbienceContextRefs(): void {
    this.detachAmbienceContextStateListener();
    this.ctx = null;
    this.ambienceGain = null;
    this.nightMasterGain = null;
    this.compressor = null;
    this.analyser = null;
    this.analyserBins = null;
    this.whiteNoiseBuffer = null;
    this.pinkNoiseBuffer = null;
  }

  private ensureAmbienceAudio(): boolean {
    if (typeof window === 'undefined') return false;
    if (this.ctx && this.ctx.state === 'closed') {
      this.stopNightAmbience(0, true);
      this.stopAmbienceLayer(0, true);
      this.flushPendingCleanupTimers();
      if (this.nightBedStopTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(this.nightBedStopTimer);
        this.nightBedStopTimer = null;
      }
      this.resetAmbienceContextRefs();
    }
    if (this.ctx) {
      this.suspendAmbienceForHiddenTab();
      return true;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    let ctx: AudioContext;
    try {
      ctx = new AudioCtx();
    } catch {
      return false;
    }

    try {
      const now = ctx.currentTime;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-17, now);
      comp.knee.setValueAtTime(20, now);
      comp.ratio.setValueAtTime(3.0, now);
      comp.attack.setValueAtTime(0.012, now);
      comp.release.setValueAtTime(0.22, now);

      const nightMaster = ctx.createGain();
      nightMaster.gain.setValueAtTime(this.getEffectiveNightGain(), now);

      const ambienceGain = ctx.createGain();
      ambienceGain.gain.setValueAtTime(this.getEffectiveAmbienceGain(), now);

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.76;
      const analyserBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

      nightMaster.connect(comp);
      ambienceGain.connect(comp);
      comp.connect(analyser);
      comp.connect(ctx.destination);

      const whiteNoiseBuffer = this.createWhiteNoiseBuffer(ctx, 2.0);
      const pinkNoiseBuffer = this.createPinkNoiseBuffer(ctx, 4.0);

      this.ctx = ctx;
      this.compressor = comp;
      this.nightMasterGain = nightMaster;
      this.ambienceGain = ambienceGain;
      this.analyser = analyser;
      this.analyserBins = analyserBins;
      this.whiteNoiseBuffer = whiteNoiseBuffer;
      this.pinkNoiseBuffer = pinkNoiseBuffer;
      this.attachAmbienceContextStateListener(ctx);
      this.suspendAmbienceForHiddenTab();
      return true;
    } catch {
      this.resetAmbienceContextRefs();
      try {
        void ctx.close().catch(() => {});
      } catch {
        // Ignore close errors
      }
      return false;
    }
  }

  private safeResumeAmbienceContext(onRunning?: () => void): void {
    if (typeof document !== 'undefined' && document.hidden) {
      this.ambienceSuspendedByVisibility = true;
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    if (ctx.state === 'running') {
      onRunning?.();
      return;
    }
    if (this.isAmbienceContextResumable()) {
      this.hookFirstUserGesture();
      try {
        const promise = ctx.resume();
        if (promise && typeof promise.then === 'function') {
          promise
            .then(() => {
              if (typeof document !== 'undefined' && document.hidden) {
                this.ambienceSuspendedByVisibility = true;
                if (this.ctx === ctx && ctx.state === 'running') {
                  try {
                    ctx.suspend().catch(() => {});
                  } catch {
                    // ignore suspend races
                  }
                }
                return;
              }
              if (this.ctx === ctx && ctx.state === 'running') {
                onRunning?.();
              }
            })
            .catch(() => {
              this.hookFirstUserGesture();
            });
        } else if (
          !(typeof document !== 'undefined' && document.hidden) &&
          (ctx.state as AudioContextState) === 'running'
        ) {
          onRunning?.();
        }
      } catch {
        this.hookFirstUserGesture();
      }
    }
  }

  private smoothGainTo(param: AudioParam, target: number, rampSec: number): void {
    if (!this.ctx || this.ctx.state === 'closed' || !Number.isFinite(target)) return;
    const now = this.ctx.currentTime;
    const safeTarget = clamp(target, 0.0001, 2.0);
    const dur = Math.max(0.02, Number.isFinite(rampSec) ? rampSec : 0.08);
    const tc = Math.max(0.006, dur / 3);
    try {
      const current = Number.isFinite(param.value)
        ? clamp(param.value, 0.0001, 2.0)
        : safeTarget;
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

  private rampGainLinearTo(param: AudioParam, target: number, rampSec: number): void {
    if (!this.ctx || this.ctx.state === 'closed' || !Number.isFinite(target)) return;
    const now = this.ctx.currentTime;
    const safeTarget = clamp(target, 0.0001, 2.0);
    const dur = Math.max(0.025, Number.isFinite(rampSec) ? rampSec : 0.12);
    try {
      const current = Number.isFinite(param.value)
        ? clamp(param.value, 0.0001, 2.0)
        : safeTarget;
      const holdable = param as AudioParam & { cancelAndHoldAtTime?: (cancelTime: number) => AudioParam };
      if (typeof holdable.cancelAndHoldAtTime === 'function') {
        holdable.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(current, now);
      }
      param.linearRampToValueAtTime(safeTarget, now + dur);
    } catch {
      try {
        param.setTargetAtTime(safeTarget, now, Math.max(0.008, dur / 3));
      } catch {
        // Ignore closed/locked AudioParam races
      }
    }
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1024, Math.floor(ctx.sampleRate * seconds));
    const fadeSamples = Math.min(Math.floor(length * 0.1), Math.floor(ctx.sampleRate * 0.12));
    const total = length + fadeSamples;
    const raw = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      raw[i] = Math.random() * 2 - 1;
    }
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = raw[i];
    }
    // Equal-power wrap crossfade so looping noise never clicks at the loop seam
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      data[i] = raw[i] * Math.sin(t * Math.PI * 0.5) + raw[length + i] * Math.cos(t * Math.PI * 0.5);
    }
    return buffer;
  }

  /** Paul Kellet's warm pink noise filter for gentle rain/fireplace/breeze ambience. */
  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1024, Math.floor(ctx.sampleRate * seconds));
    const fadeSamples = Math.min(Math.floor(length * 0.1), Math.floor(ctx.sampleRate * 0.14));
    const total = length + fadeSamples;
    const raw = new Float32Array(total);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < total; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = raw[i];
    }
    // Equal-power wrap crossfade prevents subtle 4s loop boundary clicks
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      data[i] = raw[i] * Math.sin(t * Math.PI * 0.5) + raw[length + i] * Math.cos(t * Math.PI * 0.5);
    }
    return buffer;
  }

  private hookFirstUserGesture(): void {
    if (this.gestureHooked || typeof window === 'undefined') return;
    this.gestureHooked = true;
    const onGesture = (event: Event) => {
      if (
        typeof Element !== 'undefined' &&
        event.target instanceof Element &&
        event.target.closest('[data-bgm-mute-toggle]')
      ) {
        return;
      }
      this.clearGestureHook();
      this.unlock();
    };
    this.gestureCleanup = () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('touchstart', onGesture, true);
    };
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('touchstart', onGesture, true);
  }

  public unlock(): void {
    this.ensureActiveResources();
    try {
      this.player.unlock();
    } catch {
      // Guard HTML5 audio unlock errors
    }
    if (this.hasAudibleWebAudioBed()) {
      this.clearPauseSuspendTimer();
      if (this.ensureAmbienceAudio() && this.ctx) {
        this.safeResumeAmbienceContext(() => {
          this.syncNightAmbience();
          this.syncAmbienceLayer();
          this.emit();
        });
      }
    }
    this.emit();
  }

  // --------------------------------------------------------------------------
  // Jukebox Track Cycling & Auto-Advance (Single / Sequence / Shuffle)
  // --------------------------------------------------------------------------

  private sanitizeTrackPool(pool?: readonly WorldBgmZone[]): WorldBgmZone[] {
    if (!pool || pool.length === 0) return [...VALID_BGM_ZONES];
    const unique: WorldBgmZone[] = [];
    for (const zone of pool) {
      if (isValidBgmZone(zone) && !unique.includes(zone)) {
        unique.push(zone);
      }
    }
    return unique.length > 0 ? unique : [...VALID_BGM_ZONES];
  }

  private recordHistory(zone: WorldBgmZone | null): void {
    if (!zone) return;
    if (this.trackHistory[this.trackHistory.length - 1] === zone) return;
    this.trackHistory.push(zone);
    if (this.trackHistory.length > 32) {
      this.trackHistory.shift();
    }
  }

  private pickNextZone(
    current: WorldBgmZone | null,
    pool: readonly WorldBgmZone[],
    mode: JukeboxPlaybackMode
  ): WorldBgmZone {
    if (pool.length === 1) return pool[0];
    if (mode === 'shuffle') {
      const candidates = current ? pool.filter((z) => z !== current) : pool;
      const list = candidates.length > 0 ? candidates : pool;
      return list[Math.floor(Math.random() * list.length)];
    }
    const idx = current ? pool.indexOf(current) : -1;
    return pool[(idx + 1 + pool.length) % pool.length];
  }

  public nextTrack(pool?: readonly WorldBgmZone[]): WorldBgmZone | null {
    const list = this.sanitizeTrackPool(pool);
    if (list.length === 0) return null;
    const current = this.currentZone ?? this.lockedZone ?? this.mapZone;
    const nextZone = this.pickNextZone(current, list, this.playbackMode);
    if (current && current !== nextZone) {
      this.recordHistory(current);
    }
    this.unlock();
    if (this.volume <= 0.001) {
      this.setVolume(DEFAULT_VOLUME);
    }
    if (this.muted) {
      this.setMuted(false);
    }
    if (this.paused) {
      this.resume();
    }
    this.lockZone(nextZone);
    return nextZone;
  }

  public prevTrack(pool?: readonly WorldBgmZone[]): WorldBgmZone | null {
    const list = this.sanitizeTrackPool(pool);
    if (list.length === 0) return null;
    const current = this.currentZone ?? this.lockedZone ?? this.mapZone;

    let prevZone: WorldBgmZone | null = null;
    if (this.playbackMode === 'shuffle') {
      while (this.trackHistory.length > 0) {
        const candidate = this.trackHistory.pop() ?? null;
        if (candidate && candidate !== current && list.includes(candidate)) {
          prevZone = candidate;
          break;
        }
      }
    }

    if (!prevZone) {
      const idx = current ? list.indexOf(current) : 0;
      const safeIdx = idx < 0 ? 0 : idx;
      prevZone = list[(safeIdx - 1 + list.length) % list.length];
    }

    this.unlock();
    if (this.volume <= 0.001) {
      this.setVolume(DEFAULT_VOLUME);
    }
    if (this.muted) {
      this.setMuted(false);
    }
    if (this.paused) {
      this.resume();
    }
    this.lockZone(prevZone);
    return prevZone;
  }

  private clearPauseSuspendTimer(): void {
    if (this.pauseSuspendTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.pauseSuspendTimer);
      this.pauseSuspendTimer = null;
    }
  }

  private scheduleIdleAmbienceSuspend(fadeSec = 0.2): void {
    this.clearPauseSuspendTimer();
    if (this.hasAudibleWebAudioBed()) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    const dur = Number.isFinite(fadeSec) ? Math.max(0.035, fadeSec) : 0.2;
    const suspendCtx = () => {
      this.pauseSuspendTimer = null;
      if (!this.hasAudibleWebAudioBed() && this.ctx && this.ctx.state === 'running') {
        const ctx = this.ctx;
        try {
          const res = ctx.suspend();
          if (res && typeof res.then === 'function') {
            res
              .then(() => {
                if (
                  this.ctx === ctx &&
                  (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') &&
                  this.hasAudibleWebAudioBed() &&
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
                            this.hasAudibleWebAudioBed() &&
                            !(typeof document !== 'undefined' && document.hidden)
                          ) {
                            this.syncNightAmbience();
                            this.syncAmbienceLayer();
                          }
                        })
                        .catch(() => {});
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
    };
    if (typeof window === 'undefined') {
      suspendCtx();
    } else {
      this.pauseSuspendTimer = window.setTimeout(suspendCtx, Math.ceil((dur + 0.1) * 1000));
    }
  }

  public pause(fadeSec = 0.12): void {
    const dur = Number.isFinite(fadeSec) ? Math.max(0.035, fadeSec) : 0.12;
    this.paused = true;
    this.clearAutoAdvanceTimer();
    this.clearPauseSuspendTimer();
    try {
      this.player.pause(dur);
    } catch {
      // Guard HTML5 audio pause errors
    }
    try {
      setInstanceAmbientTownMutedOverride(true);
    } catch {
      // Guard external ambient pause sync
    }
    this.syncNightAmbience(dur);
    this.syncAmbienceLayer(dur);
    this.scheduleIdleAmbienceSuspend(dur);
    this.emit();
  }

  public resume(fadeSec = 0.25): void {
    const dur = Number.isFinite(fadeSec) ? Math.max(0.035, fadeSec) : 0.25;
    this.clearPauseSuspendTimer();
    this.paused = false;
    try {
      this.player.resume(dur);
    } catch {
      // Guard HTML5 audio resume errors
    }
    try {
      setInstanceAmbientTownMutedOverride(this.legacyBgmActive);
    } catch {
      // Guard external ambient resume sync
    }
    if (this.hasAudibleWebAudioBed()) {
      this.ensureAmbienceAudio();
      if (this.isAmbienceContextResumable()) {
        this.safeResumeAmbienceContext(() => {
          this.syncNightAmbience(dur);
          this.syncAmbienceLayer(dur);
        });
      }
    } else {
      this.scheduleIdleAmbienceSuspend(dur);
    }
    this.syncNightAmbience(dur);
    this.syncAmbienceLayer(dur);
    this.syncAutoAdvanceTimer();
    this.emit();
  }

  public togglePlayPause(): boolean {
    const currentlyAudible =
      this.isPlaying &&
      !this.paused &&
      !this.isEffectivelyMuted() &&
      this.volume > 0.001 &&
      this.currentZone !== null;
    if (currentlyAudible) {
      this.pause();
      return false;
    }

    this.unlock();
    if (this.volume <= 0.001) {
      this.setVolume(DEFAULT_VOLUME);
    }
    if (this.muted) {
      this.setMuted(false);
    }
    if (this.paused) {
      this.resume();
    }
    if (!this.isPlaying || this.currentZone === null) {
      const target = this.lockedZone ?? this.currentZone ?? this.mapZone ?? 'yard';
      this.playEffectiveZone(target);
    }
    return true;
  }

  private clearAutoAdvanceTimer(): void {
    if (this.autoAdvanceTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.autoAdvanceTimer);
      this.autoAdvanceTimer = null;
    }
  }

  private syncAutoAdvanceTimer(): void {
    const isHidden = typeof document !== 'undefined' && document.hidden;
    const shouldWatch =
      typeof window !== 'undefined' &&
      !isHidden &&
      this.isPlaying &&
      !this.paused &&
      !this.isEffectivelyMuted() &&
      this.volume > 0.001 &&
      this.currentZone !== null &&
      this.playbackMode !== 'single';

    if (!shouldWatch) {
      this.clearAutoAdvanceTimer();
      return;
    }

    if (this.autoAdvanceTimer !== null) return;
    this.autoAdvanceTimer = window.setInterval(() => {
      this.checkAutoAdvance();
    }, 500);
  }

  private checkAutoAdvance(): void {
    if (
      (typeof document !== 'undefined' && document.hidden) ||
      !this.isPlaying ||
      this.paused ||
      this.isEffectivelyMuted() ||
      this.volume <= 0.001 ||
      !this.currentZone ||
      this.playbackMode === 'single'
    ) {
      this.clearAutoAdvanceTimer();
      return;
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs < this.autoAdvanceCooldownUntil) return;

    let trackId: string | null = null;
    try {
      trackId = this.player.getTrackId();
    } catch {
      return;
    }
    const { currentTime, duration } = this.getPlaybackProgress();
    if (!trackId) return;

    if (trackId !== this.lastObservedTrackId) {
      this.lastObservedTrackId = trackId;
      this.lastObservedTime = currentTime;
      return;
    }

    const nearEnd = duration > 6 && currentTime >= duration - 1.15 && currentTime > 2;
    const wrappedLoop = this.lastObservedTime > 6 && currentTime < this.lastObservedTime - 3;
    this.lastObservedTime = currentTime;

    if (!nearEnd && !wrappedLoop) return;

    this.autoAdvanceCooldownUntil = nowMs + 3000;
    this.lastObservedTime = 0;

    const prev = this.currentZone;
    const nextZone = this.pickNextZone(prev, VALID_BGM_ZONES, this.playbackMode);
    if (nextZone === prev) return;
    this.recordHistory(prev);

    if (this.lockedZone !== null) {
      this.lockZone(nextZone);
    } else {
      this.playEffectiveZone(nextZone);
    }
  }

  // --------------------------------------------------------------------------
  // Public Playback & Controls
  // --------------------------------------------------------------------------

  public playZone(
    zone: WorldBgmZone,
    sky?: WorldBgmSky,
    cabinDecorTheme?: FurnitureStyleId | null
  ): void {
    if (!isValidBgmZone(zone)) return;
    this.ensureActiveResources();
    this.mapZone = zone;

    if (cabinDecorTheme !== undefined) {
      this.cabinDecorTheme = cabinDecorTheme;
    }

    if (sky && isValidBgmSky(sky) && sky !== this.currentSky) {
      this.currentSky = sky;
      try {
        this.player.setVolume(this.getEffectivePlayerVolume(), 0.45);
      } catch {
        // Guard HTML5 audio volume errors
      }
    }

    const effectiveZone = this.lockedZone ?? zone;
    this.playEffectiveZone(effectiveZone);
  }

  public lockZone(zone: WorldBgmZone | null): void {
    if (zone !== null && !isValidBgmZone(zone)) return;
    this.lockedZone = zone;
    this.savePersistence();

    if (zone !== null) {
      this.playEffectiveZone(zone);
      return;
    }

    if (this.mapZone && (this.isPlaying || this.currentZone !== null)) {
      this.playEffectiveZone(this.mapZone);
    } else {
      this.emit();
    }
  }

  private playEffectiveZone(zone: WorldBgmZone): void {
    this.ensureActiveResources();
    const { track, playerTrackId } = this.resolveActiveTrack(zone);
    if (!track) return;

    const alreadyActive =
      this.isPlaying && this.currentZone === zone && this.player.getTrackId() === playerTrackId;

    this.currentZone = zone;
    this.isPlaying = true;

    if (!alreadyActive) {
      this.lastObservedTime = 0;
      this.lastObservedTrackId = null;
      try {
        this.player.setVolume(this.getEffectivePlayerVolume(), 0.08);
        this.player.play(
          {
            id: playerTrackId,
            primaryUrl: track.localPath,
            fallbackUrl: EDITION.allowExternalAudio ? track.remoteUrl : undefined,
          },
          CROSSFADE_SEC
        );
      } catch {
        // Guard synchronous media playback errors
      }
    }

    if (this.hasAudibleWebAudioBed()) {
      this.clearPauseSuspendTimer();
      this.ensureAmbienceAudio();
      if (this.isAmbienceContextResumable()) {
        this.hookFirstUserGesture();
        this.safeResumeAmbienceContext(() => {
          this.syncNightAmbience();
          this.syncAmbienceLayer();
        });
      }
    } else {
      this.scheduleIdleAmbienceSuspend(0.2);
    }

    this.syncNightAmbience();
    this.syncAmbienceLayer();
    this.syncAutoAdvanceTimer();
    this.emit();
  }

  public setSky(sky: WorldBgmSky): void {
    if (!isValidBgmSky(sky) || this.currentSky === sky) return;
    this.currentSky = sky;
    try {
      this.player.setVolume(this.getEffectivePlayerVolume(), 0.55);
    } catch {
      // Guard HTML5 audio volume errors
    }
    if (this.hasAudibleWebAudioBed()) {
      this.clearPauseSuspendTimer();
      this.ensureAmbienceAudio();
      if (this.isAmbienceContextResumable()) {
        this.safeResumeAmbienceContext(() => {
          this.syncNightAmbience();
        });
      }
    } else {
      this.scheduleIdleAmbienceSuspend(0.2);
    }
    this.syncNightAmbience();
    this.emit();
  }

  public stop(fadeSec = 0.65): void {
    this.isPlaying = false;
    this.paused = false;
    this.clearPauseSuspendTimer();
    try {
      setInstanceAmbientTownMutedOverride(this.legacyBgmActive);
    } catch {
      // Guard external ambient pause override reset
    }
    const wasDucked = this.duckSources.size > 0 || this.ducked || this.duckedInstanceAmbient;
    this.duckSources.clear();
    this.ducked = false;
    this.duckedInstanceAmbient = false;
    if (wasDucked) {
      try {
        setInstanceAmbientDucked(false);
      } catch {
        // Guard external ambient duck reset
      }
    }
    this.clearAutoAdvanceTimer();
    this.clearGestureHook();
    const dur = Number.isFinite(fadeSec) ? Math.max(0.035, fadeSec) : 0.65;
    try {
      this.player.stop(dur);
    } catch {
      // Guard HTML5 audio stop errors
    }
    try {
      this.player.setVolume(this.getEffectivePlayerVolume(), 0);
    } catch {
      // Guard HTML5 audio volume reset errors
    }
    this.stopNightAmbience(dur);
    this.stopAmbienceLayer(dur);
    this.scheduleIdleAmbienceSuspend(dur);
    this.emit();
  }

  public dispose(): void {
    this.isPlaying = false;
    this.paused = false;
    this.clearPauseSuspendTimer();
    const hadExternalMute = this.externalMuteSources.size > 0;
    this.externalMuteSources.clear();
    const wasDucked = this.duckSources.size > 0 || this.ducked || this.duckedInstanceAmbient;
    this.duckSources.clear();
    this.ducked = false;
    this.duckedInstanceAmbient = false;
    if (wasDucked) {
      try {
        setInstanceAmbientDucked(false);
      } catch {
        // Guard external ambient duck reset
      }
    }
    try {
      setInstanceAmbientTownMutedOverride(false);
    } catch {
      // Guard external ambient town override reset
    }
    if (hadExternalMute) {
      try {
        dungeonBgmEngine.setExternalMuted(false);
      } catch {
        // Guard dungeon BGM external mute reset
      }
      try {
        lyingFlatBgm.setExternalMuted(false);
      } catch {
        // Guard dorm BGM external mute reset
      }
      try {
        setInstanceAmbientExternalMuted(false);
      } catch {
        // Guard instance ambient external mute reset
      }
      this.dispatchBgmPrefsSync();
    }
    this.legacyBgmActive = false;
    if (this.legacyBgmCleanup) {
      this.legacyBgmCleanup();
      this.legacyBgmCleanup = null;
    }
    if (this.subBgmPrefsCleanup) {
      this.subBgmPrefsCleanup();
      this.subBgmPrefsCleanup = null;
    }
    if (this.reloadAudioPrefsCleanup) {
      this.reloadAudioPrefsCleanup();
      this.reloadAudioPrefsCleanup = null;
    }
    if (this.visibilityCleanup) {
      this.visibilityCleanup();
      this.visibilityCleanup = null;
    }
    this.ambienceSuspendedByVisibility = false;
    this.clearAutoAdvanceTimer();
    this.clearGestureHook();
    this.flushPendingCleanupTimers();
    if (this.nightBedStopTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.nightBedStopTimer);
      this.nightBedStopTimer = null;
    }
    this.playerDisposed = true;
    try {
      this.player.dispose(0);
    } catch {
      // Guard HTML5 audio dispose errors
    }
    this.stopNightAmbience(0.04, true);
    this.stopAmbienceLayer(0.04, true);
    const ctx = this.ctx;
    this.resetAmbienceContextRefs();
    if (ctx && ctx.state !== 'closed') {
      try {
        void ctx.close().catch(() => {});
      } catch {
        // Ignore close errors
      }
    }
    this.emit();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private applyEffectiveMuteState(rampSec = 0.14, globalMuteChanged = false): void {
    const effectiveMuted = this.isEffectivelyMuted();
    const externalMuted = this.externalMuteSources.size > 0;
    this.dispatchBgmPrefsSync();
    try {
      this.player.setMuted(effectiveMuted, rampSec);
    } catch {
      // Guard HTML5 audio mute errors
    }
    try {
      dungeonBgmEngine.setExternalMuted(externalMuted);
    } catch {
      // Guard dungeon BGM external mute sync
    }
    try {
      lyingFlatBgm.setExternalMuted(externalMuted);
    } catch {
      // Guard dorm BGM external mute sync
    }
    try {
      setInstanceAmbientExternalMuted(this.shouldExternallyMuteInstanceAmbient());
      setInstanceAmbientTownMutedOverride(this.paused || this.legacyBgmActive);
      if (globalMuteChanged) {
        setInstanceAmbientMuted(this.muted);
      }
    } catch {
      // Guard external ambient mute sync
    }
    if (this.hasAudibleWebAudioBed()) {
      this.clearPauseSuspendTimer();
      this.ensureAmbienceAudio();
      if (this.isAmbienceContextResumable()) {
        this.safeResumeAmbienceContext(() => {
          this.syncNightAmbience(rampSec);
          this.syncAmbienceLayer(rampSec);
        });
      }
    } else {
      this.scheduleIdleAmbienceSuspend(rampSec);
    }
    this.syncNightAmbience(rampSec);
    this.syncAmbienceLayer(rampSec);
    this.syncAutoAdvanceTimer();
    this.emit();
  }

  public setMuted(muted: boolean): void {
    const next = Boolean(muted);
    this.muted = next;
    this.savePersistence();
    this.dispatchBgmPrefsSync();
    this.applyEffectiveMuteState(0.14, true);
    this.syncSubBgmEngines({ muted: next });
  }

  /**
   * Transiently silences world BGM for an active overlay track (e.g. Magic Shop bard,
   * Music Box, K404 Lounge, Story Theater, Arcade Hub) using ref-counted source keys
   * without overwriting the user's persisted `bgmMuted` preference in localStorage.
   */
  public setExternalMute(muted: boolean, source = 'default'): void {
    const key = source || 'default';
    const wasMuted = this.externalMuteSources.size > 0;
    const wasAmbientExternalMuted = this.shouldExternallyMuteInstanceAmbient();
    const prevSize = this.externalMuteSources.size;
    const next = Boolean(muted);
    if (next) {
      this.externalMuteSources.add(key);
    } else {
      this.externalMuteSources.delete(key);
    }
    if (this.externalMuteSources.size === prevSize) return;
    const isNowMuted = this.externalMuteSources.size > 0;
    const isNowAmbientExternalMuted = this.shouldExternallyMuteInstanceAmbient();
    if (
      key === 'android_background' ||
      wasMuted !== isNowMuted ||
      wasAmbientExternalMuted !== isNowAmbientExternalMuted
    ) {
      this.applyEffectiveMuteState(0.14, false);
    } else {
      this.emit();
    }
  }

  public setVolume(v: number): void {
    if (!Number.isFinite(v)) return;
    this.volume = clamp(v, 0, 1);
    this.savePersistence();
    this.dispatchBgmPrefsSync();
    try {
      this.player.setVolume(this.getEffectivePlayerVolume(), 0.08);
    } catch {
      // Guard HTML5 audio volume errors
    }
    this.syncSubBgmEngines({ volume: this.volume });
    this.applyNightGain(0.08);
    if (this.hasAudibleWebAudioBed()) {
      this.clearPauseSuspendTimer();
      this.ensureAmbienceAudio();
      if (this.isAmbienceContextResumable()) {
        this.safeResumeAmbienceContext(() => {
          this.syncNightAmbience(0.08);
          this.syncAmbienceLayer(0.08);
        });
      }
    } else {
      this.scheduleIdleAmbienceSuspend(0.08);
    }
    this.syncNightAmbience(0.08);
    this.syncAutoAdvanceTimer();
    this.emit();
  }

  public setAmbience(id: TownAmbienceId): void {
    if (!isValidAmbienceId(id)) return;
    this.ambience = id;
    this.savePersistence();

    if (this.hasAudibleWebAudioBed()) {
      this.clearPauseSuspendTimer();
      this.ensureAmbienceAudio();
      if (this.isAmbienceContextResumable()) {
        this.safeResumeAmbienceContext(() => {
          this.syncAmbienceLayer();
        });
      }
    } else {
      this.scheduleIdleAmbienceSuspend(0.18);
    }

    this.syncAmbienceLayer();
    this.emit();
  }

  public setAmbienceVolume(vol: number): void {
    if (!Number.isFinite(vol)) return;
    this.ambienceVolume = clamp(vol, 0, 1);
    this.savePersistence();
    try {
      const activeAmbient = getActiveInstanceAmbient();
      if (activeAmbient && activeAmbient.startsWith('town_')) {
        syncInstanceAmbientVolume(Math.max(0, Math.min(1, this.ambienceVolume * 0.72)));
      }
    } catch {
      // Guard external ambient volume sync
    }
    this.applyAmbienceGain(0.06);
    if (this.hasAudibleWebAudioBed()) {
      this.clearPauseSuspendTimer();
      this.ensureAmbienceAudio();
      if (this.isAmbienceContextResumable()) {
        this.safeResumeAmbienceContext(() => {
          this.syncAmbienceLayer(0.06);
        });
      }
    } else {
      this.scheduleIdleAmbienceSuspend(0.06);
    }
    this.syncAmbienceLayer(0.06);
    this.emit();
  }

  // --------------------------------------------------------------------------
  // Subtle Night Breeze Bed
  // --------------------------------------------------------------------------

  private getEffectiveNightGain(): number {
    if (this.isEffectivelyMuted() || this.paused || !this.isPlaying || this.volume <= 0.001) {
      return 0.0001;
    }
    return Math.max(0.0001, this.volume * 0.34 * this.getDuckScale());
  }

  private applyNightGain(rampSec: number): void {
    if (!this.ctx || !this.nightMasterGain) return;
    this.smoothGainTo(this.nightMasterGain.gain, this.getEffectiveNightGain(), rampSec);
  }

  private syncNightAmbience(gainRampSec = 0.2): void {
    const shouldPlayBed =
      !(typeof document !== 'undefined' && document.hidden) &&
      this.isPlaying &&
      !this.paused &&
      !this.isEffectivelyMuted() &&
      this.volume > 0.001 &&
      this.currentSky === 'night' &&
      this.ctx?.state === 'running';

    if (shouldPlayBed) {
      this.applyNightGain(gainRampSec);
      this.startNightAmbience();
    } else {
      const stopRamp = Math.max(0.12, gainRampSec);
      this.applyNightGain(stopRamp);
      this.stopNightAmbience(stopRamp);
    }
  }

  private startNightAmbience(): void {
    if (
      !this.ctx ||
      this.ctx.state !== 'running' ||
      !this.nightMasterGain ||
      !this.pinkNoiseBuffer
    ) {
      return;
    }

    if (this.nightBedStopTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.nightBedStopTimer);
      this.nightBedStopTimer = null;
    }

    const now = this.ctx.currentTime;
    if (this.nightBedSource && this.nightBedGain) {
      this.rampGainLinearTo(this.nightBedGain.gain, 0.055, 1.2);
      return;
    }

    const createdNodes: AudioNode[] = [];
    const createdSources: AudioScheduledSourceNode[] = [];
    try {
      const src = this.ctx.createBufferSource();
      createdNodes.push(src);
      createdSources.push(src);
      src.buffer = this.pinkNoiseBuffer;
      src.loop = true;

      const hp = this.ctx.createBiquadFilter();
      createdNodes.push(hp);
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(320, now);

      const lp = this.ctx.createBiquadFilter();
      createdNodes.push(lp);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1150, now);
      lp.Q.setValueAtTime(0.65, now);

      const lfo = this.ctx.createOscillator();
      createdNodes.push(lfo);
      createdSources.push(lfo);
      const lfoGain = this.ctx.createGain();
      createdNodes.push(lfoGain);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.14, now);
      lfoGain.gain.setValueAtTime(260, now);
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);

      const bedGain = this.ctx.createGain();
      createdNodes.push(bedGain);
      bedGain.gain.setValueAtTime(0.0001, now);
      bedGain.gain.linearRampToValueAtTime(0.055, now + 1.4);

      src.connect(hp);
      hp.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(this.nightMasterGain);

      src.start(now);
      lfo.start(now);

      this.nightBedSource = src;
      this.nightBedLfo = lfo;
      this.nightBedGain = bedGain;
      this.nightBedNodes = [src, hp, lp, lfo, lfoGain, bedGain];
    } catch {
      for (const s of createdSources) {
        try {
          s.stop();
        } catch {
          // Not started or already stopped
        }
      }
      for (const node of createdNodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore partial disconnect errors
        }
      }
    }
  }

  private stopNightAmbience(fadeSec: number, immediate = false): void {
    if (!this.nightBedSource || !this.nightBedGain || !this.ctx) return;

    if (this.nightBedStopTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.nightBedStopTimer);
      this.nightBedStopTimer = null;
    }

    const dur = Math.max(0.04, fadeSec);
    const gain = this.nightBedGain;
    const src = this.nightBedSource;
    const lfo = this.nightBedLfo;
    const nodes = [...this.nightBedNodes];

    this.rampGainLinearTo(gain.gain, 0.0001, dur);

    const finalize = () => {
      this.nightBedStopTimer = null;
      if (this.nightBedSource === src) {
        try {
          src.stop();
        } catch {
          // Already stopped
        }
        try {
          lfo?.stop();
        } catch {
          // Already stopped
        }
        for (const node of nodes) {
          try {
            node.disconnect();
          } catch {
            // Ignore
          }
        }
        try {
          src.disconnect();
        } catch {
          // Ignore
        }
        try {
          lfo?.disconnect();
        } catch {
          // Ignore
        }
        try {
          gain.disconnect();
        } catch {
          // Ignore
        }
        this.nightBedSource = null;
        this.nightBedLfo = null;
        this.nightBedGain = null;
        this.nightBedNodes = [];
      }
    };

    if (immediate || typeof window === 'undefined') {
      finalize();
      return;
    }
    this.nightBedStopTimer = window.setTimeout(finalize, Math.ceil((dur + 0.08) * 1000));
  }

  // --------------------------------------------------------------------------
  // Cozy Ambient Soundscape Mixer Layer (Rain / Fireplace / Breeze / Windchime)
  // --------------------------------------------------------------------------

  private getEffectiveAmbienceGain(): number {
    if (
      this.isEffectivelyMuted() ||
      this.paused ||
      !this.isPlaying ||
      this.ambience === 'off' ||
      this.ambienceVolume <= 0.001
    ) {
      return 0.0001;
    }
    return Math.max(0.0001, this.ambienceVolume * AMBIENCE_GAIN_CEILING * this.getDuckScale());
  }

  private applyAmbienceGain(rampSec: number): void {
    if (!this.ctx || !this.ambienceGain) return;
    this.smoothGainTo(this.ambienceGain.gain, this.getEffectiveAmbienceGain(), rampSec);
  }

  private syncAmbienceLayer(gainRampSec = 0.18): void {
    const shouldPlay =
      !(typeof document !== 'undefined' && document.hidden) &&
      this.isPlaying &&
      !this.paused &&
      !this.isEffectivelyMuted() &&
      this.ambience !== 'off' &&
      this.ambienceVolume > 0.001 &&
      this.ctx?.state === 'running';

    if (!shouldPlay) {
      this.stopAmbienceLayer(Math.max(0.12, gainRampSec));
      return;
    }

    this.applyAmbienceGain(gainRampSec);

    const preset = this.ambience as Exclude<TownAmbienceId, 'off'>;
    if (
      this.activeAmbienceRig &&
      this.activeAmbienceRig.preset === preset &&
      !this.activeAmbienceRig.disposed
    ) {
      this.activeAmbienceRig.resumeTimers();
      return;
    }

    if (this.activeAmbienceRig) {
      this.teardownAmbienceRig(this.activeAmbienceRig, 0.42);
      this.activeAmbienceRig = null;
    }

    this.activeAmbienceRig = this.createAmbienceRig(preset);
  }

  private stopAmbienceLayer(fadeSec: number, immediate = false): void {
    this.applyAmbienceGain(Math.max(0.035, fadeSec));
    if (this.activeAmbienceRig) {
      this.teardownAmbienceRig(this.activeAmbienceRig, fadeSec, immediate);
      this.activeAmbienceRig = null;
    }
  }

  private teardownAmbienceRig(rig: ActiveAmbienceRig, fadeSec: number, immediate = false): void {
    if (rig.disposed) return;
    rig.disposed = true;
    rig.pauseTimers();

    for (const timerId of rig.timers) {
      if (typeof window !== 'undefined') {
        window.clearTimeout(timerId);
      }
    }
    rig.timers.length = 0;

    const dur = Math.max(0.04, fadeSec);
    if (this.ctx) {
      this.rampGainLinearTo(rig.rigGain.gain, 0.0001, dur);
    }

    const cleanup = () => {
      for (const src of rig.sources) {
        try {
          src.stop();
        } catch {
          // Already stopped
        }
        try {
          src.disconnect();
        } catch {
          // Ignore
        }
      }
      for (const node of rig.nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore
        }
      }
      try {
        rig.rigGain.disconnect();
      } catch {
        // Ignore
      }
      rig.sources.length = 0;
      rig.nodes.length = 0;
    };

    if (immediate || typeof window === 'undefined') {
      cleanup();
      return;
    }
    const timerId = window.setTimeout(() => {
      this.pendingCleanupTimers.delete(timerId);
      cleanup();
    }, Math.ceil((dur + 0.08) * 1000));
    this.pendingCleanupTimers.set(timerId, cleanup);
  }

  private createAmbienceRig(preset: Exclude<TownAmbienceId, 'off'>): ActiveAmbienceRig | null {
    const ctx = this.ctx;
    const bus = this.ambienceGain;
    if (
      !ctx ||
      ctx.state !== 'running' ||
      !bus ||
      !this.pinkNoiseBuffer ||
      !this.whiteNoiseBuffer
    ) {
      return null;
    }

    const now = ctx.currentTime;
    let rigGain: GainNode;
    try {
      rigGain = ctx.createGain();
      rigGain.gain.setValueAtTime(0.0001, now);
      rigGain.gain.linearRampToValueAtTime(1.0, now + 0.65);
      rigGain.connect(bus);
    } catch {
      return null;
    }

    const activeTimers = new Map<number, { delayMs: number; fn: () => void }>();
    const pausedTimers = new Map<() => void, number>();

    const rig: ActiveAmbienceRig = {
      preset,
      rigGain,
      sources: [],
      nodes: [],
      timers: [],
      pauseTimers: () => {},
      resumeTimers: () => {},
      disposed: false,
    };

    const scheduleRigTimer = (delayMs: number, fn: () => void) => {
      if (rig.disposed || typeof window === 'undefined') return;
      if (!this.ctx || this.ctx.state === 'closed') return;
      if (typeof document !== 'undefined' && document.hidden) {
        pausedTimers.set(fn, delayMs);
        return;
      }
      if (this.ctx.state !== 'running') {
        pausedTimers.set(fn, delayMs);
        if (this.isAmbienceContextResumable()) {
          this.hookFirstUserGesture();
        }
        return;
      }
      const id = window.setTimeout(() => {
        const idx = rig.timers.indexOf(id);
        if (idx !== -1) rig.timers.splice(idx, 1);
        activeTimers.delete(id);
        if (rig.disposed || !this.ctx || this.ctx.state === 'closed') return;
        if (typeof document !== 'undefined' && document.hidden) {
          pausedTimers.set(fn, delayMs);
          return;
        }
        if (this.ctx.state !== 'running') {
          pausedTimers.set(fn, delayMs);
          if (this.isAmbienceContextResumable()) {
            this.hookFirstUserGesture();
          }
          return;
        }
        try {
          fn();
        } catch {
          // Guard Web Audio timer callback state races
        }
      }, delayMs);
      rig.timers.push(id);
      activeTimers.set(id, { delayMs, fn });
    };

    rig.pauseTimers = () => {
      for (const [id, entry] of Array.from(activeTimers.entries())) {
        if (typeof window !== 'undefined') {
          window.clearTimeout(id);
        }
        if (!rig.disposed) {
          pausedTimers.set(entry.fn, entry.delayMs);
        }
      }
      activeTimers.clear();
      rig.timers.length = 0;
      if (rig.disposed) {
        pausedTimers.clear();
      }
    };

    rig.resumeTimers = () => {
      if (rig.disposed || typeof window === 'undefined') return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (pausedTimers.size === 0) return;
      const pending = Array.from(pausedTimers.entries());
      pausedTimers.clear();
      for (const [fn, delayMs] of pending) {
        scheduleRigTimer(delayMs, fn);
      }
    };

    try {
    if (preset === 'rain') {
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.pinkNoiseBuffer;
      rainSrc.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(420, now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1850, now);
      lp.Q.setValueAtTime(0.6, now);

      const rainLfo = ctx.createOscillator();
      const rainLfoGain = ctx.createGain();
      rainLfo.type = 'sine';
      rainLfo.frequency.setValueAtTime(0.09, now);
      rainLfoGain.gain.setValueAtTime(280, now);
      rainLfo.connect(rainLfoGain);
      rainLfoGain.connect(lp.frequency);

      const bedGain = ctx.createGain();
      bedGain.gain.setValueAtTime(0.56, now);

      rainSrc.connect(hp);
      hp.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(rigGain);

      const mistSrc = ctx.createBufferSource();
      mistSrc.buffer = this.whiteNoiseBuffer;
      mistSrc.loop = true;

      const mistBp = ctx.createBiquadFilter();
      mistBp.type = 'bandpass';
      mistBp.frequency.setValueAtTime(3400, now);
      mistBp.Q.setValueAtTime(1.2, now);

      const mistGain = ctx.createGain();
      mistGain.gain.setValueAtTime(0.042, now);

      mistSrc.connect(mistBp);
      mistBp.connect(mistGain);
      mistGain.connect(rigGain);

      rainSrc.start(now);
      mistSrc.start(now, 0.37);
      rainLfo.start(now);

      rig.sources.push(rainSrc, mistSrc, rainLfo);
      rig.nodes.push(hp, lp, rainLfoGain, bedGain, mistBp, mistGain);

      const scheduleDroplet = () => {
        if (rig.disposed || !this.ctx || !this.pinkNoiseBuffer) return;
        const t = this.ctx.currentTime + 0.015;
        const dropSrc = this.ctx.createBufferSource();
        dropSrc.buffer = this.pinkNoiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1750 + Math.random() * 2100, t);
        bp.Q.setValueAtTime(2.6 + Math.random() * 2.2, t);

        const amp = this.ctx.createGain();
        const peak = 0.09 + Math.random() * 0.11;
        const dur = 0.024 + Math.random() * 0.026;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.004);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        amp.gain.linearRampToValueAtTime(0.00001, t + dur + 0.014);

        dropSrc.connect(bp);
        bp.connect(amp);
        amp.connect(rigGain);
        dropSrc.onended = () => {
          try {
            dropSrc.disconnect();
            bp.disconnect();
            amp.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };

        dropSrc.start(t, Math.random() * 2.5, dur + 0.02);
        scheduleRigTimer(160 + Math.random() * 320, scheduleDroplet);
      };
      scheduleRigTimer(180, scheduleDroplet);
    } else if (preset === 'fireplace') {
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = this.pinkNoiseBuffer;
      rumbleSrc.loop = true;

      const rumbleLp = ctx.createBiquadFilter();
      rumbleLp.type = 'lowpass';
      rumbleLp.frequency.setValueAtTime(240, now);
      rumbleLp.Q.setValueAtTime(0.75, now);

      const flameLfo = ctx.createOscillator();
      const flameLfoGain = ctx.createGain();
      flameLfo.type = 'sine';
      flameLfo.frequency.setValueAtTime(0.22, now);
      flameLfoGain.gain.setValueAtTime(65, now);
      flameLfo.connect(flameLfoGain);
      flameLfoGain.connect(rumbleLp.frequency);

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.setValueAtTime(1.15, now);

      const flickerLfo = ctx.createOscillator();
      const flickerGain = ctx.createGain();
      flickerLfo.type = 'sine';
      flickerLfo.frequency.setValueAtTime(0.65, now);
      flickerGain.gain.setValueAtTime(0.16, now);
      flickerLfo.connect(flickerGain);
      flickerGain.connect(rumbleGain.gain);

      rumbleSrc.connect(rumbleLp);
      rumbleLp.connect(rumbleGain);
      rumbleGain.connect(rigGain);

      const emberSrc = ctx.createBufferSource();
      emberSrc.buffer = this.pinkNoiseBuffer;
      emberSrc.loop = true;

      const emberBp = ctx.createBiquadFilter();
      emberBp.type = 'bandpass';
      emberBp.frequency.setValueAtTime(520, now);
      emberBp.Q.setValueAtTime(0.9, now);

      const emberGain = ctx.createGain();
      emberGain.gain.setValueAtTime(0.22, now);

      emberSrc.connect(emberBp);
      emberBp.connect(emberGain);
      emberGain.connect(rigGain);

      rumbleSrc.start(now);
      emberSrc.start(now, 1.35);
      flameLfo.start(now);
      flickerLfo.start(now);

      rig.sources.push(rumbleSrc, emberSrc, flameLfo, flickerLfo);
      rig.nodes.push(
        rumbleLp,
        flameLfoGain,
        rumbleGain,
        flickerGain,
        emberBp,
        emberGain
      );

      const fireCrackleBurst = (offsetSec: number) => {
        if (rig.disposed || !this.ctx || !this.whiteNoiseBuffer) return;
        const t = this.ctx.currentTime + offsetSec;
        const tickSrc = this.ctx.createBufferSource();
        tickSrc.buffer = this.whiteNoiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1900 + Math.random() * 2900, t);
        bp.Q.setValueAtTime(3.2 + Math.random() * 2.6, t);

        const amp = this.ctx.createGain();
        const peak = 0.14 + Math.random() * 0.18;
        const dur = 0.014 + Math.random() * 0.02;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.002);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        amp.gain.linearRampToValueAtTime(0.00001, t + dur + 0.01);

        tickSrc.connect(bp);
        bp.connect(amp);
        amp.connect(rigGain);
        tickSrc.onended = () => {
          try {
            tickSrc.disconnect();
            bp.disconnect();
            amp.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };
        tickSrc.start(t, Math.random() * 1.4, dur + 0.015);

        if (Math.random() < 0.34) {
          const popOsc = this.ctx.createOscillator();
          const popAmp = this.ctx.createGain();
          const f0 = 680 + Math.random() * 440;
          popOsc.type = 'sine';
          popOsc.frequency.setValueAtTime(f0, t);
          popOsc.frequency.exponentialRampToValueAtTime(f0 * 0.42, t + 0.018);

          popAmp.gain.setValueAtTime(0.0001, t);
          popAmp.gain.linearRampToValueAtTime(0.065 + Math.random() * 0.05, t + 0.002);
          popAmp.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);

          popOsc.connect(popAmp);
          popAmp.connect(rigGain);
          popOsc.onended = () => {
            try {
              popOsc.disconnect();
              popAmp.disconnect();
            } catch {
              // Ignore cleanup errors
            }
          };
          popOsc.start(t);
          popOsc.stop(t + 0.028);
        }
      };

      const scheduleCrackle = () => {
        if (rig.disposed) return;
        fireCrackleBurst(0.015);
        if (Math.random() < 0.32) {
          fireCrackleBurst(0.055 + Math.random() * 0.065);
        }
        scheduleRigTimer(150 + Math.random() * 560, scheduleCrackle);
      };
      scheduleRigTimer(220, scheduleCrackle);
    } else if (preset === 'breeze') {
      const waveSrc = ctx.createBufferSource();
      waveSrc.buffer = this.pinkNoiseBuffer;
      waveSrc.loop = true;

      const waveBp = ctx.createBiquadFilter();
      waveBp.type = 'bandpass';
      waveBp.frequency.setValueAtTime(620, now);
      waveBp.Q.setValueAtTime(0.85, now);

      const waveGain = ctx.createGain();
      waveGain.gain.setValueAtTime(0.72, now);

      const swellLfo = ctx.createOscillator();
      swellLfo.type = 'sine';
      swellLfo.frequency.setValueAtTime(0.11, now);

      const freqLfoGain = ctx.createGain();
      freqLfoGain.gain.setValueAtTime(290, now);
      swellLfo.connect(freqLfoGain);
      freqLfoGain.connect(waveBp.frequency);

      const ampLfoGain = ctx.createGain();
      ampLfoGain.gain.setValueAtTime(0.24, now);
      swellLfo.connect(ampLfoGain);
      ampLfoGain.connect(waveGain.gain);

      waveSrc.connect(waveBp);
      waveBp.connect(waveGain);
      waveGain.connect(rigGain);

      const airSrc = ctx.createBufferSource();
      airSrc.buffer = this.pinkNoiseBuffer;
      airSrc.loop = true;

      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.setValueAtTime(1650, now);
      airBp.Q.setValueAtTime(1.1, now);

      const airLfo = ctx.createOscillator();
      const airLfoGain = ctx.createGain();
      airLfo.type = 'sine';
      airLfo.frequency.setValueAtTime(0.075, now);
      airLfoGain.gain.setValueAtTime(420, now);
      airLfo.connect(airLfoGain);
      airLfoGain.connect(airBp.frequency);

      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.22, now);

      airSrc.connect(airBp);
      airBp.connect(airGain);
      airGain.connect(rigGain);

      waveSrc.start(now);
      airSrc.start(now, 1.7);
      swellLfo.start(now);
      airLfo.start(now);

      rig.sources.push(waveSrc, airSrc, swellLfo, airLfo);
      rig.nodes.push(
        waveBp,
        waveGain,
        freqLfoGain,
        ampLfoGain,
        airBp,
        airLfoGain,
        airGain
      );
    } else if (preset === 'windchime') {
      const hushSrc = ctx.createBufferSource();
      hushSrc.buffer = this.pinkNoiseBuffer;
      hushSrc.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(480, now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1450, now);
      lp.Q.setValueAtTime(0.7, now);

      const windLfo = ctx.createOscillator();
      const windLfoGain = ctx.createGain();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.1, now);
      windLfoGain.gain.setValueAtTime(260, now);
      windLfo.connect(windLfoGain);
      windLfoGain.connect(lp.frequency);

      const hushGain = ctx.createGain();
      hushGain.gain.setValueAtTime(0.34, now);

      hushSrc.connect(hp);
      hp.connect(lp);
      lp.connect(hushGain);
      hushGain.connect(rigGain);

      hushSrc.start(now);
      windLfo.start(now);

      rig.sources.push(hushSrc, windLfo);
      rig.nodes.push(hp, lp, windLfoGain, hushGain);

      const chimeMidis = [81, 83, 86, 88, 90, 93, 95, 98];
      const triggerChimeNote = (midi: number, offsetSec: number, gainScale: number) => {
        if (rig.disposed || !this.ctx) return;
        const t = this.ctx.currentTime + offsetSec;
        const freq = midiToFreq(midi);
        const tail = 1.7 + Math.random() * 0.9;

        const fundamental = this.ctx.createOscillator();
        const harmonic = this.ctx.createOscillator();
        const shimmer = this.ctx.createOscillator();
        const harmonicGain = this.ctx.createGain();
        const shimmerGain = this.ctx.createGain();
        const amp = this.ctx.createGain();

        fundamental.type = 'sine';
        harmonic.type = 'sine';
        shimmer.type = 'sine';

        fundamental.frequency.setValueAtTime(freq, t);
        harmonic.frequency.setValueAtTime(freq * 2.756, t);
        shimmer.frequency.setValueAtTime(freq * 2.002, t);

        harmonicGain.gain.setValueAtTime(0.14, t);
        harmonicGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);

        shimmerGain.gain.setValueAtTime(0.09, t);
        shimmerGain.gain.exponentialRampToValueAtTime(0.0001, t + tail * 0.62);

        const peak = (0.085 + Math.random() * 0.045) * gainScale;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.008);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + tail);
        amp.gain.linearRampToValueAtTime(0.00001, t + tail + 0.03);

        fundamental.connect(amp);
        harmonic.connect(harmonicGain);
        harmonicGain.connect(amp);
        shimmer.connect(shimmerGain);
        shimmerGain.connect(amp);
        amp.connect(rigGain);

        fundamental.onended = () => {
          try {
            fundamental.disconnect();
            harmonic.disconnect();
            shimmer.disconnect();
            harmonicGain.disconnect();
            shimmerGain.disconnect();
            amp.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };

        fundamental.start(t);
        harmonic.start(t);
        shimmer.start(t);
        fundamental.stop(t + tail + 0.05);
        harmonic.stop(t + 0.62);
        shimmer.stop(t + tail * 0.65 + 0.05);
      };

      const scheduleChimeCluster = () => {
        if (rig.disposed) return;
        const count = Math.random() < 0.45 ? 1 : Math.random() < 0.78 ? 2 : 3;
        let offset = 0.02;
        for (let i = 0; i < count; i++) {
          const midi = chimeMidis[Math.floor(Math.random() * chimeMidis.length)];
          triggerChimeNote(midi, offset, 1 - i * 0.16);
          offset += 0.15 + Math.random() * 0.18;
        }
        scheduleRigTimer(1600 + Math.random() * 2600, scheduleChimeCluster);
      };

      scheduleRigTimer(360, scheduleChimeCluster);
    }

    return rig;
    } catch {
      this.teardownAmbienceRig(rig, 0.04);
      return null;
    }
  }
}

export const worldBgmEngine = new WorldBgmEngine();

/**
 * Smoothly attenuates world BGM & ambient beds to ~45% during dramatic cutscenes
 * or audio previews, and restores smoothly to 100% afterwards while respecting
 * current mute and user volume settings.
 */
export function setWorldBgmDucked(ducked: boolean, rampSec?: number, source?: string): void {
  worldBgmEngine.setDucked(ducked, rampSec, source);
}

/** Returns whether world BGM is currently ducked for a cutscene or preview. */
export function isWorldBgmDucked(): boolean {
  return worldBgmEngine.isDucked();
}
