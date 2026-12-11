import { hash2d } from './pixelRenderer';
import type { TownSeason } from './townSeason';

export const HIRES_W = 1280;
export const HIRES_H = 720;

export type HiResOutdoorZone =
  | 'pond'
  | 'farm'
  | 'yard'
  | 'station'
  | 'hotspring'
  | 'market';

export type HiResSkyMode = 'day' | 'sunset' | 'night';

export type HiResIndoorRoom = 'living' | 'loft' | 'sunroom';

export interface OutdoorHiResOptions {
  zone: HiResOutdoorZone;
  skyMode: HiResSkyMode;
  timeMs: number;
  musicPlaying: boolean;
  season?: TownSeason;
}

export interface IndoorHiResOptions {
  room: HiResIndoorRoom;
  skyMode: HiResSkyMode;
  lampOn: boolean;
  fireOn: boolean;
  resting: boolean;
  musicPlaying: boolean;
  timeMs: number;
  theme?: string;
  season?: TownSeason;
}

// Module-level constant palettes (zero per-frame allocations)
const AURORA_BAND_Y_HOTSPRING = [42, 78, 114] as const;
const AURORA_BAND_Y_POND = [48, 86, 122] as const;
const AURORA_CORE_HOTSPRING = ['#6ee7b7', '#67e8f9', '#d8b4fe'] as const;
const AURORA_MID_HOTSPRING = ['#34d399', '#22d3ee', '#a855f7'] as const;
const AURORA_CORE_POND = ['#5eead4', '#7dd3fc', '#c4b5fd'] as const;
const AURORA_MID_POND = ['#14b8a6', '#38bdf8', '#818cf8'] as const;

const DAY_DUST_COLS = ['#ffffff', '#fef9c3', '#fef08a', '#e0f2fe'] as const;
const SUNSET_POLLEN_COLS = ['#fef08a', '#fde047', '#fdba74', '#fef9c3'] as const;
const CYBER_NEON_COLS = ['#00f5ff', '#ff2a85', '#a855f7', '#22d3ee'] as const;
const SPACE_STAR_COLS = ['#fef08a', '#67e8f9', '#ffffff', '#fde047', '#38bdf8'] as const;
const CANDY_PASTEL_COLS = ['#f9a8d4', '#fde047', '#a5f3fc', '#c4b5fd', '#86efac'] as const;
const MAGIC_RUNE_COLS = ['#fde047', '#34d399', '#c084fc', '#fef9c3'] as const;

// 4x4 Bayer ordered-dither matrix (0..15) for crisp pixel-dithered reflections & light shafts
const HIRES_BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// Hoisted sky shafts, sunset rays, and night constellations (zero per-frame allocations)
const DAY_SUN_SHAFTS = [
  { topX: 920, wTop: 72, shift: -360, botY: 540, wBot: 170, phase: 0.0 },
  { topX: 1010, wTop: 94, shift: -340, botY: 590, wBot: 215, phase: 1.4 },
  { topX: 1110, wTop: 64, shift: -310, botY: 510, wBot: 150, phase: 2.7 },
  { topX: 790, wTop: 52, shift: -380, botY: 470, wBot: 135, phase: 4.1 },
] as const;

const SUNSET_RAYS = [
  { ang: -0.35, spread: 0.09, len: 920, ph: 0.0 },
  { ang: -0.18, spread: 0.11, len: 1020, ph: 1.5 },
  { ang: -0.02, spread: 0.08, len: 980, ph: 3.1 },
  { ang: 0.14, spread: 0.09, len: 860, ph: 4.4 },
] as const;

const NIGHT_CONSTELLATIONS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [118, 62],
    [164, 50],
    [212, 68],
    [256, 56],
    [298, 84],
    [268, 118],
    [224, 108],
  ],
  [
    [512, 42],
    [560, 68],
    [608, 48],
    [648, 82],
    [698, 60],
  ],
  [
    [818, 52],
    [856, 86],
    [904, 72],
    [938, 114],
  ],
];

// Pond ripple anchors, caustic bands, tree reflections & skimming dragonflies (pond water x: 104..948, y: 416..586)
const POND_RIPPLE_ANCHORS = [
  { x: 208, y: 504, period: 3.4, offset: 0.0 },
  { x: 356, y: 460, period: 4.1, offset: 1.2 },
  { x: 540, y: 518, period: 3.8, offset: 2.3 },
  { x: 646, y: 554, period: 3.1, offset: 0.7 },
  { x: 804, y: 562, period: 4.5, offset: 1.9 },
  { x: 446, y: 438, period: 3.6, offset: 2.9 },
] as const;

const POND_WATER_STRIDERS = [
  { homeX: 288, homeY: 442, rx: 46, ry: 14, speed: 0.72, phase: 0.4 },
  { homeX: 520, homeY: 464, rx: 54, ry: 16, speed: -0.64, phase: 1.8 },
  { homeX: 392, homeY: 554, rx: 48, ry: 13, speed: 0.58, phase: 3.3 },
  { homeX: 604, homeY: 562, rx: 38, ry: 11, speed: -0.76, phase: 4.9 },
] as const;

const POND_DRAGONFLIES = [
  { cx: 215, cy: 462, rx: 62, ry: 22, spd: 1.15, ph: 0.4, body: '#38bdf8', tail: '#7dd3fc', wing: '#e0f2fe', skim: true },
  { cx: 432, cy: 448, rx: 78, ry: 20, spd: 1.02, ph: 1.4, body: '#f59e0b', tail: '#fde047', wing: '#fef9c3', skim: true },
  { cx: 618, cy: 454, rx: 68, ry: 24, spd: -0.95, ph: 2.2, body: '#10b981', tail: '#6ee7b7', wing: '#d1fae5', skim: true },
  { cx: 760, cy: 444, rx: 74, ry: 20, spd: -1.18, ph: 3.6, body: '#06b6d4', tail: '#67e8f9', wing: '#cffafe', skim: false },
  { cx: 838, cy: 470, rx: 58, ry: 18, spd: 1.35, ph: 4.8, body: '#818cf8', tail: '#c7d2fe', wing: '#e0e7ff', skim: false },
  { cx: 334, cy: 520, rx: 70, ry: 18, spd: 1.24, ph: 2.9, body: '#22d3ee', tail: '#fef08a', wing: '#ecfeff', skim: true },
  { cx: 562, cy: 536, rx: 64, ry: 16, spd: -1.12, ph: 5.5, body: '#eab308', tail: '#67e8f9', wing: '#fef9c3', skim: true },
] as const;

// Pond lily-pad frogs & drifting weeping-willow leaves
const POND_LILY_FROGS = [
  { x: 204, y: 500, facing: 1, phase: 0.4, period: 5.8 },
  { x: 800, y: 532, facing: -1, phase: 3.1, period: 6.4 },
] as const;

const POND_WILLOW_LEAVES = Array.from({ length: 14 }, (_, i) => ({
  x0: 76 + hash2d(i, 441) * 210,
  y0: 292 + hash2d(i, 442) * 185,
  speedX: 16 + hash2d(i, 443) * 18,
  speedY: 12 + hash2d(i, 444) * 12,
  swayAmp: 10 + hash2d(i, 445) * 12,
  phase: hash2d(i, 446) * Math.PI * 2,
}));

// Animated golden/aqua water caustic ribbon lanes strictly within pond water
const POND_CAUSTIC_RIBBONS = [
  { baseY: 428, xStart: 132, xEnd: 888, amp: 5.5, freq: 0.024, speed: 1.35, phase: 0.2 },
  { baseY: 454, xStart: 122, xEnd: 860, amp: 6.2, freq: 0.021, speed: -1.15, phase: 1.4 },
  { baseY: 484, xStart: 136, xEnd: 668, amp: 5.8, freq: 0.026, speed: 1.25, phase: 2.7 },
  { baseY: 518, xStart: 246, xEnd: 668, amp: 6.5, freq: 0.022, speed: -1.05, phase: 3.8 },
  { baseY: 554, xStart: 146, xEnd: 766, amp: 5.0, freq: 0.025, speed: 1.4, phase: 5.1 },
] as const;

// Shoreline tree & reed reflection anchors inside the pond surface
const POND_NORTH_TREE_REFLECTIONS = [
  { cx: 292, halfW: 34, depth: 28, seed: 1 },
  { cx: 382, halfW: 42, depth: 32, seed: 2 },
  { cx: 488, halfW: 38, depth: 30, seed: 3 },
  { cx: 596, halfW: 44, depth: 34, seed: 4 },
  { cx: 716, halfW: 36, depth: 26, seed: 5 },
  { cx: 832, halfW: 32, depth: 24, seed: 6 },
] as const;

// Waterfall / brook inlet mist droplets at upper-left mossy bank entry (x: 134..186, y: 394..424)
const POND_WATERFALL_DROPLETS = Array.from({ length: 16 }, (_, i) => ({
  h1: hash2d(i, 431),
  h2: hash2d(i, 432),
  speed: 0.55 + hash2d(i, 433) * 0.45,
  spreadX: (hash2d(i, 434) - 0.5) * 44,
  riseH: 18 + hash2d(i, 435) * 26,
  phase: hash2d(i, 436),
}));

// Distant V-flapping pixel sky birds for yard & farm (day / sunset)
const DISTANT_SKY_BIRDS = [
  { yBase: 64, speed: 24, startX: 110, flapSpd: 4.6, phase: 0.0, size: 1, bobAmp: 4.5 },
  { yBase: 76, speed: 24, startX: 78, flapSpd: 4.6, phase: 0.9, size: 1, bobAmp: 4.0 },
  { yBase: 86, speed: 24, startX: 46, flapSpd: 4.6, phase: 1.8, size: 1, bobAmp: 3.5 },
  { yBase: 118, speed: 18, startX: 680, flapSpd: 3.9, phase: 2.4, size: 1, bobAmp: 5.0 },
  { yBase: 130, speed: 18, startX: 646, flapSpd: 3.9, phase: 3.2, size: 1, bobAmp: 4.2 },
  { yBase: 54, speed: 29, startX: 1020, flapSpd: 5.2, phase: 1.3, size: 1, bobAmp: 3.8 },
  { yBase: 66, speed: 29, startX: 992, flapSpd: 5.2, phase: 2.2, size: 1, bobAmp: 3.2 },
] as const;

// Soft diagonal golden-hour & morning light shafts tailored for yard & farm
const YARD_FARM_SHAFTS_DAY = [
  { topX: 165, wTop: 64, shift: 185, botY: 505, wBot: 148, phase: 0.3 },
  { topX: 460, wTop: 78, shift: 195, botY: 530, wBot: 174, phase: 1.7 },
  { topX: 830, wTop: 70, shift: 175, botY: 495, wBot: 158, phase: 3.2 },
] as const;

const YARD_FARM_SHAFTS_SUNSET = [
  { topX: 860, wTop: 72, shift: -340, botY: 565, wBot: 195, phase: 0.4 },
  { topX: 1045, wTop: 90, shift: -390, botY: 585, wBot: 230, phase: 1.9 },
  { topX: 1210, wTop: 78, shift: -360, botY: 545, wBot: 205, phase: 3.5 },
] as const;

// Yard hoisted constants (windows, sunlit leaves, sunset/night blinking golden fireflies, wind chimes, fence wildlife & pollen)
const YARD_WINDOW_XS = [524, 756] as const;
const YARD_SUNLIT_LEAF_COLS = ['#4ade80', '#84cc16', '#a3e635', '#facc15', '#22c55e'] as const;
const YARD_WIND_CHIMES = [
  { x: 468, y: 306, phase: 0.0, stripCol: '#fbcfe8', accent: '#f472b6' },
  { x: 810, y: 306, phase: 1.7, stripCol: '#fef08a', accent: '#f9a8d4' },
] as const;
const YARD_BLUEBIRDS = [
  { x: 902, y: 419, facing: -1, phase: 0.6 },
  { x: 964, y: 419, facing: 1, phase: 2.8 },
] as const;
const YARD_DANDELION_FLUFF = Array.from({ length: 12 }, (_, i) => ({
  x0: hash2d(i, 485) * HIRES_W,
  y0: 240 + hash2d(i, 486) * 320,
  speedX: 14 + hash2d(i, 487) * 14,
  swayAmp: 12 + hash2d(i, 488) * 14,
  swaySpd: 1.1 + hash2d(i, 489) * 0.7,
  phase: hash2d(i, 490) * Math.PI * 2,
}));
const YARD_SUNLIT_POLLEN = Array.from({ length: 20 }, (_, i) => ({
  x0: 80 + hash2d(i, 497) * 1120,
  y0: 210 + hash2d(i, 498) * 380,
  speedX: 8 + hash2d(i, 499) * 10,
  bobAmp: 9 + hash2d(i, 500) * 11,
  phase: hash2d(i, 501) * Math.PI * 2,
}));
const YARD_FIREFLIES = [
  { x: 148, y: 420, rx: 24, ry: 14, spd: 0.72, blink: 2.1, ph: 0.3 },
  { x: 224, y: 454, rx: 26, ry: 16, spd: 0.64, blink: 2.5, ph: 1.4 },
  { x: 326, y: 448, rx: 28, ry: 14, spd: 0.78, blink: 1.9, ph: 2.3 },
  { x: 392, y: 472, rx: 22, ry: 12, spd: 0.68, blink: 2.7, ph: 3.2 },
  { x: 522, y: 526, rx: 24, ry: 14, spd: 0.82, blink: 2.2, ph: 0.8 },
  { x: 568, y: 504, rx: 20, ry: 12, spd: 0.74, blink: 2.9, ph: 4.1 },
  { x: 716, y: 518, rx: 26, ry: 15, spd: 0.66, blink: 2.0, ph: 1.9 },
  { x: 782, y: 486, rx: 24, ry: 14, spd: 0.84, blink: 2.6, ph: 5.0 },
  { x: 874, y: 456, rx: 28, ry: 16, spd: 0.7, blink: 2.3, ph: 2.8 },
  { x: 954, y: 442, rx: 26, ry: 14, spd: 0.76, blink: 1.8, ph: 3.9 },
  { x: 1044, y: 416, rx: 30, ry: 18, spd: 0.62, blink: 2.4, ph: 0.5 },
  { x: 1126, y: 448, rx: 26, ry: 16, spd: 0.8, blink: 2.8, ph: 4.6 },
  { x: 256, y: 546, rx: 32, ry: 14, spd: 0.68, blink: 2.1, ph: 5.7 },
  { x: 988, y: 538, rx: 30, ry: 15, spd: 0.74, blink: 2.5, ph: 1.1 },
] as const;

// Station lamp cones (cleanly below "东东森林站" signboard y: 276..324), pennants, track steam & woodland shafts
const STATION_LAMP_DEFS = [
  { x: 374, y: 326, botY: 546, spread: 86 },
  { x: 532, y: 326, botY: 546, spread: 92 },
  { x: 690, y: 326, botY: 546, spread: 86 },
  { x: 924, y: 370, botY: 546, spread: 74 },
] as const;

const STATION_LEAF_PALETTE = ['#f97316', '#eab308', '#ef4444', '#84cc16', '#fb923c'] as const;

const STATION_PENNANT_COLS = ['#ef4444', '#facc15', '#38bdf8', '#f97316', '#22c55e', '#f8fafc'] as const;
const STATION_PENNANT_STRINGS = [
  // Left bunting from semaphore finial (200, 322) to left pavilion eaves (312, 294)
  { x0: 202, y0: 324, x1: 312, y1: 296, sag: 12, count: 6, phase: 0.0 },
  // Right bunting from right pavilion eaves (750, 296) to right forest post / lamp (924, 344)
  { x0: 750, y0: 296, x1: 924, y1: 344, sag: 16, count: 8, phase: 1.8 },
] as const;

const STATION_TRACK_STEAM_VENTS = [
  { x: 92, y: 472, dir: 1, phase: 0.0 },
  { x: 244, y: 468, dir: 1, phase: 0.34 },
  { x: 1028, y: 470, dir: -1, phase: 0.18 },
  { x: 1176, y: 474, dir: -1, phase: 0.62 },
] as const;

const STATION_WOODLAND_SHAFTS = [
  { topX: 42, wTop: 58, shift: 146, botY: 536, wBot: 132, phase: 0.2 },
  { topX: 162, wTop: 52, shift: 132, botY: 518, wBot: 118, phase: 1.7 },
  { topX: 984, wTop: 62, shift: -124, botY: 542, wBot: 138, phase: 2.9 },
  { topX: 1138, wTop: 56, shift: -138, botY: 528, wBot: 126, phase: 4.3 },
] as const;

const STATION_DEPARTURE_PENNANTS = [
  { x: 310, y: 294, phase: 0.2 },
  { x: 754, y: 294, phase: 1.9 },
  { x: 200, y: 318, phase: 3.1 },
] as const;
const STATION_EAVES_LANTERN_XS = [374, 532, 690] as const;

// Hotspring hanging paper lanterns (exact 2x coords above onsen pool), floating lotus lanterns, swirling sakura & campfire embers
const ONSEN_LANTERN_POS = [
  { x: 276, y: 286 },
  { x: 440, y: 290 },
  { x: 604, y: 286 },
] as const;
const ONSEN_LOTUS_LANTERNS = [
  { baseX: 334, baseY: 468, driftX: 12, driftY: 4, spd: 0.55, phase: 0.3, petalCol: '#fbcfe8', petalHi: '#fff1f2' },
  { baseX: 472, baseY: 518, driftX: 15, driftY: 5, spd: 0.46, phase: 2.1, petalCol: '#fef08a', petalHi: '#fffbeb' },
  { baseX: 590, baseY: 462, driftX: 11, driftY: 4, spd: 0.62, phase: 4.0, petalCol: '#fda4af', petalHi: '#ffe4e6' },
] as const;
const ONSEN_DUSK_FIREFLIES = Array.from({ length: 16 }, (_, i) => ({
  baseX: 148 + hash2d(i, 617) * 980,
  baseY: 280 + hash2d(i, 618) * 280,
  rx: 20 + hash2d(i, 619) * 26,
  ry: 12 + hash2d(i, 620) * 16,
  spd: 0.62 + hash2d(i, 629) * 0.55,
  blink: 1.8 + hash2d(i, 630) * 1.6,
  phase: hash2d(i, 637) * Math.PI * 2,
}));

const ONSEN_RIDGE_STARS: readonly (readonly [number, number])[] = [
  [168, 128],
  [232, 96],
  [296, 134],
  [354, 108],
  [940, 112],
  [1002, 86],
  [1066, 120],
  [1132, 92],
];

const ONSEN_SWIRL_BLOSSOMS = Array.from({ length: 14 }, (_, i) => ({
  x0: 176 + hash2d(i, 621) * 540,
  y0: 260 + hash2d(i, 622) * 280,
  speedX: 16 + hash2d(i, 623) * 18,
  speedY: 8 + hash2d(i, 624) * 10,
  swirlRx: 14 + hash2d(i, 625) * 18,
  swirlRy: 8 + hash2d(i, 626) * 10,
  rotSpd: (i % 2 === 0 ? 1 : -1) * (1.2 + hash2d(i, 627) * 1.4),
  phase: hash2d(i, 628) * Math.PI * 2,
  scale: i % 3 === 0 ? 1.15 : 0.92,
}));

const ONSEN_CAMPFIRE_EMBERS = Array.from({ length: 18 }, (_, i) => ({
  ox: (hash2d(i, 631) - 0.5) * 34,
  speed: 0.36 + hash2d(i, 632) * 0.38,
  riseH: 88 + hash2d(i, 633) * 68,
  swirlAmp: 8 + hash2d(i, 634) * 16,
  swirlFreq: 5.5 + hash2d(i, 635) * 4.5,
  phase: hash2d(i, 636),
  bright: i % 4 === 0,
}));

// Market upper garland lanterns (exact 1280x720 sync with drawNightMarketScene: 68 + i * 114) & food stall steam
const MARKET_UPPER_LANTERN_XS = [68, 182, 296, 410, 524, 638, 752, 866, 980, 1094, 1208] as const;
const MARKET_STALL_CORNER_LANTERNS = [
  { x: 96, y: 318, ph: 0.4 },
  { x: 420, y: 318, ph: 2.2 },
] as const;
const MARKET_FOOD_STEAM_ORIGINS = [
  { x: 147, y: 386, phase: 0.0, height: 92 },  // Ramen bowl 1
  { x: 197, y: 386, phase: 0.35, height: 98 }, // Ramen bowl 2
  { x: 228, y: 382, phase: 0.62, height: 106 }, // Simmering broth kettle
  { x: 268, y: 392, phase: 0.18, height: 84 }, // Savory counter steam
  { x: 316, y: 394, phase: 0.81, height: 78 }, // Snack counter warmth
] as const;
const MARKET_SPARK_COLS = ['#fef08a', '#fda4af', '#38bdf8', '#fb923c', '#a7f3d0'] as const;
const MARKET_NEON_PALETTE = ['#22d3ee', '#f43f5e', '#facc15', '#34d399', '#a855f7'] as const;
const MARKET_DISTANT_NEON_SIGNS = [
  { x: 176, y: 242, col: '#f472b6', ph: 0.4 },
  { x: 722, y: 252, col: '#38bdf8', ph: 1.9 },
  { x: 1258, y: 236, col: '#facc15', ph: 3.4 },
] as const;
const MARKET_GACHA_DOME_XS = [548, 628, 708] as const;
const MARKET_BUNTING_COLS = ['#f43f5e', '#facc15', '#22d3ee', '#a855f7', '#34d399', '#fb923c'] as const;
const MARKET_ARCADE_EQ_COLS = ['#22d3ee', '#38bdf8', '#a855f7', '#f43f5e', '#facc15', '#34d399'] as const;
const MARKET_FOUNTAIN_MIST = Array.from({ length: 22 }, (_, i) => ({
  ox: (hash2d(i, 651) - 0.5) * 96,
  speed: 0.28 + hash2d(i, 652) * 0.3,
  riseH: 54 + hash2d(i, 653) * 74,
  swirl: 6 + hash2d(i, 654) * 12,
  phase: hash2d(i, 655),
  isStar: i % 3 === 0,
}));

const FARM_FENCE_PENNANTS = [
  { x: 394, y: 394, col: '#ef4444', trim: '#fde047', phase: 0.0 },
  { x: 558, y: 394, col: '#f59e0b', trim: '#fef9c3', phase: 1.1 },
  { x: 722, y: 394, col: '#dc2626', trim: '#fcd34d', phase: 2.3 },
  { x: 892, y: 394, col: '#fb923c', trim: '#fef08a', phase: 3.4 },
  { x: 96, y: 454, col: '#ef4444', trim: '#fde047', phase: 4.5 },
] as const;

const FARM_CHICKS = [
  { baseX: 162, baseY: 492, range: 26, spd: 0.42, phase: 0.3 },
  { baseX: 214, baseY: 498, range: 30, spd: 0.36, phase: 1.9 },
  { baseX: 274, baseY: 490, range: 24, spd: 0.48, phase: 3.4 },
  { baseX: 318, baseY: 496, range: 22, spd: 0.4, phase: 5.1 },
] as const;

const FARM_HAY_WISPS = Array.from({ length: 14 }, (_, i) => ({
  x0: hash2d(i, 475) * HIRES_W,
  y0: 250 + hash2d(i, 476) * 290,
  speedX: 22 + hash2d(i, 477) * 24,
  swayAmp: 10 + hash2d(i, 478) * 12,
  phase: hash2d(i, 479) * Math.PI * 2,
}));

const FARM_BUTTERFLIES = [
  { cx: 468, cy: 432, rx: 64, ry: 26, spd: 0.95, ph: 0.2, m: '#f97316', m2: '#fb923c', tr: '#292524', d: '#ffffff' },
  { cx: 638, cy: 408, rx: 80, ry: 30, spd: -0.82, ph: 1.7, m: '#38bdf8', m2: '#0ea5e9', tr: '#0c4a6e', d: '#e0f2fe' },
  { cx: 794, cy: 454, rx: 60, ry: 24, spd: 1.08, ph: 3.1, m: '#facc15', m2: '#fde047', tr: '#451a03', d: '#ffffff' },
  { cx: 558, cy: 486, rx: 68, ry: 22, spd: 0.76, ph: 4.4, m: '#f472b6', m2: '#fbcfe8', tr: '#831843', d: '#fff1f2' },
  { cx: 726, cy: 388, rx: 58, ry: 24, spd: -1.0, ph: 5.2, m: '#fb923c', m2: '#fdba74', tr: '#1c1917', d: '#fef9c3' },
  { cx: 492, cy: 492, rx: 54, ry: 20, spd: -0.88, ph: 2.6, m: '#c084fc', m2: '#e9d5ff', tr: '#3b0764', d: '#ffffff' },
  { cx: 836, cy: 416, rx: 48, ry: 22, spd: 0.92, ph: 0.9, m: '#34d399', m2: '#a7f3d0', tr: '#064e3b', d: '#fef9c3' },
] as const;

const FARM_TROUGH_MIST_SPEC = Array.from({ length: 12 }, (_, i) => ({
  ox: hash2d(i, 481) * 38,
  speed: 0.42 + hash2d(i, 482) * 0.32,
  riseH: 18 + hash2d(i, 483) * 20,
  phase: hash2d(i, 484),
  sparkle: i % 3 === 0,
}));

// Hoisted indoor palettes, beams & cosmic/botanical anchors (zero per-frame allocations)
const LIVING_WIN_PALS = {
  day: {
    c0: 'rgba(255, 251, 235, 0.25)',
    c1: 'rgba(254, 240, 138, 0.11)',
    c2: 'rgba(254, 240, 138, 0)',
    ditherCol: '#fef9c3',
    mote: '#fef9c3',
    floor: 'rgba(254, 249, 195, 0.15)',
  },
  sunset: {
    c0: 'rgba(251, 146, 60, 0.27)',
    c1: 'rgba(253, 186, 116, 0.12)',
    c2: 'rgba(244, 114, 182, 0)',
    ditherCol: '#fed7aa',
    mote: '#fde68a',
    floor: 'rgba(251, 146, 60, 0.16)',
  },
  night: {
    c0: 'rgba(191, 219, 254, 0.18)',
    c1: 'rgba(147, 197, 253, 0.07)',
    c2: 'rgba(147, 197, 253, 0)',
    ditherCol: '#dbeafe',
    mote: '#dbeafe',
    floor: 'rgba(186, 230, 253, 0.11)',
  },
} as const;

const LOFT_SKY_BEAMS = {
  day: {
    c0: 'rgba(254, 249, 195, 0.22)',
    c1: 'rgba(186, 230, 253, 0.09)',
    c2: 'rgba(186, 230, 253, 0)',
    ditherCol: '#fef9c3',
    mote: '#fef9c3',
  },
  sunset: {
    c0: 'rgba(244, 114, 182, 0.24)',
    c1: 'rgba(251, 146, 60, 0.11)',
    c2: 'rgba(168, 85, 247, 0)',
    ditherCol: '#fbcfe8',
    mote: '#fbcfe8',
  },
  night: {
    c0: 'rgba(165, 180, 252, 0.24)',
    c1: 'rgba(129, 140, 248, 0.10)',
    c2: 'rgba(56, 189, 248, 0)',
    ditherCol: '#c7d2fe',
    mote: '#e0e7ff',
  },
} as const;

const LOFT_CRT_SCREENS = [
  { x: 308, y: 222, w: 92, h: 68 },
  { x: 464, y: 212, w: 98, h: 68 },
] as const;

const LOFT_ARCADE_LEDS = [
  { x: 312, y: 184, col: '#f43f5e' },
  { x: 354, y: 184, col: '#facc15' },
  { x: 396, y: 184, col: '#22d3ee' },
  { x: 472, y: 318, col: '#22c55e' },
  { x: 562, y: 318, col: '#38bdf8' },
] as const;

const LOFT_COSMIC_MOTE_COLS = ['#e0e7ff', '#c084fc', '#67e8f9', '#fef08a', '#f0abfc'] as const;
const LOFT_COSMIC_MOTES = Array.from({ length: 26 }, (_, i) => ({
  baseX: 646 + hash2d(i, 781) * 320,
  baseY: 108 + hash2d(i, 782) * 428,
  rx: 10 + hash2d(i, 783) * 18,
  ry: 8 + hash2d(i, 784) * 14,
  spdX: 0.42 + hash2d(i, 785) * 0.48,
  spdY: 0.36 + hash2d(i, 786) * 0.44,
  twSpd: 1.6 + hash2d(i, 787) * 1.9,
  phase: hash2d(i, 788) * Math.PI * 2,
  colIdx: i % LOFT_COSMIC_MOTE_COLS.length,
  hasHalo: i % 3 === 0,
}));

const SUNROOM_PALS = {
  day: {
    c0: 'rgba(255, 253, 232, 0.22)',
    c1: 'rgba(254, 240, 138, 0.10)',
    c2: 'rgba(254, 240, 138, 0)',
    ditherCol: '#fef9c3',
    pollen: '#fef08a',
    mist: '#e0f2fe',
  },
  sunset: {
    c0: 'rgba(251, 146, 60, 0.24)',
    c1: 'rgba(253, 186, 116, 0.11)',
    c2: 'rgba(244, 114, 182, 0)',
    ditherCol: '#fed7aa',
    pollen: '#fde047',
    mist: '#ffedd5',
  },
  night: {
    c0: 'rgba(186, 230, 253, 0.16)',
    c1: 'rgba(147, 197, 253, 0.06)',
    c2: 'rgba(147, 197, 253, 0)',
    ditherCol: '#bae6fd',
    pollen: '#bae6fd',
    mist: '#dbeafe',
  },
} as const;

const SUNROOM_ROOF_BEAMS = [
  { x: 105, w: 120, botY: 590, ph: 0.0 },
  { x: 355, w: 140, botY: 635, ph: 1.2 },
  { x: 615, w: 150, botY: 650, ph: 2.4 },
  { x: 875, w: 145, botY: 630, ph: 3.6 },
  { x: 1125, w: 115, botY: 585, ph: 4.8 },
] as const;

const SUNROOM_TEA_STEAM_SOURCES = [
  { x: 596, y: 446, height: 64, curls: 3, phase: 0.0, amp: 6.5 }, // Celadon teapot spout
  { x: 620, y: 438, height: 50, curls: 2, phase: 0.42, amp: 5.0 }, // Celadon teapot lid
  { x: 560, y: 456, height: 42, curls: 2, phase: 0.21, amp: 4.5 }, // Left porcelain teacup
  { x: 706, y: 456, height: 42, curls: 2, phase: 0.68, amp: 4.5 }, // Right porcelain teacup
] as const;

const SUNROOM_POLLEN_COLS = ['#fef08a', '#fef9c3', '#bbf7d0', '#fbcfe8', '#ffffff'] as const;
const SUNROOM_STARDUST_COLS = ['#fef08a', '#7dd3fc', '#e9d5ff', '#a5f3fc', '#ffffff'] as const;
const SUNROOM_STARDUST = Array.from({ length: 30 }, (_, i) => ({
  baseX: 48 + hash2d(i, 841) * 1184,
  baseY: 34 + hash2d(i, 842) * 340,
  rx: 10 + hash2d(i, 843) * 18,
  ry: 6 + hash2d(i, 844) * 12,
  spd: 0.35 + hash2d(i, 845) * 0.45,
  twSpd: 1.7 + hash2d(i, 846) * 2.1,
  phase: hash2d(i, 847) * Math.PI * 2,
  colIdx: i % 5,
  isCross: i % 3 === 0,
}));

const OUTDOOR_NOTE_COLS = ['#fef08a', '#fda4af', '#7dd3fc', '#86efac'] as const;
const INDOOR_NOTE_COLS = ['#fef08a', '#fda4af', '#7dd3fc', '#86efac', '#e9d5ff'] as const;

// ---------------------------------------------------------------------------
// 4-Season Outdoor Atmospheric Particle Tables (Hoisted, Zero Per-Frame Alloc)
// ---------------------------------------------------------------------------

interface SpringPetalSpec {
  readonly x0: number;
  readonly y0: number;
  readonly speedX: number;
  readonly speedY: number;
  readonly swayAmp: number;
  readonly swaySpd: number;
  readonly tumbleSpd: number;
  readonly phase: number;
  readonly colIdx: number;
  readonly small: boolean;
}

const SPRING_PETAL_COLS = ['#fbcfe8', '#f9a8d4', '#fce7f3', '#fda4af', '#ffffff'] as const;

const SPRING_PETALS: readonly SpringPetalSpec[] = Array.from({ length: 26 }, (_, i) => {
  const h1 = hash2d(i, 901);
  const h2 = hash2d(i, 902);
  const h3 = hash2d(i, 903);
  const small = i % 3 === 2;
  return {
    x0: h1 * (HIRES_W + 80),
    y0: h2 * (HIRES_H + 60),
    speedX: small ? 18 + h3 * 14 : 26 + h3 * 20,
    speedY: small ? 11 + h1 * 10 : 15 + h2 * 14,
    swayAmp: small ? 9 + h2 * 8 : 13 + h1 * 12,
    swaySpd: 1.4 + h3 * 1.3,
    tumbleSpd: 2.2 + h1 * 2.1,
    phase: h2 * Math.PI * 2 + i * 0.7,
    colIdx: i % SPRING_PETAL_COLS.length,
    small,
  };
});

const SPRING_NOTCHED_BLOSSOMS = Array.from({ length: 10 }, (_, i) => {
  const h1 = hash2d(i, 905);
  const h2 = hash2d(i, 906);
  const h3 = hash2d(i, 907);
  return {
    x0: h1 * (HIRES_W + 90),
    y0: h2 * (HIRES_H + 80),
    speedX: 20 + h3 * 16,
    speedY: 12 + h1 * 12,
    swayAmp: 14 + h2 * 14,
    swaySpd: 1.25 + h3 * 1.1,
    rotSpd: (i % 2 === 0 ? 1 : -1) * (1.1 + h1 * 1.4),
    phase: h2 * Math.PI * 2 + i * 1.1,
    scale: i % 3 === 0 ? 1.12 : 0.88,
  };
});

interface SummerFireflySpec {
  readonly baseX: number;
  readonly baseY: number;
  readonly rx: number;
  readonly ry: number;
  readonly speedX: number;
  readonly speedY: number;
  readonly pulseSpd: number;
  readonly phase: number;
  readonly palIdx: number;
}

const SUMMER_FIREFLY_PALETTES = [
  { outer: '#10b981', mid: '#a3e635', core: '#fef9c3', sparkle: '#d9f99d' },
  { outer: '#34d399', mid: '#fde047', core: '#ffffff', sparkle: '#fef08a' },
  { outer: '#84cc16', mid: '#facc15', core: '#fef9c3', sparkle: '#bef264' },
] as const;

const SUMMER_FIREFLIES: readonly SummerFireflySpec[] = Array.from({ length: 22 }, (_, i) => {
  const h1 = hash2d(i, 911);
  const h2 = hash2d(i, 912);
  const h3 = hash2d(i, 913);
  return {
    baseX: 48 + h1 * (HIRES_W - 96),
    baseY: 220 + h2 * 430,
    rx: 18 + h3 * 28,
    ry: 10 + h1 * 18,
    speedX: 0.45 + h2 * 0.55,
    speedY: 0.55 + h3 * 0.65,
    pulseSpd: 1.55 + h1 * 1.75,
    phase: h3 * Math.PI * 2 + i * 1.3,
    palIdx: i % SUMMER_FIREFLY_PALETTES.length,
  };
});

interface SummerPollenSpec {
  readonly x0: number;
  readonly y0: number;
  readonly speedX: number;
  readonly bobAmp: number;
  readonly bobSpd: number;
  readonly glintSpd: number;
  readonly phase: number;
  readonly colIdx: number;
  readonly isLensMote: boolean;
}

const SUMMER_POLLEN_COLS = ['#fef9c3', '#fde047', '#d9f99d', '#a7f3d0', '#ffffff'] as const;

const SUMMER_AIR_POLLEN: readonly SummerPollenSpec[] = Array.from({ length: 24 }, (_, i) => {
  const h1 = hash2d(i, 921);
  const h2 = hash2d(i, 922);
  const h3 = hash2d(i, 923);
  return {
    x0: h1 * (HIRES_W + 60),
    y0: 56 + h2 * 490,
    speedX: 8 + h3 * 14,
    bobAmp: 8 + h1 * 12,
    bobSpd: 0.9 + h2 * 1.1,
    glintSpd: 1.9 + h3 * 1.8,
    phase: h1 * Math.PI * 2 + i * 0.9,
    colIdx: i % SUMMER_POLLEN_COLS.length,
    isLensMote: i % 4 === 0,
  };
});

interface AutumnLeafSpec {
  readonly x0: number;
  readonly y0: number;
  readonly speedX: number;
  readonly speedY: number;
  readonly swayAmp: number;
  readonly swaySpd: number;
  readonly tumbleSpd: number;
  readonly phase: number;
  readonly colIdx: number;
  readonly isGinkgo: boolean;
}

const AUTUMN_LEAF_COLS = ['#ef4444', '#f97316', '#f59e0b', '#fde047', '#b91c1c'] as const;

const AUTUMN_LEAVES: readonly AutumnLeafSpec[] = Array.from({ length: 38 }, (_, i) => {
  const h1 = hash2d(i, 931);
  const h2 = hash2d(i, 932);
  const h3 = hash2d(i, 933);
  const colIdx = i % AUTUMN_LEAF_COLS.length;
  // Ginkgo leaves naturally favor golden-amber tones (#f59e0b, #fde047)
  const isGinkgo = colIdx === 2 || colIdx === 3 || i % 5 === 3;
  return {
    x0: h1 * (HIRES_W + 90),
    y0: h2 * (HIRES_H + 80),
    speedX: 22 + h3 * 24,
    speedY: 16 + h1 * 18,
    swayAmp: 16 + h2 * 18,
    swaySpd: 1.25 + h3 * 1.15,
    tumbleSpd: 2.1 + h1 * 2.3,
    phase: h2 * Math.PI * 2 + i * 1.1,
    colIdx,
    isGinkgo,
  };
});

