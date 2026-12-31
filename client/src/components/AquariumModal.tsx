import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon } from './PixelUiIcons';
import {
  FISH_SPECIES,
  TOWN_META_STORAGE_KEY,
  TOWN_RARITY_META,
  claimFishingMilestoneReward,
  getFishingMilestoneStatus,
  getTownHoneyCoins,
  loadTownMeta,
  tryAddTownHoneyCoins,
  type FishSpeciesDef,
  type RarityTier,
  type TownMetaState,
} from '../lib/townEconomy';
import { EDITION } from '../lib/editionConfig';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { soundEngine } from '../lib/sound';

// ---------------------------------------------------------------------------
// Public Props & Constants
// ---------------------------------------------------------------------------

export interface AquariumModalProps {
  open: boolean;
  onClose: () => void;
  onGoFishing?: () => void;
}

const CANVAS_W = 720;
const CANVAS_H = 380;
const SEABED_BASE_Y = 332;
const WATER_TOP_Y = 26;

const PELLETS_PER_REWARD = 10;
const REWARD_COINS = 5;
const MAX_DAILY_REWARDS = 3;
const CODEX_PAGE_SIZE = 8;

const AQUARIUM_THEME_STORAGE_KEY = 'dongdong_aquarium_theme_v1';
const AQUARIUM_DAILY_FEED_STORAGE_KEY = 'dongdong_aquarium_daily_feed_v1';

function getCaughtFishSignature(caughtFish: Readonly<Record<string, number>>): string {
  return FISH_SPECIES.map((f) => `${f.id}:${caughtFish[f.id] ?? 0}`).join('|');
}

const aquariumWaterGradCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();

function getCachedAquariumWaterGradient(
  ctx: CanvasRenderingContext2D,
  theme: TankThemeConfig
): CanvasGradient {
  let byTheme = aquariumWaterGradCache.get(ctx);
  if (!byTheme) {
    byTheme = new Map<string, CanvasGradient>();
    aquariumWaterGradCache.set(ctx, byTheme);
  }
  let grad = byTheme.get(theme.id);
  if (!grad) {
    grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, theme.waterStops[0]);
    grad.addColorStop(0.32, theme.waterStops[1]);
    grad.addColorStop(0.75, theme.waterStops[2]);
    grad.addColorStop(1, theme.waterStops[3]);
    byTheme.set(theme.id, grad);
  }
  return grad;
}

interface AquariumDailyFeedRecord {
  date: string;
  rewardsClaimed: number;
  pelletsTowardsNext: number;
}

function getAquariumLocalDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function isValidCalendarDateKey(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const maxYear = new Date().getFullYear() + 1;
  if (y < 2000 || y > maxYear || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

function loadDailyFeedRecord(): AquariumDailyFeedRecord {
  const today = getAquariumLocalDateKey();
  if (typeof window === 'undefined') {
    return { date: today, rewardsClaimed: 0, pelletsTowardsNext: 0 };
  }
  try {
    const raw = window.localStorage.getItem(AQUARIUM_DAILY_FEED_STORAGE_KEY);
    if (!raw) {
      return { date: today, rewardsClaimed: 0, pelletsTowardsNext: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<AquariumDailyFeedRecord> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      !isValidCalendarDateKey(parsed.date) ||
      parsed.date < today
    ) {
      return { date: today, rewardsClaimed: 0, pelletsTowardsNext: 0 };
    }
    const rewardsClaimed =
      typeof parsed.rewardsClaimed === 'number' && Number.isFinite(parsed.rewardsClaimed)
        ? Math.max(0, Math.min(MAX_DAILY_REWARDS, Math.floor(parsed.rewardsClaimed)))
        : 0;
    const pelletsTowardsNext =
      typeof parsed.pelletsTowardsNext === 'number' &&
      Number.isFinite(parsed.pelletsTowardsNext)
        ? Math.max(0, Math.min(PELLETS_PER_REWARD - 1, Math.floor(parsed.pelletsTowardsNext)))
        : 0;
    return { date: parsed.date, rewardsClaimed, pelletsTowardsNext };
  } catch {
    return { date: today, rewardsClaimed: 0, pelletsTowardsNext: 0 };
  }
}

function saveDailyFeedRecord(record: AquariumDailyFeedRecord): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(AQUARIUM_DAILY_FEED_STORAGE_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

type TankThemeId = 'morning_bay' | 'deep_coral' | 'aurora_night';

interface TankThemeConfig {
  readonly id: TankThemeId;
  readonly label: string;
  readonly waterStops: readonly [string, string, string, string];
  readonly surfaceColor: string;
  readonly surfaceHighlight: string;
  readonly rayColor: string;
  readonly raySecondaryColor: string;
  readonly ridgeFar: string;
  readonly ridgeNear: string;
  readonly sandTop: string;
  readonly sandMid: string;
  readonly sandDeep: string;
  readonly causticColor: string;
  readonly causticSecondaryColor: string;
  readonly kelpDark: string;
  readonly kelpLight: string;
  readonly kelpTip: string;
  readonly coralPalette: readonly [string, string, string, string];
  readonly bubbleStroke: string;
  readonly bubbleFill: string;
  readonly moteColor: string;
  readonly moteSecondaryColor: string;
  readonly frameBorder: string;
}

const TANK_THEMES: Readonly<Record<TankThemeId, TankThemeConfig>> = {
  morning_bay: {
    id: 'morning_bay',
    label: '晨光浅湾',
    waterStops: ['#22b8cf', '#0f86a8', '#0a5a78', '#06374d'],
    surfaceColor: 'rgba(207, 250, 254, 0.38)',
    surfaceHighlight: 'rgba(255, 253, 214, 0.78)',
    rayColor: 'rgba(255, 247, 188, 0.115)',
    raySecondaryColor: 'rgba(186, 244, 255, 0.08)',
    ridgeFar: 'rgba(9, 64, 88, 0.52)',
    ridgeNear: 'rgba(7, 48, 68, 0.7)',
    sandTop: '#edd093',
    sandMid: '#d9b16e',
    sandDeep: '#b58646',
    causticColor: 'rgba(255, 249, 204, 0.3)',
    causticSecondaryColor: 'rgba(186, 244, 255, 0.22)',
    kelpDark: '#166534',
    kelpLight: '#22c55e',
    kelpTip: '#86efac',
    coralPalette: ['#fb7185', '#f97316', '#f472b6', '#2dd4bf'],
    bubbleStroke: 'rgba(224, 247, 255, 0.82)',
    bubbleFill: 'rgba(186, 238, 255, 0.24)',
    moteColor: 'rgba(254, 249, 195, 0.65)',
    moteSecondaryColor: 'rgba(224, 247, 255, 0.55)',
    frameBorder: '#2ea5c4',
  },
  deep_coral: {
    id: 'deep_coral',
    label: '深海珊瑚',
    waterStops: ['#135d8a', '#0c3f66', '#082645', '#041428'],
    surfaceColor: 'rgba(125, 211, 252, 0.3)',
    surfaceHighlight: 'rgba(186, 230, 253, 0.66)',
    rayColor: 'rgba(56, 189, 248, 0.095)',
    raySecondaryColor: 'rgba(45, 212, 191, 0.075)',
    ridgeFar: 'rgba(8, 30, 62, 0.66)',
    ridgeNear: 'rgba(5, 20, 44, 0.82)',
    sandTop: '#738fa6',
    sandMid: '#516c85',
    sandDeep: '#334961',
    causticColor: 'rgba(45, 212, 191, 0.25)',
    causticSecondaryColor: 'rgba(251, 113, 133, 0.18)',
    kelpDark: '#0f5156',
    kelpLight: '#14b8a6',
    kelpTip: '#5eead4',
    coralPalette: ['#fb7185', '#38bdf8', '#c084fc', '#2dd4bf'],
    bubbleStroke: 'rgba(125, 211, 252, 0.84)',
    bubbleFill: 'rgba(56, 189, 248, 0.22)',
    moteColor: 'rgba(94, 234, 212, 0.72)',
    moteSecondaryColor: 'rgba(251, 113, 133, 0.65)',
    frameBorder: '#38bdf8',
  },
  aurora_night: {
    id: 'aurora_night',
    label: '极光星夜',
    waterStops: ['#143d59', '#122652', '#14153d', '#08091f'],
    surfaceColor: 'rgba(110, 231, 183, 0.28)',
    surfaceHighlight: 'rgba(196, 181, 253, 0.7)',
    rayColor: 'rgba(52, 211, 153, 0.11)',
    raySecondaryColor: 'rgba(192, 132, 252, 0.095)',
    ridgeFar: 'rgba(18, 21, 56, 0.7)',
    ridgeNear: 'rgba(11, 13, 38, 0.86)',
    sandTop: '#56648c',
    sandMid: '#3c486e',
    sandDeep: '#262e4d',
    causticColor: 'rgba(110, 231, 183, 0.25)',
    causticSecondaryColor: 'rgba(216, 180, 254, 0.22)',
    kelpDark: '#134e4a',
    kelpLight: '#2dd4bf',
    kelpTip: '#a7f3d0',
    coralPalette: ['#34d399', '#a78bfa', '#38bdf8', '#f472b6'],
    bubbleStroke: 'rgba(167, 243, 208, 0.84)',
    bubbleFill: 'rgba(167, 139, 250, 0.2)',
    moteColor: 'rgba(167, 243, 208, 0.82)',
    moteSecondaryColor: 'rgba(216, 180, 254, 0.78)',
    frameBorder: '#34d399',
  },
};

const VALID_TANK_THEMES: ReadonlySet<string> = new Set<TankThemeId>([
  'morning_bay',
  'deep_coral',
  'aurora_night',
]);

function loadSavedTankTheme(): TankThemeId {
  if (typeof window === 'undefined') return 'morning_bay';
  try {
    const raw = window.localStorage.getItem(AQUARIUM_THEME_STORAGE_KEY);
    if (raw && VALID_TANK_THEMES.has(raw)) {
      return raw as TankThemeId;
    }
    if (raw === 'daylight') return 'morning_bay';
    if (raw === 'midnight') return 'deep_coral';
    if (raw === 'sakura') return 'aurora_night';
  } catch {
    // Ignore storage read restrictions
  }
  return 'morning_bay';
}

function saveTankTheme(themeId: TankThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AQUARIUM_THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage write restrictions
  }
}

type TownMetaWithFishTrophies = TownMetaState & {
  fishRecordSizes?: Record<string, number>;
  fishCrownCounts?: Record<string, number>;
};

// Starter visitor guppies shown when the player hasn't caught any fish yet
interface TankSpeciesEntry extends FishSpeciesDef {
  readonly isVisitor?: boolean;
}

const STARTER_VISITOR_GUPPIES: readonly TankSpeciesEntry[] = [
  {
    id: 'visitor_sunny_guppy',
    name: '来访·暖阳孔雀鱼',
    emoji: '◆',
    rarity: 'common',
    difficulty: 1,
    coins: 0,
    desc: '水族馆开张时主动游来暖场的小访客，甩着金橘色小尾巴欢迎你！去绒溪鱼塘钓鱼就能解锁更多常驻伙伴~',
    bodyColor: '#fb923c',
    finColor: '#fde047',
    isVisitor: true,
  },
  {
    id: 'visitor_sky_guppy',
    name: '来访·晴空孔雀鱼',
    emoji: '◆',
    rarity: 'common',
    difficulty: 1,
    coins: 0,
    desc: '喜欢吐连串亮晶晶泡泡的晴空小访客，点一下水面就能给它撒鱼食哦！',
    bodyColor: '#38bdf8',
    finColor: '#bae6fd',
    isVisitor: true,
  },
];

// ---------------------------------------------------------------------------
// Internal Aquarium Simulation Entities
// ---------------------------------------------------------------------------

type FishShapeStyle =
  | 'standard'
  | 'koi'
  | 'clown'
  | 'puffer'
  | 'angel'
  | 'jelly'
  | 'eel'
  | 'kun'
  | 'arowana';

function resolveFishShape(id: string): FishShapeStyle {
  switch (id) {
    case 'stardew_koi':
      return 'koi';
    case 'coral_clownfish':
      return 'clown';
    case 'blue_moon_puffer':
      return 'puffer';
    case 'rainbow_angelfish':
      return 'angel';
    case 'moonlight_jelly':
      return 'jelly';
    case 'moss_loach':
    case 'crimson_sakura_eel':
    case 'abyssal_star_eel':
      return 'eel';
    case 'starry_kun_hatchling':
      return 'kun';
    case 'golden_arowana':
      return 'arowana';
    default:
      return 'standard';
  }
}

interface SwimFish {
  uid: string;
  species: TankSpeciesEntry;
  shape: FishShapeStyle;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  depth: number; // 0.78 (far) .. 1.18 (near)
  baseScale: number;
  targetX: number;
  targetY: number;
  wanderTimer: number;
  swimPhase: number;
  excitedTimer: number;
  munchCooldown: number;
}

interface FoodPellet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  driftPhase: number;
  restTime: number;
  color: string;
}

interface TankBubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  wobblePhase: number;
  wobbleAmp: number;
  alpha: number;
  starlight?: boolean;
  tint?: string;
}

interface TankParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'heart' | 'sparkle' | 'ring' | 'plusOne';
  color: string;
  size: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
}

interface KelpStalk {
  x: number;
  baseY: number;
  segments: number;
  segLen: number;
  phase: number;
  speed: number;
  foreground: boolean;
}

interface CoralCluster {
  x: number;
  y: number;
  kind: 'stag' | 'fan' | 'dome';
  colorIndex: 0 | 1 | 2 | 3;
  scale: number;
}

interface Pebble {
  x: number;
  y: number;
  w: number;
  h: number;
  shade: number;
}

// ---------------------------------------------------------------------------
// Deterministic Scenery Generators
// ---------------------------------------------------------------------------

function createScenery() {
  const kelps: KelpStalk[] = [
    { x: 42, baseY: 344, segments: 9, segLen: 14, phase: 0.2, speed: 1.5, foreground: true },
    { x: 64, baseY: 338, segments: 7, segLen: 13, phase: 1.4, speed: 1.7, foreground: false },
    { x: 118, baseY: 336, segments: 6, segLen: 12, phase: 2.3, speed: 1.4, foreground: false },
    { x: 248, baseY: 339, segments: 5, segLen: 12, phase: 0.9, speed: 1.6, foreground: false },
    { x: 432, baseY: 337, segments: 6, segLen: 13, phase: 3.1, speed: 1.45, foreground: false },
    { x: 454, baseY: 341, segments: 8, segLen: 13, phase: 4.0, speed: 1.55, foreground: false },
    { x: 654, baseY: 338, segments: 7, segLen: 13, phase: 1.8, speed: 1.6, foreground: false },
    { x: 684, baseY: 346, segments: 9, segLen: 14, phase: 2.9, speed: 1.4, foreground: true },
  ];

  const corals: CoralCluster[] = [
    { x: 152, y: 336, kind: 'stag', colorIndex: 0, scale: 1.0 },
    { x: 186, y: 340, kind: 'dome', colorIndex: 1, scale: 0.9 },
    { x: 298, y: 338, kind: 'fan', colorIndex: 3, scale: 1.05 },
    { x: 382, y: 342, kind: 'dome', colorIndex: 2, scale: 0.85 },
    { x: 504, y: 336, kind: 'stag', colorIndex: 1, scale: 1.0 },
    { x: 534, y: 341, kind: 'fan', colorIndex: 0, scale: 0.85 },
  ];

  const pebbles: Pebble[] = [
    { x: 88, y: 354, w: 14, h: 6, shade: 0 },
    { x: 134, y: 360, w: 10, h: 5, shade: 1 },
    { x: 214, y: 352, w: 16, h: 7, shade: 2 },
    { x: 274, y: 363, w: 12, h: 5, shade: 0 },
    { x: 344, y: 356, w: 18, h: 7, shade: 1 },
    { x: 410, y: 364, w: 11, h: 5, shade: 2 },
    { x: 484, y: 355, w: 15, h: 6, shade: 0 },
    { x: 556, y: 362, w: 12, h: 5, shade: 1 },
    { x: 636, y: 356, w: 16, h: 7, shade: 2 },
  ];

  const motes: AmbientMote[] = Array.from({ length: 24 }, (_, i) => ({
    x: ((i * 97) % (CANVAS_W - 40)) + 20,
    y: ((i * 53) % (SEABED_BASE_Y - 50)) + 34,
    vx: ((i % 5) - 2) * 4.5,
    vy: 5 + (i % 4) * 3.5,
    phase: i * 0.7,
    size: i % 3 === 0 ? 3 : 2,
  }));

  const bubbles: TankBubble[] = Array.from({ length: 18 }, (_, i) => ({
    x: ((i * 73 + 35) % (CANVAS_W - 40)) + 20,
    y: ((i * 41) % (SEABED_BASE_Y - 30)) + 30,
    r: i % 4 === 0 ? 4 : i % 2 === 0 ? 3 : 2,
    vy: 18 + (i % 5) * 6,
    wobblePhase: i * 1.1,
    wobbleAmp: 5 + (i % 3) * 3,
    alpha: 0.5 + (i % 3) * 0.16,
  }));

  return { kelps, corals, pebbles, motes, bubbles };
}

