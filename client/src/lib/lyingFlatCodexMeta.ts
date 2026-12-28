/**
 * Codex telemetry, turret/economy upgrade efficiency calculators, and persistent
 * per-map mastery tracking for 《躺平发育：福瑞猛鬼宿舍》.
 *
 * Pure TypeScript module — zero DOM dependencies, safe in both Browser and Node.
 */

import {
  BED_LEVELS,
  CONSOLE_LEVELS,
  DOOR_LEVELS,
  SPECIAL_BUILDINGS,
  TURRET_LEVELS,
  getBedSpec,
  getConsoleSpec,
  getDoorSpec,
  getNextBedSpec,
  getNextConsoleSpec,
  getNextDoorSpec,
  getNextTurretSpec,
  getSpecialUpgradeCost,
  getTurretSpec,
  type LyingFlatMode,
  type SpecialBuildingKind,
} from './lyingFlatTypes';
import { DORM_MAPS, type DormMapId } from './lyingFlatMap';

// ---------------------------------------------------------------------------
// 1. Efficiency & Upgrade Delta Types
// ---------------------------------------------------------------------------

export type LyingFlatEfficiencyBadge = '超高性价比' | '均衡成长' | '高阶质变';

export interface LyingFlatUpgradeDelta {
  nextLevel: number;
  goldCost: number;
  energyCost: number;
  currentStatLabel: string;
  nextStatLabel: string;
  deltaLabel: string;
  dpsPer100Gold: number | null;
  efficiencyBadge: LyingFlatEfficiencyBadge;
}

export interface TurretEfficiencyResult {
  dps: number;
  dpsPer100Gold: number;
  badge: LyingFlatEfficiencyBadge;
}

export interface TurretCodexEfficiencyRow {
  readonly level: number;
  readonly name: string;
  readonly damage: number;
  readonly fireCooldownMs: number;
  readonly rangeTiles: number;
  readonly costGold: number;
  readonly costPower: number;
  readonly dps: number;
  readonly dpsPer100Gold: number;
  readonly badge: LyingFlatEfficiencyBadge;
}

// ---------------------------------------------------------------------------
// 2. Numeric & Formatting Helpers
// ---------------------------------------------------------------------------

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