interface WinterSnowflakeSpec {
  readonly x0: number;
  readonly y0: number;
  readonly speedX: number;
  readonly speedY: number;
  readonly swayAmp: number;
  readonly swaySpd: number;
  readonly phase: number;
  /** 0 = far 1x1 powder, 1 = mid 2x2 flake, 2 = near 3x3 cross-flake, 3 = foreground 5x5 crystal star */
  readonly depth: 0 | 1 | 2 | 3;
}

const WINTER_SNOWFLAKES: readonly WinterSnowflakeSpec[] = Array.from({ length: 68 }, (_, i) => {
  const h1 = hash2d(i, 941);
  const h2 = hash2d(i, 942);
  const h3 = hash2d(i, 943);
  const depth: 0 | 1 | 2 | 3 = i < 24 ? 0 : i < 46 ? 1 : i < 58 ? 2 : 3;
  return {
    x0: h1 * (HIRES_W + 80),
    y0: h2 * (HIRES_H + 60),
    speedX: depth === 3 ? 26 + h3 * 18 : depth === 2 ? 20 + h3 * 16 : depth === 1 ? 14 + h3 * 12 : 8 + h3 * 9,
    speedY: depth === 3 ? 38 + h1 * 20 : depth === 2 ? 30 + h1 * 16 : depth === 1 ? 21 + h1 * 13 : 12 + h1 * 9,
    swayAmp: depth === 3 ? 18 + h2 * 12 : depth === 2 ? 14 + h2 * 10 : depth === 1 ? 10 + h2 * 8 : 6 + h2 * 5,
    swaySpd: depth >= 2 ? 1.45 + h3 * 0.9 : depth === 1 ? 1.15 + h3 * 0.8 : 0.85 + h3 * 0.7,
    phase: h1 * Math.PI * 2 + i * 0.85,
    depth,
  };
});

interface WinterHorizonGlintSpec {
  readonly x: number;
  readonly y: number;
  readonly twSpd: number;
  readonly phase: number;
  readonly arm: number;
}

const WINTER_HORIZON_GLINTS: readonly WinterHorizonGlintSpec[] = Array.from({ length: 18 }, (_, i) => {
  const h1 = hash2d(i, 951);
  const h2 = hash2d(i, 952);
  const h3 = hash2d(i, 953);
  return {
    x: 42 + ((i + 0.35 + h1 * 0.45) / 18) * (HIRES_W - 84),
    y: 22 + h2 * 136,
    twSpd: 1.6 + h3 * 2.1,
    phase: h1 * Math.PI * 2 + i * 1.4,
    arm: i % 3 === 0 ? 3 : 2,
  };
});

// ---------------------------------------------------------------------------
// 4-Season Indoor Window & Glass Conservatory Tables (Hoisted, Zero Alloc)
// ---------------------------------------------------------------------------

interface IndoorGlassPane {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface IndoorFrostCorner {
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  readonly phase: number;
}

interface IndoorSeasonParticleSpec {
  readonly u0: number;
  readonly v0: number;
  readonly speedU: number;
  readonly speedV: number;
  readonly swayAmp: number;
  readonly swaySpd: number;
  readonly tumbleSpd: number;
  readonly phase: number;
  readonly colIdx: number;
  readonly depth: 0 | 1 | 2;
  readonly isGinkgo: boolean;
}

// Living room 4 cottage/candy/magic glass sub-panes (HiRes 2x of 262..334, 52..110, skipping center mullions)
const LIVING_WINDOW_PANES: readonly IndoorGlassPane[] = [
  { x: 524, y: 104, w: 68, h: 56 },
  { x: 600, y: 104, w: 68, h: 56 },
  { x: 524, y: 168, w: 68, h: 52 },
  { x: 600, y: 168, w: 68, h: 52 },
];

// Living room cyber skyline viewport glass (HiRes 2x of 254..342, 50..112)
const LIVING_CYBER_PANES: readonly IndoorGlassPane[] = [
  { x: 508, y: 100, w: 176, h: 124 },
];

// Loft starlight skylight 2 panes (HiRes 2x of 350..434, 46..110, skipping center mullion)
const LOFT_SKYLIGHT_PANES: readonly IndoorGlassPane[] = [
  { x: 700, y: 92, w: 80, h: 128 },
  { x: 788, y: 92, w: 80, h: 128 },
];

// Sunroom glass conservatory roof & arch wall bays (HiRes 2x, strictly between white mullions & clear of wooden door)
const SUNROOM_GLASS_PANES: readonly IndoorGlassPane[] = [
  // Upper glass roof bays (y: 20..136)
  { x: 8, y: 20, w: 240, h: 116 },
  { x: 264, y: 20, w: 240, h: 116 },
  { x: 520, y: 20, w: 240, h: 116 },
  { x: 776, y: 20, w: 240, h: 116 },
  { x: 1032, y: 20, w: 240, h: 116 },
  // Lower glass wall bays (y: 148..296, bay 0 split cleanly around living-room door at x: 40..144, y: 204..296)
  { x: 8, y: 148, w: 240, h: 54 },
  { x: 148, y: 202, w: 100, h: 94 },
  { x: 264, y: 148, w: 240, h: 148 },
  { x: 520, y: 148, w: 240, h: 148 },
  { x: 776, y: 148, w: 240, h: 148 },
  { x: 1032, y: 148, w: 240, h: 148 },
];

const LIVING_FROST_CORNERS: readonly IndoorFrostCorner[] = [
  { x: 528, y: 108, dx: 1, dy: 1, phase: 0.2 },
  { x: 664, y: 108, dx: -1, dy: 1, phase: 1.5 },
  { x: 528, y: 216, dx: 1, dy: -1, phase: 2.8 },
  { x: 664, y: 216, dx: -1, dy: -1, phase: 4.1 },
  { x: 588, y: 108, dx: -1, dy: 1, phase: 5.0 },
  { x: 604, y: 216, dx: 1, dy: -1, phase: 3.4 },
];

const LOFT_FROST_CORNERS: readonly IndoorFrostCorner[] = [
  { x: 704, y: 96, dx: 1, dy: 1, phase: 0.5 },
  { x: 776, y: 96, dx: -1, dy: 1, phase: 1.9 },
  { x: 792, y: 96, dx: 1, dy: 1, phase: 3.2 },
  { x: 864, y: 96, dx: -1, dy: 1, phase: 4.6 },
  { x: 704, y: 216, dx: 1, dy: -1, phase: 2.1 },
  { x: 864, y: 216, dx: -1, dy: -1, phase: 5.4 },
];

const SUNROOM_FROST_CORNERS: readonly IndoorFrostCorner[] = [
  { x: 14, y: 26, dx: 1, dy: 1, phase: 0.1 },
  { x: 242, y: 26, dx: -1, dy: 1, phase: 1.0 },
  { x: 270, y: 26, dx: 1, dy: 1, phase: 1.9 },
  { x: 498, y: 26, dx: -1, dy: 1, phase: 2.8 },
  { x: 526, y: 26, dx: 1, dy: 1, phase: 3.7 },
  { x: 754, y: 26, dx: -1, dy: 1, phase: 4.6 },
  { x: 782, y: 26, dx: 1, dy: 1, phase: 5.5 },
  { x: 1010, y: 26, dx: -1, dy: 1, phase: 0.7 },
  { x: 1038, y: 26, dx: 1, dy: 1, phase: 2.3 },
  { x: 1266, y: 26, dx: -1, dy: 1, phase: 3.9 },
  { x: 270, y: 290, dx: 1, dy: -1, phase: 1.4 },
  { x: 754, y: 290, dx: -1, dy: -1, phase: 4.2 },
  { x: 1010, y: 290, dx: -1, dy: -1, phase: 5.1 },
  { x: 1266, y: 290, dx: -1, dy: -1, phase: 2.6 },
];

const INDOOR_SEASON_PARTICLES: readonly IndoorSeasonParticleSpec[] = Array.from({ length: 36 }, (_, i) => {
  const h1 = hash2d(i, 961);
  const h2 = hash2d(i, 962);
  const h3 = hash2d(i, 963);
  const depth: 0 | 1 | 2 = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2;
  return {
    u0: h1,
    v0: h2,
    speedU: 0.045 + h3 * 0.065,
    speedV: 0.085 + h1 * 0.095,
    swayAmp: 0.014 + h2 * 0.022,
    swaySpd: 1.2 + h3 * 1.3,
    tumbleSpd: 2.0 + h1 * 2.2,
    phase: h2 * Math.PI * 2 + i * 0.95,
    colIdx: i,
    depth,
    isGinkgo: i % 5 === 2 || i % 5 === 3,
  };
});

// ---------------------------------------------------------------------------
// Crisp Native 1280x720 Pixel-Art Primitives (No Blur Filters, Silky 60 FPS)
// ---------------------------------------------------------------------------

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function pRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha?: number
): void {
  if (alpha !== undefined) {
    if (alpha <= 0.004) return;
    ctx.globalAlpha = alpha;
  }
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  arm: number,
  color: string,
  coreColor: string,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const a = Math.max(1, Math.round(arm));
  ctx.globalAlpha = alpha * 0.8;
  ctx.fillStyle = color;
  ctx.fillRect(rx - a, ry, a * 2 + 1, 1);
  ctx.fillRect(rx, ry - a, 1, a * 2 + 1);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = coreColor;
  ctx.fillRect(rx, ry, 2, 2);
}

function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  innerColor: string,
  midColor: string,
  outerColor: string
): void {
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.48, midColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawLightShaft(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  c0: string,
  c1: string,
  c2: string
): void {
  const gx0 = (x0 + x1) * 0.5;
  const gy0 = (y0 + y1) * 0.5;
  const gx1 = (x2 + x3) * 0.5;
  const gy1 = (y2 + y3) * 0.5;
  const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
  grad.addColorStop(0, c0);
  grad.addColorStop(0.55, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
  ctx.fill();
}

/**
 * Crisp 4x4 Bayer-dithered translucent pixel light shaft overlay (pure integer fillRect,
 * zero shadowBlur, zero per-frame allocations). Adds authentic retro pixel-art beam grain
 * over or alongside angled sunbeams, woodland shafts, and lantern light cones.
 */
function drawBayerLightShaft(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  color: string,
  maxAlpha: number,
  step = 4
): void {
  if (maxAlpha <= 0.005) return;
  const topY = Math.round(Math.min(y0, y1));
  const botY = Math.round(Math.max(y2, y3));
  const spanY = Math.max(1, botY - topY);
  const cell = Math.max(2, step);
  ctx.fillStyle = color;

  for (let y = topY; y < botY; y += cell) {
    const v = (y - topY) / spanY;
    const leftX = x0 + (x3 - x0) * v;
    const rightX = x1 + (x2 - x1) * v;
    const width = rightX - leftX;
    if (width <= cell) continue;
    const vertFade = (1 - v * 0.84) * Math.min(1, v * 5 + 0.35);
    const bayerRow = HIRES_BAYER4[(y >> 2) & 3];
    const startX = Math.ceil(leftX / cell) * cell;
    const endX = Math.floor(rightX / cell) * cell;
    const midX = (leftX + rightX) * 0.5;
    const halfW = width * 0.5;

    for (let x = startX; x < endX; x += cell) {
      const edgeNorm = Math.abs(x - midX) / halfW;
      const edgeEnv = 1 - edgeNorm * edgeNorm;
      if (edgeEnv <= 0.08) continue;
      const density = vertFade * edgeEnv;
      const thresh = (bayerRow[(x >> 2) & 3] + 1) / 17;
      if (density > thresh * 0.82) {
        ctx.globalAlpha = maxAlpha * density;
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawPixelEllipseRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number
): void {
  if (alpha <= 0.01 || rx < 2 || ry < 1) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const steps = Math.max(12, Math.min(48, Math.round((rx + ry) * 1.4)));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * rx);
    const py = Math.round(cy + Math.sin(a) * ry);
    ctx.fillRect(px, py, 2, 1);
  }
}

function drawBlossomPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  phase: number,
  mainCol: string,
  hiCol: string,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const flip = Math.sin(phase) >= 0;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = mainCol;
  if (flip) {
    ctx.fillRect(rx, ry, 5, 2);
    ctx.fillRect(rx + 1, ry + 2, 3, 2);
    ctx.fillStyle = hiCol;
    ctx.fillRect(rx + 1, ry, 2, 1);
  } else {
    ctx.fillRect(rx + 1, ry, 4, 2);
    ctx.fillRect(rx, ry + 2, 4, 2);
    ctx.fillStyle = hiCol;
    ctx.fillRect(rx + 2, ry + 1, 2, 1);
  }
}

/**
 * Swirling crisp notched 5-petal pixel sakura blossom rotating around a golden-rose stamen.
 * Pure integer fillRect, zero shadowBlur, zero allocations.
 */
function drawNotchedSakuraBlossom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  scale: number,
  petalCol: string,
  hiCol: string,
  stamenCol: string,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const rad = 4.4 * scale;

  ctx.globalAlpha = alpha;
  for (let p = 0; p < 5; p++) {
    const a = angle + p * 1.2566370614359172; // 2*PI / 5
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    // Inner petal base
    const px0 = Math.round(rx + cosA * (rad * 0.52));
    const py0 = Math.round(ry + sinA * (rad * 0.52));
    // Split notched outer petal tips (signature sakura cleft!)
    const perpX = -sinA * 1.35 * scale;
    const perpY = cosA * 1.35 * scale;
    const tipX = rx + cosA * rad;
    const tipY = ry + sinA * rad;

    ctx.fillStyle = petalCol;
    ctx.fillRect(px0 - 1, py0 - 1, 3, 3);
    ctx.fillRect(Math.round(tipX + perpX) - 1, Math.round(tipY + perpY) - 1, 2, 2);
    ctx.fillRect(Math.round(tipX - perpX) - 1, Math.round(tipY - perpY) - 1, 2, 2);

    ctx.fillStyle = hiCol;
    ctx.fillRect(px0, py0, 1, 1);
  }
  // Golden-rose blossom center stamen
  ctx.fillStyle = stamenCol;
  ctx.fillRect(rx - 1, ry - 1, 2, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rx, ry, 1, 1);
}

function drawFirefly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pulse: number,
  coreCol = '#fef9c3',
  haloRgb = '253, 224, 71'
): void {
  const a = 0.28 + 0.72 * pulse;
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.globalAlpha = 1;
  drawRadialGlow(
    ctx,
    rx + 1,
    ry + 1,
    12 + pulse * 10,
    `rgba(${haloRgb}, ${(0.34 * a).toFixed(3)})`,
    `rgba(${haloRgb}, ${(0.12 * a).toFixed(3)})`,
    `rgba(${haloRgb}, 0)`
  );
  pRect(ctx, rx - 1, ry - 1, 4, 4, `rgba(${haloRgb}, ${(0.55 * a).toFixed(3)})`, 1);
  pRect(ctx, rx, ry, 2, 2, coreCol, a);
}

/**
 * Crisp native pixel-art eighth-note (♪) or beamed pair (♫).
 */
function drawPixelMusicNote(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  beamed: boolean,
  color: string,
  highlight: string,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  const rx = Math.round(x);
  const ry = Math.round(y);

  // Subtle 1px dark drop-pixel shadow for high contrast
  ctx.globalAlpha = alpha * 0.55;
  ctx.fillStyle = '#18101c';
  if (!beamed) {
    ctx.fillRect(rx + 1, ry + 10, 6, 4);
    ctx.fillRect(rx + 5, ry + 1, 2, 10);
    ctx.fillRect(rx + 7, ry + 2, 4, 3);
  } else {
    ctx.fillRect(rx + 1, ry + 11, 5, 4);
    ctx.fillRect(rx + 11, ry + 9, 5, 4);
    ctx.fillRect(rx + 5, ry + 2, 2, 10);
    ctx.fillRect(rx + 15, ry + 1, 2, 9);
    ctx.fillRect(rx + 5, ry + 1, 12, 3);
  }

  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  if (!beamed) {
    // Note head
    ctx.fillRect(rx, ry + 9, 6, 4);
    ctx.fillRect(rx + 1, ry + 8, 4, 6);
    // Stem
    ctx.fillRect(rx + 4, ry, 2, 11);
    // Flag
    ctx.fillRect(rx + 6, ry + 1, 4, 2);
    ctx.fillRect(rx + 8, ry + 3, 3, 2);
    ctx.fillStyle = highlight;
    ctx.fillRect(rx + 1, ry + 9, 2, 1);
  } else {
    // Left head & stem
    ctx.fillRect(rx, ry + 10, 5, 4);
    ctx.fillRect(rx + 4, ry + 1, 2, 11);
    // Right head & stem
    ctx.fillRect(rx + 10, ry + 8, 5, 4);
    ctx.fillRect(rx + 14, ry, 2, 10);
    // Beam
    ctx.fillRect(rx + 4, ry + 1, 12, 2);
    ctx.fillRect(rx + 4, ry + 4, 12, 1);
    ctx.fillStyle = highlight;
    ctx.fillRect(rx + 1, ry + 10, 2, 1);
    ctx.fillRect(rx + 11, ry + 8, 2, 1);
  }
}

function drawCrispVignette(
  ctx: CanvasRenderingContext2D,
  rgb: string,
  maxAlpha: number
): void {
  const a = Math.min(0.18, maxAlpha);
  ctx.globalAlpha = 1;

  // Top edge
  const topG = ctx.createLinearGradient(0, 0, 0, 110);
  topG.addColorStop(0, `rgba(${rgb}, ${(a * 0.72).toFixed(3)})`);
  topG.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, HIRES_W, 110);

  // Bottom edge
  const botG = ctx.createLinearGradient(0, HIRES_H, 0, HIRES_H - 125);
  botG.addColorStop(0, `rgba(${rgb}, ${(a * 0.85).toFixed(3)})`);
  botG.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = botG;
  ctx.fillRect(0, HIRES_H - 125, HIRES_W, 125);

  // Left edge
  const leftG = ctx.createLinearGradient(0, 0, 145, 0);
  leftG.addColorStop(0, `rgba(${rgb}, ${(a * 0.78).toFixed(3)})`);
  leftG.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = leftG;
  ctx.fillRect(0, 0, 145, HIRES_H);

  // Right edge
  const rightG = ctx.createLinearGradient(HIRES_W, 0, HIRES_W - 145, 0);
  rightG.addColorStop(0, `rgba(${rgb}, ${(a * 0.78).toFixed(3)})`);
  rightG.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = rightG;
  ctx.fillRect(HIRES_W - 145, 0, 145, HIRES_H);
}

// ---------------------------------------------------------------------------
// OUTDOOR SKY & ATMOSPHERE LAYERS (1280x720)
// ---------------------------------------------------------------------------

/**
 * Subtle multi-band pixel Aurora Borealis ribbons across the upper night sky
 * in hotspring & pond (crisp pixel horizontal bands, sine-wave alpha, zero blur filters).
 */
function renderPixelAurora(
  ctx: CanvasRenderingContext2D,
  zone: HiResOutdoorZone,
  t: number
): void {
  const isHotspring = zone === 'hotspring';
  const bandYs = isHotspring ? AURORA_BAND_Y_HOTSPRING : AURORA_BAND_Y_POND;
  const coreCols = isHotspring ? AURORA_CORE_HOTSPRING : AURORA_CORE_POND;
  const midCols = isHotspring ? AURORA_MID_HOTSPRING : AURORA_MID_POND;

  for (let b = 0; b < 3; b++) {
    const baseY = bandYs[b];
    const coreCol = coreCols[b];
    const midCol = midCols[b];
    const speed = 0.34 + b * 0.11;
    const bandPhase = b * 2.15 + (isHotspring ? 0.4 : 1.7);
    const breath = 0.72 + 0.28 * Math.sin(t * 0.42 + b * 1.85);
    const baseAlpha = (b === 0 ? 0.17 : b === 1 ? 0.14 : 0.11) * (isHotspring ? 1.08 : 0.96);

    for (let x = 48; x < 1232; x += 16) {
      const nx = (x - 48) / 1184;
      const edgeEnv = Math.sin(nx * Math.PI);
      const wave =
        Math.sin(x * 0.0058 + t * speed + bandPhase) * 14 +
        Math.cos(x * 0.0115 - t * speed * 0.65 + bandPhase * 0.7) * 7;
      const wy = Math.round(baseY + wave);
      const shimmer = 0.5 + 0.5 * Math.sin(x * 0.017 - t * (0.75 + b * 0.18) + bandPhase * 1.4);
      const a = baseAlpha * edgeEnv * (0.34 + 0.66 * shimmer) * breath;
      if (a <= 0.012) continue;

      // Multi-tier crisp horizontal pixel ribbon bands
      pRect(ctx, x, wy, 16, 2, coreCol, a);
      pRect(ctx, x, wy - 3, 16, 2, midCol, a * 0.72);
      pRect(ctx, x, wy - 7, 16, 2, midCol, a * 0.38);
      pRect(ctx, x + 2, wy - 11, 12, 1, coreCol, a * 0.22);

      // Subtle vertical curtain pixel shimmer on bright wave crests
      if (shimmer > 0.76) {
        pRect(ctx, x + 6, wy - 15, 2, 12, coreCol, a * 0.48);
      }
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Deterministic shooting star with crisp pixel sparkle trail (zero blur filters).
 */
function renderShootingStar(
  ctx: CanvasRenderingContext2D,
  seedIdx: number,
  localProg: number,
  t: number,
  scale: number
): void {
  const goingLeft = seedIdx % 3 !== 2;
  const startX = goingLeft
    ? 340 + hash2d(seedIdx, 331) * 780
    : 140 + hash2d(seedIdx, 331) * 620;
  const startY = 22 + hash2d(seedIdx, 332) * 86;
  const spanX = 260 + hash2d(seedIdx, 333) * 90;
  const dx = goingLeft ? -spanX : spanX;
  const dy = 105 + hash2d(seedIdx, 334) * 44;

  const headX = startX + dx * localProg;
  const headY = startY + dy * localProg;
  const fade = Math.sin(localProg * Math.PI) * scale;
  if (fade <= 0.01) return;

  const tailSteps = 26;
  for (let s = 0; s < tailSteps; s++) {
    const frac = s / tailSteps;
    const tx = headX - dx * frac * 0.4;
    const ty = headY - dy * frac * 0.4;
    const ta = (1 - frac) * fade * 0.94;
    const sz = s < 5 ? 2 : 1;
    const col = s < 5 ? '#ffffff' : s < 14 ? '#bae6fd' : '#818cf8';
    pRect(ctx, tx, ty, sz, sz, col, ta);

    // Crisp glittering pixel sparkle dust along the meteor wake
    if (s >= 3 && s % 4 === 0) {
      const tw = 0.45 + 0.55 * Math.sin(t * 24 + s * 2.1 + seedIdx);
      const jitterX = (hash2d(seedIdx * 17 + s, 335) - 0.5) * 10;
      const jitterY = (hash2d(seedIdx * 17 + s, 336) - 0.5) * 8;
      if (s === 4 || s === 12) {
        drawPixelSparkle(
          ctx,
          tx + jitterX * 0.5,
          ty + jitterY * 0.5,
          2,
          '#fef08a',
          '#ffffff',
          ta * tw * 0.85
        );
      } else {
        pRect(
          ctx,
          tx + jitterX,
          ty + jitterY,
          s < 16 ? 2 : 1,
          1,
          s % 8 === 0 ? '#fef9c3' : '#e0f2fe',
          ta * tw * 0.72
        );
      }
    }
  }
  drawPixelSparkle(ctx, headX, headY, 5 + fade * 2, '#fef08a', '#ffffff', fade);
}

/**
 * Warm drifting Golden Pollen & Firefly Motes hovering near the meadow/grass line
 * during Sunset in yard, farm, and station (pure crisp pixel art, zero allocation).
 */
function renderSunsetMeadowMotes(
  ctx: CanvasRenderingContext2D,
  zone: HiResOutdoorZone,
  t: number
): void {
  const yMin = zone === 'farm' ? 405 : zone === 'station' ? 428 : 420;
  const ySpan = zone === 'farm' ? 240 : zone === 'station' ? 210 : 220;
  const zoneSalt = zone === 'farm' ? 19 : zone === 'station' ? 37 : 7;

  // 1. Warm drifting golden pollen motes near the meadow horizon
  for (let i = 0; i < 26; i++) {
    const h1 = hash2d(i + zoneSalt, 241);
    const h2 = hash2d(i + zoneSalt, 242);
    const speedX = 12 + h1 * 16;
    const px =
      (((h1 * HIRES_W + t * speedX) % (HIRES_W + 40)) + (HIRES_W + 40)) % (HIRES_W + 40) - 20;
    const py = yMin + h2 * ySpan + Math.sin(t * (1.05 + h1 * 0.7) + i * 2.1) * 14;
    const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (2.2 + h2 * 1.6) + i * 1.7));
    const col = SUNSET_POLLEN_COLS[i % SUNSET_POLLEN_COLS.length];
    const sz = i % 3 === 0 ? 2 : 1;
    pRect(ctx, px, py, sz, sz, col, 0.28 + pulse * 0.56);
    if (i % 5 === 0 && pulse > 0.78) {
      pRect(ctx, px - 1, py, 4, 1, '#fef9c3', pulse * 0.48);
    }
  }

  // 2. Softly pulsing golden meadow firefly motes (crisp layered pixel halos, zero blur filters)
  for (let i = 0; i < 10; i++) {
    const h1 = hash2d(i + zoneSalt, 251);
    const h2 = hash2d(i + zoneSalt, 252);
    const baseX = 56 + h1 * (HIRES_W - 112);
    const baseY = yMin + 24 + h2 * (ySpan - 36);
    const fx = baseX + Math.sin(t * (0.65 + h1 * 0.45) + i * 2.3) * 32;
    const fy = baseY + Math.cos(t * (0.85 + h2 * 0.55) + i * 1.9) * 20;
    const pulse = 0.5 + 0.5 * Math.sin(t * (2.3 + h1 * 1.4) + i * 2.5);
    const a = 0.26 + 0.72 * pulse;

    pRect(ctx, fx - 3, fy - 3, 8, 8, '#f59e0b', a * 0.14);
    pRect(ctx, fx - 1, fy - 1, 4, 4, '#fde047', a * 0.44);
    pRect(ctx, fx, fy, 2, 2, '#fef9c3', a * 0.94);
    if (pulse > 0.72) {
      drawPixelSparkle(ctx, fx, fy, 3, '#fde047', '#ffffff', (pulse - 0.72) * 2.4);
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Crisp 2-frame V-flapping distant pixel bird silhouette gliding across upper sky.
 */
function drawDistantPixelBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  wingUp: boolean,
  bodyCol: string,
  rimCol: string | null,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = bodyCol;
  if (wingUp) {
    // Raised crisp V-wings
    ctx.fillRect(rx - 5, ry - 3, 2, 1);
    ctx.fillRect(rx - 3, ry - 2, 2, 1);
    ctx.fillRect(rx - 1, ry - 1, 3, 2);
    ctx.fillRect(rx + 2, ry - 2, 2, 1);
    ctx.fillRect(rx + 4, ry - 3, 2, 1);
    if (rimCol) {
      ctx.fillStyle = rimCol;
      ctx.globalAlpha = alpha * 0.65;
      ctx.fillRect(rx - 4, ry - 3, 1, 1);
      ctx.fillRect(rx + 4, ry - 3, 1, 1);
    }
  } else {
    // Gentle outstretched glide / downstroke
    ctx.fillRect(rx - 5, ry, 2, 1);
    ctx.fillRect(rx - 3, ry - 1, 2, 1);
    ctx.fillRect(rx - 1, ry - 1, 3, 2);
    ctx.fillRect(rx + 2, ry - 1, 2, 1);
    ctx.fillRect(rx + 4, ry, 2, 1);
    if (rimCol) {
      ctx.fillStyle = rimCol;
      ctx.globalAlpha = alpha * 0.6;
      ctx.fillRect(rx, ry - 1, 2, 1);
    }
  }
}

/**
 * Gentle distant pixel bird flocks gliding lazily across upper sky in yard & farm (day / sunset).
 */
function renderDistantSkyBirds(
  ctx: CanvasRenderingContext2D,
  zone: HiResOutdoorZone,
  skyMode: HiResSkyMode,
  t: number
): void {
  const isSunset = skyMode === 'sunset';
  const dir = zone === 'farm' ? 1 : -1;
  const bodyCol = isSunset ? '#4c1d3d' : '#334155';
  const rimCol = isSunset ? '#fdba74' : null;
  const baseAlpha = isSunset ? 0.68 : 0.56;
  const span = HIRES_W + 120;

  for (let i = 0; i < DISTANT_SKY_BIRDS.length; i++) {
    const b = DISTANT_SKY_BIRDS[i];
    const zoneShift = zone === 'farm' ? 0 : 210;
    const rawX = b.startX + zoneShift + t * b.speed * dir;
    const bx = (((rawX % span) + span) % span) - 60;
    const by = b.yBase + Math.sin(t * 0.85 + b.phase) * b.bobAmp;
    // Soft edge fade near canvas sides so birds enter/exit naturally
    const edgeFade = Math.min(1, Math.min((bx + 40) / 90, (HIRES_W + 40 - bx) / 90));
    const wingUp = Math.sin(t * b.flapSpd + b.phase * 1.7) >= 0;
    drawDistantPixelBird(ctx, bx, by, wingUp, bodyCol, rimCol, baseAlpha * clamp01(edgeFade));
  }
  ctx.globalAlpha = 1;
}

/**
 * Soft diagonal golden-hour (sunset) & warm morning (day) pixel light shafts for yard & farm,
 * subtly illuminating floating dust motes without obscuring foreground characters or HUD.
 */
function renderYardFarmLightShafts(
  ctx: CanvasRenderingContext2D,
  zone: HiResOutdoorZone,
  skyMode: HiResSkyMode,
  t: number
): void {
  const isSunset = skyMode === 'sunset';
  const shafts = isSunset ? YARD_FARM_SHAFTS_SUNSET : YARD_FARM_SHAFTS_DAY;
  const xNudge = zone === 'farm' ? 32 : -24;

  for (let i = 0; i < shafts.length; i++) {
    const s = shafts[i];
    const topX = s.topX + xNudge;
    const breath = (isSunset ? 0.052 : 0.042) + 0.02 * Math.sin(t * 0.58 + s.phase);
    drawLightShaft(
      ctx,
      topX,
      0,
      topX + s.wTop,
      0,
      topX + s.shift + s.wBot,
      s.botY,
      topX + s.shift,
      s.botY,
      isSunset
        ? `rgba(254, 240, 138, ${(breath * 1.4).toFixed(3)})`
        : `rgba(255, 251, 224, ${(breath * 1.35).toFixed(3)})`,
      isSunset
        ? `rgba(251, 146, 60, ${(breath * 0.72).toFixed(3)})`
        : `rgba(254, 243, 199, ${(breath * 0.65).toFixed(3)})`,
      isSunset ? 'rgba(251, 113, 133, 0)' : 'rgba(254, 240, 138, 0)'
    );

    // Subtle crisp pixel-dithered ray shimmer flecks & illuminated dust motes inside each shaft
    for (let m = 0; m < 7; m++) {
      const idx = i * 7 + m;
      const h1 = hash2d(idx + (zone === 'farm' ? 29 : 11), 271);
      const h2 = hash2d(idx + (zone === 'farm' ? 29 : 11), 272);
      const depth = ((h2 + t * (0.032 + h1 * 0.02)) % 0.86) + 0.08;
      const leftX = topX + s.shift * depth;
      const beamW = s.wTop + (s.wBot - s.wTop) * depth;
      const mx = leftX + h1 * beamW + Math.sin(t * (0.75 + h1 * 0.5) + idx * 2.1) * 9;
      const my = depth * s.botY + Math.cos(t * (0.65 + h2 * 0.45) + idx * 1.7) * 6;
      const fadeY = Math.sin(depth * Math.PI);
      const twinkle = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * (2.0 + h1 * 1.5) + idx * 2.3));
      const a = fadeY * twinkle * (isSunset ? 0.62 : 0.52);
      const col = isSunset
        ? m % 2 === 0
          ? '#fef08a'
          : '#fdba74'
        : m % 2 === 0
        ? '#ffffff'
        : '#fef9c3';
      pRect(ctx, mx, my, m % 3 === 0 ? 2 : 1, m % 3 === 0 ? 2 : 1, col, a);
      if (m === 0 && twinkle > 0.78) {
        drawPixelSparkle(ctx, mx, my, 2, '#fef08a', '#ffffff', (twinkle - 0.78) * 3.1 * fadeY);
      }
    }
  }
  ctx.globalAlpha = 1;
}

function renderOutdoorSkyLayer(
  ctx: CanvasRenderingContext2D,
  zone: HiResOutdoorZone,
  skyMode: HiResSkyMode,
  timeMs: number,
  season: TownSeason
): void {
  const t = timeMs * 0.001;

  if (skyMode === 'day') {
    const isSummer = season === 'summer';
    const isWinter = season === 'winter';
    // Sunlit halo around the pixel sun (warmer/brighter in Summer, crisp pale frost-white in Winter)
    drawRadialGlow(
      ctx,
      1036,
      80,
      isSummer ? 245 : 210,
      isWinter
        ? 'rgba(240, 249, 255, 0.22)'
        : isSummer
        ? 'rgba(254, 249, 195, 0.30)'
        : 'rgba(254, 249, 195, 0.24)',
      isWinter
        ? 'rgba(186, 230, 253, 0.08)'
        : isSummer
        ? 'rgba(253, 224, 71, 0.12)'
        : 'rgba(254, 240, 138, 0.08)',
      'rgba(254, 240, 138, 0)'
    );

    // Crisp diagonal sunbeams angling softly across the upper scene (brightest in Summer, frosty pale in Winter)
    const shaftMult = isSummer ? 1.32 : isWinter ? 0.72 : 1.0;
    for (let i = 0; i < DAY_SUN_SHAFTS.length; i++) {
      const s = DAY_SUN_SHAFTS[i];
      const breath = (0.065 + 0.032 * Math.sin(t * 0.65 + s.phase)) * shaftMult;
      drawLightShaft(
        ctx,
        s.topX,
        0,
        s.topX + s.wTop,
        0,
        s.topX + s.shift + s.wBot,
        s.botY,
        s.topX + s.shift,
        s.botY,
        isWinter
          ? `rgba(224, 242, 254, ${(breath * 1.35).toFixed(3)})`
          : `rgba(255, 251, 224, ${(breath * 1.45).toFixed(3)})`,
        isWinter
          ? `rgba(186, 230, 253, ${(breath * 0.62).toFixed(3)})`
          : `rgba(254, 240, 138, ${(breath * 0.72).toFixed(3)})`,
        isWinter ? 'rgba(186, 230, 253, 0)' : 'rgba(254, 240, 138, 0)'
      );
    }

    // Twinkling cloud rim sparkles synchronized to base cloud drift (zero allocation)
    const c1x = (((timeMs * 0.008) % 760) - 60) * 2;
    const c2x = (((timeMs * 0.005 + 340) % 760) - 60) * 2;
    for (let i = 0; i < 5; i++) {
      const cx =
        i === 0 ? c1x - 24 : i === 1 ? c1x + 12 : i === 2 ? c1x + 56 : i === 3 ? c2x - 16 : c2x + 22;
      if (cx < -10 || cx > HIRES_W + 10) continue;
      const cy = i === 0 ? 74 : i === 1 ? 70 : i === 2 ? 80 : i === 3 ? 138 : 136;
      const ph = i === 0 ? 0.4 : i === 1 ? 2.1 : i === 2 ? 3.8 : i === 3 ? 1.3 : 4.5;
      const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + ph), 2);
      if (tw > 0.25) {
        drawPixelSparkle(ctx, cx, cy, 3 + tw * 3, isWinter ? '#bae6fd' : '#fef9c3', '#ffffff', tw * 0.82);
      }
    }

    // Floating golden pollen & sunlit dust motes (ZERO summer pollen or dandelion fluff in Winter!)
    if (!isWinter) {
      for (let i = 0; i < 36; i++) {
        const h1 = hash2d(i, 101);
        const h2 = hash2d(i, 102);
        const speed = 10 + h1 * 15;
        const mx = ((h1 * HIRES_W + t * speed) % (HIRES_W + 40)) - 20;
        const my = 65 + h2 * 510 + Math.sin(t * (0.9 + h1) + i * 1.7) * 14;
        const shimmer = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (2.1 + h2 * 1.2) + i * 2.3));
        const sz = i % 3 === 0 ? 2 : 1;
        const col = season === 'autumn' ? (i % 2 === 0 ? '#fde68a' : '#fdba74') : DAY_DUST_COLS[i % DAY_DUST_COLS.length];
        pRect(ctx, mx, my, sz, sz, col, 0.22 + shimmer * 0.46);
        if (i % 6 === 0 && shimmer > 0.84) {
          drawPixelSparkle(ctx, mx, my, 2, '#fef08a', '#ffffff', (shimmer - 0.84) * 4.2);
        }
      }

      // Crisp floating daytime dandelion fluff (Spring & Summer only)
      if (season === 'spring' || season === 'summer') {
        for (let i = 0; i < 14; i++) {
          const h1 = hash2d(i, 121);
          const h2 = hash2d(i, 122);
          const dx = ((h1 * HIRES_W + t * (16 + h2 * 18)) % (HIRES_W + 48)) - 24;
          const dy = 115 + h2 * 430 + Math.sin(t * (1.25 + h1 * 0.65) + i * 2.4) * 20;
          const sway = Math.round(Math.sin(t * 2.2 + i * 1.8));
          const a = 0.58 + 0.28 * (0.5 + 0.5 * Math.sin(t * 1.9 + i * 1.5));
          pRect(ctx, dx - 2 + sway, dy - 3, 5, 1, '#ffffff', a);
          pRect(ctx, dx - 1 + sway, dy - 4, 3, 1, '#f8fafc', a * 0.9);
          pRect(ctx, dx - 3 + sway, dy - 2, 1, 1, '#ffffff', a * 0.65);
          pRect(ctx, dx + 3 + sway, dy - 2, 1, 1, '#ffffff', a * 0.65);
          pRect(ctx, dx, dy - 2, 1, 3, '#e2e8f0', a * 0.85);
          pRect(ctx, dx, dy + 1, 1, 2, '#a16207', a * 0.92);
        }
      }
    }

    // Yard & Farm: warm morning diagonal light shafts + distant V-flapping sky birds
    if (zone === 'yard' || zone === 'farm') {
      if (!isWinter) {
        renderYardFarmLightShafts(ctx, zone, skyMode, t);
      }
      renderDistantSkyBirds(ctx, zone, skyMode, t);
    }

    ctx.globalAlpha = 1;
    return;
  }

  if (skyMode === 'sunset') {
    // Warm amber / rose horizon atmospheric glow
    const horizG = ctx.createLinearGradient(0, 180, 0, 460);
    horizG.addColorStop(0, 'rgba(244, 114, 182, 0)');
    horizG.addColorStop(0.42, 'rgba(251, 113, 133, 0.13)');
    horizG.addColorStop(0.72, 'rgba(251, 146, 60, 0.21)');
    horizG.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = horizG;
    ctx.fillRect(0, 180, HIRES_W, 280);

    // Setting sun warm core halo (base 518, 130 -> HiRes 1036, 260)
    drawRadialGlow(
      ctx,
      1036,
      260,
      260,
      'rgba(254, 240, 138, 0.28)',
      'rgba(251, 146, 60, 0.14)',
      'rgba(244, 63, 94, 0)'
    );

    // Long golden sunset rays fanning across the sky
    for (let i = 0; i < SUNSET_RAYS.length; i++) {
      const r = SUNSET_RAYS[i];
      const a0 = Math.PI + r.ang - r.spread * 0.5;
      const a1 = Math.PI + r.ang + r.spread * 0.5;
      const breath = 0.075 + 0.03 * Math.sin(t * 0.7 + r.ph);
      drawLightShaft(
        ctx,
        1036 + Math.cos(a0) * 32,
        260 + Math.sin(a0) * 32,
        1036 + Math.cos(a1) * 32,
        260 + Math.sin(a1) * 32,
        1036 + Math.cos(a1) * r.len,
        260 + Math.sin(a1) * r.len,
        1036 + Math.cos(a0) * r.len,
        260 + Math.sin(a0) * r.len,
        `rgba(254, 240, 138, ${(breath * 1.4).toFixed(3)})`,
        `rgba(251, 146, 60, ${(breath * 0.75).toFixed(3)})`,
        'rgba(251, 113, 133, 0)'
      );
    }

    // Early evening zenith twinkling stars
    for (let i = 0; i < 18; i++) {
      const sx = hash2d(i, 201) * HIRES_W;
      const sy = 12 + hash2d(i, 202) * 135;
      const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.9));
      pRect(ctx, sx, sy, 2, 2, '#fef9c3', tw * 0.65);
    }

    // Drifting warm dusk embers / sunset motes
    for (let i = 0; i < 24; i++) {
      const h1 = hash2d(i, 211);
      const h2 = hash2d(i, 212);
      const ex = ((h1 * HIRES_W - t * (14 + h2 * 18)) % (HIRES_W + 40) + (HIRES_W + 40)) % (HIRES_W + 40) - 20;
      const ey = 140 + h2 * 490 + Math.sin(t * 1.3 + i * 2.1) * 16;
      const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 3.1 + i * 1.4));
      const col = i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#fb923c' : '#fda4af';
      pRect(ctx, ex, ey, 2, 2, col, 0.35 + pulse * 0.55);
      if (i % 4 === 0 && pulse > 0.75) {
        pRect(ctx, ex - 1, ey, 4, 1, '#fef08a', 0.38);
      }
    }

    // Soft early dusk fireflies along the meadow (Spring & Summer only — ZERO fireflies in Winter!)
    if (season === 'spring' || season === 'summer') {
      const ffCount = season === 'summer' ? 11 : 7;
      for (let i = 0; i < ffCount; i++) {
        const fx = 90 + (i % 7) * 175 + Math.sin(t * 0.8 + i * 1.7) * 38;
        const fy = 455 + Math.cos(t * 1.05 + i * 2.3) * 44;
        const p = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.9);
        drawFirefly(ctx, fx, fy, p * (season === 'summer' ? 0.92 : 0.75), '#fef9c3', '251, 191, 36');
      }

      // Extra warm golden pollen & meadow firefly motes in yard, farm & station
      if (zone === 'yard' || zone === 'farm' || zone === 'station') {
        renderSunsetMeadowMotes(ctx, zone, t);
      }
    }

    // Yard & Farm: soft golden-hour diagonal light shafts + distant sunset bird silhouettes
    if (zone === 'yard' || zone === 'farm') {
      renderYardFarmLightShafts(ctx, zone, skyMode, t);
      renderDistantSkyBirds(ctx, zone, skyMode, t);
    }

    ctx.globalAlpha = 1;
    return;
  }

  // ---------------- NIGHT SKY ----------------
  // Soft silver moonlight halo around crescent moon (base 524, 41 -> HiRes 1048, 82)
  drawRadialGlow(
    ctx,
    1048,
    82,
    170,
    'rgba(224, 242, 254, 0.22)',
    'rgba(147, 197, 253, 0.08)',
    'rgba(147, 197, 253, 0)'
  );

  // Shimmering multi-band Pixel Aurora Borealis ribbons in hotspring & pond
  if (zone === 'hotspring' || zone === 'pond') {
    renderPixelAurora(ctx, zone, t);
  }

  // Delicate upper-sky constellations (crisp starlight lines + bright star nodes)
  ctx.save();
  ctx.lineWidth = 1;
  for (let c = 0; c < NIGHT_CONSTELLATIONS.length; c++) {
    const pts = NIGHT_CONSTELLATIONS[c];
    const linePulse = 0.1 + 0.06 * Math.sin(t * 0.9 + c * 2.1);
    ctx.strokeStyle = `rgba(186, 230, 253, ${linePulse.toFixed(3)})`;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i];
      if (i === 0) ctx.moveTo(px + 0.5, py + 0.5);
      else ctx.lineTo(px + 0.5, py + 0.5);
    }
    ctx.stroke();

    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i];
      const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.3 + c * 3 + i * 1.4));
      drawPixelSparkle(ctx, px, py, 2 + tw * 2.5, '#bae6fd', '#ffffff', tw * 0.9);
    }
  }
  ctx.restore();

  // Deep field twinkling 1px/2px pixel stars
  for (let i = 0; i < 64; i++) {
    const sx = Math.floor(hash2d(i, 301) * HIRES_W);
    const sy = Math.floor(8 + hash2d(i, 302) * 248);
    const tw = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(t * (1.8 + hash2d(i, 303) * 2.4) + i * 1.9));
    const col = i % 5 === 0 ? '#fef08a' : i % 3 === 0 ? '#bae6fd' : '#ffffff';
    pRect(ctx, sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1, col, tw * 0.88);
  }

  // Periodic deterministic shooting stars (every 5.5s, visible for 0.85s) with sparkle trails
  const meteorPeriod = 5.5;
  const meteorIdx = Math.floor(t / meteorPeriod);
  const meteorElapsed = t % meteorPeriod;
  const meteorLocal = meteorElapsed / 0.85;
  if (meteorLocal >= 0 && meteorLocal <= 1) {
    renderShootingStar(ctx, meteorIdx, meteorLocal, t, 1.0);
  }
  // Occasional twin companion shooting star every 3rd cycle
  if (meteorIdx % 3 === 1) {
    const twinLocal = (meteorElapsed - 0.24) / 0.72;
    if (twinLocal >= 0 && twinLocal <= 1) {
      renderShootingStar(ctx, meteorIdx + 97, twinLocal, t, 0.72);
    }
  }

  // Crisp diagonal silver pixel rain streaks & splash rings (suppress rain & fireflies in Winter snow!)
  if (season !== 'winter') {
    const rainCount = season === 'autumn' ? 28 : 58;
    for (let i = 0; i < rainCount; i++) {
      const h1 = hash2d(i, 351);
      const h2 = hash2d(i, 352);
      const speed = 340 + h1 * 170;
      const rx = ((h1 * HIRES_W - t * speed * 0.28) % (HIRES_W + 60) + (HIRES_W + 60)) % (HIRES_W + 60) - 30;
      const ry = (h2 * HIRES_H + t * speed) % (HIRES_H + 40) - 20;
      const len = 6 + (i % 4) * 2;
      const a = 0.22 + (i % 3) * 0.1;
      const col = i % 3 === 0 ? '#e0f2fe' : '#93c5fd';
      ctx.globalAlpha = a;
      ctx.fillStyle = col;
      for (let seg = 0; seg < len; seg++) {
        ctx.fillRect(Math.round(rx - seg * 0.45), Math.round(ry + seg * 2), 1, 2);
      }
    }

    // Tiny crisp pixel rain splash rings on the ground & road
    const splashCount = season === 'autumn' ? 10 : 18;
    for (let i = 0; i < splashCount; i++) {
      const cycle = (t * (1.5 + hash2d(i, 371) * 0.9) + hash2d(i, 372) * 5) % 1;
      const seed = Math.floor(t * (1.5 + hash2d(i, 371) * 0.9) + hash2d(i, 372) * 5);
      const sx = 30 + hash2d(i + seed * 7, 373) * (HIRES_W - 60);
      const sy = 445 + hash2d(i + seed * 11, 374) * 250;
      const radX = 2 + cycle * 9;
      const radY = 1 + cycle * 3;
      const alpha = (1 - cycle) * 0.55;
      drawPixelEllipseRing(ctx, sx, sy, radX, radY, '#bae6fd', alpha);
      if (cycle < 0.45) {
        const hop = Math.sin((cycle / 0.45) * Math.PI) * 5;
        pRect(ctx, sx - 3 - cycle * 5, sy - hop, 1, 1, '#e0f2fe', alpha * 1.2);
        pRect(ctx, sx + 3 + cycle * 5, sy - hop, 1, 1, '#e0f2fe', alpha * 1.2);
      }
    }

    // Glowing warm fireflies bobbing lazily over the grass (Spring & Summer — richest in Summer!)
    if (season === 'spring' || season === 'summer') {
      const ffCount = season === 'summer' ? 24 : 14;
      for (let i = 0; i < ffCount; i++) {
        const h1 = hash2d(i, 391);
        const h2 = hash2d(i, 392);
        const baseX = 45 + h1 * (HIRES_W - 90);
        const baseY = 415 + h2 * 255;
        const fx = baseX + Math.sin(t * (0.65 + h1 * 0.5) + i * 2.1) * 34;
        const fy = baseY + Math.cos(t * (0.85 + h2 * 0.6) + i * 1.7) * 22;
        const pulse = 0.5 + 0.5 * Math.sin(t * (2.1 + h1 * 1.6) + i * 2.7);
        drawFirefly(
          ctx,
          fx,
          fy,
          pulse,
          '#fef9c3',
          i % 3 === 0 ? '190, 242, 100' : '253, 224, 71'
        );
      }
    }
  }

  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// ZONE-SPECIFIC LIVING MICRO-ECOLOGY (1280x720)
