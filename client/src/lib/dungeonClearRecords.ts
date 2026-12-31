import type { FurryClassId, FurryWeaponId, WeaponRarity } from './furryWeapons';
import { DUNGEON_RELICS, type DungeonRelicId } from './dungeonRelics';
import { normalizeBindings, resolveBindingRules, type DungeonBindingId } from './dungeonBindings';
import type { RunTalents } from '../components/InstructorUpgradeModal';

export interface ClearedWeaponSnapshot {
  id: FurryWeaponId;
  name: string;
  emoji: string;
  rarity: WeaponRarity;
  upgradeLv: number;
}

export interface DungeonClearRecord {
  id: string;
  clearedAt: number;
  runNumber: number;
  classId: FurryClassId;
  className: string;
  classEmoji: string;
  elapsedMs: number;
  weapons: ClearedWeaponSnapshot[];
  talents: RunTalents;
  relicIds: DungeonRelicId[];
  roomsCleared: number;
  enemiesDefeated: number;
  chestsOpened: number;
  goldCollected: number;
  maxCombo: number;
  biomes: string[];
  /** Active Godhome-style self-imposed bindings cleared on this run */
  bindings?: DungeonBindingId[];
  /** Runtime persistence status returned by appendDungeonClearRecord (not serialized) */
  persisted?: boolean;
}

const CLEAR_RECORDS_STORAGE_KEY = 'dongdong_dungeon_clear_records_v1';
const MAX_STORED_RECORDS = 30;
let lastClearRecordPersisted = true;

export function wasLastDungeonClearRecordPersisted(): boolean {
  return lastClearRecordPersisted;
}
const VALID_RELIC_IDS = new Set<string>(DUNGEON_RELICS.map((r) => r.id));
const VALID_CLASS_IDS = new Set<FurryClassId>([
  'warrior',
  'ranger',
  'mage',
  'summoner',
  'student',
]);
const VALID_WEAPON_RARITIES = new Set<WeaponRarity>([
  'common',
  'fine',
  'epic',
  'legendary',
]);

function sanitizeNonNegInt(raw: unknown, fallback = 0): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(raw)))
    : fallback;
}

function sanitizeNonNegNumber(raw: unknown, fallback = 0): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : fallback;
}

function sanitizeRelicIds(raw: unknown): DungeonRelicId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<DungeonRelicId>();
  const out: DungeonRelicId[] = [];
  for (const id of raw) {
    if (typeof id === 'string' && id.trim().length > 0 && VALID_RELIC_IDS.has(id)) {
      const relicId = id as DungeonRelicId;
      if (!seen.has(relicId)) {
        seen.add(relicId);
        out.push(relicId);
      }
    }
  }
  return out;
}

function sanitizeWeapons(raw: unknown): ClearedWeaponSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: ClearedWeaponSnapshot[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const w = entry as Record<string, unknown>;
    if (typeof w.id !== 'string' || w.id.trim().length === 0) continue;
    if (typeof w.name !== 'string' || w.name.trim().length === 0) continue;
    const rarity: WeaponRarity =
      typeof w.rarity === 'string' && VALID_WEAPON_RARITIES.has(w.rarity as WeaponRarity)
        ? (w.rarity as WeaponRarity)
        : 'common';
    out.push({
      id: w.id.trim() as FurryWeaponId,
      name: w.name.trim(),
      emoji: typeof w.emoji === 'string' && w.emoji.trim().length > 0 ? w.emoji : '⚔️',
      rarity,
      upgradeLv: sanitizeNonNegInt(w.upgradeLv, 0),
    });
  }
  return out;
}

function sanitizeTalents(raw: unknown): RunTalents {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      summonMastery: 0,
      weaponPower: 0,
      critFocus: 0,
      vitality: 0,
      agility: 0,
    };
  }
  const t = raw as Record<string, unknown>;
  return {
    summonMastery: sanitizeNonNegInt(t.summonMastery, 0),
    weaponPower: sanitizeNonNegInt(t.weaponPower, 0),
    critFocus: sanitizeNonNegInt(t.critFocus, 0),
    vitality: sanitizeNonNegInt(t.vitality, 0),
    agility: sanitizeNonNegInt(t.agility, 0),
  };
}

