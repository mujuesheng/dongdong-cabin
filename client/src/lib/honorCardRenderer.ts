/**
 * Pure integer-pixel offscreen HTML5 Canvas generator (`960×540`) for
 * 《东东的小屋》深渊与小镇荣耀名片 (Retro Pixel RPG Honor Card PNG).
 *
 * Strictly enforces:
 *   - `ctx.imageSmoothingEnabled = false`
 *   - Integer pixel coordinates (`Math.round`)
 *   - ZERO `ctx.shadowBlur` (uses crisp integer pixel drop shadows instead)
 *   - Safe, race-free `localStorage` reads with try/catch defaults
 */

import {
  getSpeciesOutfitMeta,
  loadOrCreateCharacter,
  loadOrCreatePet,
  PET_SPECIES_OPTIONS,
  SPECIES_OPTIONS,
  type CharacterConfig,
  type PetConfig,
} from './character';
import {
  DUNGEON_BINDINGS,
  type DungeonBindingId,
} from './dungeonBindings';
import {
  formatRunDuration,
  loadDungeonClearRecords,
} from './dungeonClearRecords';
import {
  drawWorldCharacter,
  drawWorldPet,
  hash2d,
} from './pixelRenderer';
import { getAchievementSummary } from './townAchievements';
import { getTownHoneyCoins } from './townEconomy';
import { getEquippedTitle, type PassportTitleDef } from './townPassport';

const CARD_W = 960;
const CARD_H = 540;

const HALL_OF_GODS_KEY = 'dongdong_hall_of_gods_v1';
const FRIEND_BONDING_KEY = 'dongdong_friend_bonding_v1';
const ENDLESS_BEST_FLOOR_KEY = 'dongdong_endless_tower_best_v1';
const BOSS_RUSH_CLEARS_KEY = 'dongdong_boss_rush_clears_v1';
const HOLLOW_SAVE_KEY = 'dongdong_hollow_save_v1';
const TOWN_META_KEY = 'dongdong_town_meta_v1';
const FARM_SAVE_KEY = 'dongdong_farm_v1';
const PET_BOND_KEY = 'dongdong_pet_bond_v1';

const TOTAL_HALL_OF_GODS_STATUES = 24;

interface HallOfGodsSnapshot {
  attuned: number;
  ascended: number;
  radiant: number;
  /** Up to 24 sorted statue tiers (3=radiant, 2=ascended, 1=attuned, 0=locked) */
  statueTiers: number[];
}

interface FriendBondingSnapshot {
  giftedFriends: number;
  maxBondCount: number;
  totalGifts: number;
}

interface TownLifeExtraSnapshot {
  uniqueFish: number;
  uniqueGacha: number;
  farmHarvests: number;
  petBondLv: number;
}

export interface HonorCardSnapshot {
  character: CharacterConfig;
  pet: PetConfig;
  petEmoji: string;
  speciesLabel: string;
  speciesEmoji: string;
  outfitName: string;
  equippedTitle: PassportTitleDef;
  honeyCoins: number;
  achievementsUnlocked: number;
  achievementsTotal: number;
  totalClears: number;
  fastestClearMs: number | null;
  bestBindingCount: number;
  hasRadiantClear: boolean;
  earnedBindings: DungeonBindingId[];
  hallOfGods: HallOfGodsSnapshot;
  friendBonding: FriendBondingSnapshot;
  endlessBestFloor: number;
  bossRushClears: number;
  townExtra: TownLifeExtraSnapshot;
  generatedAt: Date;
}

// ---------------------------------------------------------------------------
// Defensive localStorage Readers
// ---------------------------------------------------------------------------

function safeGetItem(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeJsonParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function asNonNegInt(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value));
  }
  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.floor(parsed));
    }
  }
  return 0;
}

function readHallOfGodsStats(): HallOfGodsSnapshot {
  const empty: HallOfGodsSnapshot = {
    attuned: 0,
    ascended: 0,
    radiant: 0,
    statueTiers: new Array(TOTAL_HALL_OF_GODS_STATUES).fill(0),
  };
  const parsed = safeJsonParse(safeGetItem(HALL_OF_GODS_KEY));
  if (!parsed || typeof parsed !== 'object') return empty;

  let entries: unknown[] = [];
  if (Array.isArray(parsed)) {
    entries = parsed;
  } else {
    const root = parsed as Record<string, unknown>;
    const container =
      root.records ?? root.statues ?? root.bosses ?? root.entries ?? root.tiers ?? root;
    if (Array.isArray(container)) {
      entries = container;
    } else if (container && typeof container === 'object') {
      const skipKeys = new Set([
        'version',
        'v',
        'updatedAt',
        'lastUpdated',
        'totalClears',
        'selectedBossId',
      ]);
      for (const [k, v] of Object.entries(container as Record<string, unknown>)) {
        if (skipKeys.has(k)) continue;
        entries.push(v);
      }
    }
  }

  let attuned = 0;
  let ascended = 0;
  let radiant = 0;
  const tiers: number[] = [];

  for (const item of entries) {
    let hasAttuned = false;
    let hasAscended = false;
    let hasRadiant = false;

    if (typeof item === 'string') {
      const lower = item.toLowerCase();
      if (lower === 'radiant') hasRadiant = true;
      else if (lower === 'ascended') hasAscended = true;
      else if (lower === 'attuned') hasAttuned = true;
    } else if (typeof item === 'number' && Number.isFinite(item)) {
      if (item >= 3) hasRadiant = true;
      else if (item >= 2) hasAscended = true;
      else if (item >= 1) hasAttuned = true;
    } else if (item && typeof item === 'object' && !Array.isArray(item)) {
      const rec = item as Record<string, unknown>;
      const tierStr = String(
        rec.highestTier ?? rec.bestTier ?? rec.tier ?? rec.rank ?? ''
      ).toLowerCase();
      const tierNum = asNonNegInt(rec.tierLevel ?? rec.bestTierLevel ?? 0);

      hasRadiant =
        Boolean(rec.radiant) ||
        asNonNegInt(rec.radiantClears) > 0 ||
        tierStr === 'radiant' ||
        tierNum >= 3;
      hasAscended =
        hasRadiant ||
        Boolean(rec.ascended) ||
        asNonNegInt(rec.ascendedClears) > 0 ||
        tierStr === 'ascended' ||
        tierNum >= 2;
      hasAttuned =
        hasAscended ||
        Boolean(rec.attuned) ||
        asNonNegInt(rec.attunedClears) > 0 ||
        tierStr === 'attuned' ||
        tierNum >= 1;
    }

    if (hasRadiant) {
      radiant += 1;
      ascended += 1;
      attuned += 1;
      tiers.push(3);
    } else if (hasAscended) {
      ascended += 1;
      attuned += 1;
      tiers.push(2);
    } else if (hasAttuned) {
      attuned += 1;
      tiers.push(1);
    }
  }

  tiers.sort((a, b) => b - a);
  const statueTiers = new Array(TOTAL_HALL_OF_GODS_STATUES).fill(0);
  for (let i = 0; i < Math.min(tiers.length, TOTAL_HALL_OF_GODS_STATUES); i++) {
    statueTiers[i] = tiers[i];
  }

  return {
    attuned: Math.min(TOTAL_HALL_OF_GODS_STATUES, attuned),
    ascended: Math.min(TOTAL_HALL_OF_GODS_STATUES, ascended),
    radiant: Math.min(TOTAL_HALL_OF_GODS_STATUES, radiant),
    statueTiers,
  };
}

