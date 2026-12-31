import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CharacterConfig } from '../lib/character';
import { getCharacterSpriteCanvas, rect } from '../lib/pixelRenderer';
import { drawNb3ActionPose, drawNb3Sprite } from '../lib/nb3SpriteEngine';
import { resolvePlayerNb3ActionId, resolvePlayerNb3SpriteId } from '../lib/nb3Customization';
import { drawPixelfxEffect, type PixelfxEffectEntity } from '../lib/pixelfxKineticVfx';
import {
  emitKoiBurst,
  emitKoiElectricHit,
  emitKoiTrail,
  emitKoiVictoryShower,
  renderKoiParticles,
  spawnKoiParticle,
  updateKoiParticles,
  type KoiParticle,
} from '../lib/koiParticleEngine';
import { getTownHoneyCoins, tryAddTownHoneyCoins } from '../lib/townEconomy';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine } from '../lib/worldBgm';
import { useVisibilityPause } from '../lib/useVisibilityPause';
import { PixelArcadeCartridgeIcon } from './PixelArcadeIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

// ---------------------------------------------------------------------------
// Constants & Types
// ---------------------------------------------------------------------------

const CANVAS_W = 720;
const COMPACT_CANVAS_W = 380;
const COMPACT_OFFSET_X = (CANVAS_W - COMPACT_CANVAS_W) / 2;
const CANVAS_H = 520;
const BEST_SCORE_STORAGE_KEY = 'dongdong_rhythm_best_v1';
const AUDIO_OFFSET_STORAGE_KEY = 'dongdong_rhythm_offset_ms_v1';
const AUDIO_OFFSET_MIN_MS = -150;
const AUDIO_OFFSET_MAX_MS = 150;
const AUDIO_OFFSET_STEP_MS = 10;

// Judgment windows (ms)
const PERFECT_MS = 65;
const GREAT_MS = 125;
const GOOD_MS = 180;
const MISS_WINDOW_MS = 190;
const EARLY_MISS_MAX_MS = 225;

// Base score points (doubled in Fever Mode when combo >= 15)
const PERFECT_PTS = 300;
const GREAT_PTS = 180;
const GOOD_PTS = 80;
const FEVER_COMBO_THRESHOLD = 15;

// Highway geometry inside 720x520 canvas
const HW_TOP_Y = 34;
const HW_JUDGE_Y = 432;
const HW_BOTTOM_Y = 492;
const HW_TOP_LEFT = 228;
const HW_TOP_RIGHT = 492;
const HW_BOT_LEFT = 192;
const HW_BOT_RIGHT = 528;

const LEAD_IN_SEC = 1.65; // AudioContext lead-in so first beat is rock-solid

type SongId = 'sakura_stroll' | 'market_jazz' | 'zenith_finale';
type LaneIndex = 0 | 1 | 2 | 3;
type JudgmentType = 'PERFECT' | 'GREAT' | 'GOOD' | 'MISS';
type RankGrade = 'S' | 'A' | 'B' | 'C';
type GamePhase = 'select' | 'playing' | 'paused' | 'results';

interface LaneStyle {
  readonly lane: LaneIndex;
  readonly keyLabel: string;
  readonly keyCode: string;
  readonly name: string;
  readonly primary: string;
  readonly light: string;
  readonly dark: string;
  readonly rgbaFlash: string;
  readonly rgbaLane: string;
  readonly padBg: string;
  readonly padBorder: string;
  readonly padText: string;
}

const LANES: readonly LaneStyle[] = [
  {
    lane: 0,
    keyLabel: 'D',
    keyCode: 'KeyD',
    name: '天蓝',
    primary: '#38bdf8',
    light: '#bae6fd',
    dark: '#0369a1',
    rgbaFlash: 'rgba(56, 189, 248, 0.34)',
    rgbaLane: 'rgba(14, 165, 233, 0.08)',
    padBg: 'from-sky-500/25 to-sky-900/45',
    padBorder: 'border-sky-400/70',
    padText: 'text-sky-200',
  },
  {
    lane: 1,
    keyLabel: 'F',
    keyCode: 'KeyF',
    name: '翡翠',
    primary: '#34d399',
    light: '#a7f3d0',
    dark: '#047857',
    rgbaFlash: 'rgba(52, 211, 153, 0.34)',
    rgbaLane: 'rgba(16, 185, 129, 0.08)',
    padBg: 'from-emerald-500/25 to-emerald-900/45',
    padBorder: 'border-emerald-400/70',
    padText: 'text-emerald-200',
  },
  {
    lane: 2,
    keyLabel: 'J',
    keyCode: 'KeyJ',
    name: '琥珀',
    primary: '#fbbf24',
    light: '#fef08a',
    dark: '#b45309',
    rgbaFlash: 'rgba(251, 191, 36, 0.34)',
    rgbaLane: 'rgba(245, 158, 11, 0.08)',
    padBg: 'from-amber-500/25 to-amber-900/45',
    padBorder: 'border-amber-400/70',
    padText: 'text-amber-200',
  },
  {
    lane: 3,
    keyLabel: 'K',
    keyCode: 'KeyK',
    name: '蔷薇',
    primary: '#fb7185',
    light: '#fecdd3',
    dark: '#be123c',
    rgbaFlash: 'rgba(251, 113, 133, 0.34)',
    rgbaLane: 'rgba(244, 63, 94, 0.08)',
    padBg: 'from-rose-500/25 to-rose-900/45',
    padBorder: 'border-rose-400/70',
    padText: 'text-rose-200',
  },
] as const;

const FEVER_RAINBOW = [
  '#38bdf8',
  '#34d399',
  '#facc15',
  '#fb923c',
  '#f472b6',
  '#a78bfa',
];

interface SongBestRecord {
  score: number;
  accuracy: number;
  rank: RankGrade;
  maxCombo: number;
}

type BestRecordsMap = Partial<Record<SongId, SongBestRecord>>;

interface ScheduledAudioEvent {
  timeMs: number;
  melody?: {
    midi: number;
    durSec: number;
    wave: OscillatorType;
    gain: number;
    detune?: number;
  };
  harmony?: {
    midis: number[];
    durSec: number;
    wave: OscillatorType;
    gain: number;
  };
  bass?: {
    midi: number;
    durSec: number;
    wave: OscillatorType;
    gain: number;
  };
  drum?: 'kick' | 'snare' | 'hihat' | 'openhat' | 'clap' | 'chime';
  eqEnergy?: number;
}

interface BeatNote {
  id: number;
  lane: LaneIndex;
  timeMs: number;
  midi: number;
  isChord: boolean;
  judged: boolean;
  result?: JudgmentType;
}

interface SongDefinition {
  id: SongId;
  icon: PixelUiIconName;
  title: string;
  englishSub: string;
  difficulty: 'Easy' | 'Normal' | 'Hard';
  difficultyCn: string;
  bpm: number;
  durationSecLabel: string;
  clearBonus: number;
  approachMs: number;
  desc: string;
  accentHex: string;
  badgeClass: string;
  cardGrad: string;
  themeBgTop: string;
  themeBgMid: string;
  themeBgBot: string;
  starsColor: string;
}

const SONGS: readonly SongDefinition[] = [
  {
    id: 'sakura_stroll',
    icon: 'spring',
    title: '樱花狐社漫步',
    englishSub: 'Sakura Shrine Pentatonic',
    difficulty: 'Easy',
    difficultyCn: '入门 · Easy',
    bpm: 104,
    durationSecLabel: '40s',
    clearBonus: 25,
    approachMs: 1620,
    desc: '悠扬温柔的五声樱花旋律，舒缓单键节拍，轻松上手拿 S 评价！',
    accentHex: '#f472b6',
    badgeClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
    cardGrad: 'from-[#361626] via-[#26121d] to-[#170e14]',
    themeBgTop: '#1c102b',
    themeBgMid: '#2b163c',
    themeBgBot: '#130c22',
    starsColor: '#fbcfe8',
  },
  {
    id: 'market_jazz',
    icon: 'jukebox',
    title: '夜市霓虹爵士',
    englishSub: 'Night Market Neon Swing',
    difficulty: 'Normal',
    difficultyCn: '进阶 · Normal',
    bpm: 122,
    durationSecLabel: '45s',
    clearBonus: 50,
    approachMs: 1360,
    desc: '跃动切分音与漫步贝斯，穿插俏皮双押和弦，点亮灯火夜市！',
    accentHex: '#fbbf24',
    badgeClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    cardGrad: 'from-[#38210f] via-[#28180d] to-[#18100b]',
    themeBgTop: '#161028',
    themeBgMid: '#29172e',
    themeBgBot: '#0f1022',
    starsColor: '#fde68a',
  },
  {
    id: 'zenith_finale',
    icon: 'star',
    title: '星穹终曲',
    englishSub: 'Celestial Chiptune Anthem',
    difficulty: 'Hard',
    difficultyCn: '高能 · Hard',
    bpm: 142,
    durationSecLabel: '50s',
    clearBonus: 95,
    approachMs: 1120,
    desc: '高燃8-bit星穹史诗终曲，疾走楼梯连打与重拍双押瀑流全开！',
    accentHex: '#38bdf8',
    badgeClass: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
    cardGrad: 'from-[#281d34] via-[#1d1527] to-[#15101c]',
    themeBgTop: '#080e24',
    themeBgMid: '#13183d',
    themeBgBot: '#090b1c',
    starsColor: '#bae6fd',
  },
] as const;

interface StarburstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingCallout {
  text: string;
  subText: string;
  timingText?: 'EARLY' | 'LATE';
  timingColor?: string;
  color: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface StagePetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  color: string;
}

interface MascotNoteIcon {
  x: number;
  y: number;
  vy: number;
  char: string;
  color: string;
  life: number;
  maxLife: number;
}

interface RunResults {
  songId: SongId;
  score: number;
  accuracy: number;
  rank: RankGrade;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  totalNotes: number;
  isFullCombo: boolean;
  isNewBest: boolean;
  baseCoins: number;
  bonusCoins: number;
  totalCoinsEarned: number;
  creditFailed?: boolean;
  recordSaveFailed?: boolean;
}

interface LiveHudSnapshot {
  phase: GamePhase;
  score: number;
  combo: number;
  maxCombo: number;
  accuracy: number;
  fever: boolean;
  progress: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  totalNotes: number;
}

interface RuntimeEngineState {
  phase: GamePhase;
  song: SongDefinition;
  notes: BeatNote[];
  audioEvents: ScheduledAudioEvent[];
  nextAudioIdx: number;
  nextMissCheckIdx: number;
  durationMs: number;
  beatMs: number;
  songTimeMs: number;
  audioOffsetMs: number;
  score: number;
  combo: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  laneDown: [boolean, boolean, boolean, boolean];
  laneFlash: [number, number, number, number];
  laneMissShake: [number, number, number, number];
  particles: StarburstParticle[];
  koiParticles: KoiParticle[];
  trailAccum: number;
  pixelfxList: PixelfxEffectEntity[];
  callouts: FloatingCallout[];
  mascotNotes: MascotNoteIcon[];
  stagePetals: StagePetal[];
  eqBars: number[];
  mascotBounce: number;
  mascotHappyTimer: number;
  mascotMissTimer: number;
  feverFlash: number;
  resultsCredited: boolean;
  seedCounter: number;
}

// ---------------------------------------------------------------------------
// Storage & Grading Helpers
// ---------------------------------------------------------------------------

function loadBestRecords(): BestRecordsMap {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: BestRecordsMap = {};
    const validIds: SongId[] = ['sakura_stroll', 'market_jazz', 'zenith_finale'];
    for (const id of validIds) {
      const entry = (parsed as Record<string, unknown>)[id];
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const obj = entry as Record<string, unknown>;
        const score = typeof obj.score === 'number' && Number.isFinite(obj.score) ? Math.max(0, Math.floor(obj.score)) : 0;
        const accuracy =
          typeof obj.accuracy === 'number' && Number.isFinite(obj.accuracy)
            ? Math.max(0, Math.min(100, obj.accuracy))
            : 0;
        const maxCombo =
          typeof obj.maxCombo === 'number' && Number.isFinite(obj.maxCombo) ? Math.max(0, Math.floor(obj.maxCombo)) : 0;
        const rank: RankGrade =
          obj.rank === 'S' || obj.rank === 'A' || obj.rank === 'B' || obj.rank === 'C' ? obj.rank : 'C';
        if (score > 0 || accuracy > 0) {
          out[id] = { score, accuracy, rank, maxCombo };
        }
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveBestRecords(records: BestRecordsMap): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, JSON.stringify(records));
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {
        // ignore dispatch errors
      }
    }
    return true;
  } catch {
    // Ignore storage quota errors gracefully
    return false;
  }
}

function clampAudioOffsetMs(value: number): number {
  const stepped = Math.round(value / AUDIO_OFFSET_STEP_MS) * AUDIO_OFFSET_STEP_MS;
  return Math.max(AUDIO_OFFSET_MIN_MS, Math.min(AUDIO_OFFSET_MAX_MS, stepped));
}

function loadAudioOffsetMs(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(AUDIO_OFFSET_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0;
    return clampAudioOffsetMs(parsed);
  } catch {
    return 0;
  }
}

function saveAudioOffsetMs(offsetMs: number): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(AUDIO_OFFSET_STORAGE_KEY, String(clampAudioOffsetMs(offsetMs)));
    return true;
  } catch {
    // Ignore storage quota / private mode errors
    return false;
  }
}

function computeAccuracy(perfect: number, great: number, good: number, miss: number): number {
  const total = perfect + great + good + miss;
  if (total === 0) return 100;
  const weighted = perfect * 1.0 + great * 0.75 + good * 0.45;
  return Math.round((weighted / total) * 1000) / 10;
}

function computeRank(accuracy: number): RankGrade {
  if (accuracy >= 92) return 'S';
  if (accuracy >= 80) return 'A';
  if (accuracy >= 65) return 'B';
  return 'C';
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ---------------------------------------------------------------------------
// Song & Synchronized Beatmap Synthesis Builders
// ---------------------------------------------------------------------------

interface BuiltSongChart {
  notes: BeatNote[];
  audioEvents: ScheduledAudioEvent[];
  durationMs: number;
  beatMs: number;
}

function markChordsAndSort(rawNotes: Omit<BeatNote, 'id' | 'isChord' | 'judged'>[]): BeatNote[] {
  const sorted = [...rawNotes].sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane);
  const deduped: Omit<BeatNote, 'id' | 'isChord' | 'judged'>[] = [];
  for (const n of sorted) {
    const dup = deduped.some(
      (existing) => existing.lane === n.lane && Math.abs(existing.timeMs - n.timeMs) < 55
    );
    if (!dup) deduped.push(n);
  }
  return deduped.map((n, idx) => {
    const isChord = deduped.some(
      (other, oIdx) => oIdx !== idx && Math.abs(other.timeMs - n.timeMs) < 12
    );
    return {
      ...n,
      id: idx + 1,
      isChord,
      judged: false,
    };
  });
}

function buildSakuraStroll(): BuiltSongChart {
  const bpm = 104;
  const beatMs = 60000 / bpm;
  const beatSec = beatMs / 1000;
  const audioEvents: ScheduledAudioEvent[] = [];
  const rawNotes: Omit<BeatNote, 'id' | 'isChord' | 'judged'>[] = [];

  // 4-beat count-in chime (beats 0..3)
  for (let b = 0; b < 4; b++) {
    audioEvents.push({
      timeMs: b * beatMs,
      drum: b === 0 ? 'chime' : 'hihat',
      melody: b === 0 ? { midi: 81, durSec: beatSec * 0.45, wave: 'sine', gain: 0.09 } : undefined,
      eqEnergy: 0.35,
    });
  }

  // F major pentatonic (F4=65, G4=67, A4=69, C5=72, D5=74, F5=77, G5=79, A5=81)
  // 16 bars (beats 4..67), ~40s total
  const chordProg: Array<{ bass: number; triad: number[] }> = [
    { bass: 53, triad: [65, 69, 72] }, // F
    { bass: 50, triad: [62, 65, 69] }, // Dm
    { bass: 46, triad: [58, 62, 65] }, // Bb
    { bass: 48, triad: [60, 64, 67] }, // C
  ];

  // Expressive gentle melodic phrases (each bar = 4 beats; entries = [beatOffset, midi, lane, durBeats])
  const phraseA: Array<Array<[number, number, LaneIndex, number]>> = [
    [
      [0, 72, 1, 1],
      [1, 74, 2, 1],
      [2, 77, 3, 1.5],
      [3.5, 74, 2, 0.5],
    ],
    [
      [0, 72, 1, 1],
      [1, 69, 0, 1],
      [2, 67, 0, 1],
      [3, 69, 1, 1],
    ],
    [
      [0, 74, 2, 1],
      [1, 72, 1, 1],
      [2, 69, 0, 1],
      [3, 72, 1, 1],
    ],
    [
      [0, 67, 0, 1],
      [1, 69, 1, 1],
      [2, 72, 2, 1.8],
    ],
  ];

  const phraseB: Array<Array<[number, number, LaneIndex, number]>> = [
    [
      [0, 77, 3, 1],
      [1, 79, 3, 0.5],
      [1.5, 77, 2, 0.5],
      [2, 74, 1, 1],
      [3, 72, 0, 1],
    ],
    [
      [0, 74, 1, 1],
      [1, 77, 2, 1],
      [2, 81, 3, 1.5],
      [3.5, 79, 2, 0.5],
    ],
    [
      [0, 77, 2, 1],
      [1, 74, 1, 1],
      [2, 72, 0, 0.5],
      [2.5, 74, 1, 0.5],
      [3, 77, 2, 1],
    ],
    [
      [0, 79, 3, 1],
      [1, 77, 2, 1],
      [2, 74, 1, 1],
      [3, 72, 0, 1],
    ],
  ];

  const phraseOutro: Array<Array<[number, number, LaneIndex, number]>> = [
    [
      [0, 72, 0, 1],
      [1, 74, 1, 1],
      [2, 77, 2, 1],
      [3, 81, 3, 1],
    ],
    [
      [0, 79, 2, 1],
      [1, 77, 1, 1],
      [2, 74, 0, 1.5],
    ],
    [
      [0, 72, 1, 1],
      [1, 74, 2, 1],
      [2, 77, 3, 1],
      [3, 74, 2, 1],
    ],
    [
      [0, 72, 1, 1],
      [1, 69, 0, 1],
      [2, 77, 3, 2.2],
    ],
  ];

  const sections = [phraseA, phraseA, phraseB, phraseOutro];

  for (let bar = 0; bar < 16; bar++) {
    const barStartBeat = 4 + bar * 4;
    const chord = chordProg[bar % 4];
    const secIdx = Math.floor(bar / 4);
    const barPhrase = sections[secIdx][bar % 4];

    // Warm backing bass + soft sakura chimes + gentle drums
    for (let b = 0; b < 4; b++) {
      const tMs = (barStartBeat + b) * beatMs;
      audioEvents.push({
        timeMs: tMs,
        bass: b === 0 || b === 2 ? { midi: chord.bass, durSec: beatSec * 1.7, wave: 'triangle', gain: 0.14 } : undefined,
        harmony:
          b === 0
            ? { midis: chord.triad, durSec: beatSec * 3.4, wave: 'sine', gain: 0.055 }
            : b === 2 && secIdx >= 1
            ? { midis: [chord.triad[1], chord.triad[2]], durSec: beatSec * 1.4, wave: 'triangle', gain: 0.04 }
            : undefined,
        drum: b === 0 ? 'kick' : b === 2 ? (secIdx >= 1 ? 'snare' : 'hihat') : 'hihat',
        eqEnergy: b === 0 ? 0.72 : b === 2 ? 0.55 : 0.28,
      });
    }

    // Melody + Beatmap notes (strictly gentle single notes)
    for (const [offset, midi, lane, durBeats] of barPhrase) {
      // On very first pass (bar 0..3), skip the 0.5 pickup to keep opening ultra gentle
      const tMs = (barStartBeat + offset) * beatMs;
      const isPickup = offset % 1 !== 0;
      audioEvents.push({
        timeMs: tMs,
        melody: {
          midi,
          durSec: beatSec * durBeats * 0.92,
          wave: secIdx === 2 ? 'triangle' : 'sine',
          gain: 0.16,
        },
        eqEnergy: 0.65,
      });
      if (!(bar < 4 && isPickup)) {
        rawNotes.push({ lane, timeMs: tMs, midi });
      }
    }
  }

  // Final sparkling resolve chime at beat 68
  audioEvents.push({
    timeMs: 68 * beatMs,
    harmony: { midis: [65, 69, 72, 77], durSec: beatSec * 2.4, wave: 'sine', gain: 0.085 },
    drum: 'chime',
    eqEnergy: 0.85,
  });

  audioEvents.sort((a, b) => a.timeMs - b.timeMs);
  const notes = markChordsAndSort(rawNotes);
  const durationMs = 70 * beatMs; // ~40.4s
  return { notes, audioEvents, durationMs, beatMs };
}