// ---------------------------------------------------------------------------

interface KoiDef {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  speed: number;
  phase: number;
  scale: number;
  baseCol: string;
  spotCol: string;
  accentCol: string | null;
  finCol: string;
}

const KOI_LIST: KoiDef[] = [
  // Kohaku (Orange-White)
  {
    cx: 295,
    cy: 468,
    rx: 135,
    ry: 32,
    speed: 0.42,
    phase: 0.2,
    scale: 1.05,
    baseCol: '#f8fafc',
    spotCol: '#f97316',
    accentCol: '#ef4444',
    finCol: '#fed7aa',
  },
  // Yamabuki Ogon (Luminous Gold)
  {
    cx: 505,
    cy: 454,
    rx: 145,
    ry: 28,
    speed: -0.36,
    phase: 2.1,
    scale: 1.0,
    baseCol: '#facc15',
    spotCol: '#fef08a',
    accentCol: '#eab308',
    finCol: '#fef9c3',
  },
  // Taisho Sanke (Calico White-Red-Black)
  {
    cx: 410,
    cy: 536,
    rx: 165,
    ry: 30,
    speed: 0.33,
    phase: 4.0,
    scale: 1.1,
    baseCol: '#f1f5f9',
    spotCol: '#ef4444',
    accentCol: '#1e293b',
    finCol: '#e2e8f0',
  },
  // Deep Tangerine Kohaku
  {
    cx: 655,
    cy: 556,
    rx: 110,
    ry: 18,
    speed: -0.45,
    phase: 1.1,
    scale: 0.92,
    baseCol: '#fb923c',
    spotCol: '#fffbeb',
    accentCol: '#ea580c',
    finCol: '#ffedd5',
  },
  // Nimble Small Gold-Orange Koi near left lily pad
  {
    cx: 230,
    cy: 548,
    rx: 96,
    ry: 24,
    speed: 0.5,
    phase: 3.2,
    scale: 0.85,
    baseCol: '#fef3c7',
    spotCol: '#f59e0b',
    accentCol: '#ef4444',
    finCol: '#fde68a',
  },
];

function drawPixelKoi(
  ctx: CanvasRenderingContext2D,
  koi: KoiDef,
  t: number,
  skyMode: HiResSkyMode
): void {
  const a = t * koi.speed + koi.phase;
  const x = koi.cx + Math.cos(a) * koi.rx;
  const y = koi.cy + Math.sin(a * 2) * koi.ry * 0.55 + Math.sin(a) * koi.ry * 0.45;
  const vx = -Math.sin(a) * koi.rx * koi.speed;
  const vy =
    (Math.cos(a * 2) * 2 * koi.ry * 0.55 + Math.cos(a) * koi.ry * 0.45) * koi.speed;
  const angle = Math.atan2(vy, vx);
  const wag = Math.sin(t * 7.5 + koi.phase * 3) * 2.4;
  const sc = koi.scale;

  // Keep cleanly inside pond water bounds x: 90..860, y: 400..590
  const clampedX = Math.max(106, Math.min(842, x));
  const clampedY = Math.max(418, Math.min(576, y));

  ctx.save();
  ctx.translate(Math.round(clampedX), Math.round(clampedY));
  ctx.rotate(angle);
  ctx.scale(sc, sc);

  const depthAlpha = skyMode === 'night' ? 0.78 : 0.9;

  // Soft underwater shadow beneath koi
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#082f49';
  ctx.fillRect(-13, 3, 22, 6);
  ctx.fillRect(-20, 4 + Math.round(wag * 0.4), 7, 4);

  // Pectoral side fins (translucent fluttering)
  const finFlutter = Math.round(Math.sin(t * 5.2 + koi.phase) * 1.2);
  ctx.globalAlpha = depthAlpha * 0.72;
  ctx.fillStyle = koi.finCol;
  ctx.fillRect(0, -6 - finFlutter, 5, 3);
  ctx.fillRect(0, 4 + finFlutter, 5, 3);

  // Wagging 2-segment crisp pixel tail
  const wag1 = Math.round(wag * 0.55);
  const wag2 = Math.round(wag);
  ctx.globalAlpha = depthAlpha * 0.85;
  ctx.fillStyle = koi.finCol;
  ctx.fillRect(-15, -2 + wag1, 5, 5);
  ctx.fillRect(-20, -4 + wag2, 5, 3);
  ctx.fillRect(-20, 2 + wag2, 5, 3);
  ctx.fillRect(-22, -5 + wag2, 2, 2);
  ctx.fillRect(-22, 4 + wag2, 2, 2);

  // Tapered koi body
  ctx.globalAlpha = depthAlpha;
  ctx.fillStyle = koi.baseCol;
  ctx.fillRect(-10, -3, 18, 7);
  ctx.fillRect(-6, -4, 14, 9);
  ctx.fillRect(8, -3, 5, 7);
  ctx.fillRect(13, -2, 2, 5);

  // Koi dorsal markings (Kohaku / Yamabuki / Sanke)
  ctx.fillStyle = koi.spotCol;
  ctx.fillRect(-5, -3, 6, 5);
  ctx.fillRect(4, -2, 6, 5);
  ctx.fillRect(-10, -2, 4, 3);
  if (koi.accentCol) {
    ctx.fillStyle = koi.accentCol;
    ctx.fillRect(-2, -1, 3, 3);
    ctx.fillRect(6, -3, 3, 2);
  }

  // Tiny crisp eyes near nose
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(10, -3, 2, 1);
  ctx.fillRect(10, 3, 2, 1);

  // Water surface refraction highlight over dorsal spine
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = skyMode === 'sunset' ? '#fef08a' : '#bae6fd';
  ctx.fillRect(-4, -2, 12, 2);

  ctx.restore();
}

function drawDragonfly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facingRight: boolean,
  bodyCol: string,
  tailCol: string,
  wingCol: string,
  t: number,
  phase: number,
  showShadow = false
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const flapWave = Math.sin(t * 48 + phase);
  const wingUp = flapWave > 0;
  const dir = facingRight ? 1 : -1;

  // Faint skimming shadow over pond water directly beneath low-flying dragonfly
  if (showShadow) {
    pRect(ctx, rx - 6, ry + 11, 12, 2, '#082f49', 0.22);
    pRect(ctx, rx - 3, ry + 10, 6, 1, '#082f49', 0.14);
  }

  // Crisp double-winged (distinct forewing + hindwing pairs) translucent pixel wings
  ctx.fillStyle = wingCol;
  if (wingUp) {
    // Raised forewing pair (longer, angled forward-up)
    ctx.globalAlpha = 0.64;
    ctx.fillRect(facingRight ? rx - 2 : rx - 5, ry - 7, 7, 2);
    ctx.fillRect(facingRight ? rx - 1 : rx - 6, ry - 9, 6, 2);
    // Raised hindwing pair (staggered slightly aft)
    ctx.globalAlpha = 0.48;
    ctx.fillRect(facingRight ? rx - 6 : rx, ry - 6, 6, 2);
    ctx.fillRect(facingRight ? rx - 5 : rx + 1, ry - 8, 5, 2);
    // Iridescent specular wing-edge glints
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(facingRight ? rx : rx - 4, ry - 9, 3, 1);
    ctx.fillRect(facingRight ? rx - 4 : rx + 1, ry - 7, 2, 1);
  } else {
    // Outstretched horizontal/downstroke double-wing blur silhouette
    ctx.globalAlpha = 0.6;
    ctx.fillRect(facingRight ? rx - 2 : rx - 6, ry - 3, 8, 2);
    ctx.globalAlpha = 0.46;
    ctx.fillRect(facingRight ? rx - 7 : rx - 1, ry - 2, 7, 2);
    ctx.fillRect(facingRight ? rx - 5 : rx, ry + 2, 6, 2);
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(facingRight ? rx - 1 : rx - 4, ry - 3, 4, 1);
  }

  // Segmented iridescent elongated abdomen + thorax + twin compound eyes
  ctx.globalAlpha = 0.96;
  if (facingRight) {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(rx - 10, ry, 10, 2);
    // Segmented tail highlights
    ctx.fillStyle = tailCol;
    ctx.fillRect(rx - 9, ry, 2, 1);
    ctx.fillRect(rx - 5, ry, 2, 1);
    ctx.fillRect(rx - 2, ry, 2, 1);
    // Thorax + glossy head & compound eyes
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(rx, ry - 1, 3, 3);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(rx + 2, ry - 1, 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rx + 2, ry - 1, 1, 1);
  } else {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(rx, ry, 10, 2);
    ctx.fillStyle = tailCol;
    ctx.fillRect(rx + 7, ry, 2, 1);
    ctx.fillRect(rx + 3, ry, 2, 1);
    ctx.fillRect(rx, ry, 2, 1);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(rx - 3, ry - 1, 3, 3);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(rx - 4, ry - 1, 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rx - 3, ry - 1, 1, 1);
  }
}

/**
 * Soft shimmering Bayer-dithered water surface reflections of shoreline trees
 * (left weeping willow fronds & northern bank conifers) strictly inside pond water.
 */
function renderPondTreeReflections(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number,
  season: TownSeason
): void {
  const willowDark =
    season === 'autumn'
      ? skyMode === 'night' ? '#451212' : '#7f1d1d'
      : season === 'winter'
      ? skyMode === 'night' ? '#1e3552' : '#537396'
      : season === 'summer'
      ? skyMode === 'night' ? '#08291d' : '#0f4c29'
      : skyMode === 'night' ? '#0c2c26' : skyMode === 'sunset' ? '#1e4234' : '#14533c';
  const willowMid =
    season === 'autumn'
      ? skyMode === 'night' ? '#7c2d12' : '#c2410c'
      : season === 'winter'
      ? skyMode === 'night' ? '#44668c' : '#94b8db'
      : season === 'summer'
      ? skyMode === 'night' ? '#114d36' : '#15803d'
      : skyMode === 'night' ? '#164e44' : skyMode === 'sunset' ? '#366948' : '#267850';
  const willowLit =
    season === 'autumn'
      ? skyMode === 'night' ? '#b45309' : '#f59e0b'
      : season === 'winter'
      ? skyMode === 'night' ? '#93c5fd' : '#e6f1fa'
      : season === 'spring'
      ? skyMode === 'night' ? '#a84878' : '#f9a8d4'
      : skyMode === 'night' ? '#247566' : skyMode === 'sunset' ? '#659456' : '#4ade80';
  const baseA = skyMode === 'night' ? 0.2 : skyMode === 'sunset' ? 0.23 : 0.25;

  // 1. Left-shoreline weeping willow crown & drooping frond reflection (x: 106..226, y: 416..482)
  for (let row = 0; row < 16; row++) {
    const wy = 416 + row * 4;
    const depth = row / 15;
    const span = Math.round(92 - depth * 46 + Math.sin(row * 0.9) * 8);
    const waveX = Math.sin(t * 2.1 + row * 0.65) * (3 + depth * 4);
    const bayerRow = HIRES_BAYER4[row & 3];
    const startX = 108;
    const endX = Math.min(228, startX + span);

    for (let wx = startX; wx < endX; wx += 4) {
      // Skip left lily pad footprint
      if (wx > 176 && wx < 236 && wy > 484) continue;
      const dx = Math.round(wx + waveX);
      if (dx < 104 || dx > 232) continue;
      const edgeFade = 1 - (wx - startX) / Math.max(1, span);
      const density = (1 - depth * 0.65) * (0.38 + 0.62 * edgeFade);
      const thresh = (bayerRow[(wx >> 2) & 3] + 1) / 17;
      if (density < thresh * 0.68) continue;
      const col = (wx + row * 3) % 7 === 0 ? willowLit : edgeFade > 0.45 ? willowMid : willowDark;
      pRect(ctx, dx, wy, 4, 2, col, baseA * density);
    }
  }

  // 2. Northern bank distant pine & reed silhouettes shimmering softly along far waterline
  for (let i = 0; i < POND_NORTH_TREE_REFLECTIONS.length; i++) {
    const tr = POND_NORTH_TREE_REFLECTIONS[i];
    const rows = Math.floor(tr.depth / 4);
    for (let r = 0; r < rows; r++) {
      const frac = r / Math.max(1, rows - 1);
      const wy = 412 + r * 4;
      const halfW = Math.max(6, Math.round(tr.halfW * (1 - frac * 0.72)));
      const shear = Math.sin(t * 1.9 + r * 0.8 + tr.seed * 1.3) * (2.5 + frac * 4);
      const bayerRow = HIRES_BAYER4[r & 3];
      const x0 = Math.floor((tr.cx - halfW) / 4) * 4;
      const x1 = Math.ceil((tr.cx + halfW) / 4) * 4;
      for (let wx = x0; wx <= x1; wx += 4) {
        if (wx < 110 || wx > 930) continue;
        const norm = Math.abs(wx - tr.cx) / halfW;
        const density = (1 - norm * norm) * (1 - frac * 0.68);
        const thresh = (bayerRow[(wx >> 2) & 3] + 1) / 17;
        if (density < thresh * 0.72) continue;
        pRect(
          ctx,
          wx + shear,
          wy,
          4,
          2,
          norm < 0.35 ? willowDark : willowMid,
          baseA * 0.82 * density
        );
      }
    }
  }
}

/**
 * Shimmering animated golden/aqua water caustic ribbons weaving organically across the pond.
 */
function renderPondCausticRibbons(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number
): void {
  const isSunset = skyMode === 'sunset';
  const isNight = skyMode === 'night';
  const ribbonAqua = isSunset ? '#fde68a' : isNight ? '#38bdf8' : '#67e8f9';
  const ribbonGold = isSunset ? '#fb923c' : isNight ? '#bae6fd' : '#fef08a';
  const crestHi = isSunset ? '#fef9c3' : '#ecfeff';
  const baseA = isSunset ? 0.34 : isNight ? 0.28 : 0.32;

  for (let i = 0; i < POND_CAUSTIC_RIBBONS.length; i++) {
    const r = POND_CAUSTIC_RIBBONS[i];
    for (let wx = r.xStart; wx < r.xEnd; wx += 8) {
      const wave1 = Math.sin(wx * r.freq + t * r.speed + r.phase);
      const wave2 = Math.cos(wx * (r.freq * 1.65) - t * (r.speed * 0.72) + r.phase * 1.4);
      const wy = Math.round(r.baseY + wave1 * r.amp + wave2 * 2.5);

      // Keep strictly clear of wooden pier & lily pads
      if (wx > 676 && wx < 984 && wy > 480 && wy < 552) continue;
      if (wx > 176 && wx < 238 && wy > 484 && wy < 524) continue;
      if (wx > 776 && wx < 834 && wy > 516 && wy < 556) continue;

      const shimmer = 0.5 + 0.5 * Math.sin(wx * 0.031 - t * 2.2 + i * 1.7);
      if (shimmer < 0.34) continue;

      const segW = shimmer > 0.72 ? 8 : 5;
      const col = (wx + i * 13) % 24 < 12 ? ribbonAqua : ribbonGold;
      pRect(ctx, wx, wy, segW, 1, col, baseA * shimmer);
      if (shimmer > 0.78) {
        pRect(ctx, wx + 2, wy - 1, 3, 1, crestHi, baseA * 1.25 * shimmer);
      }
    }
  }
}

/**
 * Delicate brook/waterfall entry spray mist droplets & foam rings at the upper-left mossy bank (158, 408).
 */
function renderPondWaterfallMist(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number
): void {
  const entryX = 158;
  const entryY = 408;
  const mistCol = skyMode === 'sunset' ? '#ffedd5' : skyMode === 'night' ? '#bae6fd' : '#ecfeff';
  const dropCol = skyMode === 'sunset' ? '#fef3c7' : '#ffffff';
  const mistScale = skyMode === 'night' ? 0.76 : 1.0;

  // Animated sparkling water-entry cascade trickle over north mossy stones
  const trickleShift = Math.floor(t * 14) % 6;
  pRect(ctx, entryX - 5, 391, 10, 17, '#38bdf8', 0.42 * mistScale);
  pRect(ctx, entryX - 3, 392, 6, 15, '#bae6fd', 0.54 * mistScale);
  for (let sy = 392 + (trickleShift % 4); sy < 407; sy += 5) {
    pRect(ctx, entryX - 2 + (sy % 2), sy, 3, 2, dropCol, 0.75 * mistScale);
  }

  // Concentric frothy impact ripples right where the stream meets the pond
  for (let k = 0; k < 2; k++) {
    const p = (t * 0.85 + k * 0.5) % 1;
    drawPixelEllipseRing(
      ctx,
      entryX,
      entryY + 3,
      6 + p * 22,
      2 + p * 7,
      mistCol,
      (1 - p) * 0.58 * mistScale
    );
  }

  // Soft low-lying translucent spray mist puffs drifting away from the inlet
  for (let m = 0; m < 4; m++) {
    const prog = (t * 0.28 + m * 0.25) % 1;
    const mx = entryX + Math.sin(prog * 5 + m * 2.1) * 14 + prog * 18;
    const my = entryY + 1 - prog * 18;
    const mw = 12 + Math.sin(prog * Math.PI) * 16;
    const mh = 4 + Math.sin(prog * Math.PI) * 4;
    const a = Math.sin(prog * Math.PI) * 0.24 * mistScale;
    pRect(ctx, mx - mw * 0.5, my, mw, mh, mistCol, a);
    pRect(ctx, mx - mw * 0.3, my - 1, mw * 0.6, 2, dropCol, a * 0.85);
  }

  // 16 delicate rising waterfall spray mist droplets arcing up and glistening
  for (let i = 0; i < POND_WATERFALL_DROPLETS.length; i++) {
    const d = POND_WATERFALL_DROPLETS[i];
    const prog = (t * d.speed + d.phase) % 1;
    const arc = Math.sin(prog * Math.PI);
    const dx = entryX + d.spreadX * prog + Math.sin(t * 2.4 + i) * 3;
    const dy = entryY + 2 - arc * d.riseH;
    const a = arc * 0.74 * mistScale;
    const sz = i % 4 === 0 ? 2 : 1;
    pRect(ctx, dx, dy, sz, sz, i % 3 === 0 ? dropCol : '#a5f3fc', a);
    if (i % 5 === 0 && arc > 0.82) {
      drawPixelSparkle(ctx, dx, dy, 2, '#a5f3fc', '#ffffff', (arc - 0.82) * 4.2 * mistScale);
    }
  }
}

/**
 * Crisp Bayer-dithered shimmering sunlight / golden-sunset / moonlight reflection ribbons
 * rippling horizontally across the pond water surface (strictly bounded inside pond water).
 */
function renderPondReflectionRibbons(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number
): void {
  const isSunset = skyMode === 'sunset';
  const isNight = skyMode === 'night';
  const primaryCol = isSunset ? '#fef08a' : isNight ? '#e0f2fe' : '#ffffff';
  const midCol = isSunset ? '#fb923c' : isNight ? '#93c5fd' : '#bae6fd';
  const accentCol = isSunset ? '#fda4af' : isNight ? '#bae6fd' : '#e0f2fe';
  const ribbonCenterBase = isSunset ? 590 : isNight ? 575 : 540;
  const maxAlpha = isSunset ? 0.44 : isNight ? 0.36 : 0.32;

  // Scan horizontal pixel-dithered water bands strictly inside inner pond water (y: 416..584)
  for (let row = 0; row < 28; row++) {
    const wy = 418 + row * 6;
    const depthFrac = row / 27; // 0 near far bank -> 1 near foreground bank
    const halfSpan = 88 + depthFrac * 155;
    const centerShift =
      Math.sin(t * 1.45 + row * 0.58) * (10 + depthFrac * 12) +
      Math.cos(t * 2.35 - row * 0.42) * 5;
    const bandCx = ribbonCenterBase + centerShift;
    const startX = Math.max(108, Math.floor((bandCx - halfSpan) / 4) * 4);
    const endX = Math.min(942, Math.ceil((bandCx + halfSpan) / 4) * 4);
    const bayerRow = HIRES_BAYER4[row & 3];

    for (let wx = startX; wx <= endX; wx += 4) {
      // Skip wooden pier footprint (x: 680..984, y: 482..552)
      if (wx > 678 && wx < 984 && wy > 480 && wy < 552) continue;
      // Skip lily pads & lotus blooms (left 180..232, 488..520; right 780..828, 520..552)
      if (wx > 178 && wx < 234 && wy > 486 && wy < 522) continue;
      if (wx > 778 && wx < 830 && wy > 518 && wy < 554) continue;

      const distNorm = Math.abs(wx - bandCx) / halfSpan;
      if (distNorm >= 1) continue;
      const env = (1 - distNorm * distNorm) * (0.45 + 0.55 * (1 - depthFrac * 0.38));
      const waveRipple =
        0.5 +
        0.5 *
          Math.sin(wx * 0.042 + t * (2.6 + (row % 3) * 0.45) + row * 1.15) *
          Math.cos(wx * 0.019 - t * 1.55 + row * 0.7);
      const intensity = env * (0.38 + 0.62 * waveRipple);
      const ditherThresh = (bayerRow[(wx >> 2) & 3] + 1) / 17;
      if (intensity < ditherThresh * 0.68) continue;

      const col =
        distNorm < 0.28 && waveRipple > 0.62
          ? primaryCol
          : distNorm < 0.64
          ? midCol
          : accentCol;
      const a = maxAlpha * intensity;
      pRect(ctx, wx, wy, 4, 2, col, a);
      if (distNorm < 0.22 && waveRipple > 0.82) {
        pRect(ctx, wx + 1, wy, 2, 1, '#ffffff', a * 1.15);
      }
    }
  }
}

/**
 * Tiny skating pixel water striders + periodic surfacing koi concentric ripple rings.
 */
function renderPondWaterStridersAndSurfacing(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number,
  season: TownSeason
): void {
  const rippleCol =
    skyMode === 'sunset' ? '#fde68a' : skyMode === 'night' ? '#bae6fd' : '#e0f2fe';
  const striderCol = skyMode === 'night' ? '#334155' : '#1e293b';

  // 1. Subtle periodic surfacing koi rings synchronized with KOI_LIST positions
  for (let i = 0; i < KOI_LIST.length; i++) {
    const koi = KOI_LIST[i];
    const period = 4.6 + i * 0.75;
    const localTime = (t + i * 1.65) % period;
    // Surfacing ring lasts 1.45s each cycle
    if (localTime < 1.45) {
      const prog = localTime / 1.45;
      // Anchor at the exact moment the koi broke the surface (time t - localTime)
      const surfT = t - localTime;
      const a = surfT * koi.speed + koi.phase;
      const sx = Math.max(
        118,
        Math.min(668, koi.cx + Math.cos(a) * koi.rx)
      );
      const sy = Math.max(
        424,
        Math.min(572, koi.cy + Math.sin(a * 2) * koi.ry * 0.55 + Math.sin(a) * koi.ry * 0.45)
      );
      // Skip if near pier
      if (!(sx > 674 && sy > 480 && sy < 552)) {
        const fade = (1 - prog) * (1 - prog);
        drawPixelEllipseRing(ctx, sx, sy, 4 + prog * 26, 1.5 + prog * 9, rippleCol, fade * 0.62);
        if (prog > 0.18) {
          const p2 = (prog - 0.18) / 0.82;
          drawPixelEllipseRing(
            ctx,
            sx,
            sy,
            3 + p2 * 18,
            1 + p2 * 6,
            '#ffffff',
            (1 - p2) * 0.36
          );
        }
        // Tiny glistening water droplet bead right at break moment
        if (prog < 0.28) {
          const hop = Math.sin((prog / 0.28) * Math.PI) * 5;
          pRect(ctx, sx, sy - hop, 2, 2, '#ffffff', (1 - prog / 0.28) * 0.85);
        }
      }
    }
  }

  // 2. Four nimble tiny pixel water striders darting across the calm pond surface (ZERO insects in Winter!)
  if (season === 'winter') return;
  for (let i = 0; i < POND_WATER_STRIDERS.length; i++) {
    const ws = POND_WATER_STRIDERS[i];
    // Dart-and-glide phase modulation (quick scoot, then brief coast)
    const raw = t * ws.speed + ws.phase;
    const dart = raw + Math.sin(raw * 3) * 0.24;
    const x = ws.homeX + Math.cos(dart) * ws.rx;
    const y = ws.homeY + Math.sin(dart * 2) * ws.ry;

    // Emit crisp micro concentric ripple ring at each scoot impulse
    const scootProg = ((Math.abs(t * ws.speed * 1.5) + ws.phase) % 1);
    const scootFade = (1 - scootProg) * 0.42;
    drawPixelEllipseRing(ctx, x, y + 1, 3 + scootProg * 14, 1 + scootProg * 4.5, rippleCol, scootFade);

    // Crisp 5px water strider silhouette + delicate surface dimple shadow
    const rx = Math.round(x);
    const ry = Math.round(y);
    pRect(ctx, rx - 3, ry + 1, 7, 1, 'rgba(8, 47, 73, 0.28)', 1);
    pRect(ctx, rx - 2, ry, 5, 1, striderCol, 0.85);
    pRect(ctx, rx - 4, ry - 1, 2, 1, striderCol, 0.55);
    pRect(ctx, rx + 3, ry - 1, 2, 1, striderCol, 0.55);
    pRect(ctx, rx - 3, ry + 1, 1, 1, rippleCol, 0.55);
    pRect(ctx, rx + 3, ry + 1, 1, 1, rippleCol, 0.55);
  }
}

