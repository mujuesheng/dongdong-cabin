import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  getAllAchievementStatuses,
  type AchievementCategory,
  type TownAchievementDef,
} from '../lib/townAchievements';
import { soundEngine } from '../lib/sound';
import {
  getActiveSaveSlotMeta,
  getActiveSlotId,
  hasAnyPopulatedSaveSlot,
} from '../lib/saveSlotManager';
import { syncAchievementsToSteam } from '../lib/steamBridge';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

const SEEN_UNLOCKED_STORAGE_KEY = 'dongdong_seen_unlocked_ach_v1';
const TOAST_DURATION_MS = 5600;

const CATEGORY_TOAST_STYLE: Record<
  AchievementCategory,
  { label: string; icon: PixelUiIconName; border: string; accent: string; bar: string }
> = {
  life: {
    label: '休闲生活成就',
    icon: 'spring',
    border: '#B47A24',
    accent: '#2D6A4F',
    bar: '#2D6A4F',
  },
  dungeon: {
    label: '地牢肉鸽成就',
    icon: 'sword',
    border: '#B47A24',
    accent: '#8B3A2B',
    bar: '#8B3A2B',
  },
  dorm: {
    label: '宿舍防线成就',
    icon: 'door',
    border: '#B47A24',
    accent: '#6E4A1E',
    bar: '#9A631B',
  },
  arcade: {
    label: '游艺大师成就',
    icon: 'arcade',
    border: '#B47A24',
    accent: '#8A5416',
    bar: '#B47A24',
  },
};

type ToastStyle = {
  label: string;
  icon: PixelUiIconName;
  border: string;
  accent: string;
  bar: string;
};

// Per-achievement toast overrides for legacy IDs whose theme differs from their bucket.
const ACHIEVEMENT_TOAST_STYLE_OVERRIDES: Record<string, ToastStyle> = {
  dungeon_pet_bond: {
    label: '萌宠羁绊成就',
    icon: 'paw',
    border: '#B47A24',
    accent: '#9F1239',
    bar: '#E11D48',
  },
  dungeon_dressup_star: {
    label: '休闲生活成就',
    icon: 'dressup',
    border: '#B47A24',
    accent: '#8C5A14',
    bar: '#D97706',
  },
  dungeon_knowledge_seeker: {
    label: '小屋探索成就',
    icon: 'books',
    border: '#8A5B2C',
    accent: '#78350F',
    bar: '#B45309',
  },
  dorm_honey_collector: {
    label: '福瑞小镇成就',
    icon: 'honey',
    border: '#B47A24',
    accent: '#8A5416',
    bar: '#B47A24',
  },
  dorm_gacha_player: {
    label: '福瑞小镇成就',
    icon: 'sparkle',
    border: '#B47A24',
    accent: '#8A5416',
    bar: '#B47A24',
  },
  arcade_gacha_connoisseur: {
    label: '福瑞小镇成就',
    icon: 'sparkle',
    border: '#B47A24',
    accent: '#8A5416',
    bar: '#B47A24',
  },
  arcade_master_stargazer: {
    label: '福瑞小镇成就',
    icon: 'star',
    border: '#B47A24',
    accent: '#8A5416',
    bar: '#B47A24',
  },
};

function resolveToastStyle(def: TownAchievementDef) {
  return (
    ACHIEVEMENT_TOAST_STYLE_OVERRIDES[def.id] ??
    CATEGORY_TOAST_STYLE[def.category] ??
    CATEGORY_TOAST_STYLE.arcade
  );
}

function readSeenUnlockedIds(): Set<string> | null {
  try {
    const raw = window.localStorage.getItem(SEEN_UNLOCKED_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    return null;
  }
}

function writeSeenUnlockedIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(SEEN_UNLOCKED_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignore private-mode storage quota errors.
  }
}

/**
 * Global Steam-style 16-bit Pixel Achievement Unlock Toast Banner.
 * Watches all global achievements in real time across town, dungeon, dorm, and arcade.
 * Seeds already-unlocked IDs on first run so returning players are never spammed.
 */
