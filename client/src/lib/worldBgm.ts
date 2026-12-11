// ============================================================================
// 《东东的小屋》 Studio-Grade World BGM Engine (Stardew Valley × Animal Crossing)
// ============================================================================
// Pure Web Audio API — zero external audio assets required.
// • 9 distinct ~2-minute multi-section acoustic & jazz soundtracks (6–8 sections
//   each: Intro → Theme A → Variation A2 → Bridge B → Solo/Interlude → Return A
//   → Outro) across 4/4 and true 3/4 waltz meters.
// • Real-time sky/weather acoustic adaptation ('day' | 'sunset' | 'night'):
//   dynamic low-pass warmth, gentle tempo relaxation, lush hall echo depth, and
//   a whisper-soft filtered pink-noise midnight breeze/rain bed cleanly tied to
//   deck lifecycle & mute state.
// • Dual-deck 0.85s seamless crossfade, autoplay-safe `.unlock()`, warm master
//   compression, and persistent `localStorage` (`dongdong_world_bgm_v1`).
// ============================================================================

export type WorldBgmZone =
  | 'yard'
  | 'living'
  | 'loft'
  | 'sunroom'
  | 'arcade'
  | 'pond'
  | 'farm'
  | 'station'
  | 'hotspring'
  | 'market';

export type WorldBgmSky = 'day' | 'sunset' | 'night';

export type TownAmbienceId = 'off' | 'rain' | 'fireplace' | 'breeze' | 'windchime';