function formatCompactNum(value: number): string {
  const rounded = round1(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function isSpecialBuildingKind(kind: string): kind is SpecialBuildingKind {
  return Object.prototype.hasOwnProperty.call(SPECIAL_BUILDINGS, kind);
}

function normalizeBuildingKind(rawKind: string): string {
  const trimmed = rawKind.trim();
  const lower = trimmed.toLowerCase();
  if (lower === 'bed') return 'bed';
  if (lower === 'door') return 'door';
  if (lower === 'turret') return 'turret';
  if (lower === 'console' || lower === 'generator') return 'console';
  if (isSpecialBuildingKind(trimmed)) return trimmed;
  // Fallback case-insensitive match for SpecialBuildingKind keys
  for (const key of Object.keys(SPECIAL_BUILDINGS)) {
    if (key.toLowerCase() === lower) return key;
  }
  return trimmed;
}

// ---------------------------------------------------------------------------
// 3. Turret & Economy Efficiency Telemetry
// ---------------------------------------------------------------------------

/**
 * Computes turret DPS, DPS per 100 Gold, and qualitative tier badge.
 * Energy cost (Power) is weighted into the efficiency tier so gold-only early
 * turrets register as 超高性价比, mid hybrid tiers as 均衡成长, and power-gated
 * or high-DPS late tiers as 高阶质变.
 */
export function computeTurretEfficiency(
  damage: number,
  attackIntervalSec: number,
  goldCost: number,
  energyCost = 0
): TurretEfficiencyResult {
  const safeDamage = Number.isFinite(damage) && damage > 0 ? damage : 0;
  const safeInterval =
    Number.isFinite(attackIntervalSec) && attackIntervalSec > 0 ? attackIntervalSec : 0;
  const safeGold = Number.isFinite(goldCost) && goldCost > 0 ? goldCost : 0;
  const safeEnergy = Number.isFinite(energyCost) && energyCost > 0 ? energyCost : 0;

  const rawDps = safeInterval > 0 ? safeDamage / safeInterval : 0;
  const dps = round1(rawDps);
  const dpsPer100Gold = safeGold > 0 ? round1((rawDps / safeGold) * 100) : 0;

  // Mid-game economy equivalence: 1 Power ~= 12 Gold when scoring cost efficiency.
  const effectiveGold = safeGold + safeEnergy * 12;
  const effectiveDpsPer100 = effectiveGold > 0 ? (rawDps / effectiveGold) * 100 : 0;

  let badge: LyingFlatEfficiencyBadge;
  if (safeEnergy >= 32 || rawDps >= 500) {
    badge = '高阶质变';
  } else if (effectiveDpsPer100 >= 70) {
    badge = '超高性价比';
  } else {
    badge = '均衡成长';
  }

  return { dps, dpsPer100Gold, badge };
}

function classifyEconomyOrDefenseBadge(
  energyCost: number,
  nextLevel: number,
  highTierThresholdLevel: number
): LyingFlatEfficiencyBadge {
  if (nextLevel >= highTierThresholdLevel || energyCost >= 64) {
    return '高阶质变';
  }
  if (energyCost === 0) {
    return '超高性价比';
  }
  return '均衡成长';
}

/**
 * Computes a clean next-level upgrade delta preview for any Lying Flat room
 * structure or building:
 * - `'bed'`: Gold/sec (`+G/s`)
 * - `'door'`: Door Max HP (`+HP`)
 * - `'turret'`: DPS & range (`+DPS / +射程`) with `dpsPer100Gold`
 * - `'console'` / `'generator'`: Power/sec (`+E/s`)
 * - All 13 `SPECIAL_BUILDINGS` (`repair`, `atm`, `thorns`, `fridge`, `mine`,
 *   `shield`, `iceTower`, `lightningTower`, `spellAltar`, `honeyMortar`,
 *   `flameDragon`, `sakuraBlade`, `koiBell`)
 *
 * Returns `null` when already at max level, for unknown kinds, or invalid levels.
 */
export function getBuildingUpgradePreview(
  kind: string,
  currentLevel: number
): LyingFlatUpgradeDelta | null {
  if (typeof kind !== 'string' || !Number.isFinite(currentLevel) || currentLevel < 0) {
    return null;
  }

  const normalized = normalizeBuildingKind(kind);
  const curLv = Math.floor(currentLevel);

  if (normalized === 'bed') {
    const next = curLv === 0 ? BED_LEVELS[0] : getNextBedSpec(curLv);
    if (!next) return null;
    const curGold = curLv === 0 ? 0 : getBedSpec(curLv).goldPerSec;
    const delta = next.goldPerSec - curGold;
    return {
      nextLevel: next.level,
      goldCost: next.costGold,
      energyCost: next.costPower,
      currentStatLabel: curLv === 0 ? '未建造' : `+${curGold} G/s`,
      nextStatLabel: `+${next.goldPerSec} G/s`,
      deltaLabel: `+${delta} G/s`,
      dpsPer100Gold: null,
      efficiencyBadge: classifyEconomyOrDefenseBadge(next.costPower, next.level, 10),
    };
  }

  if (normalized === 'door') {
    const next = curLv === 0 ? DOOR_LEVELS[0] : getNextDoorSpec(curLv);
    if (!next) return null;
    const curHp = curLv === 0 ? 0 : getDoorSpec(curLv).maxHp;
    const delta = next.maxHp - curHp;
    return {
      nextLevel: next.level,
      goldCost: next.costGold,
      energyCost: next.costPower,
      currentStatLabel: curLv === 0 ? '未建造' : `${curHp} HP`,
      nextStatLabel: `${next.maxHp} HP`,
      deltaLabel: `+${delta} HP`,
      dpsPer100Gold: null,
      efficiencyBadge: classifyEconomyOrDefenseBadge(next.costPower, next.level, 9),
    };
  }

  if (normalized === 'turret') {
    const next = curLv === 0 ? TURRET_LEVELS[0] : getNextTurretSpec(curLv);
    if (!next) return null;
    const nextEff = computeTurretEfficiency(
      next.damage,
      next.fireCooldownMs / 1000,
      next.costGold,
      next.costPower
    );
    if (curLv === 0) {
      return {
        nextLevel: next.level,
        goldCost: next.costGold,
        energyCost: next.costPower,
        currentStatLabel: '未建造',
        nextStatLabel: `${formatCompactNum(nextEff.dps)} DPS · ${formatCompactNum(next.rangeTiles)}格`,
        deltaLabel: `+${formatCompactNum(nextEff.dps)} DPS / +${formatCompactNum(next.rangeTiles)}射程`,
        dpsPer100Gold: nextEff.dpsPer100Gold,
        efficiencyBadge: nextEff.badge,
      };
    }

    const cur = getTurretSpec(curLv);
    const curDps = round1(cur.damage / (cur.fireCooldownMs / 1000));
    const dpsDelta = round1(nextEff.dps - curDps);
    const rangeDelta = round1(next.rangeTiles - cur.rangeTiles);
    const deltaLabel =
      rangeDelta > 0
        ? `+${formatCompactNum(dpsDelta)} DPS / +${formatCompactNum(rangeDelta)}射程`
        : `+${formatCompactNum(dpsDelta)} DPS`;

    return {
      nextLevel: next.level,
      goldCost: next.costGold,
      energyCost: next.costPower,
      currentStatLabel: `${formatCompactNum(curDps)} DPS · ${formatCompactNum(cur.rangeTiles)}格`,
      nextStatLabel: `${formatCompactNum(nextEff.dps)} DPS · ${formatCompactNum(next.rangeTiles)}格`,
      deltaLabel,
      dpsPer100Gold: nextEff.dpsPer100Gold,
      efficiencyBadge: nextEff.badge,
    };
  }

  if (normalized === 'console') {
    const next = curLv === 0 ? CONSOLE_LEVELS[0] : getNextConsoleSpec(curLv);
    if (!next) return null;
    const curPower = curLv === 0 ? 0 : getConsoleSpec(curLv).powerPerSec;
    const delta = next.powerPerSec - curPower;
    return {
      nextLevel: next.level,
      goldCost: next.costGold,
      energyCost: next.costPower,
      currentStatLabel: curLv === 0 ? '未建造' : `+${curPower} E/s`,
      nextStatLabel: `+${next.powerPerSec} E/s`,
      deltaLabel: `+${delta} E/s`,
      dpsPer100Gold: null,
      efficiencyBadge: classifyEconomyOrDefenseBadge(next.costPower, next.level, 5),
    };
  }

  if (isSpecialBuildingKind(normalized)) {
    const sp = SPECIAL_BUILDINGS[normalized];
    const nextLv = curLv + 1;
    const cost = getSpecialUpgradeCost(normalized, nextLv);
    if (!cost) return null;

    // 1. Offensive / hybrid turrets with damage + cooldown
    if (sp.damage !== undefined && sp.cooldownMs !== undefined) {
      const cdSec = sp.cooldownMs / 1000;
      const curDmg = sp.damage * curLv;
      const nextDmg = sp.damage * nextLv;
      const curDps = curLv === 0 ? 0 : round1(curDmg / cdSec);
      const eff = computeTurretEfficiency(nextDmg, cdSec, cost.gold, cost.power);
      const dpsDelta = round1(eff.dps - curDps);
      const rangeSuffix =
        sp.rangeTiles !== undefined ? ` · ${formatCompactNum(sp.rangeTiles)}格` : '';

      let utilityTag = '';
      if (curLv === 0) {
        if (normalized === 'spellAltar' && sp.pctMaxHpDamage) {
          utilityTag = ` / ${(sp.pctMaxHpDamage * 100).toFixed(1)}%真伤`;
        } else if (normalized === 'koiBell') {
          utilityTag = ' / +16%光环';
        } else if (sp.moveSlowPct) {
          utilityTag = ` / ${Math.round(sp.moveSlowPct * 100)}%减速`;
        }
      }

      return {
        nextLevel: nextLv,
        goldCost: cost.gold,
        energyCost: cost.power,
        currentStatLabel:
          curLv === 0 ? '未建造' : `${formatCompactNum(curDps)} DPS${rangeSuffix}`,
        nextStatLabel: `${formatCompactNum(eff.dps)} DPS${rangeSuffix}`,
        deltaLabel: `+${formatCompactNum(dpsDelta)} DPS${utilityTag}`,
        dpsPer100Gold: eff.dpsPer100Gold,
        efficiencyBadge: eff.badge,
      };
    }

    // 2. Non-damage economy, defense & support specials
    if (normalized === 'repair') {
      const stepPct = Math.round((sp.repairPctPerSec ?? 0.02) * 100);
      const curPct = stepPct * curLv;
      const nextPct = stepPct * nextLv;
      return {
        nextLevel: nextLv,
        goldCost: cost.gold,
        energyCost: cost.power,
        currentStatLabel: curLv === 0 ? '未建造' : `修门 +${curPct}%/s`,
        nextStatLabel: `修门 +${nextPct}%/s`,
        deltaLabel: `+${nextPct - curPct}%/s 修门`,
        dpsPer100Gold: null,
        efficiencyBadge: classifyEconomyOrDefenseBadge(cost.power, nextLv, sp.maxLevel),
      };
    }

    if (normalized === 'atm') {
      const stepGold = sp.goldPerHit ?? 4;
      const curGold = stepGold * curLv;
      const nextGold = stepGold * nextLv;
      return {
        nextLevel: nextLv,
        goldCost: cost.gold,
        energyCost: cost.power,
        currentStatLabel: curLv === 0 ? '未建造' : `命中 +${curGold} G`,
        nextStatLabel: `命中 +${nextGold} G`,
        deltaLabel: `+${nextGold - curGold} G/次`,
        dpsPer100Gold: null,
        efficiencyBadge: classifyEconomyOrDefenseBadge(cost.power, nextLv, sp.maxLevel),
      };
    }

    if (normalized === 'thorns') {
      const stepPct = Math.round((sp.reflectPct ?? 0.35) * 100);
      const stepFlat = sp.reflectFlatDamage ?? 18;
      const curPct = stepPct * curLv;
      const nextPct = stepPct * nextLv;
      const curFlat = stepFlat * curLv;
      const nextFlat = stepFlat * nextLv;
      return {
        nextLevel: nextLv,
        goldCost: cost.gold,
        energyCost: cost.power,
        currentStatLabel: curLv === 0 ? '未建造' : `反伤 ${curPct}%+${curFlat}`,
        nextStatLabel: `反伤 ${nextPct}%+${nextFlat}`,
        deltaLabel: `+${nextPct - curPct}% / +${nextFlat - curFlat}固伤`,
        dpsPer100Gold: null,
        efficiencyBadge: classifyEconomyOrDefenseBadge(cost.power, nextLv, sp.maxLevel),
      };
    }

    if (normalized === 'fridge') {
      const calcPct = (lv: number) =>
        Math.round((1 - Math.pow(1 - (sp.atkSlowPct ?? 0.2), lv)) * 100);
      const curPct = calcPct(curLv);
      const nextPct = calcPct(nextLv);
      return {
        nextLevel: nextLv,
        goldCost: cost.gold,
        energyCost: cost.power,
        currentStatLabel: curLv === 0 ? '未建造' : `降攻速 -${curPct}%`,
        nextStatLabel: `降攻速 -${nextPct}%`,
        deltaLabel: `-${nextPct - curPct}% 攻速`,
        dpsPer100Gold: null,
        efficiencyBadge: classifyEconomyOrDefenseBadge(cost.power, nextLv, sp.maxLevel),
      };
    }

    if (normalized === 'mine') {
      const rates = sp.goldPerSecByLevel ?? [8, 32, 128];
      const curRate = curLv > 0 ? rates[Math.min(rates.length - 1, curLv - 1)] : 0;
      const nextRate = rates[Math.min(rates.length - 1, nextLv - 1)];
      return {
        nextLevel: nextLv,
        goldCost: cost.gold,
        energyCost: cost.power,
        currentStatLabel: curLv === 0 ? '未建造' : `+${curRate} G/s`,
        nextStatLabel: `+${nextRate} G/s`,
        deltaLabel: `+${nextRate - curRate} G/s`,
        dpsPer100Gold: null,
        efficiencyBadge:
          nextLv >= sp.maxLevel
            ? '高阶质变'
            : nextRate - curRate >= 24
              ? '超高性价比'
              : '均衡成长',
      };
    }

    if (normalized === 'shield') {
      const durationSec = Math.round((sp.shieldDurationMs ?? 3000) / 1000);
      const triggerPct = Math.round((sp.shieldTriggerHpRatio ?? 0.3) * 100);
      return {
        nextLevel: nextLv,
        goldCost: cost.gold,
        energyCost: cost.power,
        currentStatLabel: '未建造',
        nextStatLabel: `<${triggerPct}%HP ${durationSec}s无敌`,
        deltaLabel: `+${durationSec}s 护盾`,
        dpsPer100Gold: null,
        efficiencyBadge: '高阶质变',
      };
    }
  }

  return null;
}

/**
 * Returns a complete pre-computed Codex efficiency table for all 10 Turret levels.
 */
export function getAllTurretEfficiencyTable(): readonly TurretCodexEfficiencyRow[] {
  return TURRET_LEVELS.map((spec) => {
    const eff = computeTurretEfficiency(
      spec.damage,
      spec.fireCooldownMs / 1000,
      spec.costGold,
      spec.costPower
    );
    return {
      level: spec.level,
      name: spec.name,
      damage: spec.damage,
      fireCooldownMs: spec.fireCooldownMs,
      rangeTiles: spec.rangeTiles,
      costGold: spec.costGold,
      costPower: spec.costPower,
      dps: eff.dps,
      dpsPer100Gold: eff.dpsPer100Gold,
      badge: eff.badge,
    };
  });
}

// ---------------------------------------------------------------------------
// 4. Per-Map Mastery Persistence (`dongdong_lying_flat_map_mastery_v1`)
// ---------------------------------------------------------------------------

export const LYING_FLAT_MAP_MASTERY_KEY = 'dongdong_lying_flat_map_mastery_v1';

/**
 * 3-star speedrun par time (seconds) per official map.
 * Classic Dawn survival is 180s, so finishing under par requires slaying the
 * Dream Hunter early with efficient turret/economy scaling.
 */
export const MAP_MASTERY_PAR_SEC: Readonly<Record<DormMapId, number>> = {
  classic_dorm: 120,
  twin_manor: 135,
  grand_campus: 145,
};

/**
 * 2-star fast-win threshold (seconds) per official map (strictly below 180s dawn).
 */
export const MAP_MASTERY_FAST_SEC: Readonly<Record<DormMapId, number>> = {
  classic_dorm: 150,
  twin_manor: 160,
  grand_campus: 165,
};

const DEFAULT_PAR_SEC = 135;
const DEFAULT_FAST_SEC = 160;
const VALID_DORM_MAP_IDS: ReadonlySet<string> = new Set<string>(DORM_MAPS.map((m) => m.id));

export interface LyingFlatMapMasteryEntry {
  mapId: string;
  wins: number;
  plays: number;
  fastestWinSec: number | null;
  bestNightWave: number;
  stars: 0 | 1 | 2 | 3;
}

export interface LyingFlatMasterySummary {
  totalWins: number;
  masteredMaps: number;
  totalStars: number;
  maxStars: number;
}

export interface RecordLyingFlatMatchParams {
  mapId: string;
  won: boolean;
  elapsedSec: number;
  hunterLevel?: number;
  wave?: number;
  mode?: LyingFlatMode;
}

export function getMapMasteryParSec(mapId: string): number {
  if (Object.prototype.hasOwnProperty.call(MAP_MASTERY_PAR_SEC, mapId)) {
    return MAP_MASTERY_PAR_SEC[mapId as DormMapId];
  }
  return DEFAULT_PAR_SEC;
}

export function getMapMasteryFastSec(mapId: string): number {
  if (Object.prototype.hasOwnProperty.call(MAP_MASTERY_FAST_SEC, mapId)) {
    return MAP_MASTERY_FAST_SEC[mapId as DormMapId];
  }
  return DEFAULT_FAST_SEC;
}

/**
 * Computes mastery stars (0..3) for a map:
 * - 0 stars: no wins yet
 * - 1 star: first win
 * - 2 stars: 2+ wins, or a fast win under `MAP_MASTERY_FAST_SEC`
 * - 3 stars: 3+ wins, or a speedrun win under `MAP_MASTERY_PAR_SEC`
 */
export function computeMapMasteryStars(
  mapId: string,
  wins: number,
  fastestWinSec: number | null
): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(wins) || wins <= 0) return 0;
  const parSec = getMapMasteryParSec(mapId);
  const fastSec = getMapMasteryFastSec(mapId);
  const validFastest =
    typeof fastestWinSec === 'number' && Number.isFinite(fastestWinSec) && fastestWinSec > 0
      ? fastestWinSec
      : null;

  if (wins >= 3 || (validFastest !== null && validFastest <= parSec)) {
    return 3;
  }
  if (wins >= 2 || (validFastest !== null && validFastest <= fastSec)) {
    return 2;
  }
  return 1;
}