function renderPondEcology(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number,
  season: TownSeason
): void {
  // 0. Soft shimmering Bayer-dithered surface reflections of shoreline willow & north bank trees
  renderPondTreeReflections(ctx, skyMode, t, season);

  // 1. Five animated Koi fish gracefully swimming inside pond water (x: 90..860, y: 400..590)
  for (let i = 0; i < KOI_LIST.length; i++) {
    drawPixelKoi(ctx, KOI_LIST[i], t, skyMode);
  }

  // 1b. Crisp pixel-dithered shimmering sunlight / golden-sunset / moonlight reflection ribbons
  renderPondReflectionRibbons(ctx, skyMode, t);

  // 1c. Shimmering animated golden/aqua water caustic ribbons weaving across the pond
  renderPondCausticRibbons(ctx, skyMode, t);

  // 1d. Delicate waterfall / brook entry spray mist droplets & foam ripples at upper-left bank
  renderPondWaterfallMist(ctx, skyMode, t);

  // 1e. Animated rotating wooden waterwheel on left/far bank (cx=128, cy=388) with splashing pixel droplets
  {
    const wx = 128;
    const wy = 388;
    const wheelR = 26;
    const rot = t * 1.15;
    const wheelDark = '#3b2110';
    const wheelMid = '#784624';
    const wheelHi = '#a86b3e';
    // Sturdy dark timber A-frame support stanchion behind axle
    pRect(ctx, wx - 4, wy, 8, 28, '#2b160a', 0.96);
    pRect(ctx, wx - 2, wy + 2, 4, 24, '#5c341a', 0.96);
    pRect(ctx, wx - 16, wy + 22, 32, 4, '#3b2110', 0.92);
    // 8 rotating wooden spokes & paddle buckets turning smoothly in the brook flow
    for (let s = 0; s < 8; s++) {
      const ang = rot + (s * Math.PI) / 4;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      // Spoke steps from hub to rim
      for (let d = 5; d <= wheelR; d += 5) {
        const sx = wx + cosA * d;
        const sy = wy + sinA * d;
        pRect(ctx, sx - 1, sy - 1, 3, 3, d > wheelR - 6 ? wheelHi : wheelMid, 0.94);
      }
      // Rim arc block & outer paddle blade
      const rx = wx + cosA * (wheelR - 2);
      const ry = wy + sinA * (wheelR - 2);
      pRect(ctx, rx - 3, ry - 3, 6, 6, wheelDark, 0.92);
      pRect(ctx, rx - 2, ry - 2, 4, 4, wheelMid, 0.95);
      // Outer scoop paddle
      const px = wx + cosA * (wheelR + 3);
      const py = wy + sinA * (wheelR + 3);
      pRect(ctx, px - 3, py - 2, 6, 4, wheelHi, 0.96);
      pRect(ctx, px - 2, py - 2, 4, 1, '#d6a36b', 0.9);
      // Sparkling water droplets dripping from rising paddles (left/top arc)
      if (sinA < 0.25 && cosA < 0.65) {
        const dropProg = (t * 2.2 + s * 0.37) % 1;
        const dx = px + (s % 2 === 0 ? -1 : 1) * dropProg * 4;
        const dy = py + 3 + dropProg * 22;
        if (dy < 418) {
          pRect(ctx, dx, dy, 2, 2, '#e0f2fe', (1 - dropProg) * 0.85);
        }
      }
    }
    // Iron-bound central wooden hub
    pRect(ctx, wx - 5, wy - 5, 10, 10, '#1e293b', 0.98);
    pRect(ctx, wx - 3, wy - 3, 6, 6, '#94a3b8', 0.98);
    pRect(ctx, wx - 1, wy - 1, 2, 2, '#f8fafc', 0.95);
    // Frothy splash spray & bright arcing droplets at waterwheel base (y ~ 412)
    const splashCol = skyMode === 'sunset' ? '#fef3c7' : '#ecfeff';
    for (let d = 0; d < 8; d++) {
      const sp = (t * 1.45 + d * 0.125) % 1;
      const arc = Math.sin(sp * Math.PI);
      const sx = wx + 8 + (d - 3.5) * (3 + sp * 6);
      const sy = 414 - arc * (10 + (d % 3) * 5);
      pRect(ctx, sx, sy, d % 3 === 0 ? 2 : 1, 2, d % 2 === 0 ? '#ffffff' : splashCol, arc * 0.88);
    }
    const foamW = 24 + Math.sin(t * 5.2) * 5;
    pRect(ctx, wx - foamW * 0.5 + 4, 412, foamW, 3, '#bae6fd', 0.58);
    pRect(ctx, wx - foamW * 0.3 + 4, 411, foamW * 0.6, 2, '#ffffff', 0.72);
  }

  // 2. Concentric expanding water ripple rings + surfacing koi / water strider micro-ecology
  const rippleCol =
    skyMode === 'sunset' ? '#fde68a' : skyMode === 'night' ? '#93c5fd' : '#e0f2fe';
  for (let i = 0; i < POND_RIPPLE_ANCHORS.length; i++) {
    const r = POND_RIPPLE_ANCHORS[i];
    const p1 = ((t + r.offset) % r.period) / r.period;
    const p2 = ((t + r.offset + r.period * 0.45) % r.period) / r.period;
    drawPixelEllipseRing(ctx, r.x, r.y, 6 + p1 * 34, 2 + p1 * 11, rippleCol, (1 - p1) * 0.55);
    drawPixelEllipseRing(ctx, r.x, r.y, 4 + p2 * 24, 1.5 + p2 * 8, '#ffffff', (1 - p2) * 0.35);
  }
  renderPondWaterStridersAndSurfacing(ctx, skyMode, t, season);

  // 3. Shimmering pixel water highlights & caustics
  const glintCol =
    skyMode === 'sunset' ? '#fef08a' : skyMode === 'night' ? '#bae6fd' : '#ffffff';
  for (let i = 0; i < 32; i++) {
    const h1 = hash2d(i, 411);
    const h2 = hash2d(i, 412);
    const wx = 112 + h1 * 810 + Math.sin(t * 1.4 + i) * 14;
    const wy = 418 + h2 * 164;
    // Skip wooden pier footprint (x: 688..984, y: 486..546)
    if (wx > 682 && wx < 984 && wy > 484 && wy < 548) continue;
    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * (2.4 + h1 * 2) + i * 2.1), 3);
    if (tw > 0.25) {
      const w = 4 + Math.round(tw * 12);
      pRect(ctx, wx, wy, w, 1, glintCol, tw * 0.65);
      if (tw > 0.72) {
        drawPixelSparkle(ctx, wx + w * 0.5, wy, 2.5, glintCol, '#ffffff', tw * 0.75);
      }
    }
  }

  // Warm pier lantern halo & shimmering water reflection at sunset / night
  if (skyMode !== 'day') {
    const flick = 0.92 + 0.08 * Math.sin(t * 7.2);
    ctx.globalAlpha = 1;
    drawRadialGlow(
      ctx,
      710,
      410,
      82 * flick,
      'rgba(254, 240, 138, 0.34)',
      'rgba(251, 191, 36, 0.14)',
      'rgba(251, 191, 36, 0)'
    );
    for (let row = 0; row < 8; row++) {
      const rw = 26 - row * 2 + Math.sin(t * 3.5 + row * 1.4) * 6;
      const rx = 710 - rw * 0.5 + Math.sin(t * 2.8 + row) * 4;
      const ry = 550 + row * 5;
      pRect(ctx, rx, ry, rw, 2, '#fde047', (0.42 - row * 0.04) * flick);
    }
  }

  // 4. Skimming dragonflies over pond water (lush in Summer/Spring, fewer in Autumn, ZERO in Winter!)
  if (season !== 'winter') {
    // 4a. Blinking green pixel frogs resting on lily pads (with periodic playful hop & splash ripple!)
    for (let i = 0; i < POND_LILY_FROGS.length; i++) {
      const f = POND_LILY_FROGS[i];
      const cyc = (t + f.phase) % f.period;
      const hopping = cyc < 0.52;
      const hopP = hopping ? cyc / 0.52 : 0;
      const hopArc = hopping ? Math.sin(hopP * Math.PI) * 14 : 0;
      const hopShiftX = hopping ? Math.sin(hopP * Math.PI) * 6 * f.facing : 0;
      const fx = Math.round(f.x + hopShiftX);
      const fy = Math.round(f.y - hopArc);
      const blink = !hopping && ((t * 1.6 + f.phase * 2.1) % 3.6) < 0.18;
      const croak = !hopping && cyc > 2.2 && cyc < 2.95;

      // Tiny ripple ring right after landing from hop
      if (cyc >= 0.52 && cyc < 1.25) {
        const rp = (cyc - 0.52) / 0.73;
        drawPixelEllipseRing(ctx, f.x, f.y + 4, 5 + rp * 18, 2 + rp * 6, rippleCol, (1 - rp) * 0.58);
      }
      // Soft shadow on lily pad
      pRect(ctx, f.x - 5, f.y + 3, 11, 3, '#052e16', hopping ? 0.16 : 0.3);
      // Folded hind legs (stretch out during hop!)
      pRect(ctx, fx - 6, fy + (hopping ? 3 : 1), 3, hopping ? 5 : 3, '#15803d', 0.96);
      pRect(ctx, fx + 4, fy + (hopping ? 3 : 1), 3, hopping ? 5 : 3, '#15803d', 0.96);
      // Plump emerald frog body + lime belly
      pRect(ctx, fx - 5, fy - 2, 11, 6, '#16a34a', 0.98);
      pRect(ctx, fx - 4, fy - 3, 9, 5, '#22c55e', 0.98);
      pRect(ctx, fx - 3, fy + 1, 7, 3, '#bef264', 0.92);
      // Puffy golden-cream croaking vocal sac!
      if (croak) {
        const sacW = 5 + Math.round(Math.sin((cyc - 2.2) * 12) * 1.5);
        pRect(ctx, fx + (f.facing > 0 ? 1 : -sacW), fy, sacW, 4, '#fef08a', 0.92);
      }
      // Raised blinking golden-black frog eyes
      pRect(ctx, fx - 4, fy - 5, 3, 3, '#16a34a', 0.98);
      pRect(ctx, fx + 2, fy - 5, 3, 3, '#16a34a', 0.98);
      if (blink) {
        pRect(ctx, fx - 4, fy - 4, 3, 1, '#052e16', 0.95);
        pRect(ctx, fx + 2, fy - 4, 3, 1, '#052e16', 0.95);
      } else {
        pRect(ctx, fx - 3, fy - 5, 2, 2, '#fef08a', 0.98);
        pRect(ctx, fx + 2, fy - 5, 2, 2, '#fef08a', 0.98);
        pRect(ctx, fx - 3 + (f.facing > 0 ? 1 : 0), fy - 5, 1, 1, '#09090b', 1);
        pRect(ctx, fx + 2 + (f.facing > 0 ? 1 : 0), fy - 5, 1, 1, '#09090b', 1);
      }
    }

    // 4b. Hovering iridescent cyan/gold dragonflies zipping over the water with subtle motion glints
    const dfCount = season === 'autumn' ? 3 : season === 'spring' ? 6 : POND_DRAGONFLIES.length;
    for (let i = 0; i < dfCount; i++) {
      const df = POND_DRAGONFLIES[i];
      // Hover-pause-zip curve using modulated time
      const mt = t * df.spd + Math.sin(t * df.spd * 2.1 + df.ph) * 0.42 + df.ph;
      const dx = df.cx + Math.cos(mt) * df.rx;
      const dy = df.cy + Math.sin(mt * 2) * df.ry;
      const velX = -Math.sin(mt) * df.rx * df.spd;
      // Iridescent cyan/gold shimmer motes trailing when zipping quickly
      if (Math.abs(velX) > 36 && Math.sin(t * 9 + i * 2.1) > 0.35) {
        const trailX = dx - Math.sign(velX) * 11;
        pRect(ctx, trailX, dy, 2, 1, i % 2 === 0 ? '#67e8f9' : '#fef08a', 0.62);
        pRect(ctx, trailX - Math.sign(velX) * 5, dy + 1, 1, 1, '#ffffff', 0.45);
      }
      // Emit delicate skimming touch-ripple whenever a skimming dragonfly swoops near its lowest dip
      if (df.skim && dy > df.cy + df.ry * 0.74) {
        const dipProg = clamp01((dy - (df.cy + df.ry * 0.74)) / (df.ry * 0.26));
        drawPixelEllipseRing(ctx, dx, dy + 11, 4 + dipProg * 12, 1.5 + dipProg * 4, rippleCol, (1 - dipProg * 0.55) * 0.48);
      }
      drawDragonfly(ctx, dx, dy, velX >= 0, df.body, df.tail, df.wing, t, df.ph, df.skim);
    }

    // 4c. Graceful slender willow leaves drifting lazily from left willow canopy across the pond
    const willowCol1 = season === 'autumn' ? '#f59e0b' : season === 'spring' ? '#86efac' : '#4ade80';
    const willowCol2 = season === 'autumn' ? '#fde047' : season === 'spring' ? '#bbf7d0' : '#22c55e';
    const willowVis = skyMode === 'night' ? 0.56 : 0.88;
    for (let i = 0; i < POND_WILLOW_LEAVES.length; i++) {
      const wl = POND_WILLOW_LEAVES[i];
      const prog = (t * (0.14 + (i % 4) * 0.025) + wl.phase) % 1;
      const lx = wl.x0 + prog * 360 + Math.sin(t * 2.2 + wl.phase) * wl.swayAmp;
      const ly = wl.y0 + prog * 240;
      const env = Math.sin(prog * Math.PI);
      if (env <= 0.06) continue;
      const flip = Math.sin(t * 3.4 + wl.phase) >= 0;
      pRect(ctx, lx, ly, flip ? 5 : 4, 1, i % 2 === 0 ? willowCol1 : willowCol2, env * willowVis);
      pRect(ctx, lx + (flip ? 2 : 1), ly + 1, 3, 1, willowCol2, env * willowVis * 0.85);
    }
  } else {
    // Winter: delicate icy crystal glints sparkling along the frosty pond rim
    for (let i = 0; i < 8; i++) {
      const gx = 132 + i * 96 + Math.sin(t * 0.6 + i) * 6;
      const gy = i % 2 === 0 ? 416 : 578;
      const tw = 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.9), 2);
      if (tw > 0.55) {
        drawPixelSparkle(ctx, gx, gy, 2.5, '#bae6fd', '#ffffff', tw * 0.85);
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawButterfly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  wingMain: string,
  wingTrim: string,
  wingDot: string,
  flapPhase: number,
  wingSecondary?: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const flap = Math.sin(flapPhase);
  const open = flap > -0.22;
  const wide = flap > 0.32;
  const hindCol = wingSecondary ?? wingMain;

  ctx.globalAlpha = 0.95;
  if (wide) {
    // Full outstretched twin-wing silhouette (distinct scalloped upper forewings + lower hindwings)
    // Upper forewings
    ctx.fillStyle = wingTrim;
    ctx.fillRect(rx - 7, ry - 5, 6, 5);
    ctx.fillRect(rx + 2, ry - 5, 6, 5);
    ctx.fillStyle = wingMain;
    ctx.fillRect(rx - 6, ry - 4, 5, 3);
    ctx.fillRect(rx + 2, ry - 4, 5, 3);
    // Lower hindwings (slightly narrower, tucked below)
    ctx.fillStyle = wingTrim;
    ctx.fillRect(rx - 5, ry, 4, 4);
    ctx.fillRect(rx + 2, ry, 4, 4);
    ctx.fillStyle = hindCol;
    ctx.fillRect(rx - 4, ry, 3, 3);
    ctx.fillRect(rx + 2, ry, 3, 3);
    // Crisp eyespot / specular dots on forewings & hindwings
    ctx.fillStyle = wingDot;
    ctx.fillRect(rx - 5, ry - 3, 2, 1);
    ctx.fillRect(rx + 4, ry - 3, 2, 1);
    ctx.fillRect(rx - 3, ry + 1, 1, 1);
    ctx.fillRect(rx + 3, ry + 1, 1, 1);
  } else if (open) {
    // Mid-flap angled twin wings
    ctx.fillStyle = wingTrim;
    ctx.fillRect(rx - 5, ry - 6, 4, 5);
    ctx.fillRect(rx + 2, ry - 6, 4, 5);
    ctx.fillRect(rx - 4, ry - 1, 3, 4);
    ctx.fillRect(rx + 2, ry - 1, 3, 4);
    ctx.fillStyle = wingMain;
    ctx.fillRect(rx - 4, ry - 5, 3, 3);
    ctx.fillRect(rx + 2, ry - 5, 3, 3);
    ctx.fillStyle = hindCol;
    ctx.fillRect(rx - 3, ry, 2, 2);
    ctx.fillRect(rx + 2, ry, 2, 2);
    ctx.fillStyle = wingDot;
    ctx.fillRect(rx - 3, ry - 4, 1, 1);
    ctx.fillRect(rx + 3, ry - 4, 1, 1);
  } else {
    // Folded upright twin-wing upstroke
    ctx.fillStyle = wingTrim;
    ctx.fillRect(rx - 2, ry - 7, 5, 6);
    ctx.fillStyle = wingMain;
    ctx.fillRect(rx - 1, ry - 6, 3, 4);
    ctx.fillStyle = wingDot;
    ctx.fillRect(rx, ry - 5, 1, 1);
  }
  // Tiny dark thorax + delicate 1px antennae
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(rx, ry - 3, 1, 6);
  ctx.fillRect(rx - 1, ry - 5, 1, 2);
  ctx.fillRect(rx + 1, ry - 5, 1, 2);
}

function renderFarmEcology(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number,
  season: TownSeason
): void {
  // 1. Seasonal micro-tufts along the path edges (HiRes y=572 and y=640)
  const grassDark =
    season === 'winter'
      ? skyMode === 'night' ? '#4f7096' : '#adc6de'
      : season === 'autumn'
      ? skyMode === 'night' ? '#4a3219' : '#854d0e'
      : season === 'summer'
      ? skyMode === 'night' ? '#0d3624' : '#15803d'
      : skyMode === 'night' ? '#14382a' : skyMode === 'sunset' ? '#36582c' : '#2d7a31';
  const grassBright =
    season === 'winter'
      ? skyMode === 'night' ? '#bfd7f0' : '#ffffff'
      : season === 'autumn'
      ? skyMode === 'night' ? '#92400e' : '#eab308'
      : season === 'summer'
      ? skyMode === 'night' ? '#1c6b48' : '#22c55e'
      : skyMode === 'night' ? '#25614a' : skyMode === 'sunset' ? '#659444' : '#5bc44d';

  for (let i = 0; i < 68; i++) {
    const gx = Math.round(hash2d(i, 451) * (HIRES_W - 12) + 6);
    const topEdge = i % 2 === 0;
    const gy = topEdge ? 571 : 641;
    if (season === 'winter') {
      // Crisp frosty snow puffs & ice glints along the frozen path border (ZERO green grass or pink flowers!)
      pRect(ctx, gx - 1, gy - 3, 6, 3, grassDark, 0.78);
      pRect(ctx, gx, gy - 4, 4, 2, grassBright, 0.88);
      if (i % 9 === 0) {
        drawPixelSparkle(ctx, gx + 1, gy - 4, 2, '#bae6fd', '#ffffff', 0.65);
      }
    } else {
      const sway = Math.round(Math.sin(t * 2.1 + gx * 0.03) * 1.4);
      pRect(ctx, gx, gy - 4, 1, 5, grassDark, 0.9);
      pRect(ctx, gx + sway, gy - 7, 1, 4, grassBright, 0.92);
      pRect(ctx, gx + 2, gy - 3, 1, 4, grassDark, 0.85);
      pRect(ctx, gx + 2 + sway, gy - 6, 1, 3, grassBright, 0.85);
      if (i % 7 === 0) {
        const accentCol =
          season === 'autumn'
            ? i % 14 === 0 ? '#dc2626' : '#f97316'
            : season === 'summer'
            ? i % 14 === 0 ? '#38bdf8' : '#facc15'
            : i % 14 === 0 ? '#fef08a' : '#fbcfe8';
        pRect(ctx, gx + 1 + sway, gy - 8, 2, 2, accentCol, 0.9);
      }
    }
  }

  // 2. Warm sun-motes & pollen (ZERO summer pollen or dandelion fluff in Winter!)
  if (season !== 'winter') {
    const moteCol =
      skyMode === 'night'
        ? '#bae6fd'
        : season === 'autumn' || skyMode === 'sunset'
        ? '#fdba74'
        : '#fef08a';
    for (let i = 0; i < 28; i++) {
      const h1 = hash2d(i, 461);
      const h2 = hash2d(i, 462);
      const prog = (t * (0.13 + h1 * 0.13) + h2) % 1;
      const isWindmillSide = i < 16;
      const mx = isWindmillSide ? 860 + prog * 360 : 350 + prog * 590;
      const my = (isWindmillSide ? 165 : 330) + h1 * 215 + Math.sin(t * 1.9 + i * 1.8) * 18;
      const shimmer = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.6 + i * 2.1));
      const alpha = Math.sin(prog * Math.PI) * shimmer * (skyMode === 'night' ? 0.45 : 0.78);
      pRect(ctx, mx, my, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1, moteCol, alpha);
      if (i % 6 === 0 && shimmer > 0.8 && skyMode !== 'night') {
        drawPixelSparkle(ctx, mx, my, 2, '#fde047', '#ffffff', alpha * 0.95);
      }
    }

    // 3. Drifting sunlit dandelion fluff (Spring & Summer only)
    if (season === 'spring' || season === 'summer') {
      for (let i = 0; i < 16; i++) {
        const h1 = hash2d(i, 471);
        const h2 = hash2d(i, 472);
        const sx = ((h1 * HIRES_W + t * (18 + h2 * 18)) % (HIRES_W + 48)) - 24;
        const sy = 218 + h2 * 345 + Math.sin(t * (1.35 + h1 * 0.5) + i * 2.4) * 22;
        const tilt = Math.round(Math.sin(t * 2.1 + i * 1.7));
        const a = skyMode === 'night' ? 0.46 : 0.82;
        const tuftCol = skyMode === 'sunset' ? '#fff7ed' : '#ffffff';
        pRect(ctx, sx - 2 + tilt, sy - 3, 5, 1, tuftCol, a);
        pRect(ctx, sx - 1 + tilt, sy - 4, 3, 1, '#fefce8', a * 0.92);
        pRect(ctx, sx - 3 + tilt, sy - 2, 1, 1, tuftCol, a * 0.65);
        pRect(ctx, sx + 3 + tilt, sy - 2, 1, 1, tuftCol, a * 0.65);
        pRect(ctx, sx, sy - 2, 1, 3, '#e2e8f0', a * 0.85);
        pRect(ctx, sx, sy + 1, 1, 2, '#92400e', a);
      }
    }
  }

  // 4. Subtle cool mist sparkles & surface glints near the barn water trough (x: 344..388, y: 458..480)
  //    & vintage galvanized watering can rose head (844, 520)
  const troughAlpha = skyMode === 'night' ? 0.65 : 0.9;
  // Rippling water-surface glint line right on the trough water (348..384, y: 461)
  const troughGlintX = 351 + Math.round((0.5 + 0.5 * Math.sin(t * 2.1)) * 18);
  pRect(ctx, troughGlintX, 461, 10, 1, '#e0f2fe', 0.65 * troughAlpha);
  pRect(ctx, 354, 463, 24, 1, '#7dd3fc', 0.35 * troughAlpha);
  // Subtle cool translucent mist halo hugging the trough rim
  drawRadialGlow(
    ctx,
    366,
    458,
    28,
    `rgba(224, 242, 254, ${(0.18 * troughAlpha).toFixed(3)})`,
    `rgba(125, 211, 252, ${(0.07 * troughAlpha).toFixed(3)})`,
    'rgba(125, 211, 252, 0)'
  );
  // 12 softly rising cool aqua mist sparkles above the water trough
  for (let i = 0; i < FARM_TROUGH_MIST_SPEC.length; i++) {
    const m = FARM_TROUGH_MIST_SPEC[i];
    const prog = (t * m.speed + m.phase) % 1;
    const env = Math.sin(prog * Math.PI);
    const mx = 347 + m.ox + Math.sin(prog * 5.2 + i * 1.7) * 4;
    const my = 460 - prog * m.riseH;
    if (m.sparkle && env > 0.52) {
      drawPixelSparkle(ctx, mx, my, 2, '#7dd3fc', '#ffffff', env * 0.78 * troughAlpha);
    } else {
      pRect(ctx, mx, my, i % 2 === 0 ? 2 : 1, 1, i % 2 === 0 ? '#e0f2fe' : '#bae6fd', env * 0.66 * troughAlpha);
    }
  }
  // Tiny fresh dew-sparkle glints at the watering can rose head (844, 520)
  for (let w = 0; w < 3; w++) {
    const prog = (t * 0.52 + w * 0.33) % 1;
    const wx = 838 + w * 4 + Math.sin(t * 2 + w) * 2;
    const wy = 519 - prog * 14;
    pRect(ctx, wx, wy, 1, 2, '#bae6fd', Math.sin(prog * Math.PI) * 0.68 * troughAlpha);
  }

  // 5. Fluttering colorful twin-wing pixel butterflies hovering over crop beds (ZERO butterflies in Winter!)
  if (season !== 'winter') {
    const bfCount = season === 'autumn' ? (skyMode === 'night' ? 0 : 2) : FARM_BUTTERFLIES.length;
    const bfVisibility = skyMode === 'night' ? 0.36 : 1;
    for (let i = 0; i < bfCount; i++) {
      const bf = FARM_BUTTERFLIES[i];
      const phase = t * bf.spd + bf.ph + Math.sin(t * 0.65 + bf.ph) * 0.35;
      const bx = bf.cx + Math.cos(phase) * bf.rx;
      const by = bf.cy + Math.sin(phase * 2) * bf.ry;
      ctx.save();
      ctx.globalAlpha = bfVisibility;
      pRect(ctx, bx - 2, by + 13, 5, 1, '#142614', 0.2 * bfVisibility);
      drawButterfly(ctx, bx, by, bf.m, bf.tr, bf.d, t * 14.5 + bf.ph * 3, bf.m2);
      ctx.restore();
    }
  }

  // 6. Wind-ribbon air trails swirling behind the turning windmill sails (hub at 1020, 272)
  {
    const hubX = 1020;
    const hubY = 272;
    const baseAng = (t * 1000 / 2600) % (Math.PI * 2);
    const trailCol = skyMode === 'sunset' ? '#fef3c7' : skyMode === 'night' ? '#bae6fd' : '#ffffff';
    const trailBoost = skyMode === 'night' ? 0.48 : 0.72;
    for (let arm = 0; arm < 4; arm++) {
      const tipAng = baseAng + (arm * Math.PI) / 2 + Math.PI * 0.5;
      for (let seg = 1; seg <= 9; seg++) {
        const backAng = tipAng - seg * 0.085;
        const r = 84 + (arm % 2) * 10 - seg * 1.1;
        const tx = hubX + Math.cos(backAng) * r;
        const ty = hubY + Math.sin(backAng) * r;
        const a = (1 - seg / 10) * 0.48 * trailBoost;
        pRect(ctx, tx - 1, ty - 1, seg < 4 ? 3 : 2, 2, trailCol, a);
      }
    }
  }

  // 7. Spinning golden rooster weathervane shimmer atop barn cupola (cx=222, cy=165)
  {
    const vx = 222;
    const vy = 165;
    const windYaw = Math.sin(t * 0.85) * 1.15 + Math.sin(t * 2.1) * 0.22;
    const scaleX = Math.cos(windYaw);
    const dir = scaleX >= 0 ? 1 : -1;
    const absS = Math.max(0.28, Math.abs(scaleX));
    // Rotating directional compass crossbar arms
    const barW = Math.round(12 * absS);
    pRect(ctx, vx - barW, vy + 8, barW * 2, 2, '#facc15', 0.92);
    pRect(ctx, vx - barW - 1, vy + 6, 2, 3, '#fef08a', 0.95);
    pRect(ctx, vx + barW - 1, vy + 6, 2, 3, '#fef08a', 0.95);
    // Turning golden rooster silhouette (foreshortened cleanly by wind yaw)
    const bodyW = Math.max(4, Math.round(10 * absS));
    pRect(ctx, vx - Math.round(bodyW * 0.5), vy - 1, bodyW, 5, '#eab308', 0.96);
    pRect(ctx, vx - Math.round(bodyW * 0.4), vy - 1, Math.max(2, bodyW - 2), 3, '#fde047', 0.98);
    // Rooster head + red comb facing wind direction
    const headX = vx + Math.round(dir * (bodyW * 0.5 + 1));
    pRect(ctx, headX - 2, vy - 3, 4, 4, '#facc15', 0.98);
    pRect(ctx, headX + (dir > 0 ? 2 : -3), vy - 2, 2, 1, '#fef9c3', 0.98);
    pRect(ctx, headX - 1, vy - 4, 2, 1, '#ef4444', 0.96);
    // Curved golden tail plume opposite head
    const tailX = vx - Math.round(dir * (bodyW * 0.5 + 2));
    pRect(ctx, tailX - 2, vy - 5, 4, 5, '#facc15', 0.95);
    if (Math.sin(t * 3.8) > 0.55) {
      drawPixelSparkle(ctx, vx, vy - 2, 3, '#fde047', '#ffffff', 0.85);
    }
  }

  // 8. Fluttering red/amber fabric pennants on farm fence posts
  for (let i = 0; i < FARM_FENCE_PENNANTS.length; i++) {
    const p = FARM_FENCE_PENNANTS[i];
    // Slender timber pennant stake mounted on fence post
    pRect(ctx, p.x, p.y - 26, 2, 28, '#5c341a', 0.96);
    pRect(ctx, p.x, p.y - 27, 2, 2, '#facc15', 0.96);
    const wave1 = Math.sin(t * 5.6 + p.phase);
    const wave2 = Math.sin(t * 8.4 + p.phase + 1.1);
    const dy1 = Math.round(wave1 * 1.4);
    const dy2 = Math.round(wave1 * 2.2 + wave2 * 1.0);
    const dy3 = Math.round(wave1 * 2.8 + wave2 * 1.6);
    const flagA = skyMode === 'night' ? 0.8 : 0.96;
    pRect(ctx, p.x + 2, p.y - 25, 6, 8, p.col, flagA);
    pRect(ctx, p.x + 8, p.y - 24 + dy1, 6, 6, p.col, flagA);
    pRect(ctx, p.x + 14, p.y - 23 + dy2, 5, 4, p.col, flagA * 0.94);
    pRect(ctx, p.x + 19, p.y - 22 + dy3, 4, 2, p.trim, flagA * 0.9);
    // Crisp gold stripe trim
    pRect(ctx, p.x + 2, p.y - 22, 6, 1, p.trim, flagA * 0.85);
    pRect(ctx, p.x + 8, p.y - 21 + dy1, 5, 1, p.trim, flagA * 0.8);
  }

  // 9. Animated pecking & hopping fluffy yellow chicks near the red barn!
  for (let i = 0; i < FARM_CHICKS.length; i++) {
    const ch = FARM_CHICKS[i];
    const walkWave = Math.sin(t * ch.spd + ch.phase);
    const dir = Math.cos(t * ch.spd + ch.phase) >= 0 ? 1 : -1;
    const cyc = (t * 0.7 + ch.phase) % 4.2;
    const hopping = cyc < 0.4;
    const pecking = cyc > 2.0 && cyc < 2.65;
    const hopY = hopping ? -Math.sin((cyc / 0.4) * Math.PI) * 7 : 0;
    const cx = Math.round(ch.baseX + walkWave * ch.range);
    const cy = Math.round(ch.baseY + hopY);

    // Tiny ground shadow
    pRect(ctx, cx - 3, ch.baseY + 4, 7, 2, 'rgba(20, 14, 8, 0.25)', 1);
    // Tiny orange feet
    pRect(ctx, cx - 1, cy + 2, 1, 3, '#ea580c', 0.96);
    pRect(ctx, cx + 1, cy + 2, 1, 3, '#ea580c', 0.96);
    // Plump fluffy chick body
    pRect(ctx, cx - 3, cy - 2, 7, 5, '#facc15', 0.98);
    pRect(ctx, cx - 2, cy - 3, 5, 4, '#fef08a', 0.98);
    pRect(ctx, cx - 2, cy + 1, 5, 2, '#eab308', 0.92);
    // Wing tuft
    pRect(ctx, cx - dir * 1, cy - 1, 2, 2, '#fde047', 0.95);
    // Head (dips down when pecking!)
    const hy = pecking ? cy - 1 : cy - 5;
    const hx = cx + dir * (pecking ? 3 : 2);
    pRect(ctx, hx - 2, hy, 4, 4, '#fde047', 0.98);
    pRect(ctx, hx - 1, hy, 2, 1, '#fef9c3', 0.95);
    // Tiny eye & orange beak
    pRect(ctx, hx + (dir > 0 ? 1 : -1), hy + 1, 1, 1, '#1c1917', 1);
    pRect(ctx, hx + (dir > 0 ? 2 : -3), hy + 2, 2, 1, '#f97316', 1);
  }

  // 10. Drifting golden wheat pollen & tumbling hay wisps across the farm breeze
  if (season !== 'winter') {
    const hayVis = skyMode === 'night' ? 0.45 : 0.84;
    for (let i = 0; i < FARM_HAY_WISPS.length; i++) {
      const h = FARM_HAY_WISPS[i];
      const hx = ((h.x0 + t * h.speedX) % (HIRES_W + 40)) - 20;
      const hy = h.y0 + Math.sin(t * 2.1 + h.phase) * h.swayAmp;
      const tilt = Math.sin(t * 3.8 + h.phase) >= 0;
      pRect(ctx, hx, hy, tilt ? 5 : 4, 1, i % 2 === 0 ? '#facc15' : '#eab308', hayVis);
      pRect(ctx, hx + (tilt ? 3 : 0), hy + 1, 2, 1, '#fef08a', hayVis * 0.85);
    }
  }
  ctx.globalAlpha = 1;
}

function drawGardenSparrow(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  t: number,
  phase: number
): void {
  // Periodic hop & occasional peck cycle
  const cycle = (t * 0.55 + phase) % 4;
  const dir = Math.sin(t * 0.22 + phase) >= 0 ? 1 : -1;
  let hopX = Math.sin(t * 0.22 + phase) * 34;
  let hopY = 0;
  let pecking = false;
  if (cycle < 0.45) {
    hopY = -Math.sin((cycle / 0.45) * Math.PI) * 9;
    hopX += dir * (cycle / 0.45) * 6;
  } else if (cycle > 2.2 && cycle < 2.65) {
    pecking = true;
  }

  const rx = Math.round(baseX + hopX);
  const ry = Math.round(baseY + hopY);

  // Ground shadow
  pRect(ctx, rx - 4, Math.round(baseY) + 5, 9, 2, 'rgba(0,0,0,0.22)', 1);

  ctx.globalAlpha = 1;
  // Legs
  pRect(ctx, rx - 1, ry + 3, 1, 3, '#78350f');
  pRect(ctx, rx + 2, ry + 3, 1, 3, '#78350f');
  // Tail
  pRect(ctx, dir > 0 ? rx - 6 : rx + 4, ry - 1, 3, 2, '#573620');
  // Plump sparrow body
  pRect(ctx, rx - 3, ry - 2, 7, 5, '#8c5a35');
  pRect(ctx, rx - 2, ry + 1, 5, 2, '#f5e6d3');
  pRect(ctx, rx - 2, ry - 2, 5, 2, '#6b4226');
  // Head (tilts down when pecking)
  const hy = pecking ? ry - 1 : ry - 5;
  const hx = rx + (pecking ? 3 : 2) * dir;
  pRect(ctx, hx - 2, hy, 5, 4, '#8c5a35');
  pRect(ctx, hx - 1, hy, 3, 1, '#573620');
  // Eye & tiny golden beak
  pRect(ctx, hx + (dir > 0 ? 1 : -1), hy + 1, 1, 1, '#09090b');
  pRect(ctx, hx + (dir > 0 ? 3 : -3), hy + 2, 2, 1, '#facc15');
}

