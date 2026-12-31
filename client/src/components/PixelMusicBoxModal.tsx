import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { EDITION } from '../lib/editionConfig';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine } from '../lib/worldBgm';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

// ============================================================================
// Types & Constants
// ============================================================================

export interface PixelMusicBoxModalProps {
  open: boolean;
  onClose: () => void;
}

export type MusicBoxInstrument = 'musicbox' | 'piano' | 'guzheng' | 'chiptune';

interface PitchDef {
  readonly index: number;
  readonly label: string;
  readonly solfege: string;
  readonly freq: number;
  readonly activeBg: string;
  readonly activeBorder: string;
  readonly keyBadgeBg: string;
  readonly keyText: string;
}

interface InstrumentDef {
  readonly id: MusicBoxInstrument;
  readonly label: string;
  readonly icon: PixelUiIconName;
  readonly desc: string;
}

interface PresetDef {
  readonly id: string;
  readonly name: string;
  readonly icon: PixelUiIconName;
  readonly bpm: number;
  readonly instrument: MusicBoxInstrument;
  readonly rows: readonly string[];
}

interface SavedMusicBoxState {
  grid: boolean[][];
  instrument: MusicBoxInstrument;
  bpm: number;
  activePresetId: string | null;
}

const STORAGE_KEY = 'dongdong_musicbox_v1';
const NUM_PITCHES = 8;
const NUM_STEPS = 16;
const MIN_BPM = 72;
const MAX_BPM = 168;

/**
 * 8 warm pleasant pitches (high-to-low C5 diatonic/pentatonic scale):
 * E5, D5, C5, B4, A4, G4, E4, C4
 */
const PITCHES: readonly PitchDef[] = [
  {
    index: 0,
    label: 'E5',
    solfege: '3·',
    freq: 659.25,
    activeBg: 'linear-gradient(180deg, #fda4af 0%, #f43f5e 100%)',
    activeBorder: '#9f1239',
    keyBadgeBg: '#ffe4e6',
    keyText: '#9f1239',
  },
  {
    index: 1,
    label: 'D5',
    solfege: '2·',
    freq: 587.33,
    activeBg: 'linear-gradient(180deg, #fdba74 0%, #f97316 100%)',
    activeBorder: '#9a3412',
    keyBadgeBg: '#ffedd5',
    keyText: '#9a3412',
  },
  {
    index: 2,
    label: 'C5',
    solfege: '1·',
    freq: 523.25,
    activeBg: 'linear-gradient(180deg, #fde047 0%, #eab308 100%)',
    activeBorder: '#854d0e',
    keyBadgeBg: '#fef9c3',
    keyText: '#854d0e',
  },
  {
    index: 3,
    label: 'B4',
    solfege: '7',
    freq: 493.88,
    activeBg: 'linear-gradient(180deg, #bef264 0%, #84cc16 100%)',
    activeBorder: '#3f6212',
    keyBadgeBg: '#ecfccb',
    keyText: '#3f6212',
  },
  {
    index: 4,
    label: 'A4',
    solfege: '6',
    freq: 440.0,
    activeBg: 'linear-gradient(180deg, #6ee7b7 0%, #10b981 100%)',
    activeBorder: '#065f46',
    keyBadgeBg: '#d1fae5',
    keyText: '#065f46',
  },
  {
    index: 5,
    label: 'G4',
    solfege: '5',
    freq: 392.0,
    activeBg: 'linear-gradient(180deg, #7dd3fc 0%, #0ea5e9 100%)',
    activeBorder: '#075985',
    keyBadgeBg: '#e0f2fe',
    keyText: '#075985',
  },
  {
    index: 6,
    label: 'E4',
    solfege: '3',
    freq: 329.63,
    activeBg: 'linear-gradient(180deg, #a5b4fc 0%, #6366f1 100%)',
    activeBorder: '#3730a3',
    keyBadgeBg: '#e0e7ff',
    keyText: '#3730a3',
  },
  {
    index: 7,
    label: 'C4',
    solfege: '1',
    freq: 261.63,
    activeBg: 'linear-gradient(180deg, #d8b4fe 0%, #a855f7 100%)',
    activeBorder: '#6b21a8',
    keyBadgeBg: '#f3e8ff',
    keyText: '#6b21a8',
  },
];

const INSTRUMENTS: readonly InstrumentDef[] = [
  {
    id: 'musicbox',
    label: '水晶八音盒',
    icon: 'musicbox',
    desc: '清脆发条拨片与泛音铃响',
  },
  {
    id: 'piano',
    label: '暖木钢琴',
    icon: 'music',
    desc: '柔和毡锤木质温暖共鸣',
  },
  {
    id: 'guzheng',
    label: '东方古筝',
    icon: 'jukebox',
    desc: '丝弦拨奏与悠扬揉弦余韵',
  },
  {
    id: 'chiptune',
    label: '8-bit 芯片',
    icon: 'gamepad',
    desc: '经典掌机方波复古琶音',
  },
];

const PRESETS: readonly PresetDef[] = [
  {
    id: 'stardew_morning',
    name: '绒谷晨曲',
    icon: 'sun',
    bpm: 112,
    instrument: 'musicbox',
    rows: [
      '..x........x....', // E5
      '...x........x...', // D5
      '.x..x.....x...x.', // C5
      '.............x..', // B4
      '.....x...x......', // A4
      'x.....x.x...x...', // G4
      '..x....x..x...x.', // E4
      'x...x...x.....x.', // C4
    ],
  },
  {
    id: 'sakura_teahouse',
    name: '樱花茶室',
    icon: 'spring',
    bpm: 96,
    instrument: 'guzheng',
    rows: [
      '....x.....x.....', // E5
      '..x..x...x.x....', // D5
      'x.....x.x...x...', // C5
      '................', // B4 (pure pentatonic)
      '.x.x...x.....x..', // A4
      '....x.....x...x.', // G4
      '..x...x.....x...', // E4
      'x.......x.......', // C4
    ],
  },
  {
    id: 'forest_train',
    name: '森林小火车',
    icon: 'compass',
    bpm: 126,
    instrument: 'piano',
    rows: [
      '..x...x.x.......', // E5
      '...x.....x..x...', // D5
      'x...x..x..x..xx.', // C5
      '...............x', // B4
      '.....x.....x....', // A4
      '.x.......x..x...', // G4
      '..x...x...x...x.', // E4
      'x...x...x.....x.', // C4
    ],
  },
  {
    id: 'night_market',
    name: '夜市灯火',
    icon: 'firework',
    bpm: 120,
    instrument: 'musicbox',
    rows: [
      'x..x..x..x..x...', // E5
      '..x..x....x..x..', // D5
      '.x..x...x..x....', // C5
      '.......x......x.', // B4
      '....x.......x...', // A4
      '..x...x.x.x...x.', // G4
      'x...x...........', // E4
      'x.......x.......', // C4
    ],
  },
  {
    id: 'pixel_adventure',
    name: '像素冒险曲',
    icon: 'sword',
    bpm: 138,
    instrument: 'chiptune',
    rows: [
      '..x...x..x.x....', // E5
      '.....x.x....x...', // D5
      'x..x....x.x...x.', // C5
      '....x........x..', // B4
      '........x.x.....', // A4
      '.x..x.x.....x..x', // G4
      '..x.....x.....x.', // E4
      'x.............x.', // C4
    ],
  },
];

// ============================================================================
// Grid Helpers & LocalStorage Persistence
// ============================================================================

function createEmptyGrid(): boolean[][] {
  return Array.from({ length: NUM_PITCHES }, () =>
    Array.from({ length: NUM_STEPS }, () => false)
  );
}

function parsePatternRows(rows: readonly string[]): boolean[][] {
  return Array.from({ length: NUM_PITCHES }, (_, r) => {
    const str = rows[r] ?? '';
    return Array.from({ length: NUM_STEPS }, (_, c) => str[c] === 'x' || str[c] === '1');
  });
}

function cloneGrid(grid: readonly (readonly boolean[])[]): boolean[][] {
  return grid.map((row) => [...row]);
}

function clampBpm(value: number): number {
  if (!Number.isFinite(value)) return 112;
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value)));
}

function isValidInstrument(val: unknown): val is MusicBoxInstrument {
  return (
    val === 'musicbox' ||
    val === 'piano' ||
    val === 'guzheng' ||
    val === 'chiptune'
  );
}

function loadSavedState(): SavedMusicBoxState {
  const fallbackPreset = PRESETS[0];
  const fallback: SavedMusicBoxState = {
    grid: parsePatternRows(fallbackPreset.rows),
    instrument: fallbackPreset.instrument,
    bpm: fallbackPreset.bpm,
    activePresetId: fallbackPreset.id,
  };

  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedMusicBoxState>;

    if (
      !Array.isArray(parsed.grid) ||
      parsed.grid.length !== NUM_PITCHES ||
      !parsed.grid.every(
        (row) =>
          Array.isArray(row) &&
          row.length === NUM_STEPS &&
          row.every((cell) => typeof cell === 'boolean')
      )
    ) {
      return fallback;
    }

    const validActivePresetId =
      typeof parsed.activePresetId === 'string' &&
      PRESETS.some((preset) => preset.id === parsed.activePresetId)
        ? parsed.activePresetId
        : null;

    return {
      grid: cloneGrid(parsed.grid),
      instrument: isValidInstrument(parsed.instrument)
        ? parsed.instrument
        : fallback.instrument,
      bpm: typeof parsed.bpm === 'number' ? clampBpm(parsed.bpm) : fallback.bpm,
      activePresetId: validActivePresetId,
    };
  } catch {
    return fallback;
  }
}

function readRawSavedState(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function serializeState(state: SavedMusicBoxState): string {
  return JSON.stringify(state);
}

function persistState(state: SavedMusicBoxState): { ok: boolean; serialized: string } {
  const serialized = serializeState(state);
  if (typeof window === 'undefined') return { ok: true, serialized };
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
    return { ok: true, serialized };
  } catch {
    return { ok: false, serialized };
  }
}

/**
 * Generates a musical, consonant harmonic pentatonic melody on the 16x8 grid
 * (uses E5, D5, C5, A4, G4, E4, C4 for guaranteed pleasant warmth).
 */