function readFriendBondingStats(): FriendBondingSnapshot {
  const empty: FriendBondingSnapshot = {
    giftedFriends: 0,
    maxBondCount: 0,
    totalGifts: 0,
  };
  const parsed = safeJsonParse(safeGetItem(FRIEND_BONDING_KEY));
  if (!parsed || typeof parsed !== 'object') return empty;

  let entries: unknown[] = [];
  if (Array.isArray(parsed)) {
    entries = parsed;
  } else {
    const root = parsed as Record<string, unknown>;
    const container =
      root.friends ?? root.bonds ?? root.npcs ?? root.records ?? root.entries ?? root;
    if (Array.isArray(container)) {
      entries = container;
    } else if (container && typeof container === 'object') {
      const skipKeys = new Set([
        'version',
        'v',
        'updatedAt',
        'lastGiftDate',
        'todayDate',
        'giftedToday',
        'dailyGiftedIds',
        'totalGifts',
      ]);
      for (const [k, v] of Object.entries(container as Record<string, unknown>)) {
        if (skipKeys.has(k)) continue;
        entries.push(v);
      }
    }
  }

  let giftedFriends = 0;
  let maxBondCount = 0;
  let totalGifts = 0;

  for (const item of entries) {
    if (typeof item === 'number' && Number.isFinite(item)) {
      if (item > 0) giftedFriends += 1;
      if (item >= 100) maxBondCount += 1;
      continue;
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const gifts =
      asNonNegInt(rec.giftsGiven) ||
      asNonNegInt(rec.giftCount) ||
      asNonNegInt(rec.totalGifts) ||
      asNonNegInt(rec.gifts);
    const pts =
      asNonNegInt(rec.points) ||
      asNonNegInt(rec.xp) ||
      asNonNegInt(rec.affection) ||
      asNonNegInt(rec.affinity) ||
      asNonNegInt(rec.bondPoints) ||
      asNonNegInt(rec.score);
    const hearts =
      asNonNegInt(rec.hearts) ||
      asNonNegInt(rec.heartLevel) ||
      asNonNegInt(rec.bondLevel);
    const lv = asNonNegInt(rec.level);
    const tierStr = String(rec.tier ?? rec.rank ?? rec.status ?? '').toLowerCase();

    totalGifts += gifts;
    const isGifted = gifts > 0 || pts > 0 || hearts > 0 || lv >= 2 || Boolean(rec.gifted);
    const isMax =
      Boolean(rec.maxBond) ||
      Boolean(rec.isMax) ||
      Boolean(rec.maxed) ||
      Boolean(rec.soulmate) ||
      hearts >= 5 ||
      lv >= 5 ||
      pts >= 100 ||
      /max|soulmate|bestie|pledged|full/.test(tierStr);

    if (isGifted || isMax) giftedFriends += 1;
    if (isMax) maxBondCount += 1;
  }

  return { giftedFriends, maxBondCount, totalGifts };
}

function readEndlessBestFloor(): number {
  const raw = safeGetItem(ENDLESS_BEST_FLOOR_KEY);
  if (!raw) return 0;
  const direct = asNonNegInt(raw);
  if (direct > 0) return direct;
  const parsed = safeJsonParse(raw) as Record<string, unknown> | null;
  if (parsed && typeof parsed === 'object') {
    return asNonNegInt(parsed.bestFloor ?? parsed.floor ?? parsed.best ?? 0);
  }
  return 0;
}

function readBossRushClears(): number {
  const raw = safeGetItem(BOSS_RUSH_CLEARS_KEY);
  if (raw) {
    const direct = asNonNegInt(raw);
    if (direct > 0 || raw.trim() === '0') return direct;
    const parsed = safeJsonParse(raw) as Record<string, unknown> | null;
    if (parsed && typeof parsed === 'object') {
      return asNonNegInt(parsed.clears ?? parsed.count ?? 0);
    }
  }
  const hollow = safeJsonParse(safeGetItem(HOLLOW_SAVE_KEY)) as Record<string, unknown> | null;
  if (hollow && typeof hollow === 'object') {
    return asNonNegInt(hollow.bossRushClears);
  }
  return 0;
}

function readTownLifeExtra(): TownLifeExtraSnapshot {
  let uniqueFish = 0;
  let uniqueGacha = 0;
  let farmHarvests = 0;
  let petBondLv = 1;

  const meta = safeJsonParse(safeGetItem(TOWN_META_KEY)) as Record<string, unknown> | null;
  if (meta && typeof meta === 'object') {
    if (meta.caughtFish && typeof meta.caughtFish === 'object') {
      uniqueFish = Object.values(meta.caughtFish as Record<string, unknown>).filter(
        (v) => asNonNegInt(v) > 0
      ).length;
    }
    if (meta.gachaOwned && typeof meta.gachaOwned === 'object') {
      uniqueGacha = Object.values(meta.gachaOwned as Record<string, unknown>).filter(
        (v) => asNonNegInt(v) > 0
      ).length;
    }
    farmHarvests = Math.max(farmHarvests, asNonNegInt(meta.farmHarvests));
  }

  const farm = safeJsonParse(safeGetItem(FARM_SAVE_KEY)) as Record<string, unknown> | null;
  if (farm && typeof farm === 'object') {
    farmHarvests = Math.max(farmHarvests, asNonNegInt(farm.totalHarvested));
  }

  const petBond = safeJsonParse(safeGetItem(PET_BOND_KEY)) as Record<string, unknown> | null;
  if (petBond && typeof petBond === 'object') {
    petBondLv = Math.max(1, asNonNegInt(petBond.level) || 1);
  }

  return { uniqueFish, uniqueGacha, farmHarvests, petBondLv };
}

function collectHonorCardSnapshot(): HonorCardSnapshot {
  let character: CharacterConfig;
  try {
    character = loadOrCreateCharacter();
  } catch {
    character = {
      nickname: '东东',
      mode: 'procedural',
      species: 'dongdong',
      hairStyle: 'short',
      hairColor: '#f59e0b',
      skinColor: '#fef3c7',
      outfitStyle: 'hoodie',
      outfitColor: 'native',
      pantsColor: 'native',
      accessory: 'none',
    };
  }

  let pet: PetConfig;
  try {
    pet = loadOrCreatePet();
  } catch {
    pet = {
      name: '小橘',
      species: 'cat',
      furColor: '#f97316',
      accentColor: '#fed7aa',
      outfit: 'scarf',
    };
  }

  const speciesMeta = SPECIES_OPTIONS.find((s) => s.id === character.species);
  const petMeta = PET_SPECIES_OPTIONS.find((p) => p.id === pet.species);
  const outfitMeta = getSpeciesOutfitMeta(character.species, character.outfitStyle);

  let equippedTitle: PassportTitleDef;
  try {
    equippedTitle = getEquippedTitle();
  } catch {
    equippedTitle = {
      id: 'newcomer',
      name: '绒谷初访者',
      emoji: '🌱',
      color: '#15803d',
      bg: '#dcfce7',
      unlockHint: '',
      isUnlocked: () => true,
    };
  }

  let honeyCoins = 0;
  try {
    honeyCoins = getTownHoneyCoins();
  } catch {
    honeyCoins = 0;
  }

  let achievementsUnlocked = 0;
  let achievementsTotal = 24;
  try {
    const summary = getAchievementSummary();
    achievementsUnlocked = summary.unlocked;
    achievementsTotal = summary.total;
  } catch {
    achievementsUnlocked = 0;
    achievementsTotal = 24;
  }

  let totalClears = 0;
  let fastestClearMs: number | null = null;
  let bestBindingCount = 0;
  let hasRadiantClear = false;
  const earnedBindingSet = new Set<DungeonBindingId>();

  try {
    const records = loadDungeonClearRecords();
    totalClears = records.length;
    for (const rec of records) {
      if (typeof rec.elapsedMs === 'number' && Number.isFinite(rec.elapsedMs) && rec.elapsedMs > 0) {
        if (fastestClearMs === null || rec.elapsedMs < fastestClearMs) {
          fastestClearMs = rec.elapsedMs;
        }
      }
      const bindings = Array.isArray(rec.bindings) ? rec.bindings : [];
      if (bindings.length > bestBindingCount) {
        bestBindingCount = bindings.length;
      }
      for (const b of bindings) {
        earnedBindingSet.add(b);
        if (b === 'radiant') hasRadiantClear = true;
      }
    }
  } catch {
    // Keep clean zero defaults
  }

  const earnedBindings = DUNGEON_BINDINGS.map((b) => b.id).filter((id) =>
    earnedBindingSet.has(id)
  );

  return {
    character,
    pet,
    petEmoji: petMeta?.emoji ?? '🐾',
    speciesLabel: speciesMeta?.label ?? '绒谷旅人',
    speciesEmoji: speciesMeta?.emoji ?? '🦊',
    outfitName: outfitMeta.name,
    equippedTitle,
    honeyCoins,
    achievementsUnlocked,
    achievementsTotal,
    totalClears,
    fastestClearMs,
    bestBindingCount,
    hasRadiantClear,
    earnedBindings,
    hallOfGods: readHallOfGodsStats(),
    friendBonding: readFriendBondingStats(),
    endlessBestFloor: readEndlessBestFloor(),
    bossRushClears: readBossRushClears(),
    townExtra: readTownLifeExtra(),
    generatedAt: new Date(),
  };
}

// ---------------------------------------------------------------------------
// Pure Integer-Pixel Drawing Primitives (ZERO shadowBlur!)
// ---------------------------------------------------------------------------

function fillPx(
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

function drawPixelFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  border: string,
  highlight: string,
  shadow: string
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // Outer 2px border
  fillPx(ctx, rx, ry, rw, rh, border);
  // Inner fill
  fillPx(ctx, rx + 2, ry + 2, rw - 4, rh - 4, fill);
  // 2px crisp bevel highlight (top & left)
  fillPx(ctx, rx + 2, ry + 2, rw - 4, 2, highlight);
  fillPx(ctx, rx + 2, ry + 2, 2, rh - 4, highlight);
  // 2px crisp bevel shadow (bottom & right)
  fillPx(ctx, rx + 2, ry + rh - 4, rw - 4, 2, shadow);
  fillPx(ctx, rx + rw - 4, ry + 2, 2, rh - 4, shadow);
}

function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  font: string,
  align: CanvasTextAlign = 'left',
  shadowColor = '#090612'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = shadowColor;
  ctx.fillText(text, rx + 2, ry + 2);
  ctx.fillStyle = color;
  ctx.fillText(text, rx, ry);
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string {
  ctx.font = font;
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function drawPixelProgressBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fillHex: string,
  highlightHex: string,
  trackHex = '#110d20'
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const clamped = Math.max(0, Math.min(1, ratio));

  fillPx(ctx, rx, ry, rw, rh, '#090612');
  fillPx(ctx, rx + 2, ry + 2, rw - 4, rh - 4, trackHex);

  const innerW = rw - 4;
  const fillW = Math.round(innerW * clamped);
  if (fillW > 0) {
    fillPx(ctx, rx + 2, ry + 2, fillW, rh - 4, fillHex);
    fillPx(ctx, rx + 2, ry + 2, fillW, 2, highlightHex);
  }

  // Subtle vertical pixel tick notches every 25%
  for (let i = 1; i <= 3; i++) {
    const tx = rx + 2 + Math.round((innerW * i) / 4);
    fillPx(ctx, tx, ry + 2, 2, rh - 4, 'rgba(9, 6, 18, 0.35)');
  }
}

function drawCornerFiligree(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  fillPx(ctx, x - 6, y - 6, 12, 12, '#090612');
  fillPx(ctx, x - 4, y - 4, 8, 8, '#d97706');
  fillPx(ctx, x - 4, y - 4, 6, 2, '#fef08a');
  fillPx(ctx, x - 4, y - 4, 2, 6, '#fef08a');
  fillPx(ctx, x - 2, y - 2, 4, 4, '#fde047');
}

function drawStarGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: 1 | 2 | 3,
  color: string
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (size === 1) {
    fillPx(ctx, rx, ry, 2, 2, color);
    return;
  }
  if (size === 2) {
    fillPx(ctx, rx, ry - 2, 2, 6, color);
    fillPx(ctx, rx - 2, ry, 6, 2, color);
    fillPx(ctx, rx, ry, 2, 2, '#ffffff');
    return;
  }
  fillPx(ctx, rx, ry - 4, 2, 10, color);
  fillPx(ctx, rx - 4, ry, 10, 2, color);
  fillPx(ctx, rx - 2, ry - 2, 6, 6, '#fef9c3');
  fillPx(ctx, rx, ry, 2, 2, '#ffffff');
}