function renderYardEcology(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number,
  season: TownSeason
): void {
  // 1. Lazily curling multi-puff cottage chimney smoke rising from chimney top (extra cozy in Winter!)
  const smokeShade =
    skyMode === 'night' ? '#94a3b8' : skyMode === 'sunset' ? '#fdba74' : '#cbd5e1';
  const smokeBase =
    skyMode === 'night' ? '#cbd5e1' : skyMode === 'sunset' ? '#fed7aa' : '#f1f5f9';
  const smokeHi =
    skyMode === 'night' ? '#e2e8f0' : skyMode === 'sunset' ? '#fff7ed' : '#ffffff';
  const smokeCount = season === 'winter' ? 18 : 14;
  const smokeBoost = season === 'winter' ? 1.28 : 1.0;
  for (let i = 0; i < smokeCount; i++) {
    const prog = (t * 0.19 + i / smokeCount) % 1;
    const curl = Math.sin(prog * 6.8 + i * 1.35) * (7 + prog * 17);
    const sx = 764 + prog * 116 + curl;
    const sy = 156 - prog * (season === 'winter' ? 164 : 148);
    const sz = (season === 'winter' ? 11 : 9) + prog * 26;
    const env = Math.sin(prog * Math.PI);
    const alpha = Math.min(0.62, env * (skyMode === 'night' ? 0.34 : 0.46) * smokeBoost);
    pRect(ctx, sx - sz * 0.48, sy - sz * 0.18, sz * 0.96, sz * 0.56, smokeShade, alpha * 0.72);
    pRect(ctx, sx - sz * 0.52, sy - sz * 0.38, sz, sz * 0.64, smokeBase, alpha);
    pRect(ctx, sx + sz * 0.24, sy - sz * 0.28, sz * 0.52, sz * 0.46, smokeBase, alpha * 0.8);
    pRect(ctx, sx - sz * 0.36, sy - sz * 0.54, sz * 0.68, sz * 0.36, smokeHi, alpha * 0.88);
  }

  // 2. Soft warm porch lantern halo (always subtly lit, richly glowing + Bayer cone at sunset/night)
  const porchFlick = 0.94 + 0.06 * Math.sin(t * 4.9);
  const porchK = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.78 : 0.28;
  drawRadialGlow(
    ctx,
    695,
    372,
    (skyMode === 'day' ? 46 : 88) * porchFlick,
    `rgba(254, 240, 138, ${(0.36 * porchK * porchFlick).toFixed(3)})`,
    `rgba(251, 146, 60, ${(0.14 * porchK * porchFlick).toFixed(3)})`,
    'rgba(251, 146, 60, 0)'
  );
  // Tiny warm lantern glass sparkle pulse
  const lanternTw = 0.45 + 0.55 * Math.sin(t * 6.2);
  drawPixelSparkle(ctx, 695, 372, 2.5, '#fef08a', '#ffffff', 0.42 * porchK * lanternTw);

  // Warm golden window-light pools & porch lantern cascade onto garden grass at sunset & night
  if (skyMode !== 'day') {
    const k = skyMode === 'night' ? 1.0 : 0.68;
    const flick = 0.94 + 0.06 * Math.sin(t * 4.5);

    // Left & Right window light shafts + grass glow pools
    for (let wi = 0; wi < YARD_WINDOW_XS.length; wi++) {
      const wx = YARD_WINDOW_XS[wi];
      drawLightShaft(
        ctx,
        wx - 36,
        420,
        wx + 36,
        420,
        wx + 66,
        558,
        wx - 66,
        558,
        `rgba(254, 240, 138, ${(0.22 * k * flick).toFixed(3)})`,
        `rgba(251, 191, 36, ${(0.1 * k * flick).toFixed(3)})`,
        'rgba(251, 191, 36, 0)'
      );
      drawRadialGlow(
        ctx,
        wx,
        526,
        68,
        `rgba(253, 224, 71, ${(0.2 * k * flick).toFixed(3)})`,
        `rgba(251, 146, 60, ${(0.08 * k * flick).toFixed(3)})`,
        'rgba(251, 146, 60, 0)'
      );
    }

    // Attic window warm halo
    drawRadialGlow(
      ctx,
      640,
      224,
      54,
      `rgba(254, 240, 138, ${(0.26 * k).toFixed(3)})`,
      `rgba(251, 191, 36, ${(0.1 * k).toFixed(3)})`,
      'rgba(251, 191, 36, 0)'
    );

    // Porch lantern Bayer-dithered warm light cone cascading over oak door step + orbiting lantern moths
    drawBayerLightShaft(ctx, 686, 382, 704, 382, 738, 508, 652, 508, '#fef08a', 0.16 * k * porchFlick, 4);
    for (let m = 0; m < 2; m++) {
      const mx = 695 + Math.sin(t * (3.6 + m * 1.1) + m * 2.5) * (14 + m * 5);
      const my = 376 + Math.cos(t * (4.4 + m * 0.9) + m * 1.7) * 8;
      pRect(ctx, mx, my, 2, 1, '#fef9c3', 0.8 * k);
    }
  }

  // 3 & 4. 4-Season Garden Foliage Drift (Spring Sakura Petals / Summer Emerald Leaves / Autumn Maple & Ginkgo / ZERO in Winter!)
  if (season === 'spring' || season === 'summer') {
    const leafVis = skyMode === 'night' ? 0.5 : 0.88;
    for (let i = 0; i < 14; i++) {
      const h1 = hash2d(i, 495);
      const h2 = hash2d(i, 496);
      const speedX = 18 + h1 * 18;
      const speedY = 12 + h2 * 13;
      const lx =
        (((h1 * HIRES_W - t * speedX) % (HIRES_W + 70)) + (HIRES_W + 70)) % (HIRES_W + 70) - 35;
      const ly = ((h2 * 470 + t * speedY) % 520) + 120;
      const sway = Math.sin(t * (1.8 + h1 * 0.6) + i * 2.1) * 12;
      const tilt = Math.sin(t * (2.6 + h2) + i * 1.7) >= 0;
      const col = season === 'summer' ? (i % 2 === 0 ? '#16a34a' : '#22c55e') : YARD_SUNLIT_LEAF_COLS[i % YARD_SUNLIT_LEAF_COLS.length];
      const rx = Math.round(lx + sway);
      const ry = Math.round(ly);
      pRect(ctx, rx, ry, tilt ? 5 : 4, 2, col, leafVis);
      pRect(ctx, rx + (tilt ? 1 : 0), ry + 2, 3, 1, col, leafVis * 0.9);
      pRect(ctx, rx + 1, ry, 2, 1, skyMode === 'sunset' ? '#fef08a' : '#dcfce7', leafVis);
    }

    // Drifting pink blossom petals ONLY in Spring (ZERO falling sakura petals in Summer!)
    if (season === 'spring') {
      for (let i = 0; i < 20; i++) {
        const h1 = hash2d(i, 491);
        const h2 = hash2d(i, 492);
        const speedX = 24 + h1 * 24;
        const speedY = 14 + h2 * 14;
        const px =
          (((h1 * HIRES_W - t * speedX) % (HIRES_W + 60)) + (HIRES_W + 60)) % (HIRES_W + 60) - 30;
        const py = ((h2 * 520 + t * speedY) % 580) + 80;
        const sway = Math.sin(t * 2.2 + i * 1.9) * 10;
        drawBlossomPetal(
          ctx,
          px + sway,
          py,
          t * 3.2 + i,
          i % 2 === 0 ? '#f9a8d4' : '#fbcfe8',
          '#fff1f2',
          skyMode === 'night' ? 0.52 : 0.86
        );
      }
    }
  } else if (season === 'autumn') {
    // Replace spring pink petals & green leaves with rich tumbling crimson maple & golden ginkgo leaves!
    const leafVis = skyMode === 'night' ? 0.62 : 0.92;
    for (let i = 0; i < 24; i++) {
      const h1 = hash2d(i, 493);
      const h2 = hash2d(i, 494);
      const speedX = 22 + h1 * 22;
      const speedY = 15 + h2 * 14;
      const lx =
        (((h1 * HIRES_W - t * speedX) % (HIRES_W + 70)) + (HIRES_W + 70)) % (HIRES_W + 70) - 35;
      const ly = ((h2 * 520 + t * speedY) % 580) + 80;
      const sway = Math.sin(t * 1.9 + i * 1.8) * 14;
      const col = AUTUMN_LEAF_COLS[i % AUTUMN_LEAF_COLS.length];
      drawAutumnLeaf(ctx, lx + sway, ly, t * 2.8 + i * 1.3, col, i % 3 === 1, leafVis);
    }
  }

  // 5. Blinking golden fireflies nestled around picket fences & bushes at sunset/night (Spring & Summer — ZERO in Winter!)
  if (skyMode !== 'day' && (season === 'spring' || season === 'summer')) {
    const ffScale = (skyMode === 'night' ? 1.0 : 0.78) * (season === 'summer' ? 1.15 : 0.85);
    for (let i = 0; i < YARD_FIREFLIES.length; i++) {
      const f = YARD_FIREFLIES[i];
      const fx = f.x + Math.sin(t * f.spd + f.ph) * f.rx;
      const fy = f.y + Math.cos(t * (f.spd * 1.25) + f.ph * 1.4) * f.ry;
      const wave = 0.5 + 0.5 * Math.sin(t * f.blink + f.ph);
      const blink = wave * wave * wave;
      if (blink > 0.08) {
        drawFirefly(
          ctx,
          fx,
          fy,
          Math.min(1, blink * ffScale),
          '#fef9c3',
          i % 3 === 0 ? '250, 204, 21' : '253, 224, 71'
        );
        if (blink > 0.68) {
          drawPixelSparkle(ctx, fx, fy, 3, '#fde047', '#ffffff', (blink - 0.68) * 3.0 * ffScale);
        }
      } else {
        pRect(ctx, fx, fy, 1, 1, '#fde047', 0.22 * ffScale);
      }
    }
  }

  // 6. Two tiny hopping garden sparrows & seasonal butterflies (ZERO butterflies in Winter/Autumn!)
  drawGardenSparrow(ctx, 325, 514, t, 0.3);
  drawGardenSparrow(ctx, 930, 526, t, 2.1);

  if (skyMode !== 'night' && (season === 'spring' || season === 'summer')) {
    const bx1 = 446 + Math.cos(t * 1.05) * 44;
    const by1 = 436 + Math.sin(t * 2.1) * 18;
    drawButterfly(ctx, bx1, by1, '#fde047', '#a16207', '#ffffff', t * 14, '#fef08a');
    const bx2 = 842 + Math.cos(t * -0.9 + 1.8) * 48;
    const by2 = 446 + Math.sin(t * 1.8 + 1.8) * 20;
    drawButterfly(ctx, bx2, by2, season === 'summer' ? '#38bdf8' : '#f9a8d4', season === 'summer' ? '#0c4a6e' : '#9d174d', '#ffffff', t * 13 + 2, season === 'summer' ? '#bae6fd' : '#fbcfe8');
  }

  // 7. Swaying sakura glass wind chimes (樱花风铃) hanging cleanly under cabin eaves (x=468 & x=810, y=306)
  for (let i = 0; i < YARD_WIND_CHIMES.length; i++) {
    const wc = YARD_WIND_CHIMES[i];
    const sway = Math.sin(t * 2.15 + wc.phase) * 4.5 + Math.sin(t * 4.3 + wc.phase) * 1.2;
    const bx = Math.round(wc.x + sway * 0.45);
    const by = wc.y + 8;
    // Hanging silk cord from eaves
    pRect(ctx, wc.x, wc.y, 1, 9, '#fef3c7', 0.9);
    // Translucent sakura-tinted glass bell dome
    pRect(ctx, bx - 4, by, 9, 7, '#fbcfe8', 0.78);
    pRect(ctx, bx - 3, by - 1, 7, 8, '#f9a8d4', 0.72);
    pRect(ctx, bx - 2, by, 2, 4, '#ffffff', 0.85); // glass highlight
    pRect(ctx, bx - 4, by + 6, 9, 1, wc.accent, 0.9); // rim
    // Golden clapper bead & cord
    pRect(ctx, Math.round(wc.x + sway * 0.75), by + 7, 2, 3, '#facc15', 0.95);
    // Gently fluttering sakura tanzaku paper strip
    const tx = Math.round(wc.x + sway);
    const tx2 = Math.round(wc.x + sway * 1.35);
    pRect(ctx, tx - 2, by + 11, 5, 9, wc.stripCol, 0.94);
    pRect(ctx, tx2 - 2, by + 19, 5, 8, wc.stripCol, 0.9);
    pRect(ctx, tx - 1, by + 13, 3, 2, wc.accent, 0.82); // tiny blossom emblem on strip
    // Tiny chime sparkle when breeze peaks
    if (Math.abs(sway) > 4.2) {
      drawPixelSparkle(ctx, bx + 5, by + 3, 2, '#fef08a', '#ffffff', 0.78);
    }
  }

  // 8. Cute hopping pixel squirrel on the left wooden fence (x=284..402, y=420)
  {
    const sqCyc = (t * 0.34) % 4.0;
    const movingRight = sqCyc < 2.0;
    const segT = movingRight ? sqCyc / 2.0 : (sqCyc - 2.0) / 2.0;
    // Pause at ends to nibble acorn, hop smoothly across fence rail in between
    const travel = clamp01((segT - 0.18) / 0.64);
    const sqX = Math.round(movingRight ? 292 + travel * 102 : 394 - travel * 102);
    const hopping = travel > 0.01 && travel < 0.99;
    const hopY = hopping ? -Math.abs(Math.sin(travel * Math.PI * 5)) * 7 : 0;
    const sqY = Math.round(418 + hopY);
    const dir = movingRight ? 1 : -1;
    const tailWag = Math.round(Math.sin(t * 7.5) * 1.4);

    // Big fluffy curled russet squirrel tail!
    pRect(ctx, sqX - dir * 7, sqY - 8 + tailWag, 5, 9, '#9a3412', 0.98);
    pRect(ctx, sqX - dir * 6, sqY - 9 + tailWag, 4, 7, '#ea580c', 0.98);
    pRect(ctx, sqX - dir * 5, sqY - 8 + tailWag, 2, 4, '#fed7aa', 0.9);
    // Body & cream tummy
    pRect(ctx, sqX - 3, sqY - 3, 7, 5, '#c2410c', 0.98);
    pRect(ctx, sqX - 2, sqY - 1, 5, 3, '#ffedd5', 0.94);
    // Head & tiny perky ears
    const hx = sqX + dir * 3;
    pRect(ctx, hx - 2, sqY - 7, 5, 5, '#ea580c', 0.98);
    pRect(ctx, hx - 2, sqY - 9, 2, 2, '#9a3412', 0.98);
    pRect(ctx, hx + 1, sqY - 9, 2, 2, '#9a3412', 0.98);
    // Bright dark eye + nose
    pRect(ctx, hx + (dir > 0 ? 1 : -1), sqY - 6, 1, 1, '#09090b', 1);
    if (!hopping) {
      // Holding a tiny pixel acorn while nibbling!
      pRect(ctx, hx + dir * 3, sqY - 3, 2, 3, '#78350f', 0.96);
      pRect(ctx, hx + dir * 3, sqY - 4, 2, 1, '#451a03', 0.96);
    }
  }

  // 9. Perched chirping pixel bluebirds on the right wooden fence (x=864..1000, y=420)
  for (let i = 0; i < YARD_BLUEBIRDS.length; i++) {
    const bb = YARD_BLUEBIRDS[i];
    const cyc = (t * 0.8 + bb.phase) % 4.5;
    const chirping = cyc < 0.75;
    const bounce = chirping ? -Math.round(Math.abs(Math.sin(t * 14 + bb.phase)) * 2) : 0;
    const bx = bb.x;
    const by = bb.y + bounce;
    const d = bb.facing;

    // Tiny legs gripping fence top rail
    pRect(ctx, bx - 1, bb.y + 1, 1, 2, '#451a03', 0.95);
    pRect(ctx, bx + 1, bb.y + 1, 1, 2, '#451a03', 0.95);
    // Tail feathers
    pRect(ctx, bx - d * 5, by - 2, 4, 2, '#0369a1', 0.96);
    // Round sky-blue bird body + warm cream/peach breast
    pRect(ctx, bx - 3, by - 4, 7, 5, '#0284c7', 0.98);
    pRect(ctx, bx - 2, by - 5, 5, 3, '#38bdf8', 0.98);
    pRect(ctx, bx + (d > 0 ? 0 : -2), by - 2, 3, 3, '#fed7aa', 0.96);
    // Head, eye & chirping golden beak
    const hx = bx + d * 2;
    pRect(ctx, hx - 2, by - 8, 5, 4, '#38bdf8', 0.98);
    pRect(ctx, hx + (d > 0 ? 1 : -1), by - 7, 1, 1, '#0f172a', 1);
    pRect(ctx, hx + (d > 0 ? 3 : -3), by - 6, 2, chirping ? 2 : 1, '#facc15', 1);
    // Tiny musical chirp note floating above when chirping!
    if (chirping) {
      const np = cyc / 0.75;
      const nx = hx + d * (6 + np * 8);
      const ny = by - 12 - np * 10;
      const na = Math.sin(np * Math.PI) * 0.92;
      pRect(ctx, nx, ny, 2, 2, '#fef08a', na);
      pRect(ctx, nx + 1, ny - 4, 1, 4, '#fef08a', na);
      pRect(ctx, nx + 2, ny - 4, 2, 1, '#fef08a', na);
    }
  }

  // 10. Spinning colorful pinwheel planted in the yard grass (x=236, y=496)
  {
    const px = 236;
    const py = 468;
    const pwAng = t * 3.6 + Math.sin(t * 0.9) * 0.8;
    // Wooden stem in grass
    pRect(ctx, px - 1, py, 2, 28, '#784826', 0.96);
    pRect(ctx, px - 3, py + 26, 6, 3, '#166534', 0.7);
    const bladeCols = ['#ef4444', '#facc15', '#38bdf8', '#34d399'] as const;
    for (let b = 0; b < 4; b++) {
      const a = pwAng + (b * Math.PI) / 2;
      const bx1 = px + Math.cos(a) * 11;
      const by1 = py + Math.sin(a) * 11;
      const bx2 = px + Math.cos(a + 0.58) * 12;
      const by2 = py + Math.sin(a + 0.58) * 12;
      ctx.fillStyle = bladeCols[b];
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(Math.round(bx1), Math.round(by1));
      ctx.lineTo(Math.round(bx2), Math.round(by2));
      ctx.closePath();
      ctx.fill();
    }
    pRect(ctx, px - 2, py - 2, 4, 4, '#ffffff', 0.98);
    pRect(ctx, px - 1, py - 1, 2, 2, '#f59e0b', 0.98);
  }

  // 11. Drifting dandelion fluff & golden sunlit pollen motes across the yard meadow (non-winter)
  if (season !== 'winter') {
    const fluffA = skyMode === 'night' ? 0.42 : 0.82;
    for (let i = 0; i < YARD_DANDELION_FLUFF.length; i++) {
      const d = YARD_DANDELION_FLUFF[i];
      const dx = ((d.x0 + t * d.speedX) % (HIRES_W + 40)) - 20;
      const dy = d.y0 + Math.sin(t * d.swaySpd + d.phase) * d.swayAmp;
      const tilt = Math.round(Math.sin(t * 2.0 + d.phase));
      pRect(ctx, dx - 2 + tilt, dy - 2, 5, 1, '#ffffff', fluffA);
      pRect(ctx, dx - 1 + tilt, dy - 3, 3, 1, '#fef9c3', fluffA * 0.9);
      pRect(ctx, dx, dy - 1, 1, 3, '#e2e8f0', fluffA * 0.8);
      pRect(ctx, dx, dy + 2, 1, 1, '#a16207', fluffA);
    }
    if (skyMode !== 'night') {
      for (let i = 0; i < YARD_SUNLIT_POLLEN.length; i++) {
        const pm = YARD_SUNLIT_POLLEN[i];
        const px = ((pm.x0 + t * pm.speedX) % (HIRES_W + 24)) - 12;
        const py = pm.y0 + Math.sin(t * 1.4 + pm.phase) * pm.bobAmp;
        const gl = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.9 + pm.phase));
        pRect(ctx, px, py, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1, i % 2 === 0 ? '#fef08a' : '#fef9c3', gl * 0.74);
        if (i % 5 === 0 && gl > 0.78) {
          drawPixelSparkle(ctx, px, py, 2, '#fde047', '#ffffff', (gl - 0.7) * 2.6);
        }
      }
    }
  }
  ctx.globalAlpha = 1;
}

function renderStationEcology(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number,
  season: TownSeason
): void {
  // 0. Sunlit Bayer-dithered woodland dust shafts filtering through left & right forest edges (day / sunset)
  if (skyMode !== 'night') {
    const isSunset = skyMode === 'sunset';
    const isWinter = season === 'winter';
    const ditherCol = isWinter ? '#e0f2fe' : isSunset ? '#fdba74' : '#fef9c3';
    const dustCol = isWinter ? '#e0f2fe' : isSunset ? '#fef08a' : '#ffffff';
    const shaftMult = season === 'summer' ? 1.24 : isWinter ? 0.72 : 1.0;
    for (let i = 0; i < STATION_WOODLAND_SHAFTS.length; i++) {
      const s = STATION_WOODLAND_SHAFTS[i];
      const breath = ((isSunset ? 0.056 : 0.048) + 0.018 * Math.sin(t * 0.62 + s.phase)) * shaftMult;
      drawLightShaft(
        ctx,
        s.topX,
        0,
        s.topX + s.wTop,
        0,
        s.topX + s.shift + s.wBot,
        s.botY,
        s.topX + s.shift,
        s.botY,
        isWinter
          ? `rgba(224, 242, 254, ${(breath * 1.35).toFixed(3)})`
          : isSunset
          ? `rgba(254, 240, 138, ${(breath * 1.45).toFixed(3)})`
          : `rgba(255, 251, 224, ${(breath * 1.38).toFixed(3)})`,
        isWinter
          ? `rgba(186, 230, 253, ${(breath * 0.62).toFixed(3)})`
          : isSunset
          ? `rgba(251, 146, 60, ${(breath * 0.72).toFixed(3)})`
          : `rgba(254, 243, 199, ${(breath * 0.62).toFixed(3)})`,
        isWinter ? 'rgba(186, 230, 253, 0)' : 'rgba(254, 240, 138, 0)'
      );
      drawBayerLightShaft(
        ctx,
        s.topX + 4,
        12,
        s.topX + s.wTop - 4,
        12,
        s.topX + s.shift + s.wBot - 8,
        s.botY - 16,
        s.topX + s.shift + 8,
        s.botY - 16,
        ditherCol,
        breath * 1.15,
        6
      );
      // Drifting sunlit woodland dust flecks inside each shaft
      for (let d = 0; d < 6; d++) {
        const idx = i * 6 + d;
        const h1 = hash2d(idx, 505);
        const h2 = hash2d(idx, 506);
        const depth = ((h2 + t * (0.036 + h1 * 0.022)) % 0.84) + 0.08;
        const lx = s.topX + s.shift * depth;
        const bw = s.wTop + (s.wBot - s.wTop) * depth;
        const mx = lx + h1 * bw + Math.sin(t * (0.8 + h1 * 0.5) + idx * 2.1) * 8;
        const my = depth * s.botY;
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + idx * 1.9));
        const a = Math.sin(depth * Math.PI) * tw * (isSunset ? 0.66 : 0.56);
        pRect(ctx, mx, my, d % 3 === 0 ? 2 : 1, d % 3 === 0 ? 2 : 1, dustCol, a);
        if (d === 0 && tw > 0.78) {
          drawPixelSparkle(ctx, mx, my, 2, '#fef08a', '#ffffff', (tw - 0.78) * 3.2);
        }
      }
    }
  }

  // 1. Subtle specular glints + winking semaphore signal-lamp reflections along the steel rails (y=457 & y=477)
  const glintCol =
    skyMode === 'sunset' ? '#fef08a' : skyMode === 'night' ? '#bae6fd' : '#ffffff';
  for (let railIdx = 0; railIdx < 2; railIdx++) {
    const ry = railIdx === 0 ? 458 : 478;
    for (let i = 0; i < 10; i++) {
      const gx = ((i * 142 + t * (48 + railIdx * 16)) % (HIRES_W + 60)) - 30;
      const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 3.2 + i * 1.9 + railIdx));
      pRect(ctx, gx, ry, 18 + pulse * 14, 1, glintCol, pulse * 0.55);
      if (pulse > 0.78) {
        drawPixelSparkle(ctx, gx + 10, ry, 2.5, glintCol, '#ffffff', pulse * 0.75);
      }
    }
  }

  // Winking red/green alternating semaphore track signal lamp (199, 342 green / 199, 354 red) & dancing rail reflections
  const sigAspectRed = (t % 9.0) > 6.4; // rhythmic railway signal: steady emerald proceed -> brief ruby caution blink
  const sigWink = sigAspectRed
    ? 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 7.2), 2)
    : 0.48 + 0.52 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.8), 2);
  const sigBoost = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.85 : 0.56;
  const sigY = sigAspectRed ? 354 : 342;
  // Crisp semaphore lens lamp dot (switches cleanly between emerald green & ruby red!)
  pRect(ctx, 196, 339, 6, 6, sigAspectRed ? '#14532d' : '#22c55e', 0.92);
  pRect(ctx, 196, 351, 6, 6, sigAspectRed ? '#ef4444' : '#450a0a', 0.92);
  pRect(ctx, 198, sigY - 1, 2, 2, sigAspectRed ? '#fecaca' : '#dcfce7', 0.96);
  drawRadialGlow(
    ctx,
    199,
    sigY,
    26 + sigWink * 18,
    sigAspectRed
      ? `rgba(252, 165, 165, ${(0.36 * sigWink * sigBoost).toFixed(3)})`
      : `rgba(134, 239, 172, ${(0.34 * sigWink * sigBoost).toFixed(3)})`,
    sigAspectRed
      ? `rgba(239, 68, 68, ${(0.15 * sigWink * sigBoost).toFixed(3)})`
      : `rgba(34, 197, 94, ${(0.14 * sigWink * sigBoost).toFixed(3)})`,
    sigAspectRed ? 'rgba(239, 68, 68, 0)' : 'rgba(34, 197, 94, 0)'
  );
  if (sigWink > 0.7) {
    drawPixelSparkle(
      ctx,
      199,
      sigY,
      3.5,
      sigAspectRed ? '#fca5a5' : '#86efac',
      '#ffffff',
      (sigWink - 0.5) * 1.6 * sigBoost
    );
  }
  // Synchronized winking red/green signal reflections glinting across both steel rails (x: 138..272)
  for (let r = 0; r < 2; r++) {
    const ry = r === 0 ? 458 : 478;
    const shift = Math.sin(t * 3.4 + r * 1.7) * 6;
    const span = 34 + sigWink * 28 - r * 6;
    pRect(ctx, 199 - span * 0.5 + shift, ry, span, 2, sigAspectRed ? '#ef4444' : '#22c55e', 0.36 * sigWink * sigBoost);
    pRect(ctx, 199 - span * 0.25 + shift, ry, span * 0.5, 1, sigAspectRed ? '#fecaca' : '#bbf7d0', 0.62 * sigWink * sigBoost);
    if (sigWink > 0.76) {
      drawPixelSparkle(ctx, 199 + shift, ry, 2, sigAspectRed ? '#fca5a5' : '#86efac', '#ffffff', (sigWink - 0.7) * 2.4 * sigBoost);
    }
  }

  // 1a. Gently swaying antique brass station clock (cx=382, cy=362) & swaying hanging eaves lanterns
  {
    const clockSway = Math.sin(t * 1.35) * 2.2;
    const cx = Math.round(382 + clockSway);
    const cy = 362;
    // Hanging brass rod + gleaming bezel shimmer
    pRect(ctx, 381, 332, 2, 12, '#78350f', 0.92);
    pRect(ctx, cx - 1, cy - 19, 3, 4, '#facc15', 0.95);
    // Crisp animated hour & minute hands on clock face
    const minAng = (t * 0.24) % (Math.PI * 2);
    const hrAng = (t * 0.02 + 0.8) % (Math.PI * 2);
    ctx.save();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(hrAng) * 8, cy + Math.sin(hrAng) * 8);
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(minAng) * 12, cy + Math.sin(minAng) * 12);
    ctx.stroke();
    ctx.restore();
    pRect(ctx, cx - 1, cy - 1, 3, 3, '#b45309', 0.96);
    if (Math.sin(t * 2.6) > 0.5) {
      drawPixelSparkle(ctx, cx - 9, cy - 10, 2.5, '#fef08a', '#ffffff', 0.72);
    }
    // Gently swaying hanging platform brass lanterns (visible even in day, glowing warm at dusk/night)
    for (let li = 0; li < STATION_EAVES_LANTERN_XS.length; li++) {
      const lx0 = STATION_EAVES_LANTERN_XS[li];
      const sw = Math.sin(t * 1.65 + li * 1.4) * 2.6;
      const lx = Math.round(lx0 + sw);
      const ly = 322;
      pRect(ctx, lx0, 304, 1, 14, '#334155', 0.85);
      pRect(ctx, lx - 5, ly - 4, 10, 2, '#92400e', 0.94);
      pRect(ctx, lx - 4, ly - 2, 8, 8, '#451a03', 0.92);
      pRect(ctx, lx - 3, ly - 1, 6, 6, skyMode === 'day' ? '#fef9c3' : '#fde047', 0.95);
      pRect(ctx, lx - 1, ly + 1, 2, 2, '#ffffff', 0.85);
    }
    // Fluttering blue railway departure pennants mounted on eaves corners & signal mast
    for (let pi = 0; pi < STATION_DEPARTURE_PENNANTS.length; pi++) {
      const dp = STATION_DEPARTURE_PENNANTS[pi];
      pRect(ctx, dp.x, dp.y - 24, 2, 26, '#334155', 0.94);
      pRect(ctx, dp.x, dp.y - 25, 2, 2, '#facc15', 0.96);
      const w1 = Math.sin(t * 5.8 + dp.phase);
      const w2 = Math.sin(t * 8.6 + dp.phase + 0.9);
      const d1 = Math.round(w1 * 1.5);
      const d2 = Math.round(w1 * 2.6 + w2 * 1.1);
      const d3 = Math.round(w1 * 3.4 + w2 * 1.5);
      const fA = skyMode === 'night' ? 0.84 : 0.96;
      pRect(ctx, dp.x + 2, dp.y - 23, 7, 9, '#0284c7', fA);
      pRect(ctx, dp.x + 9, dp.y - 22 + d1, 7, 7, '#0ea5e9', fA);
      pRect(ctx, dp.x + 16, dp.y - 21 + d2, 6, 5, '#38bdf8', fA * 0.94);
      pRect(ctx, dp.x + 22, dp.y - 20 + d3, 4, 3, '#bae6fd', fA * 0.9);
      // Crisp white railway stripe down the blue pennant
      pRect(ctx, dp.x + 2, dp.y - 19, 7, 2, '#f8fafc', fA * 0.92);
      pRect(ctx, dp.x + 9, dp.y - 19 + d1, 7, 2, '#f8fafc', fA * 0.88);
      pRect(ctx, dp.x + 16, dp.y - 19 + d2, 5, 1, '#ffffff', fA * 0.82);
    }
  }
  // Subtle warm amber & vending cyan rail reflections under the station at sunset/night
  if (skyMode !== 'day') {
    const rk = skyMode === 'night' ? 0.48 : 0.32;
    pRect(ctx, 356, 458, 42, 1, '#fde047', rk);
    pRect(ctx, 686, 458, 46, 1, '#fde047', rk);
    pRect(ctx, 804, 478, 56, 1, '#38bdf8', rk * 0.9);
  }

  // 1b. Drifting rhythmic steam plumes wafting lazily near the railway tracks (extra-rich in Winter!)
  const steamCol = skyMode === 'sunset' ? '#fff7ed' : skyMode === 'night' ? '#cbd5e1' : '#f8fafc';
  const steamHi = skyMode === 'sunset' ? '#fef3c7' : '#ffffff';
  const steamAlphaMax = (skyMode === 'night' ? 0.24 : 0.3) * (season === 'winter' ? 1.4 : 1.0);
  for (let v = 0; v < STATION_TRACK_STEAM_VENTS.length; v++) {
    const vent = STATION_TRACK_STEAM_VENTS[v];
    // Rhythmic 3-puff chugging cycle per vent
    for (let k = 0; k < 3; k++) {
      const prog = (t * 0.32 + vent.phase + k * 0.333) % 1;
      const env = Math.sin(prog * Math.PI);
      if (env <= 0.04) continue;
      // Rhythmic surge pulse so puffs emerge in gentle train-cadence beats
      const rhythm = 0.72 + 0.28 * Math.sin(t * 2.4 + v * 1.5);
      const sx = vent.x + vent.dir * prog * 74 + Math.sin(prog * 6.5 + k * 2.1 + v) * 7;
      const sy = vent.y - prog * 34;
      const sw = 12 + prog * 26;
      const sh = 5 + prog * 11;
      const a = env * steamAlphaMax * rhythm;
      pRect(ctx, sx - sw * 0.5, sy - sh * 0.4, sw, sh, steamCol, a);
      pRect(ctx, sx - sw * 0.3, sy - sh * 0.65, sw * 0.6, Math.max(2, sh * 0.52), steamHi, a * 0.82);
    }
  }

  // 1c. Fluttering wind-rippled pennant flags strung cleanly flanking the station roof (clear of signboard!)
  for (let s = 0; s < STATION_PENNANT_STRINGS.length; s++) {
    const st = STATION_PENNANT_STRINGS[s];
    // Catenary support cord
    ctx.save();
    ctx.strokeStyle = skyMode === 'night' ? 'rgba(30, 41, 59, 0.85)' : 'rgba(51, 35, 24, 0.78)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let step = 0; step <= 12; step++) {
      const u = step / 12;
      const cx = st.x0 + (st.x1 - st.x0) * u;
      const cy = st.y0 + (st.y1 - st.y0) * u + Math.sin(u * Math.PI) * st.sag;
      if (step === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
    ctx.restore();

    // Wind-rippled triangular pixel pennants along the string
    for (let p = 0; p < st.count; p++) {
      const u = (p + 0.5) / st.count;
      const px = Math.round(st.x0 + (st.x1 - st.x0) * u);
      const py = Math.round(st.y0 + (st.y1 - st.y0) * u + Math.sin(u * Math.PI) * st.sag);
      const col = STATION_PENNANT_COLS[(p + s * 2) % STATION_PENNANT_COLS.length];
      // Traveling breeze wave down the bunting string
      const wave1 = Math.sin(t * 5.2 - p * 0.85 + st.phase);
      const wave2 = Math.sin(t * 7.8 - p * 1.15 + st.phase);
      const f1 = Math.round(wave1 * 1.6);
      const f2 = Math.round(wave1 * 2.8 + wave2 * 1.1);
      const f3 = Math.round(wave1 * 3.8 + wave2 * 1.6);
      const flagA = skyMode === 'night' ? 0.78 : 0.94;
      // 4-tier tapering wind-rippled pennant
      pRect(ctx, px - 5, py + 1, 10, 3, col, flagA);
      pRect(ctx, px - 4 + f1, py + 4, 8, 3, col, flagA);
      pRect(ctx, px - 2 + f2, py + 7, 5, 3, col, flagA * 0.92);
      pRect(ctx, px - 1 + f3, py + 10, 2, 2, col, flagA * 0.88);
      // Crisp sunlit top edge glint on each flag
      pRect(ctx, px - 4, py + 1, 6, 1, '#ffffff', flagA * 0.35);
    }
  }

  // 2. Soft nostalgic warm station-lamp glow cones & platform pools at sunset / night
  if (skyMode !== 'day') {
    const k = skyMode === 'night' ? 1.0 : 0.72;
    const flick = 0.95 + 0.05 * Math.sin(t * 5.8);
    for (let i = 0; i < STATION_LAMP_DEFS.length; i++) {
      const l = STATION_LAMP_DEFS[i];
      const lampFlick = flick * (0.97 + 0.03 * Math.sin(t * 7.3 + i * 2.1));
      // Crisp nostalgic glowing pixel lantern housing & bulb
      pRect(ctx, l.x - 4, l.y - 3, 8, 8, '#451a03', 0.88);
      pRect(ctx, l.x - 3, l.y - 2, 6, 6, '#fef08a', 0.96);
      pRect(ctx, l.x - 1, l.y, 2, 2, '#ffffff', 0.85 * lampFlick);
      // Warm halo around lamp bulb
      drawRadialGlow(
        ctx,
        l.x,
        l.y + 1,
        62,
        `rgba(254, 240, 138, ${(0.36 * k * lampFlick).toFixed(3)})`,
        `rgba(251, 191, 36, ${(0.14 * k * lampFlick).toFixed(3)})`,
        'rgba(251, 191, 36, 0)'
      );
      // Outer soft nostalgic amber light cone onto platform
      drawLightShaft(
        ctx,
        l.x - 12,
        l.y + 4,
        l.x + 12,
        l.y + 4,
        l.x + l.spread,
        l.botY,
        l.x - l.spread,
        l.botY,
        `rgba(254, 240, 138, ${(0.18 * k * lampFlick).toFixed(3)})`,
        `rgba(251, 191, 36, ${(0.08 * k * lampFlick).toFixed(3)})`,
        'rgba(251, 146, 60, 0)'
      );
      // Inner warm-cream concentrated lamp core cone
      drawLightShaft(
        ctx,
        l.x - 6,
        l.y + 4,
        l.x + 6,
        l.y + 4,
        l.x + l.spread * 0.52,
        l.botY - 12,
        l.x - l.spread * 0.52,
        l.botY - 12,
        `rgba(255, 251, 235, ${(0.2 * k * lampFlick).toFixed(3)})`,
        `rgba(254, 240, 138, ${(0.09 * k * lampFlick).toFixed(3)})`,
        'rgba(254, 240, 138, 0)'
      );
      // Warm glowing light pool cast on the station platform deck
      drawRadialGlow(
        ctx,
        l.x,
        l.botY - 18,
        58,
        `rgba(254, 240, 138, ${(0.16 * k * lampFlick).toFixed(3)})`,
        `rgba(251, 191, 36, ${(0.06 * k * lampFlick).toFixed(3)})`,
        'rgba(251, 191, 36, 0)'
      );
      // Subtle warm golden dust specks drifting inside each lamp cone
      for (let d = 0; d < 4; d++) {
        const h1 = hash2d(i * 7 + d, 511);
        const h2 = hash2d(i * 7 + d, 512);
        const depth = ((h2 + t * (0.09 + h1 * 0.06)) % 0.85) + 0.08;
        const coneHalf = 8 + (l.spread * 0.65 - 8) * depth;
        const dx = l.x + Math.sin(t * (1.2 + h1) + d * 2.4 + i) * coneHalf * 0.85;
        const dy = l.y + 10 + depth * (l.botY - l.y - 24);
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3.1 + d * 2.1 + i));
        pRect(ctx, dx, dy, d === 0 ? 2 : 1, 1, '#fef9c3', tw * 0.62 * k * Math.sin(depth * Math.PI));
      }
      // Tiny fluttering lantern moths
      const mx = l.x + Math.sin(t * 4.1 + i * 2.5) * 18;
      const my = l.y + 14 + Math.cos(t * 5.2 + i * 1.7) * 9;
      pRect(ctx, mx, my, 2, 1, '#fef9c3', 0.78 * k);
    }

    // Soft cyan-white glow from the retro vending machine glass (HiRes 796..872, 376..432)
    drawRadialGlow(
      ctx,
      834,
      404,
      64,
      `rgba(224, 242, 254, ${(0.22 * k).toFixed(3)})`,
      `rgba(56, 189, 248, ${(0.08 * k).toFixed(3)})`,
      'rgba(56, 189, 248, 0)'
    );
  }

  // 3. Seasonal woodland drift sweeping across the tracks (Spring petals / Summer green leaves / Autumn maple / ZERO in Winter!)
  if (season === 'spring') {
    for (let i = 0; i < 16; i++) {
      const h1 = hash2d(i, 521);
      const h2 = hash2d(i, 522);
      const lx = ((h1 * HIRES_W + t * (36 + h2 * 28)) % (HIRES_W + 60)) - 30;
      const ly = 320 + h2 * 270 + Math.sin(t * 2.4 + i * 1.7) * 16;
      const a = skyMode === 'night' ? 0.56 : 0.86;
      if (i % 3 === 0) {
        pRect(ctx, lx, ly, 4, 2, '#4ade80', a);
      } else {
        drawBlossomPetal(ctx, lx, ly, t * 3.1 + i, i % 2 === 0 ? '#f9a8d4' : '#fbcfe8', '#fff1f2', a);
      }
    }
  } else if (season === 'summer') {
    for (let i = 0; i < 14; i++) {
      const h1 = hash2d(i, 521);
      const h2 = hash2d(i, 522);
      const lx = ((h1 * HIRES_W + t * (40 + h2 * 30)) % (HIRES_W + 60)) - 30;
      const ly = 330 + h2 * 270 + Math.sin(t * 2.5 + i * 1.7) * 18;
      const col = i % 2 === 0 ? '#16a34a' : '#22c55e';
      const a = skyMode === 'night' ? 0.55 : 0.88;
      pRect(ctx, lx, ly, 5, 2, col, a);
      pRect(ctx, lx + 1, ly - 1, 2, 3, '#4ade80', a * 0.9);
    }
  } else if (season === 'autumn') {
    for (let i = 0; i < 24; i++) {
      const h1 = hash2d(i, 521);
      const h2 = hash2d(i, 522);
      const lx = ((h1 * HIRES_W + t * (44 + h2 * 36)) % (HIRES_W + 60)) - 30;
      const ly = 320 + h2 * 280 + Math.sin(t * 2.6 + i * 1.7) * 18;
      const col = STATION_LEAF_PALETTE[i % STATION_LEAF_PALETTE.length];
      const a = skyMode === 'night' ? 0.68 : 0.92;
      drawAutumnLeaf(ctx, lx, ly, t * 3.8 + i * 1.2, col, i % 3 === 1, a);
    }
  }

  // 4. Twinkling fireflies nestled near the left & right forest edges (Spring & Summer — ZERO fireflies in Winter!)
  if (season === 'spring' || season === 'summer') {
    const fireflyCount =
      skyMode === 'day'
        ? season === 'summer' ? 12 : 8
        : season === 'summer' ? 24 : 18;
    for (let i = 0; i < fireflyCount; i++) {
      const h1 = hash2d(i, 541);
      const h2 = hash2d(i, 542);
      const h3 = hash2d(i, 543);
      let baseX: number;
      let baseY: number;
      if (i < 8) {
        baseX = 24 + h1 * 282;
        baseY = 272 + h2 * 172;
      } else if (i < 16) {
        baseX = 946 + h1 * 308;
        baseY = 270 + h2 * 176;
      } else {
        baseX = i % 2 === 0 ? 36 + h1 * 290 : 948 + h1 * 292;
        baseY = 564 + h2 * 104;
      }
      const fx = baseX + Math.sin(t * (0.72 + h1 * 0.48) + i * 2.1) * 20;
      const fy = baseY + Math.cos(t * (0.92 + h2 * 0.52) + i * 1.6) * 14;
      const rawWave = 0.5 + 0.5 * Math.sin(t * (1.9 + h3 * 1.8) + i * 2.4);
      const twinkle = rawWave * rawWave;
      if (skyMode === 'day') {
        pRect(ctx, fx, fy, 2, 2, '#fef08a', twinkle * 0.38);
      } else {
        const ffScale = (skyMode === 'night' ? 1.0 : 0.82) * (season === 'summer' ? 1.1 : 0.9);
        const haloRgb = i % 3 === 0 ? '253, 224, 71' : '163, 230, 53';
        drawFirefly(ctx, fx, fy, Math.min(1, twinkle * ffScale), '#fef9c3', haloRgb);
        if (twinkle > 0.72) {
          drawPixelSparkle(
            ctx,
            fx,
            fy,
            2.5,
            i % 3 === 0 ? '#fde047' : '#bef264',
            '#ffffff',
            (twinkle - 0.72) * 2.8 * ffScale
          );
        }
      }
    }
  }
  ctx.globalAlpha = 1;
}

