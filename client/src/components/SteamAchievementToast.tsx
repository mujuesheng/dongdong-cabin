import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getAllAchievementStatuses,
  type AchievementCategory,
  type TownAchievementDef,
} from '../lib/townAchievements';
import { soundEngine } from '../lib/sound';
import { syncAchievementsToSteam } from '../lib/steamBridge';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

const SEEN_UNLOCKED_STORAGE_KEY = 'dongdong_seen_unlocked_ach_v1';
const TOAST_DURATION_MS = 5600;

const CATEGORY_TOAST_STYLE: Record<
  AchievementCategory,
  { label: string; icon: PixelUiIconName; border: string; accent: string; glow: string }
> = {
  life: {
    label: '休闲生活成就',
    icon: 'spring',
    border: '#4ade80',
    accent: '#86efac',
    glow: 'rgba(74, 222, 128, 0.28)',
  },
  dungeon: {
    label: '地牢肉鸽成就',
    icon: 'sword',
    border: '#c084fc',
    accent: '#e9d5ff',
    glow: 'rgba(192, 132, 252, 0.30)',
  },
  dorm: {
    label: '宿舍防线成就',
    icon: 'door',
    border: '#818cf8',
    accent: '#c7d2fe',
    glow: 'rgba(129, 140, 248, 0.28)',
  },
  arcade: {
    label: '游艺大师成就',
    icon: 'arcade',
    border: '#fbbf24',
    accent: '#fde68a',
    glow: 'rgba(251, 191, 36, 0.32)',
  },
};

// Town-wide economy/collection achievements stored under the legacy 'dorm' bucket
// should always announce as 福瑞小镇成就 when unlocked in outdoor/hot-spring/tavern scenes.
const TOWN_GENERAL_ACHIEVEMENT_IDS = new Set<string>([
  'dorm_honey_collector',
  'dorm_gacha_player',
]);

function resolveToastStyle(def: TownAchievementDef) {
  if (TOWN_GENERAL_ACHIEVEMENT_IDS.has(def.id)) {
    return {
      label: '福瑞小镇成就',
      icon: (def.id === 'dorm_honey_collector' ? 'honey' : 'sparkle') as PixelUiIconName,
      border: '#fbbf24',
      accent: '#fde68a',
      glow: 'rgba(251, 191, 36, 0.30)',
    };
  }
  return CATEGORY_TOAST_STYLE[def.category] ?? CATEGORY_TOAST_STYLE.arcade;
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
  const seenRef = useRef<Set<string> | null>(null);
  const timerRef = useRef<number | null>(null);

  const enqueueToast = useCallback((defs: TownAchievementDef[]) => {
    if (defs.length === 0) return;
    setQueue((prev) => {
      const existingIds = new Set(prev.map((d) => d.id));
      const fresh = defs.filter((d) => !existingIds.has(d.id));
      return fresh.length > 0 ? [...prev, ...fresh] : prev;
    });
  }, []);

  const scanAchievements = useCallback(() => {
    try {
      const statuses = getAllAchievementStatuses();
      const unlockedDefs = statuses.filter((s) => s.unlocked).map((s) => s.def);

      if (seenRef.current === null) {
        const stored = readSeenUnlockedIds();
        if (stored === null) {
          // First run on this browser: baseline existing unlocks silently.
          const initial = new Set(unlockedDefs.map((d) => d.id));
          seenRef.current = initial;
          writeSeenUnlockedIds(initial);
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

    const handleTrigger = () => scanAchievements();
    const handleSaveSlotChanged = () => {
      seenRef.current = null;
      setQueue([]);
      setActive(null);
      scanAchievements();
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
    window.addEventListener('storage', handleTrigger);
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
      window.removeEventListener('storage', handleTrigger);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('dongdong:achievement-toast-preview', handlePreview);
      window.clearInterval(intervalId);
    };
  }, [enqueueToast, scanAchievements]);

  // Dequeue next achievement toast one by one
  useEffect(() => {
    if (active || queue.length === 0) return;
    const [next, ...rest] = queue;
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

  if (!active) return null;

  const style = resolveToastStyle(active);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-3 left-1/2 z-[120] flex max-w-[calc(100vw-24px)] -translate-x-1/2 flex-col items-center sm:bottom-4"
    >
      <button
        key={active.id}
        type="button"
        onClick={() => {
          soundEngine.playClick();
          setActive(null);
        }}
        title="点击关闭成就提示"
        style={{
          boxShadow: `0 0 0 2px #140d1f, 0 0 22px ${style.glow}, 4px 4px 0 #140d1f`,
          borderColor: style.border,
        }}
        className="px-toast-rise pointer-events-auto relative w-[min(312px,calc(100vw-24px))] overflow-hidden border-2 bg-[#1a1226]/95 p-2.5 text-left text-[#fffbeb] transition hover:brightness-110"
      >
        {/* Pixel gold corner rivets */}
        <span className="pointer-events-none absolute top-1 left-1 h-1 w-1 bg-[#fde047]" />
        <span className="pointer-events-none absolute top-1 right-1 h-1 w-1 bg-[#fde047]" />
        <span className="pointer-events-none absolute bottom-1.5 left-1 h-1 w-1 bg-[#fde047]/70" />
        <span className="pointer-events-none absolute right-1 bottom-1.5 h-1 w-1 bg-[#fde047]/70" />

        <div className="flex items-center gap-2.5">
          {/* Gilded 16-bit Trophy Emblem Socket */}
          <div
            style={{ borderColor: style.border }}
            className="relative flex h-11 w-11 shrink-0 items-center justify-center border-2 bg-[#2b1a3d] shadow-[inset_2px_2px_0_rgba(255,255,255,0.2),inset_-2px_-2px_0_rgba(0,0,0,0.65)]"
          >
            <PixelUiIcon name="trophy" size={26} />
            <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center border border-[#140d1f] bg-[#1a1226]">
              <PixelUiIcon name={style.icon} size={11} />
            </span>
          </div>

          {/* Achievement Copy */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span
                style={{ color: style.accent }}
                className="text-[10px] font-black tracking-wider uppercase"
              >
                成就解锁 · {style.label}
              </span>
              <span className="inline-flex shrink-0 items-center gap-0.5 border border-[#f59e0b]/70 bg-[#451a03]/85 px-1.5 py-0.5 text-[10px] font-black text-[#fde047]">
                +{active.rewardCoins}
                <PixelUiIcon name="honey" size={10} />
              </span>
            </div>
            <div className="mt-0.5 truncate text-[13px] font-black text-white">
              {active.title}
            </div>
            <div className="mt-0.5 line-clamp-1 text-[10px] font-bold text-[#e2d9f3]/80">
              {active.desc}
            </div>
          </div>
        </div>

        {/* Animated Pixel Countdown Bar */}
        <div className="mt-2 h-1 w-full bg-black/55">
          <div
            style={{
              backgroundColor: style.border,
              transformOrigin: 'left center',
              animation: `steamToastDrain ${TOAST_DURATION_MS}ms linear forwards`,
            }}
            className="h-full w-full"
          />
        </div>
      </button>
    </div>
  );
}

export default SteamAchievementToast;