function computeHonorRank(snap: HonorCardSnapshot): { code: string; label: string; color: string } {
  const score =
    snap.achievementsUnlocked * 4 +
    snap.totalClears * 6 +
    snap.bestBindingCount * 10 +
    snap.hallOfGods.attuned * 2 +
    snap.hallOfGods.ascended * 3 +
    snap.hallOfGods.radiant * 6 +
    snap.friendBonding.maxBondCount * 8 +
    Math.min(50, snap.endlessBestFloor * 2) +
    snap.bossRushClears * 12;

  if (score >= 220 || snap.hallOfGods.radiant >= 12 || snap.hasRadiantClear) {
    return { code: 'S+', label: '辐辉星穹传奇', color: '#fde047' };
  }
  if (score >= 130) {
    return { code: 'S', label: '深渊荣耀大师', color: '#fbbf24' };
  }
  if (score >= 70) {
    return { code: 'A', label: '绒谷精锐游侠', color: '#38bdf8' };
  }
  if (score >= 30) {
    return { code: 'B', label: '小镇星光旅人', color: '#34d399' };
  }
  return { code: 'C', label: '小屋初行冒险家', color: '#e2e8f0' };
}

function formatTimestamp(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

function formatDateFileStamp(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// ---------------------------------------------------------------------------
// Main Card Composition (960×540 Pure Integer Pixel Art)
// ---------------------------------------------------------------------------

function drawBackgroundTwilight(ctx: CanvasRenderingContext2D) {
  // Crisp horizontal stepped twilight sky bands (zero smooth blur)
  const bands: Array<[number, number, string]> = [
    [0, 96, '#100c20'],
    [96, 110, '#16112c'],
    [206, 120, '#1d1639'],
    [326, 110, '#231b45'],
    [436, 104, '#181231'],
  ];
  for (const [y, h, col] of bands) {
    fillPx(ctx, 0, y, CARD_W, h, col);
  }

  // Deterministic Bayer-like pixel dither transitions between sky bands
  const transitions: Array<[number, string]> = [
    [94, '#16112c'],
    [204, '#1d1639'],
    [324, '#231b45'],
    [434, '#181231'],
  ];
  for (const [ty, nextCol] of transitions) {
    for (let x = 0; x < CARD_W; x += 4) {
      if ((x / 4) % 2 === 0) {
        fillPx(ctx, x, ty, 2, 2, nextCol);
      }
      if (hash2d(x, ty) > 0.55) {
        fillPx(ctx, x + 2, ty - 2, 2, 2, nextCol);
      }
    }
  }

  // Subtle pixel constellation starfield across twilight backdrop
  const starPalette = ['#fef08a', '#bae6fd', '#f5d0fe', '#e2e8f0', '#fde68a'];
  for (let i = 0; i < 68; i++) {
    const sx = 28 + Math.floor(hash2d(i * 13 + 5, 7) * (CARD_W - 56));
    const sy = 26 + Math.floor(hash2d(i * 29 + 11, 19) * (CARD_H - 52));
    const col = starPalette[i % starPalette.length];
    const sz: 1 | 2 | 3 = i % 15 === 0 ? 3 : i % 5 === 0 ? 2 : 1;
    // Snap to 2px grid
    drawStarGlint(ctx, sx - (sx % 2), sy - (sy % 2), sz, col);
  }

  // Distant twilight pixel mountain ridges along the bottom frame
  for (let x = 24; x < CARD_W - 24; x += 8) {
    const wave =
      Math.floor(Math.sin(x * 0.015) * 14 + Math.cos(x * 0.037) * 8) + 26;
    fillPx(ctx, x, CARD_H - 22 - wave, 8, wave, '#130e26');
  }
}

function drawGoldenDoubleBorder(ctx: CanvasRenderingContext2D) {
  // 1. Outer obsidian outline
  fillPx(ctx, 8, 8, CARD_W - 16, 4, '#090612');
  fillPx(ctx, 8, CARD_H - 12, CARD_W - 16, 4, '#090612');
  fillPx(ctx, 8, 8, 4, CARD_H - 16, '#090612');
  fillPx(ctx, CARD_W - 12, 8, 4, CARD_H - 16, '#090612');

  // 2. Primary golden brass outer border (4px thick with crisp bevel)
  fillPx(ctx, 12, 12, CARD_W - 24, 4, '#f59e0b');
  fillPx(ctx, 12, 12, CARD_W - 24, 2, '#fef08a');
  fillPx(ctx, 12, CARD_H - 16, CARD_W - 24, 4, '#b45309');
  fillPx(ctx, 12, 12, 4, CARD_H - 24, '#f59e0b');
  fillPx(ctx, 12, 12, 2, CARD_H - 24, '#fef08a');
  fillPx(ctx, CARD_W - 16, 12, 4, CARD_H - 24, '#b45309');

  // 3. Dark twilight moat (4px)
  fillPx(ctx, 16, 16, CARD_W - 32, 4, '#1b1332');
  fillPx(ctx, 16, CARD_H - 20, CARD_W - 32, 4, '#1b1332');
  fillPx(ctx, 16, 16, 4, CARD_H - 32, '#1b1332');
  fillPx(ctx, CARD_W - 20, 16, 4, CARD_H - 32, '#1b1332');

  // 4. Inner fine golden pixel rule (2px)
  fillPx(ctx, 20, 20, CARD_W - 40, 2, '#fbbf24');
  fillPx(ctx, 20, CARD_H - 22, CARD_W - 40, 2, '#d97706');
  fillPx(ctx, 20, 20, 2, CARD_H - 40, '#fbbf24');
  fillPx(ctx, CARD_W - 22, 20, 2, CARD_H - 40, '#d97706');

  // 5. Four corner brass filigree rivets
  drawCornerFiligree(ctx, 16, 16);
  drawCornerFiligree(ctx, CARD_W - 16, 16);
  drawCornerFiligree(ctx, 16, CARD_H - 16);
  drawCornerFiligree(ctx, CARD_W - 16, CARD_H - 16);
}

function drawHeaderBanner(ctx: CanvasRenderingContext2D, snap: HonorCardSnapshot) {
  const rank = computeHonorRank(snap);

  // Header panel fill
  fillPx(ctx, 24, 24, CARD_W - 48, 62, '#17112e');
  // Subtle starry sparkle dots inside header
  drawStarGlint(ctx, 38, 38, 2, '#fde047');
  drawStarGlint(ctx, 476, 36, 1, '#bae6fd');
  drawStarGlint(ctx, 520, 68, 2, '#f5d0fe');
  drawStarGlint(ctx, 646, 34, 1, '#fef08a');

  // Bottom golden separator bar with pixel diamonds
  fillPx(ctx, 24, 84, CARD_W - 48, 2, '#b45309');
  fillPx(ctx, 24, 86, CARD_W - 48, 2, '#fde047');
  fillPx(ctx, 24, 88, CARD_W - 48, 2, '#090612');

  // Pixel emblem crest (left of title)
  drawPixelFrame(ctx, 36, 34, 42, 42, '#2d1b4e', '#090612', '#fef08a', '#92400e');
  fillPx(ctx, 40, 38, 34, 34, '#3b1f0e');
  fillPx(ctx, 42, 40, 30, 30, '#5c2d12');
  // Mini pixel house/crown motif inside emblem
  fillPx(ctx, 55, 44, 4, 2, '#fef08a');
  fillPx(ctx, 51, 46, 12, 2, '#f59e0b');
  fillPx(ctx, 47, 48, 20, 4, '#ea580c');
  fillPx(ctx, 49, 52, 16, 12, '#fde68a');
  fillPx(ctx, 55, 56, 4, 8, '#78350f');
  fillPx(ctx, 51, 54, 2, 2, '#38bdf8');
  fillPx(ctx, 61, 54, 2, 2, '#38bdf8');

  // Main Title
  drawPixelText(
    ctx,
    '《东东的小屋》深渊与小镇荣耀名片',
    90,
    34,
    '#fef3c7',
    '900 22px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", monospace'
  );
  drawPixelText(
    ctx,
    "DONGDONG'S CABIN · RETRO PIXEL HONOR CARD",
    92,
    62,
    '#d8b4fe',
    '700 11px "Consolas", "Courier New", monospace'
  );

  // Right-side Explorer Honor Rank Badge
  drawPixelFrame(ctx, 706, 33, 218, 44, '#241840', '#090612', '#fde047', '#92400e');
  // Rank letter square
  drawPixelFrame(ctx, 714, 39, 36, 32, '#3b1b0c', '#090612', '#fef08a', '#78350f');
  drawPixelText(
    ctx,
    rank.code,
    732,
    45,
    rank.color,
    '900 18px "Consolas", "Microsoft YaHei", monospace',
    'center'
  );
  drawPixelText(
    ctx,
    rank.label,
    758,
    40,
    '#fef3c7',
    '900 13px "Microsoft YaHei", "PingFang SC", monospace'
  );
  drawPixelText(
    ctx,
    `成就 ${snap.achievementsUnlocked}/${snap.achievementsTotal} · 🍯 ${snap.honeyCoins}`,
    758,
    58,
    '#fcd34d',
    '700 11px "Consolas", "Microsoft YaHei", monospace'
  );
}

function drawAvatarIdentityPanel(ctx: CanvasRenderingContext2D, snap: HonorCardSnapshot) {
  const px = 34;
  const py = 98;
  const pw = 258;
  const ph = 338;

  // Main left card frame
  drawPixelFrame(ctx, px, py, pw, ph, '#1c1533', '#090612', '#d97706', '#0e0a1a');
  fillPx(ctx, px + 6, py + 6, pw - 12, 4, '#2d224f');

  // Avatar Stage Box (integer 2x crisp rendering of character + pet!)
  const sx = px + 14;
  const sy = py + 14;
  const sw = pw - 28; // 230
  const sh = 158;

  drawPixelFrame(ctx, sx, sy, sw, sh, '#120e24', '#090612', '#fbbf24', '#451a03');

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx + 4, sy + 4, sw - 8, sh - 8);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;

  // Starry twilight window inside stage
  fillPx(ctx, sx + 4, sy + 4, sw - 8, 108, '#171232');
  fillPx(ctx, sx + 4, sy + 64, sw - 8, 48, '#231b46');
  // Pixel crescent moon in stage top-right
  fillPx(ctx, sx + sw - 36, sy + 16, 12, 12, '#fef08a');
  fillPx(ctx, sx + sw - 32, sy + 14, 10, 10, '#171232');
  // Stage mini stars
  drawStarGlint(ctx, sx + 22, sy + 20, 2, '#fef08a');
  drawStarGlint(ctx, sx + 74, sy + 16, 1, '#bae6fd');
  drawStarGlint(ctx, sx + 140, sy + 26, 2, '#f5d0fe');
  drawStarGlint(ctx, sx + 44, sy + 46, 1, '#ffffff');
  drawStarGlint(ctx, sx + 172, sy + 48, 1, '#fde68a');

  // Warm cabin wooden floorboards at bottom of stage
  const floorY = sy + 112;
  fillPx(ctx, sx + 4, floorY, sw - 8, 4, '#92400e');
  fillPx(ctx, sx + 4, floorY + 4, sw - 8, 38, '#5c2d12');
  for (let fy = floorY + 12; fy < sy + sh - 4; fy += 10) {
    fillPx(ctx, sx + 4, fy, sw - 8, 2, '#3d1c0a');
  }
  for (let fx = sx + 28; fx < sx + sw - 8; fx += 38) {
    fillPx(ctx, fx, floorY + 4, 2, 38, '#3d1c0a');
  }

  // Cozy pixel rug under character
  fillPx(ctx, sx + 30, floorY + 14, sw - 60, 18, '#7c2d12');
  fillPx(ctx, sx + 34, floorY + 16, sw - 68, 14, '#b45309');
  fillPx(ctx, sx + 38, floorY + 18, sw - 76, 10, '#d97706');

  // Render live player sprite at exact 2x integer scale via drawWorldCharacter
  ctx.save();
  ctx.translate(Math.round(sx + 84), Math.round(floorY + 24));
  ctx.scale(2, 2);
  ctx.imageSmoothingEnabled = false;
  try {
    drawWorldCharacter(ctx, 0, 0, snap.character, 'right', false, 0, false);
  } catch {
    // Fallback minimal pixel silhouette if sprite draw ever errors
    fillPx(ctx, -8, -28, 16, 28, '#f59e0b');
  }
  ctx.restore();

  // Render companion pet at exact 2x integer scale via drawWorldPet
  ctx.save();
  ctx.translate(Math.round(sx + 168), Math.round(floorY + 26));
  ctx.scale(2, 2);
  ctx.imageSmoothingEnabled = false;
  try {
    drawWorldPet(ctx, 0, 0, snap.pet, 'left', 'idle', 0);
  } catch {
    fillPx(ctx, -6, -14, 12, 14, '#fde047');
  }
  ctx.restore();

  ctx.restore();

  // Player Name
  const nameFont = '900 20px "Microsoft YaHei", "PingFang SC", monospace';
  const displayName = truncateText(ctx, snap.character.nickname || '东东', pw - 32, nameFont);
  drawPixelText(ctx, displayName, px + pw / 2, py + 182, '#fef3c7', nameFont, 'center');

  // Species & Outfit line
  const subFont = '700 11px "Microsoft YaHei", "PingFang SC", monospace';
  const subText = truncateText(
    ctx,
    `${snap.speciesEmoji} ${snap.speciesLabel}`,
    pw - 28,
    subFont
  );
  drawPixelText(ctx, subText, px + pw / 2, py + 208, '#cbd5e1', subFont, 'center');

  // Equipped Title Pill
  const pillX = px + 16;
  const pillY = py + 230;
  const pillW = pw - 32;
  const pillH = 30;
  drawPixelFrame(ctx, pillX, pillY, pillW, pillH, '#312154', '#090612', '#fde047', '#6b21a8');
  const titleFont = '900 13px "Microsoft YaHei", "PingFang SC", monospace';
  const titleLabel = truncateText(
    ctx,
    `${snap.equippedTitle.emoji} ${snap.equippedTitle.name}`,
    pillW - 14,
    titleFont
  );
  drawPixelText(ctx, titleLabel, px + pw / 2, pillY + 8, '#fef08a', titleFont, 'center');

  // Outfit info row
  const outfitFont = '700 11px "Microsoft YaHei", "PingFang SC", monospace';
  const outfitText = truncateText(ctx, `✨ 穿搭：${snap.outfitName}`, pw - 32, outfitFont);
  drawPixelText(ctx, outfitText, px + 18, py + 272, '#e9d5ff', outfitFont);

  // Companion Pet Box
  const petBoxX = px + 14;
  const petBoxY = py + 292;
  const petBoxW = pw - 28;
  const petBoxH = 32;
  drawPixelFrame(ctx, petBoxX, petBoxY, petBoxW, petBoxH, '#251a42', '#090612', '#64748b', '#0f0a1c');
  const petFont = '700 12px "Microsoft YaHei", "PingFang SC", monospace';
  const petLabel = truncateText(
    ctx,
    `${snap.petEmoji} 伙伴：${snap.pet.name}  Lv.${snap.townExtra.petBondLv}`,
    petBoxW - 16,
    petFont
  );
  drawPixelText(ctx, petLabel, petBoxX + 10, petBoxY + 9, '#fde68a', petFont);
}

function drawStatCardShell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  accentHex: string,
  badgeText?: string
) {
  drawPixelFrame(ctx, x, y, w, h, '#1c1533', '#090612', accentHex, '#0d0919');
  // Header strip inside card
  fillPx(ctx, x + 4, y + 4, w - 8, 28, '#261c45');
  fillPx(ctx, x + 4, y + 32, w - 8, 2, accentHex);
  fillPx(ctx, x + 4, y + 34, w - 8, 2, '#090612');

  drawPixelText(
    ctx,
    title,
    x + 12,
    y + 10,
    '#fef3c7',
    '900 14px "Microsoft YaHei", "PingFang SC", monospace'
  );

  if (badgeText) {
    drawPixelText(
      ctx,
      badgeText,
      x + w - 12,
      y + 11,
      accentHex,
      '900 12px "Consolas", "Microsoft YaHei", monospace',
      'right'
    );
  }
}