function generatePleasantPentatonicGrid(): boolean[][] {
  const grid = createEmptyGrid();

  // Pure pentatonic melody indices (avoiding B4 index 3 for smooth consonance)
  const melodyPool = [0, 1, 2, 4, 5]; // E5, D5, C5, A4, G4
  // Supportive warm bass progressions across the 4 beats (4 steps per beat)
  const bassProgressions: readonly (readonly number[])[] = [
    [7, 4, 6, 5], // C4 -> A4 -> E4 -> G4
    [7, 5, 4, 5], // C4 -> G4 -> A4 -> G4
    [7, 6, 4, 5], // C4 -> E4 -> A4 -> G4
    [7, 7, 5, 7], // C4 -> C4 -> G4 -> C4
  ];

  const bassProg =
    bassProgressions[Math.floor(Math.random() * bassProgressions.length)];

  // Lay down warm bass pulse on beat downbeats (+ occasional gentle upbeat)
  for (let beat = 0; beat < 4; beat++) {
    const startStep = beat * 4;
    const bassRow = bassProg[beat];
    grid[bassRow][startStep] = true;
    // Add soft rhythmic accompaniment on the 3rd step of alternating beats
    if (beat % 2 === 0 && Math.random() < 0.72) {
      const supportRow = bassRow === 7 ? 6 : 5; // E4 or G4
      grid[supportRow][startStep + 2] = true;
    } else if (beat === 3 && Math.random() < 0.65) {
      grid[7][14] = true; // Warm C4 cadence
    }
  }

  // Generate lyrical call-and-response melody contour
  let prevIdx = Math.floor(Math.random() * 3); // Start in upper-mid (E5, D5, C5)
  for (let step = 0; step < NUM_STEPS; step++) {
    const isBeatStart = step % 4 === 0;
    const isCadence = step === 14;
    const isRestStep = step === 15;

    if (isRestStep) {
      // Leave final step open most of the time for natural breathing
      if (Math.random() < 0.25) {
        grid[5][step] = true; // Gentle G4 pickup
      }
      continue;
    }

    if (isCadence) {
      // Resolve warmly to C5 (index 2) or G4 (index 5)
      grid[Math.random() < 0.75 ? 2 : 5][step] = true;
      continue;
    }

    const density = isBeatStart ? 0.92 : step % 2 === 0 ? 0.78 : 0.44;
    if (Math.random() < density) {
      // Smooth stepwise motion along the pentatonic pool
      const delta = Math.floor(Math.random() * 3) - 1; // -1, 0, +1
      prevIdx = Math.max(0, Math.min(melodyPool.length - 1, prevIdx + delta));
      const row = melodyPool[prevIdx];
      grid[row][step] = true;

      // Occasional sparkling harmonic dyad on strong beats
      if (isBeatStart && Math.random() < 0.28 && row <= 2) {
        const harmonyRow = row === 0 ? 2 : 5; // E5+C5 or D5/C5+G4
        grid[harmonyRow][step] = true;
      }
    }
  }

  return grid;
}

function getTempoLabel(bpm: number): string {
  if (bpm < 92) return '悠闲摇篮';
  if (bpm < 116) return '暖阳漫步';
  if (bpm < 136) return '轻快田园';
  return '活力芯片';
}

// ============================================================================
// Pure Web Audio API Multi-Instrument Studio Synthesizer
// ============================================================================

function cancelAndHoldParam(param: AudioParam, now: number): void {
  const holdable = param as AudioParam & {
    cancelAndHoldAtTime?: (cancelTime: number) => AudioParam;
  };
  if (typeof holdable.cancelAndHoldAtTime === 'function') {
    holdable.cancelAndHoldAtTime(now);
  } else {
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
  }
}

interface ActiveMusicBoxVoice {
  sources: AudioScheduledSourceNode[];
  ampGain: GainNode;
  cleanup: () => void;
}

class MusicBoxSynthEngine {
  private static readonly DEFAULT_ECHO_FEEDBACK = 0.26;
  private static readonly DEFAULT_ECHO_RETURN = 1.0;
  private static readonly MAX_ACTIVE_VOICES = 32;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private dryGain: GainNode | null = null;
  private echoInput: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoLowpass: BiquadFilterNode | null = null;
  private echoReturn: GainNode | null = null;
  private echoSilenced = false;
  private echoMutedUntil = 0;
  private activeNodes = new Set<AudioScheduledSourceNode>();
  private activeVoices = new Set<ActiveMusicBoxVoice>();
  private activeVoiceCleanups = new Set<() => void>();
  private pendingFadeCleanups = new Map<number, () => void>();
  private stateChangeListeners = new Set<(state: AudioContextState) => void>();
  private ctxStateChangeCleanup: (() => void) | null = null;
  private sfxVolumeListenerCleanup: (() => void) | null = null;
  private bgmUnsub: (() => void) | null = null;

  constructor() {
    this.bindSfxVolumeListener();
    this.bindBgmListener();
  }

  public computeMasterGain(): number {
    if (worldBgmEngine.hasExternalMuteOtherThan('music_box', 'rf_bard')) return 0;
    const sfxVol = soundEngine.getEffectiveSfxVolume();
    if (!Number.isFinite(sfxVol) || sfxVol <= 0.001) return 0;
    return Math.max(0, Math.min(1, sfxVol)) * 0.78;
  }

  private bindBgmListener(): void {
    if (this.bgmUnsub) return;
    this.bgmUnsub = worldBgmEngine.subscribe(() => {
      this.syncMasterGain();
    });
  }

  private bindSfxVolumeListener(): void {
    if (typeof window === 'undefined' || this.sfxVolumeListenerCleanup) return;
    const onSfxVolumeChanged = () => {
      this.syncMasterGain();
    };
    window.addEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
    this.sfxVolumeListenerCleanup = () => {
      window.removeEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
    };
  }

  public syncMasterGain(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    const target = this.computeMasterGain();
    const now = this.ctx.currentTime;
    try {
      const holdable = this.masterGain.gain as AudioParam & {
        cancelAndHoldAtTime?: (cancelTime: number) => AudioParam;
      };
      if (typeof holdable.cancelAndHoldAtTime === 'function') {
        holdable.cancelAndHoldAtTime(now);
      } else {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      }
      this.masterGain.gain.linearRampToValueAtTime(target, now + 0.035);
    } catch {
      try {
        this.masterGain.gain.setValueAtTime(target, now);
      } catch {
        // Ignore closed AudioContext races
      }
    }
  }

  public ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioCtx();
        const master = ctx.createGain();
        master.gain.value = this.computeMasterGain();

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 4;
        comp.attack.value = 0.004;
        comp.release.value = 0.14;

        const dry = ctx.createGain();
        dry.gain.value = 0.9;

        // Warm cozy wooden-box hall echo
        const echoIn = ctx.createGain();
        echoIn.gain.value = 0.24;
        const delay = ctx.createDelay(0.6);
        delay.delayTime.value = 0.21;
        const feedback = ctx.createGain();
        feedback.gain.value = MusicBoxSynthEngine.DEFAULT_ECHO_FEEDBACK;
        const echoLp = ctx.createBiquadFilter();
        echoLp.type = 'lowpass';
        echoLp.frequency.value = 2600;
        const echoReturn = ctx.createGain();
        echoReturn.gain.value = MusicBoxSynthEngine.DEFAULT_ECHO_RETURN;

        dry.connect(comp);
        echoIn.connect(delay);
        delay.connect(echoLp);
        echoLp.connect(feedback);
        feedback.connect(delay);
        echoLp.connect(echoReturn);
        echoReturn.connect(comp);

        comp.connect(master);
        master.connect(ctx.destination);

        this.ctx = ctx;
        this.masterGain = master;
        this.compressor = comp;
        this.dryGain = dry;
        this.echoInput = echoIn;
        this.echoDelay = delay;
        this.echoFeedback = feedback;
        this.echoLowpass = echoLp;
        this.echoReturn = echoReturn;
        this.echoSilenced = false;
        this.echoMutedUntil = 0;