function createEmptyMasteryEntry(mapId: string): LyingFlatMapMasteryEntry {
  return {
    mapId,
    wins: 0,
    plays: 0,
    fastestWinSec: null,
    bestNightWave: 0,
    stars: 0,
  };
}

function createDefaultMasteryRecord(): Record<string, LyingFlatMapMasteryEntry> {
  const result: Record<string, LyingFlatMapMasteryEntry> = {};
  for (const map of DORM_MAPS) {
    result[map.id] = createEmptyMasteryEntry(map.id);
  }
  return result;
}

function toSafeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function sanitizeMasteryEntry(
  mapId: string,
  raw: unknown
): LyingFlatMapMasteryEntry {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptyMasteryEntry(mapId);
  }
  const obj = raw as Record<string, unknown>;
  const wins = toSafeNonNegInt(obj.wins, 0);
  const plays = Math.max(wins, toSafeNonNegInt(obj.plays, 0));
  const rawFastest = obj.fastestWinSec;
  const fastestWinSec =
    wins > 0 && typeof rawFastest === 'number' && Number.isFinite(rawFastest) && rawFastest > 0
      ? Math.max(1, Math.round(rawFastest))
      : null;
  const bestNightWave = toSafeNonNegInt(obj.bestNightWave, 0);
  const stars = computeMapMasteryStars(mapId, wins, fastestWinSec);

  return {
    mapId,
    wins,
    plays,
    fastestWinSec,
    bestNightWave,
    stars,
  };
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      const storage = globalThis.localStorage;
      if (
        storage &&
        typeof storage.getItem === 'function' &&
        typeof storage.setItem === 'function'
      ) {
        return storage;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Loads per-map mastery data from localStorage with full fallback protection
 * when storage is unavailable (Node/SSR/private browsing) or corrupted.
 * Always seeds all official maps from `DORM_MAPS`.
 */
export function loadLyingFlatMapMastery(): Record<string, LyingFlatMapMasteryEntry> {
  const result = createDefaultMasteryRecord();
  const storage = getSafeLocalStorage();
  if (!storage) return result;

  try {
    const raw = storage.getItem(LYING_FLAT_MAP_MASTERY_KEY);
    if (!raw) return result;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return result;
    }
    const obj = parsed as Record<string, unknown>;
    for (const [key, value] of Object.entries(obj)) {
      if (!VALID_DORM_MAP_IDS.has(key)) continue;
      result[key] = sanitizeMasteryEntry(key, value);
    }
  } catch {
    return createDefaultMasteryRecord();
  }

  return result;
}