function drawStatCardsGrid(ctx: CanvasRenderingContext2D, snap: HonorCardSnapshot) {
  const cardW = 304;
  const cardH = 162;
  const col1X = 306;
  const col2X = 622;
  const row1Y = 98;
  const row2Y = 274;

  const labelFont = '700 12px "Microsoft YaHei", "PingFang SC", monospace';
  const valFont = '900 14px "Consolas", "Microsoft YaHei", monospace';
  const subFont = '700 11px "Microsoft YaHei", "PingFang SC", monospace';

  // ==================== Card 1: 🏡 小镇生活 ====================
  drawStatCardShell(
    ctx,
    col1X,
    row1Y,
    cardW,
    cardH,
    '🏡 小镇生活',
    '#34d399',
    `🍯 ${snap.honeyCoins.toLocaleString()}`
  );

  // Honey coins & achievements rows
  drawPixelText(ctx, '全站成就点亮', col1X + 14, row1Y + 46, '#cbd5e1', labelFont);
  drawPixelText(
    ctx,
    `${snap.achievementsUnlocked} / ${snap.achievementsTotal}`,
    col1X + cardW - 14,
    row1Y + 44,
    '#6ee7b7',
    valFont,
    'right'
  );
  drawPixelProgressBar(
    ctx,
    col1X + 14,
    row1Y + 66,
    cardW - 28,
    14,
    snap.achievementsTotal > 0 ? snap.achievementsUnlocked / snap.achievementsTotal : 0,
    '#10b981',
    '#6ee7b7'
  );

  // 3 mini pastoral pills
  const miniW = 86;
  const miniGap = 9;
  const miniY = row1Y + 94;
  const pastoralItems = [
    { label: '🎣 鱼类图鉴', value: `${snap.townExtra.uniqueFish} 种`, col: '#38bdf8' },
    { label: '🎁 扭蛋公仔', value: `${snap.townExtra.uniqueGacha} 款`, col: '#f472b6' },
    { label: '🌾 农场丰收', value: `${snap.townExtra.farmHarvests} 次`, col: '#fbbf24' },
  ];
  pastoralItems.forEach((item, idx) => {
    const mx = col1X + 14 + idx * (miniW + miniGap);
    drawPixelFrame(ctx, mx, miniY, miniW, 54, '#140f26', '#090612', '#3f3466', '#0a0714');
    drawPixelText(ctx, item.label, mx + miniW / 2, miniY + 8, '#cbd5e1', '700 10px "Microsoft YaHei", monospace', 'center');
    drawPixelText(ctx, item.value, mx + miniW / 2, miniY + 28, item.col, '900 13px "Consolas", "Microsoft YaHei", monospace', 'center');
  });

  // ==================== Card 2: ⚔️ 地牢通关 & 束缚印记 ====================
  drawStatCardShell(
    ctx,
    col2X,
    row1Y,
    cardW,
    cardH,
    '⚔️ 地牢通关 & 束缚',
    '#a78bfa',
    `通关 ${snap.totalClears} 次`
  );

  drawPixelText(ctx, '⚡ 最速通关纪录', col2X + 14, row1Y + 46, '#cbd5e1', labelFont);
  drawPixelText(
    ctx,
    snap.fastestClearMs !== null ? formatRunDuration(snap.fastestClearMs) : '暂无纪录',
    col2X + cardW - 14,
    row1Y + 44,
    '#fde047',
    valFont,
    'right'
  );

  drawPixelText(ctx, '⛓️ 单局最高束缚数', col2X + 14, row1Y + 72, '#cbd5e1', labelFont);
  drawPixelText(
    ctx,
    `${snap.bestBindingCount} / 5 锁${snap.hasRadiantClear ? ' · 💀辐辉' : ''}`,
    col2X + cardW - 14,
    row1Y + 70,
    snap.hasRadiantClear ? '#fde047' : '#c4b5fd',
    valFont,
    'right'
  );

  drawPixelText(ctx, '已征服独特印记', col2X + 14, row1Y + 100, '#cbd5e1', subFont);
  drawPixelText(
    ctx,
    `${snap.earnedBindings.length} / ${DUNGEON_BINDINGS.length}`,
    col2X + cardW - 14,
    row1Y + 99,
    '#f59e0b',
    '900 12px "Consolas", monospace',
    'right'
  );
  drawPixelProgressBar(
    ctx,
    col2X + 14,
    row1Y + 118,
    cardW - 28,
    14,
    snap.earnedBindings.length / DUNGEON_BINDINGS.length,
    '#8b5cf6',
    '#ddd6fe'
  );

  drawPixelText(
    ctx,
    snap.totalClears > 0
      ? '✨ 深渊通行证已认证 · 荣耀刻于圣碑'
      : '💡 踏入空洞地牢击败首领即可镌刻战绩',
    col2X + 14,
    row1Y + 138,
    '#94a3b8',
    '700 10px "Microsoft YaHei", monospace'
  );

  // ==================== Card 3: 🏛️ 众神殿堂 · 24 雕像进度 ====================
  drawStatCardShell(
    ctx,
    col1X,
    row2Y,
    cardW,
    cardH,
    '🏛️ 众神殿堂 · 24 雕像',
    '#fde047',
    `辐辉 ${snap.hallOfGods.radiant}/24`
  );

  const godRows = [
    {
      label: '🥉 调谐 Attuned',
      count: snap.hallOfGods.attuned,
      bar: '#d97706',
      hi: '#fcd34d',
      textCol: '#fcd34d',
    },
    {
      label: '🥈 升华 Ascended',
      count: snap.hallOfGods.ascended,
      bar: '#94a3b8',
      hi: '#f1f5f9',
      textCol: '#e2e8f0',
    },
    {
      label: '👑 辐辉 Radiant',
      count: snap.hallOfGods.radiant,
      bar: '#eab308',
      hi: '#fef9c3',
      textCol: '#fde047',
    },
  ];

  godRows.forEach((row, idx) => {
    const ry = row2Y + 44 + idx * 24;
    drawPixelText(ctx, row.label, col1X + 14, ry + 1, row.textCol, '700 11px "Microsoft YaHei", monospace');
    drawPixelProgressBar(
      ctx,
      col1X + 132,
      ry + 1,
      112,
      12,
      row.count / TOTAL_HALL_OF_GODS_STATUES,
      row.bar,
      row.hi
    );
    drawPixelText(
      ctx,
      `${row.count}/24`,
      col1X + cardW - 14,
      ry,
      row.textCol,
      '900 12px "Consolas", monospace',
      'right'
    );
  });

  // 24-Statue Mini Pixel Gem Matrix (2 rows × 12 gems)
  const gemStartX = col1X + 14;
  const gemStartY = row2Y + 118;
  const gemW = 20;
  const gemH = 14;
  const gemGapX = 3;
  const gemGapY = 4;

  for (let i = 0; i < TOTAL_HALL_OF_GODS_STATUES; i++) {
    const col = i % 12;
    const row = Math.floor(i / 12);
    const gx = gemStartX + col * (gemW + gemGapX);
    const gy = gemStartY + row * (gemH + gemGapY);
    const tier = snap.hallOfGods.statueTiers[i] ?? 0;

    if (tier === 3) {
      drawPixelFrame(ctx, gx, gy, gemW, gemH, '#eab308', '#090612', '#fef9c3', '#92400e');
      fillPx(ctx, gx + 8, gy + 5, 4, 4, '#ffffff');
    } else if (tier === 2) {
      drawPixelFrame(ctx, gx, gy, gemW, gemH, '#94a3b8', '#090612', '#f8fafc', '#475569');
      fillPx(ctx, gx + 8, gy + 5, 4, 4, '#e2e8f0');
    } else if (tier === 1) {
      drawPixelFrame(ctx, gx, gy, gemW, gemH, '#b45309', '#090612', '#fcd34d', '#78350f');
    } else {
      drawPixelFrame(ctx, gx, gy, gemW, gemH, '#140f24', '#090612', '#2d244a', '#0a0714');
    }
  }

  // ==================== Card 4: 💞 亲友羁绊 & 无尽战绩 ====================
  drawStatCardShell(
    ctx,
    col2X,
    row2Y,
    cardW,
    cardH,
    '💞 亲友羁绊 & 无尽试炼',
    '#f472b6',
    snap.friendBonding.maxBondCount > 0
      ? `挚友 ×${snap.friendBonding.maxBondCount}`
      : '羁绊旅途'
  );

  const bondRows: Array<{ label: string; value: string; color: string }> = [
    {
      label: '🎁 已赠礼结缘亲友',
      value: `${snap.friendBonding.giftedFriends} 位`,
      color: '#f9a8d4',
    },
    {
      label: '💖 满级羁绊挚友',
      value: `${snap.friendBonding.maxBondCount} 位`,
      color: '#fde047',
    },
    {
      label: '🗼 无尽试炼塔最高',
      value: snap.endlessBestFloor > 0 ? `第 ${snap.endlessBestFloor} 层` : '暂未登塔',
      color: '#38bdf8',
    },
    {
      label: '👑 Boss 车轮战通关',
      value: `${snap.bossRushClears} 次`,
      color: '#c084fc',
    },
  ];

  bondRows.forEach((row, idx) => {
    const ry = row2Y + 46 + idx * 27;
    if (idx % 2 === 1) {
      fillPx(ctx, col2X + 10, ry - 4, cardW - 20, 22, 'rgba(13, 9, 25, 0.45)');
    }
    drawPixelText(ctx, row.label, col2X + 14, ry, '#e2e8f0', labelFont);
    drawPixelText(ctx, row.value, col2X + cardW - 14, ry - 1, row.color, valFont, 'right');
  });
}