function renderHotspringEcology(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number,
  season: TownSeason
): void {
  // 1. Twinkling mountain constellations over the alpine horizon
  const constIntensity = skyMode === 'night' ? 0.95 : skyMode === 'sunset' ? 0.5 : 0.16;
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(224, 242, 254, ${(0.14 * constIntensity).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(168.5, 128.5);
  ctx.lineTo(232.5, 96.5);
  ctx.lineTo(296.5, 134.5);
  ctx.lineTo(354.5, 108.5);
  ctx.moveTo(940.5, 112.5);
  ctx.lineTo(1002.5, 86.5);
  ctx.lineTo(1066.5, 120.5);
  ctx.lineTo(1132.5, 92.5);
  ctx.stroke();
  ctx.restore();

  for (let i = 0; i < ONSEN_RIDGE_STARS.length; i++) {
    const [sx, sy] = ONSEN_RIDGE_STARS[i];
    const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.5 + i * 1.6));
    drawPixelSparkle(ctx, sx, sy, 3 + tw * 2, '#bae6fd', '#ffffff', tw * constIntensity);
  }

  // 2. Warm flickering hanging paper-lantern halos, swaying light cones & pool reflections (x: 210..668, y: 404..558)
  const lanternGlowK = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.84 : 0.36;
  for (let i = 0; i < ONSEN_LANTERN_POS.length; i++) {
    const lp = ONSEN_LANTERN_POS[i];
    const sway = Math.sin(t * 1.1 + i * 1.2) * 2.8;
    const lx = lp.x + sway;
    const ly = lp.y;
    const flick =
      0.92 + 0.05 * Math.sin(t * 5.2 + i * 1.9) + 0.03 * Math.sin(t * 11.4 + i * 3.1);

    // Warm flickering paper-lantern radial halo
    drawRadialGlow(
      ctx,
      lx,
      ly,
      96 * flick,
      `rgba(254, 215, 170, ${(0.36 * lanternGlowK * flick).toFixed(3)})`,
      `rgba(251, 146, 60, ${(0.14 * lanternGlowK * flick).toFixed(3)})`,
      'rgba(251, 146, 60, 0)'
    );

    // Warm flickering paper-lantern light cone cascading softly through the rising steam onto the pool
    drawLightShaft(
      ctx,
      lx - 14,
      ly + 14,
      lx + 14,
      ly + 14,
      lx + 66 + sway * 1.5,
      462,
      lx - 66 + sway * 1.5,
      462,
      `rgba(254, 240, 138, ${(0.17 * lanternGlowK * flick).toFixed(3)})`,
      `rgba(251, 146, 60, ${(0.08 * lanternGlowK * flick).toFixed(3)})`,
      'rgba(251, 146, 60, 0)'
    );
    if (skyMode !== 'day') {
      drawBayerLightShaft(
        ctx,
        lx - 10,
        ly + 18,
        lx + 10,
        ly + 18,
        lx + 46 + sway * 1.5,
        444,
        lx - 46 + sway * 1.5,
        444,
        '#fde68a',
        0.13 * lanternGlowK * flick,
        6
      );
    }

    // Shimmering horizontal reflection bars inside the steaming turquoise mineral pool
    for (let row = 0; row < 11; row++) {
      const rw = 36 - row * 2.2 + Math.sin(t * 3.1 + row * 1.3 + i) * 7;
      const rx = Math.max(216, Math.min(654 - rw, lx - rw * 0.5 + Math.sin(t * 2.2 + row * 0.9 + i) * 4));
      const ry = 414 + row * 12;
      const col = row % 3 === 0 ? '#fef08a' : '#fb923c';
      pRect(
        ctx,
        rx,
        ry,
        Math.max(6, rw),
        2,
        col,
        (0.44 - row * 0.032) * lanternGlowK * flick
      );
    }
  }

  // Warm crackling hearth glow & rising orange-gold ember sparks near the marshmallow campfire pit (1092, 520)
  const campFlick = 0.92 + 0.05 * Math.sin(t * 8.4) + 0.03 * Math.cos(t * 14.2);
  const campGlowK = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.88 : 0.52;
  drawRadialGlow(
    ctx,
    1092,
    522,
    132 * campFlick,
    `rgba(254, 215, 170, ${(0.28 * campGlowK * campFlick).toFixed(3)})`,
    `rgba(249, 115, 22, ${(0.12 * campGlowK * campFlick).toFixed(3)})`,
    'rgba(249, 115, 22, 0)'
  );
  // 18 swirling orange-gold campfire ember sparks rising above the marshmallow pit
  for (let e = 0; e < ONSEN_CAMPFIRE_EMBERS.length; e++) {
    const em = ONSEN_CAMPFIRE_EMBERS[e];
    const prog = (t * em.speed + em.phase) % 1;
    const env = Math.sin(prog * Math.PI);
    const ex =
      1092 +
      em.ox * (1 - prog * 0.35) +
      Math.sin(prog * em.swirlFreq + e * 2.1 + t * 1.2) * (em.swirlAmp * (0.4 + prog * 0.8));
    const ey = 516 - prog * em.riseH;
    const col =
      prog < 0.25 ? '#fef9c3' : prog < 0.55 ? '#fde047' : prog < 0.8 ? '#fb923c' : '#ef4444';
    const sz = prog < 0.45 ? 2 : 1;
    const a = env * (skyMode === 'day' ? 0.72 : 0.96);
    // Warm tiny 1px glow halo around hotter sparks
    if (prog < 0.6) {
      pRect(ctx, ex - 1, ey - 1, sz + 2, sz + 2, '#f97316', a * 0.26);
    }
    pRect(ctx, ex, ey, sz, sz, col, a);
    if (em.bright && prog > 0.16 && prog < 0.48) {
      drawPixelSparkle(ctx, ex, ey, 2, '#fde047', '#ffffff', env * 0.82 * campGlowK);
    }
  }

  // Crisp turquoise thermal water highlights & animated tilting bamboo shishi-odoshi (pivot ~ 256, 360 -> basin ~ 294, 420)
  for (let i = 0; i < 18; i++) {
    const h1 = hash2d(i, 571);
    const h2 = hash2d(i, 572);
    const wx = 220 + h1 * 428 + Math.sin(t * 1.2 + i) * 8;
    const wy = 412 + h2 * 134;
    const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.3 + i * 2.1));
    pRect(ctx, wx, wy, 10 + tw * 10, 1, '#99f6e4', tw * 0.46);
  }
  // Animated bamboo shishi-odoshi: smoothly fills, tilts forward sharply to pour a bright surge of splash droplets, then knocks back!
  {
    const cyc = (t % 4.0) / 4.0;
    let tipAngle = -0.14; // resting tilted slightly back while filling
    let pouring = 0;
    if (cyc < 0.62) {
      tipAngle = -0.14 + (cyc / 0.62) * 0.12;
    } else if (cyc < 0.76) {
      const p = (cyc - 0.62) / 0.14;
      tipAngle = -0.02 + Math.sin(p * Math.PI * 0.5) * 0.42;
      pouring = Math.sin(p * Math.PI);
    } else if (cyc < 0.88) {
      const p = (cyc - 0.76) / 0.12;
      tipAngle = 0.4 * (1 - p) - 0.14 * p;
      pouring = (1 - p) * 0.55;
    }
    ctx.save();
    ctx.translate(256, 360);
    ctx.rotate(tipAngle);
    // Rotating hollow bamboo lever tube with dark node rings & highlight
    pRect(ctx, -32, -7, 68, 13, '#1a2e05', 0.96);
    pRect(ctx, -30, -5, 64, 9, '#65a30d', 0.98);
    pRect(ctx, -29, -4, 62, 3, '#a3e635', 0.96);
    pRect(ctx, -29, 2, 62, 2, '#3f6212', 0.94);
    pRect(ctx, -10, -5, 3, 9, '#273d0b', 0.96);
    pRect(ctx, 14, -5, 3, 9, '#273d0b', 0.96);
    pRect(ctx, 30, -4, 5, 7, '#0f291e', 0.96);
    pRect(ctx, 31, -1, 4, 4, pouring > 0.1 ? '#99f6e4' : '#5eead4', 0.96);
    ctx.restore();
    // Bamboo pivot twine hub on top
    pRect(ctx, 252, 356, 8, 8, '#292524', 0.94);
    pRect(ctx, 254, 358, 4, 4, '#78716c', 0.92);

    // Bright pouring water surge & dramatic splash burst into stone basin when tilting forward!
    if (pouring > 0.05) {
      const pourW = Math.round(6 + pouring * 7);
      pRect(ctx, 289, 370, pourW, 50, '#2dd4bf', 0.78 * pouring);
      pRect(ctx, 291, 372, Math.max(3, pourW - 3), 48, '#ccfbf1', 0.9 * pouring);
      // Expanding bright splash ring in the mineral basin
      drawPixelEllipseRing(ctx, 294, 420, 12 + (1 - pouring) * 26, 4 + (1 - pouring) * 9, '#ffffff', pouring * 0.82);
      drawPixelEllipseRing(ctx, 294, 420, 8 + pouring * 18, 3 + pouring * 6, '#99f6e4', pouring * 0.7);
      // 10 energetic pixel splash droplets arcing upward & outward
      for (let d = 0; d < 10; d++) {
        const dp = (t * 2.6 + d * 0.1) % 1;
        const arc = Math.sin(dp * Math.PI);
        const dir = d % 2 === 0 ? 1 : -1;
        const spread = 6 + (d % 5) * 7;
        const dx = 294 + dir * spread * dp;
        const dy = 419 - arc * (16 + (d % 3) * 10);
        pRect(ctx, dx, dy, d % 3 === 0 ? 3 : 2, 2, d % 2 === 0 ? '#ffffff' : '#99f6e4', arc * pouring * 0.94);
      }
    }
    // Gentle continuous splash mist droplets
    for (let s = 0; s < 6; s++) {
      const p = (t * 0.85 + s * 0.167) % 1;
      const arc = Math.sin(p * Math.PI);
      const dx = 294 + (s - 2.5) * (4 + p * 8);
      const dy = 418 - arc * (12 + (s % 3) * 5);
      pRect(ctx, dx, dy, s % 2 === 0 ? 2 : 1, 1, '#ccfbf1', arc * 0.72);
    }
  }

  // 2b. Floating warm glowing paper lotus lanterns (水灯) bobbing gently on the onsen surface!
  for (let i = 0; i < ONSEN_LOTUS_LANTERNS.length; i++) {
    const lt = ONSEN_LOTUS_LANTERNS[i];
    const lx = lt.baseX + Math.sin(t * lt.spd + lt.phase) * lt.driftX;
    const ly = lt.baseY + Math.cos(t * (lt.spd * 1.3) + lt.phase) * lt.driftY;
    const flick = 0.88 + 0.12 * Math.sin(t * 6.4 + lt.phase * 2);
    const glowK = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.85 : 0.45;
    // Soft warm glow pool reflected on the turquoise mineral water
    drawRadialGlow(
      ctx,
      lx,
      ly + 2,
      34 * flick,
      `rgba(254, 240, 138, ${(0.34 * glowK * flick).toFixed(3)})`,
      `rgba(251, 146, 60, ${(0.14 * glowK * flick).toFixed(3)})`,
      'rgba(251, 146, 60, 0)'
    );
    // Expanding delicate water ripple around floating wooden tray
    const rp = (t * 0.48 + i * 0.33) % 1;
    drawPixelEllipseRing(ctx, lx, ly + 4, 9 + rp * 16, 3 + rp * 5, '#fef08a', (1 - rp) * 0.34 * glowK);
    // Tiny dark cypress base float
    pRect(ctx, lx - 8, ly + 1, 16, 4, '#5c341a', 0.92);
    pRect(ctx, lx - 7, ly + 2, 14, 2, '#92400e', 0.92);
    // Scalloped glowing paper lotus petals
    pRect(ctx, lx - 9, ly - 2, 5, 4, lt.petalCol, 0.95);
    pRect(ctx, lx + 4, ly - 2, 5, 4, lt.petalCol, 0.95);
    pRect(ctx, lx - 6, ly - 5, 12, 6, lt.petalCol, 0.96);
    pRect(ctx, lx - 4, ly - 6, 8, 5, lt.petalHi, 0.96);
    // Warm glowing candle core inside petals
    pRect(ctx, lx - 2, ly - 5, 4, 4, '#fde047', 0.98 * flick);
    pRect(ctx, lx - 1, ly - 6, 2, 2, '#ffffff', 0.94 * flick);
  }

  // 2c. Golden dusk & night fireflies drifting around the warm spring & bamboo garden (non-winter)
  if (skyMode !== 'day' && season !== 'winter') {
    const ffK = skyMode === 'night' ? 1.0 : 0.84;
    for (let i = 0; i < ONSEN_DUSK_FIREFLIES.length; i++) {
      const f = ONSEN_DUSK_FIREFLIES[i];
      const fx = f.baseX + Math.sin(t * f.spd + f.phase) * f.rx;
      const fy = f.baseY + Math.cos(t * (f.spd * 1.2) + f.phase * 1.3) * f.ry;
      const w = 0.5 + 0.5 * Math.sin(t * f.blink + f.phase);
      const pulse = w * w;
      if (pulse > 0.12) {
        drawFirefly(ctx, fx, fy, pulse * ffK, '#fef9c3', i % 2 === 0 ? '253, 224, 71' : '251, 191, 36');
      }
    }
  }

  // 3. Multi-layered soft rising translucent pixel steam curls (extra-rich billowing warm steam in Winter Snow Onsen!)
  const steamBoost =
    (skyMode === 'night' ? 1.24 : skyMode === 'sunset' ? 1.1 : 0.92) *
    (season === 'winter' ? 1.48 : 1.0);

  // Layer 0: Subtle Bayer-dithered warm thermal vapor veil hugging the mineral water surface
  const veilCol = skyMode === 'sunset' ? '#ffedd5' : '#ccfbf1';
  for (let row = 0; row < 10; row++) {
    const wy = 422 + row * 12;
    const waveShift = Math.sin(t * 0.8 + row * 0.7) * 14;
    const bayerRow = HIRES_BAYER4[row & 3];
    for (let wx = 228; wx <= 648; wx += 8) {
      const distNorm = Math.abs(wx - 440) / 216;
      const env = (1 - distNorm * distNorm) * (0.55 + 0.45 * Math.sin(wx * 0.025 + t * 0.9 + row));
      const thresh = (bayerRow[(wx >> 3) & 3] + 1) / 17;
      if (env > thresh * 0.65) {
        pRect(ctx, wx + waveShift, wy, 8, 3, veilCol, 0.068 * env * steamBoost);
      }
    }
  }

  // Layer A: Low billowing translucent surface mist hugging the warm turquoise pool water
  for (let m = 0; m < 12; m++) {
    const h1 = hash2d(m, 581);
    const h2 = hash2d(m, 582);
    const prog = (t * (0.09 + (m % 3) * 0.024) + h1) % 1;
    const mx = 232 + h2 * 412 + Math.sin(t * 0.75 + m * 1.6) * 22;
    const my = 532 - prog * 124;
    const mw = 38 + Math.sin(prog * Math.PI) * 36;
    const mh = 8 + Math.sin(prog * Math.PI) * 7;
    const a = Math.sin(prog * Math.PI) * 0.12 * steamBoost;
    const mistCol = skyMode === 'sunset' ? '#fff7ed' : '#ecfeff';
    pRect(ctx, mx - mw * 0.5, my, mw, mh, mistCol, a);
    pRect(ctx, mx - mw * 0.32, my - 3, mw * 0.64, Math.max(3, mh * 0.6), '#ffffff', a * 0.76);
  }

  // Layer B: Mid-height sinuous pixel steam curls rising gracefully and catching warm lantern light
  for (let r = 0; r < 13; r++) {
    const h1 = hash2d(r, 591);
    const baseX = 228 + (r / 12) * 424;
    const baseY = 482 + h1 * 62;
    const prog = (t * (0.14 + (r % 3) * 0.028) + h1) % 1;
    const segs = 12;
    for (let s = 0; s < segs; s++) {
      const sf = s / segs;
      const life = (prog + sf * 0.42) % 1;
      const sy = baseY - life * 226;
      // Curling S-wave pixel wobble that widens as the steam rises
      const curl =
        Math.sin(life * 8.4 + r * 1.7 + t * 0.95) * (10 + life * 17) +
        Math.cos(life * 4.6 - r * 1.1) * 4.5;
      const sx = baseX + curl;
      const sw = 10 + Math.sin(life * Math.PI) * 24;
      const sh = 4 + life * 5;
      const litByLantern = sy > 246 && sy < 402 && sx > 226 && sx < 654;
      const curlCol =
        litByLantern && skyMode !== 'day'
          ? '#ffedd5'
          : skyMode === 'sunset'
          ? '#fff7ed'
          : '#f0fdfa';
      const alpha = Math.sin(life * Math.PI) * 0.13 * steamBoost;
      pRect(ctx, sx - sw * 0.5, sy, sw, sh, curlCol, alpha);
      // Crisp 2px curling rim highlight on steam crest
      if (s % 2 === 0 && alpha > 0.038) {
        pRect(ctx, sx - sw * 0.28, sy - 2, sw * 0.56, 2, '#ffffff', alpha * 0.72);
      }
    }
  }

  // Layer C: High delicate wispy vapor curls dissolving into the cool mountain air
  for (let w = 0; w < 10; w++) {
    const h1 = hash2d(w, 601);
    const h2 = hash2d(w, 602);
    const prog = (t * (0.18 + h1 * 0.08) + h2) % 1;
    const wx = 244 + h1 * 400 + Math.sin(prog * 9.5 + w * 2.1 + t * 0.6) * 22;
    const wy = 368 - prog * 150;
    const a = Math.sin(prog * Math.PI) * 0.165 * steamBoost;
    const wispCol = skyMode !== 'day' ? '#fef3c7' : '#f0fdfa';
    pRect(ctx, wx - 7, wy, 14, 2, wispCol, a);
    pRect(ctx, wx - 2 + Math.round(Math.sin(prog * 12 + w) * 3), wy - 3, 8, 2, '#ffffff', a * 0.82);
  }

  // 4. 4-Season Onsen Drifting Particles (Spring Sakura / Summer Fireflies & Leaves / Autumn Maple & Ginkgo / Winter Snow Crystals)
  if (season === 'spring') {
    // Swirling notched 5-petal sakura blossoms drifting gracefully across the rising onsen steam
    for (let i = 0; i < ONSEN_SWIRL_BLOSSOMS.length; i++) {
      const b = ONSEN_SWIRL_BLOSSOMS[i];
      const spanX = 760;
      const spanY = 390;
      const baseX = ((((b.x0 - t * b.speedX) % spanX) + spanX) % spanX) + 120;
      const baseY = ((((b.y0 + t * b.speedY) % spanY) + spanY) % spanY) + 185;
      const swirlA = t * 1.45 + b.phase;
      const bx = baseX + Math.cos(swirlA) * b.swirlRx;
      const by = baseY + Math.sin(swirlA * 1.4) * b.swirlRy;
      const nearLantern = by > 240 && by < 455 && bx > 210 && bx < 670;
      const petalCol = nearLantern && skyMode !== 'day' ? '#fda4af' : i % 2 === 0 ? '#fbcfe8' : '#f9a8d4';
      const hiCol = nearLantern && skyMode !== 'day' ? '#fef08a' : '#fff1f2';
      const stamenCol = '#f59e0b';
      const alpha = skyMode === 'night' ? 0.76 : 0.92;
      drawNotchedSakuraBlossom(ctx, bx, by, t * b.rotSpd + b.phase, b.scale, petalCol, hiCol, stamenCol, alpha);
    }

    // Softly lit drifting individual sakura petals catching warm onsen lantern & campfire glow
    const petalCount = skyMode === 'night' ? 28 : 42;
    for (let i = 0; i < petalCount; i++) {
      const h1 = hash2d(i, 611);
      const h2 = hash2d(i, 612);
      const isExtra = i >= 24;
      const speedX = isExtra ? 17 + h2 * 17 : 25 + h2 * 23;
      const speedY = isExtra ? 10 + h1 * 12 : 15 + h1 * 15;
      const px =
        (((h1 * HIRES_W - t * speedX) % (HIRES_W + 60)) + (HIRES_W + 60)) % (HIRES_W + 60) - 30;
      const py = ((h2 * 560 + t * speedY) % 590) + 65;
      const sway = Math.sin(t * (isExtra ? 1.9 : 2.4) + i * 1.7) * (isExtra ? 15 : 12);
      const drawX = px + sway;

      let warmCatch = 0;
      for (let l = 0; l < ONSEN_LANTERN_POS.length; l++) {
        const dx = drawX - ONSEN_LANTERN_POS[l].x;
        const dy = py - ONSEN_LANTERN_POS[l].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 28900) {
          const w = 1 - Math.sqrt(d2) / 170;
          if (w > warmCatch) warmCatch = w;
        }
      }
      {
        const cdx = drawX - 1092;
        const cdy = py - 520;
        const cd2 = cdx * cdx + cdy * cdy;
        if (cd2 < 25600) {
          const cw = 1 - Math.sqrt(cd2) / 160;
          if (cw > warmCatch) warmCatch = cw;
        }
      }
      const lit = warmCatch * lanternGlowK;

      const mainCol =
        lit > 0.35
          ? '#fda4af'
          : skyMode === 'sunset' && isExtra
          ? i % 2 === 0
            ? '#fda4af'
            : '#fbcfe8'
          : i % 3 === 0
          ? '#f472b6'
          : '#fbcfe8';
      const hiCol = lit > 0.25 ? '#fef08a' : skyMode === 'sunset' && isExtra ? '#fef08a' : '#fff1f2';
      const baseAlpha = skyMode === 'night' ? 0.64 : isExtra ? 0.78 : 0.88;
      const alpha = Math.min(0.98, baseAlpha + lit * 0.28);

      if (lit > 0.28) {
        pRect(ctx, drawX - 2, py - 2, 9, 8, '#fde68a', lit * 0.24);
        pRect(ctx, drawX - 1, py - 1, 7, 6, '#fef9c3', lit * 0.32);
      }
      drawBlossomPetal(ctx, drawX, py, t * (isExtra ? 2.7 : 3.4) + i, mainCol, hiCol, alpha);
    }
  } else if (season === 'summer') {
    // ZERO sakura petals in Summer! Lush evening fireflies & drifting emerald hazakura leaves
    const ffCount = skyMode === 'day' ? 6 : 16;
    for (let i = 0; i < ffCount; i++) {
      const h1 = hash2d(i, 613);
      const h2 = hash2d(i, 614);
      const fx = 140 + h1 * 980 + Math.sin(t * (0.7 + h2 * 0.5) + i * 2.1) * 32;
      const fy = 260 + h2 * 280 + Math.cos(t * (0.85 + h1 * 0.5) + i * 1.7) * 18;
      const wave = 0.5 + 0.5 * Math.sin(t * (1.8 + h1 * 1.6) + i * 2.2);
      const pulse = wave * wave;
      if (skyMode === 'day') {
        pRect(ctx, fx, fy, 2, 2, '#d9f99d', 0.45 * pulse);
      } else {
        drawFirefly(ctx, fx, fy, pulse, '#fef9c3', i % 2 === 0 ? '163, 230, 53' : '253, 224, 71');
      }
    }
    for (let i = 0; i < 12; i++) {
      const h1 = hash2d(i, 615);
      const h2 = hash2d(i, 616);
      const lx = (((h1 * HIRES_W - t * (18 + h2 * 16)) % (HIRES_W + 60)) + (HIRES_W + 60)) % (HIRES_W + 60) - 30;
      const ly = ((h2 * 520 + t * (11 + h1 * 10)) % 560) + 90;
      const sway = Math.sin(t * 2.1 + i * 1.6) * 12;
      pRect(ctx, lx + sway, ly, 4, 2, i % 2 === 0 ? '#22c55e' : '#4ade80', skyMode === 'night' ? 0.55 : 0.85);
    }
  } else if (season === 'autumn') {
    // Replace sakura petals with rich tumbling crimson maple & golden ginkgo leaves catching warm lantern glow!
    const leafCount = skyMode === 'night' ? 28 : 38;
    for (let i = 0; i < leafCount; i++) {
      const h1 = hash2d(i, 611);
      const h2 = hash2d(i, 612);
      const speedX = 20 + h2 * 22;
      const speedY = 14 + h1 * 14;
      const lx =
        (((h1 * HIRES_W - t * speedX) % (HIRES_W + 60)) + (HIRES_W + 60)) % (HIRES_W + 60) - 30;
      const ly = ((h2 * 560 + t * speedY) % 590) + 65;
      const sway = Math.sin(t * 2.1 + i * 1.7) * 16;
      const col = AUTUMN_LEAF_COLS[i % AUTUMN_LEAF_COLS.length];
      const alpha = skyMode === 'night' ? 0.72 : 0.94;
      drawAutumnLeaf(ctx, lx + sway, ly, t * 2.9 + i * 1.4, col, i % 3 === 1, alpha);
    }
  } else {
    // Winter Snow Onsen: swirling frost crystals & lantern-lit snowflakes dancing in the warm steam updraft!
    for (let i = 0; i < ONSEN_SWIRL_BLOSSOMS.length; i++) {
      const b = ONSEN_SWIRL_BLOSSOMS[i];
      const spanX = 760;
      const spanY = 390;
      const baseX = ((((b.x0 - t * b.speedX * 0.72) % spanX) + spanX) % spanX) + 120;
      const baseY = ((((b.y0 + t * b.speedY * 1.25) % spanY) + spanY) % spanY) + 165;
      const swirlA = t * 1.25 + b.phase;
      const sx = Math.round(baseX + Math.cos(swirlA) * (b.swirlRx * 0.75));
      const sy = Math.round(baseY + Math.sin(swirlA * 1.3) * (b.swirlRy * 0.75));
      const nearLantern = sy > 240 && sy < 455 && sx > 210 && sx < 670;
      const cCol = nearLantern && skyMode !== 'day' ? '#fef3c7' : '#e0f2fe';
      const a = skyMode === 'night' ? 0.88 : 0.82;
      pRect(ctx, sx - 1, sy, 3, 1, cCol, a);
      pRect(ctx, sx, sy - 1, 1, 3, cCol, a);
      pRect(ctx, sx, sy, 1, 1, '#ffffff', a);
    }
  }
  ctx.globalAlpha = 1;
}

