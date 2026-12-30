import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { soundEngine } from '../lib/sound';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { FRIEND_BOND_CHANGED_EVENT } from '../lib/friendBonding';
import { getTownHoneyCoins } from '../lib/townEconomy';
import {
  DAILY_LOOP_COMBO_TIERS,
  DAILY_LOOP_PILLAR_LABELS,
  GAMEPLAY_LOOP_CHANGED_EVENT,
  claimDailyLoopComboBonus,
  getActiveTownBonusesSummary,
  getDailyLoopStreakSummary,
  type DailyLoopPillarId,
  type DailyLoopStreakSummary,
  type TownActiveBonusItem,
  type TownActiveBonusSource,
} from '../lib/townGameplayLoop';
import {
  claimDailyGrandChest,
  claimDailyQuest,
  getDailyQuestBonusBreakdown,
  loadDailyQuestBoard,
  type DailyQuestAction,
  type DailyQuestBoardState,
  type DailyQuestBonusBreakdown,
  type DailyQuestMetricKey,
  type DailyQuestStatus,
} from '../lib/townQuests';
import type { WorldZone } from '../lib/world';
import { EDITION } from '../lib/editionConfig';

export interface DailyQuestsModalProps {
  open: boolean;
  onClose: () => void;
  onJumpZone?: (zone: WorldZone) => void;
  onOpenAction?: (action: DailyQuestAction) => void;
}

interface RewardToast {
  id: number;
  title: string;
  coins: number;
  isGrand?: boolean;
  isError?: boolean;
}

const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

const DAILY_LOOP_PILLARS: readonly {
  readonly id: DailyLoopPillarId;
  readonly icon: PixelUiIconName;
}[] = [
  { id: 'fishing', icon: 'compass' },
  { id: 'cooking', icon: 'sun' },
  { id: 'flower', icon: 'spring' },
  { id: 'friend_gift', icon: 'heart' },
  { id: 'dungeon', icon: 'sword' },
  { id: 'arcade', icon: 'arcade' },
  { id: 'explore', icon: 'map' },
  { id: 'daily_quest', icon: 'notes' },
] as const;

const BONUS_SOURCE_ICON: Readonly<Record<TownActiveBonusSource, PixelUiIconName>> = {
  prosperity: 'crown',
  keepsake: 'heart',
  fortune: 'fortune',
  streak: 'star',
};

const BONUS_SOURCE_TAG: Readonly<Record<TownActiveBonusSource, string>> = {
  prosperity: '繁荣',
  keepsake: '信物',
  fortune: '御神签',
  streak: '连环',
};

function formatDateLabel(dateKey: string): string {
  const parts = dateKey.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateKey;
  }
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const weekday = WEEKDAY_ZH[dt.getDay()] ?? '';
  return `${String(m).padStart(2, '0')}月${String(d).padStart(2, '0')}日 · ${weekday}`;
}

// ---------------------------------------------------------------------------
// Crisp Pixel SVG Illustrations (shapeRendering="crispEdges", zero blur)
// ---------------------------------------------------------------------------

