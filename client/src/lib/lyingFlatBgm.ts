// ============================================================================
// 《躺平发育：福瑞猛鬼宿舍》 Dedicated Dynamic Web Audio BGM & SFX Engine
// ============================================================================
// Pure Web Audio API — zero external assets required, safe against browser
// autoplay restrictions via `.unlock()`, dual-deck 0.7s seamless crossfading,
// warm dynamics compression + stereo hall echo, and 4 full ~95–112s multi-section
// procedural soundtracks crafted specifically to stay rich & non-fatiguing.
// ============================================================================

import { StudioAudioPlayer, type StudioTrackSource } from './studioAudioPlayer';
import { soundEngine } from './sound';

export type LyingFlatBgmMood = 'countdown' | 'dorm' | 'underAttack' | 'bossEnraged';

const DORM_STUDIO_TRACKS: Record<LyingFlatBgmMood, StudioTrackSource> = {
  countdown: {
    id: 'dorm-countdown',
    primaryUrl: './music/dorm.mp3',
  },
  dorm: {
    id: 'dorm-night',
    primaryUrl: './music/train.mp3',
    fallbackUrl: './music/dorm.mp3',
  },
  underAttack: {
    id: 'dorm-attack',
    primaryUrl: './music/dungeon_combat.mp3',
    fallbackUrl: './music/dorm.mp3',
  },
  bossEnraged: {
    id: 'dorm-boss',
    primaryUrl: './music/dungeon_boss.mp3',
    fallbackUrl: './music/dorm.mp3',
  },
};

export type TurretShotKind = 'basic' | 'laser' | 'ice' | 'lightning' | 'spell';

export interface LyingFlatBgmStatus {
  mood: LyingFlatBgmMood;
  title: string;
  moodLabel: string;
  muted: boolean;
  externalMuted?: boolean;
  volume: number;
  playing: boolean;
}

interface MoodMeta {
  mood: LyingFlatBgmMood;
  title: string;
  moodLabel: string;
  bpm: number;
  swing: number;
  totalBars: number;
  filterCutoff: number;
  echoSend: number;
  echoFeedback: number;
  hasMidnightWind: boolean;
}

const MOOD_META: Record<LyingFlatBgmMood, MoodMeta> = {
  countdown: {
    mood: 'countdown',
    title: '倒计时抢房 · 30秒心跳冲刺',
    moodLabel: '倒计时抢房',
    bpm: 128,
    swing: 0.02,
    totalBars: 56, // ~105.0s loop
    filterCutoff: 3400,
    echoSend: 0.25,
    echoFeedback: 0.24,
    hasMidnightWind: false,
  },
  dorm: {
    mood: 'dorm',
    title: '午夜躺平 · 暖被窝八音盒',
    moodLabel: '午夜躺平',
    bpm: 86,
    swing: 0.03,
    totalBars: 40, // ~111.6s loop
    filterCutoff: 2850,
    echoSend: 0.5,
    echoFeedback: 0.36,
    hasMidnightWind: true,
  },
  underAttack: {
    mood: 'underAttack',
    title: '猛鬼挠门 · 危机守防',
    moodLabel: '猛鬼挠门',
    bpm: 142,
    swing: 0.015,
    totalBars: 60, // ~101.4s loop
    filterCutoff: 3500,
    echoSend: 0.24,
    echoFeedback: 0.22,
    hasMidnightWind: false,
  },
  bossEnraged: {
    mood: 'bossEnraged',
    title: '猎梦狂暴 · 终局决战',
    moodLabel: '猎梦狂暴',
    bpm: 158,
    swing: 0,
    totalBars: 68, // ~103.3s loop
    filterCutoff: 3950,
    echoSend: 0.42,
    echoFeedback: 0.33,
    hasMidnightWind: false,
  },
};

interface ChordSpec {
  bass: number;
  notes: readonly number[];
}

// ============================================================================
// Hand-Crafted Chord Libraries & Multi-Section Arrangements (90–115s loops)
// ============================================================================

const CHORDS = {
  // D minor (Countdown)
  Dm: { bass: 38, notes: [62, 65, 69] },
  Dm9: { bass: 38, notes: [62, 65, 69, 76] },
  Bb: { bass: 34, notes: [58, 62, 65] },
  Gm: { bass: 43, notes: [55, 58, 62] },
  A7: { bass: 45, notes: [57, 61, 64, 67] },
  C_dm: { bass: 36, notes: [60, 64, 67] },
  F_dm: { bass: 41, notes: [57, 60, 65] },
  E7_dm: { bass: 40, notes: [56, 59, 64] },

  // A minor / C major (Dorm Lullaby)
  Am: { bass: 45, notes: [57, 60, 64] },
  Am9: { bass: 45, notes: [57, 60, 64, 71] },
  Fmaj7: { bass: 41, notes: [53, 57, 60, 64] },
  C_am: { bass: 36, notes: [55, 60, 64] },
  G_am: { bass: 43, notes: [55, 59, 62] },
  Dm7_am: { bass: 38, notes: [53, 57, 60, 62] },
  E7_am: { bass: 40, notes: [52, 56, 59, 62] },
  Em7_am: { bass: 40, notes: [52, 55, 59, 62] },
  Bdim7: { bass: 47, notes: [53, 56, 59, 62] },

  // E minor / Phrygian (Under Attack)
  Em: { bass: 40, notes: [52, 55, 59] },
  C_em: { bass: 36, notes: [48, 52, 55] },
  D_em: { bass: 38, notes: [50, 54, 57] },
  B7: { bass: 35, notes: [51, 54, 57, 59] },
  Am_em: { bass: 45, notes: [52, 57, 60] },
  F_em: { bass: 41, notes: [53, 57, 60] },
  G_em: { bass: 43, notes: [55, 59, 62] },
  Fsdim: { bass: 42, notes: [54, 57, 60] },

  // C minor Gothic Baroque (Boss Enraged)
  Cm: { bass: 36, notes: [48, 51, 55, 60] },
  Ab: { bass: 44, notes: [48, 51, 56, 60] },
  Fm: { bass: 41, notes: [48, 53, 56, 60] },
  G7: { bass: 43, notes: [47, 50, 53, 55] },
  Bb_cm: { bass: 34, notes: [46, 50, 53, 58] },
  Eb: { bass: 39, notes: [51, 55, 58, 63] },
  Ddim7: { bass: 38, notes: [50, 53, 56, 59] },
} as const satisfies Record<string, ChordSpec>;

type MotifPattern = readonly (number | null)[];

// --- 1) COUNTDOWN (56 bars = 7 x 8-bar sections, D minor, 128 BPM) ---
interface CountdownSection {
  startBar: number;
  bars: number;
  brightness: number;
  chords: readonly ChordSpec[]; // length 8
  pizzA: MotifPattern; // 16 steps (bar % 2 === 0)
  pizzB: MotifPattern; // 16 steps (bar % 2 === 1)
  marimba: MotifPattern | null;
  doubleClock: boolean;
  heartbeat: boolean;
  rimGroove: boolean;
  violaSustain: boolean;
  octaveLift: number;
}

const COUNTDOWN_SECTIONS: readonly CountdownSection[] = [
  {
    // Bars 0-7: Ticking hallway suspense
    startBar: 0,
    bars: 8,
    brightness: 0.72,
    chords: [CHORDS.Dm, CHORDS.Dm, CHORDS.Bb, CHORDS.Bb, CHORDS.Gm, CHORDS.Gm, CHORDS.A7, CHORDS.A7],
    pizzA: [62, null, null, 65, null, null, 69, null, 65, null, null, 62, null, null, 64, null],
    pizzB: [65, null, null, 69, null, null, 70, null, 69, null, 65, null, 64, null, null, null],
    marimba: null,
    doubleClock: false,
    heartbeat: true,
    rimGroove: false,
    violaSustain: false,
    octaveLift: 0,
  },
  {
    // Bars 8-15: Main Sprint A
    startBar: 8,
    bars: 8,
    brightness: 0.92,
    chords: [CHORDS.Dm, CHORDS.C_dm, CHORDS.Bb, CHORDS.A7, CHORDS.Dm, CHORDS.F_dm, CHORDS.Gm, CHORDS.A7],
    pizzA: [62, null, 65, 69, null, 65, 69, null, 70, null, 69, 65, 64, null, 65, null],
    pizzB: [69, null, 70, 74, null, 72, 70, null, 69, null, 67, 65, 64, null, 61, null],
    marimba: [null, null, 74, null, null, null, 77, null, null, null, 76, null, null, 74, null, null],
    doubleClock: false,
    heartbeat: true,
    rimGroove: true,
    violaSustain: false,
    octaveLift: 0,
  },
  {
    // Bars 16-23: Hallway Dash B
    startBar: 16,
    bars: 8,
    brightness: 1.0,
    chords: [CHORDS.Gm, CHORDS.Dm, CHORDS.Bb, CHORDS.A7, CHORDS.Gm, CHORDS.C_dm, CHORDS.F_dm, CHORDS.A7],
    pizzA: [67, 69, 70, null, 67, null, 74, null, 72, null, 70, 69, 67, null, 65, null],
    pizzB: [69, null, 72, 74, null, 76, 77, null, 76, 74, 72, null, 70, null, 69, null],
    marimba: [79, null, null, 77, null, 74, null, null, 76, null, null, 74, null, 73, null, null],
    doubleClock: false,
    heartbeat: true,
    rimGroove: true,
    violaSustain: true,
    octaveLift: 0,
  },
  {
    // Bars 24-31: Door Scramble Bridge
    startBar: 24,
    bars: 8,
    brightness: 0.84,
    chords: [CHORDS.Bb, CHORDS.C_dm, CHORDS.Dm, CHORDS.F_dm, CHORDS.Gm, CHORDS.E7_dm, CHORDS.A7, CHORDS.A7],
    pizzA: [70, null, 69, null, 65, null, 62, 65, 67, null, 69, null, 70, null, 72, null],
    pizzB: [74, null, null, 72, 70, null, 69, null, 67, null, 64, null, 61, 64, 67, null],
    marimba: null,
    doubleClock: false,
    heartbeat: true,
    rimGroove: true,
    violaSustain: true,
    octaveLift: 0,
  },
  {
    // Bars 32-39: Main Sprint A' (octave lifted shimmer)
    startBar: 32,
    bars: 8,
    brightness: 1.05,
    chords: [CHORDS.Dm9, CHORDS.C_dm, CHORDS.Bb, CHORDS.A7, CHORDS.Dm, CHORDS.F_dm, CHORDS.Gm, CHORDS.A7],
    pizzA: [62, null, 65, 69, null, 74, 72, null, 70, null, 69, 65, 69, null, 67, null],
    pizzB: [69, 70, 74, null, 76, null, 77, null, 76, 74, 70, 69, 67, null, 64, null],
    marimba: [74, null, 77, null, 81, null, 79, null, 77, null, 76, null, 74, null, 73, null],
    doubleClock: false,
    heartbeat: true,
    rimGroove: true,
    violaSustain: true,
    octaveLift: 12,
  },
  {
    // Bars 40-47: Final 10-Second Rush C (double-time ticking!)
    startBar: 40,
    bars: 8,
    brightness: 1.15,
    chords: [CHORDS.Dm, CHORDS.Bb, CHORDS.C_dm, CHORDS.A7, CHORDS.Dm, CHORDS.Gm, CHORDS.Bb, CHORDS.A7],
    pizzA: [62, 65, 69, 74, 70, 69, 65, 69, 72, 70, 69, 67, 69, 65, 64, 61],
    pizzB: [62, 65, 69, 70, 74, 76, 77, 74, 76, 74, 72, 70, 69, 67, 65, 64],
    marimba: [81, null, 79, null, 77, null, 76, null, 77, null, 79, null, 81, null, 76, null],
    doubleClock: true,
    heartbeat: true,
    rimGroove: true,
    violaSustain: true,
    octaveLift: 0,
  },
  {
    // Bars 48-55: Tension Turnaround back to Intro
    startBar: 48,
    bars: 8,
    brightness: 0.78,
    chords: [CHORDS.Gm, CHORDS.A7, CHORDS.Dm, CHORDS.Bb, CHORDS.Gm, CHORDS.E7_dm, CHORDS.A7, CHORDS.A7],
    pizzA: [67, null, null, 65, 64, null, 62, null, 65, null, null, 69, 67, null, null, null],
    pizzB: [65, null, 64, null, 62, null, 61, null, 64, null, 67, null, 69, null, 61, null],
    marimba: null,
    doubleClock: false,
    heartbeat: true,
    rimGroove: false,
    violaSustain: false,
    octaveLift: 0,
  },
];

// --- 2) DORM (40 bars = 5 x 8-bar sections, A minor / C major, 86 BPM = 111.6s) ---
interface DormSection {
  startBar: number;
  bars: number;
  brightness: number;
  chords: readonly ChordSpec[]; // length 8
  celestaBars: readonly MotifPattern[]; // length 4 (loops twice across 8 bars with slight harmony)
  celloCounter: readonly (number | null)[]; // 8 steps (half-notes, 2 per bar -> index bar%4 * 2 + beat/2)
  feltPiano: boolean;
  harpArp: boolean;
  celestaOctave: number;
}