function getBaseScaleForSpecies(species: TankSpeciesEntry): number {
  if (species.isVisitor) return 0.92;
  switch (species.rarity) {
    case 'legendary':
      return 1.24;
    case 'epic':
      return 1.12;
    case 'rare':
      return 1.0;
    default:
      return 0.9;
  }
}

function buildTankFishList(caughtFish: Record<string, number>): SwimFish[] {
  const caughtEntries = FISH_SPECIES.filter((f) => (caughtFish[f.id] ?? 0) > 0);
  const spawnList: TankSpeciesEntry[] = [];

  if (caughtEntries.length === 0) {
    spawnList.push(...STARTER_VISITOR_GUPPIES);
  } else {
    // Guarantee every caught species appears at least once
    for (const species of caughtEntries) {
      spawnList.push(species);
    }
    // Add lively extra companions if the player caught multiples (capped at 22 fish)
    const maxExtra = Math.max(0, 22 - spawnList.length);
    let extraAdded = 0;
    for (const species of caughtEntries) {
      if (extraAdded >= maxExtra) break;
      const count = caughtFish[species.id] ?? 0;
      const bonusCopies = count >= 6 ? 2 : count >= 3 ? 1 : 0;
      for (let i = 0; i < bonusCopies && extraAdded < maxExtra; i++) {
        spawnList.push(species);
        extraAdded++;
      }
    }
  }

  return spawnList.map((species, idx) => {
    const facing: 1 | -1 = idx % 2 === 0 ? 1 : -1;
    const depth = 0.8 + ((idx * 0.19) % 0.36);
    const x = 80 + ((idx * 113 + 47) % (CANVAS_W - 160));
    const y = 72 + ((idx * 67 + 29) % (SEABED_BASE_Y - 116));
    return {
      uid: `${species.id}_${idx}`,
      species,
      shape: resolveFishShape(species.id),
      x,
      y,
      vx: facing * (22 + (idx % 4) * 7),
      vy: ((idx % 3) - 1) * 5,
      facing,
      depth,
      baseScale: getBaseScaleForSpecies(species),
      targetX: 90 + ((idx * 179 + 83) % (CANVAS_W - 180)),
      targetY: 70 + ((idx * 89 + 37) % (SEABED_BASE_Y - 120)),
      wanderTimer: 1.5 + (idx % 5) * 0.8,
      swimPhase: idx * 1.3,
      excitedTimer: 0,
      munchCooldown: 0,
    };
  });
}

// ---------------------------------------------------------------------------
// Crisp Pixel SVG Preview (for Info Card & Species Strip)
// ---------------------------------------------------------------------------

function PixelFishIcon({
  bodyColor,
  finColor,
  locked = false,
  size = 44,
}: {
  bodyColor: string;
  finColor: string;
  locked?: boolean;
  size?: number;
}) {
  const body = locked ? '#334155' : bodyColor;
  const fin = locked ? '#1e293b' : finColor;
  const shine = locked ? '#475569' : 'rgba(255,255,255,0.48)';
  const eye = locked ? '#64748b' : '#0f172a';

  return (
    <svg
      width={size}
      height={Math.round(size * 0.68)}
      viewBox="0 0 24 16"
      style={{ imageRendering: 'pixelated' }}
      className="shrink-0"
      aria-hidden="true"
    >
      <rect x="1" y="4" width="2" height="2" fill={fin} />
      <rect x="2" y="6" width="3" height="4" fill={fin} />
      <rect x="1" y="10" width="2" height="2" fill={fin} />
      <rect x="9" y="2" width="6" height="2" fill={fin} />
      <rect x="11" y="1" width="3" height="1" fill={fin} />
      <rect x="10" y="12" width="4" height="2" fill={fin} />
      <rect x="5" y="5" width="14" height="6" fill={body} />
      <rect x="7" y="4" width="10" height="8" fill={body} />
      <rect x="19" y="6" width="2" height="4" fill={body} />
      <rect x="21" y="7" width="1" height="2" fill={body} />
      <rect x="8" y="5" width="7" height="2" fill={shine} />
      <rect x="11" y="8" width="3" height="2" fill={fin} />
      <rect x="16" y="6" width="2" height="2" fill={locked ? eye : '#ffffff'} />
      <rect x="17" y="6" width="1" height="2" fill={eye} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Canvas Pixel Drawing Helpers (ZERO blur filters, crisp pixel art)
// ---------------------------------------------------------------------------

function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  scale = 2
) {
  const s = Math.max(1, Math.round(scale));
  const ox = Math.round(cx - 2.5 * s);
  const oy = Math.round(cy - 2 * s);
  const pattern = [
    [0, 1, 0, 1, 0],
    [1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 0, 0],
  ];
  ctx.fillStyle = color;
  for (let row = 0; row < pattern.length; row++) {
    for (let col = 0; col < pattern[row].length; col++) {
      if (pattern[row][col]) {
        ctx.fillRect(ox + col * s, oy + row * s, s, s);
      }
    }
  }
  ctx.fillStyle = '#fff1f2';
  ctx.fillRect(ox + s, oy + s, s, s);
}

function drawPixelStarSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number
) {
  ctx.save();
  try {
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = color;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const s = Math.max(1, Math.round(size));
    ctx.fillRect(rx - s, ry, s * 2 + 1, 1);
    ctx.fillRect(rx, ry - s, 1, s * 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rx, ry, 1, 1);
  } finally {
    ctx.restore();
  }
}

function drawKelp(
  ctx: CanvasRenderingContext2D,
  stalk: KelpStalk,
  t: number,
  theme: TankThemeConfig
) {
  let prevX = stalk.x;
  const alpha = stalk.foreground ? 0.92 : 0.78;
  ctx.save();
  try {
    ctx.globalAlpha = alpha;

    for (let i = 1; i <= stalk.segments; i++) {
      const ratio = i / stalk.segments;
      const sway = Math.sin(t * stalk.speed + stalk.phase + i * 0.52) * (3 + ratio * 10);
      const nx = stalk.x + sway;
      const ny = stalk.baseY - i * stalk.segLen;
      const w = i === stalk.segments ? 4 : i > stalk.segments - 2 ? 5 : 6;

      // Stem pixel block
      pxRect(ctx, (prevX + nx) * 0.5 - w / 2, ny, w, stalk.segLen + 2, theme.kelpDark);
      pxRect(ctx, (prevX + nx) * 0.5 - w / 2 + 1, ny + 1, Math.max(2, w - 2), stalk.segLen, theme.kelpLight);

      // Side leaf frond
      if (i >= 2 && i < stalk.segments) {
        const dir = i % 2 === 0 ? 1 : -1;
        const leafX = nx + dir * 4;
        pxRect(ctx, leafX, ny + 3, 6 * dir, 4, theme.kelpLight);
        pxRect(ctx, leafX + dir * 4, ny + 2, 3 * dir, 3, theme.kelpTip);
      }
      if (i === stalk.segments) {
        pxRect(ctx, nx - 2, ny - 3, 4, 4, theme.kelpTip);
      }

      prevX = nx;
    }
  } finally {
    ctx.restore();
  }
}

function drawCoral(
  ctx: CanvasRenderingContext2D,
  coral: CoralCluster,
  t: number,
  theme: TankThemeConfig
) {
  const baseColor = theme.coralPalette[coral.colorIndex];
  const s = coral.scale;
  const x = Math.round(coral.x);
  const y = Math.round(coral.y);
  const sway = Math.sin(t * 1.4 + coral.x * 0.05) * 1.2;

  ctx.save();
  try {
    if (coral.kind === 'stag') {
      // Trunk
      pxRect(ctx, x - 4 * s, y - 16 * s, 8 * s, 18 * s, baseColor);
      // Left branch
      pxRect(ctx, x - 14 * s + sway, y - 24 * s, 6 * s, 14 * s, baseColor);
      pxRect(ctx, x - 12 * s + sway, y - 14 * s, 10 * s, 5 * s, baseColor);
      // Right branch
      pxRect(ctx, x + 8 * s + sway, y - 28 * s, 6 * s, 18 * s, baseColor);
      pxRect(ctx, x + 2 * s + sway, y - 16 * s, 10 * s, 5 * s, baseColor);
      // Center tip
      pxRect(ctx, x - 3 * s + sway * 0.6, y - 30 * s, 6 * s, 16 * s, baseColor);
      // Bright pixel tips
      pxRect(ctx, x - 13 * s + sway, y - 25 * s, 4 * s, 3 * s, 'rgba(255,255,255,0.45)');
      pxRect(ctx, x - 2 * s + sway * 0.6, y - 31 * s, 4 * s, 3 * s, 'rgba(255,255,255,0.45)');
      pxRect(ctx, x + 9 * s + sway, y - 29 * s, 4 * s, 3 * s, 'rgba(255,255,255,0.45)');
    } else if (coral.kind === 'dome') {
      pxRect(ctx, x - 14 * s, y - 8 * s, 28 * s, 10 * s, baseColor);
      pxRect(ctx, x - 11 * s, y - 14 * s, 22 * s, 8 * s, baseColor);
      pxRect(ctx, x - 7 * s, y - 17 * s, 14 * s, 4 * s, baseColor);
      // Pixel ridges
      pxRect(ctx, x - 9 * s, y - 11 * s, 4 * s, 3 * s, 'rgba(255,255,255,0.34)');
      pxRect(ctx, x - 1 * s, y - 14 * s, 5 * s, 3 * s, 'rgba(255,255,255,0.34)');
      pxRect(ctx, x + 6 * s, y - 9 * s, 4 * s, 3 * s, 'rgba(255,255,255,0.34)');
    } else {
      // Sea fan
      pxRect(ctx, x - 2 * s, y - 14 * s, 4 * s, 16 * s, baseColor);
      pxRect(ctx, x - 14 * s + sway, y - 24 * s, 28 * s, 12 * s, baseColor);
      pxRect(ctx, x - 10 * s + sway, y - 28 * s, 20 * s, 6 * s, baseColor);
      // Lattice holes for crisp pixel texture
      pxRect(ctx, x - 8 * s + sway, y - 21 * s, 3 * s, 3 * s, 'rgba(0,0,0,0.22)');
      pxRect(ctx, x + 4 * s + sway, y - 22 * s, 3 * s, 3 * s, 'rgba(0,0,0,0.22)');
      pxRect(ctx, x - 2 * s + sway, y - 18 * s, 4 * s, 3 * s, 'rgba(255,255,255,0.32)');
    }
  } finally {
    ctx.restore();
  }
}

function drawTreasureChest(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  openAmount: number,
  t: number
) {
  const bx = Math.round(x);
  const by = Math.round(y);

  // Subtle grounded shadow on sand
  pxRect(ctx, bx - 22, by + 18, 44, 5, 'rgba(0,0,0,0.24)');

  // Chest base (oak wood)
  pxRect(ctx, bx - 18, by, 36, 19, '#7c3f1d');
  pxRect(ctx, bx - 16, by + 2, 32, 15, '#9a5428');
  // Plank lines
  pxRect(ctx, bx - 16, by + 7, 32, 2, '#6b3416');
  pxRect(ctx, bx - 16, by + 13, 32, 2, '#6b3416');
  // Gold corner straps
  pxRect(ctx, bx - 18, by, 4, 19, '#eab308');
  pxRect(ctx, bx + 14, by, 4, 19, '#eab308');
  pxRect(ctx, bx - 18, by + 15, 36, 4, '#ca8a04');

  // Inside golden glow when lid lifts
  const lidLift = Math.round(openAmount * 7);
  if (lidLift > 0) {
    pxRect(ctx, bx - 15, by - lidLift + 1, 30, lidLift + 2, '#451a03');
    // Stacked pixel coins inside
    pxRect(ctx, bx - 12, by - 2, 24, 4, '#facc15');
    pxRect(ctx, bx - 8, by - 4, 16, 3, '#fef08a');
    // Upward translucent shimmer rays (no blur!)
    ctx.save();
    try {
      ctx.globalAlpha = openAmount * (0.28 + 0.1 * Math.sin(t * 7));
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(bx - 12, by - 2);
      ctx.lineTo(bx + 12, by - 2);
      ctx.lineTo(bx + 22, by - 36);
      ctx.lineTo(bx - 22, by - 36);
      ctx.closePath();
      ctx.fill();
    } finally {
      ctx.restore();
    }
  }

  // Chest lid
  const lidY = by - 10 - lidLift;
  pxRect(ctx, bx - 19, lidY, 38, 11, '#8c4922');
  pxRect(ctx, bx - 17, lidY - 2, 34, 4, '#a85b2c');
  pxRect(ctx, bx - 15, lidY - 3, 30, 2, '#c06f3b');
  // Lid gold bands
  pxRect(ctx, bx - 19, lidY, 4, 11, '#facc15');
  pxRect(ctx, bx + 15, lidY, 4, 11, '#facc15');
  pxRect(ctx, bx - 19, lidY + 8, 38, 3, '#eab308');

  // Center brass lock clasp
  pxRect(ctx, bx - 4, by - 3 - Math.round(lidLift * 0.5), 8, 8, '#fde047');
  pxRect(ctx, bx - 2, by - 1 - Math.round(lidLift * 0.5), 4, 4, '#78350f');
}