function renderMarketEcology(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  t: number,
  season: TownSeason
): void {
  const nightGlow =
    (skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.88 : 0.42) *
    (season === 'winter' ? 1.16 : 1.0);

  // 1a. Gently swaying warm radial-gradient paper-lantern glow halos along the upper market garland
  //     (exact 1280x720 sync with drawNightMarketScene's top festival garland, vivid in sunset & night)
  for (let i = 0; i < MARKET_UPPER_LANTERN_XS.length; i++) {
    const baseX = MARKET_UPPER_LANTERN_XS[i];
    const baseY = 64 + Math.sin((baseX / HIRES_W) * Math.PI) * 56 + 20;
    const sway = Math.sin(t * 1.14 + i * 0.85) * 2.8;
    const bob = Math.sin(t * 2.15 + i * 0.85) * 2.0;
    const gx = baseX + sway;
    const gy = baseY + bob;
    const isGold = i % 3 === 1;
    const isPink = i % 3 === 2;
    const flick = 0.92 + 0.08 * Math.sin(t * 5.6 + i * 1.7);
    const radius = (skyMode === 'day' ? 56 : 88) * flick;

    drawRadialGlow(
      ctx,
      gx,
      gy,
      radius,
      isGold
        ? `rgba(254, 240, 138, ${(0.38 * nightGlow * flick).toFixed(3)})`
        : isPink
        ? `rgba(251, 207, 232, ${(0.34 * nightGlow * flick).toFixed(3)})`
        : `rgba(251, 146, 60, ${(0.36 * nightGlow * flick).toFixed(3)})`,
      isGold
        ? `rgba(250, 204, 21, ${(0.14 * nightGlow * flick).toFixed(3)})`
        : isPink
        ? `rgba(236, 72, 153, ${(0.12 * nightGlow * flick).toFixed(3)})`
        : `rgba(239, 68, 68, ${(0.12 * nightGlow * flick).toFixed(3)})`,
      'rgba(239, 68, 68, 0)'
    );
    if (skyMode !== 'day') {
      pRect(ctx, gx - 2, gy - 2, 4, 4, '#fef9c3', 0.36 * nightGlow * flick);
    }
  }

  // Warm swaying radial halos around Stall 1's hanging corner paper lanterns
  for (let i = 0; i < MARKET_STALL_CORNER_LANTERNS.length; i++) {
    const cl = MARKET_STALL_CORNER_LANTERNS[i];
    const sway = Math.sin(t * 1.14 + cl.ph) * 2.8;
    const bob = Math.sin(t * 2.0 + cl.ph) * 2.0;
    const flick = 0.93 + 0.07 * Math.sin(t * 6.1 + cl.ph);
    drawRadialGlow(
      ctx,
      cl.x + sway,
      cl.y + bob,
      74 * flick,
      `rgba(254, 215, 170, ${(0.34 * nightGlow * flick).toFixed(3)})`,
      `rgba(239, 68, 68, ${(0.12 * nightGlow * flick).toFixed(3)})`,
      'rgba(239, 68, 68, 0)'
    );
  }

  // 1b. Swaying & gently bobbing red & gold pixel festival lanterns strung on mid-upper catenary wire
  ctx.save();
  ctx.strokeStyle = 'rgba(41, 22, 16, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= HIRES_W; x += 32) {
    const sag1 = Math.sin((x / (HIRES_W * 0.5)) * Math.PI) * 34;
    const y = 132 + Math.abs(sag1);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  const lanternCount = 9;
  for (let i = 0; i < lanternCount; i++) {
    const frac = (i + 0.5) / lanternCount;
    const anchorX = 64 + frac * (HIRES_W - 128);
    const anchorY = 132 + Math.abs(Math.sin((anchorX / (HIRES_W * 0.5)) * Math.PI) * 34);
    const sway = Math.sin(t * 1.9 + i * 0.95) * 4.5;
    const bob = Math.sin(t * 2.3 + i * 1.15) * 2.0;
    const lx = Math.round(anchorX + sway);
    const ly = Math.round(anchorY + 12 + bob);
    const isGold = i % 3 === 1;
    const flick = 0.94 + 0.06 * Math.sin(t * 5.2 + i * 2.1);

    // Warm bobbing radial-gradient halo pool cast around & below lantern
    drawRadialGlow(
      ctx,
      lx,
      ly + 12,
      (skyMode === 'day' ? 76 : 106) * flick,
      isGold
        ? `rgba(254, 240, 138, ${(0.38 * nightGlow * flick).toFixed(3)})`
        : `rgba(251, 146, 60, ${(0.36 * nightGlow * flick).toFixed(3)})`,
      isGold
        ? `rgba(250, 204, 21, ${(0.14 * nightGlow * flick).toFixed(3)})`
        : `rgba(239, 68, 68, ${(0.12 * nightGlow * flick).toFixed(3)})`,
      'rgba(239, 68, 68, 0)'
    );

    // Hanging cord
    pRect(ctx, anchorX, anchorY, 1, 11 + Math.round(bob), '#29150e', 0.9);
    // Lantern top & bottom gold caps
    pRect(ctx, lx - 5, ly - 1, 10, 3, '#f59e0b', 0.96);
    pRect(ctx, lx - 5, ly + 17, 10, 3, '#f59e0b', 0.96);
    // Rounded crisp pixel lantern body
    pRect(ctx, lx - 8, ly + 2, 16, 15, isGold ? '#d97706' : '#b91c1c', 0.96);
    pRect(ctx, lx - 6, ly + 1, 12, 17, isGold ? '#facc15' : '#ef4444', 0.96);
    // Glowing inner core
    pRect(ctx, lx - 4, ly + 4, 8, 11, isGold ? '#fef9c3' : '#fde047', 0.85 * flick);
    pRect(ctx, lx - 2, ly + 6, 4, 7, '#ffffff', 0.55 * flick);
    // Dark horizontal ribs
    pRect(ctx, lx - 7, ly + 6, 14, 1, '#7c2d12', 0.45);
    pRect(ctx, lx - 7, ly + 12, 14, 1, '#7c2d12', 0.45);
    // Dangling golden tassel swaying slightly behind
    const tasselShift = Math.round(sway * 0.45);
    pRect(ctx, lx + tasselShift, ly + 20, 2, 7, '#facc15', 0.92);
    pRect(ctx, lx + tasselShift - 1, ly + 26, 4, 2, '#f59e0b', 0.88);
  }

  // 1c. Colorful rippling festival triangle bunting strung gracefully beneath the lanterns!
  {
    ctx.save();
    ctx.strokeStyle = 'rgba(51, 35, 28, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 24; x <= HIRES_W - 24; x += 28) {
      const sag = Math.sin(((x - 24) / (HIRES_W - 48)) * Math.PI) * 28;
      const y = 178 + sag;
      if (x === 24) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    const buntingCount = 26;
    for (let b = 0; b < buntingCount; b++) {
      const u = (b + 0.5) / buntingCount;
      const bx = Math.round(24 + u * (HIRES_W - 48));
      const by = Math.round(178 + Math.sin(u * Math.PI) * 28);
      const col = MARKET_BUNTING_COLS[b % MARKET_BUNTING_COLS.length];
      const w1 = Math.sin(t * 5.0 - b * 0.55);
      const w2 = Math.sin(t * 7.6 - b * 0.9);
      const s1 = Math.round(w1 * 1.5);
      const s2 = Math.round(w1 * 2.6 + w2 * 1.0);
      const s3 = Math.round(w1 * 3.5 + w2 * 1.4);
      const bA = skyMode === 'night' ? 0.86 : 0.94;
      pRect(ctx, bx - 6, by + 1, 12, 3, col, bA);
      pRect(ctx, bx - 4 + s1, by + 4, 8, 3, col, bA);
      pRect(ctx, bx - 2 + s2, by + 7, 5, 3, col, bA * 0.92);
      pRect(ctx, bx - 1 + s3, by + 10, 2, 2, col, bA * 0.88);
      pRect(ctx, bx - 5, by + 1, 7, 1, '#ffffff', bA * 0.35);
    }
  }

  // 2. Rising savory ramen / broth & street-snack steam curls above Stall 1 (extra-rich billowing steam in Winter!)
  const foodSteamBoost = season === 'winter' ? 1.52 : 1.0;
  const foodSteamHeightMul = season === 'winter' ? 1.24 : 1.0;
  for (let i = 0; i < MARKET_FOOD_STEAM_ORIGINS.length; i++) {
    const origin = MARKET_FOOD_STEAM_ORIGINS[i];
    // Multi-segment aromatic S-curve steam wisps (4 staggered curls per bowl/kettle, 5 in winter)
    const curlCount = season === 'winter' ? 5 : 4;
    for (let k = 0; k < curlCount; k++) {
      const prog = (t * 0.28 + origin.phase + k / curlCount) % 1;
      const env = Math.sin(prog * Math.PI);
      if (env <= 0.05) continue;
      for (let seg = 0; seg < 5; seg++) {
        const sp = prog + seg * 0.055;
        if (sp >= 1) continue;
        const se = Math.sin(sp * Math.PI);
        const sx =
          origin.x +
          Math.sin(sp * 8.6 + i * 1.9 + k * 2.2) * (5 + sp * 8.5) +
          sp * 6;
        const sy = origin.y - sp * origin.height * foodSteamHeightMul;
        const sw = (season === 'winter' ? 5.8 : 4.5) + sp * 9.5 - seg * 0.55;
        const sh = 3 + sp * 3.4;
        const a = Math.min(0.54, se * (0.28 - seg * 0.036) * (skyMode === 'day' ? 0.88 : 1.05) * foodSteamBoost);
        pRect(ctx, sx - sw * 0.5, sy, sw, sh, '#fff7ed', a);
        if (seg < 2) {
          pRect(ctx, sx - sw * 0.26, sy - 1, sw * 0.52, 2, '#fef3c7', a * 0.86);
        }
      }
    }
  }

  // 3. Subtle twinkling neon / pixel signage highlights across all 3 stalls & distant alley signs
  const stepTick = Math.floor(t * 7);

  // 3a. Stall 1 Ramen signboard brass corner & warm rim sparkles (x: 142..374, y: 256..292)
  const s1Tw = 0.5 + 0.5 * Math.sin(t * 3.1);
  if (s1Tw > 0.58) {
    drawPixelSparkle(ctx, 151, 265, 2.5, '#fde047', '#ffffff', (s1Tw - 0.5) * 1.6 * nightGlow);
    drawPixelSparkle(ctx, 365, 283, 2.5, '#fde047', '#ffffff', (s1Tw - 0.5) * 1.5 * nightGlow);
  }

  // 3b. Stall 2 Gachapon neon marquee twinkle highlights (502..754, y: 226 & 266) + dome glass glints
  for (let b = 0; b < 8; b++) {
    const bx = 516 + b * 30;
    const topHot = (b + stepTick) % 4 === 0;
    const botHot = (b + stepTick + 2) % 4 === 0;
    if (topHot) {
      drawPixelSparkle(ctx, bx, 228, 3, b % 2 === 0 ? '#fde047' : '#f472b6', '#ffffff', 0.82 * nightGlow);
    }
    if (botHot) {
      drawPixelSparkle(ctx, bx + 12, 268, 2.5, b % 2 === 0 ? '#38bdf8' : '#4ade80', '#ffffff', 0.76 * nightGlow);
    }
  }
  for (let g = 0; g < MARKET_GACHA_DOME_XS.length; g++) {
    const domeTw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.5 + g * 2.1), 3);
    if (domeTw > 0.42) {
      drawPixelSparkle(ctx, MARKET_GACHA_DOME_XS[g] - 18, 332, 2.5, '#e0f2fe', '#ffffff', domeTw * 0.75);
    }
  }

  // 3c. Stall 3 Arcade pavilion cyan/magenta neon roof strips (y: 268, 288) & vertical neon tube pillars (x: 846, 1150)
  for (let k = 0; k < 16; k++) {
    const bx = 842 + k * 20;
    const active = (k + stepTick) % 4 === 0;
    const col = MARKET_NEON_PALETTE[(k + Math.floor(t * 2)) % MARKET_NEON_PALETTE.length];
    pRect(ctx, bx, 288, 10, 2, col, active ? 0.92 : 0.28 * nightGlow);
    if (active) {
      drawPixelSparkle(ctx, bx + 5, 289, 3, col, '#ffffff', 0.85 * (0.5 + 0.5 * nightGlow));
    }
    if ((k + stepTick + 2) % 5 === 0 && bx >= 852 && bx <= 1140) {
      drawPixelSparkle(ctx, bx + 4, 270, 2.5, '#f472b6', '#ffffff', 0.78 * nightGlow);
    }
  }
  for (let k = 0; k < 8; k++) {
    const by = 304 + k * 20;
    const active = (k + stepTick + 2) % 3 === 0;
    pRect(ctx, 847, by, 2, 8, '#22d3ee', active ? 0.92 : 0.24 * nightGlow);
    pRect(ctx, 1151, by, 2, 8, '#f472b6', active ? 0.92 : 0.24 * nightGlow);
    if (active && k % 2 === 0) {
      drawPixelSparkle(ctx, 848, by + 4, 2, '#67e8f9', '#ffffff', 0.72 * nightGlow);
      drawPixelSparkle(ctx, 1152, by + 4, 2, '#fbcfe8', '#ffffff', 0.72 * nightGlow);
    }
  }
  // Distant vertical neon signs asynchronous pulse glints
  for (let d = 0; d < MARKET_DISTANT_NEON_SIGNS.length; d++) {
    const dn = MARKET_DISTANT_NEON_SIGNS[d];
    const pulse = 0.4 + 0.6 * Math.sin(t * 3.4 + dn.ph);
    if (pulse > 0.62) {
      drawPixelSparkle(ctx, dn.x, dn.y, 2.5, dn.col, '#ffffff', (pulse - 0.5) * 1.4 * nightGlow);
    }
  }

  // 3d. Animated pulsing neon RGB equalizer bars flanking the Night Arcade booth header (x=868..898 & 1100..1130, y=240..268)
  {
    const eqLeftX = 870;
    const eqRightX = 1098;
    const eqBaseY = 266;
    const eqBars = 5;
    for (let side = 0; side < 2; side++) {
      const startX = side === 0 ? eqLeftX : eqRightX;
      // Dark recessed equalizer panel frame
      pRect(ctx, startX - 3, eqBaseY - 26, eqBars * 6 + 4, 28, '#09090b', 0.88);
      for (let b = 0; b < eqBars; b++) {
        const bx = startX + b * 6;
        const beat =
          0.25 +
          0.45 * (0.5 + 0.5 * Math.sin(t * (7.2 + b * 1.3) + side * 2.1 + b * 0.9)) +
          0.3 * (0.5 + 0.5 * Math.cos(t * (11.5 - b * 1.1) + b * 1.7));
        const litSegs = Math.max(1, Math.min(6, Math.round(beat * 6)));
        for (let seg = 0; seg < litSegs; seg++) {
          const sy = eqBaseY - 4 - seg * 4;
          const segCol = MARKET_ARCADE_EQ_COLS[(b + seg) % MARKET_ARCADE_EQ_COLS.length];
          pRect(ctx, bx, sy, 4, 3, segCol, 0.94);
          if (seg === litSegs - 1) {
            pRect(ctx, bx, sy, 4, 1, '#ffffff', 0.85);
          }
        }
      }
    }
    // Subtle neon pulse halo behind equalizer speakers
    const eqPulse = 0.75 + 0.25 * Math.sin(t * 8.4);
    drawRadialGlow(
      ctx,
      884,
      254,
      36 * eqPulse,
      `rgba(34, 211, 238, ${(0.22 * nightGlow * eqPulse).toFixed(3)})`,
      'rgba(168, 85, 247, 0.08)',
      'rgba(168, 85, 247, 0)'
    );
    drawRadialGlow(
      ctx,
      1112,
      254,
      36 * eqPulse,
      `rgba(244, 63, 94, ${(0.22 * nightGlow * eqPulse).toFixed(3)})`,
      'rgba(250, 204, 21, 0.08)',
      'rgba(250, 204, 21, 0)'
    );
  }

  // 3e. Sparkling starlight golden mist & shimmering water ripples rising around the Starlight Fountain (756, 600)
  {
    const fx = 756;
    const fy = 600;
    const fPulse = 0.86 + 0.14 * Math.sin(t * 3.1);
    // Warm golden-aqua luminous mist pool cradling the fountain
    drawRadialGlow(
      ctx,
      fx,
      fy - 18,
      116 * fPulse,
      `rgba(254, 240, 138, ${(0.22 * (0.65 + 0.35 * nightGlow) * fPulse).toFixed(3)})`,
      `rgba(103, 232, 249, ${(0.11 * (0.65 + 0.35 * nightGlow) * fPulse).toFixed(3)})`,
      'rgba(103, 232, 249, 0)'
    );
    // Concentric expanding starlight fountain basin ripple rings
    for (let r = 0; r < 2; r++) {
      const rp = (t * 0.55 + r * 0.5) % 1;
      drawPixelEllipseRing(
        ctx,
        fx,
        fy + 6,
        18 + rp * 54,
        5 + rp * 16,
        r === 0 ? '#fef08a' : '#67e8f9',
        (1 - rp) * 0.58 * (0.6 + 0.4 * nightGlow)
      );
    }
    // 22 rising sparkling starlight golden mist motes & 4-point star glints
    for (let i = 0; i < MARKET_FOUNTAIN_MIST.length; i++) {
      const m = MARKET_FOUNTAIN_MIST[i];
      const prog = (t * m.speed + m.phase) % 1;
      const env = Math.sin(prog * Math.PI);
      if (env <= 0.05) continue;
      const mx = fx + m.ox * (1 - prog * 0.25) + Math.sin(prog * 7.2 + i * 1.9 + t * 1.1) * m.swirl;
      const my = fy + 4 - prog * m.riseH;
      const a = env * (0.68 + 0.32 * nightGlow);
      if (m.isStar) {
        drawPixelSparkle(
          ctx,
          mx,
          my,
          2.2 + env * 2.2,
          i % 2 === 0 ? '#fde047' : '#67e8f9',
          '#ffffff',
          a * 0.92
        );
      } else {
        const col = i % 3 === 1 ? '#fef9c3' : '#a5f3fc';
        pRect(ctx, mx - 2, my - 1, 5, 3, col, a * 0.28);
        pRect(ctx, mx, my, 2, 2, col, a * 0.82);
      }
    }
  }

  // Soft neon ambient bounce & subtle shimmering cobble reflections at sunset/night
  if (skyMode !== 'day') {
    drawRadialGlow(
      ctx,
      1000,
      362,
      152,
      `rgba(34, 211, 238, ${(0.13 * nightGlow).toFixed(3)})`,
      `rgba(244, 63, 94, ${(0.07 * nightGlow).toFixed(3)})`,
      'rgba(168, 85, 247, 0)'
    );
    // Subtle shimmering cobblestone wet-light specular bars beneath stalls
    for (let r = 0; r < 6; r++) {
      const rx = 140 + r * 195 + Math.sin(t * 1.8 + r * 1.4) * 8;
      const ry = 504 + (r % 3) * 18;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.9 + r * 1.7));
      const cCol = r < 2 ? '#fde047' : r < 4 ? '#f472b6' : '#22d3ee';
      pRect(ctx, rx, ry, 14 + tw * 10, 1, cCol, tw * 0.32 * nightGlow);
    }
  }

  // 4. Occasional festive drifting gold sparkles & colorful market celebration glints
  for (let i = 0; i < 26; i++) {
    const h1 = hash2d(i, 641);
    const h2 = hash2d(i, 642);
    const isGoldDrift = i >= 16;
    const prog = (t * (isGoldDrift ? 0.16 + h1 * 0.1 : 0.22 + h1 * 0.16) + h2) % 1;
    const sx =
      90 +
      h1 * 1100 +
      Math.sin(t * (isGoldDrift ? 1.5 : 2.1) + i * 1.9) * (isGoldDrift ? 26 : 18);
    const sy = (isGoldDrift ? 450 : 490) - prog * (isGoldDrift ? 320 : 260);
    const tw = Math.sin(prog * Math.PI) * (0.5 + 0.5 * Math.sin(t * (isGoldDrift ? 4.8 : 6.5) + i * 2.3));
    if (tw > 0.16) {
      const col = isGoldDrift
        ? i % 2 === 0
          ? '#fde047'
          : '#fef08a'
        : MARKET_SPARK_COLS[i % MARKET_SPARK_COLS.length];
      drawPixelSparkle(
        ctx,
        sx,
        sy,
        (isGoldDrift ? 2.5 : 2) + tw * 3.5,
        col,
        '#ffffff',
        tw * (0.58 + 0.42 * nightGlow)
      );
      if (isGoldDrift && tw > 0.62) {
        pRect(ctx, sx - 2, sy + 5, 2, 2, '#f59e0b', tw * 0.42 * nightGlow);
      }
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Crisp pixel-art tumbling maple or ginkgo autumn leaf (zero blur filters, zero allocations).
 */
function drawAutumnLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tumblePhase: number,
  color: string,
  isGinkgo: boolean,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const tilt = Math.sin(tumblePhase);
  const hiCol = isGinkgo ? '#fef9c3' : '#fde68a';
  const stemCol = '#78350f';

  ctx.globalAlpha = alpha;
  if (isGinkgo) {
    // Fan-shaped pixel ginkgo leaf with subtle top notch & tiny stem
    ctx.fillStyle = color;
    if (tilt >= 0) {
      ctx.fillRect(rx, ry, 2, 2);
      ctx.fillRect(rx + 3, ry, 2, 2);
      ctx.fillRect(rx + 1, ry + 1, 3, 2);
      ctx.fillRect(rx + 2, ry + 3, 1, 1);
      ctx.fillStyle = hiCol;
      ctx.fillRect(rx + 1, ry + 1, 1, 1);
      ctx.fillStyle = stemCol;
      ctx.fillRect(rx + 2, ry + 4, 1, 2);
    } else {
      ctx.fillRect(rx + 1, ry, 4, 2);
      ctx.fillRect(rx, ry + 2, 3, 2);
      ctx.fillStyle = hiCol;
      ctx.fillRect(rx + 2, ry, 2, 1);
      ctx.fillStyle = stemCol;
      ctx.fillRect(rx + 4, ry + 2, 2, 1);
    }
  } else {
    // Multi-lobed pixel maple leaf silhouette
    ctx.fillStyle = color;
    if (tilt > 0.25) {
      ctx.fillRect(rx + 2, ry, 2, 1);
      ctx.fillRect(rx, ry + 1, 6, 2);
      ctx.fillRect(rx + 1, ry + 3, 4, 2);
      ctx.fillStyle = hiCol;
      ctx.fillRect(rx + 2, ry + 1, 1, 1);
      ctx.fillStyle = stemCol;
      ctx.fillRect(rx + 2, ry + 5, 1, 1);
    } else if (tilt < -0.25) {
      ctx.fillRect(rx + 1, ry, 4, 2);
      ctx.fillRect(rx, ry + 2, 6, 2);
      ctx.fillRect(rx + 2, ry + 4, 2, 1);
      ctx.fillStyle = hiCol;
      ctx.fillRect(rx + 3, ry + 2, 1, 1);
      ctx.fillStyle = stemCol;
      ctx.fillRect(rx + 3, ry - 1, 1, 1);
    } else {
      // Narrow edge-on tumble frame
      ctx.fillRect(rx + 1, ry + 1, 5, 2);
      ctx.fillRect(rx + 2, ry, 2, 4);
      ctx.fillStyle = hiCol;
      ctx.fillRect(rx + 2, ry + 1, 2, 1);
    }
  }
}

/**
 * Native 1280x720 4-Season Atmospheric Engine layer for the outdoor overworld.
 * Strictly crisp pixel art, zero blur filters, zero per-frame allocations.
 */
function renderOutdoorSeasonAtmosphere(
  ctx: CanvasRenderingContext2D,
  zone: HiResOutdoorZone,
  skyMode: HiResSkyMode,
  season: TownSeason,
  t: number
): void {
  if (season === 'spring') {
    // 1. Crisp notched 5-petal pink sakura blossoms drifting across ALL 6 outdoor zones!
    const bSpanX = HIRES_W + 90;
    const bSpanY = HIRES_H + 80;
    const bCount = zone === 'hotspring' ? 6 : SPRING_NOTCHED_BLOSSOMS.length;
    const skyScale = skyMode === 'night' ? 0.58 : skyMode === 'sunset' ? 0.86 : 0.92;
    const hiCol = skyMode === 'sunset' ? '#fef08a' : '#fff1f2';

    for (let i = 0; i < bCount; i++) {
      const b = SPRING_NOTCHED_BLOSSOMS[i];
      const rawX = b.x0 - t * b.speedX;
      const bx = (((rawX % bSpanX) + bSpanX) % bSpanX) - 45 + Math.sin(t * b.swaySpd + b.phase) * b.swayAmp;
      const by = (((b.y0 + t * b.speedY) % bSpanY) + bSpanY) % bSpanY - 40;
      const col = i % 2 === 0 ? '#fbcfe8' : '#f9a8d4';
      drawNotchedSakuraBlossom(ctx, bx, by, t * b.rotSpd + b.phase, b.scale, col, hiCol, '#f59e0b', 0.86 * skyScale);
    }

    // 2. Soft drifting pink/white pixel cherry-blossom petals across every outdoor zone
    const spanX = HIRES_W + 80;
    const spanY = HIRES_H + 60;
    const count = zone === 'hotspring' ? 14 : SPRING_PETALS.length;

    for (let i = 0; i < count; i++) {
      const p = SPRING_PETALS[i];
      const rawX = p.x0 - t * p.speedX;
      const px = (((rawX % spanX) + spanX) % spanX) - 40 + Math.sin(t * p.swaySpd + p.phase) * p.swayAmp;
      const py = (((p.y0 + t * p.speedY) % spanY) + spanY) % spanY - 30;
      const col = SPRING_PETAL_COLS[p.colIdx];
      const alpha = (p.small ? 0.62 : 0.82) * skyScale;

      if (p.small) {
        const flip = Math.sin(t * p.tumbleSpd + p.phase) >= 0;
        pRect(ctx, px, py, flip ? 3 : 2, 2, col, alpha);
        pRect(ctx, px + (flip ? 1 : 0), py, 1, 1, hiCol, alpha);
      } else {
        drawBlossomPetal(ctx, px, py, t * p.tumbleSpd + p.phase, col, hiCol, alpha);
      }
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (season === 'summer') {
    // 1. Extra warm emerald-gold pulsing fireflies (vivid in sunset & night, gentle glints in day)
    const ffCount = skyMode === 'day' ? 8 : SUMMER_FIREFLIES.length;
    const ffIntensity = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.84 : 0.34;

    for (let i = 0; i < ffCount; i++) {
      const f = SUMMER_FIREFLIES[i];
      const pal = SUMMER_FIREFLY_PALETTES[f.palIdx];
      const fx = f.baseX + Math.sin(t * f.speedX + f.phase) * f.rx;
      const fy = f.baseY + Math.cos(t * f.speedY + f.phase * 1.3) * f.ry;
      const wave = 0.5 + 0.5 * Math.sin(t * f.pulseSpd + f.phase);
      const pulse = wave * wave;
      const a = (0.2 + 0.8 * pulse) * ffIntensity;

      if (skyMode === 'day') {
        pRect(ctx, fx, fy, 2, 2, pal.mid, a * 0.85);
        pRect(ctx, fx, fy, 1, 1, '#ffffff', a);
      } else {
        // Crisp layered pixel firefly halo (zero blur filters, zero gradient allocation)
        pRect(ctx, fx - 3, fy - 3, 8, 8, pal.outer, a * 0.16);
        pRect(ctx, fx - 1, fy - 1, 4, 4, pal.mid, a * 0.48);
        pRect(ctx, fx, fy, 2, 2, pal.core, a * 0.95);
        if (pulse > 0.72) {
          drawPixelSparkle(ctx, fx, fy, 3, pal.sparkle, '#ffffff', (pulse - 0.72) * 2.6 * ffIntensity);
        }
      }
    }

    // 2. Shimmering air-pollen glints & sunlit lens-mote sparkles
    const spanX = HIRES_W + 60;
    const pollenScale = skyMode === 'day' ? 0.72 : skyMode === 'sunset' ? 0.88 : 0.64;

    for (let i = 0; i < SUMMER_AIR_POLLEN.length; i++) {
      const m = SUMMER_AIR_POLLEN[i];
      const rawX = m.x0 + t * m.speedX;
      const mx = (((rawX % spanX) + spanX) % spanX) - 30;
      const my = m.y0 + Math.sin(t * m.bobSpd + m.phase) * m.bobAmp;
      const tw = 0.5 + 0.5 * Math.sin(t * m.glintSpd + m.phase);
      const glint = tw * tw;
      const col = SUMMER_POLLEN_COLS[m.colIdx];

      if (skyMode === 'day' && m.isLensMote) {
        // Subtle sunlit lens-mote pixel cross sparkle
        if (glint > 0.32) {
          drawPixelSparkle(ctx, mx, my, 2 + glint * 2, '#fef08a', '#ffffff', (glint - 0.32) * 0.95);
        } else {
          pRect(ctx, mx, my, 2, 2, '#fef9c3', 0.28);
        }
      } else {
        const sz = m.isLensMote ? 2 : 1;
        pRect(ctx, mx, my, sz, sz, col, (0.2 + glint * 0.62) * pollenScale);
        if (glint > 0.82) {
          drawPixelSparkle(ctx, mx, my, 2, col, '#ffffff', (glint - 0.82) * 3.4 * pollenScale);
        }
      }
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (season === 'autumn') {
    // 1. Warm subtle golden-amber seasonal light veil (strictly alpha <= 0.055)
    const veilAlpha = skyMode === 'sunset' ? 0.052 : skyMode === 'day' ? 0.044 : 0.024;
    pRect(ctx, 0, 0, HIRES_W, HIRES_H, '#f59e0b', veilAlpha);

    // 2. 28 multi-tone pixel maple & ginkgo leaves tumbling with gentle sinusoidal sway
    const spanX = HIRES_W + 90;
    const spanY = HIRES_H + 80;
    const leafAlpha = skyMode === 'night' ? 0.66 : skyMode === 'sunset' ? 0.92 : 0.88;

    for (let i = 0; i < AUTUMN_LEAVES.length; i++) {
      const leaf = AUTUMN_LEAVES[i];
      const rawX = leaf.x0 + t * leaf.speedX;
      const lx =
        (((rawX % spanX) + spanX) % spanX) - 45 + Math.sin(t * leaf.swaySpd + leaf.phase) * leaf.swayAmp;
      const ly =
        (((leaf.y0 + t * leaf.speedY) % spanY) + spanY) % spanY -
        40 +
        Math.cos(t * (leaf.swaySpd * 0.8) + leaf.phase) * 5;
      const col = AUTUMN_LEAF_COLS[leaf.colIdx];
      drawAutumnLeaf(ctx, lx, ly, t * leaf.tumbleSpd + leaf.phase, col, leaf.isGinkgo, leafAlpha);
    }
    ctx.globalAlpha = 1;
    return;
  }

  // Winter: subtle frosty ice-blue starlight shimmer along upper horizon + 48 multi-depth crisp pixel snowflakes
  const frostVeilAlpha = skyMode === 'night' ? 0.032 : skyMode === 'sunset' ? 0.02 : 0.026;
  pRect(ctx, 0, 0, HIRES_W, HIRES_H, '#bae6fd', frostVeilAlpha);

  // 1. Frosty ice-blue starlight shimmer along the upper horizon (y: 18..162)
  const shimmerBoost = skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.72 : 0.56;
  for (let band = 0; band < 3; band++) {
    const by = 38 + band * 34;
    const waveA = (0.024 + 0.016 * Math.sin(t * 0.75 + band * 1.9)) * shimmerBoost;
    pRect(ctx, 0, by, HIRES_W, 2, band === 1 ? '#e0f2fe' : '#7dd3fc', waveA);
  }
  for (let i = 0; i < WINTER_HORIZON_GLINTS.length; i++) {
    const g = WINTER_HORIZON_GLINTS[i];
    const tw = 0.5 + 0.5 * Math.sin(t * g.twSpd + g.phase);
    const sparkle = tw * tw;
    if (sparkle > 0.18) {
      drawPixelSparkle(
        ctx,
        g.x,
        g.y,
        g.arm,
        i % 2 === 0 ? '#7dd3fc' : '#bae6fd',
        '#ffffff',
        (sparkle - 0.12) * 0.85 * shimmerBoost
      );
    }
  }

  // 2. 68 multi-layer parallax crisp pixel snowflakes (5x5 6-point crystal stars, 3x3 cross-flakes, 2x2 mid flakes, 1x1 far powder)
  const spanX = HIRES_W + 80;
  const spanY = HIRES_H + 60;
  const snowBright = skyMode === 'night' ? 0.96 : skyMode === 'sunset' ? 0.9 : 0.88;

  for (let i = 0; i < WINTER_SNOWFLAKES.length; i++) {
    const f = WINTER_SNOWFLAKES[i];
    const rawX = f.x0 - t * f.speedX;
    const sx = Math.round(
      (((rawX % spanX) + spanX) % spanX) - 40 + Math.sin(t * f.swaySpd + f.phase) * f.swayAmp
    );
    const sy = Math.round((((f.y0 + t * f.speedY) % spanY) + spanY) % spanY - 30);

    if (f.depth === 3) {
      // Foreground crisp 5x5 6-point pixel crystal snowflake
      const a = 0.92 * snowBright;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(sx - 2, sy, 5, 1);
      ctx.fillRect(sx, sy - 2, 1, 5);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(sx - 1, sy - 1, 3, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, 1, 1);
      ctx.fillRect(sx - 2, sy - 1, 1, 1);
      ctx.fillRect(sx + 2, sy + 1, 1, 1);
    } else if (f.depth === 2) {
      // Near-mid crisp 3x3 pixel cross-flake
      const a = 0.88 * snowBright;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(sx - 1, sy, 3, 1);
      ctx.fillRect(sx, sy - 1, 1, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, 1, 1);
    } else if (f.depth === 1) {
      // Mid-depth crisp 2x2 pixel flake
      const a = 0.74 * snowBright;
      pRect(ctx, sx, sy, 2, 2, i % 3 === 0 ? '#e0f2fe' : '#ffffff', a);
    } else {
      // Far background crisp 1x1 powder pixel flake
      const a = (0.46 + 0.18 * (i % 2)) * snowBright;
      pRect(ctx, sx, sy, 1, 1, i % 2 === 0 ? '#e0f2fe' : '#bae6fd', a);
    }
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// EXPORT 1: renderOutdoorHiResOverlay
// ---------------------------------------------------------------------------

export function renderOutdoorHiResOverlay(
  ctx: CanvasRenderingContext2D,
  opts: OutdoorHiResOptions
): void {
  const { zone, skyMode, timeMs, musicPlaying, season = 'spring' } = opts;
  const t = timeMs * 0.001;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // 1. Sky & atmospheric lighting layer (season-aware!)
  renderOutdoorSkyLayer(ctx, zone, skyMode, timeMs, season);

  // 2. Zone-specific native 1280x720 living micro-ecology (season-aware!)
  switch (zone) {
    case 'pond':
      renderPondEcology(ctx, skyMode, t, season);
      break;
    case 'farm':
      renderFarmEcology(ctx, skyMode, t, season);
      break;
    case 'yard':
      renderYardEcology(ctx, skyMode, t, season);
      break;
    case 'station':
      renderStationEcology(ctx, skyMode, t, season);
      break;
    case 'hotspring':
      renderHotspringEcology(ctx, skyMode, t, season);
      break;
    case 'market':
      renderMarketEcology(ctx, skyMode, t, season);
      break;
  }

  // 3. 4-Season atmospheric pixel layer (spring / summer / autumn / winter)
  renderOutdoorSeasonAtmosphere(ctx, zone, skyMode, season, t);

  // 4. Gentle floating ambient music notes when BGM is playing outdoors
  if (musicPlaying) {
    for (let i = 0; i < 4; i++) {
      const prog = (t * 0.24 + i * 0.25) % 1;
      const nx = 1140 + (i % 2) * 44 + Math.sin(prog * 6 + i * 2) * 18;
      const ny = 152 - prog * 96;
      const alpha = Math.sin(prog * Math.PI) * 0.85;
      drawPixelMusicNote(
        ctx,
        nx,
        ny,
        i % 2 === 1,
        OUTDOOR_NOTE_COLS[i % OUTDOOR_NOTE_COLS.length],
        '#ffffff',
        alpha
      );
    }
  }

  // 5. Subtle crisp diorama edge framing
  drawCrispVignette(
    ctx,
    skyMode === 'night' ? '8, 12, 28' : skyMode === 'sunset' ? '40, 18, 28' : '18, 28, 22',
    skyMode === 'day' ? 0.11 : 0.15
  );

  ctx.restore();
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// INDOOR ROOM OVERLAY HELPERS (1280x720)
// ---------------------------------------------------------------------------

function renderLivingRoomOverlay(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  lampOn: boolean,
  fireOn: boolean,
  resting: boolean,
  t: number
): void {
  // 1. Crisper angled Bayer-dithered window sunbeams pouring through main window (x: 500..692, y: 88..244)
  const winPal = LIVING_WIN_PALS[skyMode];
  const shaftBreath = resting ? 0.65 : 0.92 + 0.08 * Math.sin(t * 0.7);
  ctx.save();
  ctx.globalAlpha = shaftBreath;
  // Twin windowpane shafts separated cleanly by the center mullion (x ~ 596)
  drawLightShaft(
    ctx,
    508,
    98,
    590,
    98,
    546,
    604,
    388,
    586,
    winPal.c0,
    winPal.c1,
    winPal.c2
  );
  drawLightShaft(
    ctx,
    602,
    98,
    684,
    98,
    662,
    616,
    556,
    606,
    winPal.c0,
    winPal.c1,
    winPal.c2
  );
  // Crisp Bayer-dithered pixel beam volume layered inside both angled shafts
  const ditherBeamA = (skyMode === 'night' ? 0.075 : 0.115) * shaftBreath;
  drawBayerLightShaft(ctx, 510, 102, 588, 102, 544, 594, 394, 578, winPal.ditherCol, ditherBeamA, 4);
  drawBayerLightShaft(ctx, 604, 102, 682, 102, 658, 606, 558, 596, winPal.ditherCol, ditherBeamA, 4);
  // Soft sunlit / moonlit reflection pool on the center rug
  drawRadialGlow(ctx, 530, 560, 132, winPal.floor, winPal.c1, winPal.c2);
  ctx.restore();

  // 28 lazily drifting golden dust specks illuminated inside the window light shaft
  for (let i = 0; i < 28; i++) {
    const h1 = hash2d(i, 701);
    const h2 = hash2d(i, 702);
    const depth = ((h2 + t * (0.018 + h1 * 0.012)) % 0.92) + 0.04;
    const leftEdge = 508 - depth * 116;
    const rightEdge = 684 - depth * 22;
    const baseX = leftEdge + h1 * (rightEdge - leftEdge);
    const baseY = 110 + depth * 462;
    const mx = baseX + Math.sin(t * (0.52 + h1 * 0.42) + i * 2.1) * 14;
    const my = baseY + Math.cos(t * (0.42 + h2 * 0.38) + i * 1.6) * 10;
    const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 2.5));
    const fadeY = Math.sin(depth * Math.PI);
    const a = tw * fadeY * (resting ? 0.45 : 0.8);
    const sz = i % 3 === 0 ? 2 : 1;
    pRect(ctx, mx, my, sz, sz, winPal.mote, a);
    if (i % 6 === 0 && tw > 0.78 && !resting) {
      drawPixelSparkle(ctx, mx, my, 2, winPal.mote, '#ffffff', (tw - 0.75) * 3.2 * fadeY);
    }
  }

  // Cozy sleepy dim wash before hearth & lamp pools when resting
  if (resting) {
    pRect(ctx, 0, 0, HIRES_W, HIRES_H, '#0f172a', 0.16);
  }

  // 2. Warm flickering hearth halo & rising fireplace ember sparks when fireOn
  if (fireOn) {
    const f1 = Math.sin(t * 7.8) * 0.045 + Math.sin(t * 13.4 + 1.1) * 0.03;
    const f2 = Math.cos(t * 5.2 + 0.6) * 0.035;
    const flick = 1 + f1 + f2;
    const radScale = 0.96 + 0.06 * Math.sin(t * 6.5);

    ctx.globalAlpha = 1;
    // Wide warm amber hearth bounce across floor & wall
    drawRadialGlow(
      ctx,
      776,
      336,
      240 * radScale,
      `rgba(251, 146, 60, ${clamp01(0.25 * flick).toFixed(3)})`,
      `rgba(234, 88, 12, ${clamp01(0.1 * flick).toFixed(3)})`,
      'rgba(234, 88, 12, 0)'
    );
    // Tight bright golden-orange firebox core
    drawRadialGlow(
      ctx,
      776,
      316,
      96 * radScale,
      `rgba(254, 240, 138, ${clamp01(0.38 * flick).toFixed(3)})`,
      `rgba(251, 146, 60, ${clamp01(0.18 * flick).toFixed(3)})`,
      'rgba(251, 146, 60, 0)'
    );
    // Floor hearth warmth pool
    drawRadialGlow(
      ctx,
      776,
      420,
      122 * radScale,
      `rgba(253, 186, 116, ${clamp01(0.22 * flick).toFixed(3)})`,
      `rgba(251, 146, 60, ${clamp01(0.08 * flick).toFixed(3)})`,
      'rgba(251, 146, 60, 0)'
    );

    // 22 lively rising glowing pixel hearth ember sparks with hot-white -> gold -> tangerine -> crimson cooling
    for (let i = 0; i < 22; i++) {
      const h1 = hash2d(i, 731);
      const h2 = hash2d(i, 732);
      const prog = (t * (0.38 + h1 * 0.36) + h2) % 1;
      const ex = 748 + h1 * 56 + Math.sin(prog * 9.0 + i * 2.1 + t * 1.1) * (8 + prog * 8);
      const ey = 344 - prog * (88 + (i % 4) * 14);
      const env = Math.sin(prog * Math.PI);
      const alpha = env * 0.94;
      const col =
        prog < 0.22
          ? '#fef9c3'
          : prog < 0.48
          ? '#fde047'
          : prog < 0.76
          ? '#fb923c'
          : '#ef4444';
      const sz = prog < 0.5 ? 2 : 1;
      if (prog < 0.55) {
        pRect(ctx, ex - 1, ey - 1, sz + 2, sz + 2, '#f97316', alpha * 0.24);
      }
      pRect(ctx, ex, ey, sz, sz, col, alpha);
      if (i % 5 === 0 && prog > 0.14 && prog < 0.42) {
        drawPixelSparkle(ctx, ex, ey, 2, '#fde047', '#ffffff', env * 0.85);
      }
    }
    // Subtle cozy hearth ember sparkles dancing right along the stone fireplace mantel & rug edge
    for (let i = 0; i < 8; i++) {
      const prog = (t * (0.24 + (i % 3) * 0.08) + i * 0.125) % 1;
      const env = Math.sin(prog * Math.PI);
      const sx = 736 + hash2d(i, 745) * 80 + Math.sin(t * 2.8 + i * 1.7) * 8;
      const sy = 368 - prog * 48;
      if (env > 0.25) {
        drawPixelSparkle(ctx, sx, sy, 2, '#fb923c', '#fef9c3', env * 0.72 * flick);
      }
    }
  }

  // 3. Soft cozy cream light cone beneath floor lamp (x: 1068, y: 240)
  if (lampOn) {
    const lk = resting ? 0.68 : 1.0;
    const breath = 0.97 + 0.03 * Math.sin(t * 2.4);
    ctx.globalAlpha = 1;
    // Cozy warm bulb halo around shade
    drawRadialGlow(
      ctx,
      1068,
      230,
      86,
      `rgba(255, 251, 235, ${(0.34 * lk * breath).toFixed(3)})`,
      `rgba(254, 240, 138, ${(0.14 * lk * breath).toFixed(3)})`,
      'rgba(254, 240, 138, 0)'
    );
    // Downward soft cream lamp cone + subtle Bayer dither warmth
    drawLightShaft(
      ctx,
      1034,
      240,
      1102,
      240,
      1182,
      512,
      954,
      512,
      `rgba(255, 251, 235, ${(0.28 * lk * breath).toFixed(3)})`,
      `rgba(254, 243, 199, ${(0.12 * lk * breath).toFixed(3)})`,
      'rgba(254, 243, 199, 0)'
    );
    drawBayerLightShaft(ctx, 1038, 246, 1098, 246, 1170, 502, 966, 502, '#fef9c3', 0.09 * lk * breath, 6);
    // Warm cream pool on floor & bedside
    drawRadialGlow(
      ctx,
      1068,
      476,
      98,
      `rgba(254, 243, 199, ${(0.2 * lk * breath).toFixed(3)})`,
      `rgba(253, 224, 71, ${(0.07 * lk * breath).toFixed(3)})`,
      'rgba(253, 224, 71, 0)'
    );
  }

  // Gentle pixel Zzz sparkles above the cozy bed when resting
  if (resting) {
    for (let i = 0; i < 3; i++) {
      const prog = (t * 0.28 + i * 0.33) % 1;
      const zx = 1152 + prog * 28 + Math.sin(prog * 5 + i) * 6;
      const zy = 356 - prog * 68;
      const a = Math.sin(prog * Math.PI) * 0.82;
      drawPixelSparkle(ctx, zx, zy, 2.5, '#c7d2fe', '#ffffff', a);
    }
  }
  ctx.globalAlpha = 1;
}

function renderLoftOverlay(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  resting: boolean,
  t: number
): void {
  // 1. Crisp angled Bayer-dithered starlight / twilight / daylight beam through telescope skylight (x: 688..880, y: 80..320)
  const skyBeam = LOFT_SKY_BEAMS[skyMode];
  const breath = 0.9 + 0.1 * Math.sin(t * 0.8);
  const beamVis = resting ? 0.7 : breath;

  ctx.save();
  ctx.globalAlpha = beamVis;
  drawLightShaft(
    ctx,
    700,
    92,
    868,
    92,
    936,
    568,
    632,
    556,
    skyBeam.c0,
    skyBeam.c1,
    skyBeam.c2
  );
  drawBayerLightShaft(
    ctx,
    704,
    96,
    864,
    96,
    928,
    556,
    640,
    546,
    skyBeam.ditherCol,
    (skyMode === 'night' ? 0.11 : 0.095) * beamVis,
    4
  );
  // Subtle glow pool around the brass telescope eyepiece & loft floor
  drawRadialGlow(ctx, 784, 300, 118, skyBeam.c1, skyBeam.c1, skyBeam.c2);
  ctx.restore();

  // Twinkling skylight stars & 26 softly pulsing cosmic star-motes drifting through skylight & around telescope
  for (let i = 0; i < 10; i++) {
    const sx = 708 + hash2d(i, 761) * 150;
    const sy = 100 + hash2d(i, 762) * 116;
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.9));
    if (skyMode !== 'day' || i % 3 === 0) {
      drawPixelSparkle(ctx, sx, sy, 2 + tw * 2, skyBeam.mote, '#ffffff', tw * 0.84);
    }
  }
  const cosmicBoost = (skyMode === 'night' ? 1.05 : skyMode === 'sunset' ? 0.9 : 0.72) * (resting ? 0.72 : 1.0);
  for (let i = 0; i < LOFT_COSMIC_MOTES.length; i++) {
    const m = LOFT_COSMIC_MOTES[i];
    const mx = m.baseX + Math.sin(t * m.spdX + m.phase) * m.rx;
    const my = m.baseY + Math.cos(t * m.spdY + m.phase * 1.3) * m.ry;
    const pulse = 0.5 + 0.5 * Math.sin(t * m.twSpd + m.phase);
    const glint = pulse * pulse;
    const col = LOFT_COSMIC_MOTE_COLS[m.colIdx];
    const a = (0.24 + 0.68 * glint) * cosmicBoost;
    if (m.hasHalo) {
      pRect(ctx, mx - 2, my - 2, 5, 5, col, a * 0.22);
    }
    if (glint > 0.56 && i % 2 === 0) {
      drawPixelSparkle(ctx, mx, my, 2 + glint * 1.8, col, '#ffffff', a);
    } else {
      const sz = i % 3 === 0 ? 2 : 1;
      pRect(ctx, mx, my, sz, sz, col, a);
    }
  }

  // 2. Subtle arcade cabinet ambient glow + RGB pixel scanline sheen on arcade & game console wall (x: 292..616, y: 164..396)
  const rgbCycle = (t * 0.55) % 3;
  const rgbGlow =
    rgbCycle < 1
      ? '56, 189, 248' // electric cyan
      : rgbCycle < 2
      ? '244, 63, 94' // arcade magenta
      : '168, 85, 247'; // retro violet
  const rgbGlow2 =
    rgbCycle < 1
      ? '168, 85, 247'
      : rgbCycle < 2
      ? '250, 204, 21'
      : '34, 211, 238';
  const arcadePulse = 0.88 + 0.12 * Math.sin(t * 2.8);

  ctx.globalAlpha = 1;
  // Ambient RGB wall wash over the arcade cabinet & CRT TV console area
  drawRadialGlow(
    ctx,
    354,
    256,
    138 * arcadePulse,
    `rgba(${rgbGlow}, 0.16)`,
    `rgba(${rgbGlow2}, 0.07)`,
    `rgba(${rgbGlow2}, 0)`
  );
  // Warm magenta/cyan marquee & dual T-molding side edge bounce on the upright arcade cabinet
  drawRadialGlow(
    ctx,
    354,
    191,
    68 * arcadePulse,
    'rgba(244, 63, 94, 0.18)',
    'rgba(250, 204, 21, 0.07)',
    'rgba(250, 204, 21, 0)'
  );
  pRect(ctx, 294, 174, 3, 212, '#f43f5e', 0.24 * arcadePulse);
  pRect(ctx, 411, 174, 3, 212, '#22d3ee', 0.24 * arcadePulse);
  // Soft neon floor bounce directly in front of the arcade cabinet & retro CRT console
  drawRadialGlow(
    ctx,
    354,
    402,
    82,
    `rgba(${rgbGlow}, 0.14)`,
    'rgba(244, 63, 94, 0.05)',
    'rgba(244, 63, 94, 0)'
  );
  drawRadialGlow(
    ctx,
    524,
    260,
    138,
    `rgba(${rgbGlow2}, 0.14)`,
    `rgba(${rgbGlow}, 0.06)`,
    `rgba(${rgbGlow}, 0)`
  );
  drawRadialGlow(
    ctx,
    524,
    402,
    78,
    `rgba(${rgbGlow2}, 0.11)`,
    `rgba(${rgbGlow}, 0.04)`,
    `rgba(${rgbGlow}, 0)`
  );

  // Crisp native 1px CRT scanlines over Arcade screen (308..400, 222..290) & TV screen (464..562, 212..280)
  for (let sIdx = 0; sIdx < LOFT_CRT_SCREENS.length; sIdx++) {
    const sc = LOFT_CRT_SCREENS[sIdx];
    // Horizontal crisp 1px pixel scanline bars
    ctx.fillStyle = '#020617';
    ctx.globalAlpha = 0.2;
    for (let sy = sc.y; sy < sc.y + sc.h; sy += 3) {
      ctx.fillRect(sc.x, sy, sc.w, 1);
    }
    // Rolling bright RGB phosphor refresh scanline
    const rollY = sc.y + Math.floor(((t * 34 + sIdx * 28) % sc.h));
    pRect(ctx, sc.x, rollY, sc.w, 2, sIdx === 0 ? '#7dd3fc' : '#f0abfc', 0.28);
    pRect(ctx, sc.x, rollY + 2, sc.w, 1, '#ffffff', 0.18);
    // Crisp glass diagonal reflection glint on screen corner
    pRect(ctx, sc.x + 5, sc.y + 4, 14, 2, '#ffffff', 0.26);
    pRect(ctx, sc.x + 5, sc.y + 6, 8, 2, '#e0f2fe', 0.18);
  }

  // Subtle RGB pixel accent sparkles along console wall & marquee (x: 292..616, y: 164..396)
  for (let i = 0; i < LOFT_ARCADE_LEDS.length; i++) {
    const led = LOFT_ARCADE_LEDS[i];
    const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 4.5 + i * 1.4));
    drawPixelSparkle(ctx, led.x, led.y, 2.5, led.col, '#ffffff', pulse * 0.78);
  }

  if (resting) {
    pRect(ctx, 0, 0, HIRES_W, HIRES_H, '#0f172a', 0.14);
  }
  ctx.globalAlpha = 1;
}

function renderSunroomOverlay(
  ctx: CanvasRenderingContext2D,
  skyMode: HiResSkyMode,
  resting: boolean,
  t: number
): void {
  // 1. Multiple crisp angled Bayer-dithered glass-roof sunbeams illuminating the lush plants
  const pal = SUNROOM_PALS[skyMode];
  const ditherBeamBase = skyMode === 'night' ? 0.068 : 0.1;

  for (let i = 0; i < SUNROOM_ROOF_BEAMS.length; i++) {
    const b = SUNROOM_ROOF_BEAMS[i];
    const breath = (resting ? 0.65 : 1.0) * (0.86 + 0.14 * Math.sin(t * 0.75 + b.ph));
    ctx.save();
    ctx.globalAlpha = breath;
    drawLightShaft(
      ctx,
      b.x,
      16,
      b.x + b.w,
      16,
      b.x + b.w - 190,
      b.botY,
      b.x - 190,
      b.botY,
      pal.c0,
      pal.c1,
      pal.c2
    );
    drawBayerLightShaft(
      ctx,
      b.x + 6,
      22,
      b.x + b.w - 6,
      22,
      b.x + b.w - 196,
      b.botY - 12,
      b.x - 184,
      b.botY - 12,
      pal.ditherCol,
      ditherBeamBase * breath,
      6
    );
    ctx.restore();
  }

  // Subtle glass roof specular glint stripes
  for (let gx = 128; gx < HIRES_W; gx += 256) {
    const gl = 0.12 + 0.08 * Math.sin(t * 1.4 + gx * 0.01);
    pRect(ctx, gx - 56, 32, 36, 2, '#ffffff', gl);
    pRect(ctx, gx - 48, 36, 20, 1, '#ffffff', gl * 0.8);
  }

  // 2. Floating sunlit botanical pollen motes dancing around hanging ivy vines & conservatory beams
  const pollenVis = resting ? 0.62 : 1.0;
  for (let i = 0; i < 38; i++) {
    const h1 = hash2d(i, 811);
    const h2 = hash2d(i, 812);
    const px = 56 + h1 * 1168 + Math.sin(t * (0.55 + h1 * 0.45) + i * 2.1) * 24;
    const py = 72 + h2 * 510 + Math.cos(t * (0.48 + h2 * 0.45) + i * 1.7) * 16;
    const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.3 + i * 2.6));
    const pCol = skyMode === 'night' ? pal.pollen : SUNROOM_POLLEN_COLS[i % SUNROOM_POLLEN_COLS.length];
    if (i % 4 === 0 && tw > 0.58) {
      drawPixelSparkle(ctx, px, py, 2.5, pCol, '#ffffff', tw * 0.8 * pollenVis);
    } else {
      pRect(ctx, px, py, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1, pCol, tw * 0.68 * pollenVis);
    }
  }

  // 2b. Twinkling celestial star dust shimmering across the sunroom glass observatory!
  const starBoost = (skyMode === 'night' ? 1.05 : skyMode === 'sunset' ? 0.86 : 0.52) * pollenVis;
  for (let i = 0; i < SUNROOM_STARDUST.length; i++) {
    const sd = SUNROOM_STARDUST[i];
    const sx = sd.baseX + Math.sin(t * sd.spd + sd.phase) * sd.rx;
    const sy = sd.baseY + Math.cos(t * (sd.spd * 1.15) + sd.phase * 1.3) * sd.ry;
    const tw = 0.5 + 0.5 * Math.sin(t * sd.twSpd + sd.phase);
    const glint = tw * tw;
    const col = SUNROOM_STARDUST_COLS[sd.colIdx];
    const a = (0.18 + 0.78 * glint) * starBoost;
    if (sd.isCross && glint > 0.42) {
      drawPixelSparkle(ctx, sx, sy, 2 + glint * 2.2, col, '#ffffff', a);
    } else {
      pRect(ctx, sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1, col, a);
    }
  }

  // 3. Gentle watering-mist shimmer over the lush flower bench (x: 840..1176, y: 210..385)
  drawRadialGlow(
    ctx,
    1008,
    305,
    165,
    skyMode === 'night' ? 'rgba(186, 230, 253, 0.08)' : 'rgba(240, 253, 250, 0.13)',
    'rgba(167, 243, 208, 0.05)',
    'rgba(167, 243, 208, 0)'
  );
  for (let i = 0; i < 24; i++) {
    const h1 = hash2d(i, 831);
    const h2 = hash2d(i, 832);
    const prog = (t * (0.28 + h1 * 0.22) + h2) % 1;
    const mx = 846 + h1 * 324 + Math.sin(prog * 6 + i) * 12;
    const my = 368 - prog * 135;
    const a = Math.sin(prog * Math.PI) * 0.55;
    pRect(ctx, mx, my, i % 2 === 0 ? 2 : 1, 1, pal.mist, a);
    if (i % 5 === 0 && a > 0.36) {
      drawPixelSparkle(ctx, mx, my, 2, '#a7f3d0', '#ffffff', a);
    }
  }

  // 4. Rising warm multi-segment tea-steam curls above the celadon teapot & both porcelain teacups
  const steamCol = skyMode === 'sunset' ? '#fff7ed' : '#f0fdf4';
  for (let s = 0; s < SUNROOM_TEA_STEAM_SOURCES.length; s++) {
    const src = SUNROOM_TEA_STEAM_SOURCES[s];
    for (let c = 0; c < src.curls; c++) {
      const prog = (t * 0.26 + src.phase + c / src.curls) % 1;
      for (let seg = 0; seg < 4; seg++) {
        const sp = prog + seg * 0.07;
        if (sp >= 1) continue;
        const se = Math.sin(sp * Math.PI);
        if (se <= 0.04) continue;
        const sx = src.x + Math.sin(sp * 7.2 + s * 1.8 + c * 2.3) * (src.amp * (0.45 + sp * 0.85));
        const sy = src.y - sp * src.height;
        const sw = 3.5 + sp * 4.5 - seg * 0.4;
        const sh = 2.5 + sp * 2;
        const a = se * (0.42 - seg * 0.06);
        pRect(ctx, sx - sw * 0.5, sy, sw, sh, steamCol, a);
        if (seg < 2) {
          pRect(ctx, sx - sw * 0.25, sy - 1, Math.max(2, sw * 0.5), 1, '#ffffff', a * 0.88);
        }
      }
    }
  }

  if (resting) {
    pRect(ctx, 0, 0, HIRES_W, HIRES_H, '#0f172a', 0.14);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// INDOOR THEME-REACTIVE ATMOSPHERE (1280x720, Crisp Pixel Art, Zero Alloc)
// ---------------------------------------------------------------------------

function renderIndoorThemeAtmosphere(
  ctx: CanvasRenderingContext2D,
  theme: string | undefined,
  skyMode: HiResSkyMode,
  resting: boolean,
  t: number
): void {
  if (!theme || theme === 'stardew') return;
  const dim = resting ? 0.55 : 1.0;

  if (theme === 'sakura') {
    // Delicate drifting sakura blossom petals floating softly across the cozy tea room
    const petalAlpha = (skyMode === 'night' ? 0.54 : 0.74) * dim;
    for (let i = 0; i < 22; i++) {
      const h1 = hash2d(i, 901);
      const h2 = hash2d(i, 902);
      const speedX = 16 + h1 * 18;
      const speedY = 10 + h2 * 13;
      const px =
        (((h1 * HIRES_W - t * speedX) % (HIRES_W + 60)) + (HIRES_W + 60)) % (HIRES_W + 60) - 30;
      const py = ((h2 * 590 + t * speedY) % 620) + 46;
      const sway = Math.sin(t * (1.8 + h1 * 0.7) + i * 2.1) * 14;
      const col = i % 3 === 0 ? '#f9a8d4' : i % 3 === 1 ? '#fbcfe8' : '#fda4af';
      drawBlossomPetal(ctx, px + sway, py, t * 2.8 + i * 1.4, col, '#fff1f2', petalAlpha);
    }
    // Tiny drifting pale-pink blossom pollen glints
    for (let i = 0; i < 10; i++) {
      const h1 = hash2d(i, 905);
      const h2 = hash2d(i, 906);
      const mx = 60 + h1 * 1160 + Math.sin(t * 0.75 + i * 2.2) * 18;
      const my = 80 + h2 * 520 + Math.cos(t * 0.65 + i * 1.7) * 12;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.3 + i * 2.5));
      pRect(ctx, mx, my, i % 2 === 0 ? 2 : 1, 1, '#fce7f3', tw * 0.52 * dim);
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (theme === 'cyber') {
    // Subtle neon holographic pixel sparkles & vertical data-rain glints near wall/window edges
    const cyberVis = (skyMode === 'night' ? 1.12 : skyMode === 'sunset' ? 1.0 : 0.85) * dim;

    // 1. Low-opacity vertical pixel data-rain glints hugging left wall, right wall & window flanks
    for (let i = 0; i < 18; i++) {
      const h1 = hash2d(i, 911);
      const h2 = hash2d(i, 912);
      // Place streams strictly in non-intrusive edge bands (left wall, right wall, window edges)
      let colX: number;
      if (i < 6) {
        colX = 24 + Math.floor(h1 * 184);
      } else if (i < 12) {
        colX = 1072 + Math.floor(h1 * 184);
      } else if (i < 15) {
        colX = 472 + Math.floor(h1 * 32);
      } else {
        colX = 694 + Math.floor(h1 * 32);
      }
      const speed = 58 + h2 * 64;
      const headY = ((h2 * 560 + t * speed) % 580) + 48;
      const neonCol = CYBER_NEON_COLS[i % CYBER_NEON_COLS.length];
      const segs = 6;
      for (let s = 0; s < segs; s++) {
        const sy = headY - s * 8;
        if (sy < 44 || sy > 640) continue;
        const tailFade = 1 - s / segs;
        const blink = ((Math.floor(t * 8 + i * 3 + s) % 5) === 0) ? 0.55 : 1.0;
        const a = (s === 0 ? 0.34 : 0.22 * tailFade) * cyberVis * blink;
        pRect(ctx, colX, sy, 2, s === 0 ? 4 : 3, s === 0 ? '#e0f2fe' : neonCol, a);
      }
    }

    // 2. Subtle neon holographic pixel sparkles along upper wall trim & window corners
    for (let i = 0; i < 18; i++) {
      const h1 = hash2d(i, 915);
      const h2 = hash2d(i, 916);
      const sx = i < 9 ? 28 + h1 * 240 : 1012 + h1 * 240;
      const sy = 56 + h2 * 440;
      const tw = Math.pow(0.5 + 0.5 * Math.sin(t * (2.6 + h1 * 1.8) + i * 2.1), 2);
      if (tw > 0.28) {
        const col = CYBER_NEON_COLS[(i + 1) % CYBER_NEON_COLS.length];
        drawPixelSparkle(ctx, sx, sy, 2 + tw * 1.8, col, '#ffffff', tw * 0.42 * cyberVis);
      }
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (theme === 'space') {
    // Tiny twinkling golden/cyan starlight motes floating gently across the cabin
    const spaceVis = (skyMode === 'night' ? 1.05 : 0.88) * dim;
    for (let i = 0; i < 34; i++) {
      const h1 = hash2d(i, 921);
      const h2 = hash2d(i, 922);
      const sx = 42 + h1 * 1196 + Math.sin(t * (0.42 + h1 * 0.35) + i * 2.3) * 16;
      const sy = 48 + h2 * 580 + Math.cos(t * (0.38 + h2 * 0.32) + i * 1.9) * 12;
      const tw = Math.pow(0.5 + 0.5 * Math.sin(t * (1.8 + h1 * 2.1) + i * 2.7), 2);
      const col = SPACE_STAR_COLS[i % SPACE_STAR_COLS.length];
      if (i % 3 === 0 && tw > 0.38) {
        drawPixelSparkle(ctx, sx, sy, 2 + tw * 1.6, col, '#ffffff', tw * 0.72 * spaceVis);
      } else {
        const sz = i % 4 === 0 ? 2 : 1;
        pRect(ctx, sx, sy, sz, sz, col, (0.2 + tw * 0.58) * spaceVis);
      }
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (theme === 'candy') {
    // Pastel floating sugar-sparkle pixels drifting lightly through the room
    const candyVis = (skyMode === 'night' ? 0.82 : 0.96) * dim;
    for (let i = 0; i < 32; i++) {
      const h1 = hash2d(i, 931);
      const h2 = hash2d(i, 932);
      const prog = (t * (0.06 + h1 * 0.05) + h2) % 1;
      const sx = 48 + h1 * 1184 + Math.sin(t * (0.9 + h2 * 0.6) + i * 2.1) * 18;
      const sy = 640 - prog * 575;
      const edgeFade = Math.sin(prog * Math.PI);
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (2.6 + h1 * 1.5) + i * 2.3));
      const a = edgeFade * tw * 0.68 * candyVis;
      const col = CANDY_PASTEL_COLS[i % CANDY_PASTEL_COLS.length];
      if (i % 4 === 0 && tw > 0.62) {
        drawPixelSparkle(ctx, sx, sy, 2 + tw * 1.5, col, '#ffffff', a);
      } else {
        pRect(ctx, sx, sy, 2, 2, col, a);
        pRect(ctx, sx, sy, 1, 1, '#ffffff', a * 0.75);
      }
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (theme === 'magic') {
    // Subtle floating golden & emerald arcane sparkle motes
    const magicVis = (skyMode === 'night' ? 1.0 : 0.8) * dim;
    for (let i = 0; i < 20; i++) {
      const h1 = hash2d(i, 941);
      const h2 = hash2d(i, 942);
      const prog = (t * (0.08 + h1 * 0.06) + h2) % 1;
      const mx = 64 + h1 * 1152 + Math.sin(t * 0.85 + i * 2.0) * 16;
      const my = 620 - prog * 540;
      const tw = Math.sin(prog * Math.PI) * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.8 + i * 2.4)));
      const col = MAGIC_RUNE_COLS[i % MAGIC_RUNE_COLS.length];
      if (i % 3 === 0 && tw > 0.4) {
        drawPixelSparkle(ctx, mx, my, 2.2, col, '#ffffff', tw * 0.58 * magicVis);
      } else {
        pRect(ctx, mx, my, 2, 2, col, tw * 0.48 * magicVis);
      }
    }
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------
// 4-SEASON INDOOR WINDOW & GLASS CONSERVATORY ATMOSPHERE (1280x720, Zero Alloc)
// ---------------------------------------------------------------------------

/**
 * Renders live 4-season weather strictly visible through the indoor cabin's
 * window panes (`living`), starlight skylight (`loft`), and conservatory glass
 * roof & arches (`sunroom`). Crisp pixel art, no blur filters, zero allocations.
 */
function renderIndoorWindowSeasonAtmosphere(
  ctx: CanvasRenderingContext2D,
  room: HiResIndoorRoom,
  skyMode: HiResSkyMode,
  season: TownSeason,
  resting: boolean,
  theme: string | undefined,
  t: number
): void {
  const isSunroom = room === 'sunroom';
  const isLoft = room === 'loft';
  const isCircleLiving = room === 'living' && (theme === 'sakura' || theme === 'space');
  const dim = resting ? 0.62 : 1.0;

  // Bounding region covering the room's glass panes
  let minX: number;
  let minY: number;
  let spanW: number;
  let spanH: number;
  let panes: readonly IndoorGlassPane[];

  if (isSunroom) {
    minX = 8;
    minY = 20;
    spanW = 1264;
    spanH = 276;
    panes = SUNROOM_GLASS_PANES;
  } else if (isLoft) {
    minX = 700;
    minY = 92;
    spanW = 168;
    spanH = 128;
    panes = LOFT_SKYLIGHT_PANES;
  } else if (theme === 'cyber') {
    minX = 508;
    minY = 100;
    spanW = 176;
    spanH = 124;
    panes = LIVING_CYBER_PANES;
  } else if (isCircleLiving) {
    minX = 534;
    minY = 102;
    spanW = 124;
    spanH = 124;
    panes = LIVING_WINDOW_PANES;
  } else {
    minX = 524;
    minY = 104;
    spanW = 144;
    spanH = 116;
    panes = LIVING_WINDOW_PANES;
  }

  ctx.save();
  ctx.beginPath();
  if (isCircleLiving) {
    const cx = 596;
    const cy = theme === 'space' ? 164 : 160;
    const r = theme === 'space' ? 62 : 56;
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else {
    for (let i = 0; i < panes.length; i++) {
      const p = panes[i];
      ctx.rect(p.x, p.y, p.w, p.h);
    }
  }
  ctx.clip();

  if (season === 'winter') {
    // 1. Subtle crisp icy glass wash outside the warm cabin
    const frostTint = (skyMode === 'night' ? 0.08 : skyMode === 'sunset' ? 0.055 : 0.07) * dim;
    pRect(ctx, minX, minY, spanW, spanH, '#bae6fd', frostTint);

    // 2. Gentle crisp white pixel snowflakes drifting past the glass roof & windows
    const count = isSunroom ? 36 : 20;
    const snowBright = (skyMode === 'night' ? 0.94 : skyMode === 'sunset' ? 0.88 : 0.9) * dim;
    // Normalize horizontal drift speed so sunroom doesn't streak too fast across 1264px
    const xSpeedScale = isSunroom ? 0.32 : 1.1;
    const ySpeedScale = isSunroom ? 0.85 : 1.05;

    for (let i = 0; i < count; i++) {
      const p = INDOOR_SEASON_PARTICLES[i];
      const u = (((p.u0 - t * p.speedU * xSpeedScale) % 1) + 1) % 1;
      const v = (((p.v0 + t * p.speedV * ySpeedScale) % 1) + 1) % 1;
      const sx = Math.round(
        minX + u * spanW + Math.sin(t * p.swaySpd + p.phase) * (isSunroom ? 14 : 7)
      );
      const sy = Math.round(minY + v * spanH);

      if (p.depth === 2) {
        // Crisp 3x3 pixel cross-flake
        ctx.globalAlpha = 0.88 * snowBright;
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(sx - 1, sy, 3, 1);
        ctx.fillRect(sx, sy - 1, 1, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, 1, 1);
      } else if (p.depth === 1) {
        // Crisp 2x2 flake
        pRect(ctx, sx, sy, 2, 2, i % 3 === 0 ? '#e0f2fe' : '#ffffff', 0.78 * snowBright);
      } else {
        // Fine 1x1 distant snow powder
        pRect(ctx, sx, sy, 1, 1, i % 2 === 0 ? '#ffffff' : '#bae6fd', 0.56 * snowBright);
      }
    }

    // 3. Faint frosty window-corner ice crystals & twinkling corner sparkles
    const frostCorners = isSunroom
      ? SUNROOM_FROST_CORNERS
      : isLoft
      ? LOFT_FROST_CORNERS
      : isCircleLiving
      ? null
      : LIVING_FROST_CORNERS;

    if (frostCorners) {
      for (let i = 0; i < frostCorners.length; i++) {
        const fc = frostCorners[i];
        const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.1 + fc.phase));
        const baseA = 0.34 * dim;
        // Delicate 3-pixel frost filigree tucked cleanly into the glass corner
        pRect(ctx, fc.x, fc.y, 4, 2, '#e0f2fe', baseA);
        pRect(ctx, fc.x, fc.y + fc.dy * 2, 2, 4, '#e0f2fe', baseA * 0.85);
        pRect(ctx, fc.x + fc.dx * 4, fc.y, 3, 1, '#bae6fd', baseA * 0.72);
        pRect(ctx, fc.x, fc.y + fc.dy * 6, 1, 3, '#bae6fd', baseA * 0.65);
        if (tw > 0.62) {
          drawPixelSparkle(
            ctx,
            fc.x + fc.dx * 3,
            fc.y + fc.dy * 3,
            2,
            '#bae6fd',
            '#ffffff',
            (tw - 0.55) * 1.45 * dim
          );
        }
      }
    } else {
      // Subtle frost rim sparkles along circular window perimeter (sakura / space)
      const cx = 596;
      const cy = theme === 'space' ? 164 : 160;
      const r = (theme === 'space' ? 56 : 50);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.4;
        const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.0 + i * 1.3));
        if (tw > 0.6) {
          drawPixelSparkle(
            ctx,
            cx + Math.cos(ang) * r,
            cy + Math.sin(ang) * r,
            2,
            '#bae6fd',
            '#ffffff',
            (tw - 0.52) * 1.35 * dim
          );
        }
      }
    }
  } else if (season === 'autumn') {
    // 1. Subtle golden-amber autumn air glow visible outside the glass
    const amberTint = (skyMode === 'sunset' ? 0.075 : skyMode === 'day' ? 0.055 : 0.03) * dim;
    pRect(ctx, minX, minY, spanW, spanH, '#f59e0b', amberTint);

    // 2. Occasional warm orange/crimson/gold pixel maple & ginkgo leaves gliding past the panes
    const count = isSunroom ? 24 : 10;
    const leafAlpha = (skyMode === 'night' ? 0.68 : skyMode === 'sunset' ? 0.92 : 0.88) * dim;
    const xSpeedScale = isSunroom ? 0.34 : 1.05;
    const ySpeedScale = isSunroom ? 0.72 : 0.95;

    for (let i = 0; i < count; i++) {
      const p = INDOOR_SEASON_PARTICLES[i];
      const u = (((p.u0 + t * p.speedU * xSpeedScale) % 1) + 1) % 1;
      const v = (((p.v0 + t * p.speedV * ySpeedScale) % 1) + 1) % 1;
      const lx =
        minX + u * spanW + Math.sin(t * p.swaySpd + p.phase) * (isSunroom ? 16 : 8);
      const ly =
        minY + v * spanH + Math.cos(t * (p.swaySpd * 0.8) + p.phase) * (isSunroom ? 6 : 3);
      const col = AUTUMN_LEAF_COLS[p.colIdx % AUTUMN_LEAF_COLS.length];
      drawAutumnLeaf(ctx, lx, ly, t * p.tumbleSpd + p.phase, col, p.isGinkgo, leafAlpha);
    }
  } else if (season === 'spring') {
    // Delicate pink/white sakura petals drifting past the sunroom roof, skylight & cabin window
    const count = isSunroom ? 26 : 12;
    const petalAlpha = (skyMode === 'night' ? 0.58 : skyMode === 'sunset' ? 0.84 : 0.88) * dim;
    const hiCol = skyMode === 'sunset' ? '#fef08a' : '#fff1f2';
    const xSpeedScale = isSunroom ? 0.34 : 1.05;
    const ySpeedScale = isSunroom ? 0.64 : 0.85;

    for (let i = 0; i < count; i++) {
      const p = INDOOR_SEASON_PARTICLES[i];
      const u = (((p.u0 - t * p.speedU * xSpeedScale) % 1) + 1) % 1;
      const v = (((p.v0 + t * p.speedV * ySpeedScale) % 1) + 1) % 1;
      const px =
        minX + u * spanW + Math.sin(t * p.swaySpd + p.phase) * (isSunroom ? 15 : 7);
      const py = minY + v * spanH;
      const col = SPRING_PETAL_COLS[p.colIdx % SPRING_PETAL_COLS.length];

      if (p.depth === 0) {
        const flip = Math.sin(t * p.tumbleSpd + p.phase) >= 0;
        pRect(ctx, px, py, flip ? 3 : 2, 2, col, petalAlpha * 0.8);
        pRect(ctx, px + (flip ? 1 : 0), py, 1, 1, hiCol, petalAlpha * 0.85);
      } else {
        drawBlossomPetal(ctx, px, py, t * p.tumbleSpd + p.phase, col, hiCol, petalAlpha);
      }
    }
  } else {
    // Summer: warm golden sunlit motes & twilight/night fireflies visible outside the glass
    const moteCount = isSunroom ? 24 : 12;
    const ffCount = isSunroom ? 16 : 7;
    const xSpeedScale = isSunroom ? 0.16 : 0.55;

    // 1. Warm golden sunlit dust/pollen motes shimmering outside the panes
    const moteScale = (skyMode === 'day' ? 0.82 : skyMode === 'sunset' ? 0.9 : 0.48) * dim;
    for (let i = 0; i < moteCount; i++) {
      const p = INDOOR_SEASON_PARTICLES[i];
      const u = (((p.u0 + t * p.speedU * xSpeedScale) % 1) + 1) % 1;
      const mx = minX + u * spanW;
      const my =
        minY + p.v0 * spanH + Math.sin(t * p.swaySpd + p.phase) * (isSunroom ? 10 : 5);
      const tw = 0.5 + 0.5 * Math.sin(t * p.tumbleSpd + p.phase);
      const glint = tw * tw;
      const col = SUMMER_POLLEN_COLS[p.colIdx % SUMMER_POLLEN_COLS.length];

      if (skyMode === 'day' && i % 3 === 0 && glint > 0.35) {
        drawPixelSparkle(ctx, mx, my, 2 + glint * 1.5, '#fef08a', '#ffffff', (glint - 0.25) * moteScale);
      } else {
        const sz = p.depth === 2 ? 2 : 1;
        pRect(ctx, mx, my, sz, sz, col, (0.22 + glint * 0.64) * moteScale);
      }
    }

    // 2. Twilight & night fireflies bobbing gently outside the window / glass conservatory roof
    const ffIntensity = (skyMode === 'night' ? 1.0 : skyMode === 'sunset' ? 0.86 : 0.28) * dim;
    for (let i = 0; i < ffCount; i++) {
      const p = INDOOR_SEASON_PARTICLES[(i + 12) % INDOOR_SEASON_PARTICLES.length];
      const pal = SUMMER_FIREFLY_PALETTES[i % SUMMER_FIREFLY_PALETTES.length];
      const fx =
        minX +
        (0.08 + p.u0 * 0.84) * spanW +
        Math.sin(t * (0.55 + p.speedU * 4) + p.phase) * (isSunroom ? 24 : 10);
      const fy =
        minY +
        (0.14 + p.v0 * 0.76) * spanH +
        Math.cos(t * (0.62 + p.speedV * 3) + p.phase * 1.3) * (isSunroom ? 14 : 7);
      const wave = 0.5 + 0.5 * Math.sin(t * (1.6 + p.swaySpd * 0.6) + p.phase);
      const pulse = wave * wave;
      const a = (0.22 + 0.78 * pulse) * ffIntensity;

      if (skyMode === 'day') {
        pRect(ctx, fx, fy, 2, 2, pal.mid, a * 0.85);
        pRect(ctx, fx, fy, 1, 1, '#ffffff', a);
      } else {
        // Crisp layered pixel firefly halo (no blur filters, zero per-frame allocations)
        pRect(ctx, fx - 3, fy - 3, 8, 8, pal.outer, a * 0.16);
        pRect(ctx, fx - 1, fy - 1, 4, 4, pal.mid, a * 0.48);
        pRect(ctx, fx, fy, 2, 2, pal.core, a * 0.96);
        if (pulse > 0.72) {
          drawPixelSparkle(ctx, fx, fy, 2.5, pal.sparkle, '#ffffff', (pulse - 0.72) * 2.5 * ffIntensity);
        }
      }
    }
  }

  ctx.restore();
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// EXPORT 2: renderIndoorHiResOverlay
// ---------------------------------------------------------------------------

export function renderIndoorHiResOverlay(
  ctx: CanvasRenderingContext2D,
  opts: IndoorHiResOptions
): void {
  const {
    room,
    skyMode,
    lampOn,
    fireOn,
    resting,
    musicPlaying,
    timeMs,
    theme,
    season = 'spring',
  } = opts;
  const t = timeMs * 0.001;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // 0. 4-Season outdoor weather visible strictly through indoor window panes, skylight & glass conservatory
  renderIndoorWindowSeasonAtmosphere(ctx, room, skyMode, season, resting, theme, t);

  // 1. Room-specific volumetric shafts, hearth/lamp pools & micro-details
  if (room === 'living') {
    renderLivingRoomOverlay(ctx, skyMode, lampOn, fireOn, resting, t);
  } else if (room === 'loft') {
    renderLoftOverlay(ctx, skyMode, resting, t);
  } else {
    renderSunroomOverlay(ctx, skyMode, resting, t);
  }

  // 1b. Theme-reactive native 1280x720 atmospheric particles (sakura / cyber / space / candy / magic)
  renderIndoorThemeAtmosphere(ctx, theme, skyMode, resting, t);

  // 2. Live Music Visualizer Notes when musicPlaying === true
  if (musicPlaying) {
    if (room === 'living') {
      // Rising playfully from the vinyl record player (HiRes x: 136, y: 500)
      for (let i = 0; i < 7; i++) {
        const prog = (t * 0.32 + i / 7) % 1;
        const nx = 122 + (i % 3) * 14 + Math.sin(prog * 6.8 + i * 1.9) * 18;
        const ny = 496 - prog * 148;
        const alpha = Math.sin(prog * Math.PI) * 0.94;
        drawPixelMusicNote(
          ctx,
          nx,
          ny,
          i % 2 === 1,
          INDOOR_NOTE_COLS[i % INDOOR_NOTE_COLS.length],
          '#ffffff',
          alpha
        );
      }
      // Subtle vinyl beat shimmer right on the turntable
      const beat = 0.5 + 0.5 * Math.sin(t * 6.2);
      drawPixelSparkle(ctx, 136, 514, 3, '#fef08a', '#ffffff', beat * 0.72);
    } else {
      // Ambient top-right corner visualizer notes for loft & sunroom
      for (let i = 0; i < 6; i++) {
        const prog = (t * 0.28 + i / 6) % 1;
        const nx = 1134 + (i % 3) * 34 + Math.sin(prog * 5.6 + i * 2.2) * 14;
        const ny = 164 - prog * 112;
        const alpha = Math.sin(prog * Math.PI) * 0.88;
        drawPixelMusicNote(
          ctx,
          nx,
          ny,
          i % 2 === 0,
          INDOOR_NOTE_COLS[i % INDOOR_NOTE_COLS.length],
          '#ffffff',
          alpha
        );
      }
    }
  }

  // 3. Subtle crisp warm-dark diorama vignette (strictly alpha <= 0.18)
  const vigRgb =
    room === 'loft' && skyMode === 'night' ? '14, 12, 32' : '24, 14, 10';
  const vigAlpha = resting ? 0.18 : skyMode === 'night' ? 0.16 : 0.13;
  drawCrispVignette(ctx, vigRgb, vigAlpha);

  ctx.restore();
  ctx.globalAlpha = 1;
}