        if (this.ctxStateChangeCleanup) {
          this.ctxStateChangeCleanup();
          this.ctxStateChangeCleanup = null;
        }
        const boundCtx = ctx;
        const onCtxStateChange = () => {
          if (this.ctx !== boundCtx) return;
          const nextState = boundCtx.state;
          for (const listener of Array.from(this.stateChangeListeners)) {
            try {
              listener(nextState);
            } catch {
              // Ignore listener errors
            }
          }
        };
        boundCtx.addEventListener('statechange', onCtxStateChange);
        this.ctxStateChangeCleanup = () => {
          boundCtx.removeEventListener('statechange', onCtxStateChange);
        };
      } catch {
        ctx?.close().catch(() => {});
        this.ctx = null;
        this.masterGain = null;
        this.compressor = null;
        this.dryGain = null;
        this.echoInput = null;
        this.echoDelay = null;
        this.echoFeedback = null;
        this.echoLowpass = null;
        this.echoReturn = null;
        return null;
      }
    }

    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')
    ) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public onStateChange(listener: (state: AudioContextState) => void): () => void {
    this.stateChangeListeners.add(listener);
    return () => {
      this.stateChangeListeners.delete(listener);
    };
  }

  public getCurrentTime(): number {
    const ctx = this.ensureContext();
    return ctx ? ctx.currentTime : 0;
  }

  private evictOldestVoice(): void {
    const oldest = this.activeVoices.values().next().value;
    if (!oldest) return;
    this.activeVoices.delete(oldest);
    this.activeVoiceCleanups.delete(oldest.cleanup);

    const ctx = this.ctx;
    if (ctx && ctx.state === 'running') {
      const now = ctx.currentTime;
      const fadeSec = 0.01;
      const stopAt = now + fadeSec + 0.002;
      try {
        cancelAndHoldParam(oldest.ampGain.gain, now);
        oldest.ampGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      } catch {
        // Ignore AudioParam races
      }
      for (const src of oldest.sources) {
        this.activeNodes.delete(src);
        try {
          src.stop(stopAt);
        } catch {
          // Already stopped
        }
      }
      if (typeof window !== 'undefined') {
        const timerId = window.setTimeout(() => {
          this.pendingFadeCleanups.delete(timerId);
          oldest.cleanup();
        }, 30);
        this.pendingFadeCleanups.set(timerId, oldest.cleanup);
      } else {
        oldest.cleanup();
      }
      return;
    }

    const now = ctx && ctx.state !== 'closed' ? ctx.currentTime : 0;
    for (const src of oldest.sources) {
      this.activeNodes.delete(src);
      try {
        src.stop(now);
      } catch {
        // Already stopped
      }
    }
    oldest.cleanup();
  }

  private registerVoice(
    sources: AudioScheduledSourceNode[],
    allNodes: AudioNode[],
    longestSource: AudioScheduledSourceNode,
    ampGain: GainNode
  ): void {
    while (this.activeVoices.size >= MusicBoxSynthEngine.MAX_ACTIVE_VOICES) {
      this.evictOldestVoice();
    }

    let cleaned = false;
    const voice: ActiveMusicBoxVoice = {
      sources,
      ampGain,
      cleanup: () => {
        if (cleaned) return;
        cleaned = true;
        this.activeVoices.delete(voice);
        this.activeVoiceCleanups.delete(voice.cleanup);
        for (const src of sources) {
          this.activeNodes.delete(src);
        }
        for (const node of allNodes) {
          try {
            node.disconnect();
          } catch {
            // Ignore disconnect errors
          }
        }
      },
    };
    this.activeVoices.add(voice);
    this.activeVoiceCleanups.add(voice.cleanup);
    for (const src of sources) {
      this.activeNodes.add(src);
      if (src !== longestSource) {
        src.onended = () => {
          this.activeNodes.delete(src);
          try {
            src.disconnect();
          } catch {
            // Ignore disconnect errors
          }
        };
      }
    }
    longestSource.onended = voice.cleanup;
  }

  public stopAllNotes(immediate = false): void {
    const ctx = this.ctx;
    const canRamp = !immediate && Boolean(ctx && ctx.state === 'running');
    if (!canRamp || !ctx) {
      const now = ctx && ctx.state !== 'closed' ? ctx.currentTime : 0;
      if (ctx && ctx.state !== 'closed') {
        if (this.echoFeedback) {
          try {
            cancelAndHoldParam(this.echoFeedback.gain, now);
            this.echoFeedback.gain.setValueAtTime(0.0001, now);
            this.echoSilenced = true;
            this.echoMutedUntil = now;
          } catch {
            // Ignore AudioParam races
          }
        }
        if (this.echoReturn) {
          try {
            cancelAndHoldParam(this.echoReturn.gain, now);
            this.echoReturn.gain.setValueAtTime(0.0001, now);
            this.echoSilenced = true;
            this.echoMutedUntil = now;
          } catch {
            // Ignore AudioParam races
          }
        }
      }
      for (const [timerId, cleanup] of Array.from(this.pendingFadeCleanups.entries())) {
        if (typeof window !== 'undefined') {
          window.clearTimeout(timerId);
        }
        this.pendingFadeCleanups.delete(timerId);
        cleanup();
      }
      for (const node of Array.from(this.activeNodes)) {
        try {
          node.stop(now);
        } catch {
          // Already stopped
        }
        try {
          node.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
      this.activeNodes.clear();
      this.activeVoices.clear();
      for (const cleanup of Array.from(this.activeVoiceCleanups)) {
        cleanup();
      }
      this.activeVoiceCleanups.clear();
      return;
    }

    const now = ctx.currentTime;
    const fadeSec = 0.015;
    const stopAt = now + fadeSec + 0.003;

    // Smoothly drain echo feedback & wet return over 15ms so Stop is both DC-click-free and ghost-echo-free
    if (this.echoFeedback) {
      try {
        cancelAndHoldParam(this.echoFeedback.gain, now);
        this.echoFeedback.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        this.echoSilenced = true;
        this.echoMutedUntil = stopAt;
      } catch {
        // Ignore AudioParam races
      }
    }
    if (this.echoReturn) {
      try {
        cancelAndHoldParam(this.echoReturn.gain, now);
        this.echoReturn.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        this.echoSilenced = true;
        this.echoMutedUntil = stopAt;
      } catch {
        // Ignore AudioParam races
      }
    }

    const voices = Array.from(this.activeVoices);
    this.activeVoices.clear();
    const handledSources = new Set<AudioScheduledSourceNode>();

    for (const voice of voices) {
      this.activeVoiceCleanups.delete(voice.cleanup);
      try {
        cancelAndHoldParam(voice.ampGain.gain, now);
        voice.ampGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      } catch {
        // Ignore AudioParam races
      }
      for (const src of voice.sources) {
        handledSources.add(src);
        this.activeNodes.delete(src);
        try {
          src.stop(stopAt);
        } catch {
          // Already stopped
        }
      }
      if (typeof window !== 'undefined') {
        const timerId = window.setTimeout(() => {
          this.pendingFadeCleanups.delete(timerId);
          voice.cleanup();
        }, 45);
        this.pendingFadeCleanups.set(timerId, voice.cleanup);
      } else {
        voice.cleanup();
      }
    }

    for (const node of Array.from(this.activeNodes)) {
      if (handledSources.has(node)) continue;
      this.activeNodes.delete(node);
      try {
        node.stop(stopAt);
      } catch {
        // Already stopped
      }
    }
    for (const cleanup of Array.from(this.activeVoiceCleanups)) {
      cleanup();
    }
    this.activeVoiceCleanups.clear();
  }

  public dispose(): void {
    if (this.bgmUnsub) {
      try {
        this.bgmUnsub();
      } catch {
        // ignore
      }
      this.bgmUnsub = null;
    }
    if (this.sfxVolumeListenerCleanup) {
      this.sfxVolumeListenerCleanup();
      this.sfxVolumeListenerCleanup = null;
    }
    if (this.ctxStateChangeCleanup) {
      this.ctxStateChangeCleanup();
      this.ctxStateChangeCleanup = null;
    }
    this.stateChangeListeners.clear();
    this.stopAllNotes(true);
    const nodesToDisconnect: Array<AudioNode | null> = [
      this.echoReturn,
      this.echoFeedback,
      this.echoDelay,
      this.echoLowpass,
      this.echoInput,
      this.dryGain,
      this.compressor,
      this.masterGain,
    ];
    if (this.masterGain && this.ctx && this.ctx.state !== 'closed') {
      try {
        this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      } catch {
        // Ignore ramp errors during teardown
      }
    }
    for (const node of nodesToDisconnect) {
      if (!node) continue;
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    const ctxToClose = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.dryGain = null;
    this.echoInput = null;
    this.echoDelay = null;
    this.echoFeedback = null;
    this.echoLowpass = null;
    this.echoReturn = null;
    this.echoSilenced = false;
    this.echoMutedUntil = 0;
    if (ctxToClose && ctxToClose.state !== 'closed') {
      ctxToClose.close().catch(() => {});
    }
  }

  public playNote(
    instrument: MusicBoxInstrument,
    freq: number,
    when?: number,
    polyphonyCount = 1
  ): void {
    if (!Number.isFinite(freq) || freq <= 0) return;
    if (this.computeMasterGain() <= 0.0001) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain || !this.echoInput) return;

    const triggerNote = (activeCtx: AudioContext, targetWhen?: number) => {
      if (!Number.isFinite(freq) || freq <= 0) return;
      if (activeCtx !== this.ctx || activeCtx.state !== 'running') return;
      if (!this.dryGain || !this.echoInput) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (this.computeMasterGain() <= 0.0001) return;

      const safeTargetWhen =
        targetWhen !== undefined && Number.isFinite(targetWhen) ? targetWhen : undefined;
      const startTime = Math.max(
        activeCtx.currentTime + 0.002,
        safeTargetWhen ?? activeCtx.currentTime + 0.004
      );
      if (this.echoSilenced) {
        this.echoSilenced = false;
        const now = activeCtx.currentTime;
        const restoreAt = Math.max(now, this.echoMutedUntil);
        const restoreParam = (param: AudioParam, target: number) => {
          try {
            if (restoreAt <= now + 0.001) {
              cancelAndHoldParam(param, now);
              param.linearRampToValueAtTime(target, now + 0.015);
            } else {
              param.setValueAtTime(0.0001, restoreAt);
              param.linearRampToValueAtTime(target, restoreAt + 0.015);
            }
          } catch {
            // Ignore AudioParam races
          }
        };
        if (this.echoFeedback) {
          restoreParam(this.echoFeedback.gain, MusicBoxSynthEngine.DEFAULT_ECHO_FEEDBACK);
        }
        if (this.echoReturn) {
          restoreParam(this.echoReturn.gain, MusicBoxSynthEngine.DEFAULT_ECHO_RETURN);
        }
      }
      const polyScale = 1 / Math.sqrt(Math.max(1, polyphonyCount));

      switch (instrument) {
        case 'musicbox':
          this.synthMusicBox(activeCtx, freq, startTime, polyScale);
          break;
        case 'piano':
          this.synthPiano(activeCtx, freq, startTime, polyScale);
          break;
        case 'guzheng':
          this.synthGuzheng(activeCtx, freq, startTime, polyScale);
          break;
        case 'chiptune':
          this.synthChiptune(activeCtx, freq, startTime, polyScale);
          break;
      }
    };

    if (ctx.state !== 'running') {
      // Drop scheduled sequencer notes while AudioContext is suspended/interrupted
      if (when !== undefined) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
        ctx
          .resume()
          .then(() => {
            if (ctx.state === 'running' && !(typeof document !== 'undefined' && document.hidden)) {
              triggerNote(ctx, undefined);
            }
          })
          .catch(() => {});
      }
      return;
    }

    triggerNote(ctx, when);
  }

  /**
   * 水晶八音盒 — bright triangle + shimmer harmonic overtone + bell decay
   */
  private synthMusicBox(
    ctx: AudioContext,
    freq: number,
    t: number,
    polyScale: number
  ): void {
    if (!this.dryGain || !this.echoInput) return;
    const createdSources: AudioScheduledSourceNode[] = [];
    const createdNodes: AudioNode[] = [];
    try {
      const tail = 1.15;
      const baseVol = Math.max(0.0005, 0.24 * polyScale);

      // Fundamental bright triangle tine
      const osc1 = ctx.createOscillator();
      createdSources.push(osc1);
      createdNodes.push(osc1);
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, t);

      // Shimmering 2nd harmonic sine overtone
      const osc2 = ctx.createOscillator();
      createdSources.push(osc2);
      createdNodes.push(osc2);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, t);
      const g2 = ctx.createGain();
      createdNodes.push(g2);
      g2.gain.setValueAtTime(0.32, t);
      g2.gain.exponentialRampToValueAtTime(0.02, t + 0.55);

      // Crisp metallic music-box tine ping (3.99x slight inharmonic sparkle)
      const oscPing = ctx.createOscillator();
      createdSources.push(oscPing);
      createdNodes.push(oscPing);
      oscPing.type = 'sine';
      oscPing.frequency.setValueAtTime(freq * 4, t);
      const gPing = ctx.createGain();
      createdNodes.push(gPing);
      gPing.gain.setValueAtTime(0.14, t);
      gPing.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);

      const amp = ctx.createGain();
      createdNodes.push(amp);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(baseVol, t + 0.005);
      amp.gain.exponentialRampToValueAtTime(baseVol * 0.34, t + 0.22);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      osc1.connect(amp);
      osc2.connect(g2);
      g2.connect(amp);
      oscPing.connect(gPing);
      gPing.connect(amp);

      amp.connect(this.dryGain);
      amp.connect(this.echoInput);

      osc1.start(t);
      osc2.start(t);
      oscPing.start(t);
      osc1.stop(t + tail + 0.04);
      osc2.stop(t + tail + 0.04);
      oscPing.stop(t + 0.12);

      this.registerVoice([osc1, osc2, oscPing], [osc1, osc2, oscPing, g2, gPing, amp], osc1, amp);
    } catch {
      for (const src of createdSources) {
        try {
          src.stop();
        } catch {
          // ignore
        }
      }
      for (const node of createdNodes) {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
    }
  }

  /**
   * 暖木钢琴 — warm low-passed triangle/sine blend + soft hammer transient
   */
  private synthPiano(
    ctx: AudioContext,
    freq: number,
    t: number,
    polyScale: number
  ): void {
    if (!this.dryGain || !this.echoInput) return;
    const createdSources: AudioScheduledSourceNode[] = [];
    const createdNodes: AudioNode[] = [];
    try {
      const tail = 1.05;
      const baseVol = Math.max(0.0005, 0.28 * polyScale);

      const oscBody = ctx.createOscillator();
      createdSources.push(oscBody);
      createdNodes.push(oscBody);
      oscBody.type = 'triangle';
      oscBody.frequency.setValueAtTime(freq, t);

      const oscWarm = ctx.createOscillator();
      createdSources.push(oscWarm);
      createdNodes.push(oscWarm);
      oscWarm.type = 'sine';
      oscWarm.frequency.setValueAtTime(freq * 2, t);
      oscWarm.detune.setValueAtTime(3.5, t);
      const gWarm = ctx.createGain();
      createdNodes.push(gWarm);
      gWarm.gain.value = 0.26;

      // Soft felt hammer transient
      const oscHammer = ctx.createOscillator();
      createdSources.push(oscHammer);
      createdNodes.push(oscHammer);
      oscHammer.type = 'triangle';
      oscHammer.frequency.setValueAtTime(freq * 3, t);
      const gHammer = ctx.createGain();
      createdNodes.push(gHammer);
      gHammer.gain.setValueAtTime(0.18, t);
      gHammer.gain.exponentialRampToValueAtTime(0.0005, t + 0.024);

      const lp = ctx.createBiquadFilter();
      createdNodes.push(lp);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(3400, freq * 5.2), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(500, freq * 1.8), t + tail * 0.72);
      lp.Q.value = 0.7;

      const amp = ctx.createGain();
      createdNodes.push(amp);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(baseVol, t + 0.011);
      amp.gain.exponentialRampToValueAtTime(baseVol * 0.44, t + 0.28);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      oscBody.connect(lp);
      oscWarm.connect(gWarm);
      gWarm.connect(lp);
      oscHammer.connect(gHammer);
      gHammer.connect(lp);
      lp.connect(amp);

      amp.connect(this.dryGain);
      amp.connect(this.echoInput);

      oscBody.start(t);
      oscWarm.start(t);
      oscHammer.start(t);
      oscBody.stop(t + tail + 0.04);
      oscWarm.stop(t + tail + 0.04);
      oscHammer.stop(t + 0.035);

      this.registerVoice(
        [oscBody, oscWarm, oscHammer],
        [oscBody, oscWarm, oscHammer, gWarm, gHammer, lp, amp],
        oscBody,
        amp
      );
    } catch {
      for (const src of createdSources) {
        try {
          src.stop();
        } catch {
          // ignore
        }
      }
      for (const node of createdNodes) {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
    }
  }

  /**
   * 东方古筝 — plucked sawtooth-to-lowpass filter sweep with gentle pitch vibrato
   */
  private synthGuzheng(
    ctx: AudioContext,
    freq: number,
    t: number,
    polyScale: number
  ): void {
    if (!this.dryGain || !this.echoInput) return;
    const createdSources: AudioScheduledSourceNode[] = [];
    const createdNodes: AudioNode[] = [];
    try {
      const tail = 1.35;
      const baseVol = Math.max(0.0005, 0.23 * polyScale);

      const oscPluck = ctx.createOscillator();
      createdSources.push(oscPluck);
      createdNodes.push(oscPluck);
      oscPluck.type = 'sawtooth';
      // Expressive initial string tension pluck bend
      oscPluck.frequency.setValueAtTime(freq * 1.015, t);
      oscPluck.frequency.exponentialRampToValueAtTime(freq, t + 0.026);

      const oscSilk = ctx.createOscillator();
      createdSources.push(oscSilk);
      createdNodes.push(oscSilk);
      oscSilk.type = 'triangle';
      oscSilk.frequency.setValueAtTime(freq, t);
      const gSilk = ctx.createGain();
      createdNodes.push(gSilk);
      gSilk.gain.value = 0.45;

      // Gentle delayed silk-string vibrato (揉弦)
      const lfo = ctx.createOscillator();
      createdSources.push(lfo);
      createdNodes.push(lfo);
      lfo.type = 'sine';
      lfo.frequency.value = 5.3;
      const lfoGain = ctx.createGain();
      createdNodes.push(lfoGain);
      lfoGain.gain.setValueAtTime(0.0001, t);
      lfoGain.gain.linearRampToValueAtTime(freq * 0.0065, t + 0.16);
      lfoGain.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      lfo.connect(lfoGain);
      lfoGain.connect(oscPluck.frequency);
      lfoGain.connect(oscSilk.frequency);

      // Classic plucked lowpass filter sweep
      const lp = ctx.createBiquadFilter();
      createdNodes.push(lp);
      lp.type = 'lowpass';
      lp.Q.value = 1.6;
      lp.frequency.setValueAtTime(Math.min(5200, freq * 8.4), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(580, freq * 1.75), t + tail * 0.65);

      const amp = ctx.createGain();
      createdNodes.push(amp);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(baseVol, t + 0.005);
      amp.gain.exponentialRampToValueAtTime(baseVol * 0.36, t + 0.24);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      oscPluck.connect(lp);
      oscSilk.connect(gSilk);
      gSilk.connect(lp);
      lp.connect(amp);

      amp.connect(this.dryGain);
      amp.connect(this.echoInput);

      oscPluck.start(t);
      oscSilk.start(t);
      lfo.start(t);
      oscPluck.stop(t + tail + 0.05);
      oscSilk.stop(t + tail + 0.05);
      lfo.stop(t + tail + 0.05);

      this.registerVoice(
        [oscPluck, oscSilk, lfo],
        [oscPluck, oscSilk, lfo, gSilk, lfoGain, lp, amp],
        oscPluck,
        amp
      );
    } catch {
      for (const src of createdSources) {
        try {
          src.stop();
        } catch {
          // ignore
        }
      }
      for (const node of createdNodes) {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
    }
  }

  /**
   * 8-bit 芯片 — classic crisp square-wave arpeggio timbre
   */
  private synthChiptune(
    ctx: AudioContext,
    freq: number,
    t: number,
    polyScale: number
  ): void {
    if (!this.dryGain) return;
    const createdSources: AudioScheduledSourceNode[] = [];
    const createdNodes: AudioNode[] = [];
    try {
      const tail = 0.28;
      const baseVol = Math.max(0.0005, 0.16 * polyScale);

      const oscSq = ctx.createOscillator();
      createdSources.push(oscSq);
      createdNodes.push(oscSq);
      oscSq.type = 'square';
      // Brief crisp NES-style octave-sparkle chirp on attack
      oscSq.frequency.setValueAtTime(freq, t);
      oscSq.frequency.setValueAtTime(freq * 1.5, t + 0.022);
      oscSq.frequency.setValueAtTime(freq, t + 0.042);

      const oscSub = ctx.createOscillator();
      createdSources.push(oscSub);
      createdNodes.push(oscSub);
      oscSub.type = 'triangle';
      oscSub.frequency.setValueAtTime(freq, t);
      const gSub = ctx.createGain();
      createdNodes.push(gSub);
      gSub.gain.value = 0.35;

      // Subtle smoothing filter so square highs stay cozy and never harsh
      const lp = ctx.createBiquadFilter();
      createdNodes.push(lp);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(4600, freq * 7.2), t);

      const amp = ctx.createGain();
      createdNodes.push(amp);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(baseVol, t + 0.004);
      amp.gain.setValueAtTime(baseVol * 0.78, t + 0.09);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      oscSq.connect(lp);
      oscSub.connect(gSub);
      gSub.connect(lp);
      lp.connect(amp);
      amp.connect(this.dryGain);

      oscSq.start(t);
      oscSub.start(t);
      oscSq.stop(t + tail + 0.03);
      oscSub.stop(t + tail + 0.03);

      this.registerVoice([oscSq, oscSub], [oscSq, oscSub, gSub, lp, amp], oscSq, amp);
    } catch {
      for (const src of createdSources) {
        try {
          src.stop();
        } catch {
          // ignore
        }
      }
      for (const node of createdNodes) {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
    }
  }
}

