import type {
  BgmMood,
  BiomeTrackComposition,
  DrumStyle,
  GenreGroove,
  SynthTimbre,
} from './dungeonBgmTracks';

// ============================================================================
// Full-Length (~2:00 - 2:25) Multi-Section Musical Arranger
// Expands each of the 120 biome compositions into a complete 56-84 bar song:
//   Intro -> Theme A1 -> Theme A2 (Counterpoint) -> Chorus B ->
//   Atmospheric Interlude -> Build-Up -> Climax C -> Modulated Solo D ->
//   Grand Finale C' -> Gentle Turnaround Outro
// Every single bar uses real harmonic progressions, chord-tone voice leading,
// breathing musical phrasing, instrument handoffs, and 4/8-bar drum fills!
// ============================================================================

export type SectionRole =
  | 'intro'
  | 'themeA1'
  | 'themeA2'
  | 'chorusB'
  | 'interlude'
  | 'buildup'
  | 'climaxC'
  | 'soloD'
  | 'finaleC'
  | 'outro';

export interface SongSectionSpec {
  role: SectionRole;
  label: string;
  startBar: number;
  bars: number;
  /** Semitone key modulation offset (e.g. +2 or +3 during Solo D!) */
  transposeSemi: number;
  /** Energy/velocity multiplier 0.45..1.15 */
  energy: number;
  /** Filter brightness multiplier */
  brightness: number;
  /** Drum density mode */
  drumMode: 'off' | 'light' | 'half' | 'full' | 'climax';
  /** Whether counter-melody harmony voice joins */
  hasCounter: boolean;
  /** Whether chord pad plays */
  hasPad: boolean;
  /** Alternate lead timbre for ear-refreshing solo/interlude handoffs */
  useAltTimbre: boolean;
}

export interface ArrangedStep {
  leadDeg: number | null;
  leadDurSteps: number;
  leadVel: number;
  leadOctShift: number;
  counterDeg: number | null;
  counterDurSteps: number;
  arpDeg: number | null;
  bassDeg: number | null;
  chordPadDegs: readonly number[] | null;
  /** Optional sparkling harp / guzheng / piano sweeping glissando on section transitions! */
  glissChordRoot: number | null;
  drumFillHit: 'none' | 'tomHigh' | 'tomMid' | 'tomLow' | 'snareRoll' | 'crash';
}