const DORM_SECTIONS: readonly DormSection[] = [
  {
    // Bars 0-7: Tucking In Intro (sparse music-box lullaby + distant breeze + cello pedal)
    startBar: 0,
    bars: 8,
    brightness: 0.76,
    chords: [CHORDS.Am, CHORDS.Fmaj7, CHORDS.C_am, CHORDS.G_am, CHORDS.Am9, CHORDS.Fmaj7, CHORDS.Dm7_am, CHORDS.E7_am],
    celestaBars: [
      [76, null, null, null, 81, null, null, null, 80, null, 76, null, 72, null, null, null],
      [74, null, null, null, 76, null, null, null, 72, null, null, null, 69, null, null, null],
      [72, null, null, null, 76, null, null, null, 79, null, 76, null, 74, null, null, null],
      [71, null, null, null, 74, null, 76, null, 72, null, null, null, null, null, null, null],
    ],
    celloCounter: [57, null, 53, null, 55, null, 55, 52],
    feltPiano: false,
    harpArp: false,
    celestaOctave: 0,
  },
  {
    // Bars 8-15: Cozy Quilt Theme A (classic haunted-sweet lullaby + warm cello duet)
    startBar: 8,
    bars: 8,
    brightness: 0.92,
    chords: [CHORDS.Am, CHORDS.Fmaj7, CHORDS.Dm7_am, CHORDS.E7_am, CHORDS.Am, CHORDS.G_am, CHORDS.Fmaj7, CHORDS.E7_am],
    celestaBars: [
      [76, null, 79, null, 81, null, 79, null, 76, null, 72, null, 74, null, 76, null],
      [77, null, 76, null, 74, null, 72, null, 71, null, 72, null, 76, null, null, null],
      [76, null, 81, null, 84, null, 83, null, 81, null, 79, null, 76, null, 74, null],
      [72, null, 74, null, 76, null, 72, null, 71, null, null, null, 68, null, null, null],
    ],
    celloCounter: [57, 60, 57, 53, 55, 57, 56, 52],
    feltPiano: true,
    harpArp: false,
    celestaOctave: 0,
  },
  {
    // Bars 16-23: Moonlit Window Theme B (warm bittersweet C major lift + shimmering harp)
    startBar: 16,
    bars: 8,
    brightness: 1.0,
    chords: [CHORDS.C_am, CHORDS.G_am, CHORDS.Am, CHORDS.Em7_am, CHORDS.Fmaj7, CHORDS.C_am, CHORDS.Dm7_am, CHORDS.E7_am],
    celestaBars: [
      [79, null, 84, null, 83, null, 79, null, 76, null, 79, null, 81, null, null, null],
      [79, null, 76, null, 74, null, 76, null, 79, null, 74, null, 71, null, null, null],
      [76, null, 79, null, 81, null, 84, null, 83, null, 81, null, 79, null, 76, null],
      [74, null, 76, null, 77, null, 76, null, 74, null, 71, null, 76, null, null, null],
    ],
    celloCounter: [60, 59, 57, 55, 53, 55, 57, 56],
    feltPiano: true,
    harpArp: true,
    celestaOctave: 0,
  },
  {
    // Bars 24-31: Hallway Shadow Interlude C (eerie music-box whisper, ghost lurking outside)
    startBar: 24,
    bars: 8,
    brightness: 0.72,
    chords: [CHORDS.Dm7_am, CHORDS.Am, CHORDS.Fmaj7, CHORDS.E7_am, CHORDS.Dm7_am, CHORDS.Fmaj7, CHORDS.Bdim7, CHORDS.E7_am],
    celestaBars: [
      [74, null, null, 77, 76, null, 74, null, 72, null, null, 69, 71, null, null, null],
      [72, null, 74, null, 76, null, null, null, 75, null, 76, null, 71, null, null, null],
      [77, null, null, 76, 74, null, 72, null, 71, null, 69, null, 68, null, null, null],
      [69, null, 71, null, 72, null, 74, null, 76, null, null, null, 68, null, null, null],
    ],
    celloCounter: [53, 52, 50, 52, 53, 56, 59, 56],
    feltPiano: true,
    harpArp: false,
    celestaOctave: -12,
  },
  {
    // Bars 32-39: Warm Blanket Reprise A' (octave-lifted delicate music box settling gently)
    startBar: 32,
    bars: 8,
    brightness: 0.88,
    chords: [CHORDS.Am9, CHORDS.Fmaj7, CHORDS.C_am, CHORDS.G_am, CHORDS.Dm7_am, CHORDS.Am, CHORDS.E7_am, CHORDS.Am],
    celestaBars: [
      [76, null, 79, null, 81, null, 79, null, 76, null, 72, null, 74, null, null, null],
      [77, null, 76, null, 74, null, 72, null, 71, null, 72, null, 76, null, null, null],
      [74, null, 76, null, 79, null, 76, null, 72, null, 74, null, 76, null, 72, null],
      [71, null, 74, null, 72, null, 69, null, 69, null, null, null, null, null, null, null],
    ],
    celloCounter: [57, 53, 55, 59, 57, 55, 52, 57],
    feltPiano: true,
    harpArp: true,
    celestaOctave: 0,
  },
];

// --- 3) UNDER ATTACK (60 bars, E minor / Phrygian, 142 BPM = 101.4s) ---
interface UnderAttackSection {
  startBar: number;
  bars: number;
  brightness: number;
  chords: readonly ChordSpec[];
  leadA: MotifPattern | null;
  leadB: MotifPattern | null;
  ostinatoPattern: readonly number[]; // chord tone indices (0,1,2,3=oct) over 16 steps
  drums: 'intro' | 'drive' | 'intense' | 'halftime';
  warningBell: boolean;
}

const UNDER_ATTACK_SECTIONS: readonly UnderAttackSection[] = [
  {
    // Bars 0-7: First Scratch Intro
    startBar: 0,
    bars: 8,
    brightness: 0.78,
    chords: [CHORDS.Em, CHORDS.Em, CHORDS.C_em, CHORDS.B7, CHORDS.Em, CHORDS.Em, CHORDS.Am_em, CHORDS.B7],
    leadA: null,
    leadB: null,
    ostinatoPattern: [0, -1, 1, -1, 2, -1, 1, 0, -1, 1, 2, -1, 1, -1, 0, -1],
    drums: 'intro',
    warningBell: true,
  },
  {
    // Bars 8-15: Door Siege A
    startBar: 8,
    bars: 8,
    brightness: 0.96,
    chords: [CHORDS.Em, CHORDS.C_em, CHORDS.D_em, CHORDS.B7, CHORDS.Em, CHORDS.C_em, CHORDS.Am_em, CHORDS.B7],
    leadA: [64, null, 67, null, 71, null, 69, 67, 66, null, 67, null, 64, null, null, null],
    leadB: [71, null, 72, null, 74, null, 72, 71, 69, null, 67, 66, 63, null, null, null],
    ostinatoPattern: [0, 0, 1, 0, 2, 0, 1, 2, 0, 0, 1, 0, 2, 1, 0, 1],
    drums: 'drive',
    warningBell: true,
  },
  {
    // Bars 16-23: Turret Volley B
    startBar: 16,
    bars: 8,
    brightness: 1.04,
    chords: [CHORDS.Am_em, CHORDS.Em, CHORDS.C_em, CHORDS.B7, CHORDS.Am_em, CHORDS.Fsdim, CHORDS.B7, CHORDS.B7],
    leadA: [69, null, 72, null, 76, null, 74, 72, 71, null, 69, null, 67, null, 64, null],
    leadB: [72, 71, 69, null, 71, 69, 66, null, 67, 66, 63, null, 66, null, 71, null],
    ostinatoPattern: [0, 2, 1, 2, 0, 2, 1, 0, 3, 2, 1, 2, 0, 1, 2, 1],
    drums: 'drive',
    warningBell: false,
  },
  {
    // Bars 24-31: Phrygian Breaching Pressure C
    startBar: 24,
    bars: 8,
    brightness: 1.08,
    chords: [CHORDS.Em, CHORDS.F_em, CHORDS.Em, CHORDS.F_em, CHORDS.C_em, CHORDS.Am_em, CHORDS.B7, CHORDS.B7],
    leadA: [64, null, 65, null, 64, null, 67, 65, 64, null, 60, null, 59, null, null, null],
    leadB: [65, null, 69, null, 67, 65, 64, null, 63, null, 66, null, 71, null, 75, null],
    ostinatoPattern: [0, 0, 0, 1, 2, 0, 1, 0, 0, 2, 1, 0, 2, 1, 0, 2],
    drums: 'intense',
    warningBell: true,
  },
  {
    // Bars 32-39: Counterattack A'
    startBar: 32,
    bars: 8,
    brightness: 1.12,
    chords: [CHORDS.Em, CHORDS.G_em, CHORDS.C_em, CHORDS.B7, CHORDS.Em, CHORDS.D_em, CHORDS.C_em, CHORDS.B7],
    leadA: [76, null, 74, 72, 71, null, 67, null, 69, null, 71, 72, 71, null, 66, null],
    leadB: [76, null, 79, null, 78, 76, 74, null, 72, 71, 69, 67, 66, null, 71, null],
    ostinatoPattern: [0, 1, 2, 1, 3, 2, 1, 2, 0, 1, 2, 1, 3, 2, 1, 0],
    drums: 'intense',
    warningBell: false,
  },
  {
    // Bars 40-47: Door Creak Breakdown D (half-time tension)
    startBar: 40,
    bars: 8,
    brightness: 0.76,
    chords: [CHORDS.C_em, CHORDS.Am_em, CHORDS.B7, CHORDS.Em, CHORDS.C_em, CHORDS.Fsdim, CHORDS.B7, CHORDS.B7],
    leadA: [67, null, null, null, 69, null, null, null, 66, null, null, 63, 64, null, null, null],
    leadB: [72, null, null, null, 71, null, 69, null, 66, null, 67, null, 71, null, null, null],
    ostinatoPattern: [0, -1, -1, 1, 2, -1, -1, 1, 0, -1, 2, -1, 1, -1, 0, -1],
    drums: 'halftime',
    warningBell: true,
  },
  {
    // Bars 48-59: 12-Bar Hold The Line Climax E
    startBar: 48,
    bars: 12,
    brightness: 1.16,
    chords: [
      CHORDS.Em, CHORDS.C_em, CHORDS.Am_em, CHORDS.B7,
      CHORDS.Em, CHORDS.F_em, CHORDS.D_em, CHORDS.B7,
      CHORDS.C_em, CHORDS.Am_em, CHORDS.Fsdim, CHORDS.B7,
    ],
    leadA: [71, null, 76, null, 74, 72, 71, null, 72, null, 74, null, 76, null, 71, null],
    leadB: [79, null, 78, null, 76, 74, 72, null, 71, 69, 67, 66, 63, null, 71, null],
    ostinatoPattern: [0, 0, 1, 2, 3, 2, 1, 0, 0, 2, 1, 2, 3, 2, 1, 2],
    drums: 'intense',
    warningBell: true,
  },
];

// --- 4) BOSS ENRAGED (68 bars, C minor Gothic Baroque, 158 BPM = 103.3s) ---
interface BossSection {
  startBar: number;
  bars: number;
  brightness: number;
  chords: readonly ChordSpec[];
  stringLeadA: MotifPattern | null;
  stringLeadB: MotifPattern | null;
  organToccata: boolean;
  organSustained: boolean;
  taikoStyle: 'ominous' | 'driving' | 'war' | 'finale';
  doubleOctave: boolean;
}

const BOSS_SECTIONS: readonly BossSection[] = [
  {
    // Bars 0-7: Cathedral Awakening Intro
    startBar: 0,
    bars: 8,
    brightness: 0.78,
    chords: [CHORDS.Cm, CHORDS.Cm, CHORDS.Ab, CHORDS.Ab, CHORDS.Fm, CHORDS.Fm, CHORDS.G7, CHORDS.G7],
    stringLeadA: null,
    stringLeadB: null,
    organToccata: false,
    organSustained: true,
    taikoStyle: 'ominous',
    doubleOctave: false,
  },
  {
    // Bars 8-15: Enraged Onslaught A
    startBar: 8,
    bars: 8,
    brightness: 0.98,
    chords: [CHORDS.Cm, CHORDS.Bb_cm, CHORDS.Ab, CHORDS.G7, CHORDS.Cm, CHORDS.Fm, CHORDS.Ab, CHORDS.G7],
    stringLeadA: [72, null, null, 75, 74, null, 72, null, 70, null, 68, null, 67, null, null, null],
    stringLeadB: [72, null, 74, null, 75, null, 79, null, 77, null, 75, 74, 71, null, null, null],
    organToccata: false,
    organSustained: true,
    taikoStyle: 'driving',
    doubleOctave: false,
  },
  {
    // Bars 16-23: Gothic Toccata B (baroque pipe organ arpeggios!)
    startBar: 16,
    bars: 8,
    brightness: 1.06,
    chords: [CHORDS.Fm, CHORDS.Cm, CHORDS.Ab, CHORDS.G7, CHORDS.Fm, CHORDS.Ddim7, CHORDS.G7, CHORDS.G7],
    stringLeadA: [77, null, null, null, 75, null, 74, null, 72, null, null, null, 71, null, 74, null],
    stringLeadB: [77, null, 79, null, 80, null, 77, null, 74, null, 71, null, 67, null, null, null],
    organToccata: true,
    organSustained: true,
    taikoStyle: 'driving',
    doubleOctave: false,
  },
  {
    // Bars 24-31: Midnight Storm C (tragic heroic modulation to Eb major -> C minor)
    startBar: 24,
    bars: 8,
    brightness: 1.1,
    chords: [CHORDS.Eb, CHORDS.Bb_cm, CHORDS.Cm, CHORDS.G7, CHORDS.Ab, CHORDS.Fm, CHORDS.Ddim7, CHORDS.G7],
    stringLeadA: [75, null, 79, null, 77, null, 75, 74, 72, null, 74, null, 75, null, 71, null],
    stringLeadB: [80, null, 79, null, 77, null, 75, null, 74, null, 72, 71, 74, null, 79, null],
    organToccata: false,
    organSustained: true,
    taikoStyle: 'war',
    doubleOctave: true,
  },
  {
    // Bars 32-39: Blood Moon Breakdown D (heavy war taikos + cathedral organ hymn)
    startBar: 32,
    bars: 8,
    brightness: 0.82,
    chords: [CHORDS.Ab, CHORDS.G7, CHORDS.Cm, CHORDS.Ab, CHORDS.Fm, CHORDS.G7, CHORDS.Cm, CHORDS.G7],
    stringLeadA: [68, null, null, null, 67, null, null, null, 72, null, null, null, 75, null, null, null],
    stringLeadB: [77, null, null, null, 74, null, null, null, 72, null, 71, null, 67, null, null, null],
    organToccata: false,
    organSustained: true,
    taikoStyle: 'ominous',
    doubleOctave: false,
  },
  {
    // Bars 40-47: Final Stand A' (full octave strings + intense drums)
    startBar: 40,
    bars: 8,
    brightness: 1.14,
    chords: [CHORDS.Cm, CHORDS.Bb_cm, CHORDS.Ab, CHORDS.G7, CHORDS.Cm, CHORDS.Fm, CHORDS.Ddim7, CHORDS.G7],
    stringLeadA: [72, null, 75, null, 79, null, 77, 75, 74, null, 72, null, 71, null, 74, null],
    stringLeadB: [75, null, 77, null, 79, null, 80, null, 79, 77, 75, 74, 71, null, 79, null],
    organToccata: true,
    organSustained: true,
    taikoStyle: 'war',
    doubleOctave: true,
  },
  {
    // Bars 48-59: 12-Bar Cataclysm Finale E
    startBar: 48,
    bars: 12,
    brightness: 1.2,
    chords: [
      CHORDS.Cm, CHORDS.Ab, CHORDS.Bb_cm, CHORDS.G7,
      CHORDS.Fm, CHORDS.Ab, CHORDS.Ddim7, CHORDS.G7,
      CHORDS.Cm, CHORDS.Ab, CHORDS.Fm, CHORDS.G7,
    ],
    stringLeadA: [79, null, 80, null, 82, null, 80, 79, 77, null, 75, null, 74, null, 79, null],
    stringLeadB: [84, null, 83, null, 80, null, 79, null, 77, 75, 74, 72, 71, null, 74, null],
    organToccata: true,
    organSustained: true,
    taikoStyle: 'finale',
    doubleOctave: true,
  },
  {
    // Bars 60-67: Dark Omen Turnaround
    startBar: 60,
    bars: 8,
    brightness: 0.88,
    chords: [CHORDS.Cm, CHORDS.Bb_cm, CHORDS.Ab, CHORDS.G7, CHORDS.Fm, CHORDS.Ddim7, CHORDS.G7, CHORDS.G7],
    stringLeadA: [72, null, null, null, 70, null, null, null, 68, null, null, null, 67, null, null, null],
    stringLeadB: [65, null, 68, null, 71, null, 74, null, 71, null, 67, null, 62, null, null, null],
    organToccata: false,
    organSustained: true,
    taikoStyle: 'ominous',
    doubleOctave: false,
  },
];