function QuestPixelBadge({
  metric,
  claimed,
}: {
  metric: DailyQuestMetricKey;
  claimed: boolean;
}) {
  const dim = claimed ? 0.88 : 1;

  return (
    <svg
      viewBox="0 0 16 16"
      width={26}
      height={26}
      shapeRendering="crispEdges"
      className="shrink-0"
      style={{ opacity: dim }}
      aria-hidden="true"
    >
      {metric === 'fishCaught' && (
        <>
          <rect x="2" y="11" width="12" height="3" fill="#38bdf8" />
          <rect x="4" y="12" width="3" height="1" fill="#e0f2fe" />
          <rect x="10" y="12" width="2" height="1" fill="#e0f2fe" />
          <rect x="3" y="5" width="7" height="5" fill="#f97316" />
          <rect x="4" y="4" width="5" height="1" fill="#fb923c" />
          <rect x="10" y="5" width="2" height="2" fill="#f97316" />
          <rect x="12" y="4" width="2" height="4" fill="#ea580c" />
          <rect x="10" y="8" width="2" height="2" fill="#ea580c" />
          <rect x="5" y="6" width="1" height="1" fill="#1e293b" />
          <rect x="6" y="7" width="3" height="1" fill="#fed7aa" />
        </>
      )}

      {metric === 'farmHarvests' && (
        <>
          <rect x="2" y="11" width="12" height="3" fill="#92400e" />
          <rect x="3" y="10" width="10" height="1" fill="#b45309" />
          <rect x="4" y="4" width="3" height="6" fill="#f97316" />
          <rect x="5" y="2" width="2" height="2" fill="#22c55e" />
          <rect x="8" y="5" width="4" height="5" fill="#f43f5e" />
          <rect x="9" y="3" width="2" height="2" fill="#16a34a" />
          <rect x="9" y="7" width="1" height="1" fill="#fef08a" />
          <rect x="11" y="8" width="1" height="1" fill="#fef08a" />
        </>
      )}

      {metric === 'petCare' && (
        <>
          <rect x="3" y="3" width="3" height="3" fill="#f43f5e" />
          <rect x="10" y="3" width="3" height="3" fill="#f43f5e" />
          <rect x="6" y="2" width="4" height="3" fill="#fb7185" />
          <rect x="4" y="7" width="8" height="6" fill="#f59e0b" />
          <rect x="5" y="6" width="6" height="1" fill="#fbbf24" />
          <rect x="5" y="13" width="6" height="1" fill="#d97706" />
          <rect x="6" y="9" width="4" height="2" fill="#fef3c7" />
          <rect x="7" y="8" width="2" height="1" fill="#fef3c7" />
        </>
      )}

      {metric === 'cookedDishes' && (
        <>
          <rect x="5" y="2" width="1" height="3" fill="#fde68a" />
          <rect x="8" y="1" width="1" height="4" fill="#fef3c7" />
          <rect x="11" y="2" width="1" height="3" fill="#fde68a" />
          <rect x="3" y="6" width="10" height="2" fill="#fb923c" />
          <rect x="2" y="8" width="12" height="5" fill="#b45309" />
          <rect x="1" y="8" width="1" height="2" fill="#78350f" />
          <rect x="14" y="8" width="1" height="2" fill="#78350f" />
          <rect x="4" y="13" width="8" height="2" fill="#78350f" />
          <rect x="4" y="9" width="3" height="1" fill="#fcd34d" />
        </>
      )}

      {metric === 'hotSpringSoaks' && (
        <>
          <rect x="5" y="2" width="1" height="3" fill="#f9a8d4" />
          <rect x="8" y="1" width="1" height="4" fill="#fbcfe8" />
          <rect x="11" y="2" width="1" height="3" fill="#f9a8d4" />
          <rect x="2" y="7" width="12" height="6" fill="#38bdf8" />
          <rect x="1" y="8" width="2" height="5" fill="#78716c" />
          <rect x="13" y="8" width="2" height="5" fill="#78716c" />
          <rect x="2" y="12" width="12" height="2" fill="#57534e" />
          <rect x="6" y="7" width="4" height="3" fill="#fde047" />
          <rect x="9" y="8" width="2" height="1" fill="#f97316" />
          <rect x="7" y="6" width="2" height="1" fill="#f472b6" />
        </>
      )}

      {metric === 'gachaSpins' && (
        <>
          <rect x="4" y="2" width="8" height="6" fill="#c084fc" />
          <rect x="5" y="1" width="6" height="1" fill="#e9d5ff" />
          <rect x="5" y="3" width="2" height="2" fill="#ffffff" />
          <rect x="3" y="7" width="10" height="2" fill="#facc15" />
          <rect x="4" y="9" width="8" height="5" fill="#ec4899" />
          <rect x="5" y="14" width="6" height="1" fill="#be185d" />
          <rect x="7" y="7" width="2" height="2" fill="#ffffff" />
        </>
      )}

      {metric === 'flowerDiscoveries' && (
        <>
          <rect x="7" y="8" width="2" height="6" fill="#16a34a" />
          <rect x="5" y="10" width="2" height="2" fill="#22c55e" />
          <rect x="9" y="10" width="2" height="2" fill="#22c55e" />
          <rect x="6" y="2" width="4" height="2" fill="#f472b6" />
          <rect x="6" y="6" width="4" height="2" fill="#f472b6" />
          <rect x="4" y="4" width="2" height="2" fill="#ec4899" />
          <rect x="10" y="4" width="2" height="2" fill="#ec4899" />
          <rect x="6" y="4" width="4" height="2" fill="#fde047" />
          <rect x="5" y="13" width="6" height="2" fill="#b45309" />
        </>
      )}

      {metric === 'photoAlbum' && (
        <>
          <rect x="5" y="3" width="4" height="2" fill="#78350f" />
          <rect x="2" y="5" width="12" height="8" fill="#475569" />
          <rect x="3" y="6" width="10" height="6" fill="#cbd5e1" />
          <rect x="6" y="7" width="4" height="4" fill="#0f172a" />
          <rect x="7" y="8" width="2" height="2" fill="#38bdf8" />
          <rect x="11" y="6" width="2" height="1" fill="#facc15" />
          <rect x="4" y="6" width="1" height="1" fill="#ef4444" />
        </>
      )}

      {metric === 'arcadeExplore' && (
        <>
          {/* Exploration sparkle star */}
          <rect x="12" y="1" width="1" height="5" fill="#fde047" />
          <rect x="10" y="3" width="5" height="1" fill="#fde047" />
          <rect x="12" y="3" width="1" height="1" fill="#ffffff" />
          {/* Arcade joystick knob & shaft */}
          <rect x="4" y="2" width="4" height="4" fill="#f43f5e" />
          <rect x="5" y="3" width="1" height="1" fill="#fecdd3" />
          <rect x="5" y="6" width="2" height="3" fill="#cbd5e1" />
          {/* Control deck & buttons */}
          <rect x="2" y="9" width="12" height="5" fill="#4338ca" />
          <rect x="3" y="8" width="10" height="1" fill="#6366f1" />
          <rect x="2" y="13" width="12" height="1" fill="#312e81" />
          <rect x="4" y="10" width="4" height="2" fill="#1e1b4b" />
          <rect x="9" y="10" width="2" height="2" fill="#facc15" />
          <rect x="11" y="9" width="2" height="2" fill="#38bdf8" />
        </>
      )}

      {metric === 'dungeon' && (
        <>
          {/* Diagonal sword behind kite shield */}
          <rect x="2" y="2" width="2" height="2" fill="#f8fafc" />
          <rect x="3" y="3" width="2" height="2" fill="#cbd5e1" />
          <rect x="11" y="11" width="1" height="1" fill="#fbbf24" />
          <rect x="12" y="10" width="1" height="1" fill="#fde047" />
          <rect x="10" y="12" width="1" height="1" fill="#d97706" />
          <rect x="12" y="12" width="1" height="1" fill="#92400e" />
          <rect x="13" y="13" width="1" height="1" fill="#fde047" />
          {/* Abyssal kite shield */}
          <rect x="4" y="3" width="8" height="1" fill="#fde047" />
          <rect x="4" y="4" width="1" height="6" fill="#fbbf24" />
          <rect x="11" y="4" width="1" height="6" fill="#d97706" />
          <rect x="5" y="4" width="6" height="6" fill="#7c3aed" />
          <rect x="5" y="10" width="6" height="2" fill="#6d28d9" />
          <rect x="6" y="12" width="4" height="2" fill="#5b21b6" />
          <rect x="7" y="14" width="2" height="1" fill="#4c1d95" />
          {/* Shield golden crest */}
          <rect x="7" y="5" width="2" height="5" fill="#fef08a" />
          <rect x="6" y="6" width="4" height="2" fill="#fde047" />
        </>
      )}
    </svg>
  );
}