export function SteamAchievementToast() {
  const [queue, setQueue] = useState<TownAchievementDef[]>([]);
  const [active, setActive] = useState<TownAchievementDef | null>(null);
  const activeRef = useRef<TownAchievementDef | null>(null);
  const activeSlotIdRef = useRef(getActiveSlotId());
  const seenRef = useRef<Set<string> | null>(null);
  const timerRef = useRef<number | null>(null);
  const deferredStorageScanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const enqueueToast = useCallback((defs: TownAchievementDef[]) => {
    if (defs.length === 0) return;
    setQueue((prev) => {
      const existingIds = new Set(prev.map((d) => d.id));
      const activeId = activeRef.current?.id;
      const fresh: TownAchievementDef[] = [];
      for (const d of defs) {
        if (d.id === activeId || existingIds.has(d.id)) continue;
        existingIds.add(d.id);
        fresh.push(d);
      }
      return fresh.length > 0 ? [...prev, ...fresh] : prev;
    });
  }, []);

  const scanAchievements = useCallback(() => {
    try {
      const currentSlotId = getActiveSlotId();
      if (currentSlotId !== activeSlotIdRef.current) {
        activeSlotIdRef.current = currentSlotId;
        if (deferredStorageScanTimerRef.current !== null) {
          window.clearTimeout(deferredStorageScanTimerRef.current);
          deferredStorageScanTimerRef.current = null;
        }
        setQueue([]);
        activeRef.current = null;
        setActive(null);
        const statuses = getAllAchievementStatuses();
        const baseline = new Set(
          statuses.filter((s) => s.unlocked).map((s) => s.def.id)
        );
        seenRef.current = baseline;
        if (hasAnyPopulatedSaveSlot() && getActiveSaveSlotMeta().empty === false) {
          writeSeenUnlockedIds(baseline);
        }
        return;
      }

      const statuses = getAllAchievementStatuses();
      const unlockedDefs = statuses.filter((s) => s.unlocked).map((s) => s.def);

      if (seenRef.current === null) {
        const stored = readSeenUnlockedIds();
        if (stored === null) {
          // First run on this browser: baseline existing unlocks silently.
          const initial = new Set(unlockedDefs.map((d) => d.id));
          seenRef.current = initial;
          if (hasAnyPopulatedSaveSlot() && getActiveSaveSlotMeta().empty === false) {
            writeSeenUnlockedIds(initial);
          }
          return;
        }
        seenRef.current = stored;
      }

      const newlyUnlocked: TownAchievementDef[] = [];
      for (const def of unlockedDefs) {
        if (!seenRef.current.has(def.id)) {
          seenRef.current.add(def.id);
          newlyUnlocked.push(def);
        }
      }

      if (newlyUnlocked.length > 0) {
        writeSeenUnlockedIds(seenRef.current);
        enqueueToast(newlyUnlocked);
        void syncAchievementsToSteam();
      }
    } catch {
      // Never disrupt gameplay if storage is unavailable.
    }
  }, [enqueueToast]);

  useEffect(() => {
    scanAchievements();

    const cancelDeferredStorageScan = () => {
      if (deferredStorageScanTimerRef.current !== null) {
        window.clearTimeout(deferredStorageScanTimerRef.current);
        deferredStorageScanTimerRef.current = null;
      }
    };

    const handleTrigger = () => scanAchievements();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.storageArea && ev.storageArea !== window.localStorage) {
        return;
      }
      if (
        ev.key === 'furry_town_active_slot_v1' ||
        ev.key === null ||
        ev.key === SEEN_UNLOCKED_STORAGE_KEY
      ) {
        if (ev.key === 'furry_town_active_slot_v1' || ev.key === null) {
          cancelDeferredStorageScan();
          activeSlotIdRef.current = getActiveSlotId();
          setQueue([]);
          activeRef.current = null;
          setActive(null);
        }
        try {
          const stored = readSeenUnlockedIds();
          const statuses = getAllAchievementStatuses();
          const baseline = new Set<string>(stored ?? []);
          for (const status of statuses) {
            if (status.unlocked) {
              baseline.add(status.def.id);
            }
          }
          seenRef.current = baseline;
        } catch {
          seenRef.current = readSeenUnlockedIds() ?? new Set();
        }
        return;
      }
      cancelDeferredStorageScan();
      deferredStorageScanTimerRef.current = window.setTimeout(() => {
        deferredStorageScanTimerRef.current = null;
        scanAchievements();
      }, 0);
    };
    const handleSaveSlotChanged = () => {
      cancelDeferredStorageScan();
      activeSlotIdRef.current = getActiveSlotId();
      setQueue([]);
      activeRef.current = null;
      setActive(null);
      try {
        const statuses = getAllAchievementStatuses();
        const baseline = new Set(
          statuses.filter((s) => s.unlocked).map((s) => s.def.id)
        );
        seenRef.current = baseline;
        if (hasAnyPopulatedSaveSlot() && getActiveSaveSlotMeta().empty === false) {
          writeSeenUnlockedIds(baseline);
        }
      } catch {
        seenRef.current = new Set();
      }
    };
    const handlePreview = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<TownAchievementDef> | undefined>).detail;
      const previewDef: TownAchievementDef = {
        id: detail?.id || `preview_${Date.now()}`,
        category: detail?.category || 'arcade',
        emoji: '',
        title: detail?.title || '福瑞小镇成就大师',
        desc: detail?.desc || '在小镇荣誉殿堂领取丰厚蜜罐币奖励！',
        rewardCoins: detail?.rewardCoins ?? 120,
        target: 1,
        getProgress: () => 1,
      };
      enqueueToast([previewDef]);
    };

    window.addEventListener('dongdong:coins-changed', handleTrigger);
    window.addEventListener('dongdong:friend-bond-changed', handleTrigger);
    window.addEventListener('dongdong:equipped-title-changed', handleTrigger);
    window.addEventListener('dongdong:achievement-check', handleTrigger);
    window.addEventListener('dongdong:photo-album-changed', handleTrigger);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('dongdong:achievement-toast-preview', handlePreview);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        scanAchievements();
      }
    }, 2600);

    return () => {
      window.removeEventListener('dongdong:coins-changed', handleTrigger);
      window.removeEventListener('dongdong:friend-bond-changed', handleTrigger);
      window.removeEventListener('dongdong:equipped-title-changed', handleTrigger);
      window.removeEventListener('dongdong:achievement-check', handleTrigger);
      window.removeEventListener('dongdong:photo-album-changed', handleTrigger);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('dongdong:achievement-toast-preview', handlePreview);
      window.clearInterval(intervalId);
      cancelDeferredStorageScan();
    };
  }, [enqueueToast, scanAchievements]);

  // Dequeue next achievement toast one by one
  useEffect(() => {
    if (active || queue.length === 0) return;
    const [next, ...rest] = queue;
    activeRef.current = next;
    setActive(next);
    setQueue(rest);
    soundEngine.playLevelUp();
  }, [active, queue]);

  useEffect(() => {
    if (!active) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      activeRef.current = null;
      setActive(null);
      timerRef.current = null;
    }, TOAST_DURATION_MS);
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [active]);

  const style = active ? resolveToastStyle(active) : null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-achievement-toast="true"
      className="pointer-events-none fixed left-[max(0.75rem,var(--safe-left))] right-[max(0.75rem,var(--safe-right))] top-[max(3.5rem,calc(var(--safe-top)+3rem))] z-[120] flex justify-center sm:left-auto sm:top-[max(3.75rem,calc(var(--safe-top)+3.25rem))] sm:right-[max(1rem,var(--safe-right))] sm:justify-end"
    >
      {active && style && (
        <button
          key={active.id}
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setActive(null);
        }}
        title="点击关闭成就提示"
        style={{
          boxShadow: 'inset 0 0 0 2px #B47A24, 4px 4px 0 #2B1C12',
          borderColor: '#2B1C12',
        }}
        className="editorial-surface px-toast-rise pointer-events-auto relative w-[min(340px,100%)] overflow-hidden border-[3px] bg-[#FFF8EA] p-3 text-left text-[#2B1C12] transition hover:bg-[#FFFDF6]"
      >
        {/* Warm-brass corner rivets */}
        <span className="pointer-events-none absolute top-1.5 left-1.5 h-1 w-1 bg-[#B47A24]" />
        <span className="pointer-events-none absolute top-1.5 right-1.5 h-1 w-1 bg-[#B47A24]" />
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-1 w-1 bg-[#B47A24]/75" />
        <span className="pointer-events-none absolute right-1.5 bottom-1.5 h-1 w-1 bg-[#B47A24]/75" />

        <div className="flex items-start gap-2.5">
          {/* Warm-Oak & Cream-Gold Trophy Emblem Socket */}
          <div
            style={{ borderColor: style.border }}
            className="relative mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center border-2 bg-[#2B1C12] shadow-[inset_2px_2px_0_rgba(255,248,234,0.18),inset_-2px_-2px_0_rgba(0,0,0,0.5)]"
          >
            <PixelUiIcon name="trophy" size={26} />
            <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center border border-[#2B1C12] bg-[#FFF8EA]">
              <PixelUiIcon name={style.icon} size={11} />
            </span>
          </div>

          {/* Achievement Copy (wraps cleanly without truncation) */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span
                style={{ color: style.accent }}
                className="text-[11px] font-black tracking-wide"
              >
                成就解锁 · {style.label}
              </span>
              <span className="inline-flex shrink-0 items-center gap-0.5 border border-[#B47A24] bg-[#2B1C12] px-1.5 py-0.5 text-[11px] font-black text-[#FFF8EA]">
                +{active.rewardCoins}
                <PixelUiIcon name="honey" size={11} />
              </span>
            </div>
            <div className="mt-1 text-[13px] leading-snug font-black break-words text-[#2B1C12]">
              {active.title}
            </div>
            <div className="mt-0.5 text-[11px] leading-relaxed font-semibold break-words text-[#5C3D24]">
              {active.desc}
            </div>
          </div>
        </div>

        {/* Animated Pixel Countdown Bar */}
        <div className="mt-2.5 h-1.5 w-full border border-[#2B1C12]/35 bg-[#EBDDC0]">
          <div
            style={
              {
                backgroundColor: style.bar,
                '--px-toast-duration': `${TOAST_DURATION_MS}ms`,
              } as CSSProperties
            }
            className="px-toast-drain h-full w-full"
          />
        </div>
      </button>
      )}
    </div>
  );
}

export default SteamAchievementToast;