// ============================================================================
// Helper Utilities
// ============================================================================

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function findSection<T extends { startBar: number; bars: number }>(
  sections: readonly T[],
  bar: number
): T {
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    if (bar >= s.startBar && bar < s.startBar + s.bars) return s;
  }
  return sections[0];
}

interface AmbientWindRig {
  source: AudioBufferSourceNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

interface BgmDeck {
  gain: GainNode;
  filter: BiquadFilterNode;
  echoSend: GainNode;
  mood: LyingFlatBgmMood | null;
  step: number;
  nextNoteTime: number;
  timer: number | null;
  fadeOutTimer: number | null;
  lastSectionStart: number;
  windRig: AmbientWindRig | null;
}

const AUDIO_PREFS_KEY = 'dongdong_audio_prefs_v1';
const SUB_BGM_PREFS_EVENT = 'dongdong:sub-bgm-prefs';
const RELOAD_AUDIO_PREFS_EVENT = 'furrytown:reload-audio-prefs';
const STORAGE_MUTE_KEY = 'lying_flat_bgm_muted';
const STORAGE_VOL_KEY = 'lying_flat_bgm_volume';

// ============================================================================
// Main Engine Class
// ============================================================================

class LyingFlatBgmEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private bgmMasterGain: GainNode | null = null;
  private sfxMasterGain: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFilter: BiquadFilterNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private decks: [BgmDeck, BgmDeck] | null = null;
  private activeDeckIdx: 0 | 1 = 0;

  private currentMood: LyingFlatBgmMood = 'countdown';
  private desiredMood: LyingFlatBgmMood | null = null;
  private muted = false;
  private externalMuted = false;
  private volume = 0.42;
  private isRunning = false;
  private syncingPrefs = false;
  private hiddenSuspendedCtx = false;
  private activeSfxVoices = 0;
  private readonly maxSfxVoices = 16;
  private suspendTimer: number | null = null;
  private sfxReleaseTimers = new Set<number>();
  private sfxVolumeListenerCleanup: (() => void) | null = null;
  private reloadAudioPrefsCleanup: (() => void) | null = null;
  private visibilityCleanup: (() => void) | null = null;
  private gestureUnlockCleanup: (() => void) | null = null;
  private listeners = new Set<(status: LyingFlatBgmStatus) => void>();

