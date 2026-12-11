import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Music2,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine } from '../lib/worldBgm';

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
  readonly emoji: string;
  readonly desc: string;
}

interface PresetDef {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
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
    emoji: '🎵',
    desc: '清脆发条拨片与泛音铃响',
  },
  {
    id: 'piano',
    label: '暖木钢琴',
    emoji: '🎹',
    desc: '柔和毡锤木质温暖共鸣',
  },
  {
    id: 'guzheng',
    label: '东方古筝',
    emoji: '🪕',
    desc: '丝弦拨奏与悠扬揉弦余韵',
  },
  {
    id: 'chiptune',
    label: '8-bit 芯片',
    emoji: '👾',
    desc: '经典掌机方波复古琶音',
  },
];

const PRESETS: readonly PresetDef[] = [
  {
    id: 'stardew_morning',
    name: '绒谷晨曲',
    emoji: '🌾',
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
    emoji: '🌸',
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
    emoji: '🚂',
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
    emoji: '🏮',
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
    emoji: '⚔️',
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

    return {
      grid: cloneGrid(parsed.grid),
      instrument: isValidInstrument(parsed.instrument)
        ? parsed.instrument
        : fallback.instrument,
      bpm: typeof parsed.bpm === 'number' ? clampBpm(parsed.bpm) : fallback.bpm,
      activePresetId:
        typeof parsed.activePresetId === 'string' || parsed.activePresetId === null
          ? parsed.activePresetId
          : null,
    };
  } catch {
    return fallback;
  }
}