/**
 * Saves per-map mastery entries to localStorage safely (no-op in Node without
 * storage or when quota/security errors occur).
 */
export function saveLyingFlatMapMastery(
  entries: Record<string, LyingFlatMapMasteryEntry>
): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;

  try {
    const sanitized: Record<string, LyingFlatMapMasteryEntry> = {};
    for (const [key, value] of Object.entries(entries)) {
      if (!VALID_DORM_MAP_IDS.has(key)) continue;
      sanitized[key] = sanitizeMasteryEntry(key, value);
    }
    storage.setItem(LYING_FLAT_MAP_MASTERY_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or private-browsing errors gracefully.
  }
}

/**
 * Records a completed Lying Flat match result for a map, updates mastery stars,
 * persists to localStorage (when available), and returns the updated entry.
 */
export function recordLyingFlatMatchResult(
  params: RecordLyingFlatMatchParams
): LyingFlatMapMasteryEntry {
  const mapId = typeof params.mapId === 'string' ? params.mapId.trim() : '';
  if (!VALID_DORM_MAP_IDS.has(mapId)) {
    return createEmptyMasteryEntry(mapId);
  }
  const safeElapsedSec =
    Number.isFinite(params.elapsedSec) && params.elapsedSec > 0
      ? Math.max(1, Math.round(params.elapsedSec))
      : 0;

  const allEntries = loadLyingFlatMapMastery();
  const prev = Object.prototype.hasOwnProperty.call(allEntries, mapId)
    ? allEntries[mapId]
    : createEmptyMasteryEntry(mapId);

  const plays = prev.plays + 1;
  const wins = params.won ? prev.wins + 1 : prev.wins;
  // Speedrun par times are calibrated for Classic Defender mode only; Hunter/Endless wins
  // must not overwrite Defender fastestWinSec or grant speedrun stars.
  const isClassicMode = !params.mode || params.mode === 'classic';
  const fastestWinSec =
    isClassicMode && params.won && safeElapsedSec > 0
      ? prev.fastestWinSec === null
        ? safeElapsedSec
        : Math.min(prev.fastestWinSec, safeElapsedSec)
      : prev.fastestWinSec;

  const derivedWave =
    typeof params.wave === 'number' && Number.isFinite(params.wave) && params.wave >= 1
      ? Math.floor(params.wave)
      : typeof params.hunterLevel === 'number' &&
          Number.isFinite(params.hunterLevel) &&
          params.hunterLevel >= 1
        ? Math.floor(params.hunterLevel)
        : safeElapsedSec > 0
          ? Math.max(1, Math.floor(safeElapsedSec / 30) + 1)
          : 1;

  const bestNightWave = Math.max(prev.bestNightWave, derivedWave);
  const stars = computeMapMasteryStars(mapId, wins, fastestWinSec);

  const updated: LyingFlatMapMasteryEntry = {
    mapId,
    wins,
    plays,
    fastestWinSec,
    bestNightWave,
    stars,
  };

  allEntries[mapId] = updated;
  saveLyingFlatMapMastery(allEntries);
  return updated;
}

/**
 * Summarizes overall Lying Flat mastery across all tracked maps.
 * `masteredMaps` counts maps that have reached full 3-star mastery.
 */
export function getLyingFlatMasterySummary(): LyingFlatMasterySummary {
  const entries = loadLyingFlatMapMastery();
  const list = Object.values(entries);
  let totalWins = 0;
  let masteredMaps = 0;
  let totalStars = 0;

  for (const entry of list) {
    totalWins += entry.wins;
    totalStars += entry.stars;
    if (entry.stars >= 3) {
      masteredMaps += 1;
    }
  }

  const maxStars = Math.max(DORM_MAPS.length, list.length) * 3;
  return {
    totalWins,
    masteredMaps,
    totalStars,
    maxStars,
  };
}