function buildMarketJazz(): BuiltSongChart {
  const bpm = 122;
  const beatMs = 60000 / bpm;
  const beatSec = beatMs / 1000;
  const audioEvents: ScheduledAudioEvent[] = [];
  const rawNotes: Omit<BeatNote, 'id' | 'isChord' | 'judged'>[] = [];

  // 4-beat swing count-in
  for (let b = 0; b < 4; b++) {
    audioEvents.push({
      timeMs: b * beatMs,
      drum: b % 2 === 0 ? 'hihat' : 'clap',
      eqEnergy: 0.4,
    });
  }

  // Walking jazz bass & 7th chords in G minor / Bb major (22 bars = 88 beats, total ~46s)
  const barsMeta: Array<{ walking: [number, number, number, number]; chord: number[] }> = [
    { walking: [43, 45, 46, 48], chord: [58, 62, 65, 69] }, // Gm9
    { walking: [48, 50, 52, 48], chord: [60, 64, 67, 70] }, // C7
    { walking: [41, 43, 45, 48], chord: [57, 60, 64, 67] }, // Fmaj9
    { walking: [46, 45, 43, 41], chord: [58, 62, 65, 69] }, // Bbmaj7
    { walking: [39, 43, 46, 48], chord: [58, 63, 67, 70] }, // Ebmaj7
    { walking: [50, 48, 45, 42], chord: [60, 63, 66, 69] }, // D7b9
  ];

  // Note patterns: [beatOffset, midi, lanes[], durBeats]
  const jazzPatterns: Array<Array<[number, number, LaneIndex[], number]>> = [
    // 0: Swing Groove A
    [
      [0, 67, [0], 0.7],
      [1, 70, [1], 0.6],
      [1.62, 72, [2], 0.4],
      [2, 74, [3], 0.9],
      [3, 72, [2], 0.8],
    ],
    // 1: Neon Syncopation
    [
      [0, 74, [2], 0.6],
      [0.62, 72, [1], 0.4],
      [1.5, 70, [0], 0.5],
      [2, 72, [1, 3], 0.9], // Twin chord accent!
      [3, 74, [2], 0.8],
    ],
    // 2: Brass Call & Twin Drop
    [
      [0, 77, [0, 3], 0.85], // Wide twin chord!
      [1, 74, [2], 0.5],
      [1.62, 72, [1], 0.4],
      [2, 70, [0], 0.5],
      [2.62, 72, [1], 0.4],
      [3, 74, [2], 0.8],
    ],
    // 3: Blue Note Run
    [
      [0, 79, [3], 0.5],
      [0.62, 77, [2], 0.4],
      [1, 74, [1], 0.5],
      [1.62, 73, [0], 0.4], // Db blue note!
      [2, 72, [1], 0.6],
      [3, 70, [0, 2], 0.9], // Twin chord
    ],
    // 4: Playful Lantern Bounce
    [
      [0, 70, [0], 0.5],
      [0.5, 72, [1], 0.5],
      [1, 74, [2], 0.5],
      [1.5, 77, [3], 0.5],
      [2, 79, [1, 3], 0.9],
      [3, 77, [2], 0.5],
      [3.62, 74, [1], 0.35],
    ],
    // 5: Turnaround Swing
    [
      [0, 75, [2], 0.6],
      [1, 74, [1], 0.5],
      [1.62, 72, [0], 0.4],
      [2, 74, [0, 2], 0.8],
      [3, 78, [1, 3], 0.9],
    ],
  ];

  const patternSeq = [
    0, 0, 1, 2, // Intro groove (bars 0..3)
    0, 1, 3, 2, // Verse A (bars 4..7)
    4, 2, 3, 5, // Neon Chorus 1 (bars 8..11)
    0, 4, 1, 3, // Solo Break (bars 12..15)
    4, 2, 3, 4, // Big Band Chorus 2 (bars 16..19)
    2, 5,       // Grand Jazz Outro (bars 20..21)
  ];

  for (let bar = 0; bar < patternSeq.length; bar++) {
    const barStartBeat = 4 + bar * 4;
    const harmonic = barsMeta[bar % barsMeta.length];
    const pat = jazzPatterns[patternSeq[bar]];

    // Walking bass + swing ride + Rhodes comping
    for (let b = 0; b < 4; b++) {
      const tMs = (barStartBeat + b) * beatMs;
      audioEvents.push({
        timeMs: tMs,
        bass: { midi: harmonic.walking[b], durSec: beatSec * 0.85, wave: 'triangle', gain: 0.16 },
        harmony:
          b === 0
            ? { midis: harmonic.chord, durSec: beatSec * 0.65, wave: 'triangle', gain: 0.055 }
            : undefined,
        drum: b === 0 ? 'kick' : b === 1 || b === 3 ? 'snare' : 'hihat',
        eqEnergy: b === 0 ? 0.8 : b === 1 || b === 3 ? 0.65 : 0.35,
      });

      // Swung offbeat ride hi-hat
      if (b === 1 || b === 3) {
        audioEvents.push({
          timeMs: (barStartBeat + b + 0.62) * beatMs,
          drum: 'openhat',
          eqEnergy: 0.32,
        });
      }
      // Jazzy syncopated Rhodes comp stab on beat 2.62
      if (b === 2) {
        audioEvents.push({
          timeMs: (barStartBeat + 2.62) * beatMs,
          harmony: { midis: harmonic.chord, durSec: beatSec * 0.5, wave: 'sine', gain: 0.05 },
          eqEnergy: 0.42,
        });
      }
    }

    // Lead melody + beatmap notes
    for (const [offset, midi, lanes, durBeats] of pat) {
      const tMs = (barStartBeat + offset) * beatMs;
      // Keep first 2 bars single-note warmup before introducing twin chords
      const activeLanes = bar < 2 ? [lanes[0]] : lanes;
      audioEvents.push({
        timeMs: tMs,
        melody: {
          midi,
          durSec: beatSec * durBeats,
          wave: activeLanes.length > 1 ? 'sawtooth' : 'square',
          gain: activeLanes.length > 1 ? 0.095 : 0.085,
          detune: activeLanes.length > 1 ? 6 : 0,
        },
        eqEnergy: activeLanes.length > 1 ? 0.92 : 0.68,
      });
      for (const lane of activeLanes) {
        rawNotes.push({ lane, timeMs: tMs, midi });
      }
    }
  }

  // Final big-band jazz hit at beat 92
  const endMs = (4 + patternSeq.length * 4) * beatMs;
  audioEvents.push({
    timeMs: endMs,
    harmony: { midis: [55, 58, 62, 65, 69], durSec: beatSec * 2.0, wave: 'triangle', gain: 0.09 },
    bass: { midi: 43, durSec: beatSec * 2.0, wave: 'triangle', gain: 0.18 },
    drum: 'chime',
    eqEnergy: 1.0,
  });
  rawNotes.push({ lane: 0, timeMs: endMs, midi: 74 });
  rawNotes.push({ lane: 3, timeMs: endMs, midi: 79 });

  audioEvents.sort((a, b) => a.timeMs - b.timeMs);
  const notes = markChordsAndSort(rawNotes);
  const durationMs = endMs + 2.4 * beatMs; // ~46.5s
  return { notes, audioEvents, durationMs, beatMs };
}

function buildZenithFinale(): BuiltSongChart {
  const bpm = 142;
  const beatMs = 60000 / bpm;
  const beatSec = beatMs / 1000;
  const audioEvents: ScheduledAudioEvent[] = [];
  const rawNotes: Omit<BeatNote, 'id' | 'isChord' | 'judged'>[] = [];

  // 4-beat energetic arcade count-in
  for (let b = 0; b < 4; b++) {
    audioEvents.push({
      timeMs: b * beatMs,
      drum: b === 3 ? 'snare' : 'hihat',
      melody: { midi: b === 3 ? 74 : 69, durSec: beatSec * 0.25, wave: 'square', gain: 0.075 },
      eqEnergy: 0.5,
    });
  }

  // 28 bars (beats 4..115) in D minor -> final 4 bars key-lift +2 semitones to E minor! (~50s)
  const chordCycle = [
    { root: 50, triad: [62, 65, 69] }, // Dm
    { root: 46, triad: [58, 62, 65] }, // Bb
    { root: 41, triad: [53, 57, 60] }, // F
    { root: 48, triad: [60, 64, 67] }, // C
  ];

  // Heroic chiptune phrase templates (offsets in beats, midi relative to Dm before transpose)
  const hardPhrases: Array<Array<[number, number, LaneIndex[], number]>> = [
    // 0: Opening Starlight Cascade
    [
      [0, 74, [0], 0.45],
      [0.5, 76, [1], 0.45],
      [1, 77, [2], 0.45],
      [1.5, 81, [3], 0.45],
      [2, 79, [2], 0.45],
      [2.5, 77, [1], 0.45],
      [3, 76, [0], 0.8],
    ],
    // 1: Driving Syncopated Anthem
    [
      [0, 74, [0, 3], 0.6],
      [1, 77, [2], 0.4],
      [1.5, 79, [3], 0.4],
      [2, 81, [1, 2], 0.6],
      [3, 79, [2], 0.4],
      [3.5, 77, [1], 0.4],
    ],
    // 2: Rapid 4-Lane Staircase Up-Down
    [
      [0, 69, [0], 0.35],
      [0.5, 72, [1], 0.35],
      [1, 74, [2], 0.35],
      [1.5, 77, [3], 0.35],
      [2, 81, [3], 0.35],
      [2.5, 77, [2], 0.35],
      [3, 74, [1], 0.35],
      [3.5, 72, [0], 0.35],
    ],
    // 3: Zenith Chord Drops
    [
      [0, 81, [0, 2], 0.55],
      [0.5, 79, [1], 0.35],
      [1, 77, [1, 3], 0.55],
      [1.5, 76, [2], 0.35],
      [2, 74, [0, 3], 0.7],
      [3, 76, [1], 0.4],
      [3.5, 77, [2], 0.4],
    ],
    // 4: Starfield Arpeggio Burst
    [
      [0, 77, [3], 0.35],
      [0.5, 74, [2], 0.35],
      [1, 72, [1], 0.35],
      [1.5, 74, [2], 0.35],
      [2, 77, [3], 0.35],
      [2.5, 81, [1, 3], 0.45],
      [3, 84, [0, 2], 0.45],
      [3.5, 81, [1], 0.4],
    ],
    // 5: Heroic Bridge Gallop
    [
      [0, 74, [0, 1], 0.5],
      [1, 77, [2, 3], 0.5],
      [1.5, 79, [2], 0.35],
      [2, 81, [0, 3], 0.55],
      [2.5, 79, [1], 0.35],
      [3, 77, [2], 0.35],
      [3.5, 81, [3], 0.4],
    ],
  ];

  const hardSeq = [
    0, 2, 0, 1, // Overture (0..3)
    1, 2, 3, 0, // Verse A (4..7)
    5, 3, 2, 5, // Bridge Build-up (8..11)
    1, 3, 4, 2, // Chorus 1 (12..15)
    3, 4, 5, 1, // Chorus 2 (16..19)
    2, 4, 2, 3, // Starfield Solo (20..23)
    3, 4, 5, 3, // Key-Lift Grand Finale (+2 semitones!) (24..27)
  ];

  for (let bar = 0; bar < hardSeq.length; bar++) {
    const barStartBeat = 4 + bar * 4;
    const transpose = bar >= 24 ? 2 : 0; // Epic +2 semitone key-lift finale!
    const chord = chordCycle[bar % 4];
    const pat = hardPhrases[hardSeq[bar]];

    // Driving 8th-note octave chiptune bass + arcade percussion
    for (let step = 0; step < 8; step++) {
      const b = step * 0.5;
      const tMs = (barStartBeat + b) * beatMs;
      const bassMidi = chord.root + transpose + (step % 2 === 1 ? 12 : 0);
      const isKick = step === 0 || step === 4 || (bar >= 12 && step === 6);
      const isSnare = step === 2 || step === 6;

      audioEvents.push({
        timeMs: tMs,
        bass: { midi: bassMidi, durSec: beatSec * 0.42, wave: 'sawtooth', gain: 0.085 },
        harmony:
          step === 0 || step === 4
            ? {
                midis: chord.triad.map((m) => m + transpose),
                durSec: beatSec * 1.4,
                wave: 'triangle',
                gain: 0.048,
              }
            : undefined,
        drum: isKick ? 'kick' : isSnare ? 'snare' : 'hihat',
        eqEnergy: isKick ? 0.9 : isSnare ? 0.78 : 0.35,
      });
    }

    // Lead chiptune melody + beatmap notes
    for (const [offset, baseMidi, lanes, durBeats] of pat) {
      const midi = baseMidi + transpose;
      const tMs = (barStartBeat + offset) * beatMs;
      audioEvents.push({
        timeMs: tMs,
        melody: {
          midi,
          durSec: beatSec * durBeats,
          wave: 'square',
          gain: lanes.length > 1 ? 0.11 : 0.095,
          detune: lanes.length > 1 ? 8 : 0,
        },
        eqEnergy: lanes.length > 1 ? 1.0 : 0.75,
      });
      for (const lane of lanes) {
        rawNotes.push({ lane, timeMs: tMs, midi });
      }
    }
  }

  // Heroic final double-chord crash at beat 116
  const endMs = (4 + hardSeq.length * 4) * beatMs;
  audioEvents.push({
    timeMs: endMs,
    harmony: { midis: [64, 67, 71, 76, 83], durSec: beatSec * 2.6, wave: 'square', gain: 0.07 },
    bass: { midi: 52, durSec: beatSec * 2.6, wave: 'sawtooth', gain: 0.11 },
    drum: 'chime',
    eqEnergy: 1.0,
  });
  rawNotes.push({ lane: 0, timeMs: endMs, midi: 76 });
  rawNotes.push({ lane: 3, timeMs: endMs, midi: 83 });

  audioEvents.sort((a, b) => a.timeMs - b.timeMs);
  const notes = markChordsAndSort(rawNotes);
  const durationMs = endMs + 2.8 * beatMs; // ~50.3s
  return { notes, audioEvents, durationMs, beatMs };
}

function buildSongChart(songId: SongId): BuiltSongChart {
  if (songId === 'sakura_stroll') return buildSakuraStroll();
  if (songId === 'market_jazz') return buildMarketJazz();
  return buildZenithFinale();
}

// ---------------------------------------------------------------------------
// Dedicated Low-Latency Web Audio Synth Engine (Zero external MP3s!)
// ---------------------------------------------------------------------------

class RhythmAudioController {
  private static readonly MAX_VOICES = 16;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxVolumeCleanup: (() => void) | null = null;
  private songStartAudioTime = 0;
  private needsClockSync = false;
  private paused = false;
  private muted = false;
  private activeVoices = 0;
  private lastHitSfxAt = -Infinity;
  private lastEmptyTapAt = -Infinity;
  private activeScheduledVoices = new Set<{
    source: AudioScheduledSourceNode;
    gain: GainNode;
    startTime: number;
    release: () => void;
  }>();
  private pendingFlushReleases = new Map<number, () => void>();

  private isCtxResumable(ctx: AudioContext): boolean {
    return ctx.state === 'suspended' || (ctx.state as string) === 'interrupted';
  }

  private computeSfxGain(): number {
    if (this.muted || soundEngine.isSfxMuted()) return 0;
    const vol = soundEngine.getEffectiveSfxVolume();
    if (!Number.isFinite(vol) || vol <= 0.001) return 0;
    return Math.min(1, Math.max(0, vol));
  }