function drawBindingSealsFooter(ctx: CanvasRenderingContext2D, snap: HonorCardSnapshot) {
  const fx = 34;
  const fy = 448;
  const fw = 892;
  const fh = 60;

  drawPixelFrame(ctx, fx, fy, fw, fh, '#140f24', '#090612', '#d97706', '#090612');

  // Left section title
  drawPixelText(
    ctx,
    '⛓️ 深渊束缚',
    fx + 14,
    fy + 12,
    '#fde68a',
    '900 13px "Microsoft YaHei", "PingFang SC", monospace'
  );
  drawPixelText(
    ctx,
    `已点亮 ${snap.earnedBindings.length}/6 印记`,
    fx + 14,
    fy + 33,
    '#a78bfa',
    '700 11px "Microsoft YaHei", monospace'
  );

  // Vertical pixel divider
  fillPx(ctx, fx + 114, fy + 10, 2, fh - 20, '#3b2e5e');

  // 6 Godhome Binding Seal Slots
  const earnedSet = new Set<DungeonBindingId>(snap.earnedBindings);
  const sealStartX = fx + 126;
  const sealY = fy + 13;
  const sealW = 96;
  const sealH = 34;
  const sealGap = 8;

  DUNGEON_BINDINGS.forEach((binding, idx) => {
    const sx = sealStartX + idx * (sealW + sealGap);
    const unlocked = earnedSet.has(binding.id);

    if (unlocked) {
      drawPixelFrame(ctx, sx, sealY, sealW, sealH, '#2c1e4a', '#090612', binding.accentHex, '#451a03');
      // Corner golden sparkle pixel
      fillPx(ctx, sx + sealW - 8, sealY + 4, 4, 4, '#fef08a');
      drawPixelText(
        ctx,
        `${binding.emoji} ${binding.name.slice(0, 2)}`,
        sx + sealW / 2,
        sealY + 9,
        '#fef9c3',
        '900 13px "Microsoft YaHei", "PingFang SC", monospace',
        'center'
      );
    } else {
      drawPixelFrame(ctx, sx, sealY, sealW, sealH, '#1a152b', '#090612', '#3b3358', '#0d0919');
      drawPixelText(
        ctx,
        `${binding.emoji} ${binding.name.slice(0, 2)}`,
        sx + sealW / 2,
        sealY + 9,
        '#645b82',
        '700 12px "Microsoft YaHei", "PingFang SC", monospace',
        'center'
      );
    }
  });

  // Right watermark & timestamp
  fillPx(ctx, fx + 754, fy + 10, 2, fh - 20, '#3b2e5e');
  drawPixelText(
    ctx,
    'DONGDONG.CABIN',
    fx + fw - 14,
    fy + 13,
    '#fbbf24',
    '900 11px "Consolas", "Courier New", monospace',
    'right'
  );
  drawPixelText(
    ctx,
    formatTimestamp(snap.generatedAt),
    fx + fw - 14,
    fy + 33,
    '#94a3b8',
    '700 11px "Consolas", "Courier New", monospace',
    'right'
  );
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Generates a crisp `960×540` integer-pixel retro RPG Honor Card PNG as a
 * `data:image/png;base64,...` URL from live localStorage game progress.
 */
export function renderHonorCardDataUrl(): string {
  if (typeof document === 'undefined') return '';

  const snap = collectHonorCardSnapshot();
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Strictly crisp integer pixel mode (ZERO shadowBlur)
  ctx.imageSmoothingEnabled = false;

  drawBackgroundTwilight(ctx);
  drawGoldenDoubleBorder(ctx);
  drawHeaderBanner(ctx, snap);
  drawAvatarIdentityPanel(ctx, snap);
  drawStatCardsGrid(ctx, snap);
  drawBindingSealsFooter(ctx, snap);

  return canvas.toDataURL('image/png');
}

/**
 * Renders the latest `960×540` pixel Honor Card PNG and triggers a clean
 * browser download.
 */
export function downloadHonorCardPng(): void {
  if (typeof document === 'undefined') return;
  const dataUrl = renderHonorCardDataUrl();
  if (!dataUrl) return;

  const filename = `dongdong-honor-card-${formatDateFileStamp(new Date())}.png`;
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