  // SFX Rate-Limit Timestamps (ms)
  private lastCoinTickMs = 0;
  private lastDoorUpgradeMs = 0;
  private lastBuildMs = 0;
  private lastTurretGlobalMs = 0;
  private lastTurretByKindMs: Record<TurretShotKind, number> = {
    basic: 0,
    laser: 0,
    ice: 0,
    lightning: 0,
    spell: 0,
  };
  private lastDoorScratchMs = 0;
  private lastGhostRoarMs = 0;
  private lastAlarmMs = 0;
  private lastVictoryMs = 0;
  private lastDefeatMs = 0;
  private studioPlayer = new StudioAudioPlayer();
  private studioPlayerDisposed = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.loadPersistence();
      this.bindSfxVolumeListener();
      this.bindReloadAudioPrefsSync();
      this.bindVisibilityListener();
    }
    this.studioPlayer.setVolume(this.volume);
    this.studioPlayer.setMuted(this.muted);
  }

  private ensureActiveResources(): void {
    if (typeof window !== 'undefined') {
      if (!this.sfxVolumeListenerCleanup) {
        this.bindSfxVolumeListener();
      }
      if (!this.reloadAudioPrefsCleanup) {
        this.bindReloadAudioPrefsSync();
      }
      if (!this.visibilityCleanup) {
        this.bindVisibilityListener();
      }
    }
    if (this.studioPlayerDisposed) {
      this.studioPlayer = new StudioAudioPlayer();
      this.studioPlayerDisposed = false;
      this.studioPlayer.setVolume(this.volume);
      this.studioPlayer.setMuted(this.isEffectivelyMuted());
    }
  }

  private loadPersistence(): void {
    this.muted = false;
    this.volume = 0.42;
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
            if (
              typeof prefs.bgmVolume === 'number' &&
              Number.isFinite(prefs.bgmVolume) &&
              prefs.bgmVolume >= 0 &&
              prefs.bgmVolume <= 1
            ) {
              this.volume = prefs.bgmVolume;
              loadedVolume = true;
            }
          }
        } catch {
          // Ignore malformed global audio prefs so legacy fallback keys still load
        }
      }
      if (!loadedMuted) {
        const savedMute = window.localStorage.getItem(STORAGE_MUTE_KEY);
        if (savedMute === '1') this.muted = true;
      }
      if (!loadedVolume) {
        const rawVol = window.localStorage.getItem(STORAGE_VOL_KEY);
        if (rawVol !== null && rawVol.trim() !== '') {
          const savedVol = Number(rawVol);
          if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) {
            this.volume = savedVol;
          }
        }
      }
    } catch {
      // Ignore restricted storage environments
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
    this.ensureActiveResources();
    const effectiveMuted = this.isEffectivelyMuted();
    try {
      this.studioPlayer.setVolume(this.volume);
      this.studioPlayer.setMuted(effectiveMuted);
    } catch {
      // Guard HTML5 audio errors
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      const now = this.ctx.currentTime;
      if (this.bgmMasterGain) {
        this.rampParamSmooth(this.bgmMasterGain.gain, now, effectiveMuted ? 0 : this.volume, 0.14);
      }
      if (this.sfxMasterGain) {
        this.rampParamSmooth(this.sfxMasterGain.gain, now, this.computeSfxGain(), 0.04);
      }
    }
    this.emit();
  }

  private isResumableContext(ctx: AudioContext): boolean {
    const state = ctx.state as string;
    return state === 'suspended' || state === 'interrupted';
  }

  private clearGestureUnlock(): void {
    if (this.gestureUnlockCleanup) {
      this.gestureUnlockCleanup();
      this.gestureUnlockCleanup = null;
    }
  }

  private bindGestureUnlock(): void {
    if (typeof window === 'undefined' || this.gestureUnlockCleanup) return;
    const onGesture = (event?: Event) => {
      if (
        typeof Element !== 'undefined' &&
        event?.target instanceof Element &&
        event.target.closest('[data-bgm-mute-toggle]')
      ) {
        return;
      }
      this.clearGestureUnlock();
      if (!this.ctx || !this.isResumableContext(this.ctx)) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      let sfxAudible = false;
      try {
        sfxAudible = soundEngine.getEffectiveSfxVolume() > 0.001;
      } catch {
        sfxAudible = false;
      }
      if (!sfxAudible && !(this.isRunning && !this.isEffectivelyMuted())) return;
      this.hiddenSuspendedCtx = false;
      try {
        this.ctx.resume().catch(() => {});
      } catch {
        // Ignore resume errors
      }
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
    window.addEventListener('mousedown', onGesture, { capture: true, passive: true });
    this.gestureUnlockCleanup = () => {
      window.removeEventListener('pointerdown', onGesture, { capture: true });
      window.removeEventListener('keydown', onGesture, { capture: true });
      window.removeEventListener('touchstart', onGesture, { capture: true });
      window.removeEventListener('mousedown', onGesture, { capture: true });
    };
  }

  private bindSfxVolumeListener(): void {
    if (typeof window === 'undefined' || this.sfxVolumeListenerCleanup) return;
    const onSfxVolumeChanged = () => {
      if (this.ctx && this.sfxMasterGain && this.ctx.state !== 'closed') {
        const now = this.ctx.currentTime;
        this.rampParamSmooth(this.sfxMasterGain.gain, now, this.computeSfxGain(), 0.04);
      }
      let sfxAudible = false;
      try {
        sfxAudible = soundEngine.getEffectiveSfxVolume() > 0.001;
      } catch {
        sfxAudible = false;
      }
      if (
        sfxAudible &&
        !(typeof document !== 'undefined' && document.hidden) &&
        this.ctx &&
        this.isResumableContext(this.ctx)
      ) {
        this.hiddenSuspendedCtx = false;
        try {
          this.ctx.resume().catch(() => {});
        } catch {
          // Ignore resume errors
        }
      }
    };
    window.addEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
    this.sfxVolumeListenerCleanup = () => {
      window.removeEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
    };
  }

  private bindVisibilityListener(): void {
    if (typeof document === 'undefined' || this.visibilityCleanup) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (this.ctx && this.ctx.state === 'running') {
          const ctx = this.ctx;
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
                    this.isResumableContext(ctx)
                  ) {
                    this.hiddenSuspendedCtx = false;
                    let sfxAudible = false;
                    try {
                      sfxAudible = soundEngine.getEffectiveSfxVolume() > 0.001;
                    } catch {
                      sfxAudible = false;
                    }
                    if (sfxAudible) {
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
        return;
      }
      let sfxAudible = false;
      try {
        sfxAudible = soundEngine.getEffectiveSfxVolume() > 0.001;
      } catch {
        sfxAudible = false;
      }
      if (
        this.ctx &&
        this.isResumableContext(this.ctx) &&
        this.hiddenSuspendedCtx &&
        sfxAudible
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
        new CustomEvent<{ source: 'lyingFlat'; muted?: boolean; volume?: number }>(
          SUB_BGM_PREFS_EVENT,
          {
            detail: {
              source: 'lyingFlat',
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

  // --------------------------------------------------------------------------
  // Subscription & Status
  // --------------------------------------------------------------------------

  public getStatus(): LyingFlatBgmStatus {
    const meta = MOOD_META[this.currentMood];
    return {
      mood: this.currentMood,
      title: meta.title,
      moodLabel: meta.moodLabel,
      muted: this.muted,
      externalMuted: this.externalMuted,
      volume: this.volume,
      playing: this.isRunning && !this.isEffectivelyMuted() && this.volume > 0.001,
    };
  }

  public subscribe(cb: (status: LyingFlatBgmStatus) => void): () => void {
    this.ensureActiveResources();
    this.listeners.add(cb);
    try {
      cb(this.getStatus());
    } catch {
      // Guard subscriber callback errors
    }
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(): void {
    const snapshot = this.getStatus();
    for (const cb of Array.from(this.listeners)) {
      try {
        cb(snapshot);
      } catch {
        // Guard subscriber callback errors
      }
    }
  }

  // --------------------------------------------------------------------------
  // Audio Graph Initialization & Unlocking
  // --------------------------------------------------------------------------

  private ensureAudio(): boolean {
    if (typeof window === 'undefined') return false;
    this.ensureActiveResources();
    if (this.ctx && this.ctx.state === 'closed') {
      this.clearSfxReleaseTimers();
      this.activeSfxVoices = 0;
      this.ctx = null;
      this.compressor = null;
      this.bgmMasterGain = null;
      this.sfxMasterGain = null;
      this.echoDelay = null;
      this.echoFilter = null;
      this.echoFeedback = null;
      this.echoWet = null;
      this.decks = null;
      this.whiteNoiseBuffer = null;
      this.pinkNoiseBuffer = null;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      let createdCtx: AudioContext | null = null;
      try {
        const ctx = new AudioCtx();
        createdCtx = ctx;

        // Master studio dynamics compressor — keeps SFX lush & non-clipping
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 20;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.006;
        compressor.release.value = 0.16;

        const sfxMasterGain = ctx.createGain();
        sfxMasterGain.gain.value = this.computeSfxGain();

        // Warm Hall / Dormitory Echo Bus (for SFX tails)
        const echoDelay = ctx.createDelay(1.0);
        echoDelay.delayTime.value = 0.34;

        const echoFilter = ctx.createBiquadFilter();
        echoFilter.type = 'lowpass';
        echoFilter.frequency.value = 1950;
        echoFilter.Q.value = 0.6;

        const echoFeedback = ctx.createGain();
        echoFeedback.gain.value = 0.28;

        const echoWet = ctx.createGain();
        echoWet.gain.value = 0.28;

        echoDelay.connect(echoFilter);
        echoFilter.connect(echoFeedback);
        echoFeedback.connect(echoDelay);
        echoFilter.connect(echoWet);
        echoWet.connect(sfxMasterGain);

        sfxMasterGain.connect(compressor);
        compressor.connect(ctx.destination);

        // 2-second White Noise buffer for snares, hi-hats, claws, & percussive clicks
        const sr = ctx.sampleRate;
        const whiteLen = sr * 2;
        const whiteBuf = ctx.createBuffer(1, whiteLen, sr);
        const whiteData = whiteBuf.getChannelData(0);
        for (let i = 0; i < whiteLen; i++) {
          whiteData[i] = Math.random() * 2 - 1;
        }

        // 4-second Pink-ish Noise buffer for silky midnight dorm wind & airy frost
        const pinkLen = sr * 4;
        const pinkBuf = ctx.createBuffer(1, pinkLen, sr);
        const pinkData = pinkBuf.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < pinkLen; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          pinkData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
          b6 = white * 0.115926;
        }

        this.ctx = ctx;
        this.compressor = compressor;
        this.bgmMasterGain = null;
        this.sfxMasterGain = sfxMasterGain;
        this.echoDelay = echoDelay;
        this.echoFilter = echoFilter;
        this.echoFeedback = echoFeedback;
        this.echoWet = echoWet;
        this.decks = null;
        this.whiteNoiseBuffer = whiteBuf;
        this.pinkNoiseBuffer = pinkBuf;
      } catch {
        if (createdCtx) {
          try {
            void createdCtx.close().catch(() => {});
          } catch {
            // Ignore close errors
          }
        }
        this.ctx = null;
        this.compressor = null;
        this.bgmMasterGain = null;
        this.sfxMasterGain = null;
        this.echoDelay = null;
        this.echoFilter = null;
        this.echoFeedback = null;
        this.echoWet = null;
        this.decks = null;
        this.whiteNoiseBuffer = null;
        this.pinkNoiseBuffer = null;
        return false;
      }
    }

    let sfxAudible = false;
    try {
      sfxAudible = soundEngine.getEffectiveSfxVolume() > 0.001;
    } catch {
      sfxAudible = false;
    }
    if (
      sfxAudible &&
      !(typeof document !== 'undefined' && document.hidden) &&
      this.isResumableContext(this.ctx)
    ) {
      const ctx = this.ctx;
      try {
        const res = ctx.resume();
        if (res && typeof res.then === 'function') {
          res
            .then(() => {
              if (this.ctx === ctx && ctx.state === 'running') {
                this.clearGestureUnlock();
              }
            })
            .catch(() => {});
        }
      } catch {
        // Ignore resume errors
      }
    }

    if (this.ctx.state === 'running') {
      this.clearGestureUnlock();
    } else {
      this.bindGestureUnlock();
    }

    return true;
  }

  private computeSfxGain(): number {
    const sfxVol = soundEngine.getEffectiveSfxVolume();
    if (!Number.isFinite(sfxVol) || sfxVol <= 0.001) return 0;
    return Math.min(0.85, Math.max(0.08, sfxVol * 0.85));
  }

  private cancelSuspendTimer(): void {
    if (this.suspendTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
  }

  private isSfxAudible(): boolean {
    try {
      return soundEngine.getEffectiveSfxVolume() > 0.001;
    } catch {
      return false;
    }
  }

  private scheduleIdleSuspend(delayMs: number): void {
    this.cancelSuspendTimer();
    if (typeof window === 'undefined' || !this.ctx || this.ctx.state !== 'running') return;
    this.suspendTimer = window.setTimeout(() => {
      this.suspendTimer = null;
      if (
        (!this.isRunning || !this.isSfxAudible()) &&
        this.activeSfxVoices === 0 &&
        this.ctx &&
        this.ctx.state === 'running'
      ) {
        const ctx = this.ctx;
        try {
          const res = ctx.suspend();
          if (res && typeof res.then === 'function') {
            res
              .then(() => {
                const sfxAudible = this.isSfxAudible();
                if (
                  this.ctx === ctx &&
                  this.isResumableContext(ctx) &&
                  sfxAudible &&
                  ((this.isRunning && !this.isEffectivelyMuted()) || this.activeSfxVoices > 0) &&
                  !(typeof document !== 'undefined' && document.hidden)
                ) {
                  try {
                    ctx.resume().catch(() => {});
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
    }, delayMs);
  }

  public unlock(): void {
    this.cancelSuspendTimer();
    this.ensureActiveResources();
    this.studioPlayer.unlock();
    let sfxAudible = false;
    try {
      sfxAudible = soundEngine.getEffectiveSfxVolume() > 0.001;
    } catch {
      sfxAudible = false;
    }
    if (sfxAudible && this.ensureAudio()) {
      if (
        (typeof document === 'undefined' || !document.hidden) &&
        this.ctx &&
        this.isResumableContext(this.ctx)
      ) {
        this.ctx.resume().catch(() => {});
      }
    }
    if (this.desiredMood && (!this.isRunning || this.currentMood !== this.desiredMood)) {
      this.setMood(this.desiredMood, 0.7);
    }
  }

  // --------------------------------------------------------------------------
  // Volume & Mute Controls
  // --------------------------------------------------------------------------

  private rampParamSmooth(param: AudioParam, now: number, target: number, durationSec: number): void {
    try {
      const safeDur = Math.max(0.02, durationSec);
      if (typeof param.cancelAndHoldAtTime === 'function') {
        try {
          param.cancelAndHoldAtTime(now);
        } catch {
          param.cancelScheduledValues(now);
          param.setValueAtTime(param.value, now);
        }
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
      }
      param.linearRampToValueAtTime(target, now + safeDur);
    } catch {
      // Ignore closed/locked AudioParam errors
    }
  }

  public setExternalMuted(muted: boolean): void {
    const next = Boolean(muted);
    if (this.externalMuted === next) return;
    this.externalMuted = next;
    const effectiveMuted = this.isEffectivelyMuted();
    try {
      this.studioPlayer.setMuted(effectiveMuted);
    } catch {
      // Guard HTML5 audio errors
    }
    if (this.ctx && this.bgmMasterGain && this.ctx.state !== 'closed') {
      const now = this.ctx.currentTime;
      this.rampParamSmooth(this.bgmMasterGain.gain, now, effectiveMuted ? 0 : this.volume, 0.14);
    }
    if (!effectiveMuted && this.desiredMood && !this.isRunning) {
      this.setMood(this.desiredMood, 0.7);
    }
    this.emit();
  }

  public setMuted(mute: boolean, fromSync = false): void {
    this.muted = Boolean(mute);
    const effectiveMuted = this.isEffectivelyMuted();
    this.studioPlayer.setMuted(effectiveMuted);
    try {
      window.localStorage.setItem(STORAGE_MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    if (this.ctx && this.bgmMasterGain && this.ctx.state !== 'closed') {
      const now = this.ctx.currentTime;
      this.rampParamSmooth(this.bgmMasterGain.gain, now, effectiveMuted ? 0 : this.volume, 0.14);
    }
    if (!effectiveMuted && this.desiredMood && !this.isRunning) {
      this.setMood(this.desiredMood, 0.7);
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

  public setVolume(v: number, fromSync = false): void {
    if (!Number.isFinite(v)) return;
    this.volume = Math.max(0, Math.min(1, v));
    this.studioPlayer.setVolume(this.volume);
    try {
      window.localStorage.setItem(STORAGE_VOL_KEY, String(this.volume));
    } catch {
      // ignore
    }
    if (this.ctx && this.bgmMasterGain && this.ctx.state !== 'closed' && !this.isEffectivelyMuted()) {
      const now = this.ctx.currentTime;
      this.rampParamSmooth(this.bgmMasterGain.gain, now, this.volume, 0.08);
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

  // --------------------------------------------------------------------------
  // Ambient Midnight Wind Management (Dorm Mood)
  // --------------------------------------------------------------------------

  private startWindOnDeck(deck: BgmDeck, now: number): void {
    this.stopWindOnDeck(deck);
    if (!this.ctx || !this.pinkNoiseBuffer) return;

    const source = this.ctx.createBufferSource();
    source.buffer = this.pinkNoiseBuffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(440, now);
    filter.Q.setValueAtTime(2.6, now);

    // Slow gentle midnight draft sweep (~0.11 Hz = ~9s breathing cycle)
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.11, now);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(165, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 1.2);

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(deck.gain);

    source.start(now);
    lfo.start(now);

    deck.windRig = { source, lfo, lfoGain, filter, gain };
  }

  private stopWindOnDeck(deck: BgmDeck): void {
    const rig = deck.windRig;
    if (!rig) return;
    deck.windRig = null;
    try {
      rig.source.stop();
    } catch {
      // already stopped
    }
    try {
      rig.lfo.stop();
    } catch {
      // already stopped
    }
    try {
      rig.source.disconnect();
      rig.lfo.disconnect();
      rig.lfoGain.disconnect();
      rig.filter.disconnect();
      rig.gain.disconnect();
    } catch {
      // ignore
    }
  }

  private clearDeckTimers(deck: BgmDeck): void {
    if (deck.timer !== null) {
      window.clearInterval(deck.timer);
      deck.timer = null;
    }
    if (deck.fadeOutTimer !== null) {
      window.clearTimeout(deck.fadeOutTimer);
      deck.fadeOutTimer = null;
    }
  }

  // --------------------------------------------------------------------------
  // Seamless 0.7s Crossfading Mood Switcher & Stop
  // --------------------------------------------------------------------------

  public setMood(mood: LyingFlatBgmMood, crossfadeSec = 0.7): void {
    this.cancelSuspendTimer();
    this.ensureActiveResources();
    try {
      soundEngine.stopBgm();
    } catch {
      // Guard legacy BGM stop errors
    }
    this.desiredMood = mood;

    if (this.isRunning && this.currentMood === mood) {
      return;
    }

    this.currentMood = mood;
    this.isRunning = true;
    const safeCrossfade = Number.isFinite(crossfadeSec) ? Math.max(0.15, Math.min(30, crossfadeSec)) : 0.7;
    this.studioPlayer.setVolume(this.volume);
    this.studioPlayer.setMuted(this.isEffectivelyMuted());
    this.studioPlayer.play(DORM_STUDIO_TRACKS[mood], safeCrossfade);
    this.emit();
  }

  public stop(fadeOutSec = 0.5): void {
    this.isRunning = false;
    this.desiredMood = null;
    const safeFade = Number.isFinite(fadeOutSec) ? Math.max(0.05, Math.min(30, fadeOutSec)) : 0.5;
    this.studioPlayer.stop(safeFade);

    if (this.ctx && this.decks) {
      const now = this.ctx.currentTime;
      for (const deck of this.decks) {
        this.clearDeckTimers(deck);
        this.stopWindOnDeck(deck);
        deck.mood = null;
        this.rampParamSmooth(deck.gain.gain, now, 0, safeFade);
      }
    }
    this.hiddenSuspendedCtx = false;
    this.scheduleIdleSuspend(Math.round(safeFade * 1000 + 250));

    this.emit();
  }

  /** Releases studio player, DOM listeners, timers, wind rigs, and closes the AudioContext. */
  public dispose(): void {
    this.cancelSuspendTimer();
    this.clearSfxReleaseTimers();
    this.activeSfxVoices = 0;
    this.isRunning = false;
    this.desiredMood = null;
    this.hiddenSuspendedCtx = false;
    this.clearGestureUnlock();
    this.studioPlayer.dispose();
    this.studioPlayerDisposed = true;

    if (this.sfxVolumeListenerCleanup) {
      this.sfxVolumeListenerCleanup();
      this.sfxVolumeListenerCleanup = null;
    }
    if (this.reloadAudioPrefsCleanup) {
      this.reloadAudioPrefsCleanup();
      this.reloadAudioPrefsCleanup = null;
    }
    if (this.visibilityCleanup) {
      this.visibilityCleanup();
      this.visibilityCleanup = null;
    }

    if (this.decks) {
      for (const deck of this.decks) {
        this.clearDeckTimers(deck);
        this.stopWindOnDeck(deck);
        deck.mood = null;
      }
    }

    this.listeners.clear();

    const ctxToClose = this.ctx;
    this.ctx = null;
    this.compressor = null;
    this.bgmMasterGain = null;
    this.sfxMasterGain = null;
    this.echoDelay = null;
    this.echoFilter = null;
    this.echoFeedback = null;
    this.echoWet = null;
    this.decks = null;
    this.whiteNoiseBuffer = null;
    this.pinkNoiseBuffer = null;

    if (ctxToClose && ctxToClose.state !== 'closed') {
      try {
        void ctxToClose.close().catch(() => {});
      } catch {
        // Ignore teardown errors
      }
    }
  }

  // --------------------------------------------------------------------------
  // Per-Mood Musical Arrangement Schedulers
  // --------------------------------------------------------------------------

  private scheduleStep(deck: BgmDeck, mood: LyingFlatBgmMood, step: number, time: number): void {
    const bar = Math.floor(step / 16);
    const beatStep = step % 16;
    const stepDur = 60 / MOOD_META[mood].bpm / 4;

    switch (mood) {
      case 'countdown':
        this.scheduleCountdownStep(deck, bar, beatStep, stepDur, time);
        break;
      case 'dorm':
        this.scheduleDormStep(deck, bar, beatStep, stepDur, time);
        break;
      case 'underAttack':
        this.scheduleUnderAttackStep(deck, bar, beatStep, stepDur, time);
        break;
      case 'bossEnraged':
        this.scheduleBossEnragedStep(deck, bar, beatStep, stepDur, time);
        break;
    }
  }

  private updateDeckBrightness(deck: BgmDeck, sectionStart: number, cutoff: number, time: number): void {
    if (deck.lastSectionStart !== sectionStart) {
      deck.lastSectionStart = sectionStart;
      deck.filter.frequency.setTargetAtTime(
        Math.max(1200, Math.min(5800, cutoff)),
        time,
        0.35
      );
    }
  }

  // 1) Countdown: 倒计时抢房 · 30秒心跳冲刺 (~128 BPM)
  private scheduleCountdownStep(
    deck: BgmDeck,
    bar: number,
    s: number,
    stepDur: number,
    time: number
  ): void {
    const sec = findSection(COUNTDOWN_SECTIONS, bar);
    const localBar = bar - sec.startBar;
    const chord = sec.chords[localBar % sec.chords.length];
    const dest = deck.filter;
    this.updateDeckBrightness(deck, sec.startBar, MOOD_META.countdown.filterCutoff * sec.brightness, time);

    // 1. Ticking Clock Percussion
    if (sec.doubleClock) {
      const accent = s % 4 === 0 ? 1.0 : s % 2 === 0 ? 0.65 : 0.4;
      this.synthClockTick(dest, time, s % 2 === 0, accent * 0.14);
    } else if (s % 2 === 0) {
      const accent = s === 0 ? 1.0 : s % 4 === 0 ? 0.78 : 0.5;
      this.synthClockTick(dest, time, s % 4 === 0, accent * 0.13);
    }

    // 2. Heartbeat sub-pulse ("lub-dub") on beat 1 and 1-and-half / beat 3
    if (sec.heartbeat) {
      if (s === 0) this.synthHeartbeat(dest, time, 0.24);
      if (s === 3) this.synthHeartbeat(dest, time, 0.16);
      if (s === 8) this.synthHeartbeat(dest, time, 0.2);
      if (s === 11 && sec.doubleClock) this.synthHeartbeat(dest, time, 0.14);
    }

    // 3. Light Rim / Hi-hat groove in energetic sections
    if (sec.rimGroove) {
      if (s === 4 || s === 12) this.synthSnare(dest, time, 0.09, true);
      if (s === 2 || s === 6 || s === 10 || s === 14) this.synthHiHat(dest, time, 0.045, false);
      if (localBar === sec.bars - 1 && (s === 13 || s === 14 || s === 15)) {
        this.synthSnare(dest, time, 0.06 + (s - 12) * 0.02, true);
      }
    }

    // 4. Muted Bass Pulse (syncopated urgent 8ths)
    const bassHit = s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || s === 14;
    if (bassHit) {
      const bassNote = s === 10 ? chord.bass + 7 : s === 14 ? chord.bass + 5 : chord.bass;
      const accent = s === 0 || s === 8 ? 0.23 : 0.15;
      this.synthMutedBass(dest, time, bassNote, stepDur * 1.9, accent);
    }

    // 5. Urgent Staccato Pizzicato Strings
    const pizzLine = localBar % 2 === 0 ? sec.pizzA : sec.pizzB;
    const pizzMidi = pizzLine[s];
    if (pizzMidi !== null) {
      this.synthPizzicato(dest, time, pizzMidi, stepDur * 1.4, 0.19);
      if (sec.octaveLift > 0 && (s === 0 || s === 4 || s === 8 || s === 12)) {
        this.synthPizzicato(dest, time, pizzMidi + sec.octaveLift, stepDur * 1.1, 0.07);
      }
    }

    // Subtle harmonic pizzicato accompaniment on offbeats
    if (s === 4 || s === 12) {
      const idx = (localBar + (s === 12 ? 1 : 0)) % chord.notes.length;
      this.synthPizzicato(dest, time, chord.notes[idx] - 12, stepDur * 1.3, 0.085);
    }

    // 6. Playful Marimba Counter-Motif
    if (sec.marimba) {
      const mNote = sec.marimba[s];
      if (mNote !== null) {
        this.synthMarimba(dest, time, mNote, stepDur * 1.6, 0.085);
      }
    }

    // 7. Warm Legato Viola Pad in deeper sections
    if (sec.violaSustain && s === 0) {
      this.synthLegatoCello(dest, time, chord.notes[1] - 12, stepDur * 15.2, 0.075);
    }
  }

  // 2) Dorm: 午夜躺平 · 暖被窝八音盒 (~86 BPM)
  private scheduleDormStep(
    deck: BgmDeck,
    bar: number,
    s: number,
    stepDur: number,
    time: number
  ): void {
    const sec = findSection(DORM_SECTIONS, bar);
    const localBar = bar - sec.startBar;
    const chord = sec.chords[localBar % sec.chords.length];
    const dest = deck.filter;
    this.updateDeckBrightness(deck, sec.startBar, MOOD_META.dorm.filterCutoff * sec.brightness, time);

    // 1. Cozy-Eerie Celesta / Music Box Lullaby
    const pattern = sec.celestaBars[localBar % sec.celestaBars.length];
    const rawNote = pattern[s];
    if (rawNote !== null) {
      const note = rawNote + sec.celestaOctave;
      const vel = s === 0 || s === 8 ? 0.175 : 0.14;
      this.synthCelesta(dest, time, note, stepDur * 6.5, vel);
      // Delicate high octave music-box sparkle on second 4-bar phrase answer
      if (localBar >= 4 && s === 0 && note <= 81) {
        this.synthCelesta(dest, time + 0.025, note + 12, stepDur * 5.0, 0.055);
      }
    }

    // 2. Warm Legato Cello Harmonies (baritone bass + lyrical counter-line)
    if (s === 0) {
      this.synthLegatoCello(dest, time, chord.bass, stepDur * 15.6, 0.16);
      // Warm fifth/third harmony voice
      const upperCello = sec.celloCounter[(localBar % 4) * 2];
      if (upperCello !== null) {
        this.synthLegatoCello(dest, time, upperCello, stepDur * 7.8, 0.1);
      }
    } else if (s === 8) {
      const secondCello = sec.celloCounter[(localBar % 4) * 2 + 1];
      if (secondCello !== null) {
        this.synthLegatoCello(dest, time, secondCello, stepDur * 7.8, 0.095);
      }
    }

    // 3. Intimate Felt Piano Soft Chords
    if (sec.feltPiano && s === 0) {
      this.synthFeltPiano(dest, time, chord.notes, stepDur * 14.5, 0.075);
    }

    // 4. Delicate Shimmering Harp Arpeggios in Moonlit/Reprise sections
    if (sec.harpArp && (s === 2 || s === 6 || s === 10 || s === 14)) {
      const arpOrder = [0, 1, 2, 1];
      const idx = arpOrder[Math.floor(s / 4) % arpOrder.length] % chord.notes.length;
      const harpNote = chord.notes[idx] + (s === 10 ? 12 : 0);
      this.synthHarpPluck(dest, time, harpNote, stepDur * 4.5, 0.065);
    }

    // 5. Soft Distant Midnight Clock Tock (once every 2 bars on beat 3 for cozy-eerie charm)
    if (localBar % 2 === 1 && s === 8) {
      this.synthClockTick(dest, time, false, 0.032);
    }
  }

  // 3) Under Attack: 猛鬼挠门 · 危机守防 (~142 BPM)
  private scheduleUnderAttackStep(
    deck: BgmDeck,
    bar: number,
    s: number,
    stepDur: number,
    time: number
  ): void {
    const sec = findSection(UNDER_ATTACK_SECTIONS, bar);
    const localBar = bar - sec.startBar;
    const chord = sec.chords[localBar % sec.chords.length];
    const dest = deck.filter;
    this.updateDeckBrightness(deck, sec.startBar, MOOD_META.underAttack.filterCutoff * sec.brightness, time);

    // 1. Driving Snare, Kick & Hi-Hat
    const isTurnaroundBar = localBar === sec.bars - 1;
    if (sec.drums === 'intro') {
      if (s === 0 || s === 10) this.synthKick(dest, time, 0.24, false);
      if (s % 2 === 0) this.synthHiHat(dest, time, s % 4 === 2 ? 0.065 : 0.04, false);
      if (s === 12) this.synthSnare(dest, time, 0.1, true);
    } else if (sec.drums === 'drive') {
      if (s === 0 || s === 6 || s === 10) this.synthKick(dest, time, 0.28, false);
      if (s === 4 || s === 12) this.synthSnare(dest, time, 0.19, false);
      if (s === 15) this.synthSnare(dest, time, 0.08, true);
      if (s % 2 === 0) this.synthHiHat(dest, time, s === 14 ? 0.08 : 0.055, s === 14);
    } else if (sec.drums === 'intense') {
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 11) this.synthKick(dest, time, 0.3, true);
      if (s === 4 || s === 12) this.synthSnare(dest, time, 0.21, false);
      if (s === 7 || s === 15) this.synthSnare(dest, time, 0.09, true);
      this.synthHiHat(dest, time, s % 2 === 0 ? 0.058 : 0.032, s === 14);
    } else {
      // halftime breakdown
      if (s === 0 || s === 10) this.synthKick(dest, time, 0.3, true);
      if (s === 8) this.synthSnare(dest, time, 0.22, false);
      if (s % 4 === 2) this.synthHiHat(dest, time, 0.06, false);
    }

    if (isTurnaroundBar && s >= 12) {
      this.synthSnare(dest, time, 0.12 + (s - 12) * 0.03, false);
    }
    if (localBar === 0 && s === 0 && sec.startBar > 0) {
      this.synthCymbalSwell(dest, time, 0.11);
    }

    // 2. Urgent Syncopated Bass
    const bassGroove = s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || s === 14;
    if (bassGroove) {
      const octJump = s === 6 || s === 14 ? 12 : 0;
      const vel = s === 0 || s === 8 ? 0.24 : 0.17;
      this.synthSyncopatedBass(dest, time, chord.bass + octJump, stepDur * 1.75, vel);
    }

    // 3. Tense Minor-Key String Ostinato
    const ostIdx = sec.ostinatoPattern[s];
    if (ostIdx >= 0) {
      const note =
        ostIdx === 3
          ? chord.notes[0] + 12
          : chord.notes[ostIdx % chord.notes.length];
      const accent = s % 4 === 0 ? 0.12 : 0.085;
      this.synthStringOstinato(dest, time, note, stepDur * 1.15, accent);
    }

    // 4. Urgent Upper String Lead Theme
    const leadLine = localBar % 2 === 0 ? sec.leadA : sec.leadB;
    if (leadLine) {
      const leadMidi = leadLine[s];
      if (leadMidi !== null) {
        this.synthSweepingStrings(dest, time, leadMidi, stepDur * 2.8, 0.125);
      }
    }

    // 5. Subtle Warning Synth Bell (musical hollow chime on strategic phrase markers)
    if (sec.warningBell) {
      if (localBar % 2 === 0 && s === 0) {
        this.synthWarningBell(dest, time, chord.notes[2] + 12, stepDur * 6.5, 0.085);
      } else if (localBar % 2 === 1 && s === 6) {
        this.synthWarningBell(dest, time, chord.notes[1] + 12, stepDur * 5.0, 0.065);
      }
    }
  }

  // 4) Boss Enraged: 猎梦狂暴 · 终局决战 (~158 BPM)
  private scheduleBossEnragedStep(
    deck: BgmDeck,
    bar: number,
    s: number,
    stepDur: number,
    time: number
  ): void {
    const sec = findSection(BOSS_SECTIONS, bar);
    const localBar = bar - sec.startBar;
    const chord = sec.chords[localBar % sec.chords.length];
    const dest = deck.filter;
    this.updateDeckBrightness(deck, sec.startBar, MOOD_META.bossEnraged.filterCutoff * sec.brightness, time);

    // 1. Pounding Taiko & Double-Kick Drums
    if (sec.taikoStyle === 'ominous') {
      if (s === 0) this.synthTaiko(dest, time, 0.34, 0.92);
      if (s === 6) this.synthTaiko(dest, time, 0.22, 1.08);
      if (s === 8) this.synthTaiko(dest, time, 0.28, 0.98);
      if (s === 12) this.synthTaiko(dest, time, 0.2, 1.16);
      if (localBar % 2 === 1 && s === 14) this.synthTaiko(dest, time, 0.24, 1.05);
    } else if (sec.taikoStyle === 'driving') {
      if (s === 0 || s === 6 || s === 8 || s === 14) this.synthTaiko(dest, time, 0.3, 0.96);
      if (s === 0 || s === 4 || s === 8 || s === 12) this.synthKick(dest, time, 0.24, true);
      if (s === 4 || s === 12) this.synthSnare(dest, time, 0.17, false);
      if (s % 2 === 0) this.synthHiHat(dest, time, 0.05, s === 14);
    } else if (sec.taikoStyle === 'war') {
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) {
        this.synthTaiko(dest, time, s % 8 === 0 ? 0.34 : 0.24, s % 4 === 0 ? 0.94 : 1.12);
      }
      if (s === 0 || s === 2 || s === 8 || s === 10) this.synthKick(dest, time, 0.26, true);
      if (s === 4 || s === 12) this.synthSnare(dest, time, 0.2, false);
      if (s % 2 === 0) this.synthHiHat(dest, time, 0.055, s === 14);
    } else {
      // finale: thunderous double-kick + taiko war fills
      if (s % 2 === 0) this.synthKick(dest, time, s % 4 === 0 ? 0.28 : 0.19, true);
      if (s === 0 || s === 6 || s === 10 || s === 12) {
        this.synthTaiko(dest, time, 0.33, s === 0 ? 0.9 : 1.12);
      }
      if (s === 4 || s === 12) this.synthSnare(dest, time, 0.22, false);
      this.synthHiHat(dest, time, s % 2 === 0 ? 0.055 : 0.03, s === 14);
    }

    if (localBar === 0 && s === 0) {
      this.synthCymbalSwell(dest, time, 0.14);
    }
    if (localBar === sec.bars - 1 && (s === 12 || s === 13 || s === 14 || s === 15)) {
      this.synthTaiko(dest, time, 0.24 + (s - 12) * 0.03, 0.95 + (s - 12) * 0.06);
    }

    // 2. Dramatic Gothic Pipe Organ Chords & Pedal Bass
    if (sec.organSustained && s === 0) {
      this.synthGothicPipeOrgan(dest, time, chord.notes, stepDur * 15.2, 0.155);
      this.synthMutedBass(dest, time, chord.bass, stepDur * 15.0, 0.18);
    }

    // 3. Driving Bass Pulse in action sections
    if (sec.taikoStyle !== 'ominous' && (s === 0 || s === 2 || s === 6 || s === 8 || s === 10 || s === 14)) {
      const oct = s === 6 || s === 14 ? 12 : 0;
      this.synthSyncopatedBass(dest, time, chord.bass + oct, stepDur * 1.5, 0.18);
    }

    // 4. Baroque Organ Toccata 16th Arpeggios
    if (sec.organToccata && s % 2 === 0) {
      const arpSeq = [0, 1, 2, 3, 2, 1, 3, 2];
      const idx = arpSeq[(s / 2) % arpSeq.length] % chord.notes.length;
      const toccataMidi = chord.notes[idx] + 12;
      this.synthOrganLead(dest, time, toccataMidi, stepDur * 1.7, 0.078);
    }

    // 5. Sweeping Synth-Strings Epic Melodies
    const strLine = localBar % 2 === 0 ? sec.stringLeadA : sec.stringLeadB;
    if (strLine) {
      const midi = strLine[s];
      if (midi !== null) {
        const dur = sec.taikoStyle === 'ominous' ? stepDur * 7.2 : stepDur * 3.6;
        this.synthSweepingStrings(dest, time, midi, dur, 0.145);
        if (sec.doubleOctave) {
          this.synthSweepingStrings(dest, time, midi - 12, dur, 0.085);
        }
      }
    }
  }

  // ==========================================================================
  // Studio-Quality Procedural Instrument Synthesizers
  // ==========================================================================

  private synthClockTick(dest: AudioNode, time: number, isTick: boolean, vol: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = isTick ? 1180 : 920;
    osc.frequency.setValueAtTime(baseFreq, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.58, time + 0.032);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  private synthHeartbeat(dest: AudioNode, time: number, vol: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(74, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.13);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private synthPizzicato(
    dest: AudioNode,
    time: number,
    midi: number,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 1.006, time);
    osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.025);
    osc2.frequency.setValueAtTime(freq * 2, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3400, freq * 5.2), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(520, freq * 1.4), time + Math.min(0.2, dur));
    filter.Q.value = 1.4;

    const gain1 = this.ctx.createGain();
    gain1.gain.setValueAtTime(0.0001, time);
    gain1.gain.linearRampToValueAtTime(vol, time + 0.005);
    gain1.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.11, dur));

    const gain2 = this.ctx.createGain();
    gain2.gain.setValueAtTime(0.0001, time);
    gain2.gain.linearRampToValueAtTime(vol * 0.28, time + 0.004);
    gain2.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.09, dur * 0.6));

    osc1.connect(filter);
    filter.connect(gain1);
    gain1.connect(dest);

    osc2.connect(gain2);
    gain2.connect(dest);

    const stopAt = time + Math.max(0.14, dur) + 0.03;
    osc1.start(time);
    osc2.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  private synthMarimba(dest: AudioNode, time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 4, time);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(vol, time + 0.004);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.16, dur));

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(vol * 0.16, time + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(dest);
    g2.connect(dest);

    const stopAt = time + Math.max(0.18, dur) + 0.02;
    osc1.start(time);
    osc2.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  private synthMutedBass(dest: AudioNode, time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);

    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    osc.type = 'triangle';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    sub.frequency.setValueAtTime(freq * 0.5, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, time);
    filter.frequency.exponentialRampToValueAtTime(210, time + Math.min(0.28, dur));

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.14, dur));

    const subG = this.ctx.createGain();
    subG.gain.value = 0.45;

    osc.connect(filter);
    sub.connect(subG);
    subG.connect(filter);
    filter.connect(g);
    g.connect(dest);

    const stopAt = time + Math.max(0.16, dur) + 0.03;
    osc.start(time);
    sub.start(time);
    osc.stop(stopAt);
    sub.stop(stopAt);
  }

  private synthCelesta(dest: AudioNode, time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(2.1, Math.max(0.65, dur));

    // Fundamental + soft octave shimmer + delicate bell overtone (warm, never piercing!)
    const f1 = this.ctx.createOscillator();
    const f2 = this.ctx.createOscillator();
    const f3 = this.ctx.createOscillator();
    f1.type = 'sine';
    f2.type = 'sine';
    f3.type = 'sine';
    f1.frequency.setValueAtTime(freq, time);
    f2.frequency.setValueAtTime(freq * 2, time);
    f3.frequency.setValueAtTime(freq * 3.003, time);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(vol, time + 0.007);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(vol * 0.24, time + 0.005);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + tail * 0.45);

    const g3 = this.ctx.createGain();
    g3.gain.setValueAtTime(0.0001, time);
    g3.gain.linearRampToValueAtTime(vol * 0.075, time + 0.004);
    g3.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.22, tail * 0.25));

    f1.connect(g1);
    f2.connect(g2);
    f3.connect(g3);
    g1.connect(dest);
    g2.connect(dest);
    g3.connect(dest);

    const stopAt = time + tail + 0.04;
    f1.start(time);
    f2.start(time);
    f3.start(time);
    f1.stop(stopAt);
    f2.stop(stopAt);
    f3.stop(stopAt);
  }

  private synthLegatoCello(
    dest: AudioNode,
    time: number,
    midi: number,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);
    const totalDur = Math.max(0.4, dur);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    // Expressive gentle vibrato
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.1, time);
    vibGain.gain.setValueAtTime(0.0001, time);
    vibGain.gain.linearRampToValueAtTime(freq * 0.0045, time + Math.min(0.45, totalDur * 0.4));
    vib.connect(vibGain);
    vibGain.connect(osc1.frequency);
    vibGain.connect(osc2.frequency);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, time);
    filter.frequency.linearRampToValueAtTime(760, time + Math.min(0.6, totalDur * 0.35));
    filter.frequency.linearRampToValueAtTime(520, time + totalDur);
    filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    const atk = Math.min(0.28, totalDur * 0.25);
    const rel = Math.min(0.35, totalDur * 0.3);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + atk);
    gain.gain.setValueAtTime(vol * 0.92, Math.max(time + atk, time + totalDur - rel));
    gain.gain.linearRampToValueAtTime(0.0001, time + totalDur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    const stopAt = time + totalDur + 0.05;
    osc1.start(time);
    osc2.start(time);
    vib.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    vib.stop(stopAt);
  }

  private synthFeltPiano(
    dest: AudioNode,
    time: number,
    midis: readonly number[],
    dur: number,
    vol: number
  ): void {
    if (!this.ctx || midis.length === 0) return;
    const perNoteVol = vol / Math.sqrt(midis.length);
    const tail = Math.min(2.6, Math.max(0.7, dur));

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, time);
    filter.frequency.exponentialRampToValueAtTime(420, time + tail);

    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(0.0001, time);
    bus.gain.linearRampToValueAtTime(perNoteVol, time + 0.03);
    bus.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    filter.connect(bus);
    bus.connect(dest);

    for (let i = 0; i < midis.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midis[i]), time);
      osc.connect(filter);
      osc.start(time + i * 0.014); // soft human arpeggiated roll
      osc.stop(time + tail + 0.06);
    }
  }

  private synthHarpPluck(dest: AudioNode, time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);
    const tail = Math.min(1.4, Math.max(0.35, dur));

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3000, freq * 4), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(450, freq * 1.2), time + tail);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(time);
    osc.stop(time + tail + 0.03);
  }

  private synthSyncopatedBass(
    dest: AudioNode,
    time: number,
    midi: number,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);

    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    sub.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, time);
    filter.frequency.exponentialRampToValueAtTime(220, time + Math.min(0.18, dur));
    filter.Q.value = 2.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.12, dur));

    const subG = this.ctx.createGain();
    subG.gain.value = 0.65;

    osc.connect(filter);
    filter.connect(g);
    sub.connect(subG);
    subG.connect(g);
    g.connect(dest);

    const stopAt = time + Math.max(0.14, dur) + 0.03;
    osc.start(time);
    sub.start(time);
    osc.stop(stopAt);
    sub.stop(stopAt);
  }

  private synthStringOstinato(
    dest: AudioNode,
    time: number,
    midi: number,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);

    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq * 0.997, time);
    o2.frequency.setValueAtTime(freq * 1.003, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2150, time);
    filter.frequency.exponentialRampToValueAtTime(950, time + Math.max(0.09, dur));
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.1, dur));

    o1.connect(filter);
    o2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    const stopAt = time + Math.max(0.12, dur) + 0.03;
    o1.start(time);
    o2.start(time);
    o1.stop(stopAt);
    o2.stop(stopAt);
  }

  private synthWarningBell(
    dest: AudioNode,
    time: number,
    midi: number,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx) return;
    const carrierFreq = midiToFreq(midi);
    const tail = Math.min(1.3, Math.max(0.45, dur));

    // Hollow musical FM tubular bell (subtle, tense, zero harshness)
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();

    carrier.type = 'sine';
    mod.type = 'sine';
    carrier.frequency.setValueAtTime(carrierFreq, time);
    mod.frequency.setValueAtTime(carrierFreq * 2.756, time);
    modGain.gain.setValueAtTime(carrierFreq * 0.42, time);
    modGain.gain.exponentialRampToValueAtTime(1, time + tail * 0.45);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    const stopAt = time + tail + 0.04;
    carrier.start(time);
    mod.start(time);
    carrier.stop(stopAt);
    mod.stop(stopAt);
  }

  private synthGothicPipeOrgan(
    dest: AudioNode,
    time: number,
    midis: readonly number[],
    dur: number,
    vol: number
  ): void {
    if (!this.ctx || midis.length === 0) return;
    const totalDur = Math.max(0.5, dur);
    const perVoice = vol / Math.sqrt(midis.length);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, time);
    filter.Q.value = 0.7;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(perVoice, time + 0.045);
    env.gain.setValueAtTime(perVoice * 0.9, Math.max(time + 0.06, time + totalDur - 0.14));
    env.gain.linearRampToValueAtTime(0.0001, time + totalDur);

    filter.connect(env);
    env.connect(dest);

    const stopAt = time + totalDur + 0.05;
    for (let i = 0; i < midis.length; i++) {
      const f = midiToFreq(midis[i]);

      // 8' Principal (triangle) + 4' Octave (sine) + subtle 16' sub on lowest note
      const p8 = this.ctx.createOscillator();
      p8.type = 'triangle';
      p8.frequency.setValueAtTime(f, time);
      p8.connect(filter);
      p8.start(time);
      p8.stop(stopAt);

      const p4 = this.ctx.createOscillator();
      p4.type = 'sine';
      p4.frequency.setValueAtTime(f * 2, time);
      const p4g = this.ctx.createGain();
      p4g.gain.value = 0.35;
      p4.connect(p4g);
      p4g.connect(filter);
      p4.start(time);
      p4.stop(stopAt);

      if (i === 0) {
        const p16 = this.ctx.createOscillator();
        p16.type = 'sine';
        p16.frequency.setValueAtTime(f * 0.5, time);
        const p16g = this.ctx.createGain();
        p16g.gain.value = 0.45;
        p16.connect(p16g);
        p16g.connect(filter);
        p16.start(time);
        p16.stop(stopAt);
      }
    }
  }

  private synthOrganLead(dest: AudioNode, time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);
    const totalDur = Math.max(0.11, dur);

    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = 'triangle';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 2, time);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.22;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, time);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + totalDur);

    o1.connect(filter);
    o2.connect(g2);
    g2.connect(filter);
    filter.connect(env);
    env.connect(dest);

    const stopAt = time + totalDur + 0.03;
    o1.start(time);
    o2.start(time);
    o1.stop(stopAt);
    o2.stop(stopAt);
  }

  private synthSweepingStrings(
    dest: AudioNode,
    time: number,
    midi: number,
    dur: number,
    vol: number
  ): void {
    if (!this.ctx) return;
    const freq = midiToFreq(midi);
    const totalDur = Math.max(0.24, dur);

    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq * 0.996, time);
    o2.frequency.setValueAtTime(freq * 1.004, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, time);
    filter.frequency.linearRampToValueAtTime(2350, time + Math.min(0.22, totalDur * 0.4));
    filter.frequency.linearRampToValueAtTime(1250, time + totalDur);
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    const atk = Math.min(0.09, totalDur * 0.22);
    const rel = Math.min(0.18, totalDur * 0.35);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + atk);
    gain.gain.setValueAtTime(vol * 0.9, Math.max(time + atk, time + totalDur - rel));
    gain.gain.linearRampToValueAtTime(0.0001, time + totalDur);

    o1.connect(filter);
    o2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    const stopAt = time + totalDur + 0.04;
    o1.start(time);
    o2.start(time);
    o1.stop(stopAt);
    o2.stop(stopAt);
  }

  private synthKick(dest: AudioNode, time: number, vol: number, heavy: boolean): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 132 : 118, time);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 42 : 48, time + 0.11);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + (heavy ? 0.19 : 0.14));

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.22);
  }

  private synthSnare(dest: AudioNode, time: number, vol: number, ghost: boolean): void {
    if (!this.ctx || !this.whiteNoiseBuffer) return;
    // Crisp bandpass noise snap
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(ghost ? 2100 : 1750, time);
    filter.Q.value = 1.1;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, time);
    nGain.gain.linearRampToValueAtTime(vol, time + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0001, time + (ghost ? 0.07 : 0.13));

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(dest);
    noise.start(time, Math.random() * 0.5, 0.16);

    // Warm snare shell body
    if (!ghost) {
      const body = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(215, time);
      body.frequency.exponentialRampToValueAtTime(128, time + 0.065);
      bGain.gain.setValueAtTime(0.0001, time);
      bGain.gain.linearRampToValueAtTime(vol * 0.65, time + 0.004);
      bGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);
      body.connect(bGain);
      bGain.connect(dest);
      body.start(time);
      body.stop(time + 0.1);
    }
  }

  private synthHiHat(dest: AudioNode, time: number, vol: number, open: boolean): void {
    if (!this.ctx || !this.whiteNoiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200, time);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(8600, time);

    const gain = this.ctx.createGain();
    const decay = open ? 0.16 : 0.045;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);

    noise.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(dest);
    noise.start(time, Math.random() * 0.8, decay + 0.03);
  }

  private synthTaiko(dest: AudioNode, time: number, vol: number, pitchFactor = 1.0): void {
    if (!this.ctx) return;
    // Deep booming skin membrane
    const body = this.ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(118 * pitchFactor, time);
    body.frequency.exponentialRampToValueAtTime(54 * pitchFactor, time + 0.24);

    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.0001, time);
    bGain.gain.linearRampToValueAtTime(vol, time + 0.008);
    bGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.34);

    body.connect(bGain);
    bGain.connect(dest);
    body.start(time);
    body.stop(time + 0.38);

    // Resonant low-mid wooden shell overtone
    const shell = this.ctx.createOscillator();
    shell.type = 'triangle';
    shell.frequency.setValueAtTime(190 * pitchFactor, time);
    shell.frequency.exponentialRampToValueAtTime(112 * pitchFactor, time + 0.11);

    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.0001, time);
    sGain.gain.linearRampToValueAtTime(vol * 0.34, time + 0.005);
    sGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);

    shell.connect(sGain);
    sGain.connect(dest);
    shell.start(time);
    shell.stop(time + 0.15);

    // Crisp wooden bachi stick attack
    if (this.whiteNoiseBuffer) {
      const slap = this.ctx.createBufferSource();
      slap.buffer = this.whiteNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980 * pitchFactor, time);
      bp.Q.value = 1.4;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, time);
      nGain.gain.linearRampToValueAtTime(vol * 0.28, time + 0.003);
      nGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
      slap.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      slap.start(time, Math.random() * 0.5, 0.08);
    }
  }

  private synthCymbalSwell(dest: AudioNode, time: number, vol: number): void {
    if (!this.ctx || !this.whiteNoiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, time);
    bp.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.95);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    noise.start(time, 0, 1.05);
  }

  // ==========================================================================
  // Crisp Procedural SFX Helpers (Rate-Limited & Non-Fatiguing)
  // ==========================================================================

  private getSfxDest(): { ctx: AudioContext; dest: AudioNode; now: number } | null {
    if (typeof document !== 'undefined' && document.hidden) return null;
    const sfxVol = soundEngine.getEffectiveSfxVolume();
    if (!Number.isFinite(sfxVol) || sfxVol <= 0.001) return null;
    this.cancelSuspendTimer();
    if (!this.ensureAudio() || !this.ctx || !this.sfxMasterGain) return null;
    if (this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, dest: this.sfxMasterGain, now: this.ctx.currentTime };
  }

  private clearSfxReleaseTimers(): void {
    if (typeof window !== 'undefined') {
      for (const id of this.sfxReleaseTimers) {
        window.clearTimeout(id);
      }
    }
    this.sfxReleaseTimers.clear();
  }

  private disconnectOnEnded(
    source: AudioScheduledSourceNode,
    nodes: AudioNode[],
    fallbackMs = 4000
  ): () => void {
    this.activeSfxVoices += 1;
    let released = false;
    let timerId: number | null = null;
    const release = () => {
      if (released) return;
      released = true;
      if (timerId !== null) {
        if (typeof window !== 'undefined') {
          window.clearTimeout(timerId);
        }
        this.sfxReleaseTimers.delete(timerId);
        timerId = null;
      }
      source.onended = null;
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
      if (
        !this.isRunning &&
        this.activeSfxVoices === 0 &&
        this.suspendTimer === null &&
        this.ctx &&
        this.ctx.state === 'running'
      ) {
        this.scheduleIdleSuspend(350);
      }
    };
    source.onended = release;
    if (typeof window !== 'undefined') {
      const safeMs = Math.max(150, Math.min(4000, Math.ceil(fallbackMs)));
      timerId = window.setTimeout(() => {
        const id = timerId;
        timerId = null;
        if (id !== null) this.sfxReleaseTimers.delete(id);
        release();
      }, safeMs);
      this.sfxReleaseTimers.add(timerId);
    }
    return release;
  }

  private startTrackedOsc(
    osc: OscillatorNode,
    nodes: AudioNode[],
    startTime: number,
    stopTime: number,
    now: number
  ): void {
    const fallbackMs = Math.max(200, (stopTime - now) * 1000 + 350);
    const release = this.disconnectOnEnded(osc, nodes, fallbackMs);
    try {
      osc.start(startTime);
      osc.stop(stopTime);
    } catch (err) {
      release();
      throw err;
    }
  }

  private startTrackedBuffer(
    src: AudioBufferSourceNode,
    nodes: AudioNode[],
    startTime: number,
    offset: number,
    duration: number,
    now: number
  ): void {
    const fallbackMs = Math.max(200, (startTime - now + duration) * 1000 + 350);
    const release = this.disconnectOnEnded(src, nodes, fallbackMs);
    try {
      src.start(startTime, offset, duration);
    } catch (err) {
      release();
      throw err;
    }
  }

  /** Soft pleasant golden clink — rate-limited (140ms) so rapid coin ticks never spam. */
  public playCoinTick(): void {
    try {
      if (this.activeSfxVoices >= this.maxSfxVoices) return;
      const nowMs = Date.now();
      if (nowMs - this.lastCoinTickMs < 140) return;
      const sfx = this.getSfxDest();
      if (!sfx) return;
      this.lastCoinTickMs = nowMs;

      const { ctx, dest, now } = sfx;
      const shimmer = 0.985 + Math.random() * 0.03;

      // Gentle dual-tone golden chime (B5 -> E6)
      const tones = [
        { freq: 987.77 * shimmer, delay: 0, dur: 0.085, vol: 0.11 },
        { freq: 1318.51 * shimmer, delay: 0.032, dur: 0.11, vol: 0.09 },
      ];
      for (const t of tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(t.freq, now + t.delay);

        gain.gain.setValueAtTime(0.0001, now + t.delay);
        gain.gain.linearRampToValueAtTime(t.vol, now + t.delay + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + t.delay + t.dur);

        osc.connect(gain);
        gain.connect(dest);
        this.startTrackedOsc(osc, [osc, gain], now + t.delay, now + t.delay + t.dur + 0.02, now);
      }
    } catch {
      // Guard Web Audio synthesis errors
    }
  }

  /** Solid metallic/magical level-up chime when upgrading the dorm door or bed. */
  public playDoorUpgrade(): void {
    try {
      if (this.activeSfxVoices >= this.maxSfxVoices) return;
      const nowMs = Date.now();
      if (nowMs - this.lastDoorUpgradeMs < 85) return;
      const sfx = this.getSfxDest();
      if (!sfx) return;
      this.lastDoorUpgradeMs = nowMs;

      const { ctx, dest, now } = sfx;

      // 1. Solid metallic reinforcement clank
      const clank = ctx.createOscillator();
      const clankGain = ctx.createGain();
      clank.type = 'triangle';
      clank.frequency.setValueAtTime(340, now);
      clank.frequency.exponentialRampToValueAtTime(175, now + 0.08);
      clankGain.gain.setValueAtTime(0.0001, now);
      clankGain.gain.linearRampToValueAtTime(0.22, now + 0.005);
      clankGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      clank.connect(clankGain);
      clankGain.connect(dest);
      this.startTrackedOsc(clank, [clank, clankGain], now, now + 0.13, now);

      // 2. Sparkling ascending magical major-9th chime (C5 -> E5 -> G5 -> B5 -> D6)
      const notes = [72, 76, 79, 83, 86];
      for (let i = 0; i < notes.length; i++) {
        if (this.activeSfxVoices >= this.maxSfxVoices) break;
        const t = now + 0.025 + i * 0.048;
        const freq = midiToFreq(notes[i]);
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const gain = ctx.createGain();
        const overG = ctx.createGain();

        osc.type = 'sine';
        over.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        over.frequency.setValueAtTime(freq * 2, t);

        const decay = i === notes.length - 1 ? 0.36 : 0.18;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.145, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);

        overG.gain.value = 0.16;
        osc.connect(gain);
        over.connect(overG);
        overG.connect(gain);
        gain.connect(dest);

        this.startTrackedOsc(over, [over], t, t + decay + 0.03, now);
        this.startTrackedOsc(osc, [osc, over, overG, gain], t, t + decay + 0.03, now);
      }
    } catch {
      // Guard Web Audio synthesis errors
    }
  }

  /** Crisp wooden/tech placement thud when building turrets, generators, or repairs. */
  public playBuild(): void {
    try {
      if (this.activeSfxVoices >= this.maxSfxVoices) return;
      const nowMs = Date.now();
      if (nowMs - this.lastBuildMs < 55) return;
      const sfx = this.getSfxDest();
      if (!sfx) return;
      this.lastBuildMs = nowMs;

      const { ctx, dest, now } = sfx;

      // 1. Warm woody placement thump
      const thump = ctx.createOscillator();
      const thumpG = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(195, now);
      thump.frequency.exponentialRampToValueAtTime(74, now + 0.075);
      thumpG.gain.setValueAtTime(0.0001, now);
      thumpG.gain.linearRampToValueAtTime(0.28, now + 0.005);
      thumpG.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      thump.connect(thumpG);
      thumpG.connect(dest);
      this.startTrackedOsc(thump, [thump, thumpG], now, now + 0.11, now);

      // 2. Crisp tactile snap click
      if (this.whiteNoiseBuffer && this.activeSfxVoices < this.maxSfxVoices) {
        const click = ctx.createBufferSource();
        click.buffer = this.whiteNoiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1450, now);
        bp.Q.value = 1.6;
        const cG = ctx.createGain();
        cG.gain.setValueAtTime(0.0001, now);
        cG.gain.linearRampToValueAtTime(0.14, now + 0.003);
        cG.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        click.connect(bp);
        bp.connect(cG);
        cG.connect(dest);
        this.startTrackedBuffer(click, [click, bp, cG], now, Math.random() * 0.4, 0.045, now);
      }

      // 3. Subtle tech confirmation harmonic ping
      if (this.activeSfxVoices < this.maxSfxVoices) {
        const ping = ctx.createOscillator();
        const pingG = ctx.createGain();
        ping.type = 'triangle';
        ping.frequency.setValueAtTime(587.33, now + 0.025);
        pingG.gain.setValueAtTime(0.0001, now + 0.025);
        pingG.gain.linearRampToValueAtTime(0.1, now + 0.03);
        pingG.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        ping.connect(pingG);
        pingG.connect(dest);
        this.startTrackedOsc(ping, [ping, pingG], now + 0.025, now + 0.13, now);
      }
    } catch {
      // Guard Web Audio synthesis errors
    }
  }

  /** Soft, non-fatiguing turret shot SFX — cleanly throttled per-kind and globally! */
  public playTurretShot(kind: TurretShotKind = 'basic'): void {
    try {
      if (this.activeSfxVoices >= this.maxSfxVoices) return;
      const nowMs = Date.now();
      if (nowMs - this.lastTurretGlobalMs < 48) return;
      const minKindGap = kind === 'laser' || kind === 'lightning' ? 95 : 80;
      if (nowMs - this.lastTurretByKindMs[kind] < minKindGap) return;

      const sfx = this.getSfxDest();
      if (!sfx) return;
      this.lastTurretGlobalMs = nowMs;
      this.lastTurretByKindMs[kind] = nowMs;

      const { ctx, dest, now } = sfx;
      const jitter = 0.96 + Math.random() * 0.08;

      if (kind === 'basic') {
        // Soft pneumatic dart pew
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(210 * jitter, now + 0.065);
        filter.type = 'lowpass';
        filter.frequency.value = 1900;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        this.startTrackedOsc(osc, [osc, filter, gain], now, now + 0.09, now);
      } else if (kind === 'laser') {
        // Sleek crystalline sci-fi beam zap (smoothly filtered)
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(920 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(480 * jitter, now + 0.085);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2200, now);
        filter.frequency.exponentialRampToValueAtTime(850, now + 0.085);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.095, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        this.startTrackedOsc(osc, [osc, filter, gain], now, now + 0.11, now);
      } else if (kind === 'ice') {
        // Delicate crystalline frost chime + chilly whisper
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1480 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(1120 * jitter, now + 0.09);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        osc.connect(gain);
        gain.connect(dest);
        this.startTrackedOsc(osc, [osc, gain], now, now + 0.125, now);

        if (this.pinkNoiseBuffer) {
          const breath = ctx.createBufferSource();
          breath.buffer = this.pinkNoiseBuffer;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2400, now);
          bp.frequency.exponentialRampToValueAtTime(1200, now + 0.09);
          bp.Q.value = 2.0;
          const bG = ctx.createGain();
          bG.gain.setValueAtTime(0.0001, now);
          bG.gain.linearRampToValueAtTime(0.08, now + 0.008);
          bG.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
          breath.connect(bp);
          bp.connect(bG);
          bG.connect(dest);
          this.startTrackedBuffer(breath, [breath, bp, bG], now, Math.random() * 1.5, 0.12, now);
        }
      } else if (kind === 'lightning') {
        // Snappy muted electric arc-zap (non-harsh bandpass)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(760 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(290 * jitter, now + 0.07);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        osc.connect(gain);
        gain.connect(dest);
        this.startTrackedOsc(osc, [osc, gain], now, now + 0.095, now);

        if (this.whiteNoiseBuffer) {
          const spark = ctx.createBufferSource();
          spark.buffer = this.whiteNoiseBuffer;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2600, now);
          bp.Q.value = 2.4;
          const sG = ctx.createGain();
          sG.gain.setValueAtTime(0.0001, now);
          sG.gain.linearRampToValueAtTime(0.085, now + 0.003);
          sG.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
          spark.connect(bp);
          bp.connect(sG);
          sG.connect(dest);
          this.startTrackedBuffer(spark, [spark, bp, sG], now, Math.random() * 0.6, 0.08, now);
        }
      } else {
        // 'spell': mystical arcane dual-fifth chime-whoosh
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const gain = ctx.createGain();
        o1.type = 'sine';
        o2.type = 'sine';
        o1.frequency.setValueAtTime(540 * jitter, now);
        o1.frequency.exponentialRampToValueAtTime(720 * jitter, now + 0.1);
        o2.frequency.setValueAtTime(810 * jitter, now);
        o2.frequency.exponentialRampToValueAtTime(1080 * jitter, now + 0.1);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.095, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);

        o1.connect(gain);
        o2.connect(gain);
        gain.connect(dest);
        this.startTrackedOsc(o2, [o2], now, now + 0.14, now);
        this.startTrackedOsc(o1, [o1, o2, gain], now, now + 0.14, now);
      }
    } catch {
      // Guard Web Audio synthesis errors
    }
  }

  /** Dramatic low wooden/metal claw scrape when Dream Hunter hits your door! */
  public playDoorScratch(): void {
    try {
      if (this.activeSfxVoices >= this.maxSfxVoices) return;
      const nowMs = Date.now();
      if (nowMs - this.lastDoorScratchMs < 180) return;
      const sfx = this.getSfxDest();
      if (!sfx) return;
      this.lastDoorScratchMs = nowMs;

      const { ctx, dest, now } = sfx;
      const pitch = 0.92 + Math.random() * 0.16;

      // 1. Heavy door impact thud
      const thud = ctx.createOscillator();
      const thudG = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(122 * pitch, now);
      thud.frequency.exponentialRampToValueAtTime(42, now + 0.15);
      thudG.gain.setValueAtTime(0.0001, now);
      thudG.gain.linearRampToValueAtTime(0.32, now + 0.006);
      thudG.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      thud.connect(thudG);
      thudG.connect(dest);
      this.startTrackedOsc(thud, [thud, thudG], now, now + 0.21, now);

      // 2. Gritty claw scrape across wood/iron
      if (this.whiteNoiseBuffer && this.activeSfxVoices < this.maxSfxVoices) {
        const scrape = ctx.createBufferSource();
        scrape.buffer = this.whiteNoiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1180 * pitch, now);
        bp.frequency.exponentialRampToValueAtTime(380 * pitch, now + 0.21);
        bp.Q.value = 3.2;

        const sG = ctx.createGain();
        sG.gain.setValueAtTime(0.0001, now);
        sG.gain.linearRampToValueAtTime(0.24, now + 0.015);
        sG.gain.linearRampToValueAtTime(0.14, now + 0.07);
        sG.gain.linearRampToValueAtTime(0.21, now + 0.12);
        sG.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);

        scrape.connect(bp);
        bp.connect(sG);
        sG.connect(dest);
        this.startTrackedBuffer(scrape, [scrape, bp, sG], now, Math.random() * 0.5, 0.26, now);
      }

      // 3. Dark metallic/wooden groan resonance
      if (this.activeSfxVoices < this.maxSfxVoices) {
        const creak = ctx.createOscillator();
        const creakFilter = ctx.createBiquadFilter();
        const creakG = ctx.createGain();
        creak.type = 'sawtooth';
        creak.frequency.setValueAtTime(215 * pitch, now);
        creak.frequency.exponentialRampToValueAtTime(110 * pitch, now + 0.19);
        creakFilter.type = 'bandpass';
        creakFilter.frequency.setValueAtTime(520, now);
        creakFilter.Q.value = 2.8;
        creakG.gain.setValueAtTime(0.0001, now);
        creakG.gain.linearRampToValueAtTime(0.15, now + 0.014);
        creakG.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

        creak.connect(creakFilter);
        creakFilter.connect(creakG);
        creakG.connect(dest);
        this.startTrackedOsc(creak, [creak, creakFilter, creakG], now, now + 0.22, now);
      }
    } catch {
      // Guard Web Audio synthesis errors
    }
  }

  /** Deep spooky resonant roar when Dream Hunter levels up or enrages! */
  public playGhostRoar(): void {
    try {
      if (this.activeSfxVoices >= this.maxSfxVoices) return;
      const nowMs = Date.now();
      if (nowMs - this.lastGhostRoarMs < 500) return;
      const sfx = this.getSfxDest();
      if (!sfx) return;
      this.lastGhostRoarMs = nowMs;

      const { ctx, dest, now } = sfx;

      // 1. Monstrous FM-modulated sub growl
      const growl = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      growl.type = 'sawtooth';
      sub.type = 'triangle';
      lfo.type = 'sine';

      growl.frequency.setValueAtTime(132, now);
      growl.frequency.exponentialRampToValueAtTime(52, now + 0.72);
      sub.frequency.setValueAtTime(66, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.72);

      lfo.frequency.setValueAtTime(19, now);
      lfoG.gain.setValueAtTime(14, now);
      lfo.connect(lfoG);
      lfoG.connect(growl.frequency);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + 0.75);
      lp.Q.value = 3.0;

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.0001, now);
      g1.gain.linearRampToValueAtTime(0.32, now + 0.07);
      g1.gain.setValueAtTime(0.28, now + 0.34);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);

      growl.connect(lp);
      sub.connect(lp);
      lp.connect(g1);
      g1.connect(dest);

      this.startTrackedOsc(sub, [sub], now, now + 0.85, now);
      this.startTrackedOsc(lfo, [lfo, lfoG], now, now + 0.85, now);
      this.startTrackedOsc(growl, [growl, sub, lfo, lfoG, lp, g1], now, now + 0.85, now);

      // 2. Spectral ghostly howl layer (routed into hall echo if available!)
      if (this.pinkNoiseBuffer && this.activeSfxVoices < this.maxSfxVoices) {
        const howl = ctx.createBufferSource();
        howl.buffer = this.pinkNoiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(580, now);
        bp.frequency.exponentialRampToValueAtTime(240, now + 0.75);
        bp.Q.value = 4.5;

        const hG = ctx.createGain();
        hG.gain.setValueAtTime(0.0001, now);
        hG.gain.linearRampToValueAtTime(0.28, now + 0.09);
        hG.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);

        howl.connect(bp);
        bp.connect(hG);
        hG.connect(dest);
        if (this.echoDelay) hG.connect(this.echoDelay);
        this.startTrackedBuffer(howl, [howl, bp, hG], now, Math.random() * 1.2, 0.86, now);
      }
    } catch {
      // Guard Web Audio synthesis errors
    }
  }

  /** Subtle tense chime when a roommate's door is breached! */
  public playAlarm(): void {
    try {
      if (this.activeSfxVoices >= this.maxSfxVoices) return;
      const nowMs = Date.now();
      if (nowMs - this.lastAlarmMs < 450) return;
      const sfx = this.getSfxDest();
      if (!sfx) return;
      this.lastAlarmMs = nowMs;

      const { ctx, dest, now } = sfx;

      // Dark ominous tritone/minor double chime (F5 -> B4)
      const pulses = [
        { midi: 77, delay: 0, dur: 0.38, vol: 0.16 },
        { midi: 71, delay: 0.22, dur: 0.55, vol: 0.18 },
      ];

      for (const p of pulses) {
        if (this.activeSfxVoices >= this.maxSfxVoices) break;
        const t = now + p.delay;
        const freq = midiToFreq(p.midi);
        const osc = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const modG = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sine';
        mod.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        mod.frequency.setValueAtTime(freq * 2.41, t);
        modG.gain.setValueAtTime(freq * 0.35, t);
        modG.gain.exponentialRampToValueAtTime(1, t + p.dur * 0.6);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2200, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(p.vol, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);

        mod.connect(modG);
        modG.connect(osc.frequency);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        if (this.echoDelay) gain.connect(this.echoDelay);

        this.startTrackedOsc(mod, [mod, modG], t, t + p.dur + 0.04, now);
        this.startTrackedOsc(osc, [osc, mod, modG, filter, gain], t, t + p.dur + 0.04, now);
      }
    } catch {
      // Guard Web Audio synthesis errors
    }
  }

  /** Warm triumphant sunrise fanfare when surviving the night or defeating the Dream Hunter! */
  public playVictory(): void {
    try {
      if (this.activeSfxVoices >= this.maxSfxVoices) return;
      const nowMs = Date.now();
      if (nowMs - this.lastVictoryMs < 1500) return;
      const sfx = this.getSfxDest();
      if (!sfx) return;
      this.lastVictoryMs = nowMs;
      const { ctx, dest, now } = sfx;

      // Ascending sunlit fanfare: C4 -> G4 -> C5 -> E5 -> G5 -> B5 -> C6
      const arpeggio = [
        { midi: 60, delay: 0.0, dur: 0.45, vol: 0.15 },
        { midi: 67, delay: 0.09, dur: 0.45, vol: 0.15 },
        { midi: 72, delay: 0.18, dur: 0.55, vol: 0.16 },
        { midi: 76, delay: 0.27, dur: 0.65, vol: 0.17 },
        { midi: 79, delay: 0.36, dur: 0.85, vol: 0.17 },
        { midi: 83, delay: 0.46, dur: 0.95, vol: 0.14 },
        { midi: 84, delay: 0.56, dur: 1.3, vol: 0.19 },
      ];

      for (const n of arpeggio) {
        if (this.activeSfxVoices >= this.maxSfxVoices) break;
        const t = now + n.delay;
        const freq = midiToFreq(n.midi);
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        o1.type = 'triangle';
        o2.type = 'sine';
        o1.frequency.setValueAtTime(freq, t);
        o2.frequency.setValueAtTime(freq * 2, t);

        const g2 = ctx.createGain();
        g2.gain.value = 0.22;

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(3400, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(n.vol, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);

        o1.connect(filter);
        o2.connect(g2);
        g2.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        if (this.echoDelay) gain.connect(this.echoDelay);

        this.startTrackedOsc(o2, [o2, g2], t, t + n.dur + 0.05, now);
        this.startTrackedOsc(o1, [o1, o2, g2, filter, gain], t, t + n.dur + 0.05, now);
      }

      // Warm resonant major chord pad underneath
      const chord = [48, 55, 64, 67];
      for (const midi of chord) {
        if (this.activeSfxVoices >= this.maxSfxVoices) break;
        const t = now + 0.52;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), t);
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(dest);
        this.startTrackedOsc(osc, [osc, lp, gain], t, t + 1.5, now);
      }
    } catch {
      // Guard Web Audio synthesis errors
    }
  }

  /** Melancholic spooky game-over cadence when the Dream Hunter breaches your room! */
  public playDefeat(): void {
    try {
      if (this.activeSfxVoices >= this.maxSfxVoices) return;
      const nowMs = Date.now();
      if (nowMs - this.lastDefeatMs < 1500) return;
      const sfx = this.getSfxDest();
      if (!sfx) return;
      this.lastDefeatMs = nowMs;
      const { ctx, dest, now } = sfx;

      // Descending haunting music-box + organ cadence: A4 -> G#4 -> F4 -> E4 -> C4 -> A3
      const motif = [
        { midi: 69, delay: 0.0, dur: 0.45, vol: 0.15 },
        { midi: 68, delay: 0.22, dur: 0.45, vol: 0.14 },
        { midi: 65, delay: 0.44, dur: 0.5, vol: 0.15 },
        { midi: 64, delay: 0.66, dur: 0.65, vol: 0.16 },
        { midi: 60, delay: 0.92, dur: 0.75, vol: 0.15 },
        { midi: 57, delay: 1.18, dur: 1.35, vol: 0.18 },
      ];

      for (const n of motif) {
        if (this.activeSfxVoices >= this.maxSfxVoices) break;
        const t = now + n.delay;
        const freq = midiToFreq(n.midi);
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.linearRampToValueAtTime(freq * 0.992, t + n.dur); // subtle eerie detune droop

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1600, t);
        filter.frequency.exponentialRampToValueAtTime(520, t + n.dur);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(n.vol, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        if (this.echoDelay) gain.connect(this.echoDelay);

        this.startTrackedOsc(osc, [osc, filter, gain], t, t + n.dur + 0.05, now);
      }

      // Deep ominous low A minor organ/cello drone tail
      const lowChord = [45, 52, 57];
      for (const midi of lowChord) {
        if (this.activeSfxVoices >= this.maxSfxVoices) break;
        const t = now + 1.1;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(midi), t);
        lp.type = 'lowpass';
        lp.frequency.value = 520;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.085, t + 0.15);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(dest);
        this.startTrackedOsc(osc, [osc, lp, gain], t, t + 1.6, now);
      }
    } catch {
      // Guard Web Audio synthesis errors
    }
  }
}

// ============================================================================
// Exports
// ============================================================================

export const lyingFlatBgm = new LyingFlatBgmEngine();

/** Alias for consumers importing `lyingFlatAudio` for SFX or BGM control. */
export const lyingFlatAudio = lyingFlatBgm;

// Standalone procedural SFX helper exports delegating to the singleton
export const playCoinTick = (): void => lyingFlatBgm.playCoinTick();
export const playDoorUpgrade = (): void => lyingFlatBgm.playDoorUpgrade();
export const playBuild = (): void => lyingFlatBgm.playBuild();
export const playTurretShot = (kind: TurretShotKind = 'basic'): void =>
  lyingFlatBgm.playTurretShot(kind);
export const playDoorScratch = (): void => lyingFlatBgm.playDoorScratch();
export const playGhostRoar = (): void => lyingFlatBgm.playGhostRoar();
export const playAlarm = (): void => lyingFlatBgm.playAlarm();
export const playVictory = (): void => lyingFlatBgm.playVictory();
export const playDefeat = (): void => lyingFlatBgm.playDefeat();