// ============================================================================
// Component
// ============================================================================

export function PixelMusicBoxModal({
  open,
  onClose,
}: PixelMusicBoxModalProps) {
  const initialState = useMemo(() => loadSavedState(), []);

  const [grid, setGrid] = useState<boolean[][]>(() => initialState.grid);
  const [instrument, setInstrument] = useState<MusicBoxInstrument>(
    () => initialState.instrument
  );
  const [bpm, setBpm] = useState<number>(() => initialState.bpm);
  const [activePresetId, setActivePresetId] = useState<string | null>(
    () => initialState.activePresetId
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeStep, setActiveStep] = useState<number>(-1);
  const [flashingPitch, setFlashingPitch] = useState<number | null>(null);
  const [saveNotice, setSaveNotice] = useState<string>('已自动保存');
  const [worldBgmPausedByStudio, setWorldBgmPausedByStudio] = useState(false);
  const [canScrollStepsLeft, setCanScrollStepsLeft] = useState(false);
  const [canScrollStepsRight, setCanScrollStepsRight] = useState(false);

  // Modal ref for fullscreen-first Escape & safe backdrop click handling
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const modalRef = useRef<HTMLDivElement | null>(null);
  const seqScrollRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const instrumentTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Save-slot freshness tracking so reopening after external slot switch never shows stale data
  const prevOpenRef = useRef<boolean>(open);
  const lastStorageRawRef = useRef<string | null>(readRawSavedState());
  const lastSyncedSerializedRef = useRef<string>(serializeState(initialState));

  // Refs for real-time audio scheduling without stale closures
  const synthRef = useRef<MusicBoxSynthEngine | null>(null);
  const gridRef = useRef<boolean[][]>(grid);
  const instrumentRef = useRef<MusicBoxInstrument>(instrument);
  const bpmRef = useRef<number>(bpm);
  const isPlayingRef = useRef<boolean>(false);
  const playbackSessionRef = useRef<number>(0);

  // Lookahead scheduler refs
  const schedulerTimerRef = useRef<number | null>(null);
  const runSchedulerRef = useRef<(() => void) | null>(null);
  const stateChangeUnsubRef = useRef<(() => void) | null>(null);
  const visualTimersRef = useRef<number[]>([]);
  const nextStepTimeRef = useRef<number>(0);
  const currentStepRef = useRef<number>(0);

  // Drag-painting state ref & last cell pointerType tracking (for touch scroll vs tap)
  const paintStateRef = useRef<{ active: boolean; value: boolean }>({
    active: false,
    value: true,
  });
  const lastCellPointerTypeRef = useRef<string>('');

  // Pitch key flash timer
  const flashTimerRef = useRef<number | null>(null);

  // Town BGM restoration tracking
  const pausedWorldBgmRef = useRef<boolean>(false);
  const pausedLegacyBgmRef = useRef<boolean>(false);

  // Keep live refs synchronized
  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  useEffect(() => {
    instrumentRef.current = instrument;
  }, [instrument]);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  // Re-read persisted composition when reopening so save-slot switches while mounted never show stale data
  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open || wasOpen) return;

    const currentRaw = readRawSavedState();
    if (currentRaw === lastStorageRawRef.current) return;

    const fresh = loadSavedState();
    lastStorageRawRef.current = currentRaw;
    lastSyncedSerializedRef.current = serializeState(fresh);
    gridRef.current = fresh.grid;
    instrumentRef.current = fresh.instrument;
    bpmRef.current = fresh.bpm;
    setGrid(fresh.grid);
    setInstrument(fresh.instrument);
    setBpm(fresh.bpm);
    setActivePresetId(fresh.activePresetId);
    setSaveNotice('已自动保存');
  }, [open]);

  // Auto-save custom pattern whenever grid / instrument / bpm / preset changes (without clobbering action notices)
  useEffect(() => {
    const nextState: SavedMusicBoxState = {
      grid,
      instrument,
      bpm,
      activePresetId,
    };
    const serialized = serializeState(nextState);
    if (serialized === lastSyncedSerializedRef.current) return;
    const { ok } = persistState(nextState);
    if (ok) {
      lastSyncedSerializedRef.current = serialized;
      lastStorageRawRef.current = serialized;
    } else {
      setSaveNotice('存储空间不足（未保存）');
    }
  }, [grid, instrument, bpm, activePresetId]);

  const getSynth = useCallback((): MusicBoxSynthEngine => {
    if (!synthRef.current) {
      synthRef.current = new MusicBoxSynthEngine();
    }
    return synthRef.current;
  }, []);

  // Gracefully pause/mute town BGM while studio plays, and restore cleanly
  const duckWorldBgm = useCallback(() => {
    if (!pausedWorldBgmRef.current) {
      pausedWorldBgmRef.current = true;
      worldBgmEngine.setExternalMute(true, 'music_box');
      setWorldBgmPausedByStudio(true);
    }
    if (soundEngine.bgmPlaying && !pausedLegacyBgmRef.current) {
      pausedLegacyBgmRef.current = true;
      soundEngine.stopBgm();
    }
  }, []);

  const restoreWorldBgm = useCallback(() => {
    if (pausedWorldBgmRef.current) {
      pausedWorldBgmRef.current = false;
      worldBgmEngine.setExternalMute(false, 'music_box');
      setWorldBgmPausedByStudio(false);
    }
    if (pausedLegacyBgmRef.current) {
      pausedLegacyBgmRef.current = false;
      soundEngine.startBgm();
    }
  }, []);

  const clearVisualTimers = useCallback(() => {
    for (const id of visualTimersRef.current) {
      window.clearTimeout(id);
    }
    visualTimersRef.current = [];
  }, []);

  const stopPlayback = useCallback(
    (shouldRestoreBgm = true) => {
      playbackSessionRef.current += 1;
      isPlayingRef.current = false;
      setIsPlaying(false);
      setActiveStep(-1);

      if (schedulerTimerRef.current !== null) {
        window.clearInterval(schedulerTimerRef.current);
        schedulerTimerRef.current = null;
      }
      if (stateChangeUnsubRef.current) {
        stateChangeUnsubRef.current();
        stateChangeUnsubRef.current = null;
      }
      runSchedulerRef.current = null;
      clearVisualTimers();

      if (synthRef.current) {
        synthRef.current.stopAllNotes();
      }

      if (shouldRestoreBgm) {
        restoreWorldBgm();
      }
    },
    [clearVisualTimers, restoreWorldBgm]
  );

  const startPlayback = useCallback(() => {
    if (isPlayingRef.current) return;

    const synth = getSynth();
    const ctx = synth.ensureContext();
    if (!ctx) return;

    playbackSessionRef.current += 1;
    duckWorldBgm();
    isPlayingRef.current = true;
    setIsPlaying(true);

    currentStepRef.current = 0;
    nextStepTimeRef.current = ctx.currentTime + 0.05;

    const scheduleStep = (stepIndex: number, scheduledTime: number) => {
      const currentGrid = gridRef.current;
      const currentInst = instrumentRef.current;

      const activeRows: number[] = [];
      for (let r = 0; r < NUM_PITCHES; r++) {
        if (currentGrid[r][stepIndex]) {
          activeRows.push(r);
        }
      }

      const count = activeRows.length;
      if (count > 0) {
        for (const r of activeRows) {
          synth.playNote(currentInst, PITCHES[r].freq, scheduledTime, count);
        }
      }

      const delayMs = Math.max(0, (scheduledTime - ctx.currentTime) * 1000);
      const timerId = window.setTimeout(() => {
        const idx = visualTimersRef.current.indexOf(timerId);
        if (idx !== -1) {
          visualTimersRef.current.splice(idx, 1);
        }
        if (!isPlayingRef.current) return;
        setActiveStep(stepIndex);
      }, delayMs);
      visualTimersRef.current.push(timerId);
    };

    let wasNonRunning = ctx.state !== 'running';

    if (stateChangeUnsubRef.current) {
      stateChangeUnsubRef.current();
      stateChangeUnsubRef.current = null;
    }
    stateChangeUnsubRef.current = synth.onStateChange((state) => {
      if (!isPlayingRef.current) return;
      if (state === 'running') {
        wasNonRunning = false;
        const activeCtx = synth.getContext();
        if (activeCtx && activeCtx.state === 'running') {
          nextStepTimeRef.current = activeCtx.currentTime + 0.05;
        }
      } else {
        wasNonRunning = true;
      }
    });

    const runScheduler = () => {
      if (!isPlayingRef.current || ctx.state === 'closed') return;
      if (ctx.state !== 'running') {
        wasNonRunning = true;
        return;
      }
      if (wasNonRunning) {
        wasNonRunning = false;
        nextStepTimeRef.current = ctx.currentTime + 0.05;
      }
      // Guard against tab-backgrounding catch-up bursts
      if (nextStepTimeRef.current < ctx.currentTime - 0.25) {
        nextStepTimeRef.current = ctx.currentTime + 0.02;
      }
      const lookaheadSec = 0.11;
      while (nextStepTimeRef.current < ctx.currentTime + lookaheadSec) {
        const stepToPlay = currentStepRef.current;
        scheduleStep(stepToPlay, nextStepTimeRef.current);

        // 8th-note step duration: cozy & crystal-clear across 72-168 BPM
        const stepDurSec = 60 / bpmRef.current / 2;
        nextStepTimeRef.current += stepDurSec;
        currentStepRef.current = (stepToPlay + 1) % NUM_STEPS;
      }
    };

    runSchedulerRef.current = runScheduler;
    runScheduler();
    schedulerTimerRef.current = window.setInterval(runScheduler, 25);
  }, [duckWorldBgm, getSynth]);

  // Pause lookahead scheduler & suspend WebAudio context while tab is hidden or occluded by another blocking dialog, then realign cleanly on return
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    let disposed = false;
    let suspendedByVisibility = false;
    let pendingResumeOnUnmute = false;

    const isHiddenOrOccluded = () =>
      document.hidden || isElementOccludedByBlockingDialog(modalRef.current);

    const resumeSchedulerIfAudible = () => {
      if (
        disposed ||
        !isPlayingRef.current ||
        isHiddenOrOccluded() ||
        (synthRef.current?.computeMasterGain() ?? 0) <= 0.0001
      ) {
        return;
      }
      pendingResumeOnUnmute = false;
      suspendedByVisibility = false;
      const session = playbackSessionRef.current;
      const ctx = synthRef.current?.getContext() ?? null;
      const startLookahead = () => {
        if (
          disposed ||
          session !== playbackSessionRef.current ||
          !isPlayingRef.current ||
          isHiddenOrOccluded() ||
          (synthRef.current?.computeMasterGain() ?? 0) <= 0.0001
        ) {
          return;
        }
        const activeCtx = synthRef.current?.getContext() ?? null;
        if (!activeCtx || activeCtx.state === 'closed' || activeCtx !== ctx) return;
        const runScheduler = runSchedulerRef.current;
        if (runScheduler && schedulerTimerRef.current === null) {
          nextStepTimeRef.current = activeCtx.currentTime + 0.05;
          runScheduler();
          schedulerTimerRef.current = window.setInterval(runScheduler, 25);
        }
      };
      if (ctx && (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted')) {
        ctx.resume().then(startLookahead).catch(() => {});
      } else {
        startLookahead();
      }
    };

    const syncVisibilityAndOcclusion = () => {
      const ctx = synthRef.current?.getContext() ?? null;
      if (isHiddenOrOccluded()) {
        if (isPlayingRef.current) {
          if (schedulerTimerRef.current !== null) {
            window.clearInterval(schedulerTimerRef.current);
            schedulerTimerRef.current = null;
          }
          clearVisualTimers();
        }
        synthRef.current?.stopAllNotes(true);
        if (ctx && ctx.state === 'running') {
          suspendedByVisibility = true;
          ctx
            .suspend()
            .then(() => {
              if (
                !disposed &&
                !isHiddenOrOccluded() &&
                isPlayingRef.current &&
                synthRef.current?.getContext() === ctx
              ) {
                if (synthRef.current.computeMasterGain() > 0.0001) {
                  resumeSchedulerIfAudible();
                } else {
                  pendingResumeOnUnmute = true;
                }
              }
            })
            .catch(() => {});
        }
        return;
      }
      if (!isPlayingRef.current) {
        suspendedByVisibility = false;
        pendingResumeOnUnmute = false;
        return;
      }
      if ((synthRef.current?.computeMasterGain() ?? 0) <= 0.0001) {
        if (suspendedByVisibility || schedulerTimerRef.current === null) {
          pendingResumeOnUnmute = true;
        }
        return;
      }
      if (!suspendedByVisibility && !pendingResumeOnUnmute && schedulerTimerRef.current !== null) return;
      resumeSchedulerIfAudible();
    };

    const onAudioStateMaybeChanged = () => {
      if (disposed || (!pendingResumeOnUnmute && !suspendedByVisibility)) return;
      if (
        !isHiddenOrOccluded() &&
        isPlayingRef.current &&
        (synthRef.current?.computeMasterGain() ?? 0) > 0.0001
      ) {
        resumeSchedulerIfAudible();
      }
    };

    syncVisibilityAndOcclusion();
    document.addEventListener('visibilitychange', syncVisibilityAndOcclusion);
    const unsubDialogs = subscribeVisibleDialogs(syncVisibilityAndOcclusion);
    const unsubBgm = worldBgmEngine.subscribe(onAudioStateMaybeChanged);
    window.addEventListener('dongdong:sfx-volume-changed', onAudioStateMaybeChanged);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', syncVisibilityAndOcclusion);
      unsubDialogs();
      unsubBgm();
      window.removeEventListener('dongdong:sfx-volume-changed', onAudioStateMaybeChanged);
    };
  }, [open, clearVisualTimers]);

  // Sync saved composition cleanly when another tab updates localStorage
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (ev.key !== null && ev.key !== STORAGE_KEY) return;
      const currentRaw = readRawSavedState();
      if (currentRaw === lastStorageRawRef.current) return;
      const fresh = loadSavedState();
      lastStorageRawRef.current = currentRaw;
      lastSyncedSerializedRef.current = serializeState(fresh);
      gridRef.current = fresh.grid;
      instrumentRef.current = fresh.instrument;
      bpmRef.current = fresh.bpm;
      setGrid(fresh.grid);
      setInstrument(fresh.instrument);
      setBpm(fresh.bpm);
      setActivePresetId(fresh.activePresetId);
      setSaveNotice('已自动保存');
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
    };
  }, [open]);

  const togglePlayback = useCallback(() => {
    if (isPlayingRef.current) {
      stopPlayback(true);
    } else {
      startPlayback();
    }
  }, [startPlayback, stopPlayback]);

  // Audition a single pitch immediately when clicking/painting
  const auditionPitch = useCallback(
    (pitchIndex: number) => {
      const synth = getSynth();
      synth.playNote(instrumentRef.current, PITCHES[pitchIndex].freq, undefined, 1);

      setFlashingPitch(pitchIndex);
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setFlashingPitch(null);
        flashTimerRef.current = null;
      }, 220);
    },
    [getSynth]
  );

  // Stop & dispose audio cleanly when modal closes
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      paintStateRef.current.active = false;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      setFlashingPitch(null);
      stopPlayback(true);
      if (synthRef.current) {
        synthRef.current.dispose();
        synthRef.current = null;
      }
    }
  }, [open, stopPlayback]);

  // Reload fresh composition unconditionally on same-tab save-slot switch (even while closed, avoiding stale quota-fail state leak)
  useEffect(() => {
    const onSaveSlotChanged = () => {
      stopPlayback(true);
      paintStateRef.current.active = false;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      setFlashingPitch(null);
      const currentRaw = readRawSavedState();
      const fresh = loadSavedState();
      lastStorageRawRef.current = currentRaw;
      lastSyncedSerializedRef.current = serializeState(fresh);
      gridRef.current = fresh.grid;
      instrumentRef.current = fresh.instrument;
      bpmRef.current = fresh.bpm;
      setGrid(fresh.grid);
      setInstrument(fresh.instrument);
      setBpm(fresh.bpm);
      setActivePresetId(fresh.activePresetId);
      setSaveNotice('已自动保存');
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [stopPlayback]);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      if (schedulerTimerRef.current !== null) {
        window.clearInterval(schedulerTimerRef.current);
        schedulerTimerRef.current = null;
      }
      if (stateChangeUnsubRef.current) {
        stateChangeUnsubRef.current();
        stateChangeUnsubRef.current = null;
      }
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      for (const id of visualTimersRef.current) {
        window.clearTimeout(id);
      }
      visualTimersRef.current = [];
      if (synthRef.current) {
        synthRef.current.dispose();
        synthRef.current = null;
      }
      if (pausedWorldBgmRef.current) {
        pausedWorldBgmRef.current = false;
        worldBgmEngine.setExternalMute(false, 'music_box');
      }
      if (pausedLegacyBgmRef.current) {
        pausedLegacyBgmRef.current = false;
        soundEngine.startBgm();
      }
    };
  }, []);

  // Global pointer-up / blur listener to end drag-painting safely
  useEffect(() => {
    if (!open) return;
    const stopPainting = () => {
      paintStateRef.current.active = false;
    };
    window.addEventListener('pointerup', stopPainting);
    window.addEventListener('pointercancel', stopPainting);
    window.addEventListener('blur', stopPainting);
    return () => {
      window.removeEventListener('pointerup', stopPainting);
      window.removeEventListener('pointercancel', stopPainting);
      window.removeEventListener('blur', stopPainting);
    };
  }, [open]);

  // Track horizontal overflow on 16-step sequencer for pure-alpha edge fades & interactive scroll controls
  useEffect(() => {
    if (!open) {
      setCanScrollStepsLeft(false);
      setCanScrollStepsRight(false);
      return;
    }
    const el = seqScrollRef.current;
    if (!el) return;
    let cancelled = false;
    const updateStepScrollCues = () => {
      if (cancelled) return;
      const left = el.scrollLeft > 2;
      const right = Math.ceil(el.scrollLeft + el.clientWidth) < Math.floor(el.scrollWidth) - 1;
      setCanScrollStepsLeft((prev) => (prev === left ? prev : left));
      setCanScrollStepsRight((prev) => (prev === right ? prev : right));
    };
    updateStepScrollCues();
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      updateStepScrollCues();
      raf2 = window.requestAnimationFrame(updateStepScrollCues);
    });
    const timerId = window.setTimeout(updateStepScrollCues, 160);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) updateStepScrollCues();
      });
    }
    const modalEl = modalRef.current;
    el.addEventListener('scroll', updateStepScrollCues, { passive: true });
    window.addEventListener('resize', updateStepScrollCues);
    modalEl?.addEventListener('animationend', updateStepScrollCues);
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateStepScrollCues) : null;
    if (ro) {
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(timerId);
      el.removeEventListener('scroll', updateStepScrollCues);
      window.removeEventListener('resize', updateStepScrollCues);
      modalEl?.removeEventListener('animationend', updateStepScrollCues);
      ro?.disconnect();
    };
  }, [open]);

  // Fullscreen-first ESC exit & Spacebar play/pause toggle (guarded by topmost-dialog check)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const modalEl = modalRef.current;
        if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalEl.removeAttribute('data-px-fullscreen');
          const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        stopPlayback(true);
        onCloseRef.current();
      } else if (e.code === 'Space' || e.key === ' ') {
        if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
        const target = e.target as HTMLElement | null;
        if (Boolean(target?.closest('button, a[href], summary, [role="button"], [role="tab"]'))) {
          return;
        }
        const isTypingInput =
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement ||
          Boolean(target?.isContentEditable) ||
          (target instanceof HTMLInputElement &&
            target.type !== 'range' &&
            target.type !== 'checkbox' &&
            target.type !== 'radio' &&
            target.type !== 'button');
        if (isTypingInput) return;
        e.preventDefault();
        togglePlayback();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stopPlayback, togglePlayback]);

  const handleCellKeyToggle = useCallback(
    (row: number, col: number) => {
      const nextVal = !gridRef.current[row][col];
      setGrid((prev) => {
        if (prev[row][col] === nextVal) return prev;
        const copy = cloneGrid(prev);
        copy[row][col] = nextVal;
        return copy;
      });
      setActivePresetId(null);
      setSaveNotice('已自动保存');

      if (nextVal) {
        auditionPitch(row);
      }
    },
    [auditionPitch]
  );

  // Cell interaction handlers (click + drag-paint!)
  const handleCellPointerDown = useCallback(
    (row: number, col: number) => {
      const nextVal = !gridRef.current[row][col];
      paintStateRef.current = { active: true, value: nextVal };

      setGrid((prev) => {
        if (prev[row][col] === nextVal) return prev;
        const copy = cloneGrid(prev);
        copy[row][col] = nextVal;
        return copy;
      });
      setActivePresetId(null);
      setSaveNotice('已自动保存');

      if (nextVal) {
        auditionPitch(row);
      }
    },
    [auditionPitch]
  );

  const handleCellPointerEnter = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, row: number, col: number) => {
      if (!paintStateRef.current.active) return;
      if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
        paintStateRef.current.active = false;
        return;
      }
      const targetVal = paintStateRef.current.value;
      if (gridRef.current[row][col] === targetVal) return;

      setGrid((prev) => {
        if (prev[row][col] === targetVal) return prev;
        const copy = cloneGrid(prev);
        copy[row][col] = targetVal;
        return copy;
      });
      setActivePresetId(null);
      setSaveNotice('已自动保存');

      if (targetVal) {
        auditionPitch(row);
      }
    },
    [auditionPitch]
  );

  const handleApplyPreset = useCallback((preset: PresetDef) => {
    soundEngine.playClick();
    setGrid(parsePatternRows(preset.rows));
    setInstrument(preset.instrument);
    setBpm(preset.bpm);
    setActivePresetId(preset.id);
    setSaveNotice(`已载入「${preset.name}」`);
  }, []);

  const handleRandomize = useCallback(() => {
    soundEngine.playClick();
    const randomGrid = generatePleasantPentatonicGrid();
    setGrid(randomGrid);
    setActivePresetId(null);
    setSaveNotice('已生成随机灵感旋律');
  }, []);

  const handleClear = useCallback(() => {
    soundEngine.playClick();
    setGrid(createEmptyGrid());
    setActivePresetId(null);
    setSaveNotice('乐谱已清空');
  }, []);

  const handleClose = useCallback(() => {
    soundEngine.playClick();
    stopPlayback(true);
    onClose();
  }, [onClose, stopPlayback]);

  const totalActiveNotes = useMemo(() => {
    let count = 0;
    for (let r = 0; r < NUM_PITCHES; r++) {
      for (let c = 0; c < NUM_STEPS; c++) {
        if (grid[r][c]) count += 1;
      }
    }
    return count;
  }, [grid]);

  const activeInstrumentDef = useMemo(
    () => INSTRUMENTS.find((item) => item.id === instrument) ?? INSTRUMENTS[0],
    [instrument]
  );

  if (!open) return null;

  const activeBeatGroup = isPlaying && activeStep >= 0 ? Math.floor(activeStep / 4) : -1;

  const seqMaskImage =
    canScrollStepsLeft && canScrollStepsRight
      ? 'linear-gradient(to right, transparent 0px, black 24px, black calc(100% - 24px), transparent 100%)'
      : canScrollStepsLeft
        ? 'linear-gradient(to right, transparent 0px, black 24px, black 100%)'
        : canScrollStepsRight
          ? 'linear-gradient(to right, black 0px, black calc(100% - 24px), transparent 100%)'
          : undefined;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={
        EDITION.isPureGame
          ? '福瑞小镇像素八音盒作曲工坊'
          : '东东像素八音盒作曲工坊'
      }
    >
      <div
        ref={modalRef}
        className="px-modal h-[min(100%,720px)] max-h-full w-full max-w-5xl select-none"
      >
        {/* ==================== Wooden Studio Header (strictly single-line) ==================== */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-3.5 py-1.5 sm:px-4 [@media(max-height:480px)]:py-0.5">
          <div className="flex min-w-0 items-center gap-2">
            {/* Brass Music-Box Cylinder Icon */}
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon
                name="musicbox"
                size={16}
                className={isPlaying ? 'anim-bob' : ''}
              />
            </div>

            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-lg">
                像素八音盒作曲工坊
              </h2>
              <span className="px-badge hidden shrink-0 text-[10px] sm:inline-flex">
                <PixelUiIcon name="sparkle" size={11} />
                <span>16步 × 8音阶</span>
              </span>
              <span className="px-plate hidden shrink-0 items-center gap-1 !py-0.5 text-[10px] lg:inline-flex">
                <PixelUiIcon name={activeInstrumentDef.icon} size={11} />
                <span>{activeInstrumentDef.label}</span>
              </span>
            </div>
          </div>

          {/* Right Live Playback Status & Close */}
          <div className="flex shrink-0 items-center gap-2">
            <div
              className={`px-plate hidden !py-0.5 sm:inline-flex ${
                isPlaying ? '!border-[#14532d] !bg-[#14532d] !text-[#bbf7d0]' : ''
              }`}
              aria-live="polite"
            >
              <span
                className={`inline-block h-2.5 w-2.5 shrink-0 border border-[#2a170b] ${
                  isPlaying ? 'bg-[#4ade80]' : 'bg-[#a16207]'
                }`}
              />
              {isPlaying ? (
                <>
                  <span className="tabular-nums">
                    演奏中 · {String((activeStep >= 0 ? activeStep : 0) + 1).padStart(2, '0')}/16
                  </span>
                  <span className="ml-0.5 inline-flex items-center gap-0.5" aria-hidden="true">
                    {[0, 1, 2, 3].map((b) => (
                      <span
                        key={b}
                        className={`inline-block h-2 w-1.5 border border-[#052e16] ${
                          activeBeatGroup === b ? 'bg-[#facc15]' : 'bg-[#052e16]/70'
                        }`}
                      />
                    ))}
                  </span>
                </>
              ) : worldBgmPausedByStudio ? (
                <>
                  <PixelUiIcon name="mute" size={12} />
                  <span>小镇 BGM 已暂歇</span>
                </>
              ) : (
                <>
                  <PixelUiIcon name="volume" size={12} />
                  <span className="tabular-nums">
                    {totalActiveNotes} 音符 · {saveNotice}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="px-close"
              aria-label="关闭八音盒作曲工坊"
            >
              <X className="h-4 w-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* ==================== Viewport-Fit Studio Body ==================== */}
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overflow-x-hidden px-3 py-1.5 text-[var(--px-fg)] sm:px-4 lg:overflow-y-auto [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1 [[data-px-fullscreen=true]_&]:lg:gap-3 [[data-px-fullscreen=true]_&]:lg:px-5 [[data-px-fullscreen=true]_&]:lg:py-3">
          {/* Mobile-only compact metadata strip */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 sm:hidden [@media(max-height:480px)]:hidden">
            <span className="px-badge shrink-0 text-[10px]">
              <PixelUiIcon name="sparkle" size={11} />
              <span>16步 × 8音阶</span>
            </span>
            <span
              className={`px-plate !py-0.5 text-[10px] ${
                isPlaying ? '!border-[#14532d] !bg-[#14532d] !text-[#bbf7d0]' : ''
              }`}
              aria-live="polite"
            >
              <span
                className={`inline-block h-2 w-2 shrink-0 border border-[#2a170b] ${
                  isPlaying ? 'bg-[#4ade80]' : 'bg-[#a16207]'
                }`}
              />
              {isPlaying ? (
                <span className="tabular-nums">
                  演奏中 · {String((activeStep >= 0 ? activeStep : 0) + 1).padStart(2, '0')}/16
                </span>
              ) : (
                <span className="tabular-nums">
                  {totalActiveNotes} 音符 · {saveNotice}
                </span>
              )}
            </span>
          </div>

          {/* Row 1: Play/Stop + 4 Instruments + BPM Control */}
          <div className="px-card flex shrink-0 flex-wrap items-center justify-between gap-1.5 p-1.5 [@media(max-height:480px)_and_(min-width:520px)]:flex-nowrap [@media(max-height:480px)]:gap-1 [@media(max-height:480px)_and_(min-width:520px)]:overflow-x-auto [@media(max-height:480px)]:p-1 [[data-px-fullscreen=true]_&]:lg:p-2.5">
            {/* Transport Button + Crisp Beat Indicator */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={togglePlayback}
                aria-pressed={isPlaying}
                title={isPlaying ? '停止演奏 (Space)' : '播放旋律 (Space)'}
                className={`px-btn shrink-0 px-3.5 py-1.5 text-xs sm:text-sm [@media(max-height:480px)]:!min-h-[22px] [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[10px] ${
                  isPlaying ? '' : 'px-btn-accent'
                }`}
                style={
                  isPlaying
                    ? {
                        backgroundColor: '#dc3b3b',
                        backgroundImage:
                          'linear-gradient(180deg, #dc3b3b 0%, #dc3b3b 55%, #b02121 55%, #b02121 100%)',
                        color: '#fffbeb',
                        borderColor: '#2a170b',
                        boxShadow:
                          'inset 0 3px 0 #ff9999, inset 0 -4px 0 #6b1111, 0 3px 0 0 #2a170b',
                      }
                    : undefined
                }
              >
                {isPlaying ? (
                  <>
                    <PixelUiIcon name="mute" size={14} />
                    <span>停止</span>
                  </>
                ) : (
                  <>
                    <PixelUiIcon name="play" size={14} />
                    <span>播放</span>
                  </>
                )}
                <span
                  className={`hidden border px-1 text-[10px] leading-tight md:inline [@media(pointer:coarse)]:hidden ${
                    isPlaying
                      ? 'border-[#fffbeb]/60 bg-[#6b1111]/60 text-[#fffbeb]'
                      : 'border-[var(--px-ink)] bg-[#381e0c]/15 text-[var(--px-accent-fg)]'
                  }`}
                >
                  Space
                </span>
              </button>
            </div>

            {/* 4 Synthesized Instrument Selectors */}
            <div
              role="tablist"
              aria-label="选择音色乐器"
              onKeyDown={(e) => {
                if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.altKey || e.ctrlKey || e.metaKey) return;
                const focusedIdx = instrumentTabRefs.current.findIndex((btn) => btn === e.target);
                const curIdx =
                  focusedIdx >= 0
                    ? focusedIdx
                    : INSTRUMENTS.findIndex((item) => item.id === instrument);
                if (curIdx < 0) return;
                let nextIdx: number | null = null;
                if (e.key === 'ArrowRight') {
                  nextIdx = (curIdx + 1) % INSTRUMENTS.length;
                } else if (e.key === 'ArrowLeft') {
                  nextIdx = (curIdx - 1 + INSTRUMENTS.length) % INSTRUMENTS.length;
                } else if (e.key === 'Home') {
                  nextIdx = 0;
                } else if (e.key === 'End') {
                  nextIdx = INSTRUMENTS.length - 1;
                }
                if (nextIdx === null) return;
                e.preventDefault();
                e.stopPropagation();
                const nextInst = INSTRUMENTS[nextIdx];
                if (!nextInst) return;
                setInstrument(nextInst.id);
                setSaveNotice('已自动保存');
                const synth = getSynth();
                synth.playNote(nextInst.id, PITCHES[2].freq, undefined, 1); // Preview C5
                instrumentTabRefs.current[nextIdx]?.focus({ preventScroll: true });
              }}
              className="flex flex-wrap items-center gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-nowrap [@media(max-height:480px)]:gap-1"
            >
              {INSTRUMENTS.map((inst, idx) => {
                const selected = instrument === inst.id;
                return (
                  <button
                    key={inst.id}
                    ref={(el) => {
                      instrumentTabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    data-active={selected ? 'true' : undefined}
                    onClick={() => {
                      setInstrument(inst.id);
                      setSaveNotice('已自动保存');
                      const synth = getSynth();
                      synth.playNote(inst.id, PITCHES[2].freq, undefined, 1); // Preview C5
                    }}
                    className="px-tab !px-2.5 !py-1 text-xs [@media(max-height:480px)]:!min-h-[22px] [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:whitespace-nowrap"
                  >
                    <PixelUiIcon name={inst.icon} size={13} />
                    <span>{inst.label}</span>
                  </button>
                );
              })}
            </div>

            {/* BPM Slider (72 - 168) */}
            <div className="flex shrink-0 items-center gap-2 border-2 border-[var(--px-ink)] bg-[var(--px-bg)] px-2 py-1 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5">
              <span className="text-[11px] font-black text-[var(--px-fg)] [@media(max-height:480px)]:text-[10px]">
                BPM
              </span>
              <input
                type="range"
                min={MIN_BPM}
                max={MAX_BPM}
                step={1}
                value={bpm}
                onChange={(e) => {
                  setBpm(clampBpm(Number(e.target.value)));
                  setSaveNotice('已自动保存');
                }}
                className="px-range w-24 sm:w-28 [@media(max-height:480px)]:w-12"
                aria-label="节拍速度 BPM"
              />
              <span className="px-plate min-w-[38px] justify-center !py-0.5 text-xs [@media(max-height:480px)]:!min-w-[30px] [@media(max-height:480px)]:!px-1 [@media(max-height:480px)]:text-[10.5px]">
                {bpm}
              </span>
              <span className="px-badge hidden xl:inline-flex">
                {getTempoLabel(bpm)}
              </span>
            </div>
          </div>

          {/* Row 2: 5 Cozy Presets + Randomize + Clear */}
          <div className="px-card flex shrink-0 flex-wrap items-center justify-between gap-1.5 px-2 py-1 [@media(max-height:480px)_and_(min-width:520px)]:flex-nowrap [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)_and_(min-width:520px)]:overflow-x-auto [@media(max-height:480px)]:p-1 [[data-px-fullscreen=true]_&]:lg:py-2">
            <div role="group" aria-label="精选乐谱预设" className="flex flex-wrap items-center gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-nowrap [@media(max-height:480px)]:gap-0.5">
              <span className="mr-0.5 inline-flex items-center gap-1 text-[11px] font-black text-[var(--px-muted)] [@media(max-height:480px)]:hidden">
                <PixelUiIcon name="music" size={13} />
                <span>精选乐谱:</span>
              </span>
              {PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    data-active={isSelected ? 'true' : undefined}
                    onClick={() => handleApplyPreset(preset)}
                    className="px-tab !px-2 !py-1 text-xs [@media(max-height:480px)]:!min-h-[22px] [@media(max-height:480px)]:!px-1 [@media(max-height:480px)]:!gap-0.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:whitespace-nowrap"
                    title={`${preset.name} · ${preset.bpm} BPM`}
                  >
                    <PixelUiIcon name={preset.icon} size={12} className="[@media(max-height:480px)]:!h-2.5 [@media(max-height:480px)]:!w-2.5" />
                    <span>{preset.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 [@media(max-height:480px)]:gap-0.5">
              <button
                type="button"
                onClick={handleRandomize}
                className="px-btn [@media(max-height:480px)]:!min-h-[22px] [@media(max-height:480px)]:!px-1 [@media(max-height:480px)]:!gap-0.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:whitespace-nowrap"
              >
                <PixelUiIcon name="sparkle" size={13} className="[@media(max-height:480px)]:!h-2.5 [@media(max-height:480px)]:!w-2.5" />
                <span>随机灵感</span>
              </button>

              <button
                type="button"
                onClick={handleClear}
                className="px-btn [@media(max-height:480px)]:!min-h-[22px] [@media(max-height:480px)]:!px-1 [@media(max-height:480px)]:!gap-0.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:text-[10px] [@media(max-height:480px)]:whitespace-nowrap"
              >
                <PixelUiIcon name="trash" size={13} className="[@media(max-height:480px)]:!h-2.5 [@media(max-height:480px)]:!w-2.5" />
                <span>清空</span>
              </button>
            </div>
          </div>

          {/* ==================== 16-Step x 8-Pitch Visual Sequencer ==================== */}
          <div
            onContextMenu={(e) => e.preventDefault()}
            className="flex shrink-0 flex-col [@media(pointer:fine)]:touch-none border-[3px] border-[var(--px-ink)] p-2 sm:p-2.5 lg:min-h-0 lg:flex-1 [@media(max-height:480px)]:min-h-[164px] [@media(max-height:480px)]:flex-1 [@media(max-height:480px)]:p-1 [[data-px-fullscreen=true]_&]:lg:p-3.5"
            style={{
              background:
                'linear-gradient(180deg, #3c2112 0%, #2c170b 100%)',
              boxShadow: 'inset 0 2px 0 rgba(0,0,0,0.45), 3px 3px 0 0 rgba(10,6,4,0.35)',
            }}
          >
            {(canScrollStepsLeft || canScrollStepsRight) && (
              <div className="mb-1 flex shrink-0 items-center justify-between gap-2 text-[10px] font-bold text-[#e8cca3]/90">
                <button
                  type="button"
                  aria-label="向左滚动 16 步音序"
                  disabled={!canScrollStepsLeft}
                  onClick={() => {
                    seqScrollRef.current?.scrollBy({ left: -140, behavior: 'smooth' });
                  }}
                  className="px-btn px-btn-accent h-6 w-6 !min-h-[22px] !min-w-[22px] !px-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none"
                >
                  <ChevronLeft className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                </button>
                <span className="truncate text-center">← 左右滑动 16 步 →</span>
                <button
                  type="button"
                  aria-label="向右滚动 16 步音序"
                  disabled={!canScrollStepsRight}
                  onClick={() => {
                    seqScrollRef.current?.scrollBy({ left: 140, behavior: 'smooth' });
                  }}
                  className="px-btn px-btn-accent h-6 w-6 !min-h-[22px] !min-w-[22px] !px-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none"
                >
                  <ChevronRight className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                </button>
              </div>
            )}
            <div
              ref={seqScrollRef}
              style={
                seqMaskImage
                  ? { maskImage: seqMaskImage, WebkitMaskImage: seqMaskImage }
                  : undefined
              }
              className="overflow-x-auto overflow-y-hidden pb-1.5 [touch-action:pan-x_pan-y] lg:min-h-0 lg:flex-1 lg:pb-0 [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:flex-1 [@media(max-height:480px)]:pb-0"
            >
              <div className="flex min-w-[510px] flex-col sm:min-w-[540px] lg:h-full [@media(max-height:480px)]:h-full">
            {/* Beat Ruler & Glowing Playhead Strip */}
            <div className="mb-1.5 flex shrink-0 items-center [@media(max-height:480px)]:mb-0.5 [[data-px-fullscreen=true]_&]:lg:mb-2">
              <div className="w-16 shrink-0 pr-2 text-right sm:w-[74px] [@media(max-height:480px)]:mr-1 [@media(max-height:480px)]:w-[54px] [@media(max-height:480px)]:pr-1 [[data-px-fullscreen=true]_&]:lg:w-[88px]">
                <span className="whitespace-nowrap text-[10px] font-bold tracking-wider text-[#e8cca3] [@media(max-height:480px)]:tracking-normal">
                  音高 \ 步
                </span>
              </div>
              <div className="grid min-w-0 flex-1 grid-cols-4 gap-2 [[data-px-fullscreen=true]_&]:lg:gap-3">
                {[0, 1, 2, 3].map((beatGroup) => (
                  <div
                    key={beatGroup}
                    className="grid grid-cols-4 gap-1 [[data-px-fullscreen=true]_&]:lg:gap-1.5"
                  >
                    {[0, 1, 2, 3].map((offset) => {
                      const col = beatGroup * 4 + offset;
                      const isBeatHead = offset === 0;
                      const isCurrent = isPlaying && activeStep === col;
                      return (
                        <div
                          key={col}
                          className={`flex h-5 flex-col items-center justify-center border transition-colors [@media(max-height:480px)]:h-3.5 [[data-px-fullscreen=true]_&]:lg:h-6 ${
                            isCurrent
                              ? 'border-[#2a170b] bg-[#facc15] font-black text-[#451a03]'
                              : isBeatHead
                              ? 'border-[#2a170b] bg-[#6b3c1c] font-extrabold text-[#fde68a]'
                              : beatGroup % 2 === 0
                              ? 'border-[#2a170b]/60 bg-[#462614]/85 font-semibold text-[#f5e1be]'
                              : 'border-[#2a170b]/60 bg-[#361c0e]/85 font-semibold text-[#e8cca3]'
                          }`}
                        >
                          <span className="text-[10px] leading-none tabular-nums [[data-px-fullscreen=true]_&]:lg:text-xs">
                            {col + 1}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* 8 Pitch Rows (flex-1 responsive for crisp 1280x610 fit & fullscreen expansion) */}
            <div className="flex min-h-0 flex-1 flex-col gap-1 [@media(max-height:480px)]:gap-0.5 [[data-px-fullscreen=true]_&]:lg:gap-1.5">
              {PITCHES.map((pitch) => {
                const isRowTriggered =
                  flashingPitch === pitch.index ||
                  (isPlaying && activeStep >= 0 && grid[pitch.index][activeStep]);

                return (
                  <div key={pitch.label} className="flex min-h-[34px] flex-1 items-center sm:min-h-[26px] lg:min-h-[24px] [@media(max-height:480px)]:!min-h-[15px]">
                    {/* Left Pitch Audition Key */}
                    <button
                      type="button"
                      onClick={() => auditionPitch(pitch.index)}
                      className={`mr-2 flex h-full min-h-[34px] w-16 shrink-0 cursor-pointer items-center justify-between border-2 px-2 text-xs font-black transition-transform sm:min-h-[26px] sm:w-[74px] lg:min-h-[24px] [@media(max-height:480px)]:mr-1 [@media(max-height:480px)]:!min-h-[15px] [@media(max-height:480px)]:w-[54px] [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:text-[10px] [[data-px-fullscreen=true]_&]:lg:w-[88px] [[data-px-fullscreen=true]_&]:lg:text-sm ${
                        isRowTriggered ? 'scale-105 brightness-110' : 'hover:brightness-105'
                      }`}
                      style={{
                        backgroundColor: isRowTriggered
                          ? '#fef08a'
                          : pitch.keyBadgeBg,
                        borderColor: '#2a170b',
                        color: pitch.keyText,
                        boxShadow: `inset 0 2px 0 rgba(255,255,255,0.65), inset 0 -2px 0 ${pitch.activeBorder}`,
                      }}
                      title={`点击试听 ${pitch.label} (${Math.round(pitch.freq)} Hz)`}
                    >
                      <span className="tracking-tight">{pitch.label}</span>
                      <span className="text-[10px] font-bold opacity-80 [[data-px-fullscreen=true]_&]:lg:text-xs">
                        {pitch.solfege}
                      </span>
                    </button>

                    {/* 16 Step Cells (4-beat grouped equal columns) */}
                    <div className="grid h-full min-w-0 flex-1 grid-cols-4 gap-2 [[data-px-fullscreen=true]_&]:lg:gap-3">
                      {[0, 1, 2, 3].map((beatGroup) => {
                        const isAltGroup = beatGroup % 2 === 1;
                        return (
                          <div
                            key={beatGroup}
                            className="grid h-full grid-cols-4 gap-1 [[data-px-fullscreen=true]_&]:lg:gap-1.5"
                          >
                            {[0, 1, 2, 3].map((offset) => {
                              const col = beatGroup * 4 + offset;
                              const active = grid[pitch.index][col];
                              const isPlayhead = isPlaying && activeStep === col;

                              return (
                                <button
                                  key={col}
                                  type="button"
                                  onPointerDown={(e) => {
                                    lastCellPointerTypeRef.current = e.pointerType;
                                    if (e.pointerType === 'touch') return;
                                    if (e.button !== 0) return;
                                    e.preventDefault();
                                    handleCellPointerDown(pitch.index, col);
                                  }}
                                  onPointerEnter={(e) =>
                                    handleCellPointerEnter(e, pitch.index, col)
                                  }
                                  onClick={(e) => {
                                    if (
                                      e.detail === 0 ||
                                      lastCellPointerTypeRef.current === 'touch'
                                    ) {
                                      lastCellPointerTypeRef.current = '';
                                      handleCellKeyToggle(pitch.index, col);
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (
                                      e.defaultPrevented ||
                                      e.nativeEvent.isComposing ||
                                      e.keyCode === 229 ||
                                      e.altKey ||
                                      e.ctrlKey ||
                                      e.metaKey
                                    ) {
                                      return;
                                    }
                                    if (
                                      e.key === 'Enter' ||
                                      e.key === ' ' ||
                                      e.code === 'Space'
                                    ) {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (!e.repeat) {
                                        handleCellKeyToggle(pitch.index, col);
                                      }
                                    }
                                  }}
                                  aria-label={`${pitch.label} 第 ${col + 1} 步 ${
                                    active ? '已开启' : '未开启'
                                  }`}
                                  aria-pressed={active}
                                  className={`relative flex h-full min-h-[34px] cursor-pointer items-center justify-center border-2 transition-transform duration-75 sm:min-h-[26px] lg:min-h-[24px] [@media(max-height:480px)]:!min-h-[15px] ${
                                    active && isPlayhead
                                      ? 'z-10 scale-105 ring-2 ring-[#fef08a]'
                                      : active
                                      ? 'hover:brightness-110'
                                      : isPlayhead
                                      ? 'border-[#fbbf24] bg-[#fbbf24]/30'
                                      : isAltGroup
                                      ? 'border-[#2a170b] bg-[#432615] hover:bg-[#57331d]'
                                      : 'border-[#2a170b] bg-[#52301b] hover:bg-[#663d23]'
                                  }`}
                                  style={
                                    active
                                      ? {
                                          background: pitch.activeBg,
                                          borderColor: isPlayhead
                                            ? '#fef08a'
                                            : '#2a170b',
                                          boxShadow:
                                            'inset 0 2px 0 rgba(255,255,255,0.45), inset 0 -2px 0 rgba(0,0,0,0.28)',
                                        }
                                      : undefined
                                  }
                                >
                                  {/* Square pixel music-box pin inside active cells */}
                                  {active ? (
                                    <span
                                      className={`h-2 w-2 [[data-px-fullscreen=true]_&]:lg:h-3 [[data-px-fullscreen=true]_&]:lg:w-3 ${
                                        isPlayhead
                                          ? 'scale-125 bg-[#fffbeb]'
                                          : 'bg-white/85'
                                      }`}
                                    />
                                  ) : (
                                    offset === 0 && (
                                      <span className="h-1 w-1 bg-[#d6b383]/30" />
                                    )
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
              </div>
            </div>
          </div>

          {/* ==================== Cozy Studio Footer Tips ==================== */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-bold text-[#4e2c14] [@media(max-height:480px)]:hidden">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="inline-flex items-center gap-1">
                <PixelUiIcon name="sparkle" size={12} />
                <span>点击或拖拽连绘音符</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <PixelUiIcon name="music" size={12} />
                <span>点击左侧音名试听</span>
              </span>
              <span className="hidden items-center gap-1 md:inline-flex [@media(pointer:coarse)]:hidden">
                <PixelUiIcon name="keyboard" size={12} />
                <span>Space 播放/暂停 · ESC 退出</span>
              </span>
            </div>
            <div className="font-bold text-[var(--px-fg)]">
              曲谱自动存入本地 · 纯 Web Audio 实时合成
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