function drawPixelFish(
  ctx: CanvasRenderingContext2D,
  fish: SwimFish,
  t: number,
  isSelected: boolean,
  isHovered: boolean,
  hasCrownTrophy: boolean
) {
  const { species, shape, x, y, facing, depth, baseScale, swimPhase, excitedTimer } = fish;
  const scale = depth * baseScale;
  const p = 2 * scale; // Pixel unit size
  const speedBoost = excitedTimer > 0 ? 1.85 : 1.0;
  const wag = Math.sin(t * 7.5 * speedBoost + swimPhase);
  const finFlutter = Math.sin(t * 9.5 * speedBoost + swimPhase * 1.3);

  ctx.save();
  try {
    ctx.translate(Math.round(x), Math.round(y));

    // Rarity shimmer aura for epic / legendary (layered crisp pixel glow, ZERO blur)
    if (species.rarity === 'epic' || species.rarity === 'legendary') {
      const auraColor = species.rarity === 'legendary' ? '#fde047' : '#c084fc';
      const auraPulse = 0.14 + 0.08 * Math.sin(t * 4.2 + swimPhase);
      ctx.save();
      try {
        ctx.globalAlpha = auraPulse;
        ctx.fillStyle = auraColor;
        ctx.fillRect(Math.round(-16 * p), Math.round(-8 * p), Math.round(32 * p), Math.round(16 * p));
        ctx.globalAlpha = auraPulse * 0.7;
        ctx.fillRect(Math.round(-13 * p), Math.round(-10 * p), Math.round(26 * p), Math.round(20 * p));
      } finally {
        ctx.restore();
      }

      // Orbiting pixel sparkles
      const s1x = Math.cos(t * 2.4 + swimPhase) * 15 * p;
      const s1y = Math.sin(t * 3.1 + swimPhase) * 8 * p;
      const s2x = Math.cos(t * 2.1 + swimPhase + 3.1) * 14 * p;
      const s2y = Math.sin(t * 2.7 + swimPhase + 2.2) * 9 * p;
      drawPixelStarSparkle(ctx, s1x, s1y, 2, auraColor, 0.85);
      drawPixelStarSparkle(ctx, s2x, s2y, 2, '#ffffff', 0.75);
    }

    // Flip horizontally according to facing direction (sprite faces right by default)
    ctx.save();
    try {
      ctx.scale(facing, 1);

  // Subtle pitch tilt based on vertical velocity
  const pitch = Math.max(-0.22, Math.min(0.22, fish.vy * 0.0045));
  ctx.rotate(pitch);

  const body = species.bodyColor;
  const fin = species.finColor;
  const r = (gx: number, gy: number, gw: number, gh: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(gx * p), Math.round(gy * p), Math.max(1, Math.round(gw * p)), Math.max(1, Math.round(gh * p)));
  };

  if (shape === 'jelly') {
    // Pulsing moonlight jellyfish
    const pulse = Math.sin(t * 4.2 + swimPhase);
    const domeW = 10 + pulse * 1.1;
    // Translucent outer umbrella
    ctx.globalAlpha = 0.88;
    r(-domeW / 2, -6, domeW, 5, body);
    r(-domeW / 2 + 1.5, -8, domeW - 3, 3, body);
    r(-domeW / 2 + 2.5, -7, domeW - 5, 2, fin);
    // Glowing core
    r(-2, -5, 4, 2, '#ffffff');
    // Waving tentacles
    for (let ti = -3; ti <= 3; ti += 2) {
      const tw = Math.sin(t * 5.2 + swimPhase + ti) * 1.4;
      r(ti - 0.5 + tw * 0.5, -1, 1.3, 4, fin);
      r(ti - 0.5 + tw, 3, 1.2, 4, body);
    }
    ctx.globalAlpha = 1;
    // Cute eyes on bell
    r(1.5, -4, 1.5, 1.5, '#0f172a');
    r(-2.5, -4, 1.5, 1.5, '#0f172a');
  } else if (shape === 'eel') {
    // Sinuous multi-segment pixel eel / loach
    const segCount = 7;
    for (let i = segCount - 1; i >= 0; i--) {
      const sx = 6 - i * 2.6;
      const sy = Math.sin(t * 6.5 + swimPhase - i * 0.75) * (0.9 + i * 0.25);
      const h = i === 0 ? 4.4 : i === segCount - 1 ? 2.4 : 3.8 - i * 0.18;
      // Ribbon dorsal fin
      r(sx - 1, sy - h / 2 - 1.3, 2.8, 1.5, fin);
      // Body segment
      r(sx - 1.5, sy - h / 2, 3.3, h, body);
      // Star dust dots on abyssal star eel
      if (species.id === 'abyssal_star_eel' && i % 2 === 1) {
        r(sx, sy - 0.5, 1.1, 1.1, '#fef08a');
      }
    }
    // Head highlight + eye
    r(4.5, -2.2, 3.2, 1.2, 'rgba(255,255,255,0.35)');
    r(5.8, -1.2, 1.8, 1.8, '#ffffff');
    r(6.6, -1.0, 1.0, 1.4, '#0f172a');
  } else if (shape === 'puffer') {
    // Plump round pufferfish
    const puff = 1 + 0.06 * Math.sin(t * 4 + swimPhase);
    const tailY = wag * 1.6;
    // Tail
    r(-10, -2 + tailY, 3, 4, fin);
    r(-12, -3.5 + tailY, 2, 2.5, fin);
    r(-12, 1 + tailY, 2, 2.5, fin);
    // Tiny spines
    r(-2, -7.5 * puff, 1.5, 2, fin);
    r(2, -7.5 * puff, 1.5, 2, fin);
    r(-2, 5.5 * puff, 1.5, 2, fin);
    r(2, 5.5 * puff, 1.5, 2, fin);
    // Round plump body
    r(-7 * puff, -5 * puff, 14 * puff, 10 * puff, body);
    r(-5 * puff, -6.5 * puff, 10 * puff, 13 * puff, body);
    // Lighter cream belly
    r(-5 * puff, 1.5 * puff, 10 * puff, 4 * puff, '#e0f2fe');
    // Highlight
    r(-3, -4.5, 6, 2, 'rgba(255,255,255,0.4)');
    // Fluttering side fin
    r(-1, 0 + finFlutter * 0.8, 3, 2, fin);
    // Big cute eye
    r(3.2, -2.8, 2.4, 2.4, '#ffffff');
    r(4.2, -2.3, 1.3, 1.6, '#0f172a');
  } else if (shape === 'angel') {
    // Tall iridescent angelfish
    const tailY = wag * 1.5;
    r(-11, -2.5 + tailY, 3, 5, fin);
    r(-13, -4 + tailY, 2, 2.5, fin);
    r(-13, 1.5 + tailY, 2, 2.5, fin);
    // Tall sweeping dorsal & ventral fins
    r(-5, -9, 7, 4, fin);
    r(-3, -11.5, 4, 3, fin);
    r(-5, 5, 7, 4, fin);
    r(-3, 8.5, 4, 3, fin);
    // Diamond body
    r(-8, -4, 15, 8, body);
    r(-5, -6, 10, 12, body);
    r(7, -2.5, 2.5, 5, body);
    // Rainbow bands
    r(-4, -5.5, 2, 11, '#fde047');
    r(0.5, -5.5, 2, 11, '#38bdf8');
    // Eye
    r(3.8, -2, 2, 2, '#ffffff');
    r(4.7, -1.8, 1.1, 1.6, '#0f172a');
  } else if (shape === 'kun') {
    // Majestic Legendary Starry Kun Hatchling
    const tailY = wag * 1.9;
    // Broad celestial tail flukes
    r(-14, -2 + tailY, 5, 4, body);
    r(-17, -5.5 + tailY, 4, 4, fin);
    r(-17, 1.5 + tailY, 4, 4, fin);
    // Flowing golden wing-fins
    r(-4, -8.5 + finFlutter * 0.7, 9, 3.5, fin);
    r(-2, 5 + finFlutter * 0.8, 8, 3.5, fin);
    // Whale-kun body
    r(-10, -5, 20, 10, body);
    r(-7, -6.5, 15, 13, body);
    r(10, -3.5, 3, 7, body);
    // Starry belly & constellations
    r(-6, 2, 15, 3.5, 'rgba(254, 240, 138, 0.45)');
    r(-5, -3.5, 1.6, 1.6, '#fef08a');
    r(-1, -1.5, 1.4, 1.4, '#ffffff');
    r(3, -4, 1.6, 1.6, '#67e8f9');
    // Gentle wise eye
    r(6.5, -2.2, 2.3, 2.3, '#ffffff');
    r(7.5, -1.8, 1.3, 1.5, '#0f172a');
  } else {
    // Standard / Koi / Clownfish / Arowana pixel fish
    const isLong = shape === 'arowana';
    const len = isLong ? 16 : 13;
    const halfLen = len / 2;
    const tailY = wag * 1.8;

    // Animated Tail Fin
    r(-halfLen - 4.5, -2 + tailY * 0.65, 3.5, 4, fin);
    r(-halfLen - 6.8, -4.5 + tailY, 2.8, 3, fin);
    r(-halfLen - 6.8, 1.5 + tailY, 2.8, 3, fin);

    // Dorsal & Ventral Fins
    r(-3, -6.2, isLong ? 9 : 6.5, 2.4, fin);
    r(-1, -7.4, 3.5, 1.4, fin);
    r(-2, 4, 4.5, 2.2, fin);

    // Main Body
    r(-halfLen - 1, -3.5, len + 2, 7, body);
    r(-halfLen + 1, -4.8, len - 2, 9.6, body);
    // Snout
    r(halfLen + 1, -2.2, 2, 4.4, body);

    // Subtle upper highlight
    r(-halfLen + 2, -3.8, len - 5, 1.8, 'rgba(255,255,255,0.36)');

    // Species-specific markings
    if (shape === 'clown') {
      r(-2.5, -4.5, 2.2, 9, '#ffffff');
      r(2.5, -4.2, 2.0, 8.4, '#ffffff');
    } else if (shape === 'koi') {
      r(-4, -3.5, 4, 4, '#ffffff');
      r(1, -1, 3.5, 4.5, '#ffffff');
      r(2, -4, 2.5, 2.5, '#ef4444');
    } else if (shape === 'arowana') {
      r(-5, -2, 10, 1.4, '#fef08a');
      r(-4, 0.5, 8, 1.4, '#fde047');
      // Dragon whiskers
      r(halfLen + 2.5, 1.2, 2.5, 1, fin);
    }

    // Fluttering Pectoral Fin
    r(-0.5, 0.5 + finFlutter * 0.7, 3.4, 2.2, fin);

    // Cute Pixel Eye
    r(halfLen - 2.6, -2.2, 2.2, 2.2, '#ffffff');
    r(halfLen - 1.6, -2.0, 1.2, 1.7, '#0f172a');
  }
    } finally {
      ctx.restore(); // unflip & unrotate
    }

  // Gleaming integer-pixel golden crown above crown-trophy species (zero blur)
  if (hasCrownTrophy) {
    const crownY = Math.round(-10 * p - 6 + Math.sin(t * 5 + swimPhase) * 1.5);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-6, crownY - 1, 12, 7);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-5, crownY + 2, 10, 3);
    ctx.fillRect(-5, crownY, 2, 2);
    ctx.fillRect(-1, crownY - 1, 2, 3);
    ctx.fillRect(3, crownY, 2, 2);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(-1, crownY, 2, 1);
    ctx.fillRect(-4, crownY + 3, 8, 1);
  }

  // Selected or Hovered Crisp Pixel Bracket + Bobbing Indicator
  if (isSelected || isHovered) {
    const bw = Math.round(18 * p);
    const bh = Math.round(11 * p);
    const col = isSelected ? '#fde047' : 'rgba(255,255,255,0.8)';
    const cl = 6;
    ctx.fillStyle = col;
    // Top-left corner
    ctx.fillRect(-bw, -bh, cl, 2);
    ctx.fillRect(-bw, -bh, 2, cl);
    // Top-right corner
    ctx.fillRect(bw - cl, -bh, cl, 2);
    ctx.fillRect(bw - 2, -bh, 2, cl);
    // Bottom-left corner
    ctx.fillRect(-bw, bh - 2, cl, 2);
    ctx.fillRect(-bw, bh - cl, 2, cl);
    // Bottom-right corner
    ctx.fillRect(bw - cl, bh - 2, cl, 2);
    ctx.fillRect(bw - 2, bh - cl, 2, cl);

    if (isSelected) {
      const caretY = -bh - 8 + Math.round(Math.sin(t * 6) * 2);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-4, caretY, 8, 2);
      ctx.fillRect(-2, caretY + 2, 4, 2);
      ctx.fillRect(-1, caretY + 4, 2, 2);
    }
  }
  } finally {
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function AquariumModal({
  open,
  onClose,
  onGoFishing,
}: AquariumModalProps) {
  const [meta, setMeta] = useState<TownMetaState>(() => loadTownMeta());
  const [honeyCoins, setHoneyCoins] = useState<number>(() => getTownHoneyCoins());
  const [themeId, setThemeId] = useState<TankThemeId>(() => loadSavedTankTheme());
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string | null>(null);
  const [codexPage, setCodexPage] = useState<number>(0);
  const [inspectorVisible, setInspectorVisible] = useState<boolean>(false);
  const [isHoveringFish, setIsHoveringFish] = useState<boolean>(false);
  const [bubbleCurtainActive, setBubbleCurtainActive] = useState<boolean>(false);
  const [pelletsEaten, setPelletsEaten] = useState<number>(0);
  const [feedingCombo, setFeedingCombo] = useState<number>(0);
  const [dailyRewardsClaimed, setDailyRewardsClaimed] = useState<number>(
    () => loadDailyFeedRecord().rewardsClaimed
  );
  const [pelletsTowardsNext, setPelletsTowardsNext] = useState<number>(
    () => loadDailyFeedRecord().pelletsTowardsNext
  );
  const [tankBox, setTankBox] = useState<{ width: number; height: number } | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    text: string;
    tone: 'ok' | 'err';
  } | null>(null);

  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const sprinkleBtnRef = useRef<HTMLButtonElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<TankThemeId>(themeId);
  const selectedIdRef = useRef<string | null>(selectedSpeciesId);
  const selectedUidRef = useRef<string | null>(null);
  const hoveredUidRef = useRef<string | null>(null);
  const crownSpeciesRef = useRef<ReadonlySet<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef<number>(0);
  const feedingComboTimerRef = useRef<number | null>(null);
  const bloopAudioCtxRef = useRef<AudioContext | null>(null);
  const bloopMasterGainRef = useRef<GainNode | null>(null);
  const bloopCompressorRef = useRef<DynamicsCompressorNode | null>(null);
  const bloopSuspendedByVisRef = useRef<boolean>(false);
  const bloopActiveVoicesRef = useRef<number>(0);
  const bloopLastPlayMsRef = useRef<number>(0);
  const bloopFallbackTimersRef = useRef<Set<number>>(new Set());
  const bloopSessionIdRef = useRef<number>(0);

  // Simulation state refs (kept out of React state for buttery 60fps canvas animation)
  const sceneryRef = useRef(createScenery());
  const fishRef = useRef<SwimFish[]>([]);
  const pelletsRef = useRef<FoodPellet[]>([]);
  const particlesRef = useRef<TankParticle[]>([]);
  const nextPelletIdRef = useRef<number>(1);
  const chestCycleRef = useRef<number>(0);
  const lastMunchSoundRef = useRef<number>(0);
  const pelletsEatenRef = useRef<number>(0);
  const feedingComboRef = useRef<number>(0);
  const dailyFeedDateRef = useRef<string>(loadDailyFeedRecord().date);
  const dailyRewardsRef = useRef<number>(loadDailyFeedRecord().rewardsClaimed);
  const pelletsTowardsNextRef = useRef<number>(loadDailyFeedRecord().pelletsTowardsNext);
  const bubbleCurtainTimerRef = useRef<number>(0);
  const bubbleCurtainEmitAccRef = useRef<number>(0);
  const caughtFishSigRef = useRef<string>('');
  const claimedMilestonesSigRef = useRef<string>('');

  themeRef.current = themeId;
  selectedIdRef.current = selectedSpeciesId;

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastSeqRef.current += 1;
    setToast({ id: toastSeqRef.current, text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  // Derive caught species, trophy records & sorted display list
  const caughtSpecies = useMemo(
    () => FISH_SPECIES.filter((f) => (meta.caughtFish[f.id] ?? 0) > 0),
    [meta.caughtFish]
  );

  const trophySummary = useMemo(() => {
    const ext = meta as TownMetaWithFishTrophies;
    const recordSizes = ext.fishRecordSizes ?? {};
    const crownCounts = ext.fishCrownCounts ?? {};
    const crownSet = new Set<string>();
    let totalCrownCatches = 0;
    let bestRecord: { species: FishSpeciesDef; cm: number } | null = null;

    for (const sp of FISH_SPECIES) {
      if ((meta.caughtFish[sp.id] ?? 0) <= 0) continue;
      const crowns = Number(crownCounts[sp.id] ?? 0);
      if (Number.isFinite(crowns) && crowns > 0) {
        crownSet.add(sp.id);
        totalCrownCatches += Math.floor(crowns);
      }
      const cm = Number(recordSizes[sp.id] ?? 0);
      if (Number.isFinite(cm) && cm > 0 && (!bestRecord || cm > bestRecord.cm)) {
        bestRecord = { species: sp, cm };
      }
    }

    return {
      recordSizes,
      crownCounts,
      crownSet,
      totalCrownSpecies: crownSet.size,
      totalCrownCatches,
      bestRecord,
    };
  }, [meta]);

  crownSpeciesRef.current = trophySummary.crownSet;

  const hasCaughtAnyFish = caughtSpecies.length > 0;

  const milestoneStatus = useMemo(
    () => getFishingMilestoneStatus(meta),
    [meta]
  );

  const handleClaimFishingMilestone = useCallback(
    (tierId: string) => {
      const res = claimFishingMilestoneReward(tierId);
      caughtFishSigRef.current = getCaughtFishSignature(res.meta.caughtFish);
      claimedMilestonesSigRef.current = (res.meta.claimedFishingMilestones ?? []).join(',');
      setMeta(res.meta);
      setHoneyCoins(res.coinsTotal);
      if (res.ok) {
        soundEngine.playHeal();
        const matched = milestoneStatus.milestones.find(
          (entry) => entry.milestone.id === tierId
        );
        const titleLabel = matched?.milestone.badgeTitle ?? '鱼种里程碑';
        showToast(`里程碑达成！解锁「${titleLabel}」，获得 +${res.reward} 蜜罐币！`, 'ok');
        window.requestAnimationFrame(() => {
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
          const nextClaimBtn = modalEl?.querySelector<HTMLButtonElement>(
            'button[data-aquarium-milestone-claim="true"]:not(:disabled)'
          );
          const target = nextClaimBtn ?? sprinkleBtnRef.current ?? modalEl;
          if (target && target.isConnected) target.focus({ preventScroll: true });
        });
      } else {
        soundEngine.playHurt();
        showToast(res.reason || '存档写入失败，请清理存储空间后重试', 'err');
      }
    },
    [milestoneStatus.milestones, showToast]
  );

  const sortedCodexStrip = useMemo(() => {
    const rarityOrder: Record<RarityTier, number> = {
      legendary: 4,
      epic: 3,
      rare: 2,
      common: 1,
    };
    return [...FISH_SPECIES].sort((a, b) => {
      const aOwned = (meta.caughtFish[a.id] ?? 0) > 0 ? 1 : 0;
      const bOwned = (meta.caughtFish[b.id] ?? 0) > 0 ? 1 : 0;
      if (aOwned !== bOwned) return bOwned - aOwned;
      if (aOwned === 0) {
        if (rarityOrder[a.rarity] !== rarityOrder[b.rarity]) {
          return rarityOrder[a.rarity] - rarityOrder[b.rarity];
        }
        return a.coins - b.coins;
      }
      if (rarityOrder[a.rarity] !== rarityOrder[b.rarity]) {
        return rarityOrder[b.rarity] - rarityOrder[a.rarity];
      }
      return b.coins - a.coins;
    });
  }, [meta.caughtFish]);

  const codexTotalPages = Math.max(1, Math.ceil(sortedCodexStrip.length / CODEX_PAGE_SIZE));
  const clampedCodexPage = Math.min(codexPage, codexTotalPages - 1);
  const visibleCodexStrip = useMemo(
    () =>
      sortedCodexStrip.slice(
        clampedCodexPage * CODEX_PAGE_SIZE,
        (clampedCodexPage + 1) * CODEX_PAGE_SIZE
      ),
    [sortedCodexStrip, clampedCodexPage]
  );

  const prevCodexSyncRef = useRef<{ speciesId: string | null; targetPage: number | null }>({
    speciesId: null,
    targetPage: null,
  });

  useEffect(() => {
    if (!selectedSpeciesId) {
      prevCodexSyncRef.current = { speciesId: null, targetPage: null };
      return;
    }
    const idx = sortedCodexStrip.findIndex((fish) => fish.id === selectedSpeciesId);
    if (idx < 0) {
      prevCodexSyncRef.current = { speciesId: selectedSpeciesId, targetPage: null };
      return;
    }
    const targetPage = Math.floor(idx / CODEX_PAGE_SIZE);
    const prev = prevCodexSyncRef.current;
    prevCodexSyncRef.current = { speciesId: selectedSpeciesId, targetPage };
    if (prev.speciesId === selectedSpeciesId && prev.targetPage === targetPage) {
      return;
    }
    setCodexPage((cur) => (cur === targetPage ? cur : targetPage));
  }, [selectedSpeciesId, sortedCodexStrip]);

  const selectedEntry: TankSpeciesEntry | null = useMemo(() => {
    if (selectedSpeciesId) {
      const fromCodex = FISH_SPECIES.find((f) => f.id === selectedSpeciesId);
      if (fromCodex) return fromCodex;
      const fromVisitors = STARTER_VISITOR_GUPPIES.find((f) => f.id === selectedSpeciesId);
      if (fromVisitors) return fromVisitors;
    }
    if (caughtSpecies.length > 0) {
      return sortedCodexStrip[0];
    }
    return STARTER_VISITOR_GUPPIES[0];
  }, [selectedSpeciesId, caughtSpecies.length, sortedCodexStrip]);

  // Refresh town data and rebuild swimming fish whenever modal opens or save slot changes
  useEffect(() => {
    if (!open) {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (feedingComboTimerRef.current !== null) {
        window.clearTimeout(feedingComboTimerRef.current);
        feedingComboTimerRef.current = null;
      }
      return;
    }

    const resetAndReloadFromSave = () => {
      const freshMeta = loadTownMeta();
      const dailyRec = loadDailyFeedRecord();
      setMeta(freshMeta);
      setHoneyCoins(getTownHoneyCoins());
      setThemeId(loadSavedTankTheme());
      setCodexPage(0);
      setPelletsEaten(0);
      setFeedingCombo(0);
      setDailyRewardsClaimed(dailyRec.rewardsClaimed);
      setPelletsTowardsNext(dailyRec.pelletsTowardsNext);
      setInspectorVisible(false);
      setIsHoveringFish(false);
      setBubbleCurtainActive(false);
      setToast(null);
      pelletsEatenRef.current = 0;
      feedingComboRef.current = 0;
      if (feedingComboTimerRef.current !== null) {
        window.clearTimeout(feedingComboTimerRef.current);
        feedingComboTimerRef.current = null;
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      dailyFeedDateRef.current = dailyRec.date;
      dailyRewardsRef.current = dailyRec.rewardsClaimed;
      pelletsTowardsNextRef.current = dailyRec.pelletsTowardsNext;
      pelletsRef.current = [];
      particlesRef.current = [];
      selectedUidRef.current = null;
      hoveredUidRef.current = null;
      bubbleCurtainTimerRef.current = 0;
      bubbleCurtainEmitAccRef.current = 0;

      const spawned = buildTankFishList(freshMeta.caughtFish);
      caughtFishSigRef.current = getCaughtFishSignature(freshMeta.caughtFish);
      claimedMilestonesSigRef.current = (freshMeta.claimedFishingMilestones ?? []).join(',');
      fishRef.current = spawned;

      // Default selection: rarest caught species or first visitor guppy
      const freshCaught = FISH_SPECIES.filter((f) => (freshMeta.caughtFish[f.id] ?? 0) > 0);
      if (freshCaught.length > 0) {
        const rarityRank: Record<RarityTier, number> = {
          legendary: 4,
          epic: 3,
          rare: 2,
          common: 1,
        };
        const best = [...freshCaught].sort(
          (a, b) => rarityRank[b.rarity] - rarityRank[a.rarity] || b.coins - a.coins
        )[0];
        setSelectedSpeciesId(best.id);
      } else {
        setSelectedSpeciesId(STARTER_VISITOR_GUPPIES[0].id);
      }
    };

    resetAndReloadFromSave();

    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (ev.key === null || ev.key === AQUARIUM_THEME_STORAGE_KEY) {
        setThemeId(loadSavedTankTheme());
      }
      if (ev.key === null || ev.key === AQUARIUM_DAILY_FEED_STORAGE_KEY) {
        const updatedDaily = loadDailyFeedRecord();
        setDailyRewardsClaimed(updatedDaily.rewardsClaimed);
        setPelletsTowardsNext(updatedDaily.pelletsTowardsNext);
        dailyFeedDateRef.current = updatedDaily.date;
        dailyRewardsRef.current = updatedDaily.rewardsClaimed;
        pelletsTowardsNextRef.current = updatedDaily.pelletsTowardsNext;
      }
      if (ev.key === null || ev.key === TOWN_META_STORAGE_KEY) {
        const updated = loadTownMeta();
        const nextFishSig = getCaughtFishSignature(updated.caughtFish);
        const nextMilestoneSig = (updated.claimedFishingMilestones ?? []).join(',');
        if (nextFishSig !== caughtFishSigRef.current) {
          caughtFishSigRef.current = nextFishSig;
          claimedMilestonesSigRef.current = nextMilestoneSig;
          setMeta(updated);
          fishRef.current = buildTankFishList(updated.caughtFish);
        } else if (nextMilestoneSig !== claimedMilestonesSigRef.current) {
          claimedMilestonesSigRef.current = nextMilestoneSig;
          setMeta(updated);
        }
      }
      if (
        ev.key === null ||
        ev.key === TOWN_META_STORAGE_KEY ||
        ev.key === 'dongdong_lying_flat_v1' ||
        ev.key === 'dongdong_town_honey_coins_v1'
      ) {
        setHoneyCoins(getTownHoneyCoins());
      }
    };
    const onCoinsChanged = () => {
      setHoneyCoins(getTownHoneyCoins());
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('dongdong:coins-changed', onCoinsChanged);
    window.addEventListener('furrytown:save-slot-changed', resetAndReloadFromSave);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dongdong:coins-changed', onCoinsChanged);
      window.removeEventListener('furrytown:save-slot-changed', resetAndReloadFromSave);
    };
  }, [open]);

  // Keep honey coin balance synchronized even across mount/unmount or external wallet payouts
  useEffect(() => {
    const syncCoins = () => setHoneyCoins(getTownHoneyCoins());
    const syncCoinsOnStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key === null ||
        ev.key === TOWN_META_STORAGE_KEY ||
        ev.key === 'dongdong_lying_flat_v1' ||
        ev.key === 'dongdong_town_honey_coins_v1'
      ) {
        setHoneyCoins(getTownHoneyCoins());
      }
    };
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener('storage', syncCoinsOnStorage);
    return () => {
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener('storage', syncCoinsOnStorage);
    };
  }, []);

  // Measure tank stage so canvas always fills its stage generously at 720:380 (never squished!)
  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;
    const aspect = CANVAS_W / CANVAS_H;

    const updateSize = () => {
      const isCompactLandscape =
        typeof window !== 'undefined' && window.innerHeight <= 480 && window.innerWidth >= 520;
      if (typeof window !== 'undefined' && window.innerWidth < 1024 && !isCompactLandscape) {
        setTankBox((prev) => (prev === null ? prev : null));
        return;
      }
      const sw = el.clientWidth;
      const sh = el.clientHeight;
      if (sw <= 0 || sh <= 0) return;
      let w = sw;
      let h = w / aspect;
      if (h > sh) {
        h = sh;
        w = h * aspect;
      }
      const nextW = Math.max(1, Math.floor(w));
      const nextH = Math.max(1, Math.floor(h));
      setTankBox((prev) =>
        prev && prev.width === nextW && prev.height === nextH
          ? prev
          : { width: nextW, height: nextH }
      );
    };

    updateSize();
    const rafId = window.requestAnimationFrame(updateSize);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateSize);
      ro.observe(el);
    }
    window.addEventListener('resize', updateSize);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [open]);

  const disposeBloopAudio = useCallback(() => {
    bloopSessionIdRef.current += 1;
    bloopSuspendedByVisRef.current = false;
    bloopFallbackTimersRef.current.forEach((timerId) => {
      window.clearTimeout(timerId);
    });
    bloopFallbackTimersRef.current.clear();
    bloopActiveVoicesRef.current = 0;
    if (bloopMasterGainRef.current) {
      try {
        bloopMasterGainRef.current.disconnect();
      } catch {
        // ignore
      }
      bloopMasterGainRef.current = null;
    }
    if (bloopCompressorRef.current) {
      try {
        bloopCompressorRef.current.disconnect();
      } catch {
        // ignore
      }
      bloopCompressorRef.current = null;
    }
    if (bloopAudioCtxRef.current) {
      bloopAudioCtxRef.current.close().catch(() => {});
      bloopAudioCtxRef.current = null;
    }
  }, []);

  // Close raw AudioContext whenever modal closes; sync live SFX volume & visibility while open
  useEffect(() => {
    if (!open) {
      disposeBloopAudio();
      return;
    }
    const onSfxVolumeChanged = () => {
      const ctx = bloopAudioCtxRef.current;
      const master = bloopMasterGainRef.current;
      if (!ctx || !master || ctx.state === 'closed') return;
      const vol = soundEngine.getEffectiveSfxVolume();
      try {
        master.gain.setTargetAtTime(vol <= 0.001 ? 0.0001 : Math.min(1, vol), ctx.currentTime, 0.015);
      } catch {
        // ignore
      }
    };
    const onVisibilityChange = () => {
      const ctx = bloopAudioCtxRef.current;
      if (!ctx || ctx.state === 'closed') return;
      if (document.hidden) {
        if (ctx.state === 'running') {
          bloopSuspendedByVisRef.current = true;
          ctx
            .suspend()
            .then(() => {
              if (
                !document.hidden &&
                bloopAudioCtxRef.current === ctx &&
                ctx.state !== 'closed'
              ) {
                bloopSuspendedByVisRef.current = false;
                if (
                  (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') &&
                  soundEngine.getEffectiveSfxVolume() > 0.001
                ) {
                  ctx.resume().catch(() => {});
                }
              }
            })
            .catch(() => {});
        }
        return;
      }
      if (bloopSuspendedByVisRef.current) {
        bloopSuspendedByVisRef.current = false;
        if (
          (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') &&
          soundEngine.getEffectiveSfxVolume() > 0.001
        ) {
          ctx.resume().catch(() => {});
        }
      }
    };
    window.addEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('dongdong:sfx-volume-changed', onSfxVolumeChanged);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [open, disposeBloopAudio]);

  // Cleanup toast timer, feeding combo timer & bloop audio context on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (feedingComboTimerRef.current !== null) {
        window.clearTimeout(feedingComboTimerRef.current);
      }
      disposeBloopAudio();
    };
  }, [disposeBloopAudio]);

  // Gentle aquatic rising bloop chime for the starlight bubble curtain
  const playBubbleBloopChime = useCallback(() => {
    const sfxVol = soundEngine.getEffectiveSfxVolume();
    if (sfxVol <= 0.001) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const nowMs = performance.now();
    if (nowMs - bloopLastPlayMsRef.current < 40) return;
    bloopLastPlayMsRef.current = nowMs;

    const MAX_VOICES = 12;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        soundEngine.playJump();
        return;
      }
      if (
        !bloopAudioCtxRef.current ||
        bloopAudioCtxRef.current.state === 'closed' ||
        !bloopMasterGainRef.current ||
        !bloopCompressorRef.current
      ) {
        let ctx: AudioContext | null = null;
        try {
          ctx = new AudioCtx();
          const master = ctx.createGain();
          master.gain.setValueAtTime(
            sfxVol <= 0.001 ? 0.0001 : Math.min(1, sfxVol),
            ctx.currentTime
          );
          const compressor = ctx.createDynamicsCompressor();
          compressor.threshold.setValueAtTime(-18, ctx.currentTime);
          compressor.knee.setValueAtTime(16, ctx.currentTime);
          compressor.ratio.setValueAtTime(4, ctx.currentTime);
          compressor.attack.setValueAtTime(0.003, ctx.currentTime);
          compressor.release.setValueAtTime(0.12, ctx.currentTime);
          master.connect(compressor);
          compressor.connect(ctx.destination);
          bloopAudioCtxRef.current = ctx;
          bloopMasterGainRef.current = master;
          bloopCompressorRef.current = compressor;
        } catch (err) {
          ctx?.close().catch(() => {});
          throw err;
        }
      }
      const audioCtx = bloopAudioCtxRef.current;
      const masterGain = bloopMasterGainRef.current;
      const sessionId = bloopSessionIdRef.current;

      const scheduleChime = () => {
        if (sessionId !== bloopSessionIdRef.current) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        if (audioCtx.state !== 'running') return;
        const notes = [
          { startFreq: 340, endFreq: 540, delay: 0, dur: 0.13 },
          { startFreq: 460, endFreq: 720, delay: 0.08, dur: 0.14 },
          { startFreq: 600, endFreq: 940, delay: 0.16, dur: 0.17 },
        ];
        const baseTime = audioCtx.currentTime;
        const peakGain = 0.045;
        for (const n of notes) {
          if (bloopActiveVoicesRef.current >= MAX_VOICES) break;
          bloopActiveVoicesRef.current += 1;
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          let released = false;
          let fallbackTimer: number | null = null;
          const releaseVoice = () => {
            if (released) return;
            released = true;
            if (fallbackTimer !== null) {
              window.clearTimeout(fallbackTimer);
              bloopFallbackTimersRef.current.delete(fallbackTimer);
              fallbackTimer = null;
            }
            bloopActiveVoicesRef.current = Math.max(0, bloopActiveVoicesRef.current - 1);
            try {
              osc.disconnect();
              gain.disconnect();
            } catch {
              // ignore disconnect cleanup errors
            }
          };
          osc.type = 'sine';
          osc.frequency.setValueAtTime(n.startFreq, baseTime + n.delay);
          osc.frequency.exponentialRampToValueAtTime(
            n.endFreq,
            baseTime + n.delay + n.dur
          );
          gain.gain.setValueAtTime(0.0002, baseTime + n.delay);
          gain.gain.linearRampToValueAtTime(peakGain, baseTime + n.delay + 0.025);
          gain.gain.exponentialRampToValueAtTime(
            0.0002,
            baseTime + n.delay + n.dur
          );
          osc.connect(gain);
          gain.connect(masterGain);
          osc.onended = releaseVoice;
          fallbackTimer = window.setTimeout(
            releaseVoice,
            Math.ceil((n.delay + n.dur + 0.15) * 1000)
          );
          bloopFallbackTimersRef.current.add(fallbackTimer);
          try {
            osc.start(baseTime + n.delay);
            osc.stop(baseTime + n.delay + n.dur + 0.02);
          } catch {
            releaseVoice();
          }
        }
      };

      if (audioCtx.state === 'running') {
        scheduleChime();
      } else if (
        audioCtx.state === 'suspended' ||
        (audioCtx.state as string) === 'interrupted'
      ) {
        audioCtx
          .resume()
          .then(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            scheduleChime();
          })
          .catch(() => {});
      }
    } catch {
      soundEngine.playJump();
    }
  }, []);

  const handleReleaseBubbleCurtain = useCallback(() => {
    const scenery = sceneryRef.current;
    const starPalette = ['#bae6fd', '#fef08a', '#fbcfe8', '#67e8f9', '#e0f2fe'];

    // Immediate opening wave of crisp pixel bubbles across the 720px seabed
    const waveCount = 22;
    for (let i = 0; i < waveCount; i++) {
      if (scenery.bubbles.length >= 110) break;
      const frac = (i + 0.5) / waveCount;
      const bx = 30 + frac * (CANVAS_W - 60) + (Math.random() - 0.5) * 16;
      const by = SEABED_BASE_Y - 4 - Math.random() * 24;
      scenery.bubbles.push({
        x: Math.max(20, Math.min(CANVAS_W - 20, bx)),
        y: by,
        r: i % 4 === 0 ? 4 : i % 2 === 0 ? 3 : 2,
        vy: 38 + Math.random() * 26,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp: 7 + Math.random() * 6,
        alpha: 0.78 + Math.random() * 0.18,
        starlight: true,
        tint: starPalette[i % starPalette.length],
      });
    }

    // Gentle rising starlight sparkles across the water
    for (let s = 0; s < 10; s++) {
      particlesRef.current.push({
        x: 52 + Math.random() * (CANVAS_W - 104),
        y: SEABED_BASE_Y - 12 - Math.random() * 36,
        vx: (Math.random() - 0.5) * 14,
        vy: -(34 + Math.random() * 22),
        life: 0,
        maxLife: 1.1 + Math.random() * 0.5,
        kind: 'sparkle',
        color: starPalette[s % starPalette.length],
        size: 2,
      });
    }

    // Delight nearby fish so they swim playfully through the bubble curtain
    for (const fish of fishRef.current) {
      fish.excitedTimer = Math.max(fish.excitedTimer, 1.2);
      fish.vy -= 14 + Math.random() * 14;
    }

    bubbleCurtainTimerRef.current = 2.3;
    bubbleCurtainEmitAccRef.current = 0;
    setBubbleCurtainActive(true);
    playBubbleBloopChime();
    showToast('星光气泡幕已释放！鱼儿们正欢快地穿梭在星光泡泡里~');
  }, [playBubbleBloopChime, showToast]);

  // Drop sinking fish food pellets
  const dropFoodPellets = useCallback((originX: number, originY: number, count: number) => {
    const pelletColors = ['#f59e0b', '#d97706', '#fbbf24', '#ea580c'];
    const clampedY = Math.max(WATER_TOP_Y + 4, Math.min(SEABED_BASE_Y - 40, originY));

    // Cap active pellets so spamming stays smooth
    if (pelletsRef.current.length > 36) {
      pelletsRef.current = pelletsRef.current.slice(-28);
    }

    for (let i = 0; i < count; i++) {
      const spreadX = (Math.random() - 0.5) * 84;
      const spreadY = (Math.random() - 0.5) * 18;
      const px = Math.max(50, Math.min(CANVAS_W - 50, originX + spreadX));
      const py = Math.max(WATER_TOP_Y + 2, Math.min(SEABED_BASE_Y - 30, clampedY + spreadY));
      pelletsRef.current.push({
        id: nextPelletIdRef.current++,
        x: px,
        y: py,
        vx: (Math.random() - 0.5) * 14,
        vy: 18 + Math.random() * 14,
        driftPhase: Math.random() * Math.PI * 2,
        restTime: 0,
        color: pelletColors[i % pelletColors.length],
      });
    }

    // Water entry ripple & bubbles (enforce array caps for steady frame times)
    if (particlesRef.current.length >= 96) {
      particlesRef.current.splice(0, particlesRef.current.length - 95);
    }
    particlesRef.current.push({
      x: Math.max(50, Math.min(CANVAS_W - 50, originX)),
      y: clampedY,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.55,
      kind: 'ring',
      color: '#e0f2fe',
      size: 6,
    });
    for (let i = 0; i < 4; i++) {
      if (sceneryRef.current.bubbles.length >= 112) break;
      sceneryRef.current.bubbles.push({
        x: originX + (Math.random() - 0.5) * 32,
        y: clampedY + (Math.random() - 0.5) * 10,
        r: 2 + Math.floor(Math.random() * 2),
        vy: 26 + Math.random() * 16,
        wobblePhase: Math.random() * 6,
        wobbleAmp: 4,
        alpha: 0.78,
      });
    }
    soundEngine.playJump();
  }, []);

  const handleSprinkleButton = useCallback(() => {
    const randomCenter = 160 + Math.random() * (CANVAS_W - 320);
    dropFoodPellets(randomCenter, WATER_TOP_Y + 12, 6);
  }, [dropFoodPellets]);

  const closeInspectorAndRecoverFocus = useCallback(() => {
    setInspectorVisible(false);
    window.requestAnimationFrame(() => {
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
      const speciesId = selectedIdRef.current;
      const speciesBtn = speciesId
        ? modalEl?.querySelector<HTMLButtonElement>(
            `button[data-aquarium-species="${speciesId}"]`
          )
        : null;
      const target = speciesBtn ?? sprinkleBtnRef.current ?? modalEl;
      if (target && target.isConnected) target.focus({ preventScroll: true });
    });
  }, []);

  const inspectorVisibleRef = useRef(inspectorVisible);
  inspectorVisibleRef.current = inspectorVisible;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const handleSprinkleButtonRef = useRef(handleSprinkleButton);
  handleSprinkleButtonRef.current = handleSprinkleButton;

  // Keyboard shortcuts: Topmost-dialog guarded, input-blur & fullscreen-first Escape, Space to quick-feed
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current ?? dialogRootRef.current)) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const activeEl = document.activeElement as HTMLElement | null;
        if (
          activeEl &&
          (activeEl instanceof HTMLInputElement ||
            activeEl instanceof HTMLTextAreaElement ||
            activeEl instanceof HTMLSelectElement ||
            activeEl.isContentEditable)
        ) {
          e.preventDefault();
          e.stopPropagation();
          activeEl.blur();
          return;
        }
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalRef.current.removeAttribute('data-px-fullscreen');
          modalRef.current
            .querySelector<HTMLButtonElement>('.px-fullscreen-btn')
            ?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        if (inspectorVisibleRef.current) {
          closeInspectorAndRecoverFocus();
          return;
        }
        onCloseRef.current();
        return;
      }

      if (inInput || e.altKey || e.ctrlKey || e.metaKey) return;

      if (Boolean(target?.closest?.('button, a, [role="button"], [role="tab"]'))) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          handleSprinkleButtonRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handlePelletEaten = useCallback(() => {
    const nextCount = pelletsEatenRef.current + 1;
    pelletsEatenRef.current = nextCount;
    setPelletsEaten(nextCount);

    // Track playful feeding combo with automatic 4.5s cooldown reset
    const nextCombo = feedingComboRef.current + 1;
    feedingComboRef.current = nextCombo;
    setFeedingCombo(nextCombo);
    if (feedingComboTimerRef.current !== null) {
      window.clearTimeout(feedingComboTimerRef.current);
    }
    feedingComboTimerRef.current = window.setTimeout(() => {
      feedingComboRef.current = 0;
      setFeedingCombo(0);
      feedingComboTimerRef.current = null;
    }, 4500);

    // Handle local calendar date rollover cleanly (strict forward rollover only)
    const today = getAquariumLocalDateKey();
    if (today > dailyFeedDateRef.current) {
      dailyFeedDateRef.current = today;
      dailyRewardsRef.current = 0;
      pelletsTowardsNextRef.current = 0;
      setDailyRewardsClaimed(0);
      setPelletsTowardsNext(0);
      saveDailyFeedRecord({ date: today, rewardsClaimed: 0, pelletsTowardsNext: 0 });
    }
    const activeDate = dailyFeedDateRef.current > today ? dailyFeedDateRef.current : today;

    // Every PELLETS_PER_REWARD pellets eaten -> grant persisted daily reward up to MAX_DAILY_REWARDS
    // After 3/3 daily cap, feeding stays freely playable with hearts/bubbles/combo & 0 coins.
    if (dailyRewardsRef.current < MAX_DAILY_REWARDS) {
      const nextTowards = pelletsTowardsNextRef.current + 1;
      if (nextTowards >= PELLETS_PER_REWARD) {
        const prevRecord: AquariumDailyFeedRecord = {
          date: activeDate,
          rewardsClaimed: dailyRewardsRef.current,
          pelletsTowardsNext: pelletsTowardsNextRef.current,
        };
        const nextRewards = Math.min(MAX_DAILY_REWARDS, dailyRewardsRef.current + 1);
        const saved = saveDailyFeedRecord({
          date: activeDate,
          rewardsClaimed: nextRewards,
          pelletsTowardsNext: 0,
        });
        if (!saved) {
          showToast('水族馆存档写入失败，暂未发放观赏奖励，请稍后重试。', 'err');
          return;
        }
        const credit = tryAddTownHoneyCoins(REWARD_COINS, {
          skipArcadeMultiplier: true,
        });
        if (!credit.ok) {
          saveDailyFeedRecord(prevRecord);
          setHoneyCoins(credit.coins);
          soundEngine.playHurt();
          showToast('钱包存档写入失败，暂未发放观赏奖励，请清理存储空间后重试。', 'err');
          return;
        }
        pelletsTowardsNextRef.current = 0;
        dailyRewardsRef.current = nextRewards;
        setPelletsTowardsNext(0);
        setDailyRewardsClaimed(nextRewards);
        setHoneyCoins(credit.coins);
        soundEngine.playHeal();
        if (nextRewards >= MAX_DAILY_REWARDS) {
          showToast(
            `水族馆观赏奖励 +${REWARD_COINS} 蜜罐币！今日奖励已领满 (${MAX_DAILY_REWARDS}/${MAX_DAILY_REWARDS})，仍可免费喂鱼~`
          );
        } else {
          showToast(
            `水族馆观赏奖励 +${REWARD_COINS} 蜜罐币！（今日观赏奖励 ${nextRewards}/${MAX_DAILY_REWARDS}）`
          );
        }
      } else {
        const saved = saveDailyFeedRecord({
          date: activeDate,
          rewardsClaimed: dailyRewardsRef.current,
          pelletsTowardsNext: nextTowards,
        });
        if (saved) {
          pelletsTowardsNextRef.current = nextTowards;
          setPelletsTowardsNext(nextTowards);
        }
      }
    }
  }, [showToast]);

  // Real-time 60fps Pixel Aquarium Canvas Loop
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width <= 0 || canvas.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isOccluded = () =>
      isElementOccludedByBlockingDialog(modalRef.current);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let pausedByOcclusion = isOccluded();
    let paused = document.hidden || pausedByOcclusion;

    const renderFrame = (now: number) => {
      rafId = 0;
      if (paused) return;
      if (canvas.width <= 0 || canvas.height <= 0) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;
      const reducedMotion = isPixelcoreReducedMotion();
      const fxElapsed = reducedMotion ? 0 : elapsed;

      const theme = TANK_THEMES[themeRef.current];
      const scenery = sceneryRef.current;
      const fishes = fishRef.current;
      const pellets = pelletsRef.current;
      const particles = particlesRef.current;

      // -------------------- 1. Update Simulation --------------------

      // Treasure chest periodic open & bubble stream
      chestCycleRef.current = (chestCycleRef.current + dt) % 6.2;
      let chestOpen = 0;
      if (chestCycleRef.current > 3.6 && chestCycleRef.current < 5.6) {
        const local = (chestCycleRef.current - 3.6) / 2.0;
        chestOpen = Math.sin(local * Math.PI);
        if (Math.random() < dt * 7.5 && scenery.bubbles.length < 48) {
          scenery.bubbles.push({
            x: 598 + (Math.random() - 0.5) * 16,
            y: SEABED_BASE_Y - 12,
            r: Math.random() < 0.4 ? 4 : 3,
            vy: 30 + Math.random() * 18,
            wobblePhase: Math.random() * 6.28,
            wobbleAmp: 6,
            alpha: 0.82,
          });
        }
      }

      // Update sinking fish food pellets
      const seabedRestY = SEABED_BASE_Y - 6;
      for (let i = pellets.length - 1; i >= 0; i--) {
        const p = pellets[i];
        if (p.y < seabedRestY) {
          p.y = Math.min(seabedRestY, p.y + p.vy * dt);
          p.x += (p.vx + Math.sin(elapsed * 3.2 + p.driftPhase) * 9) * dt;
          p.vx *= Math.pow(0.25, dt);
          p.x = Math.max(50, Math.min(CANVAS_W - 50, p.x));
        } else {
          p.y = seabedRestY;
          p.x = Math.max(50, Math.min(CANVAS_W - 50, p.x));
          p.restTime += dt;
          if (p.restTime > 4.2) {
            pellets.splice(i, 1);
          }
        }
      }

      // Update swimming fish AI + feeding pursuit
      for (const fish of fishes) {
        if (fish.excitedTimer > 0) fish.excitedTimer = Math.max(0, fish.excitedTimer - dt);
        if (fish.munchCooldown > 0) fish.munchCooldown = Math.max(0, fish.munchCooldown - dt);

        // Seek nearest food pellet if available
        let targetPelletIndex = -1;
        let bestDistSq = 290 * 290;
        if (pellets.length > 0 && fish.munchCooldown <= 0) {
          for (let i = 0; i < pellets.length; i++) {
            const dx = pellets[i].x - fish.x;
            const dy = pellets[i].y - fish.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestDistSq) {
              bestDistSq = d2;
              targetPelletIndex = i;
            }
          }
        }

        if (targetPelletIndex !== -1) {
          const pel = pellets[targetPelletIndex];
          const dx = pel.x - fish.x;
          const dy = pel.y - fish.y;
          const dist = Math.hypot(dx, dy) || 1;
          fish.excitedTimer = 0.6;
          const chaseSpeed = (fish.shape === 'jelly' ? 62 : 108) * fish.depth;
          const desiredVx = (dx / dist) * chaseSpeed;
          const desiredVy = (dy / dist) * chaseSpeed;
          const chaseBlend = 1 - Math.exp(-5.2 * dt);
          fish.vx += (desiredVx - fish.vx) * chaseBlend;
          fish.vy += (desiredVy - fish.vy) * chaseBlend;

          // Munch pellet!
          if (dist < Math.max(22, 22 * fish.baseScale)) {
            pellets.splice(targetPelletIndex, 1);
            fish.munchCooldown = 0.35;
            fish.excitedTimer = 1.2;

            // Enforce particles cap (<= 96) before adding 5 munch particles
            if (particles.length > 91) {
              particles.splice(0, particles.length - 91);
            }

            // Spawn crisp bubble pop + floating +1 heart & sparkles
            particles.push({
              x: pel.x,
              y: pel.y - 6,
              vx: (Math.random() - 0.5) * 14,
              vy: -28,
              life: 0,
              maxLife: 1.05,
              kind: 'plusOne',
              color: '#fda4af',
              size: 11,
            });
            for (let sp = 0; sp < 4; sp++) {
              const ang = (Math.PI * 2 * sp) / 4 + Math.random() * 0.5;
              particles.push({
                x: pel.x,
                y: pel.y,
                vx: Math.cos(ang) * (24 + Math.random() * 20),
                vy: Math.sin(ang) * (22 + Math.random() * 18) - 8,
                life: 0,
                maxLife: 0.65,
                kind: 'sparkle',
                color: sp % 2 === 0 ? '#fef08a' : '#f9a8d4',
                size: 2,
              });
            }
            for (let b = 0; b < 3; b++) {
              if (scenery.bubbles.length >= 112) break;
              if (scenery.bubbles.length < 52) {
                scenery.bubbles.push({
                  x: pel.x + (Math.random() - 0.5) * 10,
                  y: pel.y,
                  r: 2 + (b % 2),
                  vy: 28 + Math.random() * 16,
                  wobblePhase: Math.random() * 6,
                  wobbleAmp: 4,
                  alpha: 0.85,
                });
              }
            }

            if (now - lastMunchSoundRef.current > 120) {
              lastMunchSoundRef.current = now;
              soundEngine.playClick();
            }
            handlePelletEaten();
          }
        } else {
          // Gentle organic wandering
          fish.wanderTimer -= dt;
          const dxT = fish.targetX - fish.x;
          const dyT = fish.targetY - fish.y;
          if (fish.wanderTimer <= 0 || Math.hypot(dxT, dyT) < 28) {
            fish.targetX = 64 + Math.random() * (CANVAS_W - 128);
            fish.targetY = 64 + Math.random() * (SEABED_BASE_Y - 110);
            fish.wanderTimer = 2.6 + Math.random() * 3.8;
          }
          const distT = Math.hypot(dxT, dyT) || 1;
          const cruiseSpeed = (fish.shape === 'jelly' ? 20 : 34 + fish.depth * 14);
          const desiredVx = (dxT / distT) * cruiseSpeed;
          const desiredVy =
            (dyT / distT) * cruiseSpeed * 0.72 + Math.sin(elapsed * 2.1 + fish.swimPhase) * 9;
          fish.vx += (desiredVx - fish.vx) * (1 - Math.exp(-1.9 * dt));
          fish.vy += (desiredVy - fish.vy) * (1 - Math.exp(-2.1 * dt));
        }

        // Integrate position & gentle wall turn-around
        fish.x += fish.vx * dt;
        fish.y += fish.vy * dt;

        const marginX = 44;
        if (fish.x < marginX) {
          fish.x = marginX;
          fish.vx = Math.max(24, Math.abs(fish.vx) * 0.6);
          fish.targetX = 160 + Math.random() * (CANVAS_W - 240);
        } else if (fish.x > CANVAS_W - marginX) {
          fish.x = CANVAS_W - marginX;
          fish.vx = -Math.max(24, Math.abs(fish.vx) * 0.6);
          fish.targetX = 80 + Math.random() * (CANVAS_W - 240);
        }

        const minY = WATER_TOP_Y + 26;
        const maxY = SEABED_BASE_Y - 16;
        if (fish.y < minY) {
          fish.y = minY;
          fish.vy = Math.abs(fish.vy) * 0.5 + 4;
        } else if (fish.y > maxY) {
          fish.y = maxY;
          fish.vy = -Math.abs(fish.vy) * 0.5 - 4;
        }

        if (fish.vx > 6) fish.facing = 1;
        else if (fish.vx < -6) fish.facing = -1;

        // Occasional ambient breath bubble from a swimming fish
        if (Math.random() < dt * 0.14 && scenery.bubbles.length < 44) {
          scenery.bubbles.push({
            x: fish.x + fish.facing * 12,
            y: fish.y - 3,
            r: 2,
            vy: 24 + Math.random() * 12,
            wobblePhase: Math.random() * 6,
            wobbleAmp: 3,
            alpha: 0.65,
          });
        }
      }

      // Interactive Starlight Bubble Curtain continuous cascade
      if (bubbleCurtainTimerRef.current > 0) {
        bubbleCurtainTimerRef.current = Math.max(0, bubbleCurtainTimerRef.current - dt);
        bubbleCurtainEmitAccRef.current += dt;
        const starPalette = ['#bae6fd', '#fef08a', '#fbcfe8', '#67e8f9', '#e0f2fe'];
        while (bubbleCurtainEmitAccRef.current >= 0.08) {
          bubbleCurtainEmitAccRef.current -= 0.08;
          for (let k = 0; k < 4; k++) {
            if (scenery.bubbles.length >= 112) break;
            const slotX =
              28 +
              ((k + Math.random()) / 4) * (CANVAS_W - 56);
            scenery.bubbles.push({
              x: slotX,
              y: SEABED_BASE_Y - 2 - Math.random() * 12,
              r: Math.random() < 0.28 ? 4 : Math.random() < 0.65 ? 3 : 2,
              vy: 36 + Math.random() * 28,
              wobblePhase: Math.random() * Math.PI * 2,
              wobbleAmp: 6 + Math.random() * 6,
              alpha: 0.74 + Math.random() * 0.22,
              starlight: true,
              tint: starPalette[Math.floor(Math.random() * starPalette.length)],
            });
          }
          if (Math.random() < 0.45 && particles.length < 70) {
            particles.push({
              x: 40 + Math.random() * (CANVAS_W - 80),
              y: SEABED_BASE_Y - 14 - Math.random() * 48,
              vx: (Math.random() - 0.5) * 10,
              vy: -(32 + Math.random() * 20),
              life: 0,
              maxLife: 0.95 + Math.random() * 0.45,
              kind: 'sparkle',
              color: starPalette[Math.floor(Math.random() * starPalette.length)],
              size: 2,
            });
          }
        }
        if (bubbleCurtainTimerRef.current <= 0) {
          setBubbleCurtainActive(false);
        }
      }

      // Update rising bubbles
      for (let i = scenery.bubbles.length - 1; i >= 0; i--) {
        const b = scenery.bubbles[i];
        b.y -= b.vy * dt;
        if (!reducedMotion) {
          b.x += Math.sin(fxElapsed * 2.4 + b.wobblePhase) * b.wobbleAmp * dt;
        }
        if (b.y < WATER_TOP_Y - 2) {
          if (b.starlight && Math.random() < 0.24 && particles.length < 72) {
            particles.push({
              x: b.x,
              y: WATER_TOP_Y + 2,
              vx: (Math.random() - 0.5) * 14,
              vy: -6,
              life: 0,
              maxLife: 0.38,
              kind: 'sparkle',
              color: b.tint ?? '#fef08a',
              size: 1,
            });
          }
          if (b.starlight || scenery.bubbles.length > 20) {
            scenery.bubbles.splice(i, 1);
          } else {
            b.y = SEABED_BASE_Y - 4;
            b.x = 24 + Math.random() * (CANVAS_W - 48);
          }
        }
      }

      // Update ambient plankton / aurora stardust motes (frozen under reduced motion)
      if (!reducedMotion) {
        for (const m of scenery.motes) {
          if (theme.id === 'aurora_night') {
            m.x += (6 + Math.sin(fxElapsed * 1.1 + m.phase) * 10) * dt;
            m.y += (Math.cos(fxElapsed * 1.4 + m.phase) * 7 - 4) * dt;
            if (m.y < WATER_TOP_Y + 6) {
              m.y = SEABED_BASE_Y - 18;
              m.x = Math.random() * CANVAS_W;
            }
            if (m.x > CANVAS_W + 6) m.x = -4;
          } else if (theme.id === 'deep_coral') {
            m.x += Math.sin(fxElapsed * 1.1 + m.phase) * 8 * dt;
            m.y += (Math.cos(fxElapsed * 0.9 + m.phase) * 5 - 3) * dt;
            if (m.x < 10) m.x = CANVAS_W - 10;
            if (m.x > CANVAS_W - 10) m.x = 10;
            if (m.y < WATER_TOP_Y + 8) m.y = SEABED_BASE_Y - 26;
            if (m.y > SEABED_BASE_Y - 20) m.y = WATER_TOP_Y + 12;
          } else {
            m.x += Math.sin(fxElapsed * 0.9 + m.phase) * 7 * dt;
            m.y += Math.cos(fxElapsed * 0.7 + m.phase) * 5 * dt;
            if (m.x < 10) m.x = CANVAS_W - 10;
            if (m.x > CANVAS_W - 10) m.x = 10;
            if (m.y < WATER_TOP_Y + 8) m.y = SEABED_BASE_Y - 30;
            if (m.y > SEABED_BASE_Y - 24) m.y = WATER_TOP_Y + 12;
          }
        }
      }

      // Update burst & floating particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }

      // -------------------- 2. Render Pixel Aquarium --------------------

      ctx.imageSmoothingEnabled = false;

      // (A) Deep Water Vertical Gradient (cached per ctx + theme.id)
      ctx.fillStyle = getCachedAquariumWaterGradient(ctx, theme);
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // (B) Crisp Stepped Integer-Pixel Ambient Light Rays (ZERO blur, authentic 16-bit look)
      ctx.save();
      try {
        const rayStartY = WATER_TOP_Y - 2;
        const rayEndY = SEABED_BASE_Y + 8;
        const raySpanY = rayEndY - rayStartY;
        const sliceH = 8;
        for (let i = 0; i < 5; i++) {
          const swayOffset = Math.round(Math.sin(fxElapsed * 0.45 + i * 1.3) * 16);
          const rayBaseX = 62 + i * 146 + swayOffset;
          const topW = 32 + (i % 2) * 16;
          const botW = Math.round(topW * 2.1);
          const pulse = 0.74 + 0.26 * Math.sin(fxElapsed * 0.85 + i * 1.7);
          ctx.globalAlpha = pulse;
          ctx.fillStyle = i % 2 === 0 ? theme.rayColor : theme.raySecondaryColor;
          for (let sy = rayStartY; sy < rayEndY; sy += sliceH) {
            const frac = (sy - rayStartY) / raySpanY;
            const x = Math.round(rayBaseX + frac * 72);
            const w = Math.round(topW + frac * (botW - topW));
            ctx.fillRect(x, sy, w, sliceH);
          }
        }
      } finally {
        ctx.restore();
      }

      // (B2) Polar Aurora Pixel Ribbons & Twinkling Starlight for 极光星夜
      if (theme.id === 'aurora_night') {
        ctx.save();
        try {
          for (let ax = 0; ax < CANVAS_W; ax += 12) {
            const curtainH =
              16 + Math.round(Math.sin(fxElapsed * 1.2 + ax * 0.024) * 7 + Math.cos(ax * 0.05) * 4);
            const yOff = Math.round(Math.sin(fxElapsed * 0.9 + ax * 0.018) * 3);
            ctx.fillStyle =
              (Math.floor(ax / 12) % 3 === 0)
                ? 'rgba(52, 211, 153, 0.24)'
                : 'rgba(192, 132, 252, 0.2)';
            ctx.fillRect(ax, WATER_TOP_Y + 2 + yOff, 10, curtainH);
          }
          // Crisp twinkling 2px stars reflected near upper water band
          for (let st = 0; st < 16; st++) {
            const sx = ((st * 89 + 23) % (CANVAS_W - 24)) + 12;
            const sy = 6 + ((st * 13) % 16);
            const bright = Math.sin(fxElapsed * 2.8 + st * 1.7) > 0.1;
            ctx.fillStyle = bright ? '#fef9c3' : '#a7f3d0';
            ctx.fillRect(sx, sy, bright ? 2 : 1, bright ? 2 : 1);
          }
        } finally {
          ctx.restore();
        }
      }

      // (C) Water Surface Wave Crest & Shimmer
      ctx.fillStyle = theme.surfaceColor;
      for (let sx = 0; sx < CANVAS_W; sx += 8) {
        const waveY = WATER_TOP_Y + Math.round(Math.sin(fxElapsed * 2.6 + sx * 0.032) * 3);
        ctx.fillRect(sx, 0, 8, waveY);
        ctx.fillStyle = theme.surfaceHighlight;
        ctx.fillRect(sx, waveY - 3, 6, 3);
        ctx.fillStyle = theme.surfaceColor;
      }

      // (D) Distant Underwater Silhouette Ridge
      ctx.fillStyle = theme.ridgeFar;
      for (let rx = 0; rx < CANVAS_W; rx += 16) {
        const h = 38 + Math.round(Math.sin(rx * 0.015 + 0.6) * 18 + Math.cos(rx * 0.038) * 9);
        ctx.fillRect(rx, SEABED_BASE_Y - h, 16, h + 12);
      }
      ctx.fillStyle = theme.ridgeNear;
      for (let rx = 0; rx < CANVAS_W; rx += 12) {
        const h = 22 + Math.round(Math.cos(rx * 0.022 + 1.4) * 11 + Math.sin(rx * 0.05) * 5);
        ctx.fillRect(rx, SEABED_BASE_Y - h, 12, h + 10);
      }

      // (E) Background Kelp Fronds
      for (const k of scenery.kelps) {
        if (!k.foreground) drawKelp(ctx, k, fxElapsed, theme);
      }

      // (F) Coral Clusters
      for (const c of scenery.corals) {
        drawCoral(ctx, c, fxElapsed, theme);
      }

      // (G) Layered Pixel Sandy Seabed
      for (let sx = 0; sx < CANVAS_W; sx += 8) {
        const dune = Math.round(Math.sin(sx * 0.014) * 6 + Math.cos(sx * 0.031) * 3);
        const topY = SEABED_BASE_Y + dune;
        pxRect(ctx, sx, topY, 8, 12, theme.sandTop);
        pxRect(ctx, sx, topY + 12, 8, 18, theme.sandMid);
        pxRect(ctx, sx, topY + 30, 8, CANVAS_H - (topY + 30), theme.sandDeep);
      }

      // Dancing integer-pixel caustic shimmer bands on sand
      for (let ci = 0; ci < 11; ci++) {
        const cx = Math.round(((ci * 74 + fxElapsed * (theme.id === 'morning_bay' ? 16 : 12)) % (CANVAS_W + 44)) - 22);
        const cy = SEABED_BASE_Y + 5 + (ci % 3) * 7;
        const cw = 20 + (ci % 3) * 8;
        ctx.fillStyle = ci % 2 === 0 ? theme.causticColor : theme.causticSecondaryColor;
        ctx.fillRect(cx, cy, cw, 3);
      }

      // Seabed pebbles
      const pebbleColors = ['#64748b', '#94a3b8', '#475569'];
      for (const pb of scenery.pebbles) {
        pxRect(ctx, pb.x, pb.y, pb.w, pb.h, pebbleColors[pb.shade]);
        pxRect(ctx, pb.x + 2, pb.y, Math.max(2, pb.w - 6), 2, 'rgba(255,255,255,0.28)');
      }

      // Cute Pixel Starfish on left sand
      const starX = 244;
      const starY = 356;
      pxRect(ctx, starX - 2, starY - 6, 4, 12, '#fb7185');
      pxRect(ctx, starX - 6, starY - 2, 12, 4, '#fb7185');
      pxRect(ctx, starX - 4, starY - 4, 8, 8, '#f43f5e');
      pxRect(ctx, starX - 1, starY - 1, 2, 2, '#fecdd3');

      // Miniature Pixel Treasure Chest on right seabed
      drawTreasureChest(ctx, 598, SEABED_BASE_Y - 6, chestOpen, fxElapsed);

      // (H) Ambient Plankton / Bioluminescent Reef Motes / Aurora Stardust
      for (let mi = 0; mi < scenery.motes.length; mi++) {
        const m = scenery.motes[mi];
        const col = mi % 2 === 0 ? theme.moteColor : theme.moteSecondaryColor;
        const twinkle = 0.42 + 0.58 * Math.abs(Math.sin(fxElapsed * 2.4 + m.phase));
        ctx.save();
        try {
          ctx.globalAlpha = twinkle;
          if (theme.id === 'aurora_night' && mi % 4 === 0) {
            drawPixelStarSparkle(ctx, m.x, m.y, 1, col, twinkle);
          } else {
            pxRect(ctx, m.x, m.y, m.size, m.size, col);
          }
        } finally {
          ctx.restore();
        }
      }

      // (I) Swimming Fish (depth sorted back-to-front)
      const sortedFish = [...fishes].sort((a, b) => a.depth - b.depth);
      const selId = selectedIdRef.current;
      const selUid = selectedUidRef.current;
      const hovUid = hoveredUidRef.current;

      for (const fish of sortedFish) {
        // Subtle sand shadow when near seabed
        if (fish.y > SEABED_BASE_Y - 90) {
          const proximity = 1 - (SEABED_BASE_Y - fish.y) / 90;
          ctx.save();
          try {
            ctx.globalAlpha = Math.max(0, proximity * 0.22);
            ctx.fillStyle = '#000000';
            ctx.fillRect(Math.round(fish.x - 14), SEABED_BASE_Y + 6, 28, 4);
          } finally {
            ctx.restore();
          }
        }

        const isSelectedFish = selUid
          ? fish.uid === selUid
          : fish.species.id === selId;

        drawPixelFish(
          ctx,
          fish,
          elapsed,
          isSelectedFish,
          fish.uid === hovUid,
          crownSpeciesRef.current.has(fish.species.id)
        );
      }

      // (J) Sinking Fish Food Pellets
      for (const pel of pellets) {
        pxRect(ctx, pel.x - 3, pel.y - 3, 6, 6, '#78350f');
        pxRect(ctx, pel.x - 2, pel.y - 2, 4, 4, pel.color);
        pxRect(ctx, pel.x - 2, pel.y - 2, 2, 2, '#fef08a');
      }

      // (K) Foreground Kelp Fronds (for rich depth layering)
      for (const k of scenery.kelps) {
        if (k.foreground) drawKelp(ctx, k, fxElapsed, theme);
      }

      // (L) Rising Translucent Pixel Bubbles (crisp integer fillRects, zero blur/strokeRect)
      for (const b of scenery.bubbles) {
        const bx = Math.round(b.x);
        const by = Math.round(b.y);
        const r = Math.max(1, Math.round(b.r));
        const d = r * 2;
        const left = bx - r;
        const top = by - r;
        ctx.save();
        try {
          ctx.globalAlpha = b.alpha;
          ctx.fillStyle = b.starlight ? 'rgba(224, 247, 255, 0.28)' : theme.bubbleFill;
          ctx.fillRect(left, top, d, d);
          ctx.fillStyle = b.starlight ? (b.tint ?? '#bae6fd') : theme.bubbleStroke;
          ctx.fillRect(left, top, d, 1);
          ctx.fillRect(left, top + d - 1, d, 1);
          ctx.fillRect(left, top + 1, 1, Math.max(0, d - 2));
          ctx.fillRect(left + d - 1, top + 1, 1, Math.max(0, d - 2));
          // Tiny top-left specular pixel
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(
            left + 1,
            top + 1,
            b.starlight && r >= 4 ? 2 : 1,
            b.starlight && r >= 4 ? 2 : 1
          );
          if (b.starlight && r >= 4 && Math.sin(fxElapsed * 8 + b.wobblePhase) > 0.35) {
            ctx.fillStyle = b.tint ?? '#fef08a';
            ctx.fillRect(bx + r + 1, top, 1, 1);
          }
        } finally {
          ctx.restore();
        }
      }

      // (M) Burst & Floating Particles (+1 heart, sparkles, ripples)
      for (const pt of particles) {
        const progress = pt.life / pt.maxLife;
        const alpha = Math.max(0, 1 - progress);
        ctx.save();
        try {
          ctx.globalAlpha = alpha;
          if (pt.kind === 'ring') {
            const rad = pt.size + progress * 22;
            const rx = Math.round(pt.x - rad);
            const ry = Math.round(pt.y - rad * 0.45);
            const rw = Math.max(4, Math.round(rad * 2));
            const rh = Math.max(4, Math.round(rad * 0.9));
            ctx.fillStyle = pt.color;
            ctx.fillRect(rx, ry, rw, 2);
            ctx.fillRect(rx, ry + rh - 2, rw, 2);
            ctx.fillRect(rx, ry + 2, 2, Math.max(0, rh - 4));
            ctx.fillRect(rx + rw - 2, ry + 2, 2, Math.max(0, rh - 4));
          } else if (pt.kind === 'sparkle') {
            drawPixelStarSparkle(ctx, pt.x, pt.y, pt.size, pt.color, alpha);
          } else if (pt.kind === 'plusOne') {
            ctx.font = 'bold 12px monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#4c0519';
            ctx.fillText('+1', Math.round(pt.x) + 1, Math.round(pt.y) + 1);
            ctx.fillStyle = pt.color;
            ctx.fillText('+1', Math.round(pt.x), Math.round(pt.y));
          } else if (pt.kind === 'heart') {
            drawPixelHeart(ctx, pt.x, pt.y, pt.color, 2);
          }
        } finally {
          ctx.restore();
        }
      }

      // (N) Subtle Aquarium Glass Sheen Streaks
      ctx.save();
      try {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.beginPath();
        ctx.moveTo(42, 0);
        ctx.lineTo(86, 0);
        ctx.lineTo(18, CANVAS_H);
        ctx.lineTo(-26, CANVAS_H);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(106, 0);
        ctx.lineTo(122, 0);
        ctx.lineTo(54, CANVAS_H);
        ctx.lineTo(38, CANVAS_H);
        ctx.closePath();
        ctx.fill();
      } finally {
        ctx.restore();
      }

      if (!paused) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const syncPauseState = () => {
      const nextPaused = document.hidden || pausedByOcclusion;
      if (nextPaused === paused) return;
      paused = nextPaused;
      if (paused) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        lastTs = performance.now();
        if (!rafId) {
          rafId = window.requestAnimationFrame(renderFrame);
        }
      }
    };

    const onVisibilityChange = () => {
      syncPauseState();
    };

    const onVisibleDialogsChange = () => {
      pausedByOcclusion = isOccluded();
      syncPauseState();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    const unsubDialogs = subscribeVisibleDialogs(onVisibleDialogsChange);
    if (!paused) {
      renderFrame(performance.now());
    }
    return () => {
      paused = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubDialogs();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      bubbleCurtainTimerRef.current = 0;
    };
  }, [open, handlePelletEaten]);

  // Canvas Pointer Helpers
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: CANVAS_W / 2, y: CANVAS_H / 2 };
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: CANVAS_W / 2, y: CANVAS_H / 2 };
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const findFishAtPoint = (cx: number, cy: number): SwimFish | null => {
    // Search front-to-back by depth so foreground fish wins click
    const sorted = [...fishRef.current].sort((a, b) => b.depth - a.depth);
    for (const fish of sorted) {
      const hitRx = 28 * fish.baseScale * fish.depth;
      const hitRy = 20 * fish.baseScale * fish.depth;
      const dx = (cx - fish.x) / hitRx;
      const dy = (cy - fish.y) / hitRy;
      if (dx * dx + dy * dy <= 1) {
        return fish;
      }
    }
    return null;
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    const hit = findFishAtPoint(x, y);
    const nextUid = hit ? hit.uid : null;
    if ((hoveredUidRef.current !== null) !== (nextUid !== null)) {
      setIsHoveringFish(nextUid !== null);
    }
    hoveredUidRef.current = nextUid;
  };

  const handleCanvasMouseLeave = () => {
    hoveredUidRef.current = null;
    setIsHoveringFish(false);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    const hit = findFishAtPoint(x, y);
    if (hit) {
      soundEngine.playClick();
      selectedUidRef.current = hit.uid;
      setSelectedSpeciesId(hit.species.id);
      setInspectorVisible(true);
      hit.excitedTimer = 1.05;
      particlesRef.current.push({
        x: hit.x,
        y: hit.y - 16,
        vx: (Math.random() - 0.5) * 10,
        vy: -24,
        life: 0,
        maxLife: 0.95,
        kind: 'heart',
        color: '#fda4af',
        size: 13,
      });
      return;
    }

    // Clicked water -> drop 5–7 sinking fish-food pellets!
    const count = 5 + Math.floor(Math.random() * 3);
    dropFoodPellets(x, y, count);
  };

  const handleGoFishingClick = () => {
    soundEngine.playClick();
    onClose();
    if (onGoFishing) {
      onGoFishing();
    }
  };

  if (!open) return null;

  const activeTheme = TANK_THEMES[themeId];
  const selectedRarity = selectedEntry ? TOWN_RARITY_META[selectedEntry.rarity] : null;
  const selectedOwnedCount =
    selectedEntry && !selectedEntry.isVisitor
      ? meta.caughtFish[selectedEntry.id] ?? 0
      : 0;
  const selectedBestCm =
    selectedEntry && !selectedEntry.isVisitor && selectedOwnedCount > 0
      ? Number(trophySummary.recordSizes[selectedEntry.id] ?? 0)
      : 0;
  const selectedCrownCount =
    selectedEntry && !selectedEntry.isVisitor && selectedOwnedCount > 0
      ? Math.max(0, Math.floor(Number(trophySummary.crownCounts[selectedEntry.id] ?? 0)))
      : 0;
  const rewardProgressInCycle = pelletsTowardsNext;
  const rewardsExhausted = dailyRewardsClaimed >= MAX_DAILY_REWARDS;

  const rewardProgressPct = rewardsExhausted
    ? 100
    : Math.round((rewardProgressInCycle / PELLETS_PER_REWARD) * 100);

  return (
    <div
      ref={dialogRootRef}
      data-px-theme="seaside"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-black/60 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇实时像素水族馆' : '东东小镇实时像素水族馆'}
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          startedOnBackdrop &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Nautical Wood & Brass Seaside Pixel RPG Frame (Fullscreenable .px-modal) */}
      <div ref={modalRef} tabIndex={-1} className="px-modal w-full max-w-5xl max-h-[96dvh] outline-none [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full">
        {/* ==================== Top Single-Line Header Bar ==================== */}
        <div className="px-modal-head flex-nowrap gap-1.5 sm:gap-2 !px-2.5 sm:!px-4 py-1.5 [@media(max-height:480px)]:py-1">
          {/* Title & Progress */}
          <div className="flex min-w-0 items-center gap-2">
            <div className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#0a1f30] bg-[#0f2c42]">
              <PixelUiIcon name="compass" size={17} />
            </div>
            <div className="flex min-w-0 items-center gap-1.5">
              <h2 className="truncate text-sm font-black tracking-wide text-[#fff4d2] sm:text-lg">
                像素水族馆
              </h2>
              <span className="px-badge hidden sm:inline-flex shrink-0">
                <PixelUiIcon name="trophy" size={12} />
                <span className="tabular-nums">{caughtSpecies.length}/{FISH_SPECIES.length} 种</span>
              </span>
              {trophySummary.totalCrownSpecies > 0 && (
                <span className="hidden xl:inline-flex shrink-0 items-center gap-1 border-2 border-[#0a1f30] bg-[#fae094] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#2b1806] shadow-[inset_0_1px_0_#fff9d6]">
                  <span>★ 皇冠巨物</span>
                  <span className="tabular-nums">{trophySummary.totalCrownSpecies}/{FISH_SPECIES.length}</span>
                </span>
              )}
            </div>
          </div>

          {/* Right Controls: 3-Mode Tank Lighting Switcher + Honey Coins + Close */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {/* 3-Mode Tank Lighting Ambiance Switcher (persisted in localStorage) */}
            <div className="flex items-center gap-1" role="group" aria-label="水缸光影氛围切换">
              {(
                [
                  { id: 'morning_bay', label: '晨光浅湾', icon: 'sun' },
                  { id: 'deep_coral', label: '深海珊瑚', icon: 'compass' },
                  { id: 'aurora_night', label: '极光星夜', icon: 'sparkle' },
                ] as const
              ).map((item) => {
                const active = themeId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-active={active}
                    aria-pressed={active}
                    title={item.label}
                    aria-label={item.label}
                    onClick={() => {
                      soundEngine.playLampSwitch(item.id !== 'aurora_night');
                      setThemeId(item.id);
                      saveTankTheme(item.id);
                    }}
                    className="px-tab !px-1.5 sm:!px-2 !py-1 !text-[11px]"
                  >
                    <PixelUiIcon name={item.icon} size={13} />
                    <span className="hidden sm:inline">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Unified Honey Coin Plate */}
            <div className="px-plate hidden !px-1.5 sm:inline-flex sm:!px-2.5">
              <PixelUiIcon name="honey" size={14} />
              <span className="text-xs sm:text-sm font-black text-[#fef08a] tabular-nums">
                {honeyCoins.toLocaleString()}
              </span>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              title="关闭水族馆"
              aria-label="关闭水族馆"
              className="px-close"
            >
              <X className="w-4 h-4 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* ==================== Viewport-Fit Main Content ==================== */}
        <div className="flex-1 min-h-0 flex flex-col gap-2 px-3 py-2 overflow-y-auto lg:overflow-hidden [@media(max-height:480px)_and_(min-width:520px)]:grid [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] [@media(max-height:480px)_and_(min-width:520px)]:grid-rows-[minmax(0,1fr)] [@media(max-height:480px)_and_(min-width:520px)]:gap-2 [@media(max-height:480px)_and_(min-width:520px)]:px-2.5 [@media(max-height:480px)_and_(min-width:520px)]:pt-1.5 [@media(max-height:480px)_and_(min-width:520px)]:pb-2.5 [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden [[data-px-fullscreen=true]_&]:lg:gap-3 [[data-px-fullscreen=true]_&]:lg:px-4 [[data-px-fullscreen=true]_&]:lg:py-3">
          {/* Top Row: Live Pixel Tank (left, scales cleanly) + Controls & Fish Inspector (right) */}
          <div className="flex shrink-0 flex-col lg:shrink lg:flex-row lg:flex-1 lg:min-h-0 lg:overflow-hidden [@media(max-height:480px)_and_(min-width:520px)]:flex-col [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:shrink [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden [@media(max-height:480px)_and_(min-width:520px)]:gap-1.5 gap-2.5 items-stretch [[data-px-fullscreen=true]_&]:lg:gap-3.5">
            {/* (1) Live 720x380 Pixel Aquarium Tank */}
            <div
              ref={stageRef}
              className="relative flex w-full shrink-0 flex-col items-center justify-center lg:min-h-0 lg:flex-1 lg:shrink lg:flex-row lg:items-start lg:overflow-hidden [@media(max-height:480px)_and_(min-width:520px)]:flex-1 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:shrink [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden [[data-px-fullscreen=true]_&]:lg:items-center"
            >
              <div
                className="relative w-full lg:w-auto [@media(max-height:480px)_and_(min-width:520px)]:w-auto"
                style={
                  tankBox
                    ? {
                        width: `${tankBox.width}px`,
                        height: `${tankBox.height}px`,
                        maxWidth: '100%',
                        maxHeight: '100%',
                      }
                    : undefined
                }
              >
                <div
                  className="relative w-full aspect-[720/380] overflow-hidden border-[3px] border-[#0a1f30] shadow-[inset_0_0_0_2px_#e0b153,4px_4px_0_0_rgba(10,31,48,0.45)]"
                  style={{
                    ...(tankBox ? { width: `${tankBox.width}px`, height: `${tankBox.height}px` } : {}),
                    maxWidth: '100%',
                    maxHeight: '100%',
                    backgroundColor: activeTheme.waterStops[3],
                  }}
                >
                  <canvas
                    ref={canvasRef}
                    data-webgl2-ignore="true"
                    width={CANVAS_W}
                    height={CANVAS_H}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={handleCanvasClick}
                    onMouseMove={handleCanvasMouseMove}
                    onMouseLeave={handleCanvasMouseLeave}
                    style={{ imageRendering: 'pixelated' }}
                    className={`block w-full h-full select-none touch-manipulation ${
                      isHoveringFish ? 'cursor-pointer' : 'cursor-crosshair'
                    }`}
                  />

              {/* Crisp Non-Overlapping Fish Inspector Overlay Card (Top-Left) */}
              {inspectorVisible && selectedEntry && selectedRarity && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-2.5 left-2.5 z-20 w-[282px] max-w-[calc(100%-20px)] border-2 border-[#0a1f30] bg-[#0d273b]/95 px-2.5 py-2 text-[#f0f9ff] shadow-[inset_0_0_0_2px_#e0b153,3px_3px_0_0_rgba(10,31,48,0.7)]"
                >
                  <div className="flex items-start gap-2">
                    <div
                      className="flex h-11 w-12 shrink-0 items-center justify-center border-2 border-[#0a1f30]"
                      style={{
                        backgroundColor: selectedRarity.bgColor,
                      }}
                    >
                      <PixelFishIcon
                        bodyColor={selectedEntry.bodyColor}
                        finColor={selectedEntry.finColor}
                        locked={!selectedEntry.isVisitor && selectedOwnedCount === 0}
                        size={38}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex min-w-0 items-center gap-1">
                          <span className="truncate text-xs font-black text-[#fff4d2]">
                            {!selectedEntry.isVisitor && selectedOwnedCount === 0
                              ? `？？？`
                              : selectedEntry.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            closeInspectorAndRecoverFocus();
                          }}
                          title="收起游鱼观察卡"
                          aria-label="收起游鱼观察卡"
                          className="px-close !h-5 !w-5"
                        >
                          <X className="h-3 w-3 stroke-[3]" />
                        </button>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span
                          className="border border-[#0a1f30] px-1.5 py-0.5 text-[10px] font-black leading-none"
                          style={{
                            backgroundColor: selectedRarity.bgColor,
                            color: selectedRarity.textColor,
                          }}
                        >
                          {selectedRarity.label}
                        </span>
                        <span className="border border-[#0a1f30] bg-[#173e5c] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#bae6fd]">
                          {selectedEntry.isVisitor
                            ? '友善访客'
                            : selectedOwnedCount > 0
                              ? `已捕获 ×${selectedOwnedCount}`
                              : '未捕获'}
                        </span>
                        {selectedBestCm > 0 && (
                          <span className="border border-[#0a1f30] bg-[#0f2c42] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#7dd3fc] tabular-nums">
                            {selectedBestCm.toFixed(1)} cm
                          </span>
                        )}
                        {selectedCrownCount > 0 && (
                          <span className="border border-[#0a1f30] bg-[#fae094] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#2b1806]">
                            ★ 皇冠巨物{selectedCrownCount > 1 ? ` ×${selectedCrownCount}` : ''}
                          </span>
                        )}
                        {!selectedEntry.isVisitor && selectedOwnedCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 border border-[#0a1f30] bg-[#3b230b] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#fde047]">
                            <PixelUiIcon name="honey" size={10} />
                            <span>{selectedEntry.coins}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-[#cfe6f2]">
                    {!selectedEntry.isVisitor && selectedOwnedCount === 0
                      ? `栖息于绒溪鱼塘的${selectedRarity.label}级未知鱼种，去垂钓解锁后就会游进缸里哦！`
                      : selectedEntry.desc}
                  </p>
                </div>
              )}

              {/* Floating Reward / Bubble Curtain Toast (Top-Right, never overlaps Inspector Card) */}
              {toast && (
                <div
                  key={toast.id}
                  role={toast.tone === 'err' ? 'alert' : 'status'}
                  aria-live={toast.tone === 'err' ? 'assertive' : 'polite'}
                  className={`pointer-events-none absolute top-2.5 right-2.5 z-20 max-w-[330px] truncate border-2 border-[#0a1f30] px-3 py-1 text-xs font-black shadow-[3px_3px_0_0_rgba(10,31,48,0.65)] ${
                    toast.tone === 'err'
                      ? 'bg-[#fee2e2] text-[#7f1d1d]'
                      : 'bg-[#fae094] text-[#2b1806]'
                  }`}
                >
                  {toast.text}
                </div>
              )}

              {/* Playful Feeding Combo Pill (Top-Right of Tank, cleanly separated from bottom welcome banner & top-left inspector) */}
              {feedingCombo > 0 && (
                <div
                  className={`pointer-events-none absolute right-2.5 z-20 inline-flex items-center gap-1 border-2 border-[#0a1f30] px-2.5 py-1 text-xs font-black tabular-nums shadow-[3px_3px_0_0_rgba(10,31,48,0.65)] ${
                    toast ? 'top-10' : 'top-2.5'
                  } ${
                    feedingCombo >= 10
                      ? 'bg-[#fde047] text-[#451a03]'
                      : feedingCombo >= 5
                        ? 'bg-[#fdba74] text-[#431407]'
                        : 'bg-[#bae6fd] text-[#0c4a6e]'
                  }`}
                >
                  <PixelUiIcon name={feedingCombo >= 5 ? 'firework' : 'sparkle'} size={13} />
                  <span className="tabular-nums">投喂连击 ×{feedingCombo}</span>
                </div>
              )}

              </div>

              {/* Empty Tank Starter Visitor Welcome Banner (in-flow below tank on <md, overlaid at tank bottom on md+) */}
              {!hasCaughtAnyFish && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-2 border-[#0a1f30] bg-[#0d273b]/95 px-3 py-2 shadow-[inset_0_0_0_2px_#e0b153] md:absolute md:right-2.5 md:bottom-2.5 md:left-2.5 md:z-10 md:mt-0 [@media(max-height:480px)_and_(min-width:520px)]:absolute [@media(max-height:480px)_and_(min-width:520px)]:inset-x-2 [@media(max-height:480px)_and_(min-width:520px)]:bottom-2 [@media(max-height:480px)_and_(min-width:520px)]:z-10 [@media(max-height:480px)_and_(min-width:520px)]:mt-0 [@media(max-height:480px)_and_(min-width:520px)]:px-2 [@media(max-height:480px)_and_(min-width:520px)]:py-1 [@media(max-height:480px)_and_(min-width:520px)]:text-[10px]">
                  <div className="flex items-center gap-2 text-xs text-[#f0f9ff] [@media(max-height:480px)_and_(min-width:520px)]:text-[10px]">
                    <PixelUiIcon name="sparkle" size={15} />
                    <span>
                      目前缸内有 <strong className="text-[#fde047]">2 条来访小孔雀鱼</strong> 陪你玩耍！去垂钓解锁更多稀有绒溪鱼吧~
                    </span>
                  </div>
                  {onGoFishing && (
                    <button
                      type="button"
                      onClick={handleGoFishingClick}
                      className="px-btn px-btn-accent"
                    >
                      <PixelUiIcon name="compass" size={13} />
                      <span>前往绒溪鱼塘垂钓</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* (2) Right Sidebar: Feeding Action Bar + Selected Fish Inspection Card */}
          <div className="w-full lg:w-[292px] xl:w-[312px] [[data-px-fullscreen=true]_&]:lg:w-[336px] shrink-0 min-h-0 lg:overflow-y-auto flex flex-col gap-1.5 pr-0.5 [@media(max-height:480px)_and_(min-width:520px)]:w-full [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:pr-0">
            {/* Feeding & Tank Controls Panel */}
            <div className="px-card p-2 flex flex-col justify-between gap-1.5 shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:grid [@media(max-height:480px)_and_(min-width:520px)]:grid-cols-2 [@media(max-height:480px)_and_(min-width:520px)]:gap-1 [@media(max-height:480px)_and_(min-width:520px)]:p-1">
              <div className="flex items-center gap-1.5">
                <button
                  ref={sprinkleBtnRef}
                  type="button"
                  onClick={handleSprinkleButton}
                  title="快捷键：空格键 (Space)"
                  className="px-btn px-btn-accent flex-1 [@media(max-height:480px)_and_(min-width:520px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:520px)]:!px-2 [@media(max-height:480px)_and_(min-width:520px)]:!py-1 [@media(max-height:480px)_and_(min-width:520px)]:!text-[11px]"
                >
                  <PixelUiIcon name="sparkle" size={14} />
                  <span>撒一把鱼食</span>
                  <span className="hidden border border-current/35 bg-black/15 px-1 py-0.5 text-[10px] leading-none md:inline [@media(pointer:coarse)]:hidden">
                    Space
                  </span>
                </button>
                {onGoFishing && hasCaughtAnyFish && (
                  <button
                    type="button"
                    onClick={handleGoFishingClick}
                    title="前往绒溪鱼塘垂钓"
                    className="px-btn shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:hidden"
                  >
                    <PixelUiIcon name="compass" size={13} />
                    <span>垂钓</span>
                  </button>
                )}
              </div>

              {/* Interactive Starlight Bubble Curtain Button */}
              <button
                type="button"
                onClick={handleReleaseBubbleCurtain}
                data-active={bubbleCurtainActive}
                aria-pressed={bubbleCurtainActive}
                className="px-btn w-full [@media(max-height:480px)_and_(min-width:520px)]:!min-h-[26px] [@media(max-height:480px)_and_(min-width:520px)]:!px-2 [@media(max-height:480px)_and_(min-width:520px)]:!py-1 [@media(max-height:480px)_and_(min-width:520px)]:!text-[11px]"
              >
                <PixelUiIcon name="sparkle" size={14} />
                <span>{bubbleCurtainActive ? '星光气泡幕涌动中…' : '释放星光气泡幕'}</span>
              </button>

              {/* Cozy Viewing Reward Progress */}
              <div
                className="border-2 border-[#0a1f30] bg-[#0f2c42] px-2.5 py-1.5 text-[11px] !text-[#fff9e6] [@media(max-height:480px)_and_(min-width:520px)]:col-span-2 [@media(max-height:480px)_and_(min-width:520px)]:px-2 [@media(max-height:480px)_and_(min-width:520px)]:py-0.5"
                style={{ color: '#fff9e6' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 font-black !text-[#fff9e6]"
                    style={{ color: '#fff9e6' }}
                  >
                    <PixelUiIcon name="heart" size={13} />
                    <span className="!text-[#fff9e6]" style={{ color: '#fff9e6' }}>
                      {rewardsExhausted
                        ? '今日投喂好感已满'
                        : `投喂奖励 +${REWARD_COINS}`}
                    </span>
                    {!rewardsExhausted && <PixelUiIcon name="honey" size={11} />}
                  </div>
                  <span
                    className="font-black !text-[#fde047] tabular-nums"
                    style={{ color: '#fde047' }}
                  >
                    {rewardsExhausted
                      ? `${MAX_DAILY_REWARDS}/${MAX_DAILY_REWARDS}`
                      : `${rewardProgressInCycle}/${PELLETS_PER_REWARD} (${dailyRewardsClaimed}/${MAX_DAILY_REWARDS})`}
                  </span>
                </div>
                <div className="px-bar mt-1.5 h-2 w-full [@media(max-height:480px)_and_(min-width:520px)]:mt-1">
                  <div
                    className="px-bar-fill bg-[#e5a938]"
                    style={{ width: `${rewardProgressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Compact Fish Species Collection Milestone Strip */}
            <div className="px-card shrink-0 p-1.5 flex flex-col gap-1 [@media(max-height:480px)_and_(min-width:520px)]:hidden">
              <div className="flex items-center justify-between gap-1.5 text-[10px] font-black text-[#102a40]">
                <span className="inline-flex min-w-0 items-center gap-1 tabular-nums">
                  <PixelUiIcon name="trophy" size={12} />
                  <span className="truncate">
                    鱼种图鉴 {milestoneStatus.caughtUniqueCount}/{milestoneStatus.totalSpeciesCount}
                  </span>
                </span>
                {milestoneStatus.nextClaimable ? (
                  <button
                    type="button"
                    data-aquarium-milestone-claim="true"
                    onClick={() =>
                      handleClaimFishingMilestone(milestoneStatus.nextClaimable!.milestone.id)
                    }
                    className="px-btn px-btn-accent shrink-0 !px-1.5 !py-0.5 !text-[10px] tabular-nums"
                  >
                    <PixelUiIcon name="honey" size={10} />
                    <span>领取 +{milestoneStatus.nextClaimable.milestone.rewardCoins}</span>
                  </button>
                ) : milestoneStatus.nextMilestone && !milestoneStatus.nextMilestone.claimed ? (
                  <span className="shrink-0 text-[10px] font-black tabular-nums text-[#1e4966]">
                    下档 {milestoneStatus.nextMilestone.targetCount}种 (+
                    {milestoneStatus.nextMilestone.milestone.rewardCoins})
                  </span>
                ) : (
                  <span className="shrink-0 border border-[#166534] bg-[#dcfce7] px-1 py-0.5 text-[10px] font-black leading-none text-[#14532d]">
                    全里程碑 ✓
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {milestoneStatus.milestones.map((entry) => {
                  const { milestone, claimed, claimable } = entry;
                  return (
                    <button
                      key={milestone.id}
                      type="button"
                      disabled={!claimable}
                      data-aquarium-milestone-claim={claimable ? 'true' : undefined}
                      onClick={() => {
                        if (claimable) handleClaimFishingMilestone(milestone.id);
                      }}
                      title={`${milestone.badgeTitle}：${milestone.desc}（+${milestone.rewardCoins} 蜜罐币）`}
                      className={`flex items-center justify-center gap-0.5 border px-1 py-0.5 text-[10px] font-black leading-none tabular-nums transition ${
                        claimable
                          ? 'cursor-pointer border-[#92400e] bg-[#fef08a] text-[#451a03] hover:brightness-105'
                          : claimed
                            ? 'cursor-default border-[#166534] bg-[#dcfce7] text-[#14532d]'
                            : 'cursor-default border-[#4e8ab0] bg-[#e8f4fa] text-[#1e4966]'
                      }`}
                    >
                      <span>{milestone.targetCount}</span>
                      <span>{claimable ? `领+${milestone.rewardCoins}` : claimed ? '✓' : `+${milestone.rewardCoins}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Fish Info Card */}
            {selectedEntry && selectedRarity && (
              <div className="px-card shrink-0 p-2 flex flex-col justify-between gap-1.5 [@media(max-height:480px)_and_(min-width:520px)]:hidden">
                <div className="flex items-start gap-2">
                  <div
                    className="w-14 h-12 flex items-center justify-center border-2 border-[#0a1f30] shrink-0 shadow-[inset_0_2px_0_rgba(255,255,255,0.45)]"
                    style={{
                      backgroundColor: selectedRarity.bgColor,
                    }}
                  >
                    <PixelFishIcon
                      bodyColor={selectedEntry.bodyColor}
                      finColor={selectedEntry.finColor}
                      locked={!selectedEntry.isVisitor && selectedOwnedCount === 0}
                      size={44}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <h3 className="text-xs font-black text-[#102a40] truncate">
                        {!selectedEntry.isVisitor && selectedOwnedCount === 0
                          ? '？？？'
                          : selectedEntry.name}
                      </h3>
                      <span
                        className="border-2 border-[#0a1f30] px-1 py-0.5 text-[10px] font-black leading-none"
                        style={{
                          backgroundColor: selectedRarity.bgColor,
                          color: selectedRarity.textColor,
                        }}
                      >
                        {selectedRarity.label}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="px-badge !text-[10px]">
                        {selectedEntry.isVisitor
                          ? '友善访客'
                          : selectedOwnedCount > 0
                          ? `已捕获 ×${selectedOwnedCount}`
                          : '绒溪鱼塘 · 尚未捕获'}
                      </span>
                      {!selectedEntry.isVisitor && selectedOwnedCount > 0 && (
                        <span className="px-plate !py-0.5 !text-[10px]">
                          <PixelUiIcon name="honey" size={10} />
                          <span>{selectedEntry.coins}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Personal-Best Length & Crown Trophy Banner */}
                {!selectedEntry.isVisitor && selectedOwnedCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-1 border-2 border-[#0a1f30] bg-[#e8f4fa] px-2 py-1 text-[10px] font-black text-[#102a40]">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <PixelUiIcon name="trophy" size={11} />
                      <span>
                        个人最长：{selectedBestCm > 0 ? `${selectedBestCm.toFixed(1)} cm` : '待刷新体长'}
                      </span>
                    </span>
                    {selectedCrownCount > 0 ? (
                      <span className="border border-[#0a1f30] bg-[#fae094] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#2b1806] shadow-[inset_0_1px_0_#fff9d6]">
                        ★ 皇冠巨物{selectedCrownCount > 1 ? ` ×${selectedCrownCount}` : ''}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-[#3c6582]">
                        垂钓巨物可点亮皇冠
                      </span>
                    )}
                  </div>
                )}

                <p className="text-[11px] font-bold text-[#3c6582] line-clamp-2 leading-snug">
                  {!selectedEntry.isVisitor && selectedOwnedCount === 0
                    ? `栖息地提示：绒溪鱼塘（${selectedRarity.label}级神秘鱼种），前往垂钓解锁后即可在水族馆现身！`
                    : selectedEntry.desc}
                </p>

                <div className="flex items-center justify-between gap-1 border-t border-[#4e8ab0]/40 pt-1 text-[10px] font-bold text-[#3c6582]">
                  <span className="inline-flex items-center gap-1 truncate">
                    <span className="hidden md:inline-flex [@media(pointer:coarse)]:hidden">
                      <PixelUiIcon name="keyboard" size={11} />
                    </span>
                    <span>
                      点击水面
                      <span className="hidden md:inline [@media(pointer:coarse)]:hidden"> / Space </span>
                      撒食
                    </span>
                  </span>
                  <span className="shrink-0 text-[#0f2c42]">
                    光影：{activeTheme.label}
                  </span>
                </div>
              </div>
            )}
          </div>
          </div>

          {/* (3) Bottom Horizontal Species Strip + Tank Trophy Summary */}
          <div className="w-full shrink-0 [@media(max-height:480px)_and_(min-width:520px)]:flex [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:flex-col [@media(max-height:480px)_and_(min-width:520px)]:overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1 px-0.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="text-[11px] font-black text-[#102a40] flex items-center gap-1 shrink-0">
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>物种陈列条</span>
                </span>
                <span className="hidden [@media(max-height:480px)_and_(min-width:520px)]:inline-flex items-center gap-1 border-2 border-[#0a1f30] bg-[#e8f4fa] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#102a40] shrink-0 tabular-nums">
                  <PixelUiIcon name="trophy" size={10} />
                  <span>
                    鱼种图鉴 {milestoneStatus.caughtUniqueCount}/{milestoneStatus.totalSpeciesCount}
                  </span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 border-2 border-[#0a1f30] px-1.5 py-0.5 text-[10px] font-black leading-none shrink-0 ${
                    trophySummary.totalCrownSpecies > 0
                      ? 'bg-[#fae094] text-[#2b1806] shadow-[inset_0_1px_0_#fff9d6]'
                      : 'bg-[#cfe6f2] text-[#3c6582]'
                  }`}
                >
                  <span>★ 皇冠巨物</span>
                  <span className="tabular-nums">
                    {trophySummary.totalCrownSpecies}/{FISH_SPECIES.length}
                  </span>
                </span>
                {trophySummary.bestRecord && (
                  <span className="hidden sm:inline-flex items-center gap-1 border-2 border-[#0a1f30] bg-[#173e5c] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#bae6fd] truncate">
                    <PixelUiIcon name="trophy" size={10} />
                    <span className="truncate">
                      馆藏之最 {trophySummary.bestRecord.species.name}
                    </span>
                    <span className="text-[#fde047] tabular-nums">
                      {trophySummary.bestRecord.cm.toFixed(1)} cm
                    </span>
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {feedingCombo > 0 && (
                  <span className="inline-flex items-center gap-1 border-2 border-[#0a1f30] bg-[#fde047] px-1.5 py-0.5 text-[10px] font-black leading-none tabular-nums text-[#451a03]">
                    <PixelUiIcon name="firework" size={11} />
                    <span className="tabular-nums">投喂连击 ×{feedingCombo}</span>
                  </span>
                )}
                <span className="px-plate !py-0.5 !text-[10px] shrink-0">
                  <PixelUiIcon name="compass" size={12} />
                  <span className="tabular-nums">已投喂 {pelletsEaten} 颗</span>
                </span>
                {codexTotalPages > 1 && (
                  <div className="inline-flex shrink-0 items-center border-2 border-[#0a1f30] bg-[#e8f4fa] text-[#102a40]">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setCodexPage((p) => (p - 1 + codexTotalPages) % codexTotalPages);
                      }}
                      title="上一页鱼种陈列"
                      aria-label="上一页鱼种陈列"
                      className="cursor-pointer px-1.5 py-0.5 text-xs font-black leading-none hover:bg-[#cfe6f2]"
                    >
                      ‹
                    </button>
                    <span className="border-x border-[#0a1f30]/25 px-1.5 py-0.5 font-mono text-[10px] font-black leading-none tabular-nums">
                      {clampedCodexPage + 1}/{codexTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setCodexPage((p) => (p + 1) % codexTotalPages);
                      }}
                      title="下一页鱼种陈列"
                      aria-label="下一页鱼种陈列"
                      className="cursor-pointer px-1.5 py-0.5 text-xs font-black leading-none hover:bg-[#cfe6f2]"
                    >
                      ›
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 pb-0.5 pt-0.5 lg:grid-cols-8 [@media(max-height:480px)_and_(min-width:520px)_and_(max-width:639px)]:grid-cols-3 [@media(max-height:480px)_and_(min-width:640px)]:grid-cols-4 [@media(max-height:480px)_and_(min-width:520px)]:gap-1 [@media(max-height:480px)_and_(min-width:520px)]:flex-1 [@media(max-height:480px)_and_(min-width:520px)]:min-h-0 [@media(max-height:480px)_and_(min-width:520px)]:overflow-y-auto [@media(max-height:480px)_and_(min-width:520px)]:content-start">
              {visibleCodexStrip.map((fish) => {
                const count = meta.caughtFish[fish.id] ?? 0;
                const owned = count > 0;
                const rarityMeta = TOWN_RARITY_META[fish.rarity];
                const isSelected = selectedEntry?.id === fish.id;
                const bestCm = owned ? Number(trophySummary.recordSizes[fish.id] ?? 0) : 0;
                const crownCount = owned
                  ? Math.max(0, Math.floor(Number(trophySummary.crownCounts[fish.id] ?? 0)))
                  : 0;
                const hasCrown = crownCount > 0;

                return (
                  <button
                    key={fish.id}
                    type="button"
                    data-aquarium-species={fish.id}
                    aria-pressed={isSelected}
                    onClick={() => {
                      soundEngine.playClick();
                      selectedUidRef.current = null;
                      setSelectedSpeciesId(fish.id);
                      setInspectorVisible(true);
                    }}
                    className={`px-card group min-w-0 w-full px-1.5 py-1 text-left transition-transform cursor-pointer ${
                      isSelected
                        ? '!bg-[#fff4c4] ring-2 ring-[#e5a938] -translate-y-0.5'
                        : hasCrown
                          ? '!bg-[#fff9e2] hover:brightness-105'
                          : owned
                            ? 'hover:brightness-105'
                            : '!bg-[#d9eaf3] opacity-75 hover:opacity-95'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="inline-flex items-center text-xs leading-none">
                        {owned ? (
                          hasCrown ? (
                            <PixelUiIcon name="crown" size={12} />
                          ) : fish.rarity === 'legendary' ? (
                            <PixelUiIcon name="crown" size={12} />
                          ) : fish.rarity === 'epic' ? (
                            <PixelUiIcon name="sparkle" size={12} />
                          ) : fish.rarity === 'rare' ? (
                            <PixelUiIcon name="star" size={12} />
                          ) : (
                            <span className="text-[11px] font-black text-[#3c6582]">✦</span>
                          )
                        ) : (
                          <PixelUiIcon name="lock" size={12} />
                        )}
                      </span>
                      <span
                        className="border border-[#0a1f30] text-[10px] font-black px-1 leading-tight tabular-nums"
                        style={{
                          backgroundColor: owned ? rarityMeta.bgColor : '#173e5c',
                          color: owned ? rarityMeta.textColor : '#cfe6f2',
                        }}
                      >
                        {owned ? `×${count}` : rarityMeta.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-center py-0.5">
                      <PixelFishIcon
                        bodyColor={fish.bodyColor}
                        finColor={fish.finColor}
                        locked={!owned}
                        size={34}
                      />
                    </div>

                    <div className="text-[11px] font-black truncate text-center text-[#102a40] leading-tight">
                      {owned ? fish.name : '未解锁'}
                    </div>

                    <div className="mt-0.5 flex items-center justify-center gap-1 min-h-[15px]">
                      {owned ? (
                        hasCrown ? (
                          <span className="inline-flex items-center gap-0.5 border border-[#0a1f30] bg-[#fae094] px-1 py-0.5 text-[10px] font-black leading-none text-[#2b1806] truncate">
                            <span>★ 皇冠巨物</span>
                            {bestCm > 0 && (
                              <span className="tabular-nums">{bestCm.toFixed(1)}cm</span>
                            )}
                          </span>
                        ) : bestCm > 0 ? (
                          <span className="border border-[#4e8ab0] bg-[#e8f4fa] px-1 py-0.5 text-[10px] font-black leading-none text-[#102a40] tabular-nums">
                            {bestCm.toFixed(1)} cm
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-[#3c6582] leading-none">
                            待刷新体长
                          </span>
                        )
                      ) : (
                        <span className="text-[10px] font-bold text-[#527a96] leading-none">
                          垂钓解锁
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