function persistState(state: SavedMusicBoxState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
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

class MusicBoxSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private dryGain: GainNode | null = null;
  private echoInput: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoLowpass: BiquadFilterNode | null = null;
  private activeNodes = new Set<AudioScheduledSourceNode>();

  public ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.78;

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
      feedback.gain.value = 0.26;
      const echoLp = ctx.createBiquadFilter();
      echoLp.type = 'lowpass';
      echoLp.frequency.value = 2600;

      dry.connect(comp);
      echoIn.connect(delay);
      delay.connect(echoLp);
      echoLp.connect(feedback);
      feedback.connect(delay);
      echoLp.connect(comp);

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
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getCurrentTime(): number {
    const ctx = this.ensureContext();
    return ctx ? ctx.currentTime : 0;
  }

  private trackNode(node: AudioScheduledSourceNode): void {
    this.activeNodes.add(node);
    node.onended = () => {
      this.activeNodes.delete(node);
    };
  }

  public stopAllNotes(): void {
    const now = this.ctx && this.ctx.state !== 'closed' ? this.ctx.currentTime : 0;
    for (const node of this.activeNodes) {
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
  }

  public dispose(): void {
    this.stopAllNotes();
    const nodesToDisconnect: Array<AudioNode | null> = [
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
    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain || !this.echoInput) return;

    const startTime = Math.max(ctx.currentTime + 0.002, when ?? ctx.currentTime + 0.004);
    const polyScale = 1 / Math.sqrt(Math.max(1, polyphonyCount));

    switch (instrument) {
      case 'musicbox':
        this.synthMusicBox(ctx, freq, startTime, polyScale);
        break;
      case 'piano':
        this.synthPiano(ctx, freq, startTime, polyScale);
        break;
      case 'guzheng':
        this.synthGuzheng(ctx, freq, startTime, polyScale);
        break;
      case 'chiptune':
        this.synthChiptune(ctx, freq, startTime, polyScale);
        break;
    }
  }

  /**
   * 🎵 水晶八音盒 — bright triangle + shimmer harmonic overtone + bell decay
   */
  private synthMusicBox(
    ctx: AudioContext,
    freq: number,
    t: number,
    polyScale: number
  ): void {
    if (!this.dryGain || !this.echoInput) return;

    const tail = 1.15;
    const baseVol = 0.24 * polyScale;

    // Fundamental bright triangle tine
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, t);

    // Shimmering 2nd harmonic sine overtone
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, t);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.32, t);
    g2.gain.exponentialRampToValueAtTime(0.02, t + 0.55);

    // Crisp metallic music-box tine ping (3.99x slight inharmonic sparkle)
    const oscPing = ctx.createOscillator();
    oscPing.type = 'sine';
    oscPing.frequency.setValueAtTime(freq * 4, t);
    const gPing = ctx.createGain();
    gPing.gain.setValueAtTime(0.14, t);
    gPing.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);

    const amp = ctx.createGain();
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

    this.trackNode(osc1);
    this.trackNode(osc2);
    this.trackNode(oscPing);
  }

  /**
   * 🎹 暖木钢琴 — warm low-passed triangle/sine blend + soft hammer transient
   */
  private synthPiano(
    ctx: AudioContext,
    freq: number,
    t: number,
    polyScale: number
  ): void {
    if (!this.dryGain || !this.echoInput) return;

    const tail = 1.05;
    const baseVol = 0.28 * polyScale;

    const oscBody = ctx.createOscillator();
    oscBody.type = 'triangle';
    oscBody.frequency.setValueAtTime(freq, t);

    const oscWarm = ctx.createOscillator();
    oscWarm.type = 'sine';
    oscWarm.frequency.setValueAtTime(freq * 2, t);
    oscWarm.detune.setValueAtTime(3.5, t);
    const gWarm = ctx.createGain();
    gWarm.gain.value = 0.26;

    // Soft felt hammer transient
    const oscHammer = ctx.createOscillator();
    oscHammer.type = 'triangle';
    oscHammer.frequency.setValueAtTime(freq * 3, t);
    const gHammer = ctx.createGain();
    gHammer.gain.setValueAtTime(0.18, t);
    gHammer.gain.exponentialRampToValueAtTime(0.0005, t + 0.024);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(3400, freq * 5.2), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(500, freq * 1.8), t + tail * 0.72);
    lp.Q.value = 0.7;

    const amp = ctx.createGain();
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

    this.trackNode(oscBody);
    this.trackNode(oscWarm);
    this.trackNode(oscHammer);
  }

  /**
   * 🪕 东方古筝 — plucked sawtooth-to-lowpass filter sweep with gentle pitch vibrato
   */
  private synthGuzheng(
    ctx: AudioContext,
    freq: number,
    t: number,
    polyScale: number
  ): void {
    if (!this.dryGain || !this.echoInput) return;

    const tail = 1.35;
    const baseVol = 0.23 * polyScale;

    const oscPluck = ctx.createOscillator();
    oscPluck.type = 'sawtooth';
    // Expressive initial string tension pluck bend
    oscPluck.frequency.setValueAtTime(freq * 1.015, t);
    oscPluck.frequency.exponentialRampToValueAtTime(freq, t + 0.026);

    const oscSilk = ctx.createOscillator();
    oscSilk.type = 'triangle';
    oscSilk.frequency.setValueAtTime(freq, t);
    const gSilk = ctx.createGain();
    gSilk.gain.value = 0.45;

    // Gentle delayed silk-string vibrato (揉弦)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.3;
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0.0001, t);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.0065, t + 0.16);
    lfoGain.gain.exponentialRampToValueAtTime(0.0001, t + tail);

    lfo.connect(lfoGain);
    lfoGain.connect(oscPluck.frequency);
    lfoGain.connect(oscSilk.frequency);

    // Classic plucked lowpass filter sweep
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.6;
    lp.frequency.setValueAtTime(Math.min(5200, freq * 8.4), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(580, freq * 1.75), t + tail * 0.65);

    const amp = ctx.createGain();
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

    this.trackNode(oscPluck);
    this.trackNode(oscSilk);
    this.trackNode(lfo);
  }

  /**
   * 👾 8-bit 芯片 — classic crisp square-wave arpeggio timbre
   */
  private synthChiptune(
    ctx: AudioContext,
    freq: number,
    t: number,
    polyScale: number
  ): void {
    if (!this.dryGain) return;

    const tail = 0.28;
    const baseVol = 0.16 * polyScale;

    const oscSq = ctx.createOscillator();
    oscSq.type = 'square';
    // Brief crisp NES-style octave-sparkle chirp on attack
    oscSq.frequency.setValueAtTime(freq, t);
    oscSq.frequency.setValueAtTime(freq * 1.5, t + 0.022);
    oscSq.frequency.setValueAtTime(freq, t + 0.042);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(freq, t);
    const gSub = ctx.createGain();
    gSub.gain.value = 0.35;

    // Subtle smoothing filter so square highs stay cozy and never harsh
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(4600, freq * 7.2), t);

    const amp = ctx.createGain();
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

    this.trackNode(oscSq);
    this.trackNode(oscSub);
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

  // Refs for real-time audio scheduling without stale closures
  const synthRef = useRef<MusicBoxSynthEngine | null>(null);
  const gridRef = useRef<boolean[][]>(grid);
  const instrumentRef = useRef<MusicBoxInstrument>(instrument);
  const bpmRef = useRef<number>(bpm);
  const isPlayingRef = useRef<boolean>(false);

  // Lookahead scheduler refs
  const schedulerTimerRef = useRef<number | null>(null);
  const visualTimersRef = useRef<number[]>([]);
  const nextStepTimeRef = useRef<number>(0);
  const currentStepRef = useRef<number>(0);

  // Drag-painting state ref
  const paintStateRef = useRef<{ active: boolean; value: boolean }>({
    active: false,
    value: true,
  });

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

  // Auto-save custom pattern whenever grid / instrument / bpm / preset changes
  useEffect(() => {
    persistState({
      grid,
      instrument,
      bpm,
      activePresetId,
    });
    setSaveNotice('已自动保存');
  }, [grid, instrument, bpm, activePresetId]);

  const getSynth = useCallback((): MusicBoxSynthEngine => {
    if (!synthRef.current) {
      synthRef.current = new MusicBoxSynthEngine();
    }
    return synthRef.current;
  }, []);

  // Gracefully pause/mute town BGM while studio plays, and restore cleanly
  const duckWorldBgm = useCallback(() => {
    const status = worldBgmEngine.getStatus();
    if (!status.muted && !pausedWorldBgmRef.current) {
      pausedWorldBgmRef.current = true;
      worldBgmEngine.setMuted(true);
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
      worldBgmEngine.setMuted(false);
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
      isPlayingRef.current = false;
      setIsPlaying(false);
      setActiveStep(-1);

      if (schedulerTimerRef.current !== null) {
        window.clearInterval(schedulerTimerRef.current);
        schedulerTimerRef.current = null;
      }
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

    const runScheduler = () => {
      if (!isPlayingRef.current || ctx.state === 'closed') return;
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

    runScheduler();
    schedulerTimerRef.current = window.setInterval(runScheduler, 25);
  }, [duckWorldBgm, getSynth]);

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

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      if (schedulerTimerRef.current !== null) {
        window.clearInterval(schedulerTimerRef.current);
        schedulerTimerRef.current = null;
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
        worldBgmEngine.setMuted(false);
      }
      if (pausedLegacyBgmRef.current) {
        pausedLegacyBgmRef.current = false;
        soundEngine.startBgm();
      }
    };
  }, []);

  // Global pointer-up listener to end drag-painting safely
  useEffect(() => {
    if (!open) return;
    const stopPainting = () => {
      paintStateRef.current.active = false;
    };
    window.addEventListener('pointerup', stopPainting);
    window.addEventListener('pointercancel', stopPainting);
    return () => {
      window.removeEventListener('pointerup', stopPainting);
      window.removeEventListener('pointercancel', stopPainting);
    };
  }, [open]);

  // ESC to close & Spacebar to toggle playback
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        stopPlayback(true);
        onClose();
      } else if (e.code === 'Space') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        e.preventDefault();
        togglePlayback();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stopPlayback, togglePlayback]);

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

      if (nextVal) {
        auditionPitch(row);
      }
    },
    [auditionPitch]
  );

  const handleCellPointerEnter = useCallback(
    (row: number, col: number) => {
      if (!paintStateRef.current.active) return;
      const targetVal = paintStateRef.current.value;
      if (gridRef.current[row][col] === targetVal) return;

      setGrid((prev) => {
        if (prev[row][col] === targetVal) return prev;
        const copy = cloneGrid(prev);
        copy[row][col] = targetVal;
        return copy;
      });
      setActivePresetId(null);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="东东像素八音盒作曲工坊"
    >
      <div
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden select-none"
        style={{
          background: 'linear-gradient(180deg, #faecc8 0%, #f1d7a4 100%)',
          border: '4px solid #593318',
          boxShadow:
            '0 22px 60px rgba(0,0,0,0.68), inset 0 0 0 2px #c89454, inset 0 0 0 4px #fdf3d8',
        }}
      >
        {/* Decorative Brass Corner Rivets */}
        <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] z-20" />

        {/* ==================== Wooden Mahogany Studio Header ==================== */}
        <div
          className="relative px-4 sm:px-5 py-3 border-b-[3px] border-[#593318] shrink-0"
          style={{
            background:
              'linear-gradient(135deg, #643018 0%, #4a210f 55%, #38170a 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3">
              {/* Spinning Brass Music-Box Cylinder Icon */}
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center border-2 border-[#fef08a] shrink-0"
                style={{
                  background:
                    'linear-gradient(135deg, #fde047 0%, #f59e0b 55%, #b45309 100%)',
                }}
              >
                <Music2
                  className={`w-5 h-5 text-[#451a03] ${
                    isPlaying ? 'anim-bob' : ''
                  }`}
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-black tracking-wide text-[#fef3c7]">
                    🎶 东东像素八音盒作曲工坊
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fbbf24]/20 text-[#fde68a] border border-[#fbbf24]/50">
                    <Sparkles className="w-3 h-3" />
                    16步 × 8音阶
                  </span>
                </div>
                <p className="text-[11px] text-[#e7c79a]/90 mt-0.5">
                  当前音色：{activeInstrumentDef.emoji} {activeInstrumentDef.label} ·{' '}
                  {activeInstrumentDef.desc}
                </p>
              </div>
            </div>

            {/* Right Status Badges & Close */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2a120a]/75 border border-[#b4741a]/60 text-[11px] font-bold text-[#fde68a]">
                {worldBgmPausedByStudio ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#fbbf24]" />
                    <span>小镇 BGM 已暂歇</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#86efac]" />
                    <span>{totalActiveNotes} 颗音符 · {saveNotice}</span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#2a120a]/85 hover:bg-[#7c2d12] text-[#fde68a] border-2 border-[#b4741a]/70 hover:border-[#fbbf24] transition-colors cursor-pointer"
                aria-label="关闭八音盒作曲工坊"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ==================== Scrollable Studio Body ==================== */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3.5 sm:px-5 py-3 space-y-2.5">
          {/* Row 1: Play/Stop + 4 Instruments + BPM Control */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#e9c88b]/65 border-2 border-[#8c5828]">
            {/* Transport Button */}
            <button
              type="button"
              onClick={togglePlayback}
              className="stardew-btn px-4 py-2 rounded-xl font-black text-sm flex items-center gap-2 cursor-pointer shrink-0"
              style={
                isPlaying
                  ? {
                      background:
                        'linear-gradient(180deg, #fca5a5 0%, #ef4444 100%)',
                      color: '#fffbeb',
                      borderColor: '#7f1d1d',
                    }
                  : undefined
              }
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>停止演奏</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>播放旋律</span>
                </>
              )}
            </button>

            {/* 4 Synthesized Instrument Selectors */}
            <div className="flex flex-wrap items-center gap-1.5">
              {INSTRUMENTS.map((inst) => {
                const selected = instrument === inst.id;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => {
                      setInstrument(inst.id);
                      const synth = getSynth();
                      synth.playNote(inst.id, PITCHES[2].freq, undefined, 1); // Preview C5
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border-2 transition-all cursor-pointer flex items-center gap-1 ${
                      selected
                        ? 'bg-[#593318] text-[#fef08a] border-[#2e1608] -translate-y-0.5'
                        : 'bg-[#fdf4df] text-[#4a2610] border-[#a46c36] hover:bg-[#fff9ea]'
                    }`}
                  >
                    <span>{inst.emoji}</span>
                    <span>{inst.label}</span>
                  </button>
                );
              })}
            </div>

            {/* BPM Slider (72 - 168) */}
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#fdf4df] border-2 border-[#a46c36] shrink-0">
              <span className="text-[11px] font-black text-[#593318]">
                BPM
              </span>
              <input
                type="range"
                min={MIN_BPM}
                max={MAX_BPM}
                step={1}
                value={bpm}
                onChange={(e) => setBpm(clampBpm(Number(e.target.value)))}
                className="w-24 sm:w-28 accent-[#b45309] cursor-pointer"
                aria-label="节拍速度 BPM"
              />
              <span className="text-xs font-black tabular-nums text-[#78350f] w-7 text-right">
                {bpm}
              </span>
              <span className="hidden md:inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#f3d498] text-[#593318]">
                {getTempoLabel(bpm)}
              </span>
            </div>
          </div>

          {/* Row 2: 5 Cozy Presets + Randomize + Clear */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#f5dfb0]/80 border-2 border-[#b57f45]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-black text-[#6b3c18] mr-0.5">
                🎼 精选乐谱:
              </span>
              {PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border-2 transition-all cursor-pointer flex items-center gap-1 ${
                      isSelected
                        ? 'bg-[#d97706] text-[#fffbeb] border-[#78350f]'
                        : 'bg-[#fff9eb] text-[#4a2610] border-[#b57f45] hover:bg-[#fef0c7]'
                    }`}
                    title={`${preset.name} · ${preset.bpm} BPM`}
                  >
                    <span>{preset.emoji}</span>
                    <span>{preset.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRandomize}
                className="px-2.5 py-1 rounded-lg text-xs font-extrabold border-2 border-[#065f46] bg-[#d1fae5] hover:bg-[#a7f3d0] text-[#064e3b] transition-colors cursor-pointer"
              >
                🎲 随机灵感旋律
              </button>

              <button
                type="button"
                onClick={handleClear}
                className="px-2.5 py-1 rounded-lg text-xs font-extrabold border-2 border-[#991b1b] bg-[#fee2e2] hover:bg-[#fecaca] text-[#7f1d1d] transition-colors cursor-pointer"
              >
                🧹 清空
              </button>
            </div>
          </div>

          {/* ==================== 16-Step x 8-Pitch Visual Sequencer ==================== */}
          <div
            className="rounded-xl p-2.5 sm:p-3 border-[3px] border-[#593318] touch-none"
            style={{
              background:
                'linear-gradient(180deg, #3c2112 0%, #2c170b 100%)',
              boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.45)',
            }}
          >
            {/* Beat Ruler & Glowing Playhead Strip */}
            <div className="flex items-center mb-1.5">
              <div className="w-16 sm:w-[74px] shrink-0 pr-2 text-right">
                <span className="text-[10px] font-bold tracking-wider text-[#d6b383]/85">
                  音高 \ 步
                </span>
              </div>
              <div className="min-w-0 flex-1 grid grid-cols-4 gap-2">
                {[0, 1, 2, 3].map((beatGroup) => (
                  <div key={beatGroup} className="grid grid-cols-4 gap-1">
                    {[0, 1, 2, 3].map((offset) => {
                      const col = beatGroup * 4 + offset;
                      const isBeatHead = offset === 0;
                      const isCurrent = isPlaying && activeStep === col;
                      return (
                        <div
                          key={col}
                          className={`h-5 rounded flex flex-col items-center justify-center transition-colors ${
                            isCurrent
                              ? 'bg-[#facc15] text-[#451a03] font-black'
                              : isBeatHead
                              ? 'bg-[#6b3c1c] text-[#fde68a] font-extrabold'
                              : beatGroup % 2 === 0
                              ? 'bg-[#462614]/80 text-[#c9a476] font-semibold'
                              : 'bg-[#361c0e]/80 text-[#a88459] font-semibold'
                          }`}
                        >
                          <span className="text-[10px] leading-none tabular-nums">
                            {col + 1}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* 8 Pitch Rows */}
            <div className="space-y-1">
              {PITCHES.map((pitch) => {
                const isRowTriggered =
                  flashingPitch === pitch.index ||
                  (isPlaying && activeStep >= 0 && grid[pitch.index][activeStep]);

                return (
                  <div key={pitch.label} className="flex items-center">
                    {/* Left Pitch Audition Key */}
                    <button
                      type="button"
                      onClick={() => auditionPitch(pitch.index)}
                      className={`w-16 sm:w-[74px] h-8 sm:h-9 shrink-0 mr-2 rounded-lg border-2 flex items-center justify-between px-2 font-black text-xs transition-transform cursor-pointer ${
                        isRowTriggered ? 'scale-105 brightness-110' : 'hover:brightness-105'
                      }`}
                      style={{
                        backgroundColor: isRowTriggered
                          ? '#fef08a'
                          : pitch.keyBadgeBg,
                        borderColor: pitch.activeBorder,
                        color: pitch.keyText,
                        boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.65)',
                      }}
                      title={`点击试听 ${pitch.label} (${Math.round(pitch.freq)} Hz)`}
                    >
                      <span className="tracking-tight">{pitch.label}</span>
                      <span className="text-[10px] opacity-75 font-bold">
                        {pitch.solfege}
                      </span>
                    </button>

                    {/* 16 Step Cells (4-beat grouped equal columns) */}
                    <div className="min-w-0 flex-1 grid grid-cols-4 gap-2">
                      {[0, 1, 2, 3].map((beatGroup) => {
                        const isAltGroup = beatGroup % 2 === 1;
                        return (
                          <div key={beatGroup} className="grid grid-cols-4 gap-1">
                            {[0, 1, 2, 3].map((offset) => {
                              const col = beatGroup * 4 + offset;
                              const active = grid[pitch.index][col];
                              const isPlayhead = isPlaying && activeStep === col;

                              return (
                                <button
                                  key={col}
                                  type="button"
                                  onPointerDown={(e) => {
                                    e.preventDefault();
                                    handleCellPointerDown(pitch.index, col);
                                  }}
                                  onPointerEnter={() =>
                                    handleCellPointerEnter(pitch.index, col)
                                  }
                                  aria-label={`${pitch.label} 第 ${col + 1} 步 ${
                                    active ? '已开启' : '未开启'
                                  }`}
                                  aria-pressed={active}
                                  className={`relative h-8 sm:h-9 rounded-md border transition-transform duration-75 cursor-pointer flex items-center justify-center ${
                                    active && isPlayhead
                                      ? 'scale-105 ring-2 ring-[#fef08a] z-10'
                                      : active
                                      ? 'hover:brightness-110'
                                      : isPlayhead
                                      ? 'bg-[#fbbf24]/30 border-[#fbbf24]/80'
                                      : isAltGroup
                                      ? 'bg-[#432615] border-[#613920] hover:bg-[#57331d]'
                                      : 'bg-[#52301b] border-[#754629] hover:bg-[#663d23]'
                                  }`}
                                  style={
                                    active
                                      ? {
                                          background: pitch.activeBg,
                                          borderColor: isPlayhead
                                            ? '#fef08a'
                                            : pitch.activeBorder,
                                          boxShadow:
                                            'inset 0 2px 0 rgba(255,255,255,0.45), inset 0 -2px 0 rgba(0,0,0,0.2)',
                                        }
                                      : undefined
                                  }
                                >
                                  {/* Music-box pin dot inside active cells */}
                                  {active ? (
                                    <span
                                      className={`w-2 h-2 rounded-full ${
                                        isPlayhead
                                          ? 'bg-[#fffbeb] scale-125'
                                          : 'bg-white/80'
                                      }`}
                                    />
                                  ) : (
                                    offset === 0 && (
                                      <span className="w-1 h-1 rounded-full bg-[#d6b383]/25" />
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

          {/* ==================== Cozy Studio Footer Tips ==================== */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-semibold text-[#5c3518]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>✨ 点击或按住拖动连绘音符</span>
              <span>🎹 点击左侧音名试听单音</span>
              <span>⌨️ 空格键播放 / 暂停 · ESC 退出</span>
            </div>
            <div className="text-[#78350f] font-bold">
              曲谱自动存入本地 · 纯 Web Audio 实时合成
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
