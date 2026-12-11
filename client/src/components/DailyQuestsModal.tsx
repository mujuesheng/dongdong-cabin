import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Compass,
  Crown,
  Gift,
  ScrollText,
  Sparkles,
  X,
} from 'lucide-react';
import { soundEngine } from '../lib/sound';
import { getTownHoneyCoins } from '../lib/townEconomy';
import {
  DAILY_GRAND_CHEST_REWARD,
  claimDailyGrandChest,
  claimDailyQuest,
  loadDailyQuestBoard,
  type DailyQuestAction,
  type DailyQuestBoardState,
  type DailyQuestMetricKey,
  type DailyQuestStatus,
} from '../lib/townQuests';
import type { WorldZone } from '../lib/world';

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

function formatDateLabel(dateKey: string): string {
  const parts = dateKey.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateKey;
  }
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const weekday = WEEKDAY_ZH[dt.getDay()] ?? '';
  return `${y}年${String(m).padStart(2, '0')}月${String(d).padStart(2, '0')}日 · ${weekday}`;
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
      width={36}
      height={36}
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
      width={48}
      height={48}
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
  const [honeyCoins, setHoneyCoins] = useState<number>(() =>
    getTownHoneyCoins()
  );
  const [recentClaimId, setRecentClaimId] = useState<string | null>(null);
  const [toast, setToast] = useState<RewardToast | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const refreshBoard = useCallback(() => {
    setBoard(loadDailyQuestBoard());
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
    return () => {
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('focus', handleSync);
      window.removeEventListener('dongdong:coins-changed', handleSync);
      clearTransientTimers();
    };
  }, [open, refreshBoard, clearTransientTimers]);

  // ESC key close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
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
    setHoneyCoins(res.coinsTotal);
    flashCard('__grand_chest__');
    showToast('今日全勤大满贯宝箱已开启！', res.coinsEarned, true);
  }, [flashCard, showToast]);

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

  const totalDailyCoinPool = useMemo(
    () =>
      board.quests.reduce((sum, q) => sum + q.def.rewardCoins, 0) +
      DAILY_GRAND_CHEST_REWARD,
    [board.quests]
  );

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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="东东小镇每日悬赏任务板"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Warm Stardew Guild Notice Board Wooden Frame */}
      <div
        className="relative w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden border-[5px] border-[#6b3c1b]"
        style={{
          background:
            'linear-gradient(180deg, #5a3116 0%, #48250f 18%, #3a1d0c 100%)',
          boxShadow:
            '0 24px 64px rgba(0,0,0,0.72), inset 0 0 0 2px rgba(244, 198, 122, 0.35)',
        }}
      >
        {/* Decorative Brass Corner Nails */}
        <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#a16207] border border-[#451a03]/60 z-20" />
        <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#a16207] border border-[#451a03]/60 z-20" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#a16207] border border-[#451a03]/60 z-20" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#a16207] border border-[#451a03]/60 z-20" />

        {/* ==================== Guild Wooden Header ==================== */}
        <div
          className="relative shrink-0 px-4 sm:px-6 pt-4 pb-3.5 border-b-[3px] border-[#2d1407]"
          style={{
            background:
              'linear-gradient(135deg, #6d3b19 0%, #522a11 55%, #41200c 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Title Plaque */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-gradient-to-br from-[#fde68a] via-[#f59e0b] to-[#b45309] border-2 border-[#fef3c7] shrink-0">
                <ScrollText className="w-6 h-6 text-[#451a03]" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black tracking-wide text-[#fef3c7]">
                    📜 东东小镇 · 每日悬赏任务板
                  </h2>
                  {board.readyToClaimCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-[#facc15] text-[#451a03] border border-[#fef08a]">
                      <Sparkles className="w-3 h-3" />
                      {board.readyToClaimCount} 项可领取
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#eccca0] mt-0.5">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#fde68a]">
                    <Calendar className="w-3.5 h-3.5 text-[#fbbf24]" />
                    {formattedDate}
                  </span>
                  <span className="hidden sm:inline text-[#d6b384]">•</span>
                  <span className="hidden sm:inline text-[#e7c79a]">
                    今日悬赏池最高{' '}
                    <strong className="text-[#fde047]">
                      +{totalDailyCoinPool} 🍯
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Wallet & Close */}
            <div className="flex items-center gap-2.5 shrink-0">
              <div
                className="relative flex items-center gap-2 px-3 py-1.5 rounded-xl border-2 border-[#d99b26]/85"
                style={{
                  background:
                    'linear-gradient(180deg, #4b240d 0%, #311607 100%)',
                }}
              >
                <span className="text-base leading-none">🍯</span>
                <div className="flex flex-col leading-tight">
                  <span className="text-[10px] font-semibold text-[#fcd34d]/85">
                    蜜罐币
                  </span>
                  <span className="text-sm sm:text-base font-black text-[#fef08a] tabular-nums">
                    {honeyCoins.toLocaleString()}
                  </span>
                </div>
                {toast && (
                  <span
                    key={toast.id}
                    className="absolute -bottom-3 right-1 px-1.5 py-0.5 rounded-md text-[10px] font-black bg-[#facc15] text-[#451a03] border border-[#fef08a] animate-bounce whitespace-nowrap"
                  >
                    +{toast.coins} 🍯
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#2e1408]/90 hover:bg-[#7c2d12] text-[#fde68a] border-2 border-[#b4741a]/75 hover:border-[#fbbf24] transition-colors cursor-pointer"
                aria-label="关闭每日悬赏任务板"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Floating Celebration Banner */}
          {toast && (
            <div
              key={toast.id}
              className="mt-2.5 px-3.5 py-2 rounded-xl border-2 border-[#fde047] bg-[#451a03]/95 text-[#fef3c7] flex items-center justify-between gap-2 text-xs sm:text-sm font-bold animate-in fade-in duration-150"
            >
              <span className="flex items-center gap-1.5">
                <span>{toast.isGrand ? '👑' : '🎉'}</span>
                <span>{toast.title}</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#facc15] text-[#451a03] font-black text-xs shrink-0">
                +{toast.coins} 🍯
              </span>
            </div>
          )}
        </div>

        {/* ==================== Corkboard Bounty Surface ==================== */}
        <div
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4 sm:py-5 space-y-4"
          style={{
            backgroundColor: '#9c6638',
            backgroundImage:
              'radial-gradient(rgba(62, 31, 12, 0.22) 1.25px, transparent 1.25px), linear-gradient(180deg, #a66f3e 0%, #8e592d 100%)',
            backgroundSize: '14px 14px, 100% 100%',
            boxShadow: 'inset 0 6px 18px rgba(34, 15, 5, 0.45)',
          }}
        >
          {/* Guild Notice Sub-ribbon */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#4a2610]/85 border border-[#e6b672]/40 text-xs text-[#fae7c4]">
            <span className="font-semibold">
              📌 今日随机张贴 <strong className="text-[#fde047]">4 份</strong>{' '}
              居民悬赏委托，次日 00:00 自动刷新换新！
            </span>
            <span className="font-bold text-[#fde68a] tabular-nums">
              已领奖 {board.claimedCount} / {board.quests.length}
            </span>
          </div>

          {/* 4 Illustrated Parchment Bounty Slips */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {board.quests.map((quest, idx) => {
              const isFlashing = recentClaimId === quest.id;
              const isClaimable = quest.claimable;
              const isClaimed = quest.claimed;

              return (
                <article
                  key={quest.id}
                  className={`relative min-w-0 rounded-xl border-2 p-3.5 sm:p-4 flex flex-col justify-between transition-all duration-200 ${
                    isFlashing
                      ? 'scale-[1.01] border-[#f59e0b] ring-2 ring-[#fde047]'
                      : isClaimable
                        ? 'border-[#d97706] ring-2 ring-[#fde047]/80'
                        : isClaimed
                          ? 'border-[#86a873]'
                          : 'border-[#c59b6d] hover:border-[#a87948]'
                  }`}
                  style={{
                    background: isClaimed
                      ? 'linear-gradient(180deg, #f3f5e6 0%, #e7edd6 100%)'
                      : isClaimable
                        ? 'linear-gradient(180deg, #fffbe8 0%, #fef0c7 100%)'
                        : 'linear-gradient(180deg, #fcf4e1 0%, #f3e4c2 100%)',
                    boxShadow: '0 6px 14px rgba(45, 20, 7, 0.32)',
                  }}
                >
                  {/* Top Center Wooden Push-Pin */}
                  <span
                    className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-[#451a03]/70 flex items-center justify-center"
                    style={{
                      background: isClaimed
                        ? '#16a34a'
                        : isClaimable
                          ? '#f59e0b'
                          : idx % 2 === 0
                            ? '#dc2626'
                            : '#b45309',
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white/75" />
                  </span>

                  {/* Top Row: Pixel Illustration + Title + Reward Wax Pill */}
                  <div>
                    <div className="flex items-start justify-between gap-2.5 mt-1">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className="w-12 h-12 rounded-xl border-2 flex items-center justify-center shrink-0"
                          style={{
                            background: isClaimed
                              ? '#ecfccb'
                              : isClaimable
                                ? '#fef3c7'
                                : '#fffaf0',
                            borderColor: isClaimed
                              ? '#65a30d'
                              : isClaimable
                                ? '#f59e0b'
                                : '#d6b384',
                          }}
                        >
                          <QuestPixelBadge
                            metric={quest.def.metric}
                            claimed={isClaimed}
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-[#ead6b0]/85 text-[#6b3f19] border border-[#cfa874]">
                              {quest.def.requesterEmoji} {quest.def.requester}
                            </span>
                          </div>
                          <h3 className="text-sm sm:text-[15px] font-black text-[#43230c] leading-snug mt-1">
                            {quest.def.emoji} {quest.def.title}
                          </h3>
                        </div>
                      </div>

                      {/* Honey Coin Bounty Tag */}
                      <span
                        className={`shrink-0 px-2 py-1 rounded-lg text-xs font-black border tabular-nums ${
                          isClaimed
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-400'
                            : 'bg-amber-100 text-amber-900 border-amber-400'
                        }`}
                      >
                        +{quest.def.rewardCoins} 🍯
                      </span>
                    </div>

                    {/* Parchment Description */}
                    <p className="mt-2 text-xs leading-relaxed text-[#6b4423] font-medium">
                      {quest.def.desc}
                    </p>
                  </div>

                  {/* Progress Bar & Action Footer */}
                  <div className="mt-3 pt-2.5 border-t border-dashed border-[#cfa874]">
                    <div className="flex items-center justify-between text-[11px] font-bold mb-1.5">
                      <span className="text-[#784920]">
                        {isClaimed
                          ? '悬赏已完成'
                          : isClaimable
                            ? '🎉 目标达成，快领赏金！'
                            : '当前委托进度'}
                      </span>
                      <span
                        className={`tabular-nums font-black ${
                          quest.completed
                            ? 'text-emerald-700'
                            : 'text-[#8c5423]'
                        }`}
                      >
                        {quest.progress} / {quest.target}
                      </span>
                    </div>

                    {/* Crisp Progress Track */}
                    <div className="h-2.5 w-full rounded-full bg-[#e4cfa9] border border-[#c59b6d] overflow-hidden p-[1px]">
                      <div
                        className="h-full rounded-full transition-all duration-500 ease-out"
                        style={{
                          width: `${quest.pct}%`,
                          background: isClaimed
                            ? 'linear-gradient(90deg, #16a34a 0%, #4ade80 100%)'
                            : isClaimable
                              ? 'linear-gradient(90deg, #d97706 0%, #facc15 100%)'
                              : `linear-gradient(90deg, ${quest.def.sealColor} 0%, ${quest.def.accentColor} 100%)`,
                        }}
                      />
                    </div>

                    {/* Dynamic Action Button */}
                    <div className="mt-3">
                      {isClaimed ? (
                        <div className="w-full py-2 px-3 rounded-xl bg-emerald-100/90 border border-emerald-400 text-emerald-800 font-black text-xs flex items-center justify-center gap-1.5">
                          <Check className="w-4 h-4 stroke-[3]" />
                          <span>已盖章领奖 (+{quest.def.rewardCoins} 🍯)</span>
                        </div>
                      ) : isClaimable ? (
                        <button
                          type="button"
                          onClick={() => handleClaimQuest(quest.id)}
                          className="w-full py-2 px-3 rounded-xl font-black text-xs sm:text-sm text-[#451a03] border-2 border-[#fef08a] cursor-pointer transition-transform active:scale-[0.98] hover:brightness-105 flex items-center justify-center gap-1.5"
                          style={{
                            background:
                              'linear-gradient(180deg, #fde047 0%, #f59e0b 100%)',
                            boxShadow: '0 4px 10px rgba(180, 83, 9, 0.35)',
                          }}
                        >
                          <Gift className="w-4 h-4" />
                          <span>领取 +{quest.def.rewardCoins} 🍯</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleGoComplete(quest)}
                          className="w-full py-2 px-3 rounded-xl font-extrabold text-xs text-[#fffbeb] border-2 border-[#593012] hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                          style={{
                            background:
                              'linear-gradient(180deg, #8b5224 0%, #6b3b16 100%)',
                          }}
                        >
                          <Compass className="w-3.5 h-3.5 text-[#fde68a]" />
                          <span>🧭 立即前往 · {quest.def.jumpLabel}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* ==================== 👑 今日全勤大满贯宝箱 (+60 🍯) ==================== */}
          <div
            className={`relative rounded-2xl border-[3px] p-4 transition-all duration-200 ${
              recentClaimId === '__grand_chest__'
                ? 'border-[#fef08a] ring-2 ring-[#fde047]'
                : grandChestState === 'ready'
                  ? 'border-[#facc15] ring-2 ring-[#fef08a]/80'
                  : grandChestState === 'claimed'
                    ? 'border-[#4ade80]/80'
                    : 'border-[#5a2f12]'
            }`}
            style={{
              background:
                grandChestState === 'ready'
                  ? 'linear-gradient(135deg, #6b3410 0%, #4e2209 55%, #3d1806 100%)'
                  : grandChestState === 'claimed'
                    ? 'linear-gradient(135deg, #1f4529 0%, #15311c 100%)'
                    : 'linear-gradient(135deg, #4f2810 0%, #3b1c0a 100%)',
              boxShadow: '0 10px 22px rgba(34, 15, 5, 0.45)',
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              {/* Pixel Chest Emblem + Info */}
              <div className="flex items-center gap-3.5 flex-1 min-w-0">
                <div
                  className={`w-16 h-16 rounded-2xl border-2 flex items-center justify-center shrink-0 ${
                    grandChestState === 'ready'
                      ? 'bg-[#78350f] border-[#fde047]'
                      : grandChestState === 'claimed'
                        ? 'bg-[#14532d] border-[#86efac]'
                        : 'bg-[#2f1507] border-[#92582a]'
                  }`}
                >
                  <PixelGrandChestSvg state={grandChestState} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-black text-[#fef3c7] flex items-center gap-1.5">
                      <span>👑 今日全勤大满贯宝箱</span>
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-xs font-black bg-[#facc15] text-[#451a03] border border-[#fef08a] tabular-nums">
                      +{DAILY_GRAND_CHEST_REWARD} 🍯
                    </span>
                  </div>

                  <p className="text-xs text-[#e7c79a] mt-0.5">
                    {grandChestState === 'claimed'
                      ? '太棒啦！今日 4 份居民悬赏全部圆满收官，大满贯宝藏已入袋！'
                      : grandChestState === 'ready'
                        ? '全勤达成！金色大满贯宝箱已解锁，点击右侧按钮立即领走 +60 🍯！'
                        : `领取全部 ${board.quests.length} 份今日悬赏即可开启（还差 ${Math.max(0, board.quests.length - board.claimedCount)} 份）`}
                  </p>

                  {/* 4-Step Progress Bar */}
                  <div className="mt-2.5 flex items-center gap-2.5">
                    <div className="flex-1 h-3 rounded-full bg-[#1e0d05] border border-[#92400e]/85 overflow-hidden p-[1px]">
                      <div
                        className="h-full rounded-full transition-all duration-500 ease-out"
                        style={{
                          width: `${grandChestPct}%`,
                          background:
                            grandChestState === 'claimed'
                              ? 'linear-gradient(90deg, #22c55e 0%, #86efac 100%)'
                              : 'linear-gradient(90deg, #d97706 0%, #f59e0b 50%, #fde047 100%)',
                        }}
                      />
                    </div>
                    <span className="text-xs font-black text-[#fde68a] tabular-nums shrink-0">
                      {board.claimedCount} / {board.quests.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Claim / Status Action */}
              <div className="sm:w-48 shrink-0">
                {grandChestState === 'claimed' ? (
                  <div className="w-full py-2.5 px-3.5 rounded-xl bg-emerald-900/75 border-2 border-emerald-400 text-emerald-200 font-black text-xs flex items-center justify-center gap-1.5">
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>今日全勤已领奖</span>
                  </div>
                ) : grandChestState === 'ready' ? (
                  <button
                    type="button"
                    onClick={handleClaimGrandChest}
                    className="w-full py-2.5 px-4 rounded-xl font-black text-xs sm:text-sm text-[#451a03] border-2 border-[#fef9c3] cursor-pointer transition-transform active:scale-[0.98] hover:brightness-105 flex items-center justify-center gap-1.5"
                    style={{
                      background:
                        'linear-gradient(180deg, #fef08a 0%, #facc15 45%, #d97706 100%)',
                      boxShadow: '0 6px 14px rgba(0, 0, 0, 0.4)',
                    }}
                  >
                    <Crown className="w-4 h-4" />
                    <span>领取 +{DAILY_GRAND_CHEST_REWARD} 🍯</span>
                  </button>
                ) : (
                  <div className="w-full py-2.5 px-3 rounded-xl bg-[#271106]/85 border border-[#854d27] text-[#d6b384] font-bold text-xs flex items-center justify-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-[#a16207]" />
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