export const TOWN_AMBIENCE_OPTIONS: readonly {
  id: TownAmbienceId;
  emoji: string;
  label: string;
  desc: string;
}[] = Object.freeze([
  {
    id: 'off',
    emoji: '🔇',
    label: '关闭',
    desc: '仅播放黑胶原声，不叠加环境白噪音',
  },
  {
    id: 'rain',
    emoji: '🌧️',
    label: '窗外细雨',
    desc: '柔润粉红噪声绵绵细雨，伴随屋檐微滴答',
  },
  {
    id: 'fireplace',
    emoji: '🔥',
    label: '暖炉噼啪',
    desc: '低通温暖壁炉底鸣与随机木柴轻脆噼啪',
  },
  {
    id: 'breeze',
    emoji: '🌊',
    label: '溪风微浪',
    desc: '慢速 LFO 呼吸感带通滤波，溪畔清风拂浪',
  },
  {
    id: 'windchime',
    emoji: '❄️',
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
}

export interface WorldBgmStatus {
  zone: WorldBgmZone | null;
  lockedZone: WorldBgmZone | null;
  sky: WorldBgmSky;
  title: string;
  instruments: string;
  skyLabel: string;
  muted: boolean;
  volume: number;
  playing: boolean;
  ambience: TownAmbienceId;
  ambienceVolume: number;
}

const AUDIO_PREFS_KEY = 'dongdong_audio_prefs_v1';
const LEGACY_STORAGE_KEY = 'dongdong_world_bgm_v1';
const CROSSFADE_SEC = 0.85;
const DEFAULT_VOLUME = 0.75;
const MASTER_GAIN_CEILING = 0.42;
const DEFAULT_AMBIENCE: TownAmbienceId = 'off';
const DEFAULT_AMBIENCE_VOLUME = 0.45;
const AMBIENCE_GAIN_CEILING = 0.48;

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
  'hotspring',
  'market',
];

function isValidBgmZone(value: unknown): value is WorldBgmZone {
  return typeof value === 'string' && (VALID_BGM_ZONES as readonly string[]).includes(value);
}

const SKY_LABELS: Record<WorldBgmSky, string> = {
  day: '晴朗白昼',
  sunset: '暖阳黄昏',
  night: '静谧星夜',
};

interface SkyAcousticProfile {
  filterHz: number;
  tempoScale: number;
  echoWet: number;
  echoFeedback: number;
  sparkleGain: number;
  hasNightBed: boolean;
}

const SKY_PROFILES: Record<WorldBgmSky, SkyAcousticProfile> = {
  day: {
    filterHz: 6800,
    tempoScale: 1.0,
    echoWet: 0.22,
    echoFeedback: 0.25,
    sparkleGain: 1.0,
    hasNightBed: false,
  },
  sunset: {
    filterHz: 3600,
    tempoScale: 0.95,
    echoWet: 0.34,
    echoFeedback: 0.36,
    sparkleGain: 0.88,
    hasNightBed: false,
  },
  night: {
    filterHz: 2100,
    tempoScale: 0.91,
    echoWet: 0.31,
    echoFeedback: 0.33,
    sparkleGain: 0.72,
    hasNightBed: true,
  },
};

// ============================================================================
// Musical Data Structures
// ============================================================================

type LeadInstrument =
  | 'none'
  | 'feltPiano'
  | 'flute'
  | 'acousticGuitar'
  | 'cello'
  | 'rhodes'
  | 'chipBell'
  | 'bambooFlute'
  | 'celesta'
  | 'harp'
  | 'marimba'
  | 'waterBell'
  | 'banjo'
  | 'recorder'
  | 'accordion'
  | 'pizzicato'
  | 'guzheng'
  | 'shakuhachi'
  | 'singingBowl'
  | 'pipa'
  | 'sax';

type AccompStyle =
  | 'none'
  | 'guitarFingerpick'
  | 'feltPianoWarm'
  | 'rhodesComp'
  | 'harpArp'
  | 'waltzHarp'
  | 'banjoRoll'
  | 'accordionPompe'
  | 'guzhengFlow'
  | 'pipaSwing';

type BassStyle =
  | 'none'
  | 'softRoot'
  | 'celloPedal'
  | 'walkingJazz'
  | 'waltzPluck'
  | 'folkAlternating'
  | 'zenDrone';

type PercussionStyle =
  | 'none'
  | 'morningShaker'
  | 'hearthSoft'
  | 'lofiBrush'
  | 'sunroomChime'
  | 'waltzWood'
  | 'farmBounce'
  | 'trainBrush'
  | 'zenBowl'
  | 'nightMarketSwing';

interface ChordVoicing {
  bass: number;
  altBass: number;
  notes: readonly number[];
}

/**
 * Each bar has either 16 steps (4/4) or 12 steps (3/4 waltz).
 * A note entry is a MIDI note number, or `null` for rest/sustain.
 */
type BarPattern = readonly (number | null)[];

/**
 * Melody note event with optional duration (in steps) and velocity (0..1).
 * A compact bar-array uses `number | null` (auto-sized legato duration),
 * while a `Phrase` is an array of 2 or 4 bars that cycles across the section.
 */
type MelodyPhrase = readonly BarPattern[];

interface ZoneSection {
  name: string;
  bars: number;
  chords: readonly ChordVoicing[]; // cycled across `bars`
  lead: LeadInstrument;
  leadPhrase: MelodyPhrase | null;
  counter: LeadInstrument;
  counterPhrase: MelodyPhrase | null;
  accomp: AccompStyle;
  bass: BassStyle;
  perc: PercussionStyle;
  dynamics: number; // 0.50 .. 1.0
  octaveShift?: number;
  glissScale?: readonly number[]; // triggers harp/guzheng glissando at section entry
}

interface ZoneComposition {
  zone: WorldBgmZone;
  title: string;
  instruments: string;
  bpm: number;
  stepsPerBar: 12 | 16; // 12 = 3/4 waltz, 16 = 4/4
  swing: number; // 0..0.22 applied to odd 8th-subdivision / offbeat steps
  baseFilterScale: number; // subtle per-zone tonal tint (0.85..1.08)
  echoSend: number;
  sections: readonly ZoneSection[];
}

// ============================================================================
// Lush Harmonic Chord Library (Stardew / Animal Crossing / Ghibli Voicings)
// ============================================================================

const C = {
  // --- G major (Yard) ---
  Gmaj7: { bass: 43, altBass: 38, notes: [55, 59, 62, 66] },
  G6: { bass: 43, altBass: 38, notes: [55, 59, 64, 67] },
  D_Fs: { bass: 42, altBass: 45, notes: [54, 57, 62, 66] },
  Em7: { bass: 40, altBass: 47, notes: [55, 59, 62, 64] },
  Em9: { bass: 40, altBass: 47, notes: [55, 59, 62, 66] },
  Bm7: { bass: 47, altBass: 42, notes: [54, 57, 59, 62] },
  Cmaj7_G: { bass: 36, altBass: 43, notes: [55, 59, 60, 64] },
  G_B: { bass: 47, altBass: 43, notes: [55, 59, 62, 67] },
  Am7_G: { bass: 45, altBass: 40, notes: [55, 57, 60, 64] },
  D7sus4: { bass: 38, altBass: 45, notes: [55, 57, 60, 62] },
  D7: { bass: 38, altBass: 45, notes: [54, 57, 60, 62] },
  A7_G: { bass: 45, altBass: 40, notes: [55, 57, 61, 64] },

  // --- F major (Living Room) ---
  Fmaj7: { bass: 41, altBass: 36, notes: [53, 57, 60, 64] },
  F6: { bass: 41, altBass: 36, notes: [53, 57, 60, 62] },
  C_E: { bass: 40, altBass: 36, notes: [52, 55, 60, 64] },
  Dm9: { bass: 38, altBass: 45, notes: [53, 57, 60, 64] },
  Dm7: { bass: 38, altBass: 45, notes: [53, 57, 60, 62] },
  Bbmaj7: { bass: 46, altBass: 41, notes: [53, 57, 58, 62] },
  Gm7_F: { bass: 43, altBass: 38, notes: [53, 55, 58, 62] },
  C9sus4: { bass: 36, altBass: 43, notes: [53, 55, 58, 62] },
  C7: { bass: 36, altBass: 43, notes: [52, 55, 58, 60] },
  Am7_F: { bass: 45, altBass: 40, notes: [52, 55, 57, 60] },
  A7_F: { bass: 45, altBass: 40, notes: [52, 55, 57, 61] },

  // --- Eb major / C minor lo-fi jazz (Loft) ---
  Cm9: { bass: 36, altBass: 43, notes: [55, 58, 62, 63] },
  Fm9: { bass: 41, altBass: 36, notes: [56, 60, 63, 67] },
  Bb13: { bass: 46, altBass: 41, notes: [56, 60, 62, 67] },
  Ebmaj9: { bass: 39, altBass: 46, notes: [55, 58, 62, 65] },
  Abmaj7: { bass: 44, altBass: 39, notes: [55, 56, 60, 63] },
  Dm7b5: { bass: 38, altBass: 44, notes: [53, 56, 60, 62] },
  G7b9: { bass: 43, altBass: 38, notes: [53, 56, 59, 62] },
  Gm7_Eb: { bass: 43, altBass: 38, notes: [53, 55, 58, 62] },
  F9_Eb: { bass: 41, altBass: 36, notes: [53, 57, 60, 63] },

  // --- D major (Sunroom & Farm) ---
  Dmaj7: { bass: 38, altBass: 45, notes: [54, 57, 61, 62] },
  D6: { bass: 38, altBass: 45, notes: [54, 57, 59, 62] },
  D_triad: { bass: 38, altBass: 45, notes: [54, 57, 62, 66] },
  Fsm7: { bass: 42, altBass: 37, notes: [54, 57, 61, 64] },
  Bm9: { bass: 47, altBass: 42, notes: [54, 57, 61, 62] },
  Gmaj7_D: { bass: 43, altBass: 38, notes: [54, 55, 59, 62] },
  G_D: { bass: 43, altBass: 38, notes: [55, 59, 62, 67] },
  Em7_D: { bass: 40, altBass: 47, notes: [55, 59, 62, 64] },
  A7sus4: { bass: 45, altBass: 40, notes: [55, 57, 62, 64] },
  A9: { bass: 45, altBass: 40, notes: [55, 59, 61, 64] },
  A_D: { bass: 45, altBass: 40, notes: [57, 61, 64, 69] },
  E7_D: { bass: 40, altBass: 47, notes: [56, 59, 62, 64] },

  // --- C Lydian (Pond Waltz) ---
  Cmaj7_L: { bass: 36, altBass: 43, notes: [55, 59, 60, 64] },
  Cmaj9s11: { bass: 36, altBass: 43, notes: [54, 59, 62, 64] },
  D_C: { bass: 36, altBass: 38, notes: [54, 57, 62, 66] },
  Bm7_L: { bass: 47, altBass: 42, notes: [54, 57, 59, 62] },
  Em9_L: { bass: 40, altBass: 47, notes: [54, 59, 62, 64] },
  Am9_L: { bass: 45, altBass: 40, notes: [55, 59, 60, 64] },
  Gmaj7_L: { bass: 43, altBass: 38, notes: [54, 59, 62, 67] },
  Dmaj7_L: { bass: 38, altBass: 45, notes: [54, 57, 61, 62] },

  // --- A major / F# minor (Forest Train Station) ---
  Amaj7: { bass: 45, altBass: 40, notes: [56, 57, 61, 64] },
  A6: { bass: 45, altBass: 40, notes: [54, 57, 61, 64] },
  Fsm9: { bass: 42, altBass: 37, notes: [56, 57, 61, 64] },
  Dmaj7_A: { bass: 38, altBass: 45, notes: [54, 57, 61, 62] },
  E7_A: { bass: 40, altBass: 47, notes: [56, 59, 62, 64] },
  E7sus4: { bass: 40, altBass: 47, notes: [57, 59, 62, 64] },
  Csm7: { bass: 37, altBass: 44, notes: [56, 59, 61, 64] },
  Cs7: { bass: 37, altBass: 44, notes: [56, 59, 61, 65] },
  Bm7_A: { bass: 47, altBass: 42, notes: [54, 57, 59, 62] },

  // --- D Pentatonic Zen (Hotspring) ---
  D_zen: { bass: 38, altBass: 45, notes: [57, 62, 64, 66] },
  Bm_zen: { bass: 47, altBass: 42, notes: [54, 57, 59, 62] },
  G_zen: { bass: 43, altBass: 38, notes: [57, 59, 62, 67] },
  Asus_zen: { bass: 45, altBass: 38, notes: [57, 62, 64, 69] },
  Em_zen: { bass: 40, altBass: 47, notes: [57, 59, 62, 64] },
  Fsm_zen: { bass: 42, altBass: 45, notes: [57, 62, 66, 69] },

  // --- Bb major / G minor Swing (Night Market) ---
  Gm7_M: { bass: 43, altBass: 38, notes: [53, 55, 58, 62] },
  Cm7_M: { bass: 36, altBass: 43, notes: [55, 58, 60, 63] },
  F7_M: { bass: 41, altBass: 36, notes: [53, 57, 60, 63] },
  Bbmaj7_M: { bass: 46, altBass: 41, notes: [53, 57, 58, 62] },
  Ebmaj7_M: { bass: 39, altBass: 46, notes: [55, 58, 62, 63] },
  Am7b5_M: { bass: 45, altBass: 40, notes: [55, 57, 60, 63] },
  D7_M: { bass: 38, altBass: 45, notes: [54, 57, 60, 62] },
  Dm7_M: { bass: 38, altBass: 45, notes: [53, 57, 60, 62] },
  G7_M: { bass: 43, altBass: 38, notes: [53, 55, 59, 62] },
} as const satisfies Record<string, ChordVoicing>;

// ============================================================================
// 9 Distinct ~2-Minute Multi-Section Zone Compositions
// ============================================================================

const YARD_COMPOSITION: ZoneComposition = {
  zone: 'yard',
  title: '橡木小屋晨光',
  instruments: '原声吉他·钢琴·长笛',
  bpm: 96,
  stepsPerBar: 16,
  swing: 0.04,
  baseFilterScale: 1.0,
  echoSend: 0.32,
  // Total: 4 + 8 + 8 + 8 + 8 + 8 + 4 = 48 bars = 120.0s @ 96 BPM
  sections: [
    {
      name: '晨露前奏',
      bars: 4,
      chords: [C.Gmaj7, C.Cmaj7_G, C.Gmaj7, C.D7sus4],
      lead: 'feltPiano',
      leadPhrase: [
        [74, null, null, null, 71, null, 74, null, 78, null, null, null, 74, null, null, null],
        [72, null, null, null, 71, null, 69, null, 67, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guitarFingerpick',
      bass: 'none',
      perc: 'none',
      dynamics: 0.64,
    },
    {
      name: '主歌 A · 橡木小径',
      bars: 8,
      chords: [C.Gmaj7, C.D_Fs, C.Em7, C.Bm7, C.Cmaj7_G, C.G_B, C.Am7_G, C.D7],
      lead: 'feltPiano',
      leadPhrase: [
        [71, null, 74, null, 79, null, 78, null, 74, null, null, null, 71, null, 74, null],
        [76, null, null, 74, 71, null, 69, null, 67, null, null, null, null, null, 69, null],
        [72, null, 74, null, 76, null, 79, null, 74, null, null, null, 71, null, 67, null],
        [69, null, 71, null, 72, null, 74, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guitarFingerpick',
      bass: 'softRoot',
      perc: 'morningShaker',
      dynamics: 0.80,
    },
    {
      name: '变奏 A2 · 长笛和风',
      bars: 8,
      chords: [C.Gmaj7, C.D_Fs, C.Em9, C.Bm7, C.Cmaj7_G, C.G_B, C.Am7_G, C.D7sus4],
      lead: 'flute',
      leadPhrase: [
        [74, null, 79, null, 81, null, 79, 78, 74, null, null, null, 71, null, 74, null],
        [76, null, 79, null, 78, null, 74, null, 71, null, null, null, null, null, 74, null],
        [76, null, 79, null, 83, null, 81, null, 79, null, 74, null, 71, null, 74, null],
        [76, null, 74, null, 72, null, 71, null, 69, null, null, null, null, null, null, null],
      ],
      counter: 'feltPiano',
      counterPhrase: [
        [null, null, null, null, 67, null, null, null, null, null, 71, null, null, null, null, null],
        [null, null, 72, null, null, null, 71, null, null, null, null, null, 69, null, null, null],
      ],
      accomp: 'guitarFingerpick',
      bass: 'folkAlternating',
      perc: 'morningShaker',
      dynamics: 0.88,
    },
    {
      name: '副歌 B · 阳光庭院',
      bars: 8,
      chords: [C.Cmaj7_G, C.D7, C.Bm7, C.Em9, C.Am7_G, C.A7_G, C.D7sus4, C.D7],
      lead: 'flute',
      leadPhrase: [
        [79, null, null, 81, 83, null, 81, null, 79, null, 76, null, 74, null, null, null],
        [78, null, null, 79, 81, null, 78, null, 74, null, null, null, 71, null, null, null],
        [76, null, 74, null, 72, null, 74, null, 76, null, 79, null, 78, null, 76, null],
        [74, null, null, null, 79, null, 78, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'feltPiano',
      counterPhrase: [
        [72, null, null, null, null, null, 74, null, 71, null, null, null, null, null, 67, null],
        [69, null, null, null, 73, null, null, null, 74, null, null, null, 72, null, null, null],
      ],
      accomp: 'guitarFingerpick',
      bass: 'folkAlternating',
      perc: 'morningShaker',
      dynamics: 0.94,
    },
    {
      name: '间奏独奏 · 吉他微风',
      bars: 8,
      chords: [C.Em7, C.Cmaj7_G, C.G6, C.D_Fs, C.Em9, C.Am7_G, C.Cmaj7_G, C.D7],
      lead: 'acousticGuitar',
      leadPhrase: [
        [71, null, 74, 76, 74, null, 71, null, 67, null, 71, null, 74, null, null, null],
        [72, null, 74, 76, 79, null, 76, null, 74, null, null, null, 71, null, null, null],
        [76, null, 74, 71, 69, null, 71, 72, 74, null, 71, null, 67, null, 69, null],
        [71, null, 74, null, 76, null, 78, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'flute',
      counterPhrase: [
        [null, null, null, null, null, null, null, null, 79, null, null, null, 78, null, null, null],
        [null, null, null, null, null, null, null, null, 76, null, 74, null, null, null, null, null],
      ],
      accomp: 'feltPianoWarm',
      bass: 'softRoot',
      perc: 'hearthSoft',
      dynamics: 0.78,
    },
    {
      name: '再现 A · 暖阳合奏',
      bars: 8,
      chords: [C.Gmaj7, C.D_Fs, C.Em7, C.Bm7, C.Cmaj7_G, C.G_B, C.Am7_G, C.D7],
      lead: 'flute',
      leadPhrase: [
        [71, null, 74, null, 79, null, 78, null, 74, null, null, null, 71, null, 74, null],
        [76, null, null, 74, 71, null, 69, null, 67, null, null, null, null, null, 74, null],
        [76, null, 79, null, 83, null, 81, null, 79, null, 76, null, 74, null, 71, null],
        [72, null, 74, null, 76, null, 78, null, 79, null, null, null, null, null, null, null],
      ],
      counter: 'feltPiano',
      counterPhrase: [
        [74, null, null, null, 71, null, null, null, 76, null, null, null, 74, null, null, null],
        [72, null, null, null, 71, null, null, null, 69, null, null, null, 74, null, null, null],
      ],
      accomp: 'guitarFingerpick',
      bass: 'folkAlternating',
      perc: 'morningShaker',
      dynamics: 0.96,
    },
    {
      name: '尾声 · 橡树微光',
      bars: 4,
      chords: [C.Cmaj7_G, C.G_B, C.Am7_G, C.Gmaj7],
      lead: 'feltPiano',
      leadPhrase: [
        [76, null, null, null, 74, null, 71, null, 74, null, null, null, 67, null, null, null],
        [69, null, null, null, 71, null, null, null, 67, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guitarFingerpick',
      bass: 'softRoot',
      perc: 'none',
      dynamics: 0.60,
    },
  ],
};

const LIVING_COMPOSITION: ZoneComposition = {
  zone: 'living',
  title: '暖炉茶香慢时光',
  instruments: '温暖钢琴·大提琴·木吉他',
  bpm: 84,
  stepsPerBar: 16,
  swing: 0.03,
  baseFilterScale: 0.90,
  echoSend: 0.36,
  // Total: 4 + 8 + 8 + 6 + 6 + 6 + 4 = 42 bars = 120.0s @ 84 BPM
  sections: [
    {
      name: '炉火轻序',
      bars: 4,
      chords: [C.Fmaj7, C.Dm9, C.Bbmaj7, C.C9sus4],
      lead: 'feltPiano',
      leadPhrase: [
        [72, null, null, null, 69, null, 72, null, 74, null, null, null, 69, null, null, null],
        [70, null, null, null, 69, null, 67, null, 65, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guitarFingerpick',
      bass: 'none',
      perc: 'none',
      dynamics: 0.58,
    },
    {
      name: '主歌 A · 琥珀红茶',
      bars: 8,
      chords: [C.Fmaj7, C.C_E, C.Dm9, C.Am7_F, C.Bbmaj7, C.F6, C.Gm7_F, C.C7],
      lead: 'feltPiano',
      leadPhrase: [
        [69, null, 72, null, 76, null, 74, null, 72, null, null, null, 69, null, 65, null],
        [69, null, null, 70, 72, null, 69, null, 67, null, null, null, null, null, 69, null],
        [70, null, 72, null, 74, null, 77, null, 72, null, null, null, 69, null, 65, null],
        [67, null, 69, null, 70, null, 72, null, 72, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guitarFingerpick',
      bass: 'celloPedal',
      perc: 'hearthSoft',
      dynamics: 0.76,
    },
    {
      name: '变奏 A2 · 大提琴低语',
      bars: 8,
      chords: [C.Fmaj7, C.C_E, C.Dm9, C.Am7_F, C.Bbmaj7, C.F6, C.Gm7_F, C.C9sus4],
      lead: 'cello',
      leadPhrase: [
        [57, null, null, 60, 64, null, 62, null, 60, null, null, null, 57, null, null, null],
        [57, null, null, 58, 60, null, 57, null, 55, null, null, null, null, null, null, null],
        [58, null, null, 60, 62, null, 65, null, 60, null, null, null, 57, null, null, null],
        [55, null, 57, null, 58, null, 60, null, 60, null, null, null, null, null, null, null],
      ],
      counter: 'feltPiano',
      counterPhrase: [
        [null, null, 72, null, null, null, 76, null, null, null, 74, null, 72, null, null, null],
        [null, null, 70, null, null, null, 69, null, null, null, 67, null, null, null, null, null],
      ],
      accomp: 'guitarFingerpick',
      bass: 'softRoot',
      perc: 'hearthSoft',
      dynamics: 0.84,
    },
    {
      name: '桥段 B · 窗外晚霞',
      bars: 6,
      chords: [C.Bbmaj7, C.C7, C.Am7_F, C.Dm9, C.Gm7_F, C.C9sus4],
      lead: 'feltPiano',
      leadPhrase: [
        [77, null, null, 76, 74, null, 72, null, 74, null, 72, null, 69, null, null, null],
        [76, null, null, 74, 72, null, 69, null, 65, null, null, null, 69, null, null, null],
        [70, null, 72, null, 74, null, 72, null, 72, null, null, null, null, null, null, null],
      ],
      counter: 'cello',
      counterPhrase: [
        [58, null, null, null, null, null, 60, null, 57, null, null, null, 62, null, null, null],
        [55, null, null, null, null, null, 58, null, 60, null, null, null, null, null, null, null],
      ],
      accomp: 'guitarFingerpick',
      bass: 'softRoot',
      perc: 'hearthSoft',
      dynamics: 0.88,
    },
    {
      name: '间奏 · 木吉他与提琴',
      bars: 6,
      chords: [C.Dm7, C.A7_F, C.Bbmaj7, C.F6, C.Gm7_F, C.C7],
      lead: 'acousticGuitar',
      leadPhrase: [
        [69, null, 72, 74, 72, null, 69, null, 67, null, 69, 70, 69, null, null, null],
        [70, null, 74, null, 72, null, 69, null, 65, null, null, null, 69, null, null, null],
        [67, null, 70, null, 72, null, 74, null, 72, null, null, null, null, null, null, null],
      ],
      counter: 'cello',
      counterPhrase: [
        [null, null, null, null, 62, null, null, null, 61, null, null, null, null, null, null, null],
        [null, null, null, null, 58, null, null, null, 60, null, null, null, null, null, null, null],
      ],
      accomp: 'feltPianoWarm',
      bass: 'celloPedal',
      perc: 'none',
      dynamics: 0.74,
    },
    {
      name: '再现 A · 暖灯重奏',
      bars: 6,
      chords: [C.Fmaj7, C.Dm9, C.Bbmaj7, C.Am7_F, C.Gm7_F, C.C7],
      lead: 'feltPiano',
      leadPhrase: [
        [69, null, 72, null, 76, null, 74, null, 72, null, 74, null, 69, null, null, null],
        [70, null, 74, null, 77, null, 76, null, 72, null, null, null, 69, null, null, null],
        [67, null, 70, null, 72, null, 76, null, 72, null, null, null, null, null, null, null],
      ],
      counter: 'cello',
      counterPhrase: [
        [57, null, null, null, 60, null, null, null, 62, null, null, null, 57, null, null, null],
        [58, null, null, null, 60, null, null, null, 55, null, null, null, 60, null, null, null],
      ],
      accomp: 'guitarFingerpick',
      bass: 'softRoot',
      perc: 'hearthSoft',
      dynamics: 0.90,
    },
    {
      name: '尾声 · 茶凉余温',
      bars: 4,
      chords: [C.Bbmaj7, C.Am7_F, C.Gm7_F, C.Fmaj7],
      lead: 'feltPiano',
      leadPhrase: [
        [74, null, null, null, 72, null, 69, null, 70, null, null, null, 67, null, null, null],
        [69, null, null, null, 67, null, null, null, 65, null, null, null, null, null, null, null],
      ],
      counter: 'cello',
      counterPhrase: [
        [58, null, null, null, null, null, null, null, 57, null, null, null, null, null, null, null],
        [55, null, null, null, null, null, null, null, 53, null, null, null, null, null, null, null],
      ],
      accomp: 'guitarFingerpick',
      bass: 'none',
      perc: 'none',
      dynamics: 0.56,
    },
  ],
};

const LOFT_COMPOSITION: ZoneComposition = {
  zone: 'loft',
  title: '阁楼像素爵士夜',
  instruments: '电钢·爵士贝斯·芯片音铃',
  bpm: 98,
  stepsPerBar: 16,
  swing: 0.14,
  baseFilterScale: 0.92,
  echoSend: 0.34,
  // Total: 4 + 8 + 8 + 8 + 8 + 8 + 4 = 48 bars = 117.6s @ 98 BPM
  sections: [
    {
      name: '像素前奏 · 暖机电钢',
      bars: 4,
      chords: [C.Cm9, C.Fm9, C.Bb13, C.Ebmaj9],
      lead: 'chipBell',
      leadPhrase: [
        [null, null, 79, null, null, null, 75, null, null, null, 74, null, 72, null, null, null],
        [null, null, 74, null, null, null, 75, null, 79, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'rhodesComp',
      bass: 'none',
      perc: 'none',
      dynamics: 0.62,
    },
    {
      name: '主歌 A · 爵士微醺',
      bars: 8,
      chords: [C.Cm9, C.Fm9, C.Bb13, C.Ebmaj9, C.Abmaj7, C.Dm7b5, C.G7b9, C.Cm9],
      lead: 'rhodes',
      leadPhrase: [
        [75, null, null, 74, 72, null, 70, null, 72, null, null, null, 67, null, 70, null],
        [72, null, 74, null, 75, null, 79, null, 74, null, null, null, null, null, 75, null],
        [79, null, null, 77, 75, null, 74, null, 72, null, 74, null, 70, null, null, null],
        [71, null, 74, null, 75, null, 74, null, 72, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'lofiBrush',
      dynamics: 0.80,
    },
    {
      name: '变奏 A2 · 芯片音铃闪烁',
      bars: 8,
      chords: [C.Cm9, C.Fm9, C.Bb13, C.Ebmaj9, C.Abmaj7, C.Dm7b5, C.G7b9, C.Cm9],
      lead: 'chipBell',
      leadPhrase: [
        [79, null, 75, null, 74, null, 72, null, 75, null, null, 74, 72, null, 70, null],
        [74, null, 75, null, 79, null, 82, null, 79, null, null, null, 75, null, null, null],
        [84, null, null, 82, 79, null, 77, null, 75, null, 74, null, 72, null, null, null],
        [74, null, 75, null, 79, null, 77, null, 75, null, null, null, null, null, null, null],
      ],
      counter: 'rhodes',
      counterPhrase: [
        [null, null, null, null, 67, null, null, null, null, null, 70, null, null, null, null, null],
        [null, null, 72, null, null, null, 70, null, null, null, null, null, 67, null, null, null],
      ],
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'lofiBrush',
      dynamics: 0.88,
    },
    {
      name: '桥段 B · 阁楼星窗',
      bars: 8,
      chords: [C.Abmaj7, C.Bb13, C.Gm7_Eb, C.Cm9, C.Fm9, C.F9_Eb, C.Bb13, C.G7b9],
      lead: 'rhodes',
      leadPhrase: [
        [80, null, null, 79, 77, null, 75, null, 74, null, null, 75, 77, null, null, null],
        [79, null, null, 77, 75, null, 74, null, 72, null, null, null, 70, null, null, null],
        [75, null, 77, null, 79, null, 77, null, 75, null, 74, null, 72, null, null, null],
        [74, null, 75, null, 77, null, 79, null, 77, null, null, null, 74, null, null, null],
      ],
      counter: 'chipBell',
      counterPhrase: [
        [null, null, 84, null, null, null, null, null, 82, null, null, null, 79, null, null, null],
        [null, null, 80, null, null, null, 79, null, null, null, 77, null, null, null, null, null],
      ],
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'lofiBrush',
      dynamics: 0.92,
    },
    {
      name: '即兴独奏 · Lo-Fi 漫步',
      bars: 8,
      chords: [C.Cm9, C.F9_Eb, C.Fm9, C.Bb13, C.Ebmaj9, C.Abmaj7, C.Dm7b5, C.G7b9],
      lead: 'rhodes',
      leadPhrase: [
        [72, null, 75, 77, 79, null, 75, null, 74, null, 72, 70, 72, null, null, null],
        [77, null, 79, 80, 79, null, 77, null, 75, null, 74, null, 70, null, null, null],
        [79, null, 82, null, 84, null, 82, 79, 77, null, 75, null, 74, null, 72, null],
        [74, null, 75, 77, 74, null, 71, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'chipBell',
      counterPhrase: [
        [null, null, null, null, null, null, 84, null, null, null, null, null, 82, null, null, null],
        [null, null, null, null, 79, null, null, null, null, null, 80, null, null, null, null, null],
      ],
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'lofiBrush',
      dynamics: 0.86,
    },
    {
      name: '再现 A · 霓虹夜色',
      bars: 8,
      chords: [C.Cm9, C.Fm9, C.Bb13, C.Ebmaj9, C.Abmaj7, C.Dm7b5, C.G7b9, C.Cm9],
      lead: 'rhodes',
      leadPhrase: [
        [75, null, null, 74, 72, null, 70, null, 72, null, null, null, 67, null, 70, null],
        [72, null, 74, null, 75, null, 79, null, 74, null, null, null, null, null, 75, null],
        [79, null, null, 77, 75, null, 74, null, 72, null, 74, null, 70, null, null, null],
        [74, null, 75, null, 79, null, 77, null, 75, null, null, null, null, null, null, null],
      ],
      counter: 'chipBell',
      counterPhrase: [
        [79, null, null, null, 75, null, null, null, 77, null, null, null, 74, null, null, null],
        [80, null, null, null, 79, null, null, null, 77, null, null, null, 75, null, null, null],
      ],
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'lofiBrush',
      dynamics: 0.94,
    },
    {
      name: '尾声 · 像素熄灯',
      bars: 4,
      chords: [C.Abmaj7, C.Bb13, C.Ebmaj9, C.Cm9],
      lead: 'chipBell',
      leadPhrase: [
        [79, null, null, null, 77, null, 75, null, 74, null, null, null, 70, null, null, null],
        [75, null, null, null, 74, null, null, null, 72, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'rhodesComp',
      bass: 'softRoot',
      perc: 'none',
      dynamics: 0.58,
    },
  ],
};

const SUNROOM_COMPOSITION: ZoneComposition = {
  zone: 'sunroom',
  title: '玻璃花房抹茶午后',
  instruments: '竖琴·竹笛·钢片琴',
  bpm: 88,
  stepsPerBar: 16,
  swing: 0.02,
  baseFilterScale: 1.04,
  echoSend: 0.42,
  // Total: 4 + 8 + 8 + 6 + 8 + 6 + 4 = 44 bars = 120.0s @ 88 BPM
  sections: [
    {
      name: '花露序曲',
      bars: 4,
      chords: [C.Dmaj7, C.Gmaj7_D, C.Fsm7, C.A7sus4],
      lead: 'celesta',
      leadPhrase: [
        [78, null, null, null, 76, null, 74, null, 73, null, null, null, 69, null, null, null],
        [74, null, null, null, 76, null, 78, null, 81, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'harpArp',
      bass: 'none',
      perc: 'none',
      dynamics: 0.62,
      glissScale: [62, 66, 69, 73, 74, 78, 81],
    },
    {
      name: '主歌 A · 抹茶微苦甜',
      bars: 8,
      chords: [C.Dmaj7, C.Fsm7, C.Bm9, C.Gmaj7_D, C.Dmaj7, C.Em7_D, C.A7sus4, C.A9],
      lead: 'bambooFlute',
      leadPhrase: [
        [74, null, 76, null, 78, null, 81, null, 78, null, null, null, 76, null, 74, null],
        [73, null, null, 74, 76, null, 73, null, 71, null, null, null, null, null, 74, null],
        [78, null, 81, null, 83, null, 81, null, 78, null, 76, null, 74, null, null, null],
        [76, null, 78, null, 76, null, 73, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'harpArp',
      bass: 'softRoot',
      perc: 'sunroomChime',
      dynamics: 0.80,
    },
    {
      name: '变奏 A2 · 钢片琴光斑',
      bars: 8,
      chords: [C.Dmaj7, C.Fsm7, C.Bm9, C.Gmaj7_D, C.Em7_D, C.Fsm7, C.Gmaj7_D, C.A9],
      lead: 'bambooFlute',
      leadPhrase: [
        [78, null, 81, null, 85, null, 83, null, 81, null, null, null, 78, null, 76, null],
        [74, null, 76, null, 78, null, 74, null, 71, null, null, null, null, null, 76, null],
        [79, null, 78, null, 76, null, 74, null, 78, null, 81, null, 79, null, 78, null],
        [76, null, 74, null, 73, null, 74, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'celesta',
      counterPhrase: [
        [null, null, 86, null, null, null, 85, null, null, null, 81, null, null, null, null, null],
        [null, null, 83, null, null, null, 81, null, null, null, 78, null, null, null, null, null],
      ],
      accomp: 'harpArp',
      bass: 'softRoot',
      perc: 'sunroomChime',
      dynamics: 0.88,
    },
    {
      name: '桥段 B · 玻璃穹顶',
      bars: 6,
      chords: [C.Gmaj7_D, C.A9, C.Fsm7, C.Bm9, C.Em7_D, C.A7sus4],
      lead: 'celesta',
      leadPhrase: [
        [83, null, 81, null, 78, null, 76, null, 78, null, 81, null, 85, null, null, null],
        [83, null, null, 81, 78, null, 74, null, 76, null, null, null, 78, null, null, null],
        [79, null, 78, null, 76, null, 74, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'bambooFlute',
      counterPhrase: [
        [71, null, null, null, 73, null, null, null, 74, null, null, null, 78, null, null, null],
        [76, null, null, null, 74, null, null, null, 73, null, null, null, null, null, null, null],
      ],
      accomp: 'harpArp',
      bass: 'celloPedal',
      perc: 'sunroomChime',
      dynamics: 0.90,
      glissScale: [62, 66, 69, 71, 74, 78, 81, 83],
    },
    {
      name: '间奏 · 竖琴花瓣雨',
      bars: 8,
      chords: [C.Bm9, C.Gmaj7_D, C.Dmaj7, C.A9, C.Bm9, C.Em7_D, C.Gmaj7_D, C.A7sus4],
      lead: 'harp',
      leadPhrase: [
        [74, null, 78, null, 81, null, 78, null, 74, null, 71, null, 74, null, null, null],
        [76, null, 78, null, 81, null, 85, null, 81, null, null, null, 78, null, null, null],
        [83, null, 81, null, 79, null, 78, null, 76, null, 74, null, 71, null, 74, null],
        [76, null, 78, null, 79, null, 81, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'celesta',
      counterPhrase: [
        [null, null, null, null, 86, null, null, null, null, null, null, null, 81, null, null, null],
        [null, null, null, null, 83, null, null, null, null, null, 81, null, null, null, null, null],
      ],
      accomp: 'feltPianoWarm',
      bass: 'softRoot',
      perc: 'none',
      dynamics: 0.76,
    },
    {
      name: '再现 A · 午后清风',
      bars: 6,
      chords: [C.Dmaj7, C.Fsm7, C.Bm9, C.Gmaj7_D, C.Em7_D, C.A9],
      lead: 'bambooFlute',
      leadPhrase: [
        [74, null, 76, null, 78, null, 81, null, 78, null, 76, null, 74, null, null, null],
        [83, null, 81, null, 78, null, 74, null, 76, null, null, null, 78, null, null, null],
        [79, null, 78, null, 76, null, 73, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'celesta',
      counterPhrase: [
        [78, null, null, null, 81, null, null, null, 83, null, null, null, 78, null, null, null],
        [79, null, null, null, 78, null, null, null, 76, null, null, null, 81, null, null, null],
      ],
      accomp: 'harpArp',
      bass: 'softRoot',
      perc: 'sunroomChime',
      dynamics: 0.92,
    },
    {
      name: '尾声 · 琉璃余韵',
      bars: 4,
      chords: [C.Gmaj7_D, C.Fsm7, C.Em7_D, C.Dmaj7],
      lead: 'celesta',
      leadPhrase: [
        [83, null, null, null, 81, null, 78, null, 76, null, null, null, 74, null, null, null],
        [78, null, null, null, 76, null, null, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'harpArp',
      bass: 'softRoot',
      perc: 'none',
      dynamics: 0.56,
    },
  ],
};

const POND_COMPOSITION: ZoneComposition = {
  zone: 'pond',
  title: '绒溪鱼塘锦鲤圆舞曲',
  instruments: '竖琴·木琴·水波钟琴',
  bpm: 92,
  stepsPerBar: 12, // True 3/4 waltz (3 beats × 4 sixteenths = 12 steps per bar)
  swing: 0.0,
  baseFilterScale: 1.05,
  echoSend: 0.44,
  // Total: 6 + 10 + 10 + 10 + 10 + 8 + 6 = 60 bars × 3 beats / 92 BPM = 117.4s
  sections: [
    {
      name: '涟漪序舞',
      bars: 6,
      chords: [C.Cmaj7_L, C.D_C, C.Cmaj7_L, C.D_C, C.Bm7_L, C.Em9_L],
      lead: 'waterBell',
      leadPhrase: [
        [79, null, null, null, 78, null, null, null, 76, null, null, null],
        [74, null, null, null, 78, null, null, null, 81, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'waltzHarp',
      bass: 'none',
      perc: 'none',
      dynamics: 0.62,
      glissScale: [60, 64, 66, 67, 71, 74, 78, 79],
    },
    {
      name: '主歌 A · 锦鲤回旋',
      bars: 10,
      chords: [
        C.Cmaj7_L, C.D_C, C.Bm7_L, C.Em9_L, C.Am9_L,
        C.D_C, C.Gmaj7_L, C.Cmaj9s11, C.D_C, C.Cmaj7_L,
      ],
      lead: 'marimba',
      leadPhrase: [
        [72, null, 76, null, 79, null, null, null, 78, null, 76, null],
        [74, null, null, null, 78, null, null, null, 81, null, null, null],
        [79, null, 78, null, 76, null, 74, null, 71, null, null, null],
        [72, null, 74, null, 76, null, null, null, 79, null, null, null],
        [78, null, null, null, 74, null, null, null, 72, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'waltzHarp',
      bass: 'waltzPluck',
      perc: 'waltzWood',
      dynamics: 0.80,
    },
    {
      name: '变奏 A2 · 水波钟琴',
      bars: 10,
      chords: [
        C.Cmaj7_L, C.D_C, C.Bm7_L, C.Em9_L, C.Am9_L,
        C.D_C, C.Gmaj7_L, C.Em9_L, C.D_C, C.Cmaj7_L,
      ],
      lead: 'waterBell',
      leadPhrase: [
        [79, null, null, null, 83, null, 81, null, 79, null, 78, null],
        [81, null, null, null, 78, null, null, null, 74, null, null, null],
        [79, null, 81, null, 83, null, null, null, 81, null, 79, null],
        [76, null, null, null, 78, null, null, null, 79, null, null, null],
        [81, null, 78, null, 76, null, null, null, 74, null, null, null],
      ],
      counter: 'marimba',
      counterPhrase: [
        [null, null, null, null, 72, null, null, null, 76, null, null, null],
        [null, null, null, null, 74, null, null, null, 78, null, null, null],
      ],
      accomp: 'waltzHarp',
      bass: 'waltzPluck',
      perc: 'waltzWood',
      dynamics: 0.88,
    },
    {
      name: '桥段 B · 星辉浮光',
      bars: 10,
      chords: [
        C.Gmaj7_L, C.Dmaj7_L, C.Em9_L, C.Bm7_L, C.Cmaj9s11,
        C.D_C, C.Em9_L, C.Am9_L, C.D_C, C.Gmaj7_L,
      ],
      lead: 'harp',
      leadPhrase: [
        [83, null, null, null, 81, null, 79, null, 78, null, null, null],
        [81, null, null, null, 78, null, 74, null, 76, null, null, null],
        [79, null, 81, null, 83, null, 86, null, 83, null, null, null],
        [81, null, null, null, 79, null, 76, null, 74, null, null, null],
        [78, null, null, null, 79, null, null, null, 83, null, null, null],
      ],
      counter: 'waterBell',
      counterPhrase: [
        [null, null, null, null, null, null, null, null, 86, null, null, null],
        [null, null, null, null, null, null, null, null, 83, null, null, null],
      ],
      accomp: 'waltzHarp',
      bass: 'waltzPluck',
      perc: 'waltzWood',
      dynamics: 0.92,
      glissScale: [60, 62, 64, 66, 67, 71, 74, 78, 79],
    },
    {
      name: '间奏独奏 · 荷叶露珠',
      bars: 10,
      chords: [
        C.Em9_L, C.D_C, C.Cmaj7_L, C.Bm7_L, C.Am9_L,
        C.Gmaj7_L, C.Cmaj9s11, C.D_C, C.Bm7_L, C.Em9_L,
      ],
      lead: 'marimba',
      leadPhrase: [
        [76, null, 79, null, 83, null, 79, null, 78, null, 74, null],
        [76, null, 74, null, 72, null, 71, null, 74, null, null, null],
        [72, null, 76, null, 79, null, 78, null, 79, null, 83, null],
        [81, null, 78, null, 76, null, 74, null, 71, null, null, null],
        [76, null, null, null, 74, null, null, null, 71, null, null, null],
      ],
      counter: 'waterBell',
      counterPhrase: [
        [83, null, null, null, null, null, null, null, 81, null, null, null],
        [79, null, null, null, null, null, null, null, 78, null, null, null],
      ],
      accomp: 'waltzHarp',
      bass: 'softRoot',
      perc: 'none',
      dynamics: 0.78,
    },
    {
      name: '再现 A · 锦鲤共舞',
      bars: 8,
      chords: [C.Cmaj7_L, C.D_C, C.Bm7_L, C.Em9_L, C.Am9_L, C.D_C, C.Cmaj9s11, C.D_C],
      lead: 'waterBell',
      leadPhrase: [
        [79, null, 83, null, 86, null, 83, null, 81, null, 78, null],
        [79, null, 78, null, 76, null, 74, null, 71, null, null, null],
        [76, null, 79, null, 81, null, 83, null, 79, null, null, null],
        [78, null, 81, null, 83, null, null, null, 79, null, null, null],
      ],
      counter: 'marimba',
      counterPhrase: [
        [72, null, null, null, 76, null, null, null, 79, null, null, null],
        [74, null, null, null, 78, null, null, null, 81, null, null, null],
      ],
      accomp: 'waltzHarp',
      bass: 'waltzPluck',
      perc: 'waltzWood',
      dynamics: 0.94,
    },
    {
      name: '尾声 · 池面归静',
      bars: 6,
      chords: [C.Cmaj7_L, C.D_C, C.Cmaj9s11, C.D_C, C.Cmaj7_L, C.Cmaj7_L],
      lead: 'waterBell',
      leadPhrase: [
        [83, null, null, null, 81, null, null, null, 78, null, null, null],
        [79, null, null, null, 76, null, null, null, 72, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'waltzHarp',
      bass: 'softRoot',
      perc: 'none',
      dynamics: 0.56,
    },
  ],
};

const FARM_COMPOSITION: ZoneComposition = {
  zone: 'farm',
  title: '风车田园丰收曲',
  instruments: '班卓琴·木笛·拨弦贝斯',
  bpm: 112,
  stepsPerBar: 16,
  swing: 0.06,
  baseFilterScale: 1.02,
  echoSend: 0.26,
  // Total: 4 + 8 + 8 + 8 + 8 + 4 + 12 + 4 = 56 bars = 120.0s @ 112 BPM
  sections: [
    {
      name: '风车起转',
      bars: 4,
      chords: [C.D_triad, C.G_D, C.D_triad, C.A_D],
      lead: 'banjo',
      leadPhrase: [
        [74, null, 78, null, 81, null, 78, 76, 74, null, 71, null, 69, null, null, null],
        [74, null, 76, null, 78, null, 76, null, 73, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'banjoRoll',
      bass: 'none',
      perc: 'morningShaker',
      dynamics: 0.68,
    },
    {
      name: '主歌 A · 麦浪欢歌',
      bars: 8,
      chords: [C.D_triad, C.A_D, C.Bm9, C.G_D, C.D_triad, C.G_D, C.Em7_D, C.A_D],
      lead: 'recorder',
      leadPhrase: [
        [74, null, 76, null, 78, null, 81, null, 78, null, 76, null, 74, null, null, null],
        [71, null, 74, null, 78, null, 76, null, 74, null, null, null, 71, null, null, null],
        [74, null, 78, null, 81, null, 83, null, 81, null, 78, null, 74, null, null, null],
        [76, null, 78, null, 79, null, 78, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'banjoRoll',
      bass: 'folkAlternating',
      perc: 'farmBounce',
      dynamics: 0.84,
    },
    {
      name: '变奏 A2 · 班卓跃动',
      bars: 8,
      chords: [C.D_triad, C.A_D, C.Bm9, C.G_D, C.D_triad, C.Fsm7, C.G_D, C.A_D],
      lead: 'recorder',
      leadPhrase: [
        [78, null, 81, null, 86, null, 83, 81, 78, null, 76, null, 74, null, 76, null],
        [78, null, 81, null, 79, null, 78, null, 74, null, null, null, 71, null, null, null],
        [74, null, 78, null, 81, null, 85, null, 83, null, 81, null, 78, null, 76, null],
        [74, null, 76, null, 78, null, 79, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'banjo',
      counterPhrase: [
        [null, null, 74, null, null, null, 78, null, null, null, 81, null, null, null, 78, null],
        [null, null, 71, null, null, null, 74, null, null, null, 76, null, null, null, 73, null],
      ],
      accomp: 'banjoRoll',
      bass: 'folkAlternating',
      perc: 'farmBounce',
      dynamics: 0.92,
    },
    {
      name: '副歌 B · 丰收田埂',
      bars: 8,
      chords: [C.G_D, C.A_D, C.Fsm7, C.Bm9, C.G_D, C.E7_D, C.A7sus4, C.A_D],
      lead: 'recorder',
      leadPhrase: [
        [83, null, null, 81, 79, null, 78, null, 81, null, 78, null, 74, null, null, null],
        [85, null, null, 83, 81, null, 78, null, 74, null, null, null, 71, null, null, null],
        [79, null, 81, null, 83, null, 81, null, 80, null, 76, null, 79, null, null, null],
        [81, null, null, null, 79, null, 78, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'banjo',
      counterPhrase: [
        [79, null, 74, null, 81, null, 76, null, 78, null, 73, null, 74, null, 71, null],
        [79, null, 74, null, 76, null, 71, null, 76, null, 74, null, 73, null, null, null],
      ],
      accomp: 'banjoRoll',
      bass: 'folkAlternating',
      perc: 'farmBounce',
      dynamics: 0.96,
    },
    {
      name: '独奏 · 班卓田园舞',
      bars: 8,
      chords: [C.D_triad, C.G_D, C.A_D, C.D_triad, C.Bm9, C.G_D, C.Em7_D, C.A_D],
      lead: 'banjo',
      leadPhrase: [
        [74, 76, 78, null, 81, null, 78, 76, 79, null, 78, 76, 74, null, 71, null],
        [73, 76, 81, null, 79, null, 76, null, 74, null, 78, null, 81, null, null, null],
        [83, null, 81, 78, 74, null, 71, null, 79, null, 78, 76, 74, null, 71, null],
        [76, 78, 79, null, 81, null, 79, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guitarFingerpick',
      bass: 'folkAlternating',
      perc: 'farmBounce',
      dynamics: 0.88,
    },
    {
      name: '呼吸段 · 稻香歇脚',
      bars: 4,
      chords: [C.Gmaj7_D, C.Fsm7, C.Em7_D, C.A7sus4],
      lead: 'recorder',
      leadPhrase: [
        [79, null, null, null, 78, null, 74, null, 76, null, null, null, 74, null, null, null],
        [71, null, null, null, 74, null, null, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guitarFingerpick',
      bass: 'softRoot',
      perc: 'morningShaker',
      dynamics: 0.70,
    },
    {
      name: '再现 A · 满载欢庆',
      bars: 12,
      chords: [
        C.D_triad, C.A_D, C.Bm9, C.G_D,
        C.D_triad, C.G_D, C.Em7_D, C.A_D,
        C.G_D, C.A_D, C.Bm9, C.A_D,
      ],
      lead: 'recorder',
      leadPhrase: [
        [74, null, 76, null, 78, null, 81, null, 78, null, 76, null, 74, null, null, null],
        [71, null, 74, null, 78, null, 76, null, 74, null, null, null, 71, null, null, null],
        [78, null, 81, null, 86, null, 83, null, 81, null, 78, null, 76, null, null, null],
        [79, null, 81, null, 83, null, 85, null, 86, null, null, null, null, null, null, null],
      ],
      counter: 'banjo',
      counterPhrase: [
        [74, null, 78, null, 73, null, 76, null, 71, null, 74, null, 79, null, 74, null],
        [78, null, 81, null, 79, null, 74, null, 76, null, 79, null, 81, null, 76, null],
      ],
      accomp: 'banjoRoll',
      bass: 'folkAlternating',
      perc: 'farmBounce',
      dynamics: 0.98,
    },
    {
      name: '尾声 · 风车轻停',
      bars: 4,
      chords: [C.G_D, C.A_D, C.D6, C.Dmaj7],
      lead: 'banjo',
      leadPhrase: [
        [79, null, null, null, 78, null, 76, null, 74, null, null, null, 71, null, null, null],
        [73, null, null, null, 76, null, null, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guitarFingerpick',
      bass: 'softRoot',
      perc: 'none',
      dynamics: 0.62,
    },
  ],
};

const STATION_COMPOSITION: ZoneComposition = {
  zone: 'station',
  title: '森林小火车站台',
  instruments: '巴黎手风琴·拨弦提琴·轻刷鼓',
  bpm: 104,
  stepsPerBar: 16,
  swing: 0.05,
  baseFilterScale: 0.96,
  echoSend: 0.34,
  // Total: 4 + 8 + 8 + 8 + 8 + 10 + 6 = 52 bars = 120.0s @ 104 BPM
  sections: [
    {
      name: '铁轨序曲',
      bars: 4,
      chords: [C.Amaj7, C.Fsm9, C.Dmaj7_A, C.E7sus4],
      lead: 'pizzicato',
      leadPhrase: [
        [73, null, 76, null, 81, null, 76, null, 73, null, 71, null, 69, null, null, null],
        [74, null, 76, null, 78, null, 76, null, 71, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'accordionPompe',
      bass: 'none',
      perc: 'trainBrush',
      dynamics: 0.65,
    },
    {
      name: '主歌 A · 检票风铃',
      bars: 8,
      chords: [C.Amaj7, C.Csm7, C.Fsm9, C.Dmaj7_A, C.Amaj7, C.Bm7_A, C.E7sus4, C.E7_A],
      lead: 'accordion',
      leadPhrase: [
        [73, null, null, 76, 81, null, 80, null, 76, null, null, null, 73, null, 71, null],
        [73, null, 74, null, 76, null, 73, null, 69, null, null, null, null, null, 73, null],
        [76, null, 81, null, 83, null, 81, null, 78, null, 76, null, 74, null, null, null],
        [76, null, 74, null, 73, null, 71, null, 71, null, null, null, null, null, null, null],
      ],
      counter: 'pizzicato',
      counterPhrase: [
        [null, null, null, null, 73, null, null, null, null, null, 76, null, null, null, null, null],
        [null, null, 74, null, null, null, 71, null, null, null, null, null, 76, null, null, null],
      ],
      accomp: 'accordionPompe',
      bass: 'folkAlternating',
      perc: 'trainBrush',
      dynamics: 0.82,
    },
    {
      name: '变奏 A2 · 林间小调',
      bars: 8,
      chords: [C.Fsm9, C.Csm7, C.Dmaj7_A, C.Amaj7, C.Bm7_A, C.Cs7, C.Fsm9, C.E7_A],
      lead: 'accordion',
      leadPhrase: [
        [78, null, null, 80, 81, null, 80, null, 78, null, 76, null, 73, null, null, null],
        [74, null, 76, null, 78, null, 81, null, 76, null, null, null, 73, null, null, null],
        [74, null, 76, null, 78, null, 77, null, 73, null, 77, null, 80, null, null, null],
        [78, null, 81, null, 80, null, 78, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'pizzicato',
      counterPhrase: [
        [73, null, null, null, 76, null, null, null, 74, null, null, null, 73, null, null, null],
        [71, null, null, null, 77, null, null, null, 78, null, null, null, 76, null, null, null],
      ],
      accomp: 'accordionPompe',
      bass: 'folkAlternating',
      perc: 'trainBrush',
      dynamics: 0.88,
    },
    {
      name: '桥段 B · 车窗松影',
      bars: 8,
      chords: [C.Dmaj7_A, C.E7_A, C.Csm7, C.Fsm9, C.Bm7_A, C.Dmaj7_A, C.E7sus4, C.E7_A],
      lead: 'pizzicato',
      leadPhrase: [
        [81, null, 78, null, 76, null, 74, null, 76, null, 80, null, 83, null, null, null],
        [85, null, 83, null, 81, null, 78, null, 76, null, null, null, 73, null, null, null],
        [74, null, 76, null, 78, null, 81, null, 78, null, 76, null, 74, null, null, null],
        [76, null, 78, null, 80, null, 83, null, 80, null, null, null, null, null, null, null],
      ],
      counter: 'accordion',
      counterPhrase: [
        [69, null, null, null, 71, null, null, null, 73, null, null, null, 76, null, null, null],
        [71, null, null, null, 74, null, null, null, 76, null, null, null, 74, null, null, null],
      ],
      accomp: 'guitarFingerpick',
      bass: 'folkAlternating',
      perc: 'trainBrush',
      dynamics: 0.90,
    },
    {
      name: '独奏 · 巴黎木偶圆舞',
      bars: 8,
      chords: [C.Amaj7, C.Fsm9, C.Bm7_A, C.E7_A, C.Csm7, C.Fsm9, C.Dmaj7_A, C.E7_A],
      lead: 'accordion',
      leadPhrase: [
        [81, null, 80, 78, 76, null, 73, null, 78, null, 76, 74, 73, null, 69, null],
        [74, null, 76, 78, 80, null, 76, null, 83, null, 81, null, 80, null, null, null],
        [85, null, 83, 81, 80, null, 76, null, 81, null, 80, 78, 76, null, 73, null],
        [74, null, 78, null, 81, null, 80, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'pizzicato',
      counterPhrase: [
        [null, null, 73, null, null, null, 76, null, null, null, 78, null, null, null, 76, null],
        [null, null, 74, null, null, null, 78, null, null, null, 80, null, null, null, 76, null],
      ],
      accomp: 'accordionPompe',
      bass: 'folkAlternating',
      perc: 'trainBrush',
      dynamics: 0.94,
    },
    {
      name: '再现 A · 启程汽笛',
      bars: 10,
      chords: [
        C.Amaj7, C.Csm7, C.Fsm9, C.Dmaj7_A, C.Amaj7,
        C.Bm7_A, C.E7_A, C.Csm7, C.Fsm9, C.E7_A,
      ],
      lead: 'accordion',
      leadPhrase: [
        [73, null, null, 76, 81, null, 80, null, 76, null, null, null, 73, null, 71, null],
        [73, null, 74, null, 76, null, 73, null, 69, null, null, null, null, null, 73, null],
        [76, null, 81, null, 83, null, 81, null, 78, null, 76, null, 74, null, null, null],
        [80, null, 81, null, 83, null, 85, null, 81, null, null, null, 78, null, null, null],
        [76, null, 78, null, 80, null, 81, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'pizzicato',
      counterPhrase: [
        [76, null, null, null, 80, null, null, null, 81, null, null, null, 78, null, null, null],
        [73, null, null, null, 74, null, null, null, 76, null, null, null, 80, null, null, null],
      ],
      accomp: 'accordionPompe',
      bass: 'folkAlternating',
      perc: 'trainBrush',
      dynamics: 0.95,
    },
    {
      name: '尾声 · 列车远去',
      bars: 6,
      chords: [C.Dmaj7_A, C.Csm7, C.Bm7_A, C.E7sus4, C.A6, C.Amaj7],
      lead: 'accordion',
      leadPhrase: [
        [78, null, null, null, 76, null, 73, null, 74, null, null, null, 71, null, null, null],
        [73, null, null, null, 71, null, null, null, 69, null, null, null, null, null, null, null],
      ],
      counter: 'pizzicato',
      counterPhrase: [
        [null, null, null, null, 76, null, null, null, null, null, null, null, 71, null, null, null],
        [null, null, null, null, 73, null, null, null, 69, null, null, null, null, null, null, null],
      ],
      accomp: 'guitarFingerpick',
      bass: 'softRoot',
      perc: 'none',
      dynamics: 0.58,
    },
  ],
};

const HOTSPRING_COMPOSITION: ZoneComposition = {
  zone: 'hotspring',
  title: '樱花温泉雾霭禅曲',
  instruments: '古筝刮奏·尺八·空灵钵',
  bpm: 76,
  stepsPerBar: 16,
  swing: 0.0,
  baseFilterScale: 0.90,
  echoSend: 0.48,
  // Total: 4 + 6 + 6 + 6 + 6 + 6 + 4 = 38 bars = 120.0s @ 76 BPM
  sections: [
    {
      name: '雾霭初生',
      bars: 4,
      chords: [C.D_zen, C.G_zen, C.Bm_zen, C.Asus_zen],
      lead: 'singingBowl',
      leadPhrase: [
        [74, null, null, null, null, null, null, null, 78, null, null, null, null, null, null, null],
        [71, null, null, null, null, null, null, null, 69, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guzhengFlow',
      bass: 'zenDrone',
      perc: 'zenBowl',
      dynamics: 0.58,
      glissScale: [62, 64, 66, 69, 71, 74, 76, 78, 81],
    },
    {
      name: '主歌 A · 樱落汤池',
      bars: 6,
      chords: [C.D_zen, C.Bm_zen, C.G_zen, C.Asus_zen, C.Em_zen, C.D_zen],
      lead: 'shakuhachi',
      leadPhrase: [
        [74, null, null, null, 76, null, 78, null, 81, null, null, null, 78, null, null, null],
        [76, null, null, null, 74, null, 71, null, 69, null, null, null, null, null, null, null],
        [71, null, null, 74, 76, null, 74, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'guzhengFlow',
      bass: 'zenDrone',
      perc: 'zenBowl',
      dynamics: 0.78,
    },
    {
      name: '变奏 A2 · 古筝流水',
      bars: 6,
      chords: [C.D_zen, C.Fsm_zen, C.G_zen, C.Bm_zen, C.Em_zen, C.Asus_zen],
      lead: 'guzheng',
      leadPhrase: [
        [74, null, 78, null, 81, null, 83, null, 81, null, 78, null, 76, null, null, null],
        [74, null, 71, null, 69, null, 71, null, 74, null, null, null, 78, null, null, null],
        [76, null, 78, null, 81, null, 78, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'singingBowl',
      counterPhrase: [
        [81, null, null, null, null, null, null, null, null, null, null, null, 78, null, null, null],
        [74, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
      ],
      accomp: 'guzhengFlow',
      bass: 'zenDrone',
      perc: 'zenBowl',
      dynamics: 0.84,
      glissScale: [62, 64, 66, 69, 71, 74, 76, 78, 81],
    },
    {
      name: '桥段 B · 山间暖雾',
      bars: 6,
      chords: [C.G_zen, C.Asus_zen, C.Fsm_zen, C.Bm_zen, C.Em_zen, C.Asus_zen],
      lead: 'shakuhachi',
      leadPhrase: [
        [83, null, null, null, 81, null, 78, null, 76, null, null, null, 78, null, null, null],
        [81, null, null, null, 78, null, 74, null, 71, null, null, null, null, null, null, null],
        [76, null, null, 78, 81, null, 78, null, 76, null, null, null, null, null, null, null],
      ],
      counter: 'guzheng',
      counterPhrase: [
        [null, null, 74, null, null, null, 78, null, null, null, 81, null, null, null, null, null],
        [null, null, 71, null, null, null, 74, null, null, null, 76, null, null, null, null, null],
      ],
      accomp: 'guzhengFlow',
      bass: 'zenDrone',
      perc: 'zenBowl',
      dynamics: 0.88,
    },
    {
      name: '禅意间奏 · 空灵钵音',
      bars: 6,
      chords: [C.Bm_zen, C.G_zen, C.D_zen, C.Asus_zen, C.G_zen, C.D_zen],
      lead: 'singingBowl',
      leadPhrase: [
        [83, null, null, null, null, null, null, null, 81, null, null, null, null, null, null, null],
        [78, null, null, null, null, null, null, null, 76, null, null, null, null, null, null, null],
        [74, null, null, null, null, null, null, null, 78, null, null, null, null, null, null, null],
      ],
      counter: 'shakuhachi',
      counterPhrase: [
        [null, null, null, null, 71, null, 74, null, null, null, null, null, 76, null, null, null],
        [null, null, null, null, 78, null, 74, null, null, null, null, null, null, null, null, null],
      ],
      accomp: 'guzhengFlow',
      bass: 'zenDrone',
      perc: 'none',
      dynamics: 0.72,
      glissScale: [62, 64, 66, 69, 71, 74, 78, 81],
    },
    {
      name: '再现 A · 晚风樱雪',
      bars: 6,
      chords: [C.D_zen, C.Bm_zen, C.G_zen, C.Asus_zen, C.Fsm_zen, C.D_zen],
      lead: 'shakuhachi',
      leadPhrase: [
        [74, null, null, null, 76, null, 78, null, 81, null, 83, null, 81, null, null, null],
        [78, null, null, null, 76, null, 74, null, 71, null, null, null, 69, null, null, null],
        [74, null, 76, null, 78, null, 76, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'guzheng',
      counterPhrase: [
        [78, null, null, null, 81, null, null, null, 83, null, null, null, 81, null, null, null],
        [76, null, null, null, 74, null, null, null, 78, null, null, null, 74, null, null, null],
      ],
      accomp: 'guzhengFlow',
      bass: 'zenDrone',
      perc: 'zenBowl',
      dynamics: 0.88,
    },
    {
      name: '尾声 · 静水无波',
      bars: 4,
      chords: [C.G_zen, C.Em_zen, C.Asus_zen, C.D_zen],
      lead: 'guzheng',
      leadPhrase: [
        [81, null, null, null, 78, null, null, null, 76, null, null, null, 74, null, null, null],
        [71, null, null, null, 69, null, null, null, 74, null, null, null, null, null, null, null],
      ],
      counter: 'singingBowl',
      counterPhrase: [
        [null, null, null, null, null, null, null, null, 74, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null, 86, null, null, null, null, null, null, null],
      ],
      accomp: 'none',
      bass: 'zenDrone',
      perc: 'none',
      dynamics: 0.56,
    },
  ],
};

const MARKET_COMPOSITION: ZoneComposition = {
  zone: 'market',
  title: '福瑞夜市灯火爵士',
  instruments: '琵琶·萨克斯·节日轻打击',
  bpm: 116,
  stepsPerBar: 16,
  swing: 0.18,
  baseFilterScale: 0.98,
  echoSend: 0.30,
  // Total: 4 + 8 + 8 + 8 + 8 + 8 + 10 + 4 = 58 bars = 120.0s @ 116 BPM
  sections: [
    {
      name: '灯火开市',
      bars: 4,
      chords: [C.Gm7_M, C.Cm7_M, C.F7_M, C.D7_M],
      lead: 'pipa',
      leadPhrase: [
        [79, null, 77, null, 74, null, 72, null, 74, null, 77, null, 79, null, null, null],
        [77, null, 74, null, 72, null, 70, null, 69, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'pipaSwing',
      bass: 'none',
      perc: 'nightMarketSwing',
      dynamics: 0.70,
    },
    {
      name: '主歌 A · 夜市摇摆',
      bars: 8,
      chords: [C.Gm7_M, C.Cm7_M, C.F7_M, C.Bbmaj7_M, C.Ebmaj7_M, C.Am7b5_M, C.D7_M, C.Gm7_M],
      lead: 'sax',
      leadPhrase: [
        [74, null, null, 77, 79, null, 77, null, 74, null, null, null, 70, null, 72, null],
        [74, null, 77, null, 81, null, 79, null, 77, null, null, null, null, null, 74, null],
        [79, null, null, 77, 75, null, 74, null, 72, null, 74, null, 70, null, null, null],
        [72, null, 74, null, 75, null, 74, null, 70, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'pipaSwing',
      bass: 'walkingJazz',
      perc: 'nightMarketSwing',
      dynamics: 0.84,
    },
    {
      name: '变奏 A2 · 琵琶珠玉',
      bars: 8,
      chords: [C.Gm7_M, C.Cm7_M, C.F7_M, C.Bbmaj7_M, C.Ebmaj7_M, C.Cm7_M, C.D7_M, C.Gm7_M],
      lead: 'pipa',
      leadPhrase: [
        [79, null, 82, null, 86, null, 82, 81, 79, null, 77, null, 74, null, 77, null],
        [79, null, 77, null, 74, null, 72, null, 74, null, null, null, 70, null, null, null],
        [75, null, 77, null, 79, null, 82, null, 79, null, 77, null, 75, null, 74, null],
        [72, null, 74, null, 78, null, 81, null, 79, null, null, null, null, null, null, null],
      ],
      counter: 'sax',
      counterPhrase: [
        [null, null, null, null, 70, null, null, null, null, null, 74, null, null, null, null, null],
        [null, null, 75, null, null, null, 74, null, null, null, 72, null, null, null, null, null],
      ],
      accomp: 'pipaSwing',
      bass: 'walkingJazz',
      perc: 'nightMarketSwing',
      dynamics: 0.90,
    },
    {
      name: '桥段 B · 花灯长街',
      bars: 8,
      chords: [C.Ebmaj7_M, C.F7_M, C.Dm7_M, C.G7_M, C.Cm7_M, C.F7_M, C.Bbmaj7_M, C.D7_M],
      lead: 'sax',
      leadPhrase: [
        [82, null, null, 81, 79, null, 77, null, 79, null, 77, null, 74, null, null, null],
        [81, null, null, 79, 77, null, 74, null, 71, null, null, null, 74, null, null, null],
        [75, null, 77, null, 79, null, 81, null, 82, null, 79, null, 77, null, null, null],
        [74, null, 77, null, 79, null, 81, null, 78, null, null, null, null, null, null, null],
      ],
      counter: 'pipa',
      counterPhrase: [
        [75, null, 79, null, 77, null, 81, null, 74, null, 77, null, 79, null, 74, null],
        [72, null, 75, null, 77, null, 81, null, 74, null, 77, null, 78, null, null, null],
      ],
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'nightMarketSwing',
      dynamics: 0.94,
    },
    {
      name: '独奏 · 萨克斯爵士摇摆',
      bars: 8,
      chords: [C.Gm7_M, C.G7_M, C.Cm7_M, C.F7_M, C.Bbmaj7_M, C.Ebmaj7_M, C.Am7b5_M, C.D7_M],
      lead: 'sax',
      leadPhrase: [
        [74, null, 77, 79, 82, null, 81, 79, 77, null, 74, null, 71, null, 74, null],
        [75, null, 77, 79, 81, null, 79, null, 77, null, 74, null, 70, null, null, null],
        [74, null, 77, 81, 82, null, 79, null, 75, null, 77, null, 79, null, 75, null],
        [74, null, 75, 77, 78, null, 81, null, 79, null, null, null, null, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'pipaSwing',
      bass: 'walkingJazz',
      perc: 'nightMarketSwing',
      dynamics: 0.92,
    },
    {
      name: '对答 · 琵琶萨克斯呼应',
      bars: 8,
      chords: [C.Gm7_M, C.Cm7_M, C.F7_M, C.Bbmaj7_M, C.Ebmaj7_M, C.Am7b5_M, C.D7_M, C.Gm7_M],
      lead: 'pipa',
      leadPhrase: [
        [79, null, 77, 74, 77, null, 79, null, null, null, null, null, null, null, null, null],
        [81, null, 79, 77, 74, null, 77, null, null, null, null, null, null, null, null, null],
        [82, null, 79, 77, 75, null, 74, null, null, null, null, null, null, null, null, null],
        [78, null, 81, 79, 78, null, 74, null, 79, null, null, null, null, null, null, null],
      ],
      counter: 'sax',
      counterPhrase: [
        [null, null, null, null, null, null, null, null, 79, null, 77, null, 75, null, 74, null],
        [null, null, null, null, null, null, null, null, 77, null, 79, null, 82, null, 79, null],
        [null, null, null, null, null, null, null, null, 75, null, 74, null, 72, null, 74, null],
        [null, null, null, null, null, null, null, null, 79, null, null, null, null, null, null, null],
      ],
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'nightMarketSwing',
      dynamics: 0.96,
    },
    {
      name: '再现 A · 宵夜欢腾',
      bars: 10,
      chords: [
        C.Gm7_M, C.Cm7_M, C.F7_M, C.Bbmaj7_M, C.Ebmaj7_M,
        C.Am7b5_M, C.D7_M, C.Gm7_M, C.Cm7_M, C.D7_M,
      ],
      lead: 'sax',
      leadPhrase: [
        [74, null, null, 77, 79, null, 77, null, 74, null, null, null, 70, null, 72, null],
        [74, null, 77, null, 81, null, 79, null, 77, null, null, null, null, null, 74, null],
        [79, null, null, 77, 75, null, 74, null, 72, null, 74, null, 70, null, null, null],
        [74, null, 77, null, 79, null, 82, null, 81, null, null, null, 79, null, null, null],
        [75, null, 77, null, 79, null, 81, null, 78, null, null, null, null, null, null, null],
      ],
      counter: 'pipa',
      counterPhrase: [
        [79, null, null, null, 75, null, null, null, 77, null, null, null, 74, null, null, null],
        [82, null, null, null, 79, null, null, null, 78, null, null, null, 79, null, null, null],
      ],
      accomp: 'pipaSwing',
      bass: 'walkingJazz',
      perc: 'nightMarketSwing',
      dynamics: 0.96,
    },
    {
      name: '尾声 · 夜市灯阑',
      bars: 4,
      chords: [C.Ebmaj7_M, C.D7_M, C.Cm7_M, C.Gm7_M],
      lead: 'pipa',
      leadPhrase: [
        [79, null, null, null, 78, null, 74, null, 75, null, null, null, 72, null, null, null],
        [74, null, null, null, 70, null, null, null, 67, null, null, null, null, null, null, null],
      ],
      counter: 'sax',
      counterPhrase: [
        [null, null, null, null, 74, null, null, null, 72, null, null, null, null, null, null, null],
        [null, null, null, null, 70, null, null, null, 67, null, null, null, null, null, null, null],
      ],
      accomp: 'rhodesComp',
      bass: 'softRoot',
      perc: 'none',
      dynamics: 0.62,
    },
  ],
};

const ARCADE_COMPOSITION: ZoneComposition = {
  zone: 'arcade',
  title: '像素游艺厅霓虹夜',
  instruments: '芯片音铃·复古电钢·行进贝斯',
  bpm: 112,
  stepsPerBar: 16,
  swing: 0.12,
  baseFilterScale: 1.04,
  echoSend: 0.28,
  sections: [
    {
      name: '投币前奏 · 霓虹点亮',
      bars: 4,
      chords: [C.Cm9, C.Fm9, C.Bb13, C.Ebmaj9],
      lead: 'chipBell',
      leadPhrase: [
        [79, null, 82, null, 84, null, 79, null, 75, null, 79, null, 74, null, null, null],
        [75, null, 79, null, 82, null, 84, null, 86, null, null, null, 82, null, null, null],
      ],
      counter: 'none',
      counterPhrase: null,
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'lofiBrush',
      dynamics: 0.78,
    },
    {
      name: '主歌 A · 街机狂欢',
      bars: 8,
      chords: [C.Cm9, C.Fm9, C.Bb13, C.Ebmaj9, C.Abmaj7, C.Dm7b5, C.G7b9, C.Cm9],
      lead: 'chipBell',
      leadPhrase: [
        [84, null, 82, null, 79, null, 75, null, 79, null, 82, null, 84, null, null, null],
        [86, null, 84, null, 82, null, 79, null, 77, null, 79, null, 75, null, null, null],
        [80, null, 82, null, 84, null, 87, null, 86, null, 84, null, 82, null, 79, null],
        [82, null, 80, null, 79, null, 77, null, 79, null, null, null, null, null, null, null],
      ],
      counter: 'rhodes',
      counterPhrase: [
        [null, null, 72, null, null, null, 75, null, null, null, 74, null, 72, null, null, null],
        [null, null, 74, null, null, null, 75, null, null, null, 79, null, null, null, null, null],
      ],
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'nightMarketSwing',
      dynamics: 0.90,
    },
    {
      name: '桥段 B · 霓虹弹珠狂热',
      bars: 8,
      chords: [C.Abmaj7, C.Bb13, C.Gm7_Eb, C.Cm9, C.Fm9, C.F9_Eb, C.Bb13, C.G7b9],
      lead: 'rhodes',
      leadPhrase: [
        [80, null, 79, null, 77, null, 75, null, 77, null, 79, null, 82, null, null, null],
        [84, null, 82, null, 79, null, 77, null, 75, null, 74, null, 72, null, null, null],
        [77, null, 79, null, 80, null, 82, null, 84, null, 82, null, 79, null, null, null],
        [82, null, 80, null, 79, null, 77, null, 74, null, null, null, 79, null, null, null],
      ],
      counter: 'chipBell',
      counterPhrase: [
        [null, null, 87, null, null, null, 86, null, null, null, 84, null, 82, null, null, null],
        [null, null, 84, null, null, null, 82, null, null, null, 79, null, null, null, null, null],
      ],
      accomp: 'rhodesComp',
      bass: 'walkingJazz',
      perc: 'nightMarketSwing',
      dynamics: 0.94,
    },
  ],
};

const ZONE_CATALOG: Record<WorldBgmZone, ZoneComposition> = {
  yard: YARD_COMPOSITION,
  living: LIVING_COMPOSITION,
  loft: LOFT_COMPOSITION,
  sunroom: SUNROOM_COMPOSITION,
  arcade: ARCADE_COMPOSITION,
  pond: POND_COMPOSITION,
  farm: FARM_COMPOSITION,
  station: STATION_COMPOSITION,
  hotspring: HOTSPRING_COMPOSITION,
  market: MARKET_COMPOSITION,
};

export const WORLD_BGM_CATALOG: readonly WorldBgmCatalogItem[] = Object.freeze([
  {
    id: 'yard',
    zoneLabel: '小屋庭院',
    title: YARD_COMPOSITION.title,
    instruments: YARD_COMPOSITION.instruments,
    moodDesc: '温暖清新的橡木小径晨曲，原声吉他指弹与长笛拂过微风。',
    bpm: YARD_COMPOSITION.bpm,
  },
  {
    id: 'living',
    zoneLabel: '一楼客厅',
    title: LIVING_COMPOSITION.title,
    instruments: LIVING_COMPOSITION.instruments,
    moodDesc: '壁炉暖光下的大提琴低语，适合沏茶小憩的慢节奏室内乐。',
    bpm: LIVING_COMPOSITION.bpm,
  },
  {
    id: 'loft',
    zoneLabel: '二楼阁楼',
    title: LOFT_COMPOSITION.title,
    instruments: LOFT_COMPOSITION.instruments,
    moodDesc: '微醺慵懒的 Lo-Fi 复古像素爵士，电钢摇摆配行进贝斯。',
    bpm: LOFT_COMPOSITION.bpm,
  },
  {
    id: 'sunroom',
    zoneLabel: '玻璃花房',
    title: SUNROOM_COMPOSITION.title,
    instruments: SUNROOM_COMPOSITION.instruments,
    moodDesc: '通透灵动的植物园午后小调，竖琴琶音与钢片琴洒落光斑。',
    bpm: SUNROOM_COMPOSITION.bpm,
  },
  {
    id: 'arcade',
    zoneLabel: '像素游艺厅',
    title: ARCADE_COMPOSITION.title,
    instruments: ARCADE_COMPOSITION.instruments,
    moodDesc: '欢快复古的 8-bit 芯片音铃摇摆爵士，陪伴霓虹街机与桌游时光。',
    bpm: ARCADE_COMPOSITION.bpm,
  },
  {
    id: 'pond',
    zoneLabel: '绒溪鱼塘',
    title: POND_COMPOSITION.title,
    instruments: POND_COMPOSITION.instruments,
    moodDesc: '三拍子 3/4 利底亚梦幻圆舞曲，如涟漪与露珠轻盈起舞。',
    bpm: POND_COMPOSITION.bpm,
  },
  {
    id: 'farm',
    zoneLabel: '风车农场',
    title: FARM_COMPOSITION.title,
    instruments: FARM_COMPOSITION.instruments,
    moodDesc: '轻快明朗的乡村丰收民谣，班卓琴滚奏伴随金色麦浪。',
    bpm: FARM_COMPOSITION.bpm,
  },
  {
    id: 'station',
    zoneLabel: '森林车站',
    title: STATION_COMPOSITION.title,
    instruments: STATION_COMPOSITION.instruments,
    moodDesc: '浪漫法式手风琴咖啡馆风情，带着蒸汽小火车的轻快节拍。',
    bpm: STATION_COMPOSITION.bpm,
  },
  {
    id: 'hotspring',
    zoneLabel: '樱花温泉',
    title: HOTSPRING_COMPOSITION.title,
    instruments: HOTSPRING_COMPOSITION.instruments,
    moodDesc: '悠远空灵的五声调式温泉禅韵，古筝刮奏与尺八拂去疲惫。',
    bpm: HOTSPRING_COMPOSITION.bpm,
  },
  {
    id: 'market',
    zoneLabel: '福瑞夜市',
    title: MARKET_COMPOSITION.title,
    instruments: MARKET_COMPOSITION.instruments,
    moodDesc: '热热闹闹的中西摇摆夜市爵士，琵琶轮指与萨克斯交相呼应。',
    bpm: MARKET_COMPOSITION.bpm,
  },
]);

// ============================================================================
// Helper Math & Section Lookup
// ============================================================================

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getTotalBars(comp: ZoneComposition): number {
  let sum = 0;
  for (const s of comp.sections) sum += s.bars;
  return sum;
}

function resolveSection(
  comp: ZoneComposition,
  barIndex: number
): { section: ZoneSection; barInSection: number } {
  const total = getTotalBars(comp);
  let b = ((barIndex % total) + total) % total;
  for (const section of comp.sections) {
    if (b < section.bars) {
      return { section, barInSection: b };
    }
    b -= section.bars;
  }
  return { section: comp.sections[0], barInSection: 0 };
}

/** Look ahead in a bar pattern to compute natural legato duration in steps. */
function measureNoteSteps(bar: BarPattern, startStep: number, maxSteps: number): number {
  let len = 1;
  for (let i = startStep + 1; i < bar.length && len < maxSteps; i++) {
    if (bar[i] !== null) break;
    len++;
  }
  return len;
}

// ============================================================================
// Dual-Deck Studio World BGM Engine
// ============================================================================

interface WorldBgmDeck {
  gain: GainNode;
  filter: BiquadFilterNode;
  echoSend: GainNode;
  timer: number | null;
  stopTimeout: number | null;
  zone: WorldBgmZone | null;
  step: number;
  nextNoteTime: number;
}

interface ActiveAmbienceRig {
  preset: Exclude<TownAmbienceId, 'off'>;
  rigGain: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  timers: number[];
  disposed: boolean;
}

class WorldBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserBins: Uint8Array<ArrayBuffer> | null = null;
  private echoDelayL: DelayNode | null = null;
  private echoDelayR: DelayNode | null = null;
  private echoFilter: BiquadFilterNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private decks: [WorldBgmDeck, WorldBgmDeck] | null = null;
  private activeDeckIdx: 0 | 1 = 0;

  // Midnight rain/breeze pink-noise bed (strictly tied to deck lifecycle & mute)
  private nightBedSource: AudioBufferSourceNode | null = null;
  private nightBedLfo: OscillatorNode | null = null;
  private nightBedGain: GainNode | null = null;
  private nightBedStopTimer: number | null = null;

  // Cozy Ambient Soundscape Mixer Layer (dedicated ambienceGain, lifecycle-safe)
  private activeAmbienceRig: ActiveAmbienceRig | null = null;
  private ambience: TownAmbienceId = DEFAULT_AMBIENCE;
  private ambienceVolume = DEFAULT_AMBIENCE_VOLUME;

  private currentZone: WorldBgmZone | null = null;
  private mapZone: WorldBgmZone | null = null;
  private lockedZone: WorldBgmZone | null = null;
  private currentSky: WorldBgmSky = 'day';
  private muted = false;
  private volume = DEFAULT_VOLUME;
  private isPlaying = false;
  private pendingStart = false;
  private gestureHooked = false;
  private listeners = new Set<(status: WorldBgmStatus) => void>();

  constructor() {
    this.loadPersistence();
  }

  // --------------------------------------------------------------------------
  // Persistence (`dongdong_audio_prefs_v1`, with legacy fallback)
  // --------------------------------------------------------------------------

  private loadPersistence(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          bgmVolume?: unknown;
          bgmMuted?: unknown;
          lockedZone?: unknown;
          ambience?: unknown;
          ambienceVolume?: unknown;
        };
        if (typeof parsed.bgmMuted === 'boolean') {
          this.muted = parsed.bgmMuted;
        }
        if (typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume)) {
          this.volume = clamp(parsed.bgmVolume, 0, 1);
        }
        if (parsed.lockedZone === null) {
          this.lockedZone = null;
        } else if (isValidBgmZone(parsed.lockedZone)) {
          this.lockedZone = parsed.lockedZone;
        }
        if (isValidAmbienceId(parsed.ambience)) {
          this.ambience = parsed.ambience;
        }
        if (
          typeof parsed.ambienceVolume === 'number' &&
          Number.isFinite(parsed.ambienceVolume)
        ) {
          this.ambienceVolume = clamp(parsed.ambienceVolume, 0, 1);
        }
        return;
      }

      // Fallback migration from legacy BGM mute state
      const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!legacyRaw) return;
      const legacy = JSON.parse(legacyRaw) as { muted?: unknown };
      if (typeof legacy.muted === 'boolean') {
        this.muted = legacy.muted;
      }
    } catch {
      // Ignore restricted or malformed storage
    }
  }

  private savePersistence(): void {
    if (typeof window === 'undefined') return;
    try {
      let existing: Record<string, unknown> = {};
      const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          existing = parsed as Record<string, unknown>;
        }
      }
      window.localStorage.setItem(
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

  // --------------------------------------------------------------------------
  // Subscription & Status
  // --------------------------------------------------------------------------

  public subscribe(cb: (status: WorldBgmStatus) => void): () => void {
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

  public getStatus(): WorldBgmStatus {
    const comp = this.currentZone ? ZONE_CATALOG[this.currentZone] : null;
    return {
      zone: this.currentZone,
      lockedZone: this.lockedZone,
      sky: this.currentSky,
      title: comp?.title ?? '静候入园',
      instruments: comp?.instruments ?? '原声合奏',
      skyLabel: SKY_LABELS[this.currentSky],
      muted: this.muted,
      volume: this.volume,
      playing: this.isPlaying && !this.muted && this.volume > 0.001 && this.currentZone !== null,
      ambience: this.ambience,
      ambienceVolume: this.ambienceVolume,
    };
  }

  public getVolume(): number {
    return this.volume;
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

  /** Returns normalized [0..1] frequency magnitudes for live Jukebox visualization. */
  public getVisualizerBars(barCount = 16): number[] {
    const out = new Array<number>(barCount).fill(0);
    if (
      !this.analyser ||
      !this.analyserBins ||
      !this.isPlaying ||
      this.muted ||
      this.volume <= 0.001 ||
      this.ctx?.state !== 'running'
    ) {
      return out;
    }

    this.analyser.getByteFrequencyData(this.analyserBins);
    const usableBins = Math.min(this.analyserBins.length, 28);
    for (let i = 0; i < barCount; i++) {
      const idx = Math.min(usableBins - 1, Math.floor((i / barCount) * usableBins));
      const raw = this.analyserBins[idx] / 255;
      // Gentle perceptual boost so warm acoustic mid/highs dance vividly
      const weight = 1.0 + (i / barCount) * 0.45;
      out[i] = clamp(Math.pow(raw, 0.82) * weight, 0, 1);
    }
    return out;
  }

  // --------------------------------------------------------------------------
  // Audio Graph Initialization & Autoplay-Safe `.unlock()`
  // --------------------------------------------------------------------------

  private ensureAudio(): boolean {
    if (typeof window === 'undefined') return false;
    if (this.ctx) return true;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Gentle studio bus compressor to prevent peaks and glue acoustic voices
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -17;
    comp.knee.value = 20;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.012;
    comp.release.value = 0.22;
    this.compressor = comp;

    const master = ctx.createGain();
    master.gain.value = this.getEffectiveMasterGain();
    this.masterGain = master;

    // Dedicated ambience mixer bus routed into the studio bus compressor
    const ambienceGain = ctx.createGain();
    ambienceGain.gain.value = this.getEffectiveAmbienceGain();
    this.ambienceGain = ambienceGain;

    // Lightweight real-time FFT analyser tapped off master output for Jukebox visualizer
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.76;
    this.analyser = analyser;
    this.analyserBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    // Warm dual-tap hall echo (gives acoustic instruments airy studio depth)
    const skyProf = SKY_PROFILES[this.currentSky];
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.29;
    delayR.delayTime.value = 0.43;
    this.echoDelayL = delayL;
    this.echoDelayR = delayR;

    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 2400;
    this.echoFilter = echoFilter;

    const echoFb = ctx.createGain();
    echoFb.gain.value = skyProf.echoFeedback;
    this.echoFeedback = echoFb;

    const echoWet = ctx.createGain();
    echoWet.gain.value = skyProf.echoWet;
    this.echoWet = echoWet;

    delayL.connect(echoFilter);
    delayR.connect(echoFilter);
    echoFilter.connect(echoFb);
    echoFb.connect(delayL);
    echoFilter.connect(echoWet);
    echoWet.connect(master);

    master.connect(comp);
    ambienceGain.connect(comp);
    comp.connect(analyser);
    comp.connect(ctx.destination);

    // Pre-generate white & pink noise buffers
    this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(ctx, 2.0);
    this.pinkNoiseBuffer = this.createPinkNoiseBuffer(ctx, 4.0);

    // Create dual crossfade decks
    const makeDeck = (): WorldBgmDeck => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = skyProf.filterHz;
      filter.Q.value = 0.55;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      const echoSend = ctx.createGain();
      echoSend.gain.value = 0.34;

      filter.connect(gain);
      gain.connect(master);
      gain.connect(echoSend);
      echoSend.connect(delayL);
      echoSend.connect(delayR);

      return {
        gain,
        filter,
        echoSend,
        timer: null,
        stopTimeout: null,
        zone: null,
        step: 0,
        nextNoteTime: 0,
      };
    };

    this.decks = [makeDeck(), makeDeck()];
    return true;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Paul Kellet's warm pink noise filter for gentle midnight rain/breeze bed. */
  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private hookFirstUserGesture(): void {
    if (this.gestureHooked || typeof window === 'undefined') return;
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
    if (!this.ensureAudio() || !this.ctx) return;

    const afterRunning = () => {
      if (this.pendingStart && this.currentZone) {
        const zone = this.currentZone;
        this.pendingStart = false;
        this.startDeckTransition(zone);
      } else if (this.isPlaying) {
        this.syncNightAmbience();
        this.syncAmbienceLayer();
      }
      this.emit();
    };

    if (this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(afterRunning)
        .catch(() => {
          this.hookFirstUserGesture();
        });
    } else {
      afterRunning();
    }
  }

  // --------------------------------------------------------------------------
  // Public Playback & Controls
  // --------------------------------------------------------------------------

  public playZone(zone: WorldBgmZone, sky?: WorldBgmSky): void {
    this.mapZone = zone;

    if (sky && sky !== this.currentSky) {
      this.currentSky = sky;
      this.applySkyAcoustics(0.75);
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

    // Unlocked: restore the active map's scene track if we know where the player is
    if (this.mapZone && (this.isPlaying || this.pendingStart || this.currentZone !== null)) {
      this.playEffectiveZone(this.mapZone);
    } else {
      this.emit();
    }
  }

  private playEffectiveZone(zone: WorldBgmZone): void {
    const alreadyActive =
      this.isPlaying &&
      this.currentZone === zone &&
      !this.pendingStart &&
      this.ctx?.state === 'running';

    if (alreadyActive) {
      this.syncNightAmbience();
      this.syncAmbienceLayer();
      this.emit();
      return;
    }

    this.currentZone = zone;

    if (!this.ensureAudio() || !this.ctx) {
      this.pendingStart = true;
      this.emit();
      return;
    }

    if (this.ctx.state === 'suspended') {
      this.pendingStart = true;
      this.hookFirstUserGesture();
      this.ctx
        .resume()
        .then(() => {
          if (this.pendingStart && this.currentZone === zone) {
            this.pendingStart = false;
            this.startDeckTransition(zone);
          }
        })
        .catch(() => {
          // Will unlock on first pointer/key gesture
        });
      this.emit();
      return;
    }

    this.pendingStart = false;
    this.startDeckTransition(zone);
  }

  public setSky(sky: WorldBgmSky): void {
    if (this.currentSky === sky) return;
    this.currentSky = sky;
    this.applySkyAcoustics(1.1);
    this.syncNightAmbience();
    this.emit();
  }

  public stop(fadeSec = 0.65): void {
    this.pendingStart = false;
    this.isPlaying = false;
    const dur = Math.max(0.03, fadeSec);

    if (this.ctx && this.decks) {
      const now = this.ctx.currentTime;
      for (const deck of this.decks) {
        this.fadeOutAndStopDeck(deck, now, dur);
      }
    }

    this.stopNightAmbience(dur);
    this.stopAmbienceLayer(dur);
    this.emit();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.savePersistence();
    this.applyMasterGain(0.08);
    this.applyAmbienceGain(0.08);
    this.syncNightAmbience();
    this.syncAmbienceLayer();
    this.emit();
  }

  public setVolume(v: number): void {
    if (!Number.isFinite(v)) return;
    this.volume = clamp(v, 0, 1);
    this.savePersistence();
    this.applyMasterGain(0.06);
    this.syncNightAmbience();
    this.emit();
  }

  public setAmbience(id: TownAmbienceId): void {
    if (!isValidAmbienceId(id)) return;
    this.ambience = id;
    this.savePersistence();

    if (id !== 'off') {
      this.ensureAudio();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx
          .resume()
          .then(() => {
            this.syncAmbienceLayer();
          })
          .catch(() => {
            this.hookFirstUserGesture();
          });
      }
    }

    this.syncAmbienceLayer();
    this.emit();
  }

  public setAmbienceVolume(vol: number): void {
    if (!Number.isFinite(vol)) return;
    this.ambienceVolume = clamp(vol, 0, 1);
    this.savePersistence();
    this.applyAmbienceGain(0.06);
    this.syncAmbienceLayer();
    this.emit();
  }

  // --------------------------------------------------------------------------
  // Master Gain, Sky Acoustic Adaptation & Night Rain/Breeze Bed
  // --------------------------------------------------------------------------

  private getEffectiveMasterGain(): number {
    if (this.muted || this.volume <= 0.001) return 0.0001;
    return Math.max(0.0001, this.volume * MASTER_GAIN_CEILING);
  }

  private applyMasterGain(rampSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.getEffectiveMasterGain();
    const param = this.masterGain.gain;
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(0.0001, param.value), now);
    param.linearRampToValueAtTime(target, now + rampSec);
  }

  private applySkyAcoustics(rampSec: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const prof = SKY_PROFILES[this.currentSky];

    if (this.echoWet && this.echoFeedback && this.echoFilter) {
      this.echoWet.gain.cancelScheduledValues(now);
      this.echoWet.gain.setValueAtTime(this.echoWet.gain.value, now);
      this.echoWet.gain.linearRampToValueAtTime(prof.echoWet, now + rampSec);

      this.echoFeedback.gain.cancelScheduledValues(now);
      this.echoFeedback.gain.setValueAtTime(this.echoFeedback.gain.value, now);
      this.echoFeedback.gain.linearRampToValueAtTime(prof.echoFeedback, now + rampSec);

      const echoLpHz = this.currentSky === 'night' ? 1650 : this.currentSky === 'sunset' ? 2100 : 2800;
      this.echoFilter.frequency.cancelScheduledValues(now);
      this.echoFilter.frequency.setValueAtTime(this.echoFilter.frequency.value, now);
      this.echoFilter.frequency.linearRampToValueAtTime(echoLpHz, now + rampSec);
    }

    if (this.decks) {
      for (const deck of this.decks) {
        if (!deck.zone) continue;
        const comp = ZONE_CATALOG[deck.zone];
        const targetHz = clamp(prof.filterHz * comp.baseFilterScale, 1200, 9500);
        deck.filter.frequency.cancelScheduledValues(now);
        deck.filter.frequency.setValueAtTime(deck.filter.frequency.value, now);
        deck.filter.frequency.linearRampToValueAtTime(targetHz, now + rampSec);
      }
    }
  }

  private syncNightAmbience(): void {
    const shouldPlayBed =
      this.isPlaying &&
      !this.muted &&
      this.volume > 0.001 &&
      SKY_PROFILES[this.currentSky].hasNightBed &&
      this.ctx?.state === 'running';

    if (shouldPlayBed) {
      this.startNightAmbience();
    } else {
      this.stopNightAmbience(0.65);
    }
  }

  private startNightAmbience(): void {
    if (!this.ctx || !this.masterGain || !this.pinkNoiseBuffer) return;

    if (this.nightBedStopTimer !== null) {
      window.clearTimeout(this.nightBedStopTimer);
      this.nightBedStopTimer = null;
    }

    const now = this.ctx.currentTime;
    if (this.nightBedSource && this.nightBedGain) {
      this.nightBedGain.gain.cancelScheduledValues(now);
      this.nightBedGain.gain.setValueAtTime(Math.max(0.0001, this.nightBedGain.gain.value), now);
      this.nightBedGain.gain.linearRampToValueAtTime(0.055, now + 1.2);
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    src.loop = true;

    // Soft distant midnight breeze / fine drizzle shaping
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 320;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;
    lp.Q.value = 0.65;

    // Gentle breathing LFO sweeping the breeze filter
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);

    const bedGain = this.ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.gain.linearRampToValueAtTime(0.055, now + 1.4);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(bedGain);
    bedGain.connect(this.masterGain);

    src.start(now);
    lfo.start(now);

    this.nightBedSource = src;
    this.nightBedLfo = lfo;
    this.nightBedGain = bedGain;
  }

  private stopNightAmbience(fadeSec: number): void {
    if (!this.nightBedSource || !this.nightBedGain || !this.ctx) return;

    if (this.nightBedStopTimer !== null) {
      window.clearTimeout(this.nightBedStopTimer);
      this.nightBedStopTimer = null;
    }

    const now = this.ctx.currentTime;
    const dur = Math.max(0.04, fadeSec);
    const gain = this.nightBedGain;
    const src = this.nightBedSource;
    const lfo = this.nightBedLfo;

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.linearRampToValueAtTime(0.0001, now + dur);

    this.nightBedStopTimer = window.setTimeout(() => {
      this.nightBedStopTimer = null;
      if (this.nightBedSource === src) {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // Already stopped
        }
        try {
          lfo?.stop();
          lfo?.disconnect();
        } catch {
          // Already stopped
        }
        try {
          gain.disconnect();
        } catch {
          // Ignore
        }
        this.nightBedSource = null;
        this.nightBedLfo = null;
        this.nightBedGain = null;
      }
    }, Math.ceil((dur + 0.08) * 1000));
  }

  // --------------------------------------------------------------------------
  // Cozy Ambient Soundscape Mixer Layer (Rain / Fireplace / Breeze / Windchime)
  // --------------------------------------------------------------------------

  private getEffectiveAmbienceGain(): number {
    if (
      this.muted ||
      !this.isPlaying ||
      this.ambience === 'off' ||
      this.ambienceVolume <= 0.001
    ) {
      return 0.0001;
    }
    return Math.max(0.0001, this.ambienceVolume * AMBIENCE_GAIN_CEILING);
  }

  private applyAmbienceGain(rampSec: number): void {
    if (!this.ctx || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const target = this.getEffectiveAmbienceGain();
    const param = this.ambienceGain.gain;
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(0.0001, param.value), now);
    param.linearRampToValueAtTime(target, now + Math.max(0.02, rampSec));
  }

  private syncAmbienceLayer(): void {
    const shouldPlay =
      this.isPlaying &&
      !this.muted &&
      this.ambience !== 'off' &&
      this.ambienceVolume > 0.001 &&
      this.ctx?.state === 'running';

    if (!shouldPlay) {
      this.stopAmbienceLayer(0.45);
      return;
    }

    this.applyAmbienceGain(0.18);

    const preset = this.ambience as Exclude<TownAmbienceId, 'off'>;
    if (
      this.activeAmbienceRig &&
      this.activeAmbienceRig.preset === preset &&
      !this.activeAmbienceRig.disposed
    ) {
      return;
    }

    if (this.activeAmbienceRig) {
      this.teardownAmbienceRig(this.activeAmbienceRig, 0.42);
      this.activeAmbienceRig = null;
    }

    this.activeAmbienceRig = this.createAmbienceRig(preset);
  }

  private stopAmbienceLayer(fadeSec: number): void {
    this.applyAmbienceGain(Math.max(0.04, fadeSec));
    if (this.activeAmbienceRig) {
      this.teardownAmbienceRig(this.activeAmbienceRig, fadeSec);
      this.activeAmbienceRig = null;
    }
  }

  private teardownAmbienceRig(rig: ActiveAmbienceRig, fadeSec: number): void {
    if (rig.disposed) return;
    rig.disposed = true;

    for (const timerId of rig.timers) {
      window.clearTimeout(timerId);
    }
    rig.timers.length = 0;

    const dur = Math.max(0.04, fadeSec);
    if (this.ctx) {
      const now = this.ctx.currentTime;
      const g = rig.rigGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(0.0001, now + dur);
    }

    window.setTimeout(() => {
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
    }, Math.ceil((dur + 0.08) * 1000));
  }

  private createAmbienceRig(preset: Exclude<TownAmbienceId, 'off'>): ActiveAmbienceRig | null {
    const ctx = this.ctx;
    const bus = this.ambienceGain;
    if (!ctx || !bus || !this.pinkNoiseBuffer || !this.whiteNoiseBuffer) return null;

    const now = ctx.currentTime;
    const rigGain = ctx.createGain();
    rigGain.gain.setValueAtTime(0.0001, now);
    rigGain.gain.linearRampToValueAtTime(1.0, now + 0.65);
    rigGain.connect(bus);

    const rig: ActiveAmbienceRig = {
      preset,
      rigGain,
      sources: [],
      nodes: [],
      timers: [],
      disposed: false,
    };

    const scheduleRigTimer = (delayMs: number, fn: () => void) => {
      if (rig.disposed) return;
      const id = window.setTimeout(() => {
        const idx = rig.timers.indexOf(id);
        if (idx !== -1) rig.timers.splice(idx, 1);
        if (rig.disposed || !this.ctx || this.ctx.state !== 'running') return;
        fn();
      }, delayMs);
      rig.timers.push(id);
    };

    if (preset === 'rain') {
      // 1. Soft filtered pink-noise steady window rain bed
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.pinkNoiseBuffer;
      rainSrc.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 420;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1850;
      lp.Q.value = 0.6;

      const rainLfo = ctx.createOscillator();
      const rainLfoGain = ctx.createGain();
      rainLfo.type = 'sine';
      rainLfo.frequency.value = 0.09;
      rainLfoGain.gain.value = 280;
      rainLfo.connect(rainLfoGain);
      rainLfoGain.connect(lp.frequency);

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.56;

      rainSrc.connect(hp);
      hp.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(rigGain);

      // 2. Delicate airy upper-drizzle sheen
      const mistSrc = ctx.createBufferSource();
      mistSrc.buffer = this.whiteNoiseBuffer;
      mistSrc.loop = true;

      const mistBp = ctx.createBiquadFilter();
      mistBp.type = 'bandpass';
      mistBp.frequency.value = 3400;
      mistBp.Q.value = 1.2;

      const mistGain = ctx.createGain();
      mistGain.gain.value = 0.042;

      mistSrc.connect(mistBp);
      mistBp.connect(mistGain);
      mistGain.connect(rigGain);

      rainSrc.start(now);
      mistSrc.start(now, 0.37);
      rainLfo.start(now);

      rig.sources.push(rainSrc, mistSrc, rainLfo);
      rig.nodes.push(hp, lp, rainLfoGain, bedGain, mistBp, mistGain);

      // 3. Soft random raindrop patter ticks on windowpanes
      const scheduleDroplet = () => {
        if (rig.disposed || !this.ctx || !this.pinkNoiseBuffer) return;
        const t = this.ctx.currentTime + 0.015;
        const dropSrc = this.ctx.createBufferSource();
        dropSrc.buffer = this.pinkNoiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1750 + Math.random() * 2100;
        bp.Q.value = 2.6 + Math.random() * 2.2;

        const amp = this.ctx.createGain();
        const peak = 0.09 + Math.random() * 0.11;
        const dur = 0.024 + Math.random() * 0.026;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.004);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        dropSrc.connect(bp);
        bp.connect(amp);
        amp.connect(rigGain);

        dropSrc.start(t, Math.random() * 2.5, dur + 0.02);
        scheduleRigTimer(160 + Math.random() * 320, scheduleDroplet);
      };
      scheduleRigTimer(180, scheduleDroplet);
    } else if (preset === 'fireplace') {
      // 1. Warm low-pass hearth rumble with slow breathing flame flicker
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = this.pinkNoiseBuffer;
      rumbleSrc.loop = true;

      const rumbleLp = ctx.createBiquadFilter();
      rumbleLp.type = 'lowpass';
      rumbleLp.frequency.value = 240;
      rumbleLp.Q.value = 0.75;

      const flameLfo = ctx.createOscillator();
      const flameLfoGain = ctx.createGain();
      flameLfo.type = 'sine';
      flameLfo.frequency.value = 0.22;
      flameLfoGain.gain.value = 65;
      flameLfo.connect(flameLfoGain);
      flameLfoGain.connect(rumbleLp.frequency);

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 1.15;

      const flickerLfo = ctx.createOscillator();
      const flickerGain = ctx.createGain();
      flickerLfo.type = 'sine';
      flickerLfo.frequency.value = 0.65;
      flickerGain.gain.value = 0.16;
      flickerLfo.connect(flickerGain);
      flickerGain.connect(rumbleGain.gain);

      rumbleSrc.connect(rumbleLp);
      rumbleLp.connect(rumbleGain);
      rumbleGain.connect(rigGain);

      // 2. Soft mid-low ember warmth hush
      const emberSrc = ctx.createBufferSource();
      emberSrc.buffer = this.pinkNoiseBuffer;
      emberSrc.loop = true;

      const emberBp = ctx.createBiquadFilter();
      emberBp.type = 'bandpass';
      emberBp.frequency.value = 520;
      emberBp.Q.value = 0.9;

      const emberGain = ctx.createGain();
      emberGain.gain.value = 0.22;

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

      // 3. Gentle random wood-crackle ticks & occasional woody ember pops
      const fireCrackleBurst = (offsetSec: number) => {
        if (rig.disposed || !this.ctx || !this.whiteNoiseBuffer) return;
        const t = this.ctx.currentTime + offsetSec;
        const tickSrc = this.ctx.createBufferSource();
        tickSrc.buffer = this.whiteNoiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1900 + Math.random() * 2900;
        bp.Q.value = 3.2 + Math.random() * 2.6;

        const amp = this.ctx.createGain();
        const peak = 0.14 + Math.random() * 0.18;
        const dur = 0.014 + Math.random() * 0.02;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.002);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        tickSrc.connect(bp);
        bp.connect(amp);
        amp.connect(rigGain);
        tickSrc.start(t, Math.random() * 1.4, dur + 0.015);

        // Occasional warm hollow wood pop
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
      // 1. Slow LFO-modulated bandpass ocean/stream wave bed
      const waveSrc = ctx.createBufferSource();
      waveSrc.buffer = this.pinkNoiseBuffer;
      waveSrc.loop = true;

      const waveBp = ctx.createBiquadFilter();
      waveBp.type = 'bandpass';
      waveBp.frequency.value = 620;
      waveBp.Q.value = 0.85;

      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.72;

      const swellLfo = ctx.createOscillator();
      swellLfo.type = 'sine';
      swellLfo.frequency.value = 0.11; // ~9s calm wave breath

      const freqLfoGain = ctx.createGain();
      freqLfoGain.gain.value = 290;
      swellLfo.connect(freqLfoGain);
      freqLfoGain.connect(waveBp.frequency);

      const ampLfoGain = ctx.createGain();
      ampLfoGain.gain.value = 0.24;
      swellLfo.connect(ampLfoGain);
      ampLfoGain.connect(waveGain.gain);

      waveSrc.connect(waveBp);
      waveBp.connect(waveGain);
      waveGain.connect(rigGain);

      // 2. Silky upper creekside breeze shimmer
      const airSrc = ctx.createBufferSource();
      airSrc.buffer = this.pinkNoiseBuffer;
      airSrc.loop = true;

      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.value = 1650;
      airBp.Q.value = 1.1;

      const airLfo = ctx.createOscillator();
      const airLfoGain = ctx.createGain();
      airLfo.type = 'sine';
      airLfo.frequency.value = 0.075;
      airLfoGain.gain.value = 420;
      airLfo.connect(airLfoGain);
      airLfoGain.connect(airBp.frequency);

      const airGain = ctx.createGain();
      airGain.gain.value = 0.22;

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
      // 1. Soft wintry airy hush bed
      const hushSrc = ctx.createBufferSource();
      hushSrc.buffer = this.pinkNoiseBuffer;
      hushSrc.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 480;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1450;
      lp.Q.value = 0.7;

      const windLfo = ctx.createOscillator();
      const windLfoGain = ctx.createGain();
      windLfo.type = 'sine';
      windLfo.frequency.value = 0.1;
      windLfoGain.gain.value = 260;
      windLfo.connect(windLfoGain);
      windLfoGain.connect(lp.frequency);

      const hushGain = ctx.createGain();
      hushGain.gain.value = 0.34;

      hushSrc.connect(hp);
      hp.connect(lp);
      lp.connect(hushGain);
      hushGain.connect(rigGain);

      hushSrc.start(now);
      windLfo.start(now);

      rig.sources.push(hushSrc, windLfo);
      rig.nodes.push(hp, lp, windLfoGain, hushGain);

      // 2. Occasional crystalline pentatonic high sine-bell chimes
      const chimeMidis = [81, 83, 86, 88, 90, 93, 95, 98]; // D/G major pentatonic sparkle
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
        harmonic.frequency.setValueAtTime(freq * 2.756, t); // Tubular bell metallic mode
        shimmer.frequency.setValueAtTime(freq * 2.002, t);

        harmonicGain.gain.setValueAtTime(0.14, t);
        harmonicGain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);

        shimmerGain.gain.setValueAtTime(0.09, t);
        shimmerGain.gain.exponentialRampToValueAtTime(0.001, t + tail * 0.6);

        const peak = (0.085 + Math.random() * 0.045) * gainScale;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.008);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + tail);

        fundamental.connect(amp);
        harmonic.connect(harmonicGain);
        harmonicGain.connect(amp);
        shimmer.connect(shimmerGain);
        shimmerGain.connect(amp);
        amp.connect(rigGain);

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

      // Gentle greeting chime shortly after selecting winter windchimes
      scheduleRigTimer(360, scheduleChimeCluster);
    }

    return rig;
  }

  // --------------------------------------------------------------------------
  // Dual-Deck 0.85s Crossfade Lifecycle
  // --------------------------------------------------------------------------

  private clearDeckTimers(deck: WorldBgmDeck): void {
    if (deck.timer !== null) {
      window.clearInterval(deck.timer);
      deck.timer = null;
    }
    if (deck.stopTimeout !== null) {
      window.clearTimeout(deck.stopTimeout);
      deck.stopTimeout = null;
    }
  }

  private fadeOutAndStopDeck(deck: WorldBgmDeck, now: number, fadeSec: number): void {
    if (deck.stopTimeout !== null) {
      window.clearTimeout(deck.stopTimeout);
      deck.stopTimeout = null;
    }
    deck.gain.gain.cancelScheduledValues(now);
    deck.gain.gain.setValueAtTime(Math.max(0.0001, deck.gain.gain.value), now);
    deck.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);

    deck.stopTimeout = window.setTimeout(() => {
      deck.stopTimeout = null;
      if (deck.timer !== null) {
        window.clearInterval(deck.timer);
        deck.timer = null;
      }
      deck.zone = null;
    }, Math.ceil((fadeSec + 0.06) * 1000));
  }

  private startDeckTransition(zone: WorldBgmZone): void {
    if (!this.ctx || !this.decks) return;

    const now = this.ctx.currentTime;
    const outDeck = this.decks[this.activeDeckIdx];
    const nextIdx: 0 | 1 = this.activeDeckIdx === 0 ? 1 : 0;
    const inDeck = this.decks[nextIdx];

    // Fade out previous deck if running
    if (outDeck.zone !== null || outDeck.timer !== null) {
      this.fadeOutAndStopDeck(outDeck, now, CROSSFADE_SEC);
    }

    // Prepare incoming deck
    this.clearDeckTimers(inDeck);
    const comp = ZONE_CATALOG[zone];
    const skyProf = SKY_PROFILES[this.currentSky];

    inDeck.zone = zone;
    inDeck.step = 0;
    inDeck.nextNoteTime = now + 0.045;

    const cutoff = clamp(skyProf.filterHz * comp.baseFilterScale, 1200, 9500);
    inDeck.filter.frequency.cancelScheduledValues(now);
    inDeck.filter.frequency.setValueAtTime(cutoff, now);

    inDeck.echoSend.gain.cancelScheduledValues(now);
    inDeck.echoSend.gain.setValueAtTime(comp.echoSend, now);

    inDeck.gain.gain.cancelScheduledValues(now);
    inDeck.gain.gain.setValueAtTime(0.0001, now);
    inDeck.gain.gain.linearRampToValueAtTime(1.0, now + CROSSFADE_SEC);

    this.activeDeckIdx = nextIdx;
    this.isPlaying = true;
    this.applyMasterGain(0.06);
    this.applySkyAcoustics(0.5);
    this.syncNightAmbience();
    this.syncAmbienceLayer();

    inDeck.timer = window.setInterval(() => {
      this.scheduleDeck(inDeck);
    }, 35);
    this.scheduleDeck(inDeck);
    this.emit();
  }

  // --------------------------------------------------------------------------
  // Lookahead Step Sequencer
  // --------------------------------------------------------------------------

  private getStepDur(comp: ZoneComposition): number {
    const skyProf = SKY_PROFILES[this.currentSky];
    const effBpm = comp.bpm * skyProf.tempoScale;
    // 1 beat = 4 sixteenth steps
    return 60 / effBpm / 4;
  }

  private scheduleDeck(deck: WorldBgmDeck): void {
    if (!this.ctx || !deck.zone) return;
    if (this.ctx.state !== 'running') return;

    const comp = ZONE_CATALOG[deck.zone];
    const now = this.ctx.currentTime;

    // Recover gracefully if tab was backgrounded
    if (deck.nextNoteTime < now - 0.35) {
      deck.nextNoteTime = now + 0.04;
    }

    const lookahead = 0.17;
    while (deck.nextNoteTime < now + lookahead) {
      const stepDur = this.getStepDur(comp);
      const stepInBar = deck.step % comp.stepsPerBar;
      const barIndex = Math.floor(deck.step / comp.stepsPerBar);

      // Swing applies to the 2nd eighth-note of each beat (step % 4 === 2)
      let swingOffset = 0;
      if (comp.swing > 0 && stepInBar % 4 === 2) {
        swingOffset = stepDur * comp.swing * 2;
      }

      const when = deck.nextNoteTime + swingOffset;
      this.renderStep(deck, comp, barIndex, stepInBar, when, stepDur);

      deck.nextNoteTime += stepDur;
      deck.step++;
    }
  }

  private renderStep(
    deck: WorldBgmDeck,
    comp: ZoneComposition,
    barIndex: number,
    stepInBar: number,
    time: number,
    stepDur: number
  ): void {
    const { section, barInSection } = resolveSection(comp, barIndex);
    const chord = section.chords[barInSection % section.chords.length];
    const dyn = section.dynamics;
    const sparkle = SKY_PROFILES[this.currentSky].sparkleGain;
    const dest = deck.filter;

    // 1. Optional section-entry glissando (Harp / Guzheng shimmer)
    if (barInSection === 0 && stepInBar === 0 && section.glissScale) {
      const isGuzheng = comp.zone === 'hotspring';
      this.playGlissando(
        dest,
        section.glissScale,
        time,
        isGuzheng ? 'guzheng' : 'harp',
        0.13 * dyn * sparkle
      );
    }

    // 2. Lead Melody
    if (section.lead !== 'none' && section.leadPhrase && section.leadPhrase.length > 0) {
      const barPat = section.leadPhrase[barInSection % section.leadPhrase.length];
      const midi = barPat[stepInBar];
      if (typeof midi === 'number') {
        const noteSteps = measureNoteSteps(barPat, stepInBar, comp.stepsPerBar - stepInBar);
        const dur = Math.max(stepDur * 1.4, noteSteps * stepDur * 0.96);
        const shift = section.octaveShift ?? 0;
        const accent = stepInBar === 0 ? 1.06 : stepInBar % 4 === 0 ? 1.0 : 0.92;
        this.triggerVoice(section.lead, dest, midi + shift, time, dur, 0.25 * dyn * accent);
      }
    }

    // 3. Counter-Melody / Sparkle
    if (section.counter !== 'none' && section.counterPhrase && section.counterPhrase.length > 0) {
      const barPat = section.counterPhrase[barInSection % section.counterPhrase.length];
      const midi = barPat[stepInBar];
      if (typeof midi === 'number') {
        const noteSteps = measureNoteSteps(barPat, stepInBar, comp.stepsPerBar - stepInBar);
        const dur = Math.max(stepDur * 1.3, noteSteps * stepDur * 0.92);
        this.triggerVoice(section.counter, dest, midi, time, dur, 0.145 * dyn * sparkle);
      }
    }

    // 4. Harmonic Accompaniment
    this.renderAccompaniment(section.accomp, dest, chord, stepInBar, time, stepDur, dyn, sparkle);

    // 5. Bass Layer
    this.renderBass(section.bass, dest, chord, barInSection, stepInBar, time, stepDur, dyn);

    // 6. Gentle Percussion & Texture
    this.renderPercussion(section.perc, dest, stepInBar, barInSection, time, stepDur, dyn);
  }

  // --------------------------------------------------------------------------
  // Accompaniment Patterns
  // --------------------------------------------------------------------------

  private renderAccompaniment(
    style: AccompStyle,
    dest: AudioNode,
    chord: ChordVoicing,
    step: number,
    time: number,
    stepDur: number,
    dyn: number,
    sparkle: number
  ): void {
    const n = chord.notes;
    const len = n.length;
    if (style === 'none' || len === 0) return;

    switch (style) {
      case 'guitarFingerpick': {
        // Warm Travis-style acoustic guitar arpeggio (8th-note weave)
        const pattern: Record<number, { idx: number; vel: number; oct?: number }> = {
          0: { idx: 0, vel: 0.13 },
          2: { idx: 1, vel: 0.095 },
          4: { idx: 2, vel: 0.11 },
          6: { idx: 3, vel: 0.09 },
          8: { idx: 1, vel: 0.105 },
          10: { idx: 2, vel: 0.09 },
          12: { idx: 3, vel: 0.10 },
          14: { idx: 1, vel: 0.085 },
        };
        const hit = pattern[step];
        if (hit) {
          const midi = n[hit.idx % len] + (hit.oct ?? 0);
          this.playAcousticGuitar(dest, midi, time, stepDur * 4.2, hit.vel * dyn);
        }
        break;
      }

      case 'feltPianoWarm': {
        if (step === 0 || step === 8) {
          const vel = (step === 0 ? 0.085 : 0.065) * dyn;
          for (let i = 0; i < len; i++) {
            this.playFeltPiano(dest, n[i], time + i * 0.016, stepDur * 7.2, vel);
          }
        }
        break;
      }

      case 'rhodesComp': {
        // Chill lo-fi syncopated Rhodes chords
        if (step === 0 || step === 6 || step === 12) {
          const vel = (step === 0 ? 0.085 : step === 6 ? 0.068 : 0.058) * dyn;
          const dur = step === 0 ? stepDur * 5.4 : stepDur * 3.8;
          for (let i = 0; i < len; i++) {
            this.playRhodes(dest, n[i], time + i * 0.012, dur, vel);
          }
        }
        break;
      }

      case 'harpArp': {
        // Botanical sunroom liquid harp arpeggio
        if (step % 2 === 0) {
          const seq = [0, 1, 2, 3, 2, 1, 3, 2];
          const idx = seq[(step / 2) % seq.length] % len;
          const oct = step === 6 || step === 12 ? 12 : 0;
          this.playHarp(dest, n[idx] + oct, time, stepDur * 5.5, 0.095 * dyn * sparkle);
        }
        break;
      }

      case 'waltzHarp': {
        // 3/4 waltz flowing harp (12 steps/bar): beat 1 low bloom, beats 2 & 3 shimmer
        if (step === 0) {
          this.playHarp(dest, n[0], time, stepDur * 6.0, 0.115 * dyn);
          this.playHarp(dest, n[1 % len], time + 0.02, stepDur * 5.0, 0.085 * dyn);
        } else if (step === 4 || step === 8) {
          const offset = step === 4 ? 1 : 2;
          this.playHarp(dest, n[offset % len], time, stepDur * 4.0, 0.09 * dyn * sparkle);
          this.playHarp(dest, n[(offset + 1) % len], time + 0.015, stepDur * 4.0, 0.08 * dyn * sparkle);
        } else if (step === 6 || step === 10) {
          this.playHarp(dest, n[len - 1] + 12, time, stepDur * 3.4, 0.055 * dyn * sparkle);
        }
        break;
      }

      case 'banjoRoll': {
        // Lively bluegrass-folk 8th-note banjo roll
        if (step % 2 === 0) {
          const seq = [0, 2, 1, 3, 0, 2, 3, 1];
          const idx = seq[(step / 2) % seq.length] % len;
          const vel = (step % 4 === 0 ? 0.11 : 0.08) * dyn;
          this.playBanjo(dest, n[idx], time, stepDur * 2.4, vel);
        }
        break;
      }

      case 'accordionPompe': {
        // French café offbeat chord pump (beats 2 & 4 gentle musette swell)
        if (step === 4 || step === 12) {
          for (let i = 0; i < Math.min(3, len); i++) {
            this.playAccordion(dest, n[i], time, stepDur * 2.6, 0.052 * dyn);
          }
        } else if (step === 0 || step === 8) {
          this.playPizzicato(dest, n[0], time, stepDur * 2.0, 0.075 * dyn);
        }
        break;
      }

      case 'guzhengFlow': {
        // Spacious pentatonic silk-string harp/guzheng murmurs
        const map: Record<number, number> = { 0: 0, 3: 1, 6: 2, 8: 3, 11: 1, 14: 2 };
        const idx = map[step];
        if (idx !== undefined) {
          const oct = step === 8 ? 12 : 0;
          this.playGuzheng(dest, n[idx % len] + oct, time, stepDur * 6.0, 0.088 * dyn * sparkle);
        }
        break;
      }

      case 'pipaSwing': {
        // Festive swing offbeat pipa strums (beats 2, 4, and syncopated '& of 2')
        if (step === 4 || step === 10 || step === 12) {
          const vel = (step === 4 || step === 12 ? 0.085 : 0.062) * dyn;
          for (let i = 0; i < Math.min(3, len); i++) {
            this.playPipa(dest, n[i], time + i * 0.011, stepDur * 2.4, vel, false);
          }
        }
        break;
      }
    }
  }

  // --------------------------------------------------------------------------
  // Bass Patterns
  // --------------------------------------------------------------------------

  private renderBass(
    style: BassStyle,
    dest: AudioNode,
    chord: ChordVoicing,
    barInSection: number,
    step: number,
    time: number,
    stepDur: number,
    dyn: number
  ): void {
    switch (style) {
      case 'none':
        return;

      case 'softRoot': {
        if (step === 0) {
          this.playPluckedBass(dest, chord.bass, time, stepDur * 7.5, 0.22 * dyn);
        } else if (step === 8) {
          this.playPluckedBass(dest, chord.altBass, time, stepDur * 6.5, 0.16 * dyn);
        }
        break;
      }

      case 'celloPedal': {
        if (step === 0) {
          this.playCello(dest, chord.bass + 12, time, stepDur * 14.5, 0.14 * dyn);
        }
        break;
      }

      case 'walkingJazz': {
        // Smooth walking jazz upright bass on beats 1, 2, 3, 4
        if (step === 0) {
          this.playPluckedBass(dest, chord.bass, time, stepDur * 3.8, 0.24 * dyn);
        } else if (step === 4) {
          const third = chord.notes[1] ? chord.notes[1] - 12 : chord.bass + 3;
          this.playPluckedBass(dest, third, time, stepDur * 3.6, 0.19 * dyn);
        } else if (step === 8) {
          this.playPluckedBass(dest, chord.altBass, time, stepDur * 3.6, 0.20 * dyn);
        } else if (step === 12) {
          const approach = chord.bass + (barInSection % 2 === 0 ? 2 : -1);
          this.playPluckedBass(dest, approach, time, stepDur * 3.4, 0.18 * dyn);
        }
        break;
      }

      case 'waltzPluck': {
        // 3/4 waltz resonant beat-1 pluck
        if (step === 0) {
          this.playPluckedBass(dest, chord.bass, time, stepDur * 8.5, 0.21 * dyn);
        }
        break;
      }

      case 'folkAlternating': {
        if (step === 0) {
          this.playPluckedBass(dest, chord.bass, time, stepDur * 4.5, 0.23 * dyn);
        } else if (step === 8) {
          this.playPluckedBass(dest, chord.altBass, time, stepDur * 4.5, 0.19 * dyn);
        }
        break;
      }

      case 'zenDrone': {
        if (step === 0 && barInSection % 2 === 0) {
          this.playZenDrone(dest, chord.bass, time, stepDur * 28, 0.13 * dyn);
        }
        break;
      }
    }
  }

  // --------------------------------------------------------------------------
  // Gentle Ear-Friendly Percussion & Acoustic Textures
  // --------------------------------------------------------------------------

  private renderPercussion(
    style: PercussionStyle,
    dest: AudioNode,
    step: number,
    barInSection: number,
    time: number,
    stepDur: number,
    dyn: number
  ): void {
    switch (style) {
      case 'none':
        return;

      case 'morningShaker': {
        if (step % 4 === 2) {
          this.playShaker(dest, time, 0.032 * dyn);
        } else if (step === 0 || step === 8) {
          this.playSoftKick(dest, time, 0.06 * dyn);
        }
        break;
      }

      case 'hearthSoft': {
        if (step === 0) {
          this.playSoftKick(dest, time, 0.05 * dyn);
        } else if (step === 8) {
          this.playBrushSnare(dest, time, stepDur * 1.4, 0.025 * dyn);
        }
        break;
      }

      case 'lofiBrush': {
        if (step === 0 || step === 10) {
          this.playSoftKick(dest, time, 0.12 * dyn);
        }
        if (step === 4 || step === 12) {
          this.playBrushSnare(dest, time, stepDur * 1.8, 0.065 * dyn);
        }
        if (step % 2 === 0) {
          this.playShaker(dest, time, (step % 4 === 0 ? 0.028 : 0.018) * dyn);
        }
        break;
      }

      case 'sunroomChime': {
        if (step === 0 && barInSection % 2 === 0) {
          this.playShaker(dest, time, 0.024 * dyn);
        } else if (step === 8) {
          this.playWoodblock(dest, time, 1180, 0.022 * dyn);
        }
        break;
      }

      case 'waltzWood': {
        // 3/4 waltz soft wooden tick on beats 2 & 3
        if (step === 4 || step === 8) {
          this.playWoodblock(dest, time, step === 4 ? 920 : 1080, 0.028 * dyn);
        }
        break;
      }

      case 'farmBounce': {
        if (step === 0 || step === 8) {
          this.playSoftKick(dest, time, 0.11 * dyn);
        }
        if (step === 4 || step === 12) {
          this.playBrushSnare(dest, time, stepDur * 1.2, 0.06 * dyn);
          this.playWoodblock(dest, time, 820, 0.032 * dyn);
        }
        if (step % 4 === 2) {
          this.playShaker(dest, time, 0.035 * dyn);
        }
        break;
      }

      case 'trainBrush': {
        // Cozy forest train chug-a-chug brush rhythm
        if (step === 0 || step === 8) {
          this.playSoftKick(dest, time, 0.095 * dyn);
        }
        if (step === 4 || step === 12) {
          this.playBrushSnare(dest, time, stepDur * 1.6, 0.065 * dyn);
        } else if (step % 2 === 0) {
          this.playBrushSnare(dest, time, stepDur * 0.75, 0.028 * dyn);
        }
        break;
      }

      case 'zenBowl': {
        if (step === 0 && barInSection % 2 === 1) {
          this.playWoodblock(dest, time, 640, 0.028 * dyn);
        }
        break;
      }

      case 'nightMarketSwing': {
        // Festive swing jazz ride brush + woodblock + warm festival kick
        if (step === 0 || step === 8) {
          this.playSoftKick(dest, time, 0.11 * dyn);
        }
        if (step === 4 || step === 12) {
          this.playBrushSnare(dest, time, stepDur * 1.6, 0.065 * dyn);
        }
        if (step === 0 || step === 4 || step === 6 || step === 8 || step === 12 || step === 14) {
          this.playShaker(dest, time, (step % 4 === 0 ? 0.038 : 0.026) * dyn);
        }
        if (step === 6 || step === 14) {
          this.playWoodblock(dest, time, step === 6 ? 1020 : 1240, 0.035 * dyn);
        }
        break;
      }
    }
  }

  // --------------------------------------------------------------------------
  // Physically Inspired Studio Instrument Synthesizers
  // --------------------------------------------------------------------------

  private triggerVoice(
    inst: LeadInstrument,
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    switch (inst) {
      case 'none':
        return;
      case 'feltPiano':
        this.playFeltPiano(dest, midi, time, dur, vol);
        break;
      case 'flute':
        this.playFlute(dest, midi, time, dur, vol, false);
        break;
      case 'bambooFlute':
        this.playFlute(dest, midi, time, dur, vol, true);
        break;
      case 'acousticGuitar':
        this.playAcousticGuitar(dest, midi, time, dur, vol);
        break;
      case 'cello':
        this.playCello(dest, midi, time, dur, vol);
        break;
      case 'rhodes':
        this.playRhodes(dest, midi, time, dur, vol);
        break;
      case 'chipBell':
        this.playChipBell(dest, midi, time, dur, vol);
        break;
      case 'celesta':
        this.playCelesta(dest, midi, time, dur, vol);
        break;
      case 'harp':
        this.playHarp(dest, midi, time, dur, vol);
        break;
      case 'marimba':
        this.playMarimba(dest, midi, time, dur, vol);
        break;
      case 'waterBell':
        this.playWaterBell(dest, midi, time, dur, vol);
        break;
      case 'banjo':
        this.playBanjo(dest, midi, time, dur, vol);
        break;
      case 'recorder':
        this.playRecorder(dest, midi, time, dur, vol);
        break;
      case 'accordion':
        this.playAccordion(dest, midi, time, dur, vol);
        break;
      case 'pizzicato':
        this.playPizzicato(dest, midi, time, dur, vol);
        break;
      case 'guzheng':
        this.playGuzheng(dest, midi, time, dur, vol);
        break;
      case 'shakuhachi':
        this.playShakuhachi(dest, midi, time, dur, vol);
        break;
      case 'singingBowl':
        this.playSingingBowl(dest, midi, time, dur * 1.6, vol);
        break;
      case 'pipa':
        this.playPipa(dest, midi, time, dur, vol, dur > 0.36);
        break;
      case 'sax':
        this.playSax(dest, midi, time, dur, vol);
        break;
    }
  }

  /** Warm Felt Piano: intimate muted-hammer fundamental + soft 2nd harmonic */
  private playFeltPiano(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(2.6, Math.max(0.42, dur + 0.35));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'triangle';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 2, time);
    g2.gain.value = 0.24;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(3400, freq * 5.2), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.9), time + tail * 0.75);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol, time + 0.014);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.42), time + tail * 0.45);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.04);
    o2.stop(time + tail + 0.04);
  }

  /** Acoustic Guitar Pluck: warm nylon/steel dual-harmonic string + woody body filter */
  private playAcousticGuitar(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(2.0, Math.max(0.32, dur + 0.22));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'triangle';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 1.0018, time);
    g2.gain.value = 0.22;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(4400, freq * 7.5), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.1), time + tail * 0.6);
    lp.Q.value = 1.1;

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol, time + 0.006);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.34), time + 0.18);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.04);
    o2.stop(time + tail + 0.04);
  }

  /** Twangy Banjo: crisp bright membrane resonance & snappy transient */
  private playBanjo(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(0.85, Math.max(0.18, dur));

    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 1.006, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.018);

    bp.type = 'peaking';
    bp.frequency.value = 1550;
    bp.Q.value = 2.2;
    bp.gain.value = 7.5;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(5200, freq * 9), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 2.5), time + tail * 0.7);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.92, time + 0.004);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.22), time + 0.11);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    osc.connect(bp);
    bp.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    osc.start(time);
    osc.stop(time + tail + 0.03);
  }

  /** Breathy Concert Flute & Bamboo Flute with gentle chiff onset & delayed vibrato */
  private playFlute(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number,
    isBamboo: boolean
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.max(0.24, dur);

    const osc = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    osc.type = 'sine';
    o2.type = 'triangle';
    osc.frequency.setValueAtTime(isBamboo ? freq * 0.992 : freq, time);
    if (isBamboo) {
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.05);
    }
    o2.frequency.setValueAtTime(freq * 2, time);
    g2.gain.value = isBamboo ? 0.18 : 0.12;

    lfo.type = 'sine';
    lfo.frequency.value = isBamboo ? 5.2 : 4.8;
    lfoG.gain.setValueAtTime(0.001, time);
    lfoG.gain.linearRampToValueAtTime(freq * 0.0085, time + Math.min(0.22, tail * 0.55));
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);

    lp.type = 'lowpass';
    lp.frequency.value = isBamboo ? 3200 : 3800;

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.86, time + 0.055);
    amp.gain.setValueAtTime(vol * 0.80, time + Math.max(0.06, tail * 0.72));
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail + 0.08);

    osc.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    osc.start(time);
    o2.start(time);
    lfo.start(time);
    osc.stop(time + tail + 0.12);
    o2.stop(time + tail + 0.12);
    lfo.stop(time + tail + 0.12);

    // Subtle breath chiff on attack
    if (this.whiteNoiseBuffer) {
      const chiff = ctx.createBufferSource();
      chiff.buffer = this.whiteNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = clamp(freq * 2.1, 1400, 4200);
      bp.Q.value = 3.0;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, time);
      cg.gain.linearRampToValueAtTime(vol * (isBamboo ? 0.22 : 0.13), time + 0.025);
      cg.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
      chiff.connect(bp);
      bp.connect(cg);
      cg.connect(dest);
      chiff.start(time, Math.random() * 0.8, 0.13);
    }
  }

  /** Wooden Recorder: sweet bright pastoral flute for Farm theme */
  private playRecorder(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.max(0.18, dur);

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'triangle';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 3, time);
    g2.gain.value = 0.07;

    lp.type = 'lowpass';
    lp.frequency.value = 3400;

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.78, time + 0.024);
    amp.gain.setValueAtTime(vol * 0.72, time + Math.max(0.03, tail * 0.75));
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail + 0.05);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.08);
    o2.stop(time + tail + 0.08);
  }

  /** Expressive Shakuhachi: airy Japanese bamboo flute with pitch bend-in & deep breath */
  private playShakuhachi(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.max(0.45, dur + 0.15);

    const osc = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    osc.type = 'sine';
    o2.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 0.978, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.11);
    o2.frequency.setValueAtTime(freq * 2, time);
    g2.gain.value = 0.15;

    lfo.type = 'sine';
    lfo.frequency.value = 4.2;
    lfoG.gain.setValueAtTime(0.001, time);
    lfoG.gain.linearRampToValueAtTime(freq * 0.011, time + 0.3);
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);

    lp.type = 'lowpass';
    lp.frequency.value = 2400;

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.85, time + 0.12);
    amp.gain.setValueAtTime(vol * 0.78, time + Math.max(0.14, tail * 0.7));
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail + 0.14);

    osc.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    osc.start(time);
    o2.start(time);
    lfo.start(time);
    osc.stop(time + tail + 0.18);
    o2.stop(time + tail + 0.18);
    lfo.stop(time + tail + 0.18);

    // Warm bamboo breath halo
    if (this.pinkNoiseBuffer) {
      const breath = ctx.createBufferSource();
      breath.buffer = this.pinkNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = clamp(freq * 1.9, 950, 2600);
      bp.Q.value = 2.6;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, time);
      bg.gain.linearRampToValueAtTime(vol * 0.55, time + 0.09);
      bg.gain.exponentialRampToValueAtTime(0.0001, time + tail * 0.85);
      breath.connect(bp);
      bp.connect(bg);
      bg.connect(dest);
      breath.start(time, Math.random() * 1.5, tail);
    }
  }

  /** Bowed Cello: warm rosin attack, resonant wood body, rich vibrato */
  private playCello(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.max(0.35, dur + 0.14);

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const body = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 1.0025, time);

    lfo.type = 'sine';
    lfo.frequency.value = 4.6;
    lfoG.gain.setValueAtTime(0.001, time);
    lfoG.gain.linearRampToValueAtTime(freq * 0.008, time + 0.25);
    lfo.connect(lfoG);
    lfoG.connect(o1.frequency);

    body.type = 'peaking';
    body.frequency.value = 460;
    body.Q.value = 1.4;
    body.gain.value = 4.5;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1150, time);
    lp.frequency.linearRampToValueAtTime(1650, time + Math.min(0.3, tail * 0.4));
    lp.frequency.linearRampToValueAtTime(980, time + tail);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.82, time + 0.11);
    amp.gain.setValueAtTime(vol * 0.74, time + Math.max(0.12, tail * 0.75));
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail + 0.12);

    o1.connect(body);
    o2.connect(body);
    body.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    lfo.start(time);
    o1.stop(time + tail + 0.16);
    o2.stop(time + tail + 0.16);
    lfo.stop(time + tail + 0.16);
  }

  /** Pizzicato Violin/Viola: crisp woody plucked string */
  private playPizzicato(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(0.42, Math.max(0.16, dur));

    const o1 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'triangle';
    o1.frequency.setValueAtTime(freq * 1.008, time);
    o1.frequency.exponentialRampToValueAtTime(freq, time + 0.015);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(3600, freq * 5.5), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(550, freq * 1.6), time + tail);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol, time + 0.005);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o1.stop(time + tail + 0.03);
  }

  /** Rhodes Electric Piano: warm sine body + glassy FM tine attack + soft tremolo */
  private playRhodes(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(2.4, Math.max(0.38, dur + 0.3));

    const carrier = ctx.createOscillator();
    const tine = ctx.createOscillator();
    const tineGain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    carrier.type = 'sine';
    tine.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);
    tine.frequency.setValueAtTime(freq * 4, time);

    // Classic Rhodes bell-tine transient
    tineGain.gain.setValueAtTime(freq * 0.42, time);
    tineGain.gain.exponentialRampToValueAtTime(0.5, time + 0.16);

    lp.type = 'lowpass';
    lp.frequency.value = 2600;

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.9, time + 0.012);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.45), time + tail * 0.45);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    tine.connect(tineGain);
    tineGain.connect(carrier.frequency);
    carrier.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    carrier.start(time);
    tine.start(time);
    carrier.stop(time + tail + 0.04);
    tine.stop(time + tail + 0.04);
  }

  /** Lo-Fi Chip Bell: cozy nostalgic 8-bit square/triangle chime softened for ear comfort */
  private playChipBell(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(0.95, Math.max(0.24, dur + 0.12));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'triangle';
    o2.type = 'square';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 2, time);
    g2.gain.value = 0.085;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3100, time);
    lp.frequency.exponentialRampToValueAtTime(1100, time + tail);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.72, time + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.03);
    o2.stop(time + tail + 0.03);
  }

  /** Shimmering Celesta: delicate crystal bell-piano */
  private playCelesta(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(1.6, Math.max(0.45, dur + 0.35));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const amp = ctx.createGain();

    o1.type = 'sine';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 3.004, time);
    g2.gain.setValueAtTime(0.16, time);
    g2.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.76, time + 0.007);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(amp);
    o2.connect(g2);
    g2.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.04);
    o2.stop(time + tail + 0.04);
  }

  /** Water-Ripple Bell: liquid sparkling harmonic chime for Koi Pond Waltz */
  private playWaterBell(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(1.9, Math.max(0.5, dur + 0.4));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const amp = ctx.createGain();

    o1.type = 'sine';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 2.003, time);
    g2.gain.setValueAtTime(0.24, time);
    g2.gain.exponentialRampToValueAtTime(0.002, time + tail * 0.55);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.74, time + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(amp);
    o2.connect(g2);
    g2.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.04);
    o2.stop(time + tail + 0.04);
  }

  /** Harp Pluck: liquid warm fundamental + soft overtone shimmer */
  private playHarp(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(2.2, Math.max(0.4, dur + 0.25));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'triangle';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 2, time);
    g2.gain.value = 0.22;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(4200, freq * 6.5), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 1.8), time + tail * 0.65);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.88, time + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.04);
    o2.stop(time + tail + 0.04);
  }

  /** Woody Marimba: pure warm bar resonance + brief 4th-harmonic mallet tap */
  private playMarimba(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(0.75, Math.max(0.24, dur));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const amp = ctx.createGain();

    o1.type = 'sine';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 3.98, time);
    g2.gain.setValueAtTime(0.18, time);
    g2.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.92, time + 0.005);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(amp);
    o2.connect(g2);
    g2.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.03);
    o2.stop(time + tail + 0.03);
  }

  /** Parisian Musette Accordion: 3-reed detuned French shimmer through warm bellows filter */
  private playAccordion(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.max(0.22, dur);

    const detunes = [-11, 0, 12]; // Classic Parisian musette cents spread
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1650, time);
    lp.frequency.linearRampToValueAtTime(2250, time + Math.min(0.14, tail * 0.45));
    lp.frequency.linearRampToValueAtTime(1450, time + tail);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.72, time + 0.045);
    amp.gain.setValueAtTime(vol * 0.65, time + Math.max(0.05, tail * 0.78));
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail + 0.08);

    lp.connect(amp);
    amp.connect(dest);

    for (let i = 0; i < detunes.length; i++) {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = i === 1 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.setValueAtTime(detunes[i], time);
      og.gain.value = i === 1 ? 0.5 : 0.26;
      osc.connect(og);
      og.connect(lp);
      osc.start(time);
      osc.stop(time + tail + 0.12);
    }
  }

  /** Guzheng Pluck: shimmering silk string with gentle expressive pitch scoop */
  private playGuzheng(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(2.6, Math.max(0.55, dur + 0.45));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'triangle';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq * 1.012, time);
    o1.frequency.exponentialRampToValueAtTime(freq, time + 0.025);
    o2.frequency.setValueAtTime(freq * 2, time);
    g2.gain.value = 0.16;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(4800, freq * 8.0), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(550, freq * 1.8), time + tail * 0.7);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.9, time + 0.005);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.36), time + 0.25);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.05);
    o2.stop(time + tail + 0.05);
  }

  /** Guzheng / Harp Pentatonic Glissando (`刮奏`) */
  private playGlissando(
    dest: AudioNode,
    scaleMidis: readonly number[],
    startTime: number,
    kind: 'guzheng' | 'harp',
    vol: number
  ): void {
    const spacing = kind === 'guzheng' ? 0.048 : 0.042;
    for (let i = 0; i < scaleMidis.length; i++) {
      const t = startTime + i * spacing;
      const v = vol * (0.68 + 0.32 * (i / Math.max(1, scaleMidis.length - 1)));
      if (kind === 'guzheng') {
        this.playGuzheng(dest, scaleMidis[i], t, 1.35, v);
      } else {
        this.playHarp(dest, scaleMidis[i], t, 1.2, v);
      }
    }
  }

  /** Singing Bowl: meditative metallic overtones with slow organic beating */
  private playSingingBowl(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(4.2, Math.max(1.4, dur));

    const partials: readonly { ratio: number; gain: number; detune: number }[] = [
      { ratio: 1.0, gain: 0.65, detune: 0 },
      { ratio: 1.0, gain: 0.35, detune: 3.5 },
      { ratio: 2.71, gain: 0.16, detune: -2 },
    ];

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.68, time + 0.06);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);
    amp.connect(dest);

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const pg = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * p.ratio, time);
      osc.detune.setValueAtTime(p.detune, time);
      pg.gain.value = p.gain;
      osc.connect(pg);
      pg.connect(amp);
      osc.start(time);
      osc.stop(time + tail + 0.06);
    }
  }

  /** Chinese Pipa: crisp wooden lute pluck with optional rapid tremolo (`轮指`) */
  private playPipa(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number,
    tremolo: boolean
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const pluckOnce = (t: number, v: number, d: number) => {
      const freq = midiToFreq(midi);
      const osc = ctx.createOscillator();
      const body = ctx.createBiquadFilter();
      const lp = ctx.createBiquadFilter();
      const amp = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 1.008, t);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.014);

      body.type = 'peaking';
      body.frequency.value = 1720;
      body.Q.value = 2.4;
      body.gain.value = 6.5;

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(4600, freq * 8), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(680, freq * 2.2), t + d);

      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(v * 0.85, t + 0.004);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + d);

      osc.connect(body);
      body.connect(lp);
      lp.connect(amp);
      amp.connect(dest);

      osc.start(t);
      osc.stop(t + d + 0.03);
    };

    if (!tremolo) {
      pluckOnce(time, vol, Math.min(0.55, Math.max(0.18, dur)));
      return;
    }

    // Gentle rapid tremolo (`轮指`) on longer melodic notes
    const strokes = Math.min(5, Math.max(2, Math.floor(dur / 0.075)));
    for (let i = 0; i < strokes; i++) {
      const t = time + i * 0.068;
      const decay = 1 - i * 0.12;
      pluckOnce(t, vol * decay * 0.82, 0.22);
    }
  }

  /** Warm Swing Jazz Saxophone: smoky reed formant + gentle jazz vibrato */
  private playSax(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.max(0.22, dur);

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const formant = ctx.createBiquadFilter();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq * 0.985, time);
    o1.frequency.exponentialRampToValueAtTime(freq, time + 0.038);
    o2.frequency.setValueAtTime(freq, time);
    g2.gain.value = 0.45;

    lfo.type = 'sine';
    lfo.frequency.value = 5.4;
    lfoG.gain.setValueAtTime(0.001, time);
    lfoG.gain.linearRampToValueAtTime(freq * 0.01, time + 0.18);
    lfo.connect(lfoG);
    lfoG.connect(o1.frequency);

    formant.type = 'peaking';
    formant.frequency.value = 1120;
    formant.Q.value = 1.6;
    formant.gain.value = 5.5;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, time);
    lp.frequency.linearRampToValueAtTime(2450, time + 0.07);
    lp.frequency.linearRampToValueAtTime(1600, time + tail);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 0.78, time + 0.042);
    amp.gain.setValueAtTime(vol * 0.72, time + Math.max(0.05, tail * 0.75));
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail + 0.08);

    o1.connect(formant);
    o2.connect(g2);
    g2.connect(formant);
    formant.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    lfo.start(time);
    o1.stop(time + tail + 0.12);
    o2.stop(time + tail + 0.12);
    lfo.stop(time + tail + 0.12);
  }

  /** Upright / Acoustic Plucked Bass: warm round low end without boominess */
  private playPluckedBass(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(1.4, Math.max(0.28, dur));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'triangle';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 2, time);
    g2.gain.value = 0.24;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, time);
    lp.frequency.exponentialRampToValueAtTime(210, time + tail * 0.7);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol, time + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.04);
    o2.stop(time + tail + 0.04);
  }

  /** Deep Warm Zen Drone for Sakura Hotspring */
  private playZenDrone(
    dest: AudioNode,
    midi: number,
    time: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(6.0, Math.max(1.5, dur));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 1.5, time); // Pure fifth warmth
    g2.gain.value = 0.22;

    lp.type = 'lowpass';
    lp.frequency.value = 340;

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol, time + 0.8);
    amp.gain.setValueAtTime(vol * 0.85, time + tail * 0.65);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(amp);
    amp.connect(dest);

    o1.start(time);
    o2.start(time);
    o1.stop(time + tail + 0.08);
    o2.stop(time + tail + 0.08);
  }

  // --------------------------------------------------------------------------
  // Soft Acoustic Percussion Primitives
  // --------------------------------------------------------------------------

  private playSoftKick(dest: AudioNode, time: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.09);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol, time + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(amp);
    amp.connect(dest);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private playBrushSnare(dest: AudioNode, time: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.pinkNoiseBuffer) return;
    const tail = clamp(dur, 0.07, 0.26);

    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1400;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5400;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol * 2.2, time + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(amp);
    amp.connect(dest);
    src.start(time, Math.random() * 1.8, tail + 0.03);
  }

  private playShaker(dest: AudioNode, time: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.whiteNoiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 6200;
    bp.Q.value = 1.8;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol, time + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    src.connect(bp);
    bp.connect(amp);
    amp.connect(dest);
    src.start(time, Math.random() * 0.9, 0.07);
  }

  private playWoodblock(dest: AudioNode, time: number, freq: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.92, time + 0.035);

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(vol, time + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    osc.connect(amp);
    amp.connect(dest);
    osc.start(time);
    osc.stop(time + 0.07);
  }
}

export const worldBgmEngine = new WorldBgmEngine();