function PixelGrandChestSvg({
  state,
}: {
  state: 'locked' | 'ready' | 'claimed';
}) {
  const lidColor =
    state === 'locked' ? '#92400e' : state === 'ready' ? '#d97706' : '#b45309';
  const bodyColor =
    state === 'locked' ? '#78350f' : state === 'ready' ? '#b45309' : '#92400e';
  const trimColor = state === 'locked' ? '#d6b384' : '#fde047';

  return (
    <svg
      viewBox="0 0 20 20"
      width={36}
      height={36}
      shapeRendering="crispEdges"
      className="shrink-0"
      aria-hidden="true"
    >
      {/* Sparkles when ready or claimed */}
      {state !== 'locked' && (
        <>
          <rect x="2" y="2" width="2" height="2" fill="#fef08a" />
          <rect x="16" y="1" width="2" height="2" fill="#fde047" />
          <rect x="9" y="1" width="2" height="2" fill="#ffffff" />
        </>
      )}

      {state === 'claimed' ? (
        <>
          {/* Open Lid */}
          <rect x="3" y="3" width="14" height="3" fill={lidColor} />
          <rect x="3" y="3" width="14" height="1" fill={trimColor} />
          {/* Glowing Golden Interior */}
          <rect x="4" y="6" width="12" height="4" fill="#fef08a" />
          <rect x="6" y="7" width="3" height="2" fill="#f59e0b" />
          <rect x="11" y="7" width="3" height="2" fill="#f59e0b" />
          <rect x="9" y="6" width="2" height="2" fill="#ffffff" />
          {/* Chest Body */}
          <rect x="2" y="10" width="16" height="7" fill={bodyColor} />
          <rect x="2" y="10" width="16" height="1" fill={trimColor} />
          <rect x="2" y="16" width="16" height="1" fill="#451a03" />
          <rect x="3" y="10" width="2" height="7" fill={trimColor} />
          <rect x="15" y="10" width="2" height="7" fill={trimColor} />
          <rect x="9" y="11" width="2" height="2" fill="#fef08a" />
        </>
      ) : (
        <>
          {/* Closed Chest Crown Lid */}
          <rect x="3" y="5" width="14" height="5" fill={lidColor} />
          <rect x="4" y="4" width="12" height="1" fill={trimColor} />
          <rect x="3" y="5" width="2" height="5" fill={trimColor} />
          <rect x="15" y="5" width="2" height="5" fill={trimColor} />
          {/* Chest Body */}
          <rect x="2" y="10" width="16" height="7" fill={bodyColor} />
          <rect x="2" y="9" width="16" height="2" fill={trimColor} />
          <rect x="3" y="11" width="2" height="6" fill={trimColor} />
          <rect x="15" y="11" width="2" height="6" fill={trimColor} />
          <rect x="2" y="16" width="16" height="1" fill="#451a03" />
          {/* Center Clasp */}
          <rect x="8" y="8" width="4" height="5" fill="#fbbf24" />
          <rect x="9" y="9" width="2" height="2" fill="#451a03" />
          <rect x="9" y="11" width="2" height="1" fill="#fef08a" />
        </>
      )}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Main Guild Notice Board Modal
// ---------------------------------------------------------------------------

export function DailyQuestsModal({
  open,
  onClose,
  onJumpZone,
  onOpenAction,
}: DailyQuestsModalProps) {
  const [board, setBoard] = useState<DailyQuestBoardState>(() =>
    loadDailyQuestBoard()
  );
  const [loopSummary, setLoopSummary] = useState<DailyLoopStreakSummary>(() =>
    getDailyLoopStreakSummary()
  );
  const [bonusBreakdown, setBonusBreakdown] = useState<DailyQuestBonusBreakdown>(() =>
    getDailyQuestBonusBreakdown()
  );
  const [activeBonuses, setActiveBonuses] = useState<TownActiveBonusItem[]>(() =>
    getActiveTownBonusesSummary()
  );
  const [honeyCoins, setHoneyCoins] = useState<number>(() =>
    getTownHoneyCoins()
  );
  const [recentClaimId, setRecentClaimId] = useState<string | null>(null);
  const [toast, setToast] = useState<RewardToast | null>(null);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const refreshBoard = useCallback(() => {
    setBoard(loadDailyQuestBoard());
    setLoopSummary(getDailyLoopStreakSummary());
    setBonusBreakdown(getDailyQuestBonusBreakdown());
    setActiveBonuses(getActiveTownBonusesSummary());
    setHoneyCoins(getTownHoneyCoins());
  }, []);

  const clearTransientTimers = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
  }, []);

  // Refresh live progress on open and on storage/focus/coins changes; clear timers on close
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      clearTransientTimers();
      setToast(null);
      setRecentClaimId(null);
      return;
    }
    refreshBoard();

    const handleSync = () => {
      refreshBoard();
    };
    const handleSlotChanged = () => {
      clearTransientTimers();
      setToast(null);
      setRecentClaimId(null);
      refreshBoard();
    };
    window.addEventListener('storage', handleSync);
    window.addEventListener('focus', handleSync);
    window.addEventListener('dongdong:coins-changed', handleSync);
    window.addEventListener('dongdong:photo-album-changed', handleSync);
    window.addEventListener('dongdong:pet-bond-changed', handleSync);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, handleSync);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, handleSync);
    window.addEventListener('furrytown:save-slot-changed', handleSlotChanged);
    return () => {
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('focus', handleSync);
      window.removeEventListener('dongdong:coins-changed', handleSync);
      window.removeEventListener('dongdong:photo-album-changed', handleSync);
      window.removeEventListener('dongdong:pet-bond-changed', handleSync);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, handleSync);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, handleSync);
      window.removeEventListener('furrytown:save-slot-changed', handleSlotChanged);
      clearTransientTimers();
    };
  }, [open, refreshBoard, clearTransientTimers]);

  // Topmost-dialog & fullscreen-first ESC key close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.key === 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        const modalEl = modalRef.current;
        if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          modalEl.removeAttribute('data-px-fullscreen');
          modalEl
            .querySelector<HTMLButtonElement>('.px-fullscreen-btn')
            ?.setAttribute('aria-pressed', 'false');
          soundEngine.playClick();
          window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearTransientTimers();
    };
  }, [clearTransientTimers]);

  const showToast = useCallback(
    (title: string, coins: number, isGrand = false, isError = false) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), title, coins, isGrand, isError });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, isError ? 3600 : 3200);
    },
    []
  );

  const flashCard = useCallback((id: string) => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setRecentClaimId(id);
    flashTimerRef.current = window.setTimeout(() => {
      setRecentClaimId(null);
      flashTimerRef.current = null;
    }, 1100);
  }, []);

  const handleClaimQuest = useCallback(
    (questId: string) => {
      const res = claimDailyQuest(questId);
      if (!res.ok || !res.quest) {
        setBoard(res.board);
        setHoneyCoins(res.coinsTotal);
        if (res.reason === 'already_claimed') {
          return;
        }
        soundEngine.playHurt();
        showToast(
          res.reason === 'storage_failed'
            ? '存档写入失败，未能领取悬赏，请清理存储空间后重试'
            : '该悬赏暂无法领取，请稍后重试',
          0,
          false,
          true
        );
        return;
      }
      soundEngine.playSecretUnlock();
      setBoard(res.board);
      setLoopSummary(getDailyLoopStreakSummary());
      setBonusBreakdown(getDailyQuestBonusBreakdown());
      setActiveBonuses(getActiveTownBonusesSummary());
      setHoneyCoins(res.coinsTotal);
      flashCard(res.quest.id);
      showToast(`已领取「${res.quest.title}」悬赏`, res.coinsEarned, false);
    },
    [flashCard, showToast]
  );

  const handleClaimGrandChest = useCallback(() => {
    const res = claimDailyGrandChest();
    if (!res.ok) {
      setBoard(res.board);
      setHoneyCoins(res.coinsTotal);
      if (res.reason === 'already_claimed') {
        return;
      }
      soundEngine.playHurt();
      showToast(
        res.reason === 'storage_failed'
          ? '存档写入失败，未能开启全勤宝箱，请清理存储空间后重试'
          : '全勤宝箱暂无法开启，请稍后重试',
        0,
        false,
        true
      );
      return;
    }
    soundEngine.playSecretUnlock();
    setBoard(res.board);
    setLoopSummary(getDailyLoopStreakSummary());
    setBonusBreakdown(getDailyQuestBonusBreakdown());
    setActiveBonuses(getActiveTownBonusesSummary());
    setHoneyCoins(res.coinsTotal);
    flashCard('__grand_chest__');
    showToast('今日全勤大满贯宝箱已开启', res.coinsEarned, true);
  }, [flashCard, showToast]);

  const handleClaimComboTier = useCallback(
    (requiredPillars: number) => {
      const res = claimDailyLoopComboBonus(requiredPillars);
      if (!res.ok || !res.tier) {
        setLoopSummary(res.summary);
        setHoneyCoins(res.coinsTotal);
        if (res.reason === 'already_claimed') {
          return;
        }
        soundEngine.playHurt();
        showToast(
          res.reason === 'save_failed'
            ? '存档写入失败，未能领取连击赏金，请清理存储空间后重试'
            : '该连击赏金暂无法领取，请稍后重试',
          0,
          false,
          true
        );
        return;
      }
      soundEngine.playSecretUnlock();
      setLoopSummary(res.summary);
      setBonusBreakdown(getDailyQuestBonusBreakdown());
      setActiveBonuses(getActiveTownBonusesSummary());
      setBoard(loadDailyQuestBoard());
      setHoneyCoins(res.coinsTotal);
      flashCard(`__combo_${res.tier.requiredPillars}__`);
      showToast(
        `已领取「${res.tier.title}」连击赏金`,
        res.coinsEarned,
        res.tier.requiredPillars >= 5
      );
    },
    [flashCard, showToast]
  );

  const handleGoComplete = useCallback(
    (quest: DailyQuestStatus) => {
      soundEngine.playClick();
      onClose();
      if (quest.def.openAction && onOpenAction) {
        onOpenAction(quest.def.openAction);
        return;
      }
      if (onJumpZone) {
        onJumpZone(quest.def.jumpZone);
      }
    },
    [onClose, onJumpZone, onOpenAction]
  );

  const formattedDate = useMemo(
    () => formatDateLabel(board.date),
    [board.date]
  );

  const totalReadyCount =
    board.readyToClaimCount + loopSummary.claimableTiers.length;

  const todayPillarSet = useMemo(
    () => new Set<DailyLoopPillarId>(loopSummary.todayPillars),
    [loopSummary.todayPillars]
  );

  const activeBonusCount = useMemo(
    () => activeBonuses.filter((b) => b.active).length,
    [activeBonuses]
  );

  const bonusPct = Math.max(0, Math.round((bonusBreakdown.totalMult - 1) * 100));
  const comboBonusPct = Math.max(
    0,
    Math.round((loopSummary.effectiveDailyMult - 1) * 100)
  );

  const comboBonusTooltip = useMemo(() => {
    const parts: string[] = [];
    if (loopSummary.prosperityDailyMult > 1) {
      parts.push(
        `庭院喷泉 +${Math.round((loopSummary.prosperityDailyMult - 1) * 100)}%`
      );
    }
    if (loopSummary.streakBonusMult > 1) {
      parts.push(
        `连环 ${loopSummary.streakDays} 天 +${Math.round((loopSummary.streakBonusMult - 1) * 100)}%`
      );
    }
    return parts.length > 0
      ? `日常连携赏金实时加成：${parts.join(' · ')}`
      : '连续每日活跃或建造庭院喷泉可叠加连携赏金加成';
  }, [loopSummary]);

  const bonusBreakdownTooltip = useMemo(() => {
    const parts: string[] = [];
    if (bonusBreakdown.friendPerkMult > 1) {
      parts.push(`萧羽羁绊 +${Math.round((bonusBreakdown.friendPerkMult - 1) * 100)}%`);
    }
    if (bonusBreakdown.prosperityMult > 1) {
      parts.push(`庭院喷泉 +${Math.round((bonusBreakdown.prosperityMult - 1) * 100)}%`);
    }
    if (bonusBreakdown.streakMult > 1) {
      parts.push(
        `连环 ${bonusBreakdown.streakDays} 天 +${Math.round((bonusBreakdown.streakMult - 1) * 100)}%`
      );
    }
    return parts.length > 0
      ? `悬赏与宝箱实时加成：${parts.join(' · ')}`
      : '连续每日活跃、升级萧羽羁绊或建造喷泉可叠加悬赏收益加成';
  }, [bonusBreakdown]);

  const grandChestState: 'locked' | 'ready' | 'claimed' = board.grandChestClaimed
    ? 'claimed'
    : board.grandChestClaimable
      ? 'ready'
      : 'locked';

  const grandChestPct =
    board.quests.length > 0
      ? Math.round((board.claimedCount / board.quests.length) * 100)
      : 0;

  if (!open) return null;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#18120c]/75"
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇每日悬赏任务板' : '东东小镇每日悬赏任务板'}
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Warm Oak Outer Frame + Editorial Cream Paper Daily Quests Board */}
      <div
        ref={modalRef}
        className="px-modal max-h-[94dvh] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full w-full max-w-4xl !bg-[#f8f3e8] !text-[#1f1b16]"
      >
        {/* ==================== Warm Oak Header ==================== */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-5 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name="notes" size={18} />
            <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              <span className="hidden sm:inline">
                {EDITION.isPureGame ? '福瑞小镇' : '东东小镇'} ·{' '}
              </span>
              每日悬赏
            </h2>
            <span className="hidden shrink-0 items-center gap-1 text-[11px] font-bold text-[#f6e6c4]/85 tabular-nums md:inline-flex">
              <span>· {formattedDate}</span>
            </span>
            {totalReadyCount > 0 && (
              <span className="hidden shrink-0 items-center gap-1 text-[11px] font-bold text-[#fde6a8] tabular-nums sm:inline-flex">
                <span>· {totalReadyCount} 项可领</span>
              </span>
            )}
          </div>

          {/* Bonus Readout, Wallet & Close */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {bonusPct > 0 && (
              <span
                title={bonusBreakdownTooltip}
                className="hidden shrink-0 items-center gap-1 text-[11px] font-bold text-[#fde6a8] tabular-nums sm:inline-flex"
              >
                <span>赏金 +{bonusPct}%</span>
              </span>
            )}
            <div className="px-plate inline-flex items-center gap-1 !px-1.5 !py-0.5 text-[11px] tabular-nums sm:!px-2 sm:!py-1">
              <PixelUiIcon name="honey" size={13} />
              <span>{honeyCoins.toLocaleString()}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close"
              aria-label="关闭每日悬赏任务板"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ==================== Editorial Cream Paper Interior ==================== */}
        <div className="editorial-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          <div className="relative z-0 min-h-0 flex-1 space-y-3.5 overflow-y-auto overflow-x-hidden p-3 sm:p-5">
            {/* Calm Reward Confirmation Banner */}
            {toast && (
              <div
                key={toast.id}
                role={toast.isError ? 'alert' : 'status'}
                className={
                  toast.isError
                    ? 'flex items-center justify-between gap-2 border border-[#d69e9e] bg-[#fdf2f2] px-3.5 py-2 text-xs font-semibold text-[#8c1d18]'
                    : 'flex items-center justify-between gap-2 border border-[#b7d8c9] bg-[#e6f2ec] px-3.5 py-2 text-xs font-semibold text-[#154534]'
                }
              >
                <span className="flex items-center gap-2">
                  <PixelUiIcon
                    name={toast.isError ? 'warning' : toast.isGrand ? 'crown' : 'check'}
                    size={14}
                  />
                  <span>{toast.title}</span>
                </span>
                {!toast.isError && (
                  <span className="inline-flex shrink-0 items-center gap-1 font-mono font-semibold text-[#1e6b52] tabular-nums">
                    <span>+{toast.coins}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </span>
                )}
              </div>
            )}

            {/* ==================== 小镇日常连击条 (Daily Loop Streak & 2/3/5-Pillar Combo) ==================== */}
            <section
              aria-label="小镇日常连击条"
              className="space-y-3 border border-[#dfd6c5] bg-[#fffdf8] p-2.5 sm:p-3.5"
            >
              {/* Row 1: Streak Readout + Combo Counter + 2/3/5-Pillar Reward Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 border border-[#d8be90] bg-[#fdf7ea] px-2 py-0.5 text-xs font-semibold text-[#7a4d10] tabular-nums">
                    <PixelUiIcon name="star" size={12} />
                    <span>
                      {loopSummary.streakDays > 0
                        ? `连环 ${loopSummary.streakDays} 天`
                        : '连环待点亮'}
                    </span>
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#1f1b16] tabular-nums">
                    今日 {loopSummary.comboCount} / {DAILY_LOOP_PILLARS.length} 环
                  </span>
                  <span
                    title={comboBonusTooltip}
                    className="hidden text-xs text-[#6b6052] lg:inline"
                  >
                    {comboBonusPct > 0
                      ? `连击与繁荣加成 +${comboBonusPct}%`
                      : '完成 2 / 3 / 5 项不同日常可领额外蜜罐币'}
                  </span>
                </div>

                {/* 2 / 3 / 5-Pillar Combo Tier Claim Chips */}
                <div className="grid w-full min-w-0 grid-cols-3 gap-1 sm:flex sm:w-auto sm:shrink-0 sm:flex-wrap sm:items-center sm:gap-1.5">
                  {DAILY_LOOP_COMBO_TIERS.map((tier) => {
                    const isClaimed = loopSummary.claimedTiers.includes(tier.requiredPillars);
                    const isClaimable =
                      !isClaimed && loopSummary.comboCount >= tier.requiredPillars;
                    const isFlashing = recentClaimId === `__combo_${tier.requiredPillars}__`;
                    const scaledBonus = Math.round(
                      tier.bonusCoins * loopSummary.effectiveDailyMult
                    );

                    if (isClaimed) {
                      return (
                        <span
                          key={tier.requiredPillars}
                          title={`${tier.title}：今日已领取`}
                          className={`inline-flex items-center justify-center gap-1 whitespace-nowrap border border-[#b7d8c9] bg-[#e6f2ec] px-1 py-1 text-[10.5px] font-semibold text-[#175440] sm:px-2 sm:text-[11px] ${
                            isFlashing ? 'ring-1 ring-[#1e6b52]' : ''
                          }`}
                        >
                          <PixelUiIcon name="check" size={11} />
                          <span>{tier.requiredPillars}项已领</span>
                        </span>
                      );
                    }

                    if (isClaimable) {
                      return (
                        <button
                          key={tier.requiredPillars}
                          type="button"
                          onClick={() => handleClaimComboTier(tier.requiredPillars)}
                          title={tier.desc}
                          className="inline-flex cursor-pointer items-center justify-center gap-1 whitespace-nowrap bg-[#8c5a14] px-1 py-1 text-[10.5px] font-semibold text-[#faf6ee] tabular-nums transition-colors hover:bg-[#70470e] sm:px-2.5 sm:text-xs"
                        >
                          <PixelUiIcon name="chest" size={11} />
                          <span>领{tier.requiredPillars}项 +{scaledBonus}</span>
                          <PixelUiIcon name="honey" size={11} />
                        </button>
                      );
                    }

                    return (
                      <span
                        key={tier.requiredPillars}
                        title={`${tier.title}（还差 ${Math.max(1, tier.requiredPillars - loopSummary.comboCount)} 项）：${tier.desc}`}
                        className="inline-flex items-center justify-center gap-1 whitespace-nowrap border border-[#dfd6c5] bg-[#f8f3e8] px-1 py-1 text-[10.5px] font-medium text-[#786c5c] tabular-nums sm:px-2 sm:text-[11px]"
                      >
                        <PixelUiIcon name="lock" size={11} />
                        <span>{tier.requiredPillars}项 +{scaledBonus}</span>
                        <PixelUiIcon name="honey" size={11} />
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Row 2: 8 Daily Loop Pillars Live Tracker */}
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-8">
                {DAILY_LOOP_PILLARS.map((pillar) => {
                  const done = todayPillarSet.has(pillar.id);
                  const label = DAILY_LOOP_PILLAR_LABELS[pillar.id];
                  return (
                    <div
                      key={pillar.id}
                      title={done ? `${label}：今日已点亮` : `${label}：今日尚未完成`}
                      className={`flex items-center justify-center gap-1 border px-1.5 py-1 text-[11px] transition-colors ${
                        done
                          ? 'border-[#b7d8c9] bg-[#e6f2ec] font-semibold text-[#175440]'
                          : 'border-[#e5ddd0] bg-[#f8f3e8] font-medium text-[#786c5c]'
                      }`}
                    >
                      <PixelUiIcon name={done ? 'check' : pillar.icon} size={11} />
                      <span className="truncate">{label}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ==================== 今日小镇收益加持一览 ==================== */}
            <section
              aria-label="今日小镇收益加持一览"
              className="flex flex-col items-stretch gap-2 border border-[#dfd6c5] bg-[#f1eadc] px-2.5 py-2 text-[#1f1b16] sm:flex-row sm:flex-wrap sm:items-center sm:px-3.5"
            >
              <div className="flex shrink-0 items-center gap-1.5 pr-1 text-xs font-semibold text-[#1f1b16]">
                <PixelUiIcon name="sparkle" size={12} />
                <span>今日收益加持</span>
                <span className="font-mono text-[11px] font-semibold text-[#1e6b52] tabular-nums">
                  {activeBonusCount}/{activeBonuses.length} 生效
                </span>
              </div>

              <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:flex-1">
                {activeBonuses.map((bonus) => (
                  <span
                    key={bonus.id}
                    title={`[${BONUS_SOURCE_TAG[bonus.source]}] ${bonus.label}：${bonus.valueText}`}
                    className={`inline-flex max-w-full min-w-0 items-center gap-1 border px-2 py-0.5 text-[11px] tabular-nums ${
                      bonus.active
                        ? 'border-[#b7d8c9] bg-[#e6f2ec] font-semibold text-[#175440]'
                        : 'border-[#dfd6c5] bg-[#fffdf8] font-medium text-[#786c5c]'
                    }`}
                  >
                    <PixelUiIcon name={BONUS_SOURCE_ICON[bonus.source]} size={11} />
                    <span className="truncate">{bonus.label}</span>
                    <span
                      className={`min-w-0 truncate sm:shrink-0 ${
                        bonus.active ? 'text-[#1e6b52]' : 'opacity-80'
                      }`}
                    >
                      {bonus.valueText}
                    </span>
                  </span>
                ))}
              </div>
            </section>

            {/* ==================== 4 Illustrated Warm Paper Bounty Cards ==================== */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {board.quests.map((quest) => {
                const isFlashing = recentClaimId === quest.id;
                const isClaimable = quest.claimable;
                const isClaimed = quest.claimed;
                const displayedReward = isClaimed
                  ? (board.claimedAmounts?.[quest.def.id] ?? quest.def.rewardCoins)
                  : quest.def.rewardCoins;

                return (
                  <article
                    key={quest.id}
                    className={`flex min-w-0 flex-col justify-between border border-l-[3px] p-3.5 transition-colors ${
                      isClaimable
                        ? 'border-[#d8be90] border-l-[#8c5a14] bg-[#fdfaf2]'
                        : isClaimed
                          ? 'border-[#b7d8c9] border-l-[#1e6b52] bg-[#f7faf8]'
                          : 'border-[#dfd6c5] border-l-[#cfc4b0] bg-[#fffdf8]'
                    } ${isFlashing ? 'ring-1 ring-[#1e6b52]' : ''}`}
                  >
                    {/* Top Row: Pixel Illustration + Title + Honey Coin Reward */}
                    <div>
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center border ${
                              isClaimed
                                ? 'border-[#b7d8c9] bg-[#e6f2ec]'
                                : isClaimable
                                  ? 'border-[#d8be90] bg-[#fdf7ea]'
                                  : 'border-[#e5ddd0] bg-[#f8f3e8]'
                            }`}
                          >
                            <QuestPixelBadge
                              metric={quest.def.metric}
                              claimed={isClaimed}
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#786c5c]">
                              <PixelUiIcon name="paw" size={11} />
                              <span>{quest.def.requester}</span>
                            </div>
                            <h3 className="mt-0.5 truncate text-[13.5px] font-bold leading-snug text-[#1f1b16]">
                              {quest.def.title}
                            </h3>
                          </div>
                        </div>

                        {/* Honey Coin Bounty Readout */}
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                            isClaimed
                              ? 'border-[#b7d8c9] bg-[#e6f2ec] text-[#175440]'
                              : 'border-[#d8be90] bg-[#fdf7ea] text-[#7a4d10]'
                          }`}
                        >
                          <span>+{displayedReward}</span>
                          <PixelUiIcon name="honey" size={12} />
                        </span>
                      </div>

                      {/* Quest Description */}
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5c5346]">
                        {quest.def.desc}
                      </p>
                    </div>

                    {/* Progress Bar & Action Footer */}
                    <div className="mt-3 border-t border-[#ebe3d5] pt-2.5">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1 text-[#6b6052]">
                          {isClaimed ? (
                            <>
                              <PixelUiIcon name="check" size={11} />
                              <span className="font-medium text-[#175440]">悬赏已完成</span>
                            </>
                          ) : isClaimable ? (
                            <>
                              <PixelUiIcon name="sparkle" size={11} />
                              <span className="font-medium text-[#8c5a14]">目标达成，可领取赏金</span>
                            </>
                          ) : (
                            <span>当前委托进度</span>
                          )}
                        </span>
                        <span
                          className={`shrink-0 whitespace-nowrap font-mono text-xs font-semibold tabular-nums ${
                            quest.completed
                              ? 'text-[#1e6b52]'
                              : 'text-[#5c5346]'
                          }`}
                        >
                          {quest.progress} / {quest.target}
                        </span>
                      </div>

                      {/* Clean Hairline Progress Bar */}
                      <div className="h-1.5 w-full overflow-hidden bg-[#e5ddd0]">
                        <div
                          className={`h-full transition-all duration-300 ease-out ${
                            isClaimable ? 'bg-[#8c5a14]' : 'bg-[#1e6b52]'
                          }`}
                          style={{ width: `${quest.pct}%` }}
                        />
                      </div>

                      {/* Dynamic Action Button */}
                      <div className="mt-2.5">
                        {isClaimed ? (
                          <div className="flex w-full items-center justify-center gap-1.5 border border-[#b7d8c9] bg-[#e6f2ec] px-3 py-1.5 text-xs font-semibold text-[#175440]">
                            <PixelUiIcon name="check" size={12} />
                            <span>已领奖 (+{displayedReward})</span>
                            <PixelUiIcon name="honey" size={11} />
                          </div>
                        ) : isClaimable ? (
                          <button
                            type="button"
                            onClick={() => handleClaimQuest(quest.id)}
                            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 bg-[#1e6b52] px-3 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                          >
                            <PixelUiIcon name="chest" size={13} />
                            <span>领取 +{quest.def.rewardCoins}</span>
                            <PixelUiIcon name="honey" size={12} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleGoComplete(quest)}
                            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#d8cebc] bg-[#f8f3e8] px-3 py-1.5 text-xs font-medium text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:bg-[#f1eadc]"
                          >
                            <PixelUiIcon name="compass" size={13} />
                            <span>前往 · {quest.def.jumpLabel}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* ==================== 今日全勤大满贯宝箱 ==================== */}
            <div
              className={`border border-l-[3px] p-3.5 transition-colors ${
                recentClaimId === '__grand_chest__' || grandChestState === 'ready'
                  ? 'border-[#d8be90] border-l-[#8c5a14] bg-[#fdf7ea]'
                  : grandChestState === 'claimed'
                    ? 'border-[#b7d8c9] border-l-[#1e6b52] bg-[#f7faf8]'
                    : 'border-[#dfd6c5] border-l-[#cfc4b0] bg-[#fffdf8]'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {/* Pixel Chest Emblem + Info */}
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center border ${
                      grandChestState === 'ready'
                        ? 'border-[#d8be90] bg-[#faefd4]'
                        : grandChestState === 'claimed'
                          ? 'border-[#b7d8c9] bg-[#e6f2ec]'
                          : 'border-[#dfd6c5] bg-[#f1eadc]'
                    }`}
                  >
                    <PixelGrandChestSvg state={grandChestState} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1f1b16]">
                        <PixelUiIcon name="crown" size={14} />
                        <span>今日全勤大满贯宝箱</span>
                      </h3>
                      <span className="inline-flex items-center gap-1 border border-[#d8be90] bg-[#fffdf8] px-2 py-0.5 text-xs font-semibold text-[#7a4d10] tabular-nums">
                        <span>
                          +{board.grandChestClaimed
                            ? (board.grandChestClaimedAmount ?? board.grandChestReward)
                            : board.grandChestReward}
                        </span>
                        <PixelUiIcon name="honey" size={11} />
                      </span>
                      <span className="text-[11px] text-[#786c5c]">
                        次日 00:00 换新
                      </span>
                    </div>

                    <p className="mt-1 truncate text-xs text-[#5c5346]">
                      {grandChestState === 'claimed'
                        ? '今日 4 份居民悬赏已全部完成，大满贯奖励已入账。'
                        : grandChestState === 'ready'
                          ? `全勤已达成，可领取 +${board.grandChestReward} 蜜罐币。`
                          : `领取全部 ${board.quests.length} 份今日悬赏即可开启（还差 ${Math.max(0, board.quests.length - board.claimedCount)} 份）`}
                    </p>

                    {/* Clean Progress Bar */}
                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="h-1.5 flex-1 overflow-hidden bg-[#e5ddd0]">
                        <div
                          className={`h-full transition-all duration-300 ease-out ${
                            grandChestState === 'ready' ? 'bg-[#8c5a14]' : 'bg-[#1e6b52]'
                          }`}
                          style={{ width: `${grandChestPct}%` }}
                        />
                      </div>
                      <span className="shrink-0 whitespace-nowrap font-mono text-xs font-semibold text-[#5c5346] tabular-nums">
                        {board.claimedCount} / {board.quests.length}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Claim / Status Action */}
                <div className="shrink-0 sm:w-44">
                  {grandChestState === 'claimed' ? (
                    <div className="flex w-full items-center justify-center gap-1.5 border border-[#b7d8c9] bg-[#e6f2ec] px-3 py-2 text-xs font-semibold text-[#175440]">
                      <PixelUiIcon name="check" size={13} />
                      <span>今日全勤已领奖</span>
                    </div>
                  ) : grandChestState === 'ready' ? (
                    <button
                      type="button"
                      onClick={handleClaimGrandChest}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 bg-[#8c5a14] px-3 py-2 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#70470e]"
                    >
                      <PixelUiIcon name="crown" size={14} />
                      <span>领取 +{board.grandChestReward}</span>
                      <PixelUiIcon name="honey" size={12} />
                    </button>
                  ) : (
                    <div className="flex w-full items-center justify-center gap-1.5 whitespace-nowrap border border-[#dfd6c5] bg-[#f1eadc] px-3 py-2 text-xs font-medium text-[#6b6052] tabular-nums">
                      <PixelUiIcon name="lock" size={12} />
                      <span>全勤进度 {board.claimedCount}/{board.quests.length}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ==================== Editorial Footer ==================== */}
          <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 border-t-2 border-[#c7b79c] bg-[#e9dfca] px-4 py-2 text-xs text-[#6b6052] shadow-[0_-2px_0_rgba(42,23,11,0.08)] sm:px-5">
            <span className="truncate">
              委托进度随小镇活动实时同步 · 次日 00:00 自动刷新
            </span>
            <span className="hidden shrink-0 font-mono text-[11px] text-[#786c5c] sm:inline [@media(pointer:coarse)]:!hidden">
              Esc 退出全屏 / 关闭
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