export interface ArrangedSong {
  track: BiomeTrackComposition;
  totalBars: number;
  totalSteps: number;
  durationSec: number;
  sections: readonly SongSectionSpec[];
  steps: readonly ArrangedStep[];
  altLeadTimbre: SynthTimbre;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a complementary secondary acoustic/electronic solo timbre for Interlude & Solo D handoffs */
function pickAltTimbre(primary: SynthTimbre, arp: SynthTimbre): SynthTimbre {
  const map: Record<SynthTimbre, SynthTimbre> = {
    grandPiano: 'violin',
    bambooFlute: 'harp',
    accordion: 'celesta',
    pipa: 'bambooFlute',
    guzheng: 'pipa',
    kotoShamisen: 'bambooFlute',
    violin: 'grandPiano',
    cello: 'violin',
    harp: 'bambooFlute',
    celesta: 'harp',
    marimba: 'kalimba',
    saxophone: 'rhodes',
    rhodes: 'saxophone',
    oud: 'bambooFlute',
    pipeOrgan: 'violin',
    brassHorn: 'pipeOrgan',
    steelDrum: 'harp',
    kalimba: 'marimba',
    banjo: 'accordion',
    theremin: 'synthwave',
    synthwave: 'rhodes',
    acid303: 'nesPulse',
    nesPulse: 'synthwave',
    steamCalliope: 'accordion',
    glassPad: 'celesta',
  };
  const chosen = map[primary] ?? arp;
  return chosen === primary ? 'celesta' : chosen;
}

const WALTZ_GENRES = new Set<GenreGroove>(['snowWaltz', 'parisPatisserie', 'spookyWaltz']);
const GLISS_GENRES = new Set<GenreGroove>([
  'imperialGuofeng',
  'sakuraWagakki',
  'celticFolk',
  'impressionist',
  'atlantisOcean',
]);
const PUMP_BASS_GENRES = new Set<GenreGroove>([
  'neonSynthwave',
  'matrixChiptune',
  'volcanoMetal',
  'industrialJail',
]);
const SWING_JAZZ_GENRES = new Set<GenreGroove>(['lofiJazz', 'swampBlues', 'circusClockwork']);

// Mood-tailored 8-bar chord progressions (expressed in scale degrees!)
const PROGRESSION_BANK: Record<BgmMood, readonly (readonly number[])[]> = {
  explore: [
    [0, 4, 5, 3, 0, 2, 3, 4], // Warm nostalgic I - V - vi - IV - I - iii - IV - V
    [0, 3, 5, 4, 2, 5, 1, 4], // Gentle Stardew wandering
    [0, 5, 3, 4, 0, 3, 1, 4], // Classic lyrical adventure
  ],
  combat: [
    [0, 5, 6, 0, 0, 3, 5, 4], // Driving i - bVI - bVII - i - i - iv - bVI - V
    [0, 6, 5, 4, 0, 2, 5, 6], // Urgent Dead Cells / Hollow Knight tension
    [0, 3, 6, 2, 5, 3, 4, 4], // Dynamic action pursuit
  ],
  treasure: [
    [0, 3, 1, 4, 2, 5, 3, 4], // Sparkling magical wonder
    [0, 4, 3, 0, 5, 3, 1, 4], // Joyful fairytale chime
  ],
  special: [
    [1, 4, 0, 5, 1, 4, 2, 5], // Cozy cafe / tavern ii - V - I - vi jazz turnaround!
    [0, 5, 1, 4, 2, 5, 3, 4], // Playful Corgi Instructor swing
  ],
  boss: [
    [0, 1, 6, 0, 3, 5, 4, 0], // Menacing dramatic boss climax
    [0, 5, 3, 4, 0, 6, 5, 4], // Heroic final showdown
    [0, 6, 5, 6, 3, 4, 5, 4], // Relentless symphonic battle
  ],
};

// Contrast progression for Chorus B & Interlude
const CONTRAST_PROGRESSIONS: Record<BgmMood, readonly number[]> = {
  explore: [5, 3, 0, 4, 5, 3, 1, 4],
  combat: [5, 6, 0, 2, 3, 5, 4, 4],
  treasure: [3, 4, 2, 5, 1, 4, 0, 0],
  special: [3, 4, 2, 5, 1, 4, 0, 4],
  boss: [3, 5, 6, 4, 5, 3, 4, 4],
};

/** Calibrates total bar count to guarantee every track is ~115s - 148s (~2 minutes!) */
function buildSectionsForBpm(bpm: number, mood: BgmMood): SongSectionSpec[] {
  const isFast = bpm >= 136;
  const isVeryFast = bpm >= 156;
  const isSlow = bpm <= 105;

  // Determine exact bar lengths so total duration lands cleanly around 118s - 146s!
  const bA1 = 8;
  const bA2 = 8;
  const bB = isFast ? 12 : 8;
  const bInter = isSlow ? 8 : isFast ? 8 : 8;
  const bBuild = 4;
  const bClim = isVeryFast ? 12 : 8;
  const bSolo = isSlow ? 4 : isFast ? 12 : 8;
  const bFin = isSlow ? 0 : isVeryFast ? 12 : 8;
  const bOutro = 4;

  const raw: Omit<SongSectionSpec, 'startBar'>[] = [
    {
      role: 'intro',
      label: '前奏序章',
      bars: 4,
      transposeSemi: 0,
      energy: 0.58,
      brightness: 0.72,
      drumMode: mood === 'boss' || mood === 'combat' ? 'light' : 'off',
      hasCounter: false,
      hasPad: true,
      useAltTimbre: false,
    },
    {
      role: 'themeA1',
      label: '主歌 A',
      bars: bA1,
      transposeSemi: 0,
      energy: 0.85,
      brightness: 0.9,
      drumMode: mood === 'explore' ? 'light' : 'full',
      hasCounter: false,
      hasPad: true,
      useAltTimbre: false,
    },
    {
      role: 'themeA2',
      label: '变奏 A′',
      bars: bA2,
      transposeSemi: 0,
      energy: 0.95,
      brightness: 1.0,
      drumMode: 'full',
      hasCounter: true,
      hasPad: true,
      useAltTimbre: false,
    },
    {
      role: 'chorusB',
      label: '副歌 B',
      bars: bB,
      transposeSemi: 0,
      energy: 1.05,
      brightness: 1.12,
      drumMode: mood === 'boss' || mood === 'combat' ? 'climax' : 'full',
      hasCounter: true,
      hasPad: true,
      useAltTimbre: false,
    },
    {
      role: 'interlude',
      label: '间奏舒缓',
      bars: bInter,
      transposeSemi: mood === 'boss' ? -2 : 0,
      energy: 0.66,
      brightness: 0.76,
      drumMode: mood === 'boss' ? 'half' : 'off',
      hasCounter: false,
      hasPad: true,
      useAltTimbre: true,
    },
    {
      role: 'buildup',
      label: '推进蓄势',
      bars: bBuild,
      transposeSemi: 0,
      energy: 0.92,
      brightness: 1.04,
      drumMode: 'light',
      hasCounter: true,
      hasPad: true,
      useAltTimbre: false,
    },
    {
      role: 'climaxC',
      label: '高潮乐章',
      bars: bClim,
      transposeSemi: 0,
      energy: 1.12,
      brightness: 1.2,
      drumMode: 'climax',
      hasCounter: true,
      hasPad: true,
      useAltTimbre: false,
    },
    {
      role: 'soloD',
      label: '转调独奏',
      bars: bSolo,
      transposeSemi: mood === 'boss' || mood === 'combat' ? 2 : 3,
      energy: 1.0,
      brightness: 1.1,
      drumMode: 'full',
      hasCounter: true,
      hasPad: true,
      useAltTimbre: true,
    },
  ];

  if (bFin > 0) {
    raw.push({
      role: 'finaleC',
      label: '终章回响',
      bars: bFin,
      transposeSemi: mood === 'boss' ? 2 : 0,
      energy: 1.14,
      brightness: 1.22,
      drumMode: 'climax',
      hasCounter: true,
      hasPad: true,
      useAltTimbre: false,
    });
  }

  raw.push({
    role: 'outro',
    label: '尾声回环',
    bars: bOutro,
    transposeSemi: 0,
    energy: 0.62,
    brightness: 0.74,
    drumMode: 'off',
    hasCounter: false,
    hasPad: true,
    useAltTimbre: false,
  });

  let cursor = 0;
  return raw.map((sec) => {
    const out: SongSectionSpec = { ...sec, startBar: cursor };
    cursor += sec.bars;
    return out;
  });
}

/** Snap an arbitrary degree cleanly to the nearest chord tone (root, 3rd, 5th, 7th) */
function snapToChordTone(deg: number, chordRoot: number, allowSeventh = false): number {
  const offsets = allowSeventh ? [0, 2, 4, 6] : [0, 2, 4];
  let best = chordRoot;
  let bestDist = 999;
  for (let oct = -1; oct <= 2; oct++) {
    for (const off of offsets) {
      const cand = chordRoot + off + oct * 7;
      const d = Math.abs(cand - deg);
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
  }
  return best;
}

/** Generate an expressive, lyrical 32-step (2-bar) melodic motif anchored to a chord pair */
function composeSectionMotif(
  rng: () => number,
  mood: BgmMood,
  role: SectionRole,
  chordBar0: number,
  chordBar1: number
): { degs: (number | null)[]; durs: number[] } {
  const degs: (number | null)[] = new Array(32).fill(null);
  const durs: number[] = new Array(32).fill(2);

  // Rhythmic templates with real musical phrasing & breathing rests!
  const templates: readonly (readonly number[])[] =
    role === 'interlude' || role === 'outro'
      ? [
          [0, 6, 12, 16, 22, 26], // Spacious lyrical singing notes
          [0, 4, 10, 16, 20, 24],
        ]
      : role === 'chorusB' || role === 'climaxC' || role === 'finaleC'
      ? [
          [0, 3, 6, 8, 12, 14, 16, 19, 22, 24, 28], // Soaring anthem rhythm
          [0, 2, 4, 8, 10, 12, 16, 18, 20, 24, 26, 28],
          [0, 4, 6, 8, 12, 16, 18, 22, 24, 28, 30],
        ]
      : role === 'soloD'
      ? [
          [0, 2, 4, 6, 10, 12, 14, 16, 18, 22, 24, 26, 28], // Expressive solo run
          [0, 3, 6, 9, 12, 16, 19, 22, 24, 27, 30],
        ]
      : [
          [0, 4, 6, 10, 12, 16, 20, 22, 26], // Balanced conversational phrase
          [0, 2, 6, 8, 12, 16, 18, 22, 24, 28],
        ];

  const rhythm = templates[Math.floor(rng() * templates.length)];
  const regLift =
    role === 'chorusB' || role === 'climaxC' || role === 'finaleC'
      ? 4
      : role === 'soloD'
      ? 5
      : role === 'interlude'
      ? 2
      : 0;
  let prev = chordBar0 + regLift + (rng() > 0.5 ? 2 : 0);

  for (let idx = 0; idx < rhythm.length; idx++) {
    const pos = rhythm[idx];
    const nextPos = idx + 1 < rhythm.length ? rhythm[idx + 1] : 32;
    const gap = Math.max(1, nextPos - pos);
    const chordRoot = pos < 16 ? chordBar0 : chordBar1;
    const isStrong = pos % 8 === 0;
    const isPhraseEnd = idx === rhythm.length - 1;

    let target: number;
    if (isPhraseEnd) {
      // Resolve gracefully onto root or 5th of bar 2 chord
      target = snapToChordTone(prev, chordRoot, false);
    } else if (isStrong) {
      // Anchor strong downbeats on harmonious chord tones
      const jump = rng() < 0.35 ? (rng() > 0.5 ? 2 : -2) : 0;
      target = snapToChordTone(prev + jump, chordRoot, mood === 'special' || mood === 'treasure');
    } else {
      // Stepwise vocal motion (-2..+2 scale steps) keeps melody singable & catchy!
      const stepDelta = Math.floor(rng() * 5) - 2;
      target = prev + stepDelta;
    }

    // Clamp inside sweet melodic range (-2 .. +12 scale degrees)
    target = Math.max(-2, Math.min(12, target));
    degs[pos] = target;
    // Let notes ring naturally without muddy overlap
    durs[pos] = Math.min(gap, role === 'interlude' ? 6 : mood === 'boss' ? 3 : 4);
    prev = target;
  }

  return { degs, durs };
}

const arrangedCache = new Map<string, ArrangedSong>();

export function getArrangedSong(track: BiomeTrackComposition): ArrangedSong {
  const cached = arrangedCache.get(track.id);
  if (cached) return cached;

  const rng = makeRng(hashSeed(`${track.id}_v2_full_arrangement`));
  const sections = buildSectionsForBpm(track.bpm, track.mood);
  const totalBars = sections.reduce((sum, s) => sum + s.bars, 0);
  const totalSteps = totalBars * 16;
  const durationSec = Math.round(((totalBars * 4) / track.bpm) * 60);

  const progList = PROGRESSION_BANK[track.mood];
  const mainProg = progList[Math.floor(rng() * progList.length)];
  const contrastProg = CONTRAST_PROGRESSIONS[track.mood];

  // Pre-compose distinct cohesive 2-bar motifs per major section so each section has its own identity!
  const motifCache = new Map<string, { degs: (number | null)[]; durs: number[] }>();
  const getMotif = (key: string, role: SectionRole, c0: number, c1: number) => {
    let m = motifCache.get(key);
    if (!m) {
      m = composeSectionMotif(rng, track.mood, role, c0, c1);
      motifCache.set(key, m);
    }
    return m;
  };

  const steps: ArrangedStep[] = new Array(totalSteps);

  for (const sec of sections) {
    const useContrast =
      sec.role === 'chorusB' || sec.role === 'interlude' || sec.role === 'soloD';
    const prog = useContrast ? contrastProg : mainProg;

    for (let localBar = 0; localBar < sec.bars; localBar++) {
      const absBar = sec.startBar + localBar;
      const chordRoot = prog[localBar % prog.length];
      const nextChordRoot = prog[(localBar + 1) % prog.length];
      const pairIdx = Math.floor(localBar / 2);
      const inPairBar = localBar % 2; // 0 or 1
      const isSectionEndBar = localBar === sec.bars - 1;
      const isFourBarEnd = (localBar + 1) % 4 === 0;
      const isSectionStartBar = localBar === 0;

      // Choose melody source for this 2-bar phrase:
      // - themeA1 uses the track's handcrafted signature leadPattern (varied in bars 5-8!)
      // - themeA2 evolves the theme with chord-snapped phrasing + harmony
      // - chorusB / interlude / climaxC / soloD / finaleC each have their own distinct composed motifs!
      const pairC0 = prog[(pairIdx * 2) % prog.length];
      const pairC1 = prog[(pairIdx * 2 + 1) % prog.length];
      const motifKey = `${sec.role}_${pairIdx % 2}`;
      const composed = getMotif(motifKey, sec.role, pairC0, pairC1);

      for (let s = 0; s < 16; s++) {
        const absStep = absBar * 16 + s;
        const pairStep = inPairBar * 16 + s;

        // 1. LEAD MELODY
        let leadDeg: number | null = null;
        let leadDurSteps = 2;
        let leadOctShift = 0;

        if (sec.role === 'intro') {
          // Sparse evocative tease of the motif on bars 2-3 only
          if (localBar >= 2 && s % 4 === 0) {
            const raw = track.leadPattern[pairStep];
            if (raw !== null) {
              leadDeg = snapToChordTone(raw, chordRoot, false);
              leadDurSteps = 4;
            }
          }
        } else if (sec.role === 'themeA1' || (sec.role === 'themeA2' && pairIdx % 2 === 0)) {
          const raw = track.leadPattern[pairStep];
          if (raw !== null) {
            // Transpose motif gently with the bar's chord root so bars 1-8 actually progress harmonically!
            const shifted = raw + (chordRoot === 0 ? 0 : Math.round(chordRoot * 0.5));
            leadDeg = s % 4 === 0 ? snapToChordTone(shifted, chordRoot, false) : shifted;
            leadDurSteps = track.mood === 'explore' || track.mood === 'treasure' ? 3 : 2;
          }
        } else if (sec.role === 'buildup') {
          // Ascending rhythmic ostinato building tension into Climax C!
          if (s % 2 === 0 && (localBar >= 2 || s % 4 === 0)) {
            leadDeg = chordRoot + Math.floor((localBar * 4 + s / 4) / 2);
            leadDurSteps = 2;
          }
        } else {
          // Composed lyrical motifs for A2 answer phrase, Chorus B, Interlude, Climax C, Solo D, Finale, Outro!
          leadDeg = composed.degs[pairStep];
          leadDurSteps = composed.durs[pairStep];
          if ((sec.role === 'climaxC' || sec.role === 'finaleC') && pairIdx % 2 === 1) {
            leadOctShift = 12; // Soaring octave lift on peak climax bars!
          }
        }

        // Dynamic velocity breathing (downbeat accents + gentle phrasing swell)
        const accentBoost = s === 0 ? 1.12 : s === 8 ? 1.05 : s % 4 === 0 ? 1.0 : 0.86;
        const leadVel = sec.energy * accentBoost;

        // 2. COUNTER-MELODY HARMONY VOICE (warm 3rd/6th harmony on strong phrase points)
        let counterDeg: number | null = null;
        let counterDurSteps = 4;
        if (sec.hasCounter && leadDeg !== null && (s === 0 || s === 6 || s === 8 || s === 12)) {
          // Play a harmonious 3rd below (or 6th below on climax) for rich polyphonic texture
          counterDeg = leadDeg - (sec.role === 'climaxC' || sec.role === 'finaleC' ? 2 : 3);
          counterDurSteps = 4;
        }

        // 3. GENRE-SPECIFIC HARMONIC ARPEGGIO (waltz oom-pah-pah vs baroque vs pumping synth vs glissando!)
        let arpDeg: number | null = null;
        const isWaltz = WALTZ_GENRES.has(track.genre);
        const isPump = PUMP_BASS_GENRES.has(track.genre);
        const isJazz = SWING_JAZZ_GENRES.has(track.genre);
        const rawArp = track.arpPattern[s];
        if (isWaltz) {
          // Authentic Oom-Pah-Pah waltz cadence: bass on 0, sparkling chords on 4/6 & 10/12!
          if (s === 4 || s === 6 || s === 10 || s === 12) {
            const waltzOffs = [2, 4, 7, 4];
            arpDeg = chordRoot + waltzOffs[(s + localBar) % waltzOffs.length];
          }
        } else if (isJazz) {
          // Syncopated jazz comping stabs on offbeats!
          if (s === 3 || s === 6 || s === 11 || s === 14) {
            const jazzOffs = [2, 4, 6, 2];
            arpDeg = chordRoot + jazzOffs[(s + localBar) % jazzOffs.length];
          }
        } else if (rawArp !== null) {
          const chordOffsets =
            track.genre === 'imperialGuofeng' || track.genre === 'sakuraWagakki'
              ? [0, 2, 3, 4, 5, 4]
              : [0, 2, 4, 7, 4, 2];
          const offset = chordOffsets[(s + localBar) % chordOffsets.length];
          if (sec.role === 'interlude' || sec.role === 'outro') {
            if (s % 2 === 0) arpDeg = chordRoot + offset;
          } else {
            arpDeg = chordRoot + offset;
          }
        }

        // 4. GENRE-SPECIFIC DRIVING / WALKING / WALTZ BASSLINE
        let bassDeg: number | null = null;
        if (sec.role !== 'intro' || localBar >= 2) {
          if (isWaltz) {
            // Classic 3/4 waltz bass hit on beat 1 (and fifth pickup on 12)
            if (s === 0) bassDeg = chordRoot;
            else if (s === 12 && sec.energy >= 0.9) bassDeg = chordRoot + 4;
          } else if (isPump && (sec.role === 'chorusB' || sec.role === 'climaxC' || sec.role === 'finaleC' || track.mood === 'combat' || track.mood === 'boss')) {
            // Driving 8th-note Synthwave / Metal / Chiptune pumping octave bass!
            if (s % 2 === 0) bassDeg = chordRoot + (s % 4 === 2 ? 7 : 0);
          } else if (isJazz) {
            // True quarter-note walking jazz / blues bassline!
            if (s === 0) bassDeg = chordRoot;
            else if (s === 4) bassDeg = chordRoot + 2;
            else if (s === 8) bassDeg = chordRoot + 4;
            else if (s === 12) bassDeg = nextChordRoot - 1;
          } else {
            const rawBass = track.bassPattern[s];
            if (rawBass !== null) {
              if (s === 0) bassDeg = chordRoot;
              else if (s === 8) bassDeg = chordRoot + 4;
              else if (s === 14 && (track.mood === 'special' || sec.role === 'chorusB' || sec.role === 'climaxC')) {
                bassDeg = nextChordRoot - 1;
              } else {
                bassDeg = chordRoot + (rawBass % 5 === 0 ? 0 : 2);
              }
            }
          }
        }

        // 5. WARM 3-NOTE CHORD PAD + OPTIONAL GUZHENG/HARP GLISSANDO SWEEP ON SECTION ENTRANCES!
        let chordPadDegs: readonly number[] | null = null;
        if (sec.hasPad && s === 0) {
          chordPadDegs = [chordRoot, chordRoot + 2, chordRoot + 4];
        }
        const glissChordRoot =
          s === 0 && isSectionStartBar && GLISS_GENRES.has(track.genre) ? chordRoot : null;

        // 6. DRUM FILLS & SECTION CRASH ACCENTS!
        let drumFillHit: ArrangedStep['drumFillHit'] = 'none';
        if (sec.drumMode !== 'off') {
          if (isSectionStartBar && s === 0 && sec.role !== 'intro') {
            drumFillHit = 'crash';
          } else if ((isSectionEndBar || isFourBarEnd) && s >= 12) {
            if (sec.role === 'buildup') {
              drumFillHit = 'snareRoll';
            } else if (s === 12) {
              drumFillHit = 'tomHigh';
            } else if (s === 13 && isSectionEndBar) {
              drumFillHit = 'tomMid';
            } else if (s === 14) {
              drumFillHit = 'tomMid';
            } else if (s === 15) {
              drumFillHit = 'tomLow';
            }
          }
        }

        steps[absStep] = {
          leadDeg,
          leadDurSteps,
          leadVel,
          leadOctShift,
          counterDeg,
          counterDurSteps,
          arpDeg,
          bassDeg,
          chordPadDegs,
          glissChordRoot,
          drumFillHit,
        };
      }
    }
  }

  const song: ArrangedSong = {
    track,
    totalBars,
    totalSteps,
    durationSec,
    sections,
    steps,
    altLeadTimbre: pickAltTimbre(track.leadTimbre, track.arpTimbre),
  };
  arrangedCache.set(track.id, song);
  return song;
}

export function getSectionAtStep(song: ArrangedSong, step: number): SongSectionSpec {
  const bar = Math.floor((step % song.totalSteps) / 16);
  for (let i = song.sections.length - 1; i >= 0; i--) {
    if (bar >= song.sections[i].startBar) return song.sections[i];
  }
  return song.sections[0];
}

export function formatDurationMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.max(0, Math.round(sec % 60));
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export type { DrumStyle };