  private syncSfxGain(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      this.sfxGain.gain.setTargetAtTime(this.computeSfxGain(), this.ctx.currentTime, 0.012);
    } catch {
      // Guard AudioContext teardown races (InvalidStateError)
    }
  }

  private isExternallyMuted(st: ReturnType<typeof worldBgmEngine.getStatus>): boolean {
    // 'arcade_hub' is FurryRhythmModal's own parent overlay lock in CabinPage,
    // and 'rf_bard' is the Magic Shop ambient room BGM which yields to modals;
    // only silence when a different competing external BGM/background owner is active.
    const sources = st.externalMuteSources ?? [];
    return sources.some(
      (src) => src !== 'furry_rhythm' && src !== 'arcade_hub' && src !== 'rf_bard'
    );
  }

  public initAndStart(): AudioContext | null {
    this.dispose();
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    let ctx: AudioContext | null = null;
    let master: GainNode;
    let compressor: DynamicsCompressorNode | null = null;
    let sfxGain: GainNode;
    let buffer: AudioBuffer;
    try {
      ctx = new AudioCtx();
      master = ctx.createGain();
      const st = worldBgmEngine.getStatus();
      const g = this.muted || st.muted || this.isExternallyMuted(st) ? 0 : 0.78 * st.volume;
      master.gain.setValueAtTime(g, ctx.currentTime);

      sfxGain = ctx.createGain();
      sfxGain.gain.setValueAtTime(this.computeSfxGain(), ctx.currentTime);

      if (typeof ctx.createDynamicsCompressor === 'function') {
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(16, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.005, ctx.currentTime);
        compressor.release.setValueAtTime(0.12, ctx.currentTime);
        master.connect(compressor);
        sfxGain.connect(compressor);
        compressor.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
        sfxGain.connect(ctx.destination);
      }

      // Pre-generate crisp white noise buffer for snare/hi-hat synthesis
      const bufferLen = Math.floor(ctx.sampleRate * 0.28);
      buffer = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    } catch {
      ctx?.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.sfxGain = null;
      this.noiseBuffer = null;
      return null;
    }

    this.ctx = ctx;
    this.masterGain = master;
    this.compressor = compressor;
    this.sfxGain = sfxGain;
    this.noiseBuffer = buffer;
    this.paused = false;
    this.needsClockSync = ctx.state !== 'running';

    if (!this.sfxVolumeCleanup) {
      const onSfxVolumeChanged = () => {
        this.syncSfxGain();
      };
      window.addEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
      this.sfxVolumeCleanup = () => {
        window.removeEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
      };
    }

    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      this.isCtxResumable(ctx)
    ) {
      ctx.resume().catch(() => {});
    }
    this.songStartAudioTime = ctx.currentTime + LEAD_IN_SEC;
    return ctx;
  }

  public syncGlobalGain(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    try {
      const st = worldBgmEngine.getStatus();
      const g = this.muted || st.muted || this.isExternallyMuted(st) ? 0 : 0.78 * st.volume;
      this.masterGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.012);
    } catch {
      // Guard AudioContext teardown races (InvalidStateError)
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    this.syncGlobalGain();
    this.syncSfxGain();
  }

  private clearPendingFlushReleases(): void {
    for (const [timerId, releaseFn] of Array.from(this.pendingFlushReleases.entries())) {
      if (typeof window !== 'undefined') {
        window.clearTimeout(timerId);
      }
      this.pendingFlushReleases.delete(timerId);
      releaseFn();
    }
  }

  private flushScheduledVoices(immediate = false): void {
    this.clearPendingFlushReleases();
    if (this.activeScheduledVoices.size === 0) return;
    const ctx = this.ctx;
    const isRunning = Boolean(ctx && ctx.state === 'running');
    const now = ctx && ctx.state !== 'closed' ? ctx.currentTime : 0;
    const voices = Array.from(this.activeScheduledVoices);
    for (const voice of voices) {
      try {
        if (!immediate && isRunning && voice.startTime <= now) {
          voice.gain.gain.cancelScheduledValues(now);
          voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
          voice.gain.gain.linearRampToValueAtTime(0.0001, now + 0.015);
          voice.source.stop(now + 0.018);
          if (typeof window !== 'undefined') {
            const timerId = window.setTimeout(() => {
              this.pendingFlushReleases.delete(timerId);
              voice.release();
            }, 40);
            this.pendingFlushReleases.set(timerId, voice.release);
          } else {
            voice.release();
          }
        } else {
          if (ctx && ctx.state !== 'closed') {
            try {
              voice.gain.gain.cancelScheduledValues(now);
              voice.gain.gain.setValueAtTime(0.0001, now);
            } catch {
              // ignore
            }
          }
          try {
            voice.source.stop();
          } catch {
            // ignore
          }
          voice.release();
        }
      } catch {
        voice.release();
      }
    }
  }

  public pause(): void {
    this.paused = true;
    this.needsClockSync = true;
    this.flushScheduledVoices(false);
    const ctx = this.ctx;
    if (ctx && ctx.state === 'running') {
      ctx
        .suspend()
        .then(() => {
          if (
            !this.paused &&
            !(typeof document !== 'undefined' && document.hidden) &&
            this.ctx === ctx &&
            this.isCtxResumable(ctx)
          ) {
            ctx.resume().catch(() => {});
          }
        })
        .catch(() => {});
    }
  }

  public resume(currentSongTimeMs?: number): void {
    this.paused = false;
    this.needsClockSync = true;
    if (
      this.ctx &&
      this.ctx.state === 'running' &&
      currentSongTimeMs !== undefined &&
      Number.isFinite(currentSongTimeMs)
    ) {
      this.songStartAudioTime = this.ctx.currentTime - currentSongTimeMs / 1000;
      this.needsClockSync = false;
    }
    if (
      !(typeof document !== 'undefined' && document.hidden) &&
      this.ctx &&
      this.isCtxResumable(this.ctx)
    ) {
      this.ctx.resume().catch(() => {});
    }
  }

  public getSongTimeMs(fallbackSongTimeMs?: number): number | null {
    if (!this.ctx) {
      this.needsClockSync = true;
      return null;
    }
    if (this.ctx.state !== 'running') {
      this.needsClockSync = true;
      if (
        !this.paused &&
        !(typeof document !== 'undefined' && document.hidden) &&
        this.isCtxResumable(this.ctx)
      ) {
        this.ctx.resume().catch(() => {});
      }
      return null;
    }
    if (this.needsClockSync) {
      if (fallbackSongTimeMs !== undefined && Number.isFinite(fallbackSongTimeMs)) {
        this.songStartAudioTime = this.ctx.currentTime - fallbackSongTimeMs / 1000;
      }
      this.needsClockSync = false;
    }
    return (this.ctx.currentTime - this.songStartAudioTime) * 1000;
  }

  public scheduleEvent(ev: ScheduledAudioEvent): boolean {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return false;

    const at = this.songStartAudioTime + ev.timeMs / 1000;
    if (at < ctx.currentTime - 0.08) return true;
    const t = Math.max(ctx.currentTime + 0.002, at);

    if (ev.melody) {
      this.scheduleOsc(
        ctx,
        dest,
        midiToFreq(ev.melody.midi),
        t,
        ev.melody.durSec,
        ev.melody.wave,
        ev.melody.gain,
        ev.melody.detune ?? 0
      );
    }

    if (ev.bass) {
      this.scheduleOsc(
        ctx,
        dest,
        midiToFreq(ev.bass.midi),
        t,
        ev.bass.durSec,
        ev.bass.wave,
        ev.bass.gain,
        0
      );
    }

    if (ev.harmony) {
      const perNoteGain = ev.harmony.gain / Math.max(1, Math.sqrt(ev.harmony.midis.length));
      for (const m of ev.harmony.midis) {
        this.scheduleOsc(ctx, dest, midiToFreq(m), t, ev.harmony.durSec, ev.harmony.wave, perNoteGain, 0);
      }
    }

    if (ev.drum) {
      this.scheduleDrum(ctx, dest, ev.drum, t);
    }
    return true;
  }

  public playHitSfx(judgment: JudgmentType, midi: number, fever: boolean): void {
    if (soundEngine.isSfxMuted() || soundEngine.getEffectiveSfxVolume() <= 0.001) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastHitSfxAt < 30) return;
    this.lastHitSfxAt = nowMs;
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest || this.muted || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;

      if (judgment === 'MISS') {
        this.scheduleOsc(ctx, dest, 125, now, 0.11, 'sawtooth', 0.09, 0);
        return;
      }

      const baseFreq = midiToFreq(midi + (fever ? 12 : 0));
      if (judgment === 'PERFECT') {
        this.scheduleOsc(ctx, dest, baseFreq, now, 0.075, 'triangle', 0.12, 0);
        this.scheduleOsc(ctx, dest, baseFreq * 1.5, now + 0.012, 0.085, 'sine', 0.08, 0);
      } else if (judgment === 'GREAT') {
        this.scheduleOsc(ctx, dest, baseFreq, now, 0.065, 'triangle', 0.095, 0);
      } else {
        this.scheduleOsc(ctx, dest, baseFreq * 0.75, now, 0.055, 'sine', 0.07, 0);
      }
    } catch {
      // Ignore AudioContext scheduling errors during state transitions
    }
  }

  public playEmptyTap(): void {
    if (soundEngine.isSfxMuted() || soundEngine.getEffectiveSfxVolume() <= 0.001) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastEmptyTapAt < 30) return;
    this.lastEmptyTapAt = nowMs;
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest || this.muted || ctx.state !== 'running') return;
    try {
      this.scheduleOsc(ctx, dest, 260, ctx.currentTime, 0.032, 'triangle', 0.04, 0);
    } catch {
      // Ignore AudioContext scheduling errors during state transitions
    }
  }

  private trackScheduledVoice(
    ctx: AudioContext,
    source: AudioScheduledSourceNode,
    gain: GainNode,
    startTime: number,
    stopTime: number,
    extraNodes: AudioNode[] = []
  ): (() => void) | null {
    if (this.activeVoices >= RhythmAudioController.MAX_VOICES) return null;
    this.activeVoices += 1;
    let released = false;
    let cleanupTimer: number | null = null;
    const release = () => {
      if (released) return;
      released = true;
      if (cleanupTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(cleanupTimer);
        cleanupTimer = null;
      }
      this.activeScheduledVoices.delete(record);
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        source.disconnect();
      } catch {
        // ignore
      }
      try {
        gain.disconnect();
      } catch {
        // ignore
      }
      for (const node of extraNodes) {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
    };
    const record = { source, gain, startTime, release };
    this.activeScheduledVoices.add(record);
    source.onended = release;
    if (typeof window !== 'undefined') {
      const delayMs = Math.max(150, Math.ceil((stopTime - ctx.currentTime) * 1000) + 120);
      cleanupTimer = window.setTimeout(release, delayMs);
    }
    return release;
  }

  private scheduleOsc(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    durSec: number,
    wave: OscillatorType,
    volume: number,
    detuneCents: number
  ): void {
    if (
      !Number.isFinite(freq) ||
      freq <= 0 ||
      !Number.isFinite(startTime) ||
      !Number.isFinite(durSec) ||
      durSec <= 0 ||
      !Number.isFinite(volume) ||
      volume <= 0
    ) {
      return;
    }
    if (this.activeVoices >= RhythmAudioController.MAX_VOICES) return;
    let release: (() => void) | null = null;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, startTime);
      if (detuneCents) osc.detune.setValueAtTime(detuneCents, startTime);

      const safeDur = Math.max(0.03, durSec);
      const stopTime = startTime + safeDur + 0.02;
      gain.gain.setValueAtTime(0.0008, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.012, safeDur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + safeDur);

      release = this.trackScheduledVoice(ctx, osc, gain, startTime, stopTime);
      if (!release) return;
      osc.connect(gain);
      gain.connect(dest);
      osc.start(startTime);
      osc.stop(stopTime);
    } catch {
      release?.();
    }
  }

  private scheduleDrum(
    ctx: AudioContext,
    dest: AudioNode,
    drum: NonNullable<ScheduledAudioEvent['drum']>,
    t: number
  ): void {
    if (!Number.isFinite(t) || t < 0) return;
    let release: (() => void) | null = null;
    try {
      if (drum === 'kick') {
        if (this.activeVoices >= RhythmAudioController.MAX_VOICES) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(148, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
        gain.gain.setValueAtTime(0.24, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        release = this.trackScheduledVoice(ctx, osc, gain, t, t + 0.15);
        if (!release) return;
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.15);
        return;
      }

      if (drum === 'chime') {
        this.scheduleOsc(ctx, dest, 1046.5, t, 0.32, 'sine', 0.09, 0);
        this.scheduleOsc(ctx, dest, 1567.98, t + 0.03, 0.35, 'triangle', 0.06, 0);
        return;
      }

      if (!this.noiseBuffer) return;
      if (this.activeVoices >= RhythmAudioController.MAX_VOICES) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      if (drum === 'snare' || drum === 'clap') {
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(drum === 'clap' ? 1600 : 1200, t);
        filter.Q.setValueAtTime(0.8, t);
        gain.gain.setValueAtTime(drum === 'clap' ? 0.12 : 0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        release = this.trackScheduledVoice(ctx, src, gain, t, t + 0.13, [filter]);
        if (!release) return;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        src.start(t);
        src.stop(t + 0.13);
        release = null;

        // Snare body thump
        if (drum === 'snare') {
          this.scheduleOsc(ctx, dest, 195, t, 0.065, 'triangle', 0.09, 0);
        }
      } else {
        // hihat / openhat
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(6800, t);
        const dur = drum === 'openhat' ? 0.11 : 0.042;
        gain.gain.setValueAtTime(drum === 'openhat' ? 0.065 : 0.055, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        release = this.trackScheduledVoice(ctx, src, gain, t, t + dur + 0.01, [filter]);
        if (!release) return;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        src.start(t);
        src.stop(t + dur + 0.01);
      }
    } catch {
      release?.();
    }
  }

  public dispose(): void {
    this.paused = false;
    this.flushScheduledVoices(true);
    this.activeScheduledVoices.clear();
    this.activeVoices = 0;
    this.lastHitSfxAt = -Infinity;
    this.lastEmptyTapAt = -Infinity;
    if (this.sfxVolumeCleanup) {
      this.sfxVolumeCleanup();
      this.sfxVolumeCleanup = null;
    }
    if (this.ctx) {
      const old = this.ctx;
      const nodes: Array<AudioNode | null> = [
        this.masterGain,
        this.sfxGain,
        this.compressor,
      ];
      for (const n of nodes) {
        if (!n) continue;
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.sfxGain = null;
      this.noiseBuffer = null;
      old.close().catch(() => {});
    }
  }
}

// ---------------------------------------------------------------------------
// Highway Perspective Geometry Helpers (Zero blur, Crisp Pixel Math)
// ---------------------------------------------------------------------------

function highwayBoundsAtY(y: number): { left: number; right: number; width: number; scale: number } {
  const t = Math.max(0, Math.min(1.15, (y - HW_TOP_Y) / (HW_JUDGE_Y - HW_TOP_Y)));
  const left = HW_TOP_LEFT + (HW_BOT_LEFT - HW_TOP_LEFT) * t;
  const right = HW_TOP_RIGHT + (HW_BOT_RIGHT - HW_TOP_RIGHT) * t;
  return { left, right, width: right - left, scale: 0.78 + 0.22 * t };
}

function laneBoundsAtY(lane: LaneIndex, y: number): { x0: number; x1: number; cx: number; w: number; scale: number } {
  const hw = highwayBoundsAtY(y);
  const laneW = hw.width / 4;
  const x0 = hw.left + lane * laneW;
  const x1 = x0 + laneW;
  return { x0, x1, cx: (x0 + x1) * 0.5, w: laneW, scale: hw.scale };
}

// ---------------------------------------------------------------------------
// Stage Ambient Particles Factory
// ---------------------------------------------------------------------------

function createStagePetals(song: SongDefinition): StagePetal[] {
  const list: StagePetal[] = [];
  const palette =
    song.id === 'sakura_stroll'
      ? ['#fbcfe8', '#f9a8d4', '#f472b6', '#fff1f2']
      : song.id === 'market_jazz'
      ? ['#fde68a', '#fbbf24', '#fb923c', '#f472b6']
      : ['#bae6fd', '#38bdf8', '#a78bfa', '#f8fafc'];
  for (let i = 0; i < 28; i++) {
    list.push({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      vx: song.id === 'sakura_stroll' ? -14 - Math.random() * 18 : (Math.random() - 0.5) * 16,
      vy: song.id === 'zenith_finale' ? 42 + Math.random() * 68 : 16 + Math.random() * 28,
      size: i % 3 === 0 ? 4 : 2,
      phase: Math.random() * Math.PI * 2,
      color: palette[i % palette.length],
    });
  }
  return list;
}

const MAX_RHYTHM_PARTICLES = 180;
const MAX_RHYTHM_PIXELFX = 24;
const MAX_RHYTHM_CALLOUTS = 16;
const MAX_RHYTHM_MASCOT_NOTES = 24;

function pushRhythmCapped<T>(list: T[], item: T, maxLen: number): void {
  if (list.length >= maxLen) {
    list.splice(0, list.length - maxLen + 1);
  }
  list.push(item);
}

function createInitialRuntime(
  song: SongDefinition,
  phase: GamePhase = 'select',
  audioOffsetMs = 0
): RuntimeEngineState {
  const chart = buildSongChart(song.id);
  return {
    phase,
    song,
    notes: chart.notes,
    audioEvents: chart.audioEvents,
    nextAudioIdx: 0,
    nextMissCheckIdx: 0,
    durationMs: chart.durationMs,
    beatMs: chart.beatMs,
    songTimeMs: -LEAD_IN_SEC * 1000,
    audioOffsetMs: clampAudioOffsetMs(audioOffsetMs),
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
    laneDown: [false, false, false, false],
    laneFlash: [0, 0, 0, 0],
    laneMissShake: [0, 0, 0, 0],
    particles: [],
    koiParticles: [],
    trailAccum: 0,
    pixelfxList: [],
    callouts: [],
    mascotNotes: [],
    stagePetals: createStagePetals(song),
    eqBars: Array.from({ length: 12 }, () => 0.15),
    mascotBounce: 0,
    mascotHappyTimer: 0,
    mascotMissTimer: 0,
    feverFlash: 0,
    resultsCredited: false,
    seedCounter: 1,
  };
}

// ---------------------------------------------------------------------------
// Canvas 2D Crisp Pixel Renderer (100% Zero-Blur!)
// ---------------------------------------------------------------------------

const RHYTHM_GRAD_CACHE_MAX = 128;
const rhythmGradCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>();

function getCachedRhythmGrad(
  ctx: CanvasRenderingContext2D,
  key: string,
  create: () => CanvasGradient
): CanvasGradient {
  let map = rhythmGradCache.get(ctx);
  if (!map) {
    map = new Map();
    rhythmGradCache.set(ctx, map);
  }
  const hit = map.get(key);
  if (hit) return hit;
  if (map.size >= RHYTHM_GRAD_CACHE_MAX) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  const grad = create();
  map.set(key, grad);
  return grad;
}

function strokeRectFill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lw: number,
  color: string
): void {
  const t = Math.max(1, Math.round(lw));
  const half = Math.floor(t / 2);
  const ox = Math.round(x) - half;
  const oy = Math.round(y) - half;
  const ow = Math.round(w) + half * 2;
  const oh = Math.round(h) + half * 2;
  if (ow <= 0 || oh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(ox, oy, ow, t);
  if (oh > t) {
    ctx.fillRect(ox, oy + oh - t, ow, t);
  }
  const sideH = oh - t * 2;
  if (sideH > 0) {
    ctx.fillRect(ox, oy + t, t, sideH);
    if (ow > t) {
      ctx.fillRect(ox + ow - t, oy + t, t, sideH);
    }
  }
}

function renderRhythmCanvas(
  ctx: CanvasRenderingContext2D,
  rt: RuntimeEngineState,
  character: CharacterConfig,
  nowMs: number,
  options?: { compactStage?: boolean; hideKeyHints?: boolean }
): void {
  const compactStage = Boolean(options?.compactStage);
  const hideKeyHints = Boolean(options?.hideKeyHints);
  const isFever = rt.combo >= FEVER_COMBO_THRESHOLD;
  const beatProgress =
    rt.beatMs > 0 ? (((rt.songTimeMs % rt.beatMs) + rt.beatMs) % rt.beatMs) / rt.beatMs : 0;
  const beatPulse = Math.pow(1 - beatProgress, 2.4);

  const reducedMotion = isPixelcoreReducedMotion();
  ctx.save();
  try {
  if (compactStage) {
    ctx.translate(-COMPACT_OFFSET_X, 0);
  }

  // 1. Background gradient sky
  const bgGrad = getCachedRhythmGrad(ctx, `bg:${rt.song.id}`, () => {
    const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    g.addColorStop(0, rt.song.themeBgTop);
    g.addColorStop(0.55, rt.song.themeBgMid);
    g.addColorStop(1, rt.song.themeBgBot);
    return g;
  });
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle Fever Mode ambient backdrop pulse (static soft tint under reduced motion)
  if (isFever) {
    if (reducedMotion) {
      ctx.fillStyle = 'rgba(244, 114, 182, 0.08)';
    } else {
      const feverColor = FEVER_RAINBOW[Math.floor(nowMs / 180) % FEVER_RAINBOW.length];
      ctx.fillStyle = `${feverColor}16`;
    }
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  // Pixel horizon scan-grid lines behind the stage
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let y = 16; y < CANVAS_H; y += 24) {
    ctx.fillRect(0, y, CANVAS_W, 2);
  }

  // Ambient floating sakura petals / lantern sparks / stars
  for (const p of rt.stagePetals) {
    const sway = Math.sin(nowMs / 550 + p.phase) * 4;
    rect(ctx, p.x + sway, p.y, p.size, p.size, p.color);
    if (rt.song.id === 'zenith_finale' && p.size >= 4) {
      rect(ctx, p.x + sway, p.y - 6, 2, 6, 'rgba(186, 230, 253, 0.35)');
    }
  }

  // 2. Left Mascot Dance Stage (x: 12..182) — skipped in compact mobile stage
  if (!compactStage) {
    drawMascotPanel(ctx, rt, character, nowMs, beatPulse, isFever);
  }

  // 3. Center Perspective 4-Lane Neon Highway
  drawNeonHighway(ctx, rt, nowMs, beatPulse, isFever, hideKeyHints);

  // 4. Right Telemetry & Live Equalizer Panel (x: 538..708) — skipped in compact mobile stage
  if (!compactStage) {
    drawRightTelemetryPanel(ctx, rt, nowMs, beatPulse, isFever, hideKeyHints);
  }

  // 5. Pixelfx hit explosions & crisp starburst particles
  for (const fx of rt.pixelfxList) {
    drawPixelfxEffect(ctx, fx, nowMs);
  }

  for (const pt of rt.particles) {
    const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.globalAlpha = alpha;
    rect(ctx, pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size, '#0f172a');
    rect(ctx, pt.x - pt.size * 0.5 + 1, pt.y - pt.size * 0.5 + 1, Math.max(2, pt.size - 2), Math.max(2, pt.size - 2), pt.color);
  }
  ctx.globalAlpha = 1;
  renderKoiParticles(ctx, rt.koiParticles, nowMs);

  // 6. Floating judgment callout & center combo indicator
  if (rt.combo >= 2 && rt.phase === 'playing') {
    const popScale = reducedMotion ? 1 : 1 + Math.min(0.24, rt.mascotBounce * 0.22);
    ctx.save();
    try {
      ctx.translate(CANVAS_W / 2, 134);
      ctx.scale(popScale, popScale);
      ctx.textAlign = 'center';
      ctx.font = '900 34px monospace';
      ctx.fillStyle = '#090b16';
      ctx.fillText(String(rt.combo), 2, 2);
      ctx.fillStyle = isFever
        ? reducedMotion
          ? '#f9a8d4'
          : FEVER_RAINBOW[Math.floor(nowMs / 110) % FEVER_RAINBOW.length]
        : '#fef08a';
      ctx.fillText(String(rt.combo), 0, 0);

      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#090b16';
      ctx.fillText(isFever ? '★ FEVER COMBO ×2 ★' : 'COMBO', 1, 17);
      ctx.fillStyle = isFever ? '#f9a8d4' : '#cbd5e1';
      ctx.fillText(isFever ? '★ FEVER COMBO ×2 ★' : 'COMBO', 0, 16);
    } finally {
      ctx.restore();
    }
  }

  for (const c of rt.callouts) {
    const progress = 1 - c.life / c.maxLife;
    const alpha = progress < 0.7 ? 1 : Math.max(0, (1 - progress) / 0.3);
    const yOff = -progress * 26;
    const pop = progress < 0.18 ? 0.85 + (progress / 0.18) * 0.28 : 1.0;

    ctx.save();
    try {
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y + yOff);
      ctx.scale(pop, pop);
      ctx.textAlign = 'center';
      ctx.font = '900 22px monospace';
      ctx.fillStyle = '#090b16';
      ctx.fillText(c.text, 2, 2);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);
      let nextY = 13;
      if (c.timingText) {
        ctx.font = 'bold 10px monospace';
        ctx.fillStyle = '#090b16';
        ctx.fillText(c.timingText, 1, nextY + 1);
        ctx.fillStyle = c.timingColor ?? '#7dd3fc';
        ctx.fillText(c.timingText, 0, nextY);
        nextY += 12;
      }
      if (c.subText) {
        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#090b16';
        ctx.fillText(c.subText, 1, nextY + 1);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(c.subText, 0, nextY);
      }
    } finally {
      ctx.restore();
    }
  }

  // Lead-in countdown banner when songTimeMs < 0
  if (rt.phase === 'playing' && rt.songTimeMs < 0) {
    const beatsLeft = Math.max(1, Math.ceil(-rt.songTimeMs / rt.beatMs));
    ctx.save();
    try {
      ctx.textAlign = 'center';
      rect(ctx, CANVAS_W / 2 - 74, 210, 148, 58, 'rgba(9, 13, 28, 0.86)');
      strokeRectFill(ctx, CANVAS_W / 2 - 74, 210, 148, 58, 2, rt.song.accentHex);
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('READY · 准备演奏', CANVAS_W / 2, 230);
      ctx.font = '900 26px monospace';
      ctx.fillStyle = '#fef08a';
      ctx.fillText(beatsLeft <= 1 ? 'GO!' : String(beatsLeft), CANVAS_W / 2, 258);
    } finally {
      ctx.restore();
    }
  }

  } finally {
    ctx.restore();
  }
}

function drawMascotPanel(
  ctx: CanvasRenderingContext2D,
  rt: RuntimeEngineState,
  character: CharacterConfig,
  nowMs: number,
  beatPulse: number,
  isFever: boolean
): void {
  const px = 14;
  const py = 26;
  const pw = 166;
  const ph = 468;

  // Frame panel
  rect(ctx, px, py, pw, ph, 'rgba(10, 14, 30, 0.78)');
  const borderColor = isFever
    ? FEVER_RAINBOW[Math.floor(nowMs / 120) % FEVER_RAINBOW.length]
    : 'rgba(148, 163, 184, 0.28)';
  strokeRectFill(ctx, px, py, pw, ph, 2, borderColor);

  // Header tag
  rect(ctx, px + 8, py + 8, pw - 16, 24, isFever ? 'rgba(236, 72, 153, 0.26)' : 'rgba(30, 41, 59, 0.8)');
  ctx.textAlign = 'center';
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = isFever ? '#fde047' : '#e2e8f0';
  ctx.fillText(isFever ? '★ FEVER DANCER ★' : '✦ 舞台领舞', px + pw / 2, py + 24);

  // Spotlight beams behind dancing Furry mascot
  const stageCenterX = px + pw / 2;
  const stageFloorY = py + 280;
  const beamColor = isFever
    ? FEVER_RAINBOW[Math.floor(nowMs / 150) % FEVER_RAINBOW.length]
    : rt.song.accentHex;

  ctx.save();
  try {
    ctx.beginPath();
    ctx.moveTo(stageCenterX - 18, py + 38);
    ctx.lineTo(stageCenterX + 18, py + 38);
    ctx.lineTo(stageCenterX + 68, stageFloorY + 6);
    ctx.lineTo(stageCenterX - 68, stageFloorY + 6);
    ctx.closePath();
    ctx.fillStyle = `${beamColor}${isFever ? '28' : '16'}`;
    ctx.fill();
  } finally {
    ctx.restore();
  }

  // Pulsing pixel dance floor pad
  const padW = 124;
  rect(ctx, stageCenterX - padW / 2, stageFloorY, padW, 14, '#1e293b');
  rect(ctx, stageCenterX - padW / 2 + 4, stageFloorY + 2, padW - 8, 6, `${beamColor}66`);
  if (beatPulse > 0.35 || isFever) {
    rect(ctx, stageCenterX - padW / 2 + 12, stageFloorY + 3, padW - 24, 3, '#ffffff');
  }

  // Render Player's Customized Pixel Furry Character dancing to the beat!
  const beatIndex = Math.max(0, Math.floor(rt.songTimeMs / Math.max(1, rt.beatMs)));
  const drawW = 108; // Crisp 72x96 hi-res sprite scaled cleanly to 108x144
  const drawH = 144;

  const hopY =
    rt.phase === 'playing'
      ? Math.round(beatPulse * (isFever ? 16 : 9) + rt.mascotBounce * 10)
      : Math.round(Math.sin(nowMs / 400) * 3);
  const flipDir = rt.phase === 'playing' && (beatIndex % 4 === 2 || beatIndex % 4 === 3);
  const missWobble = rt.mascotMissTimer > 0 ? Math.sin(nowMs / 22) * 5 : 0;

  // Ground shadow under character
  const shadowShrink = Math.min(20, hopY * 0.7);
  rect(
    ctx,
    stageCenterX - 30 + shadowShrink * 0.5,
    stageFloorY + 1,
    60 - shadowShrink,
    6,
    'rgba(2, 6, 23, 0.65)'
  );

  ctx.save();
  try {
    ctx.imageSmoothingEnabled = false;
    const rhythmFootX = Math.round(stageCenterX + missWobble);
    const rhythmFootY = Math.round(stageFloorY + 4 - hopY);
    const rhythmFacing: 'left' | 'right' = flipDir ? 'left' : 'right';
    const drewNb3Dancer =
      character.mode !== 'imageSprite' &&
      (rt.phase === 'playing'
        ? drawNb3ActionPose(
            ctx,
            resolvePlayerNb3ActionId(character),
            'dance_b',
            rhythmFootX,
            rhythmFootY,
            {
              facing: rhythmFacing,
              scale: 2.35,
              drawShadow: false,
              characterConfig: character,
            }
          )
        : drawNb3Sprite(ctx, resolvePlayerNb3SpriteId(character), rhythmFootX, rhythmFootY, {
            facing: rhythmFacing,
            moving: false,
            timeMs: nowMs,
            scale: 2.35,
            drawShadow: false,
            entityKey: 'rhythm_stage_dancer',
            characterConfig: character,
          }));

    if (!drewNb3Dancer) {
      const walkPhase =
        rt.phase === 'playing'
          ? Math.floor((nowMs / (isFever ? 110 : 170)) % 4)
          : Math.floor((nowMs / 340) % 2);
      const sprite = getCharacterSpriteCanvas(character, walkPhase, false);
      if (sprite.width > 0 && sprite.height > 0) {
        if (flipDir) {
          ctx.translate(Math.round(stageCenterX + drawW / 2 + missWobble), Math.round(stageFloorY - drawH + 8 - hopY));
          ctx.scale(-1, 1);
          ctx.drawImage(sprite, 0, 0, drawW, drawH);
        } else {
          ctx.drawImage(
            sprite,
            Math.round(stageCenterX - drawW / 2 + missWobble),
            Math.round(stageFloorY - drawH + 8 - hopY),
            drawW,
            drawH
          );
        }
      }
    }
  } finally {
    ctx.restore();
  }

  // Sweat drop on miss or sparkling crown halo in Fever
  if (rt.mascotMissTimer > 0) {
    rect(ctx, stageCenterX + 26, stageFloorY - 122 - hopY, 6, 10, '#38bdf8');
    rect(ctx, stageCenterX + 28, stageFloorY - 120 - hopY, 2, 4, '#e0f2fe');
  } else if (isFever) {
    for (let i = 0; i < 4; i++) {
      const ang = nowMs / 360 + (i * Math.PI) / 2;
      const ox = stageCenterX + Math.cos(ang) * 54;
      const oy = stageFloorY - 72 + Math.sin(ang) * 28;
      rect(ctx, ox - 3, oy - 3, 6, 6, FEVER_RAINBOW[(i + Math.floor(nowMs / 160)) % FEVER_RAINBOW.length]);
      rect(ctx, ox - 1, oy - 1, 2, 2, '#ffffff');
    }
  }

  // Floating musical notes around mascot
  for (const mn of rt.mascotNotes) {
    ctx.save();
    try {
      ctx.globalAlpha = Math.max(0, Math.min(1, mn.life / mn.maxLife));
      ctx.font = 'bold 14px monospace';
      ctx.fillStyle = mn.color;
      ctx.textAlign = 'center';
      ctx.fillText(mn.char, mn.x, mn.y);
    } finally {
      ctx.restore();
    }
  }

  // Character Nameplate
  rect(ctx, px + 10, py + 306, pw - 20, 26, 'rgba(15, 23, 42, 0.92)');
  strokeRectFill(ctx, px + 10, py + 306, pw - 20, 26, 1, 'rgba(148, 163, 184, 0.25)');
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.fillText(character.nickname.slice(0, 10) || '福瑞舞者', stageCenterX, py + 323);

  // Fever Meter (0..15 combo)
  const meterX = px + 12;
  const meterY = py + 346;
  const meterW = pw - 24;
  ctx.textAlign = 'left';
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = isFever ? '#fde047' : '#94a3b8';
  ctx.fillText(isFever ? '★ FEVER ×2 激活中!' : `FEVER 充能 (${Math.min(rt.combo, FEVER_COMBO_THRESHOLD)}/${FEVER_COMBO_THRESHOLD})`, meterX, meterY);

  rect(ctx, meterX, meterY + 6, meterW, 14, '#0f172a');
  strokeRectFill(ctx, meterX, meterY + 6, meterW, 14, 1, isFever ? '#f472b6' : '#334155');
  const fillRatio = isFever ? 1 : Math.min(1, rt.combo / FEVER_COMBO_THRESHOLD);
  const fillW = Math.round((meterW - 4) * fillRatio);
  if (fillW > 0) {
    if (isFever) {
      const segW = Math.max(4, Math.floor(fillW / 6));
      for (let i = 0; i < 6; i++) {
        const col = FEVER_RAINBOW[(i + Math.floor(nowMs / 90)) % FEVER_RAINBOW.length];
        rect(ctx, meterX + 2 + i * segW, meterY + 8, Math.min(segW, fillW - i * segW), 10, col);
      }
    } else {
      rect(ctx, meterX + 2, meterY + 8, fillW, 10, '#38bdf8');
      rect(ctx, meterX + 2, meterY + 8, fillW, 3, '#bae6fd');
    }
  }

  // Song badge at bottom of left panel
  rect(ctx, px + 10, py + 382, pw - 20, 74, 'rgba(15, 23, 42, 0.85)');
  strokeRectFill(ctx, px + 10, py + 382, pw - 20, 74, 1, `${rt.song.accentHex}55`);
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(rt.song.title, stageCenterX, py + 404);
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = rt.song.accentHex;
  ctx.fillText(`${rt.song.bpm} BPM · ${rt.song.difficulty}`, stageCenterX, py + 424);
  ctx.font = '10px monospace';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(`通关奖励 +${rt.song.clearBonus} 蜜罐币`, stageCenterX, py + 444);
}

function drawNeonHighway(
  ctx: CanvasRenderingContext2D,
  rt: RuntimeEngineState,
  nowMs: number,
  beatPulse: number,
  isFever: boolean,
  hideKeyHints = false
): void {
  const topHw = highwayBoundsAtY(HW_TOP_Y);
  const botHw = highwayBoundsAtY(HW_BOTTOM_Y);
  const reducedMotion = isPixelcoreReducedMotion();

  // Highway dark trapezoid base
  ctx.save();
  try {
  ctx.beginPath();
  ctx.moveTo(topHw.left, HW_TOP_Y);
  ctx.lineTo(topHw.right, HW_TOP_Y);
  ctx.lineTo(botHw.right, HW_BOTTOM_Y);
  ctx.lineTo(botHw.left, HW_BOTTOM_Y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(7, 10, 24, 0.92)';
  ctx.fill();
  ctx.clip();

  // Per-lane subtle tint + active key press upward beam flash!
  for (let l = 0; l < 4; l++) {
    const lane = l as LaneIndex;
    const style = LANES[lane];
    const topL = laneBoundsAtY(lane, HW_TOP_Y);
    const botL = laneBoundsAtY(lane, HW_BOTTOM_Y);

    ctx.beginPath();
    ctx.moveTo(topL.x0, HW_TOP_Y);
    ctx.lineTo(topL.x1, HW_TOP_Y);
    ctx.lineTo(botL.x1, HW_BOTTOM_Y);
    ctx.lineTo(botL.x0, HW_BOTTOM_Y);
    ctx.closePath();
    ctx.fillStyle = style.rgbaLane;
    ctx.fill();

    // Active key-press / hit beam flash (calm soft tint under reduced motion)
    const flashIntensity = reducedMotion
      ? rt.laneDown[lane]
        ? 0.28
        : 0
      : Math.max(rt.laneFlash[lane], rt.laneDown[lane] ? 0.65 : 0);
    if (flashIntensity > 0.02) {
      const grad = getCachedRhythmGrad(ctx, `lane:${lane}:${style.rgbaFlash}`, () => {
        const g = ctx.createLinearGradient(0, HW_JUDGE_Y, 0, HW_TOP_Y + 80);
        g.addColorStop(0, style.rgbaFlash);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        return g;
      });
      ctx.globalAlpha = Math.min(1, flashIntensity);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Scrolling horizontal BPM beat grid lines
  const approachMs = rt.song.approachMs;
  const judgeTimeMs = rt.songTimeMs - rt.audioOffsetMs;
  const firstVisibleBeat = Math.floor((judgeTimeMs - 200) / rt.beatMs);
  const lastVisibleBeat = Math.ceil((judgeTimeMs + approachMs + 200) / rt.beatMs);
  for (let b = firstVisibleBeat; b <= lastVisibleBeat; b++) {
    if (b < 0) continue;
    const bTimeMs = b * rt.beatMs;
    const ratio = 1 - (bTimeMs - judgeTimeMs) / approachMs;
    if (ratio < -0.05 || ratio > 1.12) continue;
    const y = HW_TOP_Y + ratio * (HW_JUDGE_Y - HW_TOP_Y);
    const hw = highwayBoundsAtY(y);
    const isMeasure = b % 4 === 0;
    const gridColor = isMeasure
      ? isFever
        ? reducedMotion
          ? 'rgba(244, 114, 182, 0.35)'
          : `${FEVER_RAINBOW[(b / 4 + Math.floor(nowMs / 180)) % FEVER_RAINBOW.length | 0]}66`
        : 'rgba(148, 163, 184, 0.34)'
      : 'rgba(148, 163, 184, 0.12)';
    rect(ctx, hw.left, y, hw.width, isMeasure ? 2 : 1, gridColor);
  }

  // Vertical lane divider rails
  for (let i = 1; i <= 3; i++) {
    const xTop = topHw.left + (topHw.width / 4) * i;
    const xBot = botHw.left + (botHw.width / 4) * i;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xTop, HW_TOP_Y);
    ctx.lineTo(xBot, HW_BOTTOM_Y);
    ctx.stroke();
  }

  // Judgment Zone glowing horizontal track bar
  const judgeHw = highwayBoundsAtY(HW_JUDGE_Y);
  rect(ctx, judgeHw.left, HW_JUDGE_Y - 12, judgeHw.width, 24, 'rgba(15, 23, 42, 0.88)');
  const barBorder = isFever
    ? reducedMotion
      ? '#f472b6'
      : FEVER_RAINBOW[Math.floor(nowMs / 100) % FEVER_RAINBOW.length]
    : beatPulse > 0.55
    ? '#f8fafc'
    : '#64748b';
  rect(ctx, judgeHw.left, HW_JUDGE_Y - 12, judgeHw.width, 2, barBorder);
  rect(ctx, judgeHw.left, HW_JUDGE_Y + 10, judgeHw.width, 2, barBorder);

  // 4 Receptor Pads at HW_JUDGE_Y
  for (let l = 0; l < 4; l++) {
    const lane = l as LaneIndex;
    const style = LANES[lane];
    const lb = laneBoundsAtY(lane, HW_JUDGE_Y);
    const shakeX = !reducedMotion && rt.laneMissShake[lane] > 0 ? Math.sin(nowMs / 18) * 4 : 0;
    const pressed = rt.laneDown[lane] || rt.laneFlash[lane] > 0.25;
    const padX = Math.round(lb.x0 + 6 + shakeX);
    const padW = Math.round(lb.w - 12);
    const padY = HW_JUDGE_Y - 10;
    const padH = 20;

    // Outer pixel border
    rect(ctx, padX - 2, padY - 2, padW + 4, padH + 4, '#090b16');
    rect(ctx, padX, padY, padW, padH, pressed ? style.primary : style.dark);
    rect(ctx, padX + 2, padY + 2, padW - 4, pressed ? 6 : 3, pressed ? '#ffffff' : style.light);
    rect(ctx, padX + 2, padY + padH - 4, padW - 4, 2, '#090b16');

    // Key legend badge underneath receptor
    const keyBoxY = HW_JUDGE_Y + 19;
    const keyBoxX = Math.round(lb.cx - 18 + shakeX);
    rect(ctx, keyBoxX, keyBoxY, 36, 26, pressed ? style.primary : '#111827');
    strokeRectFill(ctx, keyBoxX, keyBoxY, 36, 26, 2, pressed ? '#ffffff' : style.primary);
    ctx.textAlign = 'center';
    ctx.font = '900 15px monospace';
    ctx.fillStyle = pressed ? '#090b16' : style.light;
    ctx.fillText(hideKeyHints ? String(lane + 1) : style.keyLabel, Math.round(lb.cx + shakeX), keyBoxY + 18);
  }

  // Draw twin-chord connector beams first so notes render cleanly on top
  const visibleNotes: Array<{ note: BeatNote; y: number }> = [];
  for (const note of rt.notes) {
    if (note.judged) continue;
    const timeUntil = note.timeMs - judgeTimeMs;
    if (timeUntil > approachMs + 60 || timeUntil < -220) continue;
    const ratio = 1 - timeUntil / approachMs;
    const y = HW_TOP_Y + ratio * (HW_JUDGE_Y - HW_TOP_Y);
    visibleNotes.push({ note, y });
  }

  for (let i = 0; i < visibleNotes.length - 1; i++) {
    const a = visibleNotes[i];
    const b = visibleNotes[i + 1];
    if (Math.abs(a.note.timeMs - b.note.timeMs) < 12) {
      const la = laneBoundsAtY(a.note.lane, a.y);
      const lb = laneBoundsAtY(b.note.lane, b.y);
      const minX = Math.min(la.cx, lb.cx);
      const span = Math.abs(lb.cx - la.cx);
      rect(ctx, minX, a.y - 2, span, 4, 'rgba(255, 255, 255, 0.72)');
      rect(ctx, minX, a.y - 1, span, 2, '#fef08a');
    }
  }

  // Draw Falling Neon Pixel Notes!
  for (const { note, y } of visibleNotes) {
    const style = LANES[note.lane];
    const lb = laneBoundsAtY(note.lane, y);
    const noteW = Math.round((lb.w - 14) * Math.min(1.04, lb.scale + 0.04));
    const noteH = Math.max(12, Math.round(18 * lb.scale));
    const nx = Math.round(lb.cx - noteW / 2);
    const ny = Math.round(y - noteH / 2);

    // Subtle crisp pixel motion trail behind note
    rect(ctx, nx + 6, ny - 10, noteW - 12, 6, `${style.primary}30`);
    rect(ctx, nx + 12, ny - 16, noteW - 24, 6, `${style.primary}18`);

    // 4-tone arcade beveled neon pixel gem (Zero blur!)
    rect(ctx, nx - 2, ny - 2, noteW + 4, noteH + 4, '#090b16'); // crisp outline
    rect(ctx, nx, ny, noteW, noteH, note.isChord ? '#fef08a' : style.primary);
    rect(ctx, nx + 2, ny + 2, noteW - 4, noteH - 4, style.primary);
    // Top specular highlight
    rect(ctx, nx + 3, ny + 2, noteW - 6, 4, style.light);
    // Bright white pixel core
    rect(ctx, Math.round(lb.cx - noteW * 0.24), ny + Math.floor(noteH * 0.32), Math.round(noteW * 0.48), 4, '#ffffff');
    // Bottom dark bevel
    rect(ctx, nx + 2, ny + noteH - 4, noteW - 4, 2, style.dark);

    // Chord diamond pip
    if (note.isChord) {
      rect(ctx, lb.cx - 3, ny - 4, 6, 4, '#fef08a');
    }
  }

  } finally {
    ctx.restore();
  }

  // Outer Highway Neon Rails (Rainbow animated in Fever Mode, static soft pink under reduced motion)
  if (isFever && !reducedMotion) {
    const segments = 14;
    for (let s = 0; s < segments; s++) {
      const f0 = s / segments;
      const f1 = (s + 1) / segments;
      const y0 = HW_TOP_Y + (HW_BOTTOM_Y - HW_TOP_Y) * f0;
      const y1 = HW_TOP_Y + (HW_BOTTOM_Y - HW_TOP_Y) * f1;
      const h0 = highwayBoundsAtY(y0);
      const h1 = highwayBoundsAtY(y1);
      const col = FEVER_RAINBOW[(s + Math.floor(nowMs / 75)) % FEVER_RAINBOW.length];

      ctx.strokeStyle = col;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(h0.left - 2, y0);
      ctx.lineTo(h1.left - 2, y1);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(h0.right + 2, y0);
      ctx.lineTo(h1.right + 2, y1);
      ctx.stroke();
    }
  } else {
    // Outer translucent pixel halo rail + sharp core rail
    ctx.strokeStyle = `${rt.song.accentHex}44`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(topHw.left - 2, HW_TOP_Y);
    ctx.lineTo(botHw.left - 2, HW_BOTTOM_Y);
    ctx.moveTo(topHw.right + 2, HW_TOP_Y);
    ctx.lineTo(botHw.right + 2, HW_BOTTOM_Y);
    ctx.stroke();

    ctx.strokeStyle = rt.song.accentHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(topHw.left - 1, HW_TOP_Y);
    ctx.lineTo(botHw.left - 1, HW_BOTTOM_Y);
    ctx.moveTo(topHw.right + 1, HW_TOP_Y);
    ctx.lineTo(botHw.right + 1, HW_BOTTOM_Y);
    ctx.stroke();
  }

  // Top highway cap & Fever Banner
  rect(ctx, topHw.left - 2, HW_TOP_Y - 10, topHw.width + 4, 12, isFever ? '#ec4899' : '#1e293b');
  ctx.textAlign = 'center';
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = isFever ? '#fef08a' : '#cbd5e1';
  ctx.fillText(
    isFever
      ? '★ FEVER MODE ×2 ACTIVE ★'
      : hideKeyHints
        ? '✦ 轻触四轨打击节拍 ✦'
        : 'D  ·  F  ·  J  ·  K',
    CANVAS_W / 2,
    HW_TOP_Y - 1
  );
}

function drawRightTelemetryPanel(
  ctx: CanvasRenderingContext2D,
  rt: RuntimeEngineState,
  nowMs: number,
  beatPulse: number,
  isFever: boolean,
  hideKeyHints = false
): void {
  const px = 540;
  const py = 26;
  const pw = 166;
  const ph = 468;

  rect(ctx, px, py, pw, ph, 'rgba(10, 14, 30, 0.78)');
  strokeRectFill(
    ctx,
    px,
    py,
    pw,
    ph,
    2,
    isFever
      ? FEVER_RAINBOW[(Math.floor(nowMs / 120) + 3) % FEVER_RAINBOW.length]
      : 'rgba(148, 163, 184, 0.28)'
  );

  const cx = px + pw / 2;

  // Score Box
  rect(ctx, px + 10, py + 12, pw - 20, 62, 'rgba(15, 23, 42, 0.9)');
  strokeRectFill(ctx, px + 10, py + 12, pw - 20, 62, 1, 'rgba(251, 191, 36, 0.35)');
  ctx.textAlign = 'center';
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('SCORE · 得分', cx, py + 28);
  ctx.font = '900 22px monospace';
  ctx.fillStyle = '#fef08a';
  ctx.fillText(rt.score.toLocaleString(), cx, py + 55);
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = isFever ? '#f472b6' : '#38bdf8';
  ctx.fillText(isFever ? 'MULTIPLIER ×2.0' : 'MULTIPLIER ×1.0', cx, py + 69);

  // Accuracy & Max Combo
  const acc = computeAccuracy(rt.perfect, rt.great, rt.good, rt.miss);
  const rank = computeRank(acc);
  rect(ctx, px + 10, py + 84, pw - 20, 74, 'rgba(15, 23, 42, 0.9)');
  strokeRectFill(ctx, px + 10, py + 84, pw - 20, 74, 1, 'rgba(148, 163, 184, 0.25)');

  ctx.textAlign = 'left';
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('ACCURACY', px + 18, py + 103);
  ctx.textAlign = 'right';
  ctx.font = '900 16px monospace';
  ctx.fillStyle = '#34d399';
  ctx.fillText(`${acc.toFixed(1)}%`, px + pw - 18, py + 104);

  ctx.textAlign = 'left';
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('MAX COMBO', px + 18, py + 126);
  ctx.textAlign = 'right';
  ctx.font = '900 15px monospace';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(String(rt.maxCombo), px + pw - 18, py + 127);

  ctx.textAlign = 'left';
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('LIVE RANK', px + 18, py + 148);
  ctx.textAlign = 'right';
  ctx.font = '900 15px monospace';
  ctx.fillStyle = rank === 'S' ? '#fde047' : rank === 'A' ? '#38bdf8' : rank === 'B' ? '#34d399' : '#fb7185';
  ctx.fillText(rank, px + pw - 18, py + 149);

  // Judgment Counts Breakdown
  rect(ctx, px + 10, py + 168, pw - 20, 108, 'rgba(15, 23, 42, 0.9)');
  strokeRectFill(ctx, px + 10, py + 168, pw - 20, 108, 1, 'rgba(148, 163, 184, 0.25)');

  const rows: Array<{ label: string; count: number; color: string }> = [
    { label: 'PERFECT', count: rt.perfect, color: '#fde047' },
    { label: 'GREAT', count: rt.great, color: '#34d399' },
    { label: 'GOOD', count: rt.good, color: '#38bdf8' },
    { label: 'MISS', count: rt.miss, color: '#fb7185' },
  ];
  rows.forEach((row, idx) => {
    const ry = py + 190 + idx * 23;
    ctx.textAlign = 'left';
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = row.color;
    ctx.fillText(row.label, px + 18, ry);
    ctx.textAlign = 'right';
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(String(row.count), px + pw - 18, ry);
  });

  // Live Synthesized Audio Spectrum Equalizer!
  const eqX = px + 12;
  const eqY = py + 292;
  const eqW = pw - 24;
  const eqH = 92;
  rect(ctx, eqX, eqY, eqW, eqH, 'rgba(9, 13, 28, 0.92)');
  strokeRectFill(ctx, eqX, eqY, eqW, eqH, 1, 'rgba(56, 189, 248, 0.28)');

  ctx.textAlign = 'center';
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('LIVE SYNTH SPECTRUM', cx, eqY + 13);

  const barCount = rt.eqBars.length;
  const barGap = 2;
  const barW = Math.floor((eqW - 12 - (barCount - 1) * barGap) / barCount);
  const baseY = eqY + eqH - 8;
  const maxBarH = eqH - 26;

  for (let i = 0; i < barCount; i++) {
    const val = Math.min(1, rt.eqBars[i] + beatPulse * 0.14);
    const bh = Math.max(4, Math.round(val * maxBarH));
    const bx = eqX + 6 + i * (barW + barGap);
    const barColor = isFever
      ? FEVER_RAINBOW[(i + Math.floor(nowMs / 100)) % FEVER_RAINBOW.length]
      : i % 4 === 0
      ? '#38bdf8'
      : i % 4 === 1
      ? '#34d399'
      : i % 4 === 2
      ? '#fbbf24'
      : '#fb7185';
    // Segmented pixel equalizer bars
    const blocks = Math.max(1, Math.floor(bh / 6));
    for (let b = 0; b < blocks; b++) {
      rect(ctx, bx, baseY - (b + 1) * 6, barW, 4, b === blocks - 1 ? '#ffffff' : barColor);
    }
  }

  // Song Progress Bar
  const progX = px + 12;
  const progY = py + 402;
  const progW = pw - 24;
  const progress = Math.max(0, Math.min(1, rt.songTimeMs / Math.max(1, rt.durationMs)));
  const remainSec = Math.max(0, Math.ceil((rt.durationMs - Math.max(0, rt.songTimeMs)) / 1000));

  ctx.textAlign = 'left';
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('PROGRESS', progX, progY);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`${remainSec}s`, progX + progW, progY);

  rect(ctx, progX, progY + 8, progW, 10, '#0f172a');
  strokeRectFill(ctx, progX, progY + 8, progW, 10, 1, '#334155');
  const pFill = Math.round((progW - 2) * progress);
  if (pFill > 0) {
    rect(ctx, progX + 1, progY + 9, pFill, 8, rt.song.accentHex);
    rect(ctx, progX + 1, progY + 9, pFill, 2, '#ffffff');
  }

  // Keybind reminder
  ctx.textAlign = 'center';
  ctx.font = '10px monospace';
  ctx.fillStyle = '#64748b';
  ctx.fillText(hideKeyHints ? '轻触轨道 · 点击暂停' : 'D F J K · [P] 暂停', cx, py + 448);
}

// ---------------------------------------------------------------------------
// Main Component: FurryRhythmModal
// ---------------------------------------------------------------------------

export function FurryRhythmModal({
  open,
  character,
  onClose,
}: {
  open: boolean;
  character: CharacterConfig;
  onClose: () => void;
}) {
  const detectCompactStage = () =>
    typeof window !== 'undefined' && window.innerWidth < 640;
  const detectHideKeyHints = () =>
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));

  const [selectedSongId, setSelectedSongId] = useState<SongId>('sakura_stroll');
  const [muted, setMuted] = useState(false);
  const [audioOffsetMs, setAudioOffsetMs] = useState<number>(() => loadAudioOffsetMs());
  const [isCompactStage, setIsCompactStage] = useState<boolean>(detectCompactStage);
  const [hideKeyHints, setHideKeyHints] = useState<boolean>(detectHideKeyHints);
  const [showTouchPads, setShowTouchPads] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      (window.innerWidth < 640 ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches))
  );
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [bestRecords, setBestRecords] = useState<BestRecordsMap>(() => loadBestRecords());
  const [results, setResults] = useState<RunResults | null>(null);
  const [activePadVisual, setActivePadVisual] = useState<[boolean, boolean, boolean, boolean]>([
    false,
    false,
    false,
    false,
  ]);
  const [hud, setHud] = useState<LiveHudSnapshot>({
    phase: 'select',
    score: 0,
    combo: 0,
    maxCombo: 0,
    accuracy: 100,
    fever: false,
    progress: 0,
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
    totalNotes: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const resultsOverlayRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const characterRef = useRef<CharacterConfig>(character);
  characterRef.current = character;
  const occludedRef = useRef<boolean>(false);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const audioRef = useRef<RhythmAudioController | null>(null);
  const runtimeRef = useRef<RuntimeEngineState>(createInitialRuntime(SONGS[0], 'select', loadAudioOffsetMs()));
  const wasTownBgmPlayingRef = useRef(false);
  const fallbackStartPerfRef = useRef(0);
  const pausedAtPerfRef = useRef(0);
  const pausedRenderNowRef = useRef(0);
  const pointerReleaseTimersRef = useRef<Set<number>>(new Set());
  const kbHeldLanesRef = useRef<[Set<string>, Set<string>, Set<string>, Set<string>]>([
    new Set(),
    new Set(),
    new Set(),
    new Set(),
  ]);
  const padPointersRef = useRef<[Set<number>, Set<number>, Set<number>, Set<number>]>([
    new Set(),
    new Set(),
    new Set(),
    new Set(),
  ]);
  const canvasTapTimerByLaneRef = useRef<[number | null, number | null, number | null, number | null]>([
    null,
    null,
    null,
    null,
  ]);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const audioOffsetMsRef = useRef(audioOffsetMs);
  audioOffsetMsRef.current = audioOffsetMs;
  const selectedSongIdRef = useRef(selectedSongId);
  selectedSongIdRef.current = selectedSongId;
  const compactStageRef = useRef(isCompactStage);
  compactStageRef.current = isCompactStage;
  const hideKeyHintsRef = useRef(hideKeyHints);
  hideKeyHintsRef.current = hideKeyHints;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewport = () => {
      const compact = window.innerWidth < 640;
      const hideHints =
        window.innerWidth < 768 ||
        (typeof window.matchMedia === 'function' &&
          window.matchMedia('(pointer: coarse)').matches);
      compactStageRef.current = compact;
      hideKeyHintsRef.current = hideHints;
      setIsCompactStage((prev) => (prev === compact ? prev : compact));
      setHideKeyHints((prev) => (prev === hideHints ? prev : hideHints));
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  const adjustAudioOffset = useCallback((deltaMs: number) => {
    setAudioOffsetMs((prev) => {
      const next = clampAudioOffsetMs(prev + deltaMs);
      saveAudioOffsetMs(next);
      audioOffsetMsRef.current = next;
      runtimeRef.current.audioOffsetMs = next;
      if (!mutedRef.current) soundEngine.playClick();
      return next;
    });
  }, []);

  const selectedSong = useMemo(
    () => SONGS.find((s) => s.id === selectedSongId) ?? SONGS[0],
    [selectedSongId]
  );

  const syncHudFromRuntime = useCallback((rt: RuntimeEngineState) => {
    setHud({
      phase: rt.phase,
      score: rt.score,
      combo: rt.combo,
      maxCombo: rt.maxCombo,
      accuracy: computeAccuracy(rt.perfect, rt.great, rt.good, rt.miss),
      fever: rt.combo >= FEVER_COMBO_THRESHOLD,
      progress: Math.max(0, Math.min(1, rt.songTimeMs / Math.max(1, rt.durationMs))),
      perfect: rt.perfect,
      great: rt.great,
      good: rt.good,
      miss: rt.miss,
      totalNotes: rt.notes.length,
    });
  }, []);

  const stopAudioEngine = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.dispose();
      audioRef.current = null;
    }
  }, []);

  const releaseRhythmBgmLock = useCallback(() => {
    worldBgmEngine.setExternalMute(false, 'furry_rhythm');
    if (wasTownBgmPlayingRef.current) {
      wasTownBgmPlayingRef.current = false;
      soundEngine.startBgm();
    }
  }, []);

  const finishSongAndAward = useCallback(
    (rt: RuntimeEngineState) => {
      if (rt.resultsCredited) return;
      rt.resultsCredited = true;
      rt.phase = 'results';

      // Count any straggling unjudged notes as miss
      for (const n of rt.notes) {
        if (!n.judged) {
          n.judged = true;
          n.result = 'MISS';
          rt.miss += 1;
        }
      }

      const accuracy = computeAccuracy(rt.perfect, rt.great, rt.good, rt.miss);
      const rank = computeRank(accuracy);
      const totalNotes = rt.notes.length;
      const isFullCombo = rt.miss === 0 && totalNotes > 0;

      // Clear bonus (requires hitting at least some notes so AFK doesn't farm full reward)
      const hitCount = rt.perfect + rt.great + rt.good;
      const baseCoins =
        hitCount === 0
          ? 0
          : accuracy >= 50
          ? rt.song.clearBonus
          : Math.max(8, Math.round(rt.song.clearBonus * 0.45));
      const rankBonus = rank === 'S' ? 15 : rank === 'A' ? 8 : 0;
      const fcBonus = isFullCombo ? 12 : 0;
      const bonusCoins = hitCount === 0 ? 0 : rankBonus + fcBonus;
      const plannedCoins = baseCoins + bonusCoins;
      let totalCoinsEarned = 0;
      let creditFailed = false;

      if (plannedCoins > 0) {
        const credit = tryAddTownHoneyCoins(plannedCoins);
        if (credit.ok) {
          totalCoinsEarned = credit.appliedDelta;
          setHoneyCoins(credit.coins);
        } else {
          creditFailed = true;
          totalCoinsEarned = 0;
          setHoneyCoins(credit.coins);
        }
      } else {
        setHoneyCoins(getTownHoneyCoins());
      }

      // Persist best score per song in localStorage
      const currentBest = loadBestRecords();
      const prev = currentBest[rt.song.id];
      const beatBest = rt.score > 0 && (!prev || rt.score > prev.score);
      let isNewBest = false;
      let recordSaveFailed = false;
      if (beatBest || (prev && (accuracy > prev.accuracy || rt.maxCombo > prev.maxCombo))) {
        const bestAccuracy = Math.max(accuracy, prev?.accuracy ?? 0);
        const nextBest: BestRecordsMap = {
          ...currentBest,
          [rt.song.id]: {
            score: Math.max(rt.score, prev?.score ?? 0),
            accuracy: bestAccuracy,
            rank: computeRank(bestAccuracy),
            maxCombo: Math.max(rt.maxCombo, prev?.maxCombo ?? 0),
          },
        };
        if (saveBestRecords(nextBest)) {
          isNewBest = beatBest;
          setBestRecords(nextBest);
        } else {
          recordSaveFailed = true;
        }
      }

      stopAudioEngine();
      releaseRhythmBgmLock();
      if (accuracy >= 65) {
        emitKoiVictoryShower(rt.koiParticles, CANVAS_W * 0.5, HW_JUDGE_Y - 40, isFullCombo ? 38 : 26);
      }
      if (!mutedRef.current) {
        soundEngine.playSecretUnlock();
      }

      setResults({
        songId: rt.song.id,
        score: rt.score,
        accuracy,
        rank,
        maxCombo: rt.maxCombo,
        perfect: rt.perfect,
        great: rt.great,
        good: rt.good,
        miss: rt.miss,
        totalNotes,
        isFullCombo,
        isNewBest,
        baseCoins: creditFailed ? 0 : baseCoins,
        bonusCoins: creditFailed ? 0 : bonusCoins,
        totalCoinsEarned,
        creditFailed,
        recordSaveFailed,
      });
      syncHudFromRuntime(rt);
    },
    [releaseRhythmBgmLock, stopAudioEngine, syncHudFromRuntime]
  );

  const spawnHitVfx = useCallback(
    (
      rt: RuntimeEngineState,
      lane: LaneIndex,
      judgment: JudgmentType,
      ptsAwarded: number,
      isFever: boolean,
      signedDeltaMs = 0
    ) => {
      const lb = laneBoundsAtY(lane, HW_JUDGE_Y);
      const style = LANES[lane];
      const cx = lb.cx;
      const cy = HW_JUDGE_Y;

      if (judgment === 'MISS') {
        rt.laneMissShake[lane] = 0.25;
        rt.mascotMissTimer = 0.45;
        pushRhythmCapped(rt.callouts, {
          text: 'MISS',
          subText: '',
          color: '#fb7185',
          x: CANVAS_W / 2,
          y: 254,
          life: 0.55,
          maxLife: 0.55,
        }, MAX_RHYTHM_CALLOUTS);
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6 + Math.random() * 0.3;
          const spd = 45 + Math.random() * 55;
          pushRhythmCapped(rt.particles, {
            x: cx,
            y: cy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 15,
            size: 4,
            color: '#fb7185',
            life: 0.28,
            maxLife: 0.28,
          }, MAX_RHYTHM_PARTICLES);
        }
        for (let i = 0; i < 3; i++) {
          spawnKoiParticle(rt.koiParticles, {
            kind: 'crystalShard',
            x: cx + (Math.random() - 0.5) * 14,
            y: cy,
            vx: (Math.random() - 0.5) * 90,
            vy: -30 - Math.random() * 40,
            color: '#fb7185',
            coreColor: '#fecdd3',
            size: 3.5,
            maxLife: 0.32,
            gravity: 210,
          });
        }
        return;
      }

      rt.laneFlash[lane] = 1.0;
      rt.mascotBounce = judgment === 'PERFECT' ? 1.0 : 0.65;
      rt.mascotHappyTimer = 0.4;

      // Spawn real pixelfx explosion + koi-density micro-pixel burst right on the receptor!
      rt.seedCounter += 1;
      if (judgment === 'PERFECT') {
        pushRhythmCapped(rt.pixelfxList, {
          kind: isFever ? 'magicNova' : 'critImpact',
          x: cx,
          y: cy,
          angle: ((rt.seedCounter * 1.1) % Math.PI) - Math.PI / 2,
          colorOuter: isFever ? '#f472b6' : style.primary,
          colorCore: isFever ? '#fef08a' : style.light,
          scale: isFever ? 1.35 : 1.12,
          life: 0.34,
          maxLife: 0.34,
          seed: rt.seedCounter,
        }, MAX_RHYTHM_PIXELFX);
        // Radiant golden starGlint + shockRing + optional pawPrint when combo >= 10
        emitKoiBurst(rt.koiParticles, cx, cy, isFever ? '#facc15' : '#fde047', {
          kind: 'starGlint',
          count: isFever ? 16 : 13,
          speed: 155,
          coreColor: '#ffffff',
          ringRadius: isFever ? 32 : 26,
          gravity: 75,
          withPaw: rt.combo >= 10,
        });
        // Fluttering petals rising from receptor lane
        const petalCount = isFever ? 6 : 4;
        for (let i = 0; i < petalCount; i++) {
          const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
          const spd = 75 + Math.random() * 95;
          spawnKoiParticle(rt.koiParticles, {
            kind: 'petal',
            x: cx + (Math.random() - 0.5) * 18,
            y: cy - 2,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 20,
            color: i % 2 === 0 ? '#f472b6' : isFever ? '#fde047' : style.light,
            coreColor: '#fff1f2',
            size: 4.5 + Math.random() * 2,
            maxLife: 0.58 + Math.random() * 0.32,
            gravity: 55,
            drag: 0.955,
          });
        }
      } else if (judgment === 'GREAT') {
        pushRhythmCapped(rt.pixelfxList, {
          kind: 'magicNova',
          x: cx,
          y: cy,
          angle: 0,
          colorOuter: style.primary,
          colorCore: style.light,
          scale: 0.85,
          life: 0.28,
          maxLife: 0.28,
          seed: rt.seedCounter,
        }, MAX_RHYTHM_PIXELFX);
        // Vibrant cyan/pink electric hit + crystalShard burst
        const accentCol = lane % 2 === 0 ? '#38bdf8' : '#f472b6';
        emitKoiElectricHit(rt.koiParticles, cx, cy, accentCol, 9);
        emitKoiBurst(rt.koiParticles, cx, cy, style.primary, {
          kind: 'crystalShard',
          count: 9,
          speed: 125,
          coreColor: style.light,
          ringRadius: 20,
          gravity: 110,
        });
      } else {
        // GOOD hit: crisp cyan electric sparks + crystalShard burst
        emitKoiElectricHit(rt.koiParticles, cx, cy, '#38bdf8', 6);
        for (let i = 0; i < 4; i++) {
          const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
          const spd = 65 + Math.random() * 75;
          spawnKoiParticle(rt.koiParticles, {
            kind: 'crystalShard',
            x: cx + (Math.random() - 0.5) * 12,
            y: cy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            color: lane % 2 === 0 ? '#38bdf8' : '#f472b6',
            coreColor: '#ffffff',
            size: 4,
            maxLife: 0.34,
            gravity: 120,
          });
        }
      }

      // Crisp pixel starburst particles
      const count = judgment === 'PERFECT' ? 14 : judgment === 'GREAT' ? 9 : 6;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const spd = (judgment === 'PERFECT' ? 95 : 65) + Math.random() * 115;
        pushRhythmCapped(rt.particles, {
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          size: i % 3 === 0 ? 6 : 4,
          color:
            i % 4 === 0
              ? '#ffffff'
              : isFever && i % 2 === 0
              ? FEVER_RAINBOW[i % FEVER_RAINBOW.length]
              : style.primary,
          life: 0.32 + Math.random() * 0.18,
          maxLife: 0.5,
        }, MAX_RHYTHM_PARTICLES);
      }

      // Mascot musical note pop
      if (judgment === 'PERFECT' || rt.combo % 3 === 0) {
        pushRhythmCapped(rt.mascotNotes, {
          x: 68 + Math.random() * 58,
          y: 172 + Math.random() * 24,
          vy: -36 - Math.random() * 22,
          char: isFever ? '★' : Math.random() > 0.5 ? '♪' : '♫',
          color: isFever ? '#fde047' : style.light,
          life: 0.72,
          maxLife: 0.72,
        }, MAX_RHYTHM_MASCOT_NOTES);
      }

      // Callout banner (with EARLY/LATE micro-label on GREAT and GOOD)
      const calloutText =
        judgment === 'PERFECT' ? 'PERFECT!' : judgment === 'GREAT' ? 'GREAT' : 'GOOD';
      const calloutColor =
        judgment === 'PERFECT' ? '#fde047' : judgment === 'GREAT' ? '#34d399' : '#38bdf8';
      const showTiming = judgment === 'GREAT' || judgment === 'GOOD';
      const timingText: 'EARLY' | 'LATE' | undefined = showTiming
        ? signedDeltaMs < 0
          ? 'EARLY'
          : 'LATE'
        : undefined;
      const timingColor =
        timingText === 'EARLY' ? '#7dd3fc' : timingText === 'LATE' ? '#fb8a6b' : undefined;
      pushRhythmCapped(rt.callouts, {
        text: calloutText,
        subText: `+${ptsAwarded}${isFever ? ' (×2)' : ''}`,
        timingText,
        timingColor,
        color: calloutColor,
        x: CANVAS_W / 2,
        y: 254,
        life: 0.52,
        maxLife: 0.52,
      }, MAX_RHYTHM_CALLOUTS);
    },
    []
  );

  const handleLanePress = useCallback(
    (lane: LaneIndex) => {
      const rt = runtimeRef.current;
      if (rt.phase !== 'playing') return;

      rt.laneDown[lane] = true;
      rt.laneFlash[lane] = Math.max(rt.laneFlash[lane], 0.55);
      setActivePadVisual((prev) => {
        if (prev[lane]) return prev;
        const next: [boolean, boolean, boolean, boolean] = [...prev] as [boolean, boolean, boolean, boolean];
        next[lane] = true;
        return next;
      });

      // Find earliest unjudged note in this lane within the hit window (live song clock + audio latency offset)
      const fallbackMs = performance.now() - fallbackStartPerfRef.current;
      const liveSongTimeMs = audioRef.current?.getSongTimeMs(fallbackMs) ?? fallbackMs;
      const judgeTimeMs = liveSongTimeMs - rt.audioOffsetMs;
      let candidate: BeatNote | null = null;
      let bestAbsDelta = Infinity;
      let bestSignedDelta = 0;
      for (const note of rt.notes) {
        if (note.judged || note.lane !== lane) continue;
        const delta = judgeTimeMs - note.timeMs;
        const absDelta = Math.abs(delta);
        if (absDelta <= EARLY_MISS_MAX_MS && absDelta < bestAbsDelta) {
          bestAbsDelta = absDelta;
          bestSignedDelta = delta;
          candidate = note;
        }
        if (note.timeMs - judgeTimeMs > EARLY_MISS_MAX_MS) break;
      }

      if (!candidate) {
        audioRef.current?.playEmptyTap();
        return;
      }

      candidate.judged = true;

      let judgment: JudgmentType;
      let basePts = 0;
      if (bestAbsDelta <= PERFECT_MS) {
        judgment = 'PERFECT';
        basePts = PERFECT_PTS;
      } else if (bestAbsDelta <= GREAT_MS) {
        judgment = 'GREAT';
        basePts = GREAT_PTS;
      } else if (bestAbsDelta <= GOOD_MS) {
        judgment = 'GOOD';
        basePts = GOOD_PTS;
      } else {
        judgment = 'MISS';
        basePts = 0;
      }

      candidate.result = judgment;

      if (judgment === 'MISS') {
        rt.miss += 1;
        rt.combo = 0;
        audioRef.current?.playHitSfx('MISS', candidate.midi, false);
        spawnHitVfx(rt, lane, 'MISS', 0, false, bestSignedDelta);
      } else {
        if (judgment === 'PERFECT') rt.perfect += 1;
        else if (judgment === 'GREAT') rt.great += 1;
        else rt.good += 1;

        rt.combo += 1;
        if (rt.combo > rt.maxCombo) rt.maxCombo = rt.combo;

        const isFever = rt.combo >= FEVER_COMBO_THRESHOLD;
        const mult = isFever ? 2 : 1;
        const ptsAwarded = basePts * mult;
        rt.score += ptsAwarded;

        // Kick equalizer bar on hit
        rt.eqBars[lane * 3] = 1.0;
        rt.eqBars[lane * 3 + 1] = 0.85;

        audioRef.current?.playHitSfx(judgment, candidate.midi, isFever);
        spawnHitVfx(rt, lane, judgment, ptsAwarded, isFever, bestSignedDelta);
      }
    },
    [spawnHitVfx]
  );

  const cancelPendingCanvasTapTimer = useCallback((lane: LaneIndex) => {
    const tid = canvasTapTimerByLaneRef.current[lane];
    if (tid !== null) {
      window.clearTimeout(tid);
      pointerReleaseTimersRef.current.delete(tid);
      canvasTapTimerByLaneRef.current[lane] = null;
    }
  }, []);

  const handleLaneRelease = useCallback((lane: LaneIndex) => {
    if (
      kbHeldLanesRef.current[lane].size > 0 ||
      padPointersRef.current[lane].size > 0 ||
      canvasTapTimerByLaneRef.current[lane] !== null
    ) {
      return;
    }
    runtimeRef.current.laneDown[lane] = false;
    setActivePadVisual((prev) => {
      if (!prev[lane]) return prev;
      const next: [boolean, boolean, boolean, boolean] = [...prev] as [boolean, boolean, boolean, boolean];
      next[lane] = false;
      return next;
    });
  }, []);

  const clearPointerReleaseTimers = useCallback(() => {
    pointerReleaseTimersRef.current.forEach((tid) => window.clearTimeout(tid));
    pointerReleaseTimersRef.current.clear();
    canvasTapTimerByLaneRef.current = [null, null, null, null];
  }, []);

  const clearAllLaneSources = useCallback(() => {
    clearPointerReleaseTimers();
    kbHeldLanesRef.current.forEach((s) => s.clear());
    padPointersRef.current.forEach((s) => s.clear());
    runtimeRef.current.laneDown = [false, false, false, false];
    setActivePadVisual([false, false, false, false]);
  }, [clearPointerReleaseTimers]);

  const startSong = useCallback(
    (songIdToPlay: SongId) => {
      clearAllLaneSources();
      stopAudioEngine();
      pausedAtPerfRef.current = 0;
      pausedRenderNowRef.current = 0;
      const songDef = SONGS.find((s) => s.id === songIdToPlay) ?? SONGS[0];
      setSelectedSongId(songDef.id);
      setResults(null);
      setActivePadVisual([false, false, false, false]);

      // Pause cozy town BGM during rhythm track so audio stays crystal clear
      worldBgmEngine.setExternalMute(true, 'furry_rhythm');
      if (soundEngine.bgmPlaying) {
        wasTownBgmPlayingRef.current = true;
        soundEngine.stopBgm();
      }

      const freshRt = createInitialRuntime(songDef, 'playing', audioOffsetMsRef.current);
      runtimeRef.current = freshRt;

      const controller = new RhythmAudioController();
      controller.setMuted(mutedRef.current);
      controller.initAndStart();
      audioRef.current = controller;
      fallbackStartPerfRef.current = performance.now() + LEAD_IN_SEC * 1000;

      syncHudFromRuntime(freshRt);
      wakeLoopRef.current?.();
    },
    [clearAllLaneSources, stopAudioEngine, syncHudFromRuntime]
  );

  const returnToSongSelect = useCallback(() => {
    clearAllLaneSources();
    stopAudioEngine();
    releaseRhythmBgmLock();
    pausedAtPerfRef.current = 0;
    pausedRenderNowRef.current = 0;
    setActivePadVisual([false, false, false, false]);
    setResults(null);
    const previewRt = createInitialRuntime(selectedSong, 'select', audioOffsetMsRef.current);
    runtimeRef.current = previewRt;
    syncHudFromRuntime(previewRt);
    wakeLoopRef.current?.();
  }, [clearAllLaneSources, releaseRhythmBgmLock, selectedSong, stopAudioEngine, syncHudFromRuntime]);

  const togglePause = useCallback(() => {
    const rt = runtimeRef.current;
    if (rt.phase === 'playing') {
      clearAllLaneSources();
      rt.phase = 'paused';
      const nowPerf = performance.now();
      pausedAtPerfRef.current = nowPerf;
      pausedRenderNowRef.current = nowPerf;
      audioRef.current?.pause();
      if (!mutedRef.current) soundEngine.playClick();
      syncHudFromRuntime(rt);
    } else if (rt.phase === 'paused') {
      rt.phase = 'playing';
      if (pausedAtPerfRef.current > 0) {
        fallbackStartPerfRef.current += performance.now() - pausedAtPerfRef.current;
        pausedAtPerfRef.current = 0;
      }
      pausedRenderNowRef.current = 0;
      while (
        rt.nextAudioIdx > 0 &&
        rt.audioEvents[rt.nextAudioIdx - 1].timeMs >= rt.songTimeMs - 20
      ) {
        rt.nextAudioIdx -= 1;
      }
      audioRef.current?.resume(rt.songTimeMs);
      if (!mutedRef.current) soundEngine.playClick();
      syncHudFromRuntime(rt);
      wakeLoopRef.current?.();
    }
  }, [clearAllLaneSources, syncHudFromRuntime]);

  const pauseOnVisibilityHide = useCallback(() => {
    clearAllLaneSources();
    const rt = runtimeRef.current;
    if (rt.phase !== 'playing') return;
    togglePause();
  }, [clearAllLaneSources, togglePause]);

  useVisibilityPause(pauseOnVisibilityHide, open, { includeBlur: true });

  useEffect(() => {
    if (!open) {
      occludedRef.current = false;
      return;
    }
    const checkOcclusion = () => {
      const occluded = isElementOccludedByBlockingDialog(modalRef.current);
      const wasOccluded = occludedRef.current;
      occludedRef.current = occluded;
      if (occluded) {
        pauseOnVisibilityHide();
        stopLoopRef.current?.();
      } else if (wasOccluded) {
        wakeLoopRef.current?.();
      }
    };
    checkOcclusion();
    return subscribeVisibleDialogs(checkOcclusion);
  }, [open, pauseOnVisibilityHide]);

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (runtimeRef.current.phase !== 'playing') return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rectBounds = canvas.getBoundingClientRect();
      if (rectBounds.width <= 0 || rectBounds.height <= 0) return;
      const cx = compactStageRef.current
        ? COMPACT_OFFSET_X + ((e.clientX - rectBounds.left) / rectBounds.width) * COMPACT_CANVAS_W
        : ((e.clientX - rectBounds.left) / rectBounds.width) * CANVAS_W;
      const cy = ((e.clientY - rectBounds.top) / rectBounds.height) * CANVAS_H;
      if (cy < HW_TOP_Y || cy > HW_BOTTOM_Y) return;
      const hw = highwayBoundsAtY(Math.min(HW_JUDGE_Y, Math.max(HW_TOP_Y, cy)));
      if (cx < hw.left - 12 || cx > hw.right + 12) return;
      const clampedX = Math.max(hw.left, Math.min(hw.right - 0.01, cx));
      const laneIdx = Math.max(0, Math.min(3, Math.floor(((clampedX - hw.left) / hw.width) * 4))) as LaneIndex;
      cancelPendingCanvasTapTimer(laneIdx);
      handleLanePress(laneIdx);
      const tid = window.setTimeout(() => {
        pointerReleaseTimersRef.current.delete(tid);
        if (canvasTapTimerByLaneRef.current[laneIdx] === tid) {
          canvasTapTimerByLaneRef.current[laneIdx] = null;
        }
        handleLaneRelease(laneIdx);
      }, 110);
      canvasTapTimerByLaneRef.current[laneIdx] = tid;
      pointerReleaseTimersRef.current.add(tid);
    },
    [cancelPendingCanvasTapTimer, handleLanePress, handleLaneRelease]
  );

  const handlePadPointerDown = useCallback(
    (lane: LaneIndex, pointerId: number) => {
      if (runtimeRef.current.phase !== 'playing') return;
      if (padPointersRef.current[lane].has(pointerId)) return;
      cancelPendingCanvasTapTimer(lane);
      padPointersRef.current[lane].add(pointerId);
      handleLanePress(lane);
    },
    [cancelPendingCanvasTapTimer, handleLanePress]
  );

  const handlePadPointerRelease = useCallback(
    (lane: LaneIndex, pointerId: number) => {
      padPointersRef.current[lane].delete(pointerId);
      handleLaneRelease(lane);
    },
    [handleLaneRelease]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      return next;
    });
  }, []);

  // Refresh wallet & records when modal opens; clean up completely when closed/unmounted
  useEffect(() => {
    if (!open) {
      clearAllLaneSources();
      stopAudioEngine();
      releaseRhythmBgmLock();
      return;
    }

    const nextOffset = loadAudioOffsetMs();
    setAudioOffsetMs(nextOffset);
    audioOffsetMsRef.current = nextOffset;
    setHoneyCoins(getTownHoneyCoins());
    setBestRecords(loadBestRecords());
    setResults(null);
    const previewRt = createInitialRuntime(selectedSong, 'select', nextOffset);
    runtimeRef.current = previewRt;
    syncHudFromRuntime(previewRt);

    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea !== window.localStorage) return;
      if (
        ev.key !== null &&
        ev.key !== BEST_SCORE_STORAGE_KEY &&
        ev.key !== AUDIO_OFFSET_STORAGE_KEY &&
        ev.key !== 'dongdong_lying_flat_v1'
      ) {
        return;
      }
      setHoneyCoins(getTownHoneyCoins());
      setBestRecords(loadBestRecords());
      if (ev.key === null || ev.key === AUDIO_OFFSET_STORAGE_KEY) {
        const syncedOffset = loadAudioOffsetMs();
        setAudioOffsetMs(syncedOffset);
        audioOffsetMsRef.current = syncedOffset;
        runtimeRef.current.audioOffsetMs = syncedOffset;
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('storage', handleStorage);
      clearAllLaneSources();
      stopAudioEngine();
      releaseRhythmBgmLock();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Live-sync Rhythm master gain with global BGM mute & volume while mounted
  useEffect(() => {
    if (!open) return;
    return worldBgmEngine.subscribe(() => {
      audioRef.current?.syncGlobalGain();
    });
  }, [open]);

  // Reload wallet & records and reset cleanly to song-select on save-slot switch
  useEffect(() => {
    const handleSaveSlotChanged = () => {
      clearAllLaneSources();
      stopAudioEngine();
      releaseRhythmBgmLock();
      pausedAtPerfRef.current = 0;
      pausedRenderNowRef.current = 0;
      const nextOffset = loadAudioOffsetMs();
      setAudioOffsetMs(nextOffset);
      audioOffsetMsRef.current = nextOffset;
      setHoneyCoins(getTownHoneyCoins());
      setBestRecords(loadBestRecords());
      setResults(null);
      const songDef = SONGS.find((s) => s.id === selectedSongIdRef.current) ?? SONGS[0];
      const previewRt = createInitialRuntime(songDef, 'select', nextOffset);
      runtimeRef.current = previewRt;
      syncHudFromRuntime(previewRt);
      wakeLoopRef.current?.();
    };
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    };
  }, [clearAllLaneSources, releaseRhythmBgmLock, stopAudioEngine, syncHudFromRuntime]);

  // Update preview backdrop when changing selected song on the select screen
  useEffect(() => {
    if (!open) return;
    if (runtimeRef.current.phase === 'select') {
      const previewRt = createInitialRuntime(selectedSong, 'select', audioOffsetMsRef.current);
      runtimeRef.current = previewRt;
      syncHudFromRuntime(previewRt);
    }
  }, [open, selectedSong, syncHudFromRuntime]);

  // Keyboard listener (Select nav: ←/→ or A/D + Enter/Space | Playing: D/F/J/K + P/Esc pause + R restart + M mute)
  useEffect(() => {
    if (!open) return;

    const keyToLane = (code: string, key: string): LaneIndex | null => {
      const k = key.toLowerCase();
      if (code === 'KeyD' || k === 'd') return 0;
      if (code === 'KeyF' || k === 'f') return 1;
      if (code === 'KeyJ' || k === 'j') return 2;
      if (code === 'KeyK' || k === 'k') return 3;
      return null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Escape' || e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          fsBtn?.setAttribute('aria-pressed', 'false');
          if (!mutedRef.current) soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (runtimeRef.current.phase === 'playing') {
          togglePause();
          return;
        }
        stopAudioEngine();
        onCloseRef.current();
        return;
      }

      if (e.code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        toggleMute();
        return;
      }

      // Song Select keyboard navigation: ArrowLeft/ArrowRight or A/D cycle songs, Enter/Space starts!
      if (runtimeRef.current.phase === 'select') {
        const lower = e.key.toLowerCase();
        if (e.code === 'ArrowLeft' || e.code === 'KeyA' || lower === 'a') {
          e.preventDefault();
          if (!e.repeat) {
            setSelectedSongId((prev) => {
              const idx = SONGS.findIndex((s) => s.id === prev);
              const nextIdx = (idx - 1 + SONGS.length) % SONGS.length;
              return SONGS[nextIdx].id;
            });
            if (!mutedRef.current) soundEngine.playClick();
          }
          return;
        }
        if (e.code === 'ArrowRight' || e.code === 'KeyD' || lower === 'd') {
          e.preventDefault();
          if (!e.repeat) {
            setSelectedSongId((prev) => {
              const idx = SONGS.findIndex((s) => s.id === prev);
              const nextIdx = (idx + 1) % SONGS.length;
              return SONGS[nextIdx].id;
            });
            if (!mutedRef.current) soundEngine.playClick();
          }
          return;
        }
        if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
          if (
            Boolean(
              (e.target as HTMLElement | null)?.closest('button, a[href], summary, [role="button"]')
            )
          ) {
            return;
          }
          e.preventDefault();
          startSong(selectedSongIdRef.current);
          return;
        }
        return;
      }

      // Pause/Resume with P only (Space/Enter NEVER trigger buttons or pause mid-song so thumbs below D F J K stay safe!)
      if (
        runtimeRef.current.phase === 'playing' &&
        (e.code === 'Space' || e.key === ' ' || e.code === 'Enter' || e.key === 'Enter')
      ) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        return;
      }

      if (e.code === 'KeyP' && !e.repeat) {
        const ph = runtimeRef.current.phase;
        if (ph === 'playing' || ph === 'paused') {
          e.preventDefault();
          togglePause();
          return;
        }
      }

      if (e.code === 'KeyR' && !e.repeat) {
        const ph = runtimeRef.current.phase;
        if (ph === 'paused' || ph === 'results') {
          e.preventDefault();
          startSong(runtimeRef.current.song.id);
          return;
        }
      }

      const lane = keyToLane(e.code, e.key);
      if (lane !== null && runtimeRef.current.phase === 'playing') {
        e.preventDefault();
        const keyToken = e.code || e.key.toLowerCase();
        if (!e.repeat && !kbHeldLanesRef.current[lane].has(keyToken)) {
          cancelPendingCanvasTapTimer(lane);
          kbHeldLanesRef.current[lane].add(keyToken);
          handleLanePress(lane);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const lane = keyToLane(e.code, e.key);
      if (lane !== null) {
        const keyToken = e.code || e.key.toLowerCase();
        kbHeldLanesRef.current[lane].delete(keyToken);
        handleLaneRelease(lane);
      }
    };

    const onBlur = () => {
      clearAllLaneSources();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      clearAllLaneSources();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [open, cancelPendingCanvasTapTimer, clearAllLaneSources, handleLanePress, handleLaneRelease, togglePause, toggleMute, startSong, stopAudioEngine]);

  // Hand off focus to the results overlay if touch pads unmount while focused
  useEffect(() => {
    if (!open || hud.phase !== 'results') return;
    const rafId = window.requestAnimationFrame(() => {
      const modalEl = modalRef.current;
      const ownDialog = modalEl?.closest<HTMLElement>('[role="dialog"]') ?? modalEl;
      if (!ownDialog || !ownDialog.isConnected || !isElementTopmostDialog(ownDialog)) return;
      const active = document.activeElement;
      const dropped =
        !active ||
        active === document.body ||
        active === document.documentElement ||
        !active.isConnected ||
        (active instanceof HTMLButtonElement && active.disabled);
      if (!dropped) return;
      const target =
        resultsOverlayRef.current && resultsOverlayRef.current.isConnected
          ? resultsOverlayRef.current
          : modalEl;
      if (target && target.isConnected) {
        target.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, hud.phase]);

  // 60 FPS Main Simulation, Audio Lookahead Scheduler, and Canvas Render Loop
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let rafId = 0;
    let lastFrameMs = performance.now();
    let hudAccum = 0;

    const renderPausedFrame = (nowMs: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderRhythmCanvas(ctx, runtimeRef.current, characterRef.current, pausedRenderNowRef.current || nowMs, {
          compactStage: compactStageRef.current,
          hideKeyHints: hideKeyHintsRef.current,
        });
      }
    };

    const tick = (nowMs: number) => {
      if (cancelled) return;
      rafId = 0;

      const rt = runtimeRef.current;

      if (rt.phase === 'paused') {
        renderPausedFrame(nowMs);
        return;
      }

      if ((typeof document !== 'undefined' && document.hidden) || occludedRef.current) {
        return;
      }

      const dt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      // Update ambient stage petals
      for (const p of rt.stagePetals) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > CANVAS_H + 8) {
          p.y = -8;
          p.x = Math.random() * CANVAS_W;
        }
        if (p.x < -10) p.x = CANVAS_W + 10;
        if (p.x > CANVAS_W + 10) p.x = -10;
      }

      // Decay flashes, mascot bounce, equalizer bars
      for (let i = 0; i < 4; i++) {
        rt.laneFlash[i] = Math.max(0, rt.laneFlash[i] - dt * 4.2);
        rt.laneMissShake[i] = Math.max(0, rt.laneMissShake[i] - dt);
      }
      rt.mascotBounce = Math.max(0, rt.mascotBounce - dt * 4.5);
      rt.mascotHappyTimer = Math.max(0, rt.mascotHappyTimer - dt);
      rt.mascotMissTimer = Math.max(0, rt.mascotMissTimer - dt);
      for (let i = 0; i < rt.eqBars.length; i++) {
        rt.eqBars[i] = Math.max(0.1, rt.eqBars[i] - dt * 1.9);
      }

      // Update starburst & koi-density micro-pixel particles
      for (let i = rt.particles.length - 1; i >= 0; i--) {
        const pt = rt.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 260 * dt;
        pt.life -= dt;
        if (pt.life <= 0) rt.particles.splice(i, 1);
      }
      updateKoiParticles(rt.koiParticles, dt);

      // Hold notes / high combo -> continuous glittering emitKoiTrail & rising ribbons from hit lane!
      if (rt.phase === 'playing') {
        rt.trailAccum += dt;
        if (rt.trailAccum >= 0.045) {
          rt.trailAccum = 0;
          const isHighCombo = rt.combo >= 10;
          const isFever = rt.combo >= FEVER_COMBO_THRESHOLD;
          for (let l = 0; l < 4; l++) {
            const lane = l as LaneIndex;
            const held = rt.laneDown[lane];
            const hotFlash = isHighCombo && rt.laneFlash[lane] > 0.22;
            if (!held && !hotFlash) continue;
            const lb = laneBoundsAtY(lane, HW_JUDGE_Y);
            const style = LANES[lane];
            const trailCol = isFever
              ? FEVER_RAINBOW[(Math.floor(nowMs / 90) + lane) % FEVER_RAINBOW.length]
              : style.primary;
            const sx = lb.cx + (Math.random() - 0.5) * (lb.w * 0.55);
            const sy = HW_JUDGE_Y - 6;
            emitKoiTrail(rt.koiParticles, sx, sy, trailCol, 'starGlint', isFever ? 4.2 : 3.4);
            // Rising fluttering glittering ribbon streaming upward along the hit lane
            spawnKoiParticle(rt.koiParticles, {
              kind: 'confettiRibbon',
              x: sx,
              y: sy,
              vx: (Math.random() - 0.5) * 34,
              vy: -(135 + Math.random() * 90),
              color: isFever ? trailCol : style.light,
              coreColor: '#ffffff',
              size: isFever ? 5.2 : 4.2,
              maxLife: 0.45 + Math.random() * 0.25,
              gravity: -25,
              drag: 0.96,
            });
          }
        }
      }

      // Update pixelfx bursts
      for (let i = rt.pixelfxList.length - 1; i >= 0; i--) {
        const fx = rt.pixelfxList[i];
        fx.life -= dt;
        if (fx.life <= 0) rt.pixelfxList.splice(i, 1);
      }

      // Update floating callouts
      for (let i = rt.callouts.length - 1; i >= 0; i--) {
        const c = rt.callouts[i];
        c.life -= dt;
        if (c.life <= 0) rt.callouts.splice(i, 1);
      }

      // Update mascot floating notes
      for (let i = rt.mascotNotes.length - 1; i >= 0; i--) {
        const mn = rt.mascotNotes[i];
        mn.y += mn.vy * dt;
        mn.life -= dt;
        if (mn.life <= 0) rt.mascotNotes.splice(i, 1);
      }

      if (rt.phase === 'playing') {
        // Precise AudioContext-synced song clock (fallback to performance.now if AudioContext unavailable or suspended)
        const fallbackSongTimeMs = nowMs - fallbackStartPerfRef.current;
        const audioTimeMs = audioRef.current?.getSongTimeMs(fallbackSongTimeMs);
        if (audioTimeMs !== null && audioTimeMs !== undefined) {
          rt.songTimeMs = audioTimeMs;
          fallbackStartPerfRef.current = nowMs - audioTimeMs;
        } else {
          rt.songTimeMs = fallbackSongTimeMs;
        }

        // Fast-forward past stale events once AudioContext is running so audio never bursts late notes
        if (audioTimeMs !== null && audioTimeMs !== undefined) {
          while (
            rt.nextAudioIdx < rt.audioEvents.length &&
            rt.audioEvents[rt.nextAudioIdx].timeMs < rt.songTimeMs - 80
          ) {
            rt.nextAudioIdx += 1;
          }
        }

        // Lookahead Web Audio Scheduler (140ms lookahead for zero jitter!)
        const lookaheadMs = rt.songTimeMs + 140;
        while (
          rt.nextAudioIdx < rt.audioEvents.length &&
          rt.audioEvents[rt.nextAudioIdx].timeMs <= lookaheadMs
        ) {
          const ev = rt.audioEvents[rt.nextAudioIdx];
          if (!audioRef.current?.scheduleEvent(ev)) {
            break;
          }
          // Pulse equalizer bars according to musical energy
          const energy = ev.eqEnergy ?? 0.5;
          for (let b = 0; b < rt.eqBars.length; b++) {
            const shape = 0.5 + 0.5 * Math.sin(b * 0.8 + rt.nextAudioIdx * 0.7);
            rt.eqBars[b] = Math.max(rt.eqBars[b], Math.min(1, energy * (0.45 + shape * 0.55)));
          }
          rt.nextAudioIdx += 1;
        }

        // Auto-miss any note that passed > 190ms past judgment bar (with audio offset applied)
        // Amortized O(1) via monotonic cursor (rt.notes is sorted ascending by timeMs)
        const judgeTimeMs = rt.songTimeMs - rt.audioOffsetMs;
        while (rt.nextMissCheckIdx < rt.notes.length) {
          const note = rt.notes[rt.nextMissCheckIdx];
          if (note.judged) {
            rt.nextMissCheckIdx += 1;
            continue;
          }
          if (judgeTimeMs - note.timeMs > MISS_WINDOW_MS) {
            note.judged = true;
            note.result = 'MISS';
            rt.miss += 1;
            rt.combo = 0;
            spawnHitVfx(rt, note.lane, 'MISS', 0, false);
            rt.nextMissCheckIdx += 1;
          } else {
            break;
          }
        }

        // Check end of song
        if (rt.songTimeMs >= rt.durationMs) {
          finishSongAndAward(rt);
        }
      } else if (rt.phase === 'select') {
        // Gentle idle equalizer animation on song select screen
        for (let i = 0; i < rt.eqBars.length; i++) {
          rt.eqBars[i] = 0.22 + 0.18 * Math.sin(nowMs / 280 + i * 0.65);
        }
      }

      // Render rhythm stage canvas (full 720x520 on desktop/tablet, compact 380x520 highway on mobile)
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderRhythmCanvas(ctx, rt, characterRef.current, nowMs, {
          compactStage: compactStageRef.current,
          hideKeyHints: hideKeyHintsRef.current,
        });
      }

      hudAccum += dt;
      if (hudAccum >= 0.1) {
        hudAccum = 0;
        if (rt.phase === 'playing') {
          syncHudFromRuntime(rt);
        }
      }

      if (
        !cancelled &&
        runtimeRef.current.phase !== 'paused' &&
        !(typeof document !== 'undefined' && document.hidden) &&
        !occludedRef.current
      ) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoopIfActive = () => {
      if (cancelled || rafId !== 0) return;
      if (occludedRef.current) return;
      if (runtimeRef.current.phase === 'paused') {
        renderPausedFrame(performance.now());
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) return;
      lastFrameMs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    stopLoopRef.current = stopLoop;
    wakeLoopRef.current = startLoopIfActive;

    const onVisibilityChange = () => {
      if (cancelled) return;
      if (document.hidden) {
        stopLoop();
        if (runtimeRef.current.phase === 'playing') {
          pauseOnVisibilityHide();
        } else {
          audioRef.current?.pause();
        }
      } else {
        startLoopIfActive();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    startLoopIfActive();

    return () => {
      cancelled = true;
      stopLoopRef.current = null;
      wakeLoopRef.current = null;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      stopLoop();
    };
  }, [open, finishSongAndAward, pauseOnVisibilityHide, spawnHitVfx, syncHudFromRuntime]);

  useEffect(() => {
    if (!open || runtimeRef.current.phase !== 'paused') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      renderRhythmCanvas(
        ctx,
        runtimeRef.current,
        character,
        pausedRenderNowRef.current || performance.now(),
        {
          compactStage: isCompactStage,
          hideKeyHints,
        }
      );
    }
  }, [open, isCompactStage, hideKeyHints, character]);

  if (!open) return null;

  const stageCanvasW = isCompactStage ? COMPACT_CANVAS_W : CANVAS_W;

  const currentSongIdx = SONGS.findIndex((s) => s.id === selectedSongId);
  const nextSong = currentSongIdx >= 0 && currentSongIdx < SONGS.length - 1 ? SONGS[currentSongIdx + 1] : null;

  const rankColors: Record<RankGrade, string> = {
    S: 'from-amber-300 via-yellow-200 to-orange-400 text-slate-950 border-yellow-200',
    A: 'from-sky-300 via-cyan-200 to-blue-400 text-slate-950 border-sky-200',
    B: 'from-emerald-300 via-teal-200 to-green-400 text-slate-950 border-emerald-200',
    C: 'from-rose-400 via-pink-300 to-rose-500 text-slate-950 border-rose-200',
  };

  return (
    <div
      data-px-theme="arcade"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#090814]/88 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-label="福瑞像素节奏大师"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="px-modal h-[min(94dvh,720px)] max-h-[96dvh] w-full max-w-[820px] text-slate-100 outline-none [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full"
      >
        {/* Top Arcade Header Bar */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-1 px-2 py-1.5 sm:gap-2 sm:px-3 [@media(max-height:480px)]:!py-1">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <PixelArcadeCartridgeIcon id="rhythm" size={24} className="!h-5 !w-5 shrink-0 sm:!h-7 sm:!w-7" />
            <h2 className="truncate text-[13px] font-extrabold tracking-normal text-[var(--px-head-fg)] sm:text-base sm:tracking-wide">
              福瑞像素节奏大师
            </h2>
            <span className="px-plate hidden shrink-0 text-[11px] text-sky-200 md:inline-flex [@media(pointer:coarse)]:hidden">
              4-Key · D F J K
            </span>
            {hud.fever && hud.phase === 'playing' && (
              <span className="hidden shrink-0 items-center gap-1 border-2 border-amber-300 bg-gradient-to-r from-pink-600/80 to-amber-600/80 px-2 py-0.5 text-[11px] font-black text-yellow-200 sm:inline-flex">
                <Flame className="h-3 w-3 text-amber-300" />
                FEVER ×2
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
            <div className="px-plate hidden py-1 text-xs text-amber-200 sm:inline-flex">
              <PixelUiIcon name="honey" size={14} />
              <span>{honeyCoins}</span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                setShowTouchPads((v) => !v);
                if (!mutedRef.current) soundEngine.playClick();
              }}
              title="显示 / 隐藏底部触控轨"
              aria-label="显示/隐藏底部触控轨"
              className={`px-btn inline-flex shrink-0 px-1.5 py-1 text-[11px] max-sm:!h-[26px] max-sm:!w-[26px] max-sm:!min-h-0 max-sm:!min-w-0 max-sm:!p-0 sm:px-2 ${showTouchPads ? 'px-btn-accent' : ''}`}
            >
              <Music className="h-3.5 w-3.5 sm:hidden" />
              <span className="hidden sm:inline">触控轨</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                togglePause();
              }}
              disabled={hud.phase !== 'playing' && hud.phase !== 'paused'}
              title="暂停 / 继续 (P)"
              aria-label={hud.phase === 'paused' ? '继续游戏 (P)' : '暂停游戏 (P)'}
              className="px-btn shrink-0 px-2 py-1 text-[11px] max-sm:!h-[26px] max-sm:!w-[26px] max-sm:!min-h-0 max-sm:!min-w-0 max-sm:!p-0 disabled:opacity-40"
            >
              {hud.phase === 'paused' ? (
                <Play className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Pause className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {hud.phase === 'paused' ? '继续' : '暂停'}
                <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
              </span>
            </button>

            <button
              type="button"
              data-bgm-mute-toggle="true"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                toggleMute();
              }}
              title={muted ? '开启音乐 (M)' : '静音 (M)'}
              aria-label={muted ? '开启音乐 (M)' : '静音 (M)'}
              className="px-btn px-btn-icon max-sm:!h-[26px] max-sm:!w-[26px] max-sm:!min-h-0 max-sm:!min-w-0 max-sm:!p-0"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-300" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!mutedRef.current) soundEngine.playClick();
                stopAudioEngine();
                onClose();
              }}
              title="关闭 (Esc)"
              aria-label="关闭福瑞像素节奏大师"
              className="px-close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Canvas Stage (720x520 desktop, 380x520 compact highway + mobile HUD on <sm) */}
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 overflow-hidden bg-[#060814] p-2 [@media(max-height:480px)]:p-1 [@media(max-height:480px)]:gap-1">
          {(hud.phase === 'playing' || hud.phase === 'paused') && (
            <div className="flex w-full shrink-0 flex-col gap-1 border-2 border-[var(--px-ink)] bg-[#0f1328]/95 px-2.5 py-1.5 sm:hidden">
              <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-400">SCORE</span>
                  <span className="font-black text-amber-300 tabular-nums">
                    {hud.score.toLocaleString()}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {hud.fever ? (
                    <span className="inline-flex items-center gap-0.5 border border-amber-300 bg-pink-600/80 px-1.5 py-px text-[10px] font-black text-yellow-200 tabular-nums">
                      <Flame className="h-2.5 w-2.5" />
                      ×2 · {hud.combo}
                    </span>
                  ) : (
                    <span className="font-black text-sky-200 tabular-nums">
                      {hud.combo} COMBO
                    </span>
                  )}
                  <span className="font-bold text-emerald-300 tabular-nums">
                    {hud.accuracy.toFixed(1)}%
                  </span>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden border border-slate-700 bg-[#070a18]">
                <div
                  className="h-full transition-[width] duration-100"
                  style={{
                    width: `${Math.round(hud.progress * 100)}%`,
                    backgroundColor: selectedSong.accentHex,
                  }}
                />
              </div>
            </div>
          )}

          <div className="px-arcade-stage min-h-0 w-full">
            <div
              className="px-arcade-frame border-2 border-[var(--px-ink)] bg-[#070a18] shadow-[4px_4px_0_0_#070412]"
              style={{ '--px-aspect': String(stageCanvasW / CANVAS_H) } as CSSProperties}
            >
              <canvas
                ref={canvasRef}
                width={stageCanvasW}
                height={CANVAS_H}
                onPointerDown={handleCanvasPointerDown}
                onContextMenu={(e) => e.preventDefault()}
                className="block h-full w-full select-none touch-none"
                style={{ imageRendering: 'pixelated' }}
              />
            </div>
          </div>

          {/* Song Selection Overlay */}
          {hud.phase === 'select' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center overflow-hidden bg-[#090814]/90 p-1.5 sm:p-4 [@media(max-height:480px)]:!p-1">
              <div className="px-card flex max-h-full w-full max-w-[650px] flex-col overflow-hidden bg-[#0e0c1d]/95 p-2 sm:p-4 [@media(max-height:480px)]:!p-2">
                  <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-2 sm:mb-3 [@media(max-height:480px)]:!mb-1.5">
                    <div>
                      <div className="px-plate inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] text-fuchsia-200 [@media(max-height:480px)]:hidden">
                        <Sparkles className="h-3 w-3" />
                        3 首渐进式合成曲目 · 15连击触发 FEVER ×2
                      </div>
                      <h3 className="mt-1 text-base sm:text-xl font-black text-white [@media(max-height:480px)]:mt-0 [@media(max-height:480px)]:!text-sm">
                        选择曲目，开启福瑞音游舞台！
                      </h3>
                    </div>
                    <div className="hidden md:block [@media(pointer:coarse)]:hidden text-[11px] text-slate-300 bg-[var(--px-badge-bg)] border-2 border-[var(--px-ink)] px-2.5 py-1.5">
                      <div>
                        键位：<span className="font-mono font-bold text-sky-300">D</span>{' '}
                        <span className="font-mono font-bold text-emerald-300">F</span>{' '}
                        <span className="font-mono font-bold text-amber-300">J</span>{' '}
                        <span className="font-mono font-bold text-rose-300">K</span>
                      </div>
                      <div className="text-[10px] text-slate-400">←/→ 选曲 · Enter/Space 开演 · D/F/J/K 打击</div>
                    </div>
                  </div>

                  {/* 3 Progressive Songs Cards */}
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-1.5 sm:gap-2.5">
                      {SONGS.map((song) => {
                        const isSel = song.id === selectedSongId;
                        const best = bestRecords[song.id];
                        return (
                          <button
                            key={song.id}
                            type="button"
                            onClick={() => {
                              if (!mutedRef.current) soundEngine.playClick();
                              setSelectedSongId(song.id);
                            }}
                            className={`group relative flex flex-col justify-between border-2 bg-gradient-to-b ${song.cardGrad} p-1.5 sm:p-3 [@media(max-height:480px)]:!p-1.5 text-left transition-all cursor-pointer ${
                              isSel
                                ? 'border-yellow-300 shadow-[3px_3px_0_0_#070412] brightness-110'
                                : 'border-[var(--px-ink)] hover:border-slate-400'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1">
                                <PixelUiIcon name={song.icon} size={20} />
                                <span
                                  className={`border px-1.5 py-0.5 text-[10px] font-extrabold ${song.badgeClass}`}
                                >
                                  {song.difficultyCn}
                                </span>
                              </div>
                              <div className="mt-1 sm:mt-1.5 text-xs sm:text-sm font-black text-white leading-snug">
                                {song.title}
                              </div>
                              <div className="text-[10px] font-mono text-slate-400">
                                {song.bpm} BPM · 约 {song.durationSecLabel}
                              </div>
                              <p className="hidden sm:block mt-1.5 text-[11px] text-slate-300 leading-relaxed [@media(max-height:480px)]:!hidden">
                                {song.desc}
                              </p>
                            </div>

                            <div className="mt-1 pt-1 sm:mt-2.5 sm:pt-2 [@media(max-height:480px)]:!mt-1 [@media(max-height:480px)]:!pt-1 border-t border-white/10 flex items-center justify-between text-[11px]">
                              <span className="inline-flex items-center gap-0.5 font-extrabold text-amber-300">
                                <span>+{song.clearBonus}</span>
                                <PixelUiIcon name="honey" size={12} />
                              </span>
                              {best ? (
                                <span className="inline-flex items-center gap-1 font-mono font-bold text-sky-200">
                                  <Trophy className="h-3 w-3 text-yellow-300" />
                                  {best.rank} · {best.score.toLocaleString()}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">尚未挑战</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="shrink-0 border-t border-white/10 pt-2 mt-1.5 [@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:pt-1.5 flex flex-wrap min-[480px]:flex-nowrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="hidden sm:block text-[11px] text-slate-400 [@media(max-height:480px)]:!hidden">
                        判定：<span className="text-yellow-300 font-bold">PERFECT ±65ms</span> ·{' '}
                        <span className="text-emerald-300 font-bold">GREAT ±125ms</span> ·{' '}
                        <span className="text-sky-300 font-bold">GOOD ±180ms</span>
                      </div>
                      <div className="flex items-center gap-1 sm:gap-1.5 text-[11px]">
                        <span className="whitespace-nowrap text-slate-400">
                          音频偏移<span className="hidden sm:inline">校准</span>:
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            if (e.detail > 0) e.currentTarget.blur();
                            adjustAudioOffset(-AUDIO_OFFSET_STEP_MS);
                          }}
                          disabled={audioOffsetMs <= AUDIO_OFFSET_MIN_MS}
                          className="px-btn shrink-0 px-1.5 py-0 text-[10px] disabled:opacity-35"
                          title="音频偏移 -10ms"
                        >
                          -10
                        </button>
                        <span
                          className={`min-w-[46px] sm:min-w-[54px] text-center font-mono text-[11px] font-black ${
                            audioOffsetMs === 0
                              ? 'text-slate-200'
                              : audioOffsetMs > 0
                              ? 'text-amber-300'
                              : 'text-sky-300'
                          }`}
                        >
                          {audioOffsetMs > 0 ? `+${audioOffsetMs}ms` : `${audioOffsetMs}ms`}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            if (e.detail > 0) e.currentTarget.blur();
                            adjustAudioOffset(AUDIO_OFFSET_STEP_MS);
                          }}
                          disabled={audioOffsetMs >= AUDIO_OFFSET_MAX_MS}
                          className="px-btn shrink-0 px-1.5 py-0 text-[10px] disabled:opacity-35"
                          title="音频偏移 +10ms"
                        >
                          +10
                        </button>
                        {audioOffsetMs !== 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              if (e.detail > 0) e.currentTarget.blur();
                              adjustAudioOffset(-audioOffsetMs);
                            }}
                            className="px-btn shrink-0 px-1.5 py-0 text-[10px]"
                            title="重置偏移为 0ms"
                          >
                            归零
                          </button>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        startSong(selectedSong.id);
                      }}
                      className="px-btn px-btn-accent shrink-0 w-full min-[480px]:w-auto justify-center px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm [@media(max-height:480px)]:!px-3 [@media(max-height:480px)]:!py-1 [@media(max-height:480px)]:!text-xs"
                    >
                      <Play className="h-4 w-4 shrink-0 fill-current" />
                      <span>开始演奏「{selectedSong.title}」</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

          {/* Pause Overlay */}
          {hud.phase === 'paused' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center overflow-y-auto bg-[#090814]/88 p-2.5 sm:p-4">
                <div className="px-card my-auto flex max-w-sm flex-col items-center bg-[#0e0c1d]/95 px-6 py-5 text-center shadow-[4px_4px_0_0_#070412] [@media(max-height:480px)]:px-4 [@media(max-height:480px)]:py-3">
                  <div className="mb-1.5 flex h-11 w-11 items-center justify-center border-2 border-[#1c1018] bg-[#2c1140] shadow-[inset_2px_2px_0_rgba(255,255,255,0.22),inset_-2px_-2px_0_rgba(8,4,16,0.72),2px_2px_0_#1c1018]">
                    <Pause className="h-5 w-5 text-amber-300" />
                  </div>
                  <div className="text-base font-black tracking-wide text-amber-200 sm:text-lg">
                    游戏已暂停
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden">
                      {' '}
                      · [P] 继续 · [R] 重开
                    </span>
                  </div>
                  <p className="mt-1 flex items-center justify-center gap-1 text-xs text-slate-300">
                    <PixelUiIcon name={selectedSong.icon} size={13} />
                    <span>
                      {selectedSong.title} · {selectedSong.bpm} BPM · 得分 {hud.score.toLocaleString()}
                    </span>
                  </p>
                  <div className="mt-2.5 flex items-center justify-center gap-1.5 border border-[#4a3222] bg-[#1a120d]/90 px-2.5 py-1 text-[11px]">
                    <span className="text-slate-400">音频偏移:</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        adjustAudioOffset(-AUDIO_OFFSET_STEP_MS);
                      }}
                      disabled={audioOffsetMs <= AUDIO_OFFSET_MIN_MS}
                      className="px-btn px-1.5 py-0 text-[10px] disabled:opacity-35"
                    >
                      -10
                    </button>
                    <span className="min-w-[50px] font-mono font-black text-sky-200">
                      {audioOffsetMs > 0 ? `+${audioOffsetMs}ms` : `${audioOffsetMs}ms`}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        adjustAudioOffset(AUDIO_OFFSET_STEP_MS);
                      }}
                      disabled={audioOffsetMs >= AUDIO_OFFSET_MAX_MS}
                      className="px-btn px-1.5 py-0 text-[10px] disabled:opacity-35"
                    >
                      +10
                    </button>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        togglePause();
                      }}
                      className="px-btn px-btn-accent px-4 py-2 text-xs"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>
                        继续演奏
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [P]</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        startSong(selectedSong.id);
                      }}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        重新开始
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        returnToSongSelect();
                      }}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      <span>返回选曲</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

          {/* Results Overlay */}
          {hud.phase === 'results' && results && (
            <div
              ref={resultsOverlayRef}
              tabIndex={-1}
              className="absolute inset-0 z-10 flex flex-col items-center overflow-y-auto bg-[#090814]/90 p-2.5 outline-none sm:p-5"
            >
              <div className="px-card my-auto w-full max-w-[540px] bg-[#0e0c1d]/95 p-3 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-fuchsia-300">
                          <PixelUiIcon name={selectedSong.icon} size={13} />
                          <span>{selectedSong.title}</span>
                        </span>
                        {results.isFullCombo && (
                          <span className="px-plate inline-flex items-center gap-1 border-yellow-300 text-[10px] text-yellow-200">
                            <PixelUiIcon name="star" size={11} />
                            <span>FULL COMBO!</span>
                          </span>
                        )}
                        {results.isNewBest && (
                          <span className="inline-flex items-center gap-1 border-2 border-yellow-200 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow-[2px_2px_0_0_#070412]">
                            ★ 刷新最高纪录!
                          </span>
                        )}
                      </div>
                      <h3 className="mt-0.5 text-xl font-black text-white">演奏结算完成！</h3>
                      <div className="mt-1 font-mono text-2xl font-black text-amber-300">
                        {results.score.toLocaleString()}{' '}
                        <span className="text-xs font-bold text-slate-400">PTS</span>
                      </div>
                    </div>

                    {/* Big Letter Rank Badge */}
                    <div
                      className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center border-2 bg-gradient-to-br shadow-[3px_3px_0_0_#070412] ${rankColors[results.rank]}`}
                    >
                      <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">
                        RANK
                      </span>
                      <span className="text-4xl font-black leading-none">{results.rank}</span>
                    </div>
                  </div>

                  {/* Stats Grid */}
                  <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-2">
                      <div className="text-[10px] text-slate-400">精准度</div>
                      <div className="font-mono text-base font-black text-emerald-300">
                        {results.accuracy.toFixed(1)}%
                      </div>
                    </div>
                    <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-2">
                      <div className="text-[10px] text-slate-400">最大连击</div>
                      <div className="font-mono text-base font-black text-amber-300">
                        {results.maxCombo}
                      </div>
                    </div>
                    <div className="border-2 border-[var(--px-ink)] bg-[var(--px-bg-2)] px-2 py-2">
                      <div className="text-[10px] text-slate-400">总音符</div>
                      <div className="font-mono text-base font-black text-sky-300">
                        {results.totalNotes}
                      </div>
                    </div>
                    <div className="border-2 border-amber-400/70 bg-amber-950/60 px-2 py-2">
                      <div className="text-[10px] text-amber-200">获得蜜罐币</div>
                      <div className="inline-flex items-center justify-center gap-1 font-mono text-base font-black text-yellow-200">
                        <span>+{results.totalCoinsEarned}</span>
                        <PixelUiIcon name="honey" size={14} />
                      </div>
                    </div>
                  </div>

                  {/* Judgment Detail Bar */}
                  <div className="mt-2.5 grid grid-cols-4 gap-1.5 border-2 border-[var(--px-ink)] bg-[var(--px-badge-bg)] p-2 text-center text-xs font-mono">
                    <div>
                      <div className="text-[10px] font-bold text-yellow-300">PERFECT</div>
                      <div className="font-black text-white">{results.perfect}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-emerald-300">GREAT</div>
                      <div className="font-black text-white">{results.great}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-sky-300">GOOD</div>
                      <div className="font-black text-white">{results.good}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-rose-400">MISS</div>
                      <div className="font-black text-white">{results.miss}</div>
                    </div>
                  </div>

                  {results.creditFailed ? (
                    <div
                      role="alert"
                      className="mt-2 border border-rose-400/60 bg-rose-950/60 px-3 py-1.5 text-center text-[11px] font-bold text-rose-200"
                    >
                      × 账本存储写入失败，本局蜜罐币暂未入账，请释放存储空间后重试。
                    </div>
                  ) : results.recordSaveFailed ? (
                    <div
                      role="alert"
                      className="mt-2 border border-rose-400/60 bg-rose-950/60 px-3 py-1.5 text-center text-[11px] font-bold text-rose-200"
                    >
                      × 本地存储空间不足，本局最佳纪录未能保存，请释放空间后重试。
                    </div>
                  ) : (
                    results.totalCoinsEarned > 0 && (
                      <div className="mt-2 flex flex-wrap items-center justify-center gap-1 text-center text-[11px] text-amber-200/90">
                        <span>通关奖励 +{results.baseCoins}</span>
                        <PixelUiIcon name="honey" size={12} />
                        {results.bonusCoins > 0 && (
                          <>
                            <span>· 评级/全连额外奖励 +{results.bonusCoins}</span>
                            <PixelUiIcon name="honey" size={12} />
                          </>
                        )}
                        {results.totalCoinsEarned > results.baseCoins + results.bonusCoins && (
                          <>
                            <span>· 加成后实得 +{results.totalCoinsEarned}</span>
                            <PixelUiIcon name="honey" size={12} />
                          </>
                        )}
                        <span>（已自动存入小镇钱包）</span>
                      </div>
                    )
                  )}

                  {/* Actions */}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => startSong(selectedSong.id)}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        再挑战一次
                        <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> [R]</span>
                      </span>
                    </button>
                    {nextSong && (
                      <button
                        type="button"
                        onClick={() => startSong(nextSong.id)}
                        className="px-btn px-btn-accent px-4 py-2 text-xs"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>下一首：</span>
                        <PixelUiIcon name={nextSong.icon} size={13} />
                        <span>{nextSong.title}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={returnToSongSelect}
                      className="px-btn px-4 py-2 text-xs"
                    >
                      返回选曲
                    </button>
                  </div>
                </div>
              </div>
            )}

          {/* Clickable / Touchable 4-Key Neon Arcade Pads below Canvas (Coarse-Pointer Touch / Manual Toggle Only) */}
          {hud.phase === 'playing' && (
            <div
              className={`${
                showTouchPads
                  ? 'grid'
                  : 'hidden [@media(pointer:coarse)]:grid'
              } w-full max-w-[720px] shrink-0 grid-cols-4 gap-2 select-none`}
            >
              {LANES.map((lane) => {
                const isDown = activePadVisual[lane.lane];
                return (
                  <button
                    key={lane.keyLabel}
                    type="button"
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur();
                    }}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore pointer capture errors on synthetic/unsupported pointers
                      }
                      handlePadPointerDown(lane.lane, e.pointerId);
                    }}
                    onPointerUp={(e) => handlePadPointerRelease(lane.lane, e.pointerId)}
                    onPointerCancel={(e) => handlePadPointerRelease(lane.lane, e.pointerId)}
                    onLostPointerCapture={(e) => handlePadPointerRelease(lane.lane, e.pointerId)}
                    onContextMenu={(e) => e.preventDefault()}
                    className={`flex flex-col items-center justify-center border-2 bg-gradient-to-b shadow-[0_3px_0_0_#070412] ${lane.padBg} ${lane.padBorder} py-2.5 sm:py-3 [@media(max-height:480px)]:!py-1.5 transition-transform cursor-pointer touch-none ${
                      isDown ? 'translate-y-0.5 brightness-150 ring-2 ring-white/70' : 'hover:brightness-115'
                    }`}
                  >
                    <span
                      className={`hidden md:inline [@media(pointer:coarse)]:hidden font-mono text-lg sm:text-xl font-black leading-none ${lane.padText}`}
                    >
                      {lane.keyLabel}
                    </span>
                    <span className="hidden md:inline [@media(pointer:coarse)]:hidden mt-0.5 text-[10px] font-bold text-slate-300/80">
                      {lane.name}轨
                    </span>
                    <span
                      className={`inline md:hidden [@media(pointer:coarse)]:inline text-sm font-black leading-none ${lane.padText}`}
                    >
                      {lane.name}轨
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
