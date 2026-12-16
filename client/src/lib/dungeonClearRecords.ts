import type { FurryClassId, FurryWeaponId, WeaponRarity } from './furryWeapons';
import type { DungeonRelicId } from './dungeonRelics';
import type { DungeonBindingId } from './dungeonBindings';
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
}

const CLEAR_RECORDS_STORAGE_KEY = 'dongdong_dungeon_clear_records_v1';
const MAX_STORED_RECORDS = 30;

export function loadDungeonClearRecords(): DungeonClearRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLEAR_RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DungeonClearRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.clearedAt === 'number'
    );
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
  const record: DungeonClearRecord = {
    ...draft,
    id: `clear_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    clearedAt: Date.now(),
    runNumber: nextRunNumber,
  };
  const updated = [record, ...existing].slice(0, MAX_STORED_RECORDS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CLEAR_RECORDS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore private-mode storage quota errors
    }
  }
  return record;
}

export function formatRunDuration(ms: number): string {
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
  try {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}`;
  } catch {
    return '';
  }
}
