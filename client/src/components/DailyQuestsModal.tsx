import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import { soundEngine } from '../lib/sound';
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
      clearTransientTimers();
      setToast(null);
      setRecentClaimId(null);
      return;
    }
    refreshBoard();

    const handleSync = () => {
      refreshBoard();
    };
    window.addEventListener('storage', handleSync);
    window.addEventListener('focus', handleSync);
    window.addEventListener('dongdong:coins-changed', handleSync);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, handleSync);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, handleSync);
    return () => {
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('focus', handleSync);
      window.removeEventListener('dongdong:coins-changed', handleSync);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, handleSync);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, handleSync);
      clearTransientTimers();
    };
  }, [open, refreshBoard, clearTransientTimers]);

  // Fullscreen-first ESC key close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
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
    (title: string, coins: number, isGrand = false) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), title, coins, isGrand });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3200);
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
      if (!res.ok || !res.quest) return;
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
    if (!res.ok) return;
    soundEngine.playSecretUnlock();
    setBoard(res.board);
    setLoopSummary(getDailyLoopStreakSummary());
    setBonusBreakdown(getDailyQuestBonusBreakdown());
    setActiveBonuses(getActiveTownBonusesSummary());
    setHoneyCoins(res.coinsTotal);
    flashCard('__grand_chest__');
    showToast('今日全勤大满贯宝箱已开启！', res.coinsEarned, true);
  }, [flashCard, showToast]);

  const handleClaimComboTier = useCallback(
    (requiredPillars: number) => {
      const res = claimDailyLoopComboBonus(requiredPillars);
      if (!res.ok || !res.tier) return;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-1.5 sm:p-2.5"
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇每日悬赏任务板' : '东东小镇每日悬赏任务板'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Handcrafted 16-Bit Warm-Oak Guild Notice Board Window */}
      <div ref={modalRef} className="px-modal max-h-[97dvh] w-full max-w-4xl">
        {/* ==================== Single-line Guild Wooden Header ==================== */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon name="notes" size={16} />
            </div>
            <h2 className="truncate text-sm font-black tracking-wide sm:text-[15px]">
              {EDITION.isPureGame ? '福瑞小镇' : '东东小镇'} · 每日悬赏任务板
            </h2>
            <span className="hidden shrink-0 items-center gap-1 border border-[#2a170b]/60 bg-[#3a1f0f]/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#fde59c] md:inline-flex">
              <PixelUiIcon name="clock" size={11} />
              <span>{formattedDate}</span>
            </span>
            {totalReadyCount > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 border-2 border-[#2a170b] bg-[#fae094] px-1.5 py-0.5 text-[10px] font-black tabular-nums text-[#381e0c]">
                <PixelUiIcon name="sparkle" size={11} />
                <span>{totalReadyCount} 项可领</span>
              </span>
            )}
          </div>

          {/* Bonus Chip, Wallet & Close */}
          <div className="flex shrink-0 items-center gap-1.5">
            {bonusPct > 0 && (
              <span
                title={bonusBreakdownTooltip}
                className="hidden shrink-0 items-center gap-1 border-2 border-[#2a170b] bg-[#14532d] px-1.5 py-0.5 text-[10px] font-black tabular-nums text-[#dcfce7] sm:inline-flex"
              >
                <PixelUiIcon name="star" size={11} />
                <span>赏金 +{bonusPct}%</span>
              </span>
            )}
            <div className="px-plate relative py-0.5 text-xs">
              <PixelUiIcon name="honey" size={14} />
              <div className="flex items-baseline gap-1">
                <span className="hidden text-[10px] font-bold opacity-85 sm:inline">蜜罐币</span>
                <span className="font-black tabular-nums">
                  {honeyCoins.toLocaleString()}
                </span>
              </div>
              {toast && (
                <span
                  key={toast.id}
                  className="absolute -bottom-3.5 right-0 inline-flex items-center gap-0.5 border-2 border-[#2a170b] bg-[#fae094] px-1.5 py-0.5 text-[10px] font-black tabular-nums text-[#381e0c] animate-bounce whitespace-nowrap"
                >
                  <span>+{toast.coins}</span>
                  <PixelUiIcon name="honey" size={10} />
                </span>
              )}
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

        {/* ==================== Warm-Oak Corkboard Bounty Surface ==================== */}
        <div
          className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden px-3 py-1.5 text-[#3b210e] sm:px-4 sm:py-2"
          style={{
            backgroundColor: '#e9ce9c',
            backgroundImage:
              'radial-gradient(rgba(92, 48, 16, 0.14) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        >
          {/* Floating Celebration Banner */}
          {toast && (
            <div
              key={toast.id}
              className="px-card !bg-[#fae094] flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-black text-[#381e0c]"
            >
              <span className="flex items-center gap-1.5">
                <PixelUiIcon name={toast.isGrand ? 'crown' : 'sparkle'} size={14} />
                <span>{toast.title}</span>
              </span>
              <span className="px-plate shrink-0 py-0.5 text-xs">
                <span>+{toast.coins}</span>
                <PixelUiIcon name="honey" size={11} />
              </span>
            </div>
          )}

          {/* ==================== 小镇日常连击条 (Daily Loop Streak & 2/3/5-Pillar Combo) ==================== */}
          <section
            aria-label="小镇日常连击条"
            className="border-2 border-[#2a170b] bg-[#462410] px-3 py-1.5 text-[#fde59c] shadow-[inset_0_0_0_1px_#b87c47,3px_3px_0_0_rgba(10,6,4,0.38)]"
          >
            {/* Row 1: Streak Badge + Combo Counter + 1-Click 2/3/5-Pillar Reward Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#fae094] px-2 py-0.5 text-[11px] font-black tabular-nums text-[#381e0c]">
                  <PixelUiIcon name="star" size={12} />
                  <span>
                    {loopSummary.streakDays > 0
                      ? `连环 ${loopSummary.streakDays} 天`
                      : '连环待点亮'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 border border-[#b87c47] bg-[#2e170b] px-1.5 py-0.5 text-[10px] font-black tabular-nums text-[#fff3c4]">
                  <PixelUiIcon name="sparkle" size={11} />
                  <span>今日 {loopSummary.comboCount} / {DAILY_LOOP_PILLARS.length} 环</span>
                </span>
                <span
                  title={comboBonusTooltip}
                  className="hidden text-[11px] font-semibold text-[#fde59c]/90 lg:inline"
                >
                  {comboBonusPct > 0
                    ? `连击/繁荣加成 +${comboBonusPct}% · 串联不同日常领叠加赏金`
                    : '完成 2 / 3 / 5 项不同日常可领额外蜜罐币'}
                </span>
              </div>

              {/* 2 / 3 / 5-Pillar Combo Tier Claim Chips */}
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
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
                        className={`inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#dcfce7] px-2 py-0.5 text-[10px] font-black text-[#166534] ${
                          isFlashing ? 'scale-105' : ''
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
                        className="px-btn px-btn-accent min-h-0 px-2 py-0.5 text-[10px]"
                      >
                        <PixelUiIcon name="chest" size={11} />
                        <span>领{tier.requiredPillars}项 +{scaledBonus}</span>
                        <PixelUiIcon name="honey" size={10} />
                      </button>
                    );
                  }

                  return (
                    <span
                      key={tier.requiredPillars}
                      title={`${tier.title}（还差 ${Math.max(1, tier.requiredPillars - loopSummary.comboCount)} 项）：${tier.desc}`}
                      className="inline-flex items-center gap-1 border border-[#8f5c30] bg-[#2e170b]/90 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#e6c79c]"
                    >
                      <PixelUiIcon name="lock" size={10} />
                      <span>{tier.requiredPillars}项 +{scaledBonus}</span>
                      <PixelUiIcon name="honey" size={10} />
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Row 2: 8 Daily Loop Pillars Live Tracker */}
            <div className="mt-1 grid grid-cols-4 gap-1 sm:grid-cols-8">
              {DAILY_LOOP_PILLARS.map((pillar) => {
                const done = todayPillarSet.has(pillar.id);
                const label = DAILY_LOOP_PILLAR_LABELS[pillar.id];
                return (
                  <div
                    key={pillar.id}
                    title={done ? `${label}：今日已点亮` : `${label}：今日尚未完成`}
                    className={`flex items-center justify-center gap-1 border px-1 py-0.5 text-[10px] font-black transition-colors ${
                      done
                        ? 'border-[#2a170b] bg-[#248f55] text-[#fffbeb] shadow-[inset_0_1px_0_#86efac]'
                        : 'border-[#6b3d1e] bg-[#2e170b]/75 text-[#c7a174]'
                    }`}
                  >
                    <PixelUiIcon name={done ? 'check' : pillar.icon} size={10} />
                    <span className="truncate">{label}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ==================== 今日小镇收益加持一览 (Compact Prosperity / Keepsake / Fortune / Streak Strip) ==================== */}
          <section
            aria-label="今日小镇收益加持一览"
            className="flex flex-wrap items-center gap-1.5 border-2 border-[#2a170b] bg-[#f6e4bc] px-2.5 py-1 text-[#3b210e] shadow-[inset_0_1px_0_#fff7df,2px_2px_0_0_rgba(42,23,11,0.3)]"
          >
            <div className="flex shrink-0 items-center gap-1 pr-1 text-[11px] font-black text-[#3b210e]">
              <PixelUiIcon name="sparkle" size={12} />
              <span>今日小镇收益加持一览</span>
              <span className="border border-[#2a170b] bg-[#fae094] px-1 py-[1px] text-[10px] font-black tabular-nums text-[#381e0c]">
                {activeBonusCount}/{activeBonuses.length} 生效
              </span>
            </div>

            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
              {activeBonuses.map((bonus) => (
                <span
                  key={bonus.id}
                  title={`[${BONUS_SOURCE_TAG[bonus.source]}] ${bonus.label}：${bonus.valueText}`}
                  className={`inline-flex max-w-full items-center gap-1 border px-1.5 py-[2px] text-[10px] font-black tabular-nums ${
                    bonus.active
                      ? 'border-[#2a170b] bg-[#dcfce7] text-[#14532d]'
                      : 'border-[#ba8447] bg-[#fdf5e6]/80 text-[#754a26]'
                  }`}
                >
                  <PixelUiIcon name={BONUS_SOURCE_ICON[bonus.source]} size={10} />
                  <span className="truncate">{bonus.label}</span>
                  <span
                    className={`shrink-0 ${
                      bonus.active ? 'text-[#15803d]' : 'opacity-80'
                    }`}
                  >
                    {bonus.valueText}
                  </span>
                </span>
              ))}
            </div>
          </section>

          {/* 4 Illustrated Parchment Bounty Slips */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {board.quests.map((quest, idx) => {
              const isFlashing = recentClaimId === quest.id;
              const isClaimable = quest.claimable;
              const isClaimed = quest.claimed;
              const displayedReward = isClaimed
                ? (board.claimedAmounts?.[quest.def.id] ?? quest.def.rewardCoins)
                : quest.def.rewardCoins;

              return (
                <article
                  key={quest.id}
                  className={`px-card relative flex min-w-0 flex-col justify-between p-2 transition-transform sm:p-2.5 ${
                    isFlashing
                      ? '!bg-[#fae094] scale-[1.01]'
                      : isClaimable
                        ? '!bg-[#fff4c4] shadow-[inset_0_0_0_2px_#d97706,3px_3px_0_0_#2a170b]'
                        : isClaimed
                          ? '!bg-[#edf7de]'
                          : ''
                  }`}
                >
                  {/* Top Center Pixel Push-Pin */}
                  <span
                    className="pointer-events-none absolute -top-1.5 left-1/2 flex h-3 w-3 -translate-x-1/2 items-center justify-center border-2 border-[#2a170b]"
                    style={{
                      backgroundColor: isClaimed
                        ? '#248f55'
                        : isClaimable
                          ? '#e7a93b'
                          : idx % 2 === 0
                            ? '#dc3b3b'
                            : '#8b5a2b',
                    }}
                  >
                    <span className="h-0.5 w-0.5 bg-white/80" />
                  </span>

                  {/* Top Row: Pixel Illustration + Title + Reward Wax Pill */}
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#2a170b]"
                          style={{
                            backgroundColor: isClaimed
                              ? '#dcfce7'
                              : isClaimable
                                ? '#fae094'
                                : '#f6e6c4',
                          }}
                        >
                          <QuestPixelBadge
                            metric={quest.def.metric}
                            claimed={isClaimed}
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="inline-flex items-center gap-1 border border-[#2a170b]/45 bg-[#f6e6c4] px-1.5 py-[1px] text-[10px] font-black text-[#593318]">
                              <PixelUiIcon name="paw" size={10} />
                              <span>{quest.def.requester}</span>
                            </span>
                          </div>
                          <h3 className="mt-0.5 truncate text-xs font-black leading-snug text-[#2a170b] sm:text-sm">
                            {quest.def.title}
                          </h3>
                        </div>
                      </div>

                      {/* Honey Coin Bounty Tag */}
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 border-2 border-[#2a170b] px-1.5 py-0.5 text-xs font-black tabular-nums ${
                          isClaimed
                            ? 'bg-[#dcfce7] text-[#166534]'
                            : 'bg-[#fae094] text-[#381e0c]'
                        }`}
                      >
                        <span>+{displayedReward}</span>
                        <PixelUiIcon name="honey" size={11} />
                      </span>
                    </div>

                    {/* Parchment Description */}
                    <p className="mt-1 line-clamp-2 text-[11px] font-semibold leading-snug text-[#593318]">
                      {quest.def.desc}
                    </p>
                  </div>

                  {/* Progress Bar & Action Footer */}
                  <div className="mt-1.5 border-t-2 border-dashed border-[#ba8447] pt-1.5">
                    <div className="mb-0.5 flex items-center justify-between text-[10px] font-black">
                      <span className="inline-flex items-center gap-1 text-[#593318]">
                        {isClaimed ? (
                          <>
                            <PixelUiIcon name="check" size={11} />
                            <span>悬赏已完成</span>
                          </>
                        ) : isClaimable ? (
                          <>
                            <PixelUiIcon name="sparkle" size={11} />
                            <span>目标达成，快领赏金！</span>
                          </>
                        ) : (
                          <span>当前委托进度</span>
                        )}
                      </span>
                      <span
                        className={`shrink-0 whitespace-nowrap font-black tabular-nums ${
                          quest.completed
                            ? 'text-[#15803d]'
                            : 'text-[#754a26]'
                        }`}
                      >
                        {quest.progress} / {quest.target}
                      </span>
                    </div>

                    {/* Crisp 16-Bit Segmented Pixel Progress Bar */}
                    <div className="px-bar h-2 w-full">
                      <div
                        className="px-bar-fill transition-all duration-500 ease-out"
                        style={{
                          width: `${quest.pct}%`,
                          backgroundColor: isClaimed
                            ? '#3bb873'
                            : isClaimable
                              ? '#e7a93b'
                              : quest.def.accentColor,
                        }}
                      />
                    </div>

                    {/* Dynamic Action Button */}
                    <div className="mt-1.5">
                      {isClaimed ? (
                        <div className="flex w-full items-center justify-center gap-1.5 border-2 border-[#2a170b] bg-[#dcfce7] px-2.5 py-1 text-xs font-black text-[#166534]">
                          <PixelUiIcon name="check" size={13} />
                          <span>已盖章领奖 (+{displayedReward})</span>
                          <PixelUiIcon name="honey" size={11} />
                        </div>
                      ) : isClaimable ? (
                        <button
                          type="button"
                          onClick={() => handleClaimQuest(quest.id)}
                          className="px-btn px-btn-accent min-h-0 w-full px-2.5 py-1 text-xs"
                        >
                          <PixelUiIcon name="chest" size={13} />
                          <span>领取 +{quest.def.rewardCoins}</span>
                          <PixelUiIcon name="honey" size={12} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleGoComplete(quest)}
                          className="px-btn min-h-0 w-full px-2.5 py-1 text-xs"
                        >
                          <PixelUiIcon name="compass" size={13} />
                          <span>立即前往 · {quest.def.jumpLabel}</span>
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
            className={`border-[3px] border-[#2a170b] px-3 py-2 transition-colors ${
              recentClaimId === '__grand_chest__' || grandChestState === 'ready'
                ? 'bg-[#6b3d1e] text-[#fff4d6] shadow-[inset_0_0_0_2px_#f6cf70,4px_4px_0_0_rgba(10,6,4,0.5)]'
                : grandChestState === 'claimed'
                  ? 'bg-[#1f4f3c] text-[#ecfdf5] shadow-[inset_0_0_0_2px_#8cf0b2,4px_4px_0_0_rgba(10,6,4,0.45)]'
                  : 'bg-[#462410] text-[#fde59c] shadow-[inset_0_0_0_2px_#b87c47,4px_4px_0_0_rgba(10,6,4,0.45)]'
            }`}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {/* Pixel Chest Emblem + Info */}
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#2a170b] ${
                    grandChestState === 'ready'
                      ? 'bg-[#fae094]'
                      : grandChestState === 'claimed'
                        ? 'bg-[#248f55]'
                        : 'bg-[#2a170b]'
                  }`}
                >
                  <PixelGrandChestSvg state={grandChestState} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-black text-[#fff4d6] sm:text-sm">
                      <PixelUiIcon name="crown" size={14} />
                      <span>今日全勤大满贯宝箱</span>
                    </h3>
                    <span className="inline-flex items-center gap-1 border-2 border-[#2a170b] bg-[#fae094] px-1.5 py-[1px] text-[11px] font-black tabular-nums text-[#381e0c]">
                      <span>
                        +{board.grandChestClaimed
                          ? (board.grandChestClaimedAmount ?? board.grandChestReward)
                          : board.grandChestReward}
                      </span>
                      <PixelUiIcon name="honey" size={11} />
                    </span>
                    <span className="text-[10px] font-semibold text-[#fde59c]/85">
                      次日 00:00 换新
                    </span>
                  </div>

                  <p className="mt-0.5 truncate text-[11px] font-semibold text-[#fde59c]">
                    {grandChestState === 'claimed'
                      ? '今日 4 份居民悬赏全部圆满收官，大满贯宝藏已入袋！'
                      : grandChestState === 'ready'
                        ? `全勤达成！点击右侧按钮立即领走 +${board.grandChestReward} 蜜罐币！`
                        : `领取全部 ${board.quests.length} 份今日悬赏即可开启（还差 ${Math.max(0, board.quests.length - board.claimedCount)} 份）`}
                  </p>

                  {/* 4-Step Segmented Pixel Progress Bar */}
                  <div className="mt-1 flex items-center gap-2">
                    <div className="px-bar h-2 flex-1">
                      <div
                        className="px-bar-fill transition-all duration-500 ease-out"
                        style={{
                          width: `${grandChestPct}%`,
                          backgroundColor:
                            grandChestState === 'claimed' ? '#3bb873' : '#f6c953',
                        }}
                      />
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[11px] font-black tabular-nums text-[#fff3c4]">
                      {board.claimedCount} / {board.quests.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Claim / Status Action */}
              <div className="shrink-0 sm:w-44">
                {grandChestState === 'claimed' ? (
                  <div className="flex w-full items-center justify-center gap-1.5 border-2 border-[#2a170b] bg-[#dcfce7] px-3 py-1.5 text-xs font-black text-[#166534]">
                    <PixelUiIcon name="check" size={13} />
                    <span>今日全勤已领奖</span>
                  </div>
                ) : grandChestState === 'ready' ? (
                  <button
                    type="button"
                    onClick={handleClaimGrandChest}
                    className="px-btn px-btn-accent min-h-0 w-full px-3 py-1.5 text-xs"
                  >
                    <PixelUiIcon name="crown" size={14} />
                    <span>领取 +{board.grandChestReward}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </button>
                ) : (
                  <div className="px-plate flex w-full items-center justify-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-xs tabular-nums">
                    <PixelUiIcon name="lock" size={12} />
                    <span>全勤进度 {board.claimedCount}/{board.quests.length}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