function sanitizeBiomes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.trim().length > 0) {
      out.push(entry.trim());
    }
  }
  return out;
}

export function loadDungeonClearRecords(): DungeonClearRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLEAR_RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: DungeonClearRecord[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.id !== 'string' || rec.id.trim().length === 0) continue;
      if (typeof rec.clearedAt !== 'number' || !Number.isFinite(rec.clearedAt)) continue;

      const classId: FurryClassId =
        typeof rec.classId === 'string' && VALID_CLASS_IDS.has(rec.classId as FurryClassId)
          ? (rec.classId as FurryClassId)
          : 'warrior';
      const className =
        typeof rec.className === 'string' && rec.className.trim().length > 0
          ? rec.className.trim()
          : classId;
      const classEmoji =
        typeof rec.classEmoji === 'string' && rec.classEmoji.trim().length > 0
          ? rec.classEmoji
          : '🐾';

      out.push({
        id: rec.id.trim(),
        clearedAt: sanitizeNonNegInt(rec.clearedAt, 0),
        runNumber: sanitizeNonNegInt(rec.runNumber, 0),
        classId,
        className,
        classEmoji,
        elapsedMs: sanitizeNonNegNumber(rec.elapsedMs, 0),
        weapons: sanitizeWeapons(rec.weapons),
        talents: sanitizeTalents(rec.talents),
        relicIds: sanitizeRelicIds(rec.relicIds),
        roomsCleared: sanitizeNonNegInt(rec.roomsCleared, 0),
        enemiesDefeated: sanitizeNonNegInt(rec.enemiesDefeated, 0),
        chestsOpened: sanitizeNonNegInt(rec.chestsOpened, 0),
        goldCollected: sanitizeNonNegInt(rec.goldCollected, 0),
        maxCombo: sanitizeNonNegInt(rec.maxCombo, 0),
        biomes: sanitizeBiomes(rec.biomes),
        bindings: normalizeBindings(rec.bindings as readonly string[] | undefined | null),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function appendDungeonClearRecord(
  draft: Omit<DungeonClearRecord, 'id' | 'clearedAt' | 'runNumber'>
): DungeonClearRecord {
  const existing = loadDungeonClearRecords();
  const nextRunNumber =
    existing.reduce((max, rec) => Math.max(max, rec.runNumber || 0), 0) + 1;
  const classId: FurryClassId =
    typeof draft.classId === 'string' && VALID_CLASS_IDS.has(draft.classId as FurryClassId)
      ? (draft.classId as FurryClassId)
      : 'warrior';
  const record: DungeonClearRecord = {
    ...draft,
    classId,
    className:
      typeof draft.className === 'string' && draft.className.trim().length > 0
        ? draft.className.trim()
        : classId,
    classEmoji:
      typeof draft.classEmoji === 'string' && draft.classEmoji.trim().length > 0
        ? draft.classEmoji
        : '🐾',
    elapsedMs: sanitizeNonNegNumber(draft.elapsedMs, 0),
    weapons: sanitizeWeapons(draft.weapons),
    talents: sanitizeTalents(draft.talents),
    relicIds: sanitizeRelicIds(draft.relicIds),
    roomsCleared: sanitizeNonNegInt(draft.roomsCleared, 0),
    enemiesDefeated: sanitizeNonNegInt(draft.enemiesDefeated, 0),
    chestsOpened: sanitizeNonNegInt(draft.chestsOpened, 0),
    goldCollected: sanitizeNonNegInt(draft.goldCollected, 0),
    maxCombo: sanitizeNonNegInt(draft.maxCombo, 0),
    biomes: sanitizeBiomes(draft.biomes),
    bindings: normalizeBindings(draft.bindings),
    id: `clear_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    clearedAt: Date.now(),
    runNumber: nextRunNumber,
  };
  const combined = [record, ...existing];
  let updated: DungeonClearRecord[];
  if (combined.length <= MAX_STORED_RECORDS) {
    updated = combined;
  } else {
    updated = combined.slice(0, MAX_STORED_RECORDS);
    const overflow = combined.slice(MAX_STORED_RECORDS);

    let maxKeptBindings = 0;
    let hasKeptRadiant = false;
    for (const rec of updated) {
      const rules = resolveBindingRules(rec.bindings ?? []);
      if (rules.count > maxKeptBindings) maxKeptBindings = rules.count;
      if (rules.isRadiant) hasKeptRadiant = true;
    }

    let bestOverflowBinding: DungeonClearRecord | null = null;
    let bestOverflowBindingCount = maxKeptBindings;
    let bestOverflowRadiant: DungeonClearRecord | null = null;

    for (const rec of overflow) {
      const rules = resolveBindingRules(rec.bindings ?? []);
      if (rules.count > bestOverflowBindingCount) {
        bestOverflowBindingCount = rules.count;
        bestOverflowBinding = rec;
      }
      if (!hasKeptRadiant && rules.isRadiant && !bestOverflowRadiant) {
        bestOverflowRadiant = rec;
      }
    }

    const toProtect: DungeonClearRecord[] = [];
    if (bestOverflowBinding) {
      toProtect.push(bestOverflowBinding);
      if (resolveBindingRules(bestOverflowBinding.bindings ?? []).isRadiant) {
        hasKeptRadiant = true;
      }
    }
    if (!hasKeptRadiant && bestOverflowRadiant && bestOverflowRadiant !== bestOverflowBinding) {
      toProtect.push(bestOverflowRadiant);
    }

    if (toProtect.length > 0) {
      const protectedIndices = new Set<number>([0]);
      if (!bestOverflowBinding && maxKeptBindings > 0) {
        const bestKeptIdx = updated.findIndex(
          (rec) => resolveBindingRules(rec.bindings ?? []).count === maxKeptBindings
        );
        if (bestKeptIdx >= 0) protectedIndices.add(bestKeptIdx);
      }
      const firstKeptRadiantIdx = updated.findIndex(
        (rec) => resolveBindingRules(rec.bindings ?? []).isRadiant
      );
      if (firstKeptRadiantIdx >= 0) {
        protectedIndices.add(firstKeptRadiantIdx);
      }

      let replaceCursor = updated.length - 1;
      for (const promoted of toProtect) {
        while (replaceCursor > 0 && protectedIndices.has(replaceCursor)) {
          replaceCursor -= 1;
        }
        if (replaceCursor > 0) {
          updated[replaceCursor] = promoted;
          protectedIndices.add(replaceCursor);
          replaceCursor -= 1;
        }
      }
    }
  }
  let persisted = false;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CLEAR_RECORDS_STORAGE_KEY, JSON.stringify(updated));
      persisted = true;
    } catch {
      persisted = false;
    }
    if (persisted) {
      try {
        window.dispatchEvent(new Event('furrytown:main-story-changed'));
      } catch {
        // Ignore event dispatch errors in restricted environments
      }
      try {
        window.dispatchEvent(new Event('dongdong:achievement-check'));
      } catch {
        // Ignore event dispatch errors in restricted environments
      }
    }
  }
  lastClearRecordPersisted = persisted;
  record.persisted = persisted;
  return record;
}

export function formatRunDuration(ms: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
    return '--:--';
  }
  const totalSec = Math.max(1, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}分 ${pad(secs)}秒`;
}

export function formatClearDate(ts: number): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts)) {
    return '--';
  }
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) {
      return '--';
    }
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}`;
  } catch {
    return '--';
  }
}

export type DungeonRunGradeTier = 'S+' | 'S' | 'A' | 'B';

export interface DungeonRunGrade {
  grade: DungeonRunGradeTier;
  label: string;
  colorHex: string;
  badgeBg: string;
  reason: string;
}

const ULTRA_SPEED_MS = 6 * 60 * 1000;
const FAST_SPEED_MS = 8 * 60 * 1000;
const SOLID_SPEED_MS = 12 * 60 * 1000;

/**
 * Pure run-mastery medal grader derived strictly from existing DungeonClearRecord fields
 * so 100% of persisted clear history grades cleanly without any schema migration.
 */
export function computeDungeonRunGrade(record: DungeonClearRecord): DungeonRunGrade {
  if (!record || typeof record !== 'object') {
    return {
      grade: 'B',
      label: 'B · 秘境试炼',
      colorHex: '#cbd5e1',
      badgeBg: 'rgba(30, 41, 59, 0.72)',
      reason: '稳扎稳打完成全部三层深渊试炼',
    };
  }
  const bindingRules = resolveBindingRules(record.bindings ?? []);
  const bindingCount = bindingRules.count;
  const elapsedMs =
    typeof record.elapsedMs === 'number' &&
    Number.isFinite(record.elapsedMs) &&
    record.elapsedMs > 0
      ? record.elapsedMs
      : Number.POSITIVE_INFINITY;
  const maxCombo =
    typeof record.maxCombo === 'number' && Number.isFinite(record.maxCombo)
      ? record.maxCombo
      : 0;
  const enemiesDefeated =
    typeof record.enemiesDefeated === 'number' && Number.isFinite(record.enemiesDefeated)
      ? record.enemiesDefeated
      : 0;
  const roomsCleared =
    typeof record.roomsCleared === 'number' && Number.isFinite(record.roomsCleared)
      ? record.roomsCleared
      : 0;

  const isUltraSpeed = elapsedMs <= ULTRA_SPEED_MS;
  const isFastSpeed = elapsedMs <= FAST_SPEED_MS;
  const isSolidSpeed = elapsedMs <= SOLID_SPEED_MS;

  if (
    bindingRules.isRadiant ||
    bindingRules.isMasteryGlow ||
    bindingCount >= 3 ||
    (bindingCount >= 2 && isFastSpeed) ||
    (isUltraSpeed && maxCombo >= 30)
  ) {
    let reason: string;
    if (bindingRules.isRadiant && bindingRules.isMasteryGlow) {
      reason = '辐辉 1 血无伤叠加多重束缚共鸣登顶';
    } else if (bindingRules.isRadiant) {
      reason = '辐辉之锁 1 血一击必杀无伤通关';
    } else if (bindingRules.isMasteryGlow) {
      reason = `${bindingCount} 重深渊束缚触发大师共鸣通关`;
    } else if (bindingCount >= 3) {
      reason = `携 ${bindingCount} 重深渊束缚突破三层秘境`;
    } else if (bindingCount >= 2 && isFastSpeed) {
      reason = `${bindingCount} 重束缚叠加 8 分钟内疾速登顶`;
    } else {
      reason = `6 分钟内极速登顶并达成 ${maxCombo} 连击`;
    }
    return {
      grade: 'S+',
      label: 'S+ · 传奇无双',
      colorHex: '#fde047',
      badgeBg: 'rgba(113, 63, 18, 0.72)',
      reason,
    };
  }

  if (
    bindingCount >= 1 ||
    isFastSpeed ||
    (maxCombo >= 25 && enemiesDefeated >= 35)
  ) {
    let reason: string;
    if (bindingCount >= 1 && isFastSpeed) {
      reason = `携 ${bindingCount} 重深渊束缚并在 8 分钟内速通`;
    } else if (bindingCount >= 1) {
      reason = `携 ${bindingCount} 重深渊束缚攻克全部地牢层`;
    } else if (isFastSpeed) {
      reason = '8 分钟内疾风突破全部三层地牢';
    } else {
      reason = `达成 ${maxCombo} 连击并击溃 ${enemiesDefeated} 名强敌`;
    }
    return {
      grade: 'S',
      label: 'S · 疾风精锐',
      colorHex: '#38bdf8',
      badgeBg: 'rgba(12, 74, 110, 0.72)',
      reason,
    };
  }

  if (
    isSolidSpeed ||
    maxCombo >= 15 ||
    enemiesDefeated >= 40 ||
    roomsCleared >= 18
  ) {
    let reason: string;
    if (isSolidSpeed && maxCombo >= 15) {
      reason = `12 分钟内稳健登顶且达成 ${maxCombo} 连击`;
    } else if (isSolidSpeed) {
      reason = '12 分钟内节奏紧凑、顺利凯旋';
    } else if (maxCombo >= 15) {
      reason = `攻势行云流水，最高达成 ${maxCombo} 连击`;
    } else if (enemiesDefeated >= 40) {
      reason = `彻底清剿 ${enemiesDefeated} 名深渊强敌`;
    } else {
      reason = `深度探索 ${roomsCleared} 间秘境房间并凯旋`;
    }
    return {
      grade: 'A',
      label: 'A · 勇者凯旋',
      colorHex: '#34d399',
      badgeBg: 'rgba(6, 78, 59, 0.72)',
      reason,
    };
  }

  return {
    grade: 'B',
    label: 'B · 秘境试炼',
    colorHex: '#cbd5e1',
    badgeBg: 'rgba(30, 41, 59, 0.72)',
    reason: '稳扎稳打完成全部三层深渊试炼',
  };
}

const GRADE_TIER_RANK: Record<DungeonRunGradeTier, number> = {
  B: 1,
  A: 2,
  S: 3,
  'S+': 4,
};

export interface DungeonBestRunStats {
  totalClears: number;
  bestElapsedMs: number | null;
  bestGrade: DungeonRunGradeTier | null;
  bestMaxCombo: number;
  radiantClears: number;
}

/**
 * Pure personal-best aggregator derived strictly from existing DungeonClearRecord fields
 * (zero schema migration). Pass `excludeRecordId` to compute baseline stats excluding one run.
 */
export function getDungeonBestRunStats(
  records?: readonly DungeonClearRecord[],
  excludeRecordId?: string
): DungeonBestRunStats {
  const rawSource = records ?? loadDungeonClearRecords();
  const source = Array.isArray(rawSource) ? rawSource : [];
  const filtered = source.filter(
    (rec): rec is DungeonClearRecord =>
      Boolean(rec && typeof rec === 'object') &&
      (!excludeRecordId || rec.id !== excludeRecordId)
  );

  let bestElapsedMs: number | null = null;
  let bestGrade: DungeonRunGradeTier | null = null;
  let bestGradeRank = 0;
  let bestMaxCombo = 0;
  let radiantClears = 0;

  for (const rec of filtered) {
    if (!rec || typeof rec !== 'object') continue;
    if (
      typeof rec.elapsedMs === 'number' &&
      Number.isFinite(rec.elapsedMs) &&
      rec.elapsedMs > 0
    ) {
      if (bestElapsedMs === null || rec.elapsedMs < bestElapsedMs) {
        bestElapsedMs = rec.elapsedMs;
      }
    }

    const gradeTier = computeDungeonRunGrade(rec).grade;
    const rank = GRADE_TIER_RANK[gradeTier];
    if (rank > bestGradeRank) {
      bestGradeRank = rank;
      bestGrade = gradeTier;
    }

    if (typeof rec.maxCombo === 'number' && Number.isFinite(rec.maxCombo)) {
      const combo = Math.max(0, Math.floor(rec.maxCombo));
      if (combo > bestMaxCombo) {
        bestMaxCombo = combo;
      }
    }

    if (resolveBindingRules(rec.bindings ?? []).isRadiant) {
      radiantClears += 1;
    }
  }

  const lifetimeClears = excludeRecordId
    ? filtered.length
    : Math.max(
        filtered.length,
        filtered.reduce(
          (m, r) =>
            Math.max(
              m,
              r && typeof r === 'object' && typeof r.runNumber === 'number' && Number.isFinite(r.runNumber)
                ? Math.max(0, Math.floor(r.runNumber))
                : 0
            ),
          0
        )
      );

  return {
    totalClears: lifetimeClears,
    bestElapsedMs,
    bestGrade,
    bestMaxCombo,
    radiantClears,
  };
}

export interface DungeonRunHistoryComparison {
  isNewSpeedRecord: boolean;
  isNewBestGrade: boolean;
  isNewComboRecord: boolean;
  previousBestElapsedMs: number | null;
  previousBestGrade: DungeonRunGradeTier | null;
  totalClears: number;
}

/**
 * Compares a cleared run against all other recorded clears in history
 * (automatically excluding `current.id` if `current` is already present in `history`).
 */
export function compareRunWithHistory(
  current: DungeonClearRecord,
  history?: readonly DungeonClearRecord[]
): DungeonRunHistoryComparison {
  const rawSource = history ?? loadDungeonClearRecords();
  const source = (Array.isArray(rawSource) ? rawSource : []).filter(
    (rec): rec is DungeonClearRecord => Boolean(rec && typeof rec === 'object')
  );
  const currentValid = Boolean(current && typeof current === 'object');
  const prior = getDungeonBestRunStats(source, currentValid ? current.id : undefined);

  const currentElapsedMs =
    currentValid &&
    typeof current.elapsedMs === 'number' &&
    Number.isFinite(current.elapsedMs) &&
    current.elapsedMs > 0
      ? current.elapsedMs
      : null;

  const currentGrade = computeDungeonRunGrade(current).grade;
  const currentMaxCombo =
    currentValid && typeof current.maxCombo === 'number' && Number.isFinite(current.maxCombo)
      ? Math.max(0, Math.floor(current.maxCombo))
      : 0;

  const isNewSpeedRecord =
    currentElapsedMs !== null &&
    (prior.bestElapsedMs === null || currentElapsedMs < prior.bestElapsedMs);

  const isNewBestGrade =
    prior.bestGrade === null ||
    GRADE_TIER_RANK[currentGrade] > GRADE_TIER_RANK[prior.bestGrade];

  const isNewComboRecord =
    currentMaxCombo > 0 &&
    (prior.totalClears === 0 || currentMaxCombo > prior.bestMaxCombo);

  const currentRunNumber =
    currentValid && typeof current.runNumber === 'number' && Number.isFinite(current.runNumber)
      ? Math.max(0, Math.floor(current.runNumber))
      : 0;

  return {
    isNewSpeedRecord,
    isNewBestGrade,
    isNewComboRecord,
    previousBestElapsedMs: prior.bestElapsedMs,
    previousBestGrade: prior.bestGrade,
    totalClears: Math.max(prior.totalClears + 1, currentRunNumber),
  };
}

export interface DungeonClassMasteryStat {
  classId: string;
  className: string;
  clearCount: number;
  bestGrade: DungeonRunGradeTier | null;
  fastestMs: number | null;
  bestCombo: number;
  totalEnemies: number;
}

export interface DungeonLifetimeTelemetry {
  totalClears: number;
  totalEnemiesDefeated: number;
  bestOverallGrade: DungeonRunGradeTier | null;
  fastestOverallMs: number | null;
  favoriteClassId: string | null;
  favoriteClassName: string | null;
  byClass: Record<string, DungeonClassMasteryStat>;
}

const DANGEROUS_CLASS_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'valueOf',
  'hasOwnProperty',
  'isPrototypeOf',
  'propertyIsEnumerable',
  'toLocaleString',
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
]);

/**
 * Pure, Node-testable lifetime and per-class mastery telemetry aggregator
 * derived strictly from DungeonClearRecord entries (zero schema migration).
 */
export function computeDungeonLifetimeTelemetry(
  records?: readonly DungeonClearRecord[]
): DungeonLifetimeTelemetry {
  const rawSource = records ?? loadDungeonClearRecords();
  const source = Array.isArray(rawSource) ? rawSource : [];

  let recordCount = 0;
  let maxRunNumber = 0;
  let totalEnemiesDefeated = 0;
  let bestOverallGrade: DungeonRunGradeTier | null = null;
  let bestOverallGradeRank = 0;
  let fastestOverallMs: number | null = null;
  const byClass: Record<string, DungeonClassMasteryStat> = Object.create(null);

  for (const rec of source) {
    if (!rec || typeof rec !== 'object') continue;

    recordCount = Math.min(Number.MAX_SAFE_INTEGER, recordCount + 1);
    if (typeof rec.runNumber === 'number' && Number.isFinite(rec.runNumber)) {
      maxRunNumber = Math.max(
        maxRunNumber,
        Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(rec.runNumber)))
      );
    }

    const enemies =
      typeof rec.enemiesDefeated === 'number' && Number.isFinite(rec.enemiesDefeated)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(rec.enemiesDefeated)))
        : 0;
    totalEnemiesDefeated = Math.min(Number.MAX_SAFE_INTEGER, totalEnemiesDefeated + enemies);

    const elapsedMs =
      typeof rec.elapsedMs === 'number' &&
      Number.isFinite(rec.elapsedMs) &&
      rec.elapsedMs > 0
        ? rec.elapsedMs
        : null;
    if (elapsedMs !== null && (fastestOverallMs === null || elapsedMs < fastestOverallMs)) {
      fastestOverallMs = elapsedMs;
    }

    const gradeTier = computeDungeonRunGrade(rec).grade;
    const gradeRank = GRADE_TIER_RANK[gradeTier];
    if (gradeRank > bestOverallGradeRank) {
      bestOverallGradeRank = gradeRank;
      bestOverallGrade = gradeTier;
    }

    const maxCombo =
      typeof rec.maxCombo === 'number' && Number.isFinite(rec.maxCombo)
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(rec.maxCombo)))
        : 0;

    const rawClassId =
      typeof rec.classId === 'string' && rec.classId.trim().length > 0
        ? rec.classId.trim()
        : 'unknown';
    const classId =
      DANGEROUS_CLASS_KEYS.has(rawClassId) || rawClassId in Object.prototype
        ? 'unknown'
        : rawClassId;
    const className =
      typeof rec.className === 'string' && rec.className.trim().length > 0
        ? rec.className.trim()
        : classId;

    let stat = Object.prototype.hasOwnProperty.call(byClass, classId)
      ? byClass[classId]
      : undefined;
    if (!stat) {
      stat = {
        classId,
        className,
        clearCount: 0,
        bestGrade: null,
        fastestMs: null,
        bestCombo: 0,
        totalEnemies: 0,
      };
      byClass[classId] = stat;
    } else if (stat.className === stat.classId && className !== classId) {
      stat.className = className;
    }

    stat.clearCount = Math.min(Number.MAX_SAFE_INTEGER, stat.clearCount + 1);
    stat.totalEnemies = Math.min(Number.MAX_SAFE_INTEGER, stat.totalEnemies + enemies);
    if (maxCombo > stat.bestCombo) {
      stat.bestCombo = maxCombo;
    }
    if (elapsedMs !== null && (stat.fastestMs === null || elapsedMs < stat.fastestMs)) {
      stat.fastestMs = elapsedMs;
    }
    if (stat.bestGrade === null || gradeRank > GRADE_TIER_RANK[stat.bestGrade]) {
      stat.bestGrade = gradeTier;
    }
  }

  let favorite: DungeonClassMasteryStat | null = null;
  for (const stat of Object.values(byClass)) {
    if (!favorite) {
      favorite = stat;
      continue;
    }
    if (stat.clearCount !== favorite.clearCount) {
      if (stat.clearCount > favorite.clearCount) favorite = stat;
      continue;
    }
    const statRank = stat.bestGrade ? GRADE_TIER_RANK[stat.bestGrade] : 0;
    const favRank = favorite.bestGrade ? GRADE_TIER_RANK[favorite.bestGrade] : 0;
    if (statRank !== favRank) {
      if (statRank > favRank) favorite = stat;
      continue;
    }
    if (stat.fastestMs !== favorite.fastestMs) {
      if (
        stat.fastestMs !== null &&
        (favorite.fastestMs === null || stat.fastestMs < favorite.fastestMs)
      ) {
        favorite = stat;
      }
      continue;
    }
    if (stat.totalEnemies > favorite.totalEnemies) {
      favorite = stat;
    }
  }

  return {
    totalClears: Math.max(recordCount, maxRunNumber),
    totalEnemiesDefeated,
    bestOverallGrade,
    fastestOverallMs,
    favoriteClassId: favorite ? favorite.classId : null,
    favoriteClassName: favorite ? favorite.className : null,
    byClass,
  };
}
