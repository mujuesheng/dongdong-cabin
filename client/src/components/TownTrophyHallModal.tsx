import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_CATEGORY_MAP,
  TOWN_ACHIEVEMENTS,
  claimAchievementReward,
  claimAllReadyAchievements,
  getAllAchievementStatuses,
  type AchievementCategory,
  type AchievementStatus,
} from '../lib/townAchievements';
import { getTownHoneyCoins } from '../lib/townEconomy';
import { loadStoryTheaterSave, type StoryBookId } from '../lib/storyTheaterTypes';
import { soundEngine } from '../lib/sound';

const CATEGORY_ICON_MAP: Record<AchievementCategory, PixelUiIconName> = {
  life: 'spring',
  dungeon: 'sword',
  dorm: 'door',
  arcade: 'arcade',
};

const STORY_TROPHY_SHELF: readonly {
  bookId: StoryBookId;
  icon: PixelUiIconName;
  title: string;
  landmark: string;
  storyTitle: string;
  accent: string;
}[] = [
  {
    bookId: 'gaokao',
    icon: 'star',
    title: '723分反杀状元匾',
    landmark: '绒谷第一学园',
    storyTitle: '《重启高三 · 绒毛状元反杀录》',
    accent: 'from-sky-900/70 to-indigo-950/80 border-sky-400/55',
  },
  {
    bookId: 'zhenjiaqianjin',
    icon: 'crown',
    title: '昭盛控股金印',
    landmark: '昭盛绒光集团大楼',
    storyTitle: '《真假千金 · 昭盛股权大翻盘》',
    accent: 'from-violet-900/70 to-fuchsia-950/80 border-violet-400/55',
  },
  {
    bookId: 'moshi',
    icon: 'shield',
    title: '曙光钢铁盾',
    landmark: '雾岭三层老宅堡垒',
    storyTitle: '《末世重生 · 72小时坚果堡垒》',
    accent: 'from-amber-900/70 to-emerald-950/80 border-amber-400/55',
  },
];

export interface TownTrophyHallModalProps {
  open: boolean;
  onClose: () => void;
  onOpenDailyQuests?: () => void;
}

type CategoryFilter = 'all' | AchievementCategory;

interface ClaimToastState {
  id: number;
  text: string;
  coins: number;
}

export function TownTrophyHallModal({
  open,
  onClose,
  onOpenDailyQuests,
}: TownTrophyHallModalProps) {
  const [activeTab, setActiveTab] = useState<CategoryFilter>('all');
  const [statuses, setStatuses] = useState<AchievementStatus[]>(() =>
    getAllAchievementStatuses()
  );
  const [honeyCoins, setHoneyCoins] = useState<number>(() =>
    getTownHoneyCoins()
  );
  const [storySave, setStorySave] = useState(() => loadStoryTheaterSave());
  const [recentClaimIds, setRecentClaimIds] = useState<string[]>([]);
  const [toast, setToast] = useState<ClaimToastState | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const refreshLiveData = useCallback(() => {
    setStatuses(getAllAchievementStatuses());
    setHoneyCoins(getTownHoneyCoins());
    setStorySave(loadStoryTheaterSave());
  }, []);

  // Refresh live progress every time the modal opens
  useEffect(() => {
    if (!open) return;
    refreshLiveData();

    const onStorage = () => {
      refreshLiveData();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
    };
  }, [open, refreshLiveData]);

  // ESC key dismissal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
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
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((text: string, coins: number) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, coins });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const flashClaimedCards = useCallback((ids: string[]) => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    setRecentClaimIds(ids);
    highlightTimerRef.current = window.setTimeout(() => {
      setRecentClaimIds([]);
      highlightTimerRef.current = null;
    }, 1100);
  }, []);

  const summary = useMemo(() => {
    let unlocked = 0;
    let claimed = 0;
    let unclaimedReady = 0;
    let unclaimedCoins = 0;
    let totalRewardPool = 0;
    let earnedCoins = 0;

    for (const st of statuses) {
      totalRewardPool += st.def.rewardCoins;
      if (st.unlocked) unlocked += 1;
      if (st.claimed) {
        claimed += 1;
        earnedCoins += st.def.rewardCoins;
      }
      if (st.claimable) {
        unclaimedReady += 1;
        unclaimedCoins += st.def.rewardCoins;
      }
    }

    const total = statuses.length;
    const pct = total > 0 ? Math.round((unlocked / total) * 100) : 0;
    return {
      total,
      unlocked,
      claimed,
      unclaimedReady,
      unclaimedCoins,
      totalRewardPool,
      earnedCoins,
      pct,
    };
  }, [statuses]);

  const categoryStats = useMemo(() => {
    const map: Record<
      AchievementCategory,
      { total: number; unlocked: number; claimable: number }
    > = {
      life: { total: 0, unlocked: 0, claimable: 0 },
      dungeon: { total: 0, unlocked: 0, claimable: 0 },
      dorm: { total: 0, unlocked: 0, claimable: 0 },
      arcade: { total: 0, unlocked: 0, claimable: 0 },
    };

    for (const st of statuses) {
      const bucket = map[st.def.category];
      bucket.total += 1;
      if (st.unlocked) bucket.unlocked += 1;
      if (st.claimable) bucket.claimable += 1;
    }

    return map;
  }, [statuses]);

  const visibleStatuses = useMemo(() => {
    if (activeTab === 'all') return statuses;
    return statuses.filter((st) => st.def.category === activeTab);
  }, [activeTab, statuses]);

  const handleClaimSingle = useCallback(
    (id: string) => {
      const res = claimAchievementReward(id);
      if (!res.ok || !res.achievement) return;
      soundEngine.playSecretUnlock();
      setHoneyCoins(res.coinsTotal);
      setStatuses(getAllAchievementStatuses());
      flashClaimedCards([res.achievement.id]);
      showToast(
        `已领取「${res.achievement.title}」成就赏金`,
        res.coinsEarned
      );
    },
    [flashClaimedCards, showToast]
  );

  const handleClaimAll = useCallback(() => {
    const res = claimAllReadyAchievements();
    if (res.claimedCount <= 0) return;
    soundEngine.playSecretUnlock();
    setHoneyCoins(res.coinsTotal);
    setStatuses(getAllAchievementStatuses());
    flashClaimedCards(res.newlyClaimedIds);
    showToast(
      `一键领取 ${res.claimedCount} 项成就奖励成功！`,
      res.coinsEarned
    );
  }, [flashClaimedCards, showToast]);

  const handleSelectTab = useCallback((tab: CategoryFilter) => {
    soundEngine.playClick();
    setActiveTab(tab);
  }, []);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="东东小镇全站成就殿堂"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* Golden-Mahogany Stardew Trophy Hall Outer Frame */}
      <div
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.75)] border-[4px] border-[#d99b26]"
        style={{
          background:
            'linear-gradient(180deg, #4b2314 0%, #3a1a0e 16%, #2f140b 100%)',
          boxShadow:
            '0 24px 70px rgba(0,0,0,0.75), inset 0 0 0 2px rgba(254, 240, 138, 0.35)',
        }}
      >
        {/* Decorative Brass Corner Rivets */}
        <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] shadow-inner z-20" />
        <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] shadow-inner z-20" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] shadow-inner z-20" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#fef08a] to-[#b45309] shadow-inner z-20" />

        {/* ==================== Mahogany Hall Header ==================== */}
        <div
          className="relative shrink-0 px-4 sm:px-5 pt-4 pb-3.5 border-b-2 border-[#b4741a]/70"
          style={{
            background:
              'linear-gradient(135deg, #5e2c18 0%, #451e10 55%, #37160b 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Title Crest */}
            <div className="flex min-w-0 items-center gap-3">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-gradient-to-br from-[#fde047] via-[#f59e0b] to-[#b45309] border-2 border-[#fef08a] shadow-[0_0_20px_rgba(251,191,36,0.45)] shrink-0">
                <PixelUiIcon name="trophy" size={24} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black tracking-wide text-[#fef3c7] drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)]">
                    东东小镇 · 全站成就殿堂
                  </h2>
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fbbf24]/20 text-[#fde68a] border border-[#fbbf24]/50">
                    <PixelUiIcon name="sparkle" size={14} />
                    {summary.total} 项全球成就
                  </span>
                </div>
                <p className="text-xs text-[#e7c79a]/90 mt-0.5">
                  记录你在田园生活、地牢肉鸽、躺平宿舍、三大剧情副本与 29 款游艺街机中的每一步闪耀足迹
                </p>
              </div>
            </div>

            {/* Wallet + Close */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
              {onOpenDailyQuests && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenDailyQuests();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#f59e0b]/80 bg-[#5a2d12] px-3 py-2 text-xs font-black text-[#fef08a] shadow-sm transition hover:bg-[#78350f] cursor-pointer"
                >
                  <PixelUiIcon name="notes" size={16} />
                  <span>每日悬赏</span>
                </button>
              )}
              <div
                className="relative flex items-center gap-2 px-3.5 py-1.5 rounded-xl border-2 border-[#f59e0b]/80 shadow-[0_4px_12px_rgba(0,0,0,0.35)]"
                style={{
                  background:
                    'linear-gradient(180deg, #5a2d12 0%, #3b1c0b 100%)',
                }}
              >
                <PixelUiIcon name="honey" size={20} />
                <div className="flex flex-col leading-tight">
                  <span className="text-[10px] font-semibold text-[#fcd34d]/85">
                    蜜罐币钱包
                  </span>
                  <span className="text-sm sm:text-base font-black text-[#fef08a] tabular-nums">
                    {honeyCoins.toLocaleString()}
                  </span>
                </div>
                {toast && (
                  <span
                    key={toast.id}
                    className="absolute -bottom-3 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-black bg-[#facc15] text-[#451a03] shadow border border-[#fef08a] animate-bounce"
                  >
                    <span>+{toast.coins}</span>
                    <PixelUiIcon name="honey" size={12} />
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onClose();
                }}
                className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#2a120a]/80 hover:bg-[#7c2d12] text-[#fde68a] border-2 border-[#b4741a]/70 hover:border-[#fbbf24] transition-colors cursor-pointer"
                aria-label="关闭成就殿堂"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* ==================== Overall Progress & Claim-All Bar ==================== */}
          <div
            className="mt-3.5 p-3 sm:p-3.5 rounded-xl border border-[#d99b26]/55 flex flex-col sm:flex-row sm:items-center gap-3"
            style={{
              background:
                'linear-gradient(180deg, rgba(35, 14, 7, 0.72) 0%, rgba(56, 24, 12, 0.78) 100%)',
            }}
          >
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                <div className="flex items-center gap-2">
                  <PixelUiIcon name="star" size={16} />
                  <span className="font-extrabold text-[#fef3c7]">
                    {summary.unlocked} / {summary.total} 成就已解锁
                  </span>
                  <span className="text-[#d6b384] font-semibold">
                    ({summary.pct}%)
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#e7c79a]">
                  <span>
                    已领奖{' '}
                    <strong className="text-[#fde68a]">
                      {summary.claimed}/{summary.total}
                    </strong>
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1">
                    累计赏金{' '}
                    <strong className="inline-flex items-center gap-0.5 text-[#fbbf24]">
                      <span>{summary.earnedCoins}/{summary.totalRewardPool}</span>
                      <PixelUiIcon name="honey" size={13} />
                    </strong>
                  </span>
                </div>
              </div>

              {/* Gleaming Golden Progress Bar */}
              <div className="h-3 w-full rounded-full bg-[#1f0d06] border border-[#92400e]/80 overflow-hidden p-[1px]">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out relative"
                  style={{
                    width: `${summary.pct}%`,
                    background:
                      'linear-gradient(90deg, #d97706 0%, #f59e0b 45%, #fde047 100%)',
                    boxShadow: '0 0 12px rgba(251, 191, 36, 0.6)',
                  }}
                />
              </div>
            </div>

            {/* One-click Claim All Button whenever unclaimedReady > 0 */}
            {summary.unclaimedReady > 0 ? (
              <button
                type="button"
                onClick={handleClaimAll}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm text-[#451a03] border-2 border-[#fef08a] shadow-[0_0_22px_rgba(251,191,36,0.55)] hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
                style={{
                  background:
                    'linear-gradient(180deg, #fef08a 0%, #fbbf24 52%, #d97706 100%)',
                }}
              >
                <PixelUiIcon name="chest" size={18} className="animate-bounce" />
                <span>一键领取全部奖励</span>
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#451a03]/15 text-[#451a03] text-[11px] font-black">
                  <span>+{summary.unclaimedCoins}</span>
                  <PixelUiIcon name="honey" size={13} />
                </span>
              </button>
            ) : (
              <div className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#b4741a]/45 bg-[#2a120a]/60 text-xs font-bold text-[#d6b384]">
                <PixelUiIcon name="check" size={15} />
                {summary.claimed === summary.total
                  ? '全站荣誉已圆满集齐！'
                  : '暂无待领取赏金'}
              </div>
            )}
          </div>

          {/* ==================== 3 Story Dungeon Relic Pedestals ==================== */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {STORY_TROPHY_SHELF.map((item) => {
              const unlocked = storySave.clearedBooks.includes(item.bookId);
              const deathsFound = (storySave.discoveredDeaths[item.bookId] ?? []).length;
              return (
                <div
                  key={item.bookId}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 transition ${
                    unlocked
                      ? `bg-gradient-to-r ${item.accent} shadow-md`
                      : 'border-[#78350f]/50 bg-[#1f0d06]/70 opacity-75'
                  }`}
                >
                  <span className={`inline-flex shrink-0 items-center justify-center ${unlocked ? '' : 'grayscale opacity-50'}`}>
                    <PixelUiIcon name={item.icon} size={22} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-black text-[#fef3c7]">
                        {item.title}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.2 text-[9px] font-black ${
                          unlocked
                            ? 'bg-emerald-400/25 text-emerald-200'
                            : 'bg-black/40 text-amber-200/60'
                        }`}
                      >
                        {unlocked ? '已陈列' : '待解锁'}
                      </span>
                    </div>
                    <div className="truncate text-[10px] font-semibold text-[#e7c79a]/80">
                      {item.landmark} · 死法图鉴 {deathsFound}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ==================== Category Filter Tabs ==================== */}
        <div
          className="shrink-0 px-4 sm:px-5 py-2.5 border-b border-[#b4741a]/50 flex flex-wrap items-center gap-2"
          style={{
            background:
              'linear-gradient(180deg, #421f11 0%, #34170c 100%)',
          }}
        >
          {/* All Tab */}
          <button
            type="button"
            onClick={() => handleSelectTab('all')}
            className={`relative shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold border-2 transition-all cursor-pointer ${
              activeTab === 'all'
                ? 'bg-gradient-to-b from-[#fef08a] to-[#f59e0b] text-[#451a03] border-[#fef9c3] shadow-[0_3px_10px_rgba(245,158,11,0.4)]'
                : 'bg-[#2a120a]/75 text-[#e7c79a] border-[#78350f]/70 hover:border-[#d97706] hover:text-[#fef3c7]'
            }`}
          >
            <PixelUiIcon name="trophy" size={16} />
            <span>全部 {TOWN_ACHIEVEMENTS.length}</span>
            <span
              className={`ml-0.5 px-1.5 py-0.2 rounded text-[10px] font-black ${
                activeTab === 'all'
                  ? 'bg-[#451a03]/15 text-[#451a03]'
                  : 'bg-black/25 text-[#fcd34d]'
              }`}
            >
              {summary.unlocked}/{summary.total}
            </span>
            {summary.unclaimedReady > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#ef4444] text-white text-[10px] font-black flex items-center justify-center border border-[#fef08a] shadow">
                {summary.unclaimedReady}
              </span>
            )}
          </button>

          {/* 4 Category Tabs */}
          {ACHIEVEMENT_CATEGORIES.map((cat) => {
            const st = categoryStats[cat.id];
            const isActive = activeTab === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectTab(cat.id)}
                className={`relative shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold border-2 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-b from-[#fef08a] to-[#f59e0b] text-[#451a03] border-[#fef9c3] shadow-[0_3px_10px_rgba(245,158,11,0.4)]'
                    : 'bg-[#2a120a]/75 text-[#e7c79a] border-[#78350f]/70 hover:border-[#d97706] hover:text-[#fef3c7]'
                }`}
              >
                <PixelUiIcon name={CATEGORY_ICON_MAP[cat.id]} size={16} />
                <span>{cat.label}</span>
                <span
                  className={`ml-0.5 px-1.5 py-0.2 rounded text-[10px] font-black ${
                    isActive
                      ? 'bg-[#451a03]/15 text-[#451a03]'
                      : 'bg-black/25 text-[#fcd34d]'
                  }`}
                >
                  {st.unlocked}/{st.total}
                </span>
                {st.claimable > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#ef4444] text-white text-[10px] font-black flex items-center justify-center border border-[#fef08a] shadow">
                    {st.claimable}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ==================== Celebration Toast Banner ==================== */}
        {toast && (
          <div className="shrink-0 px-4 sm:px-5 pt-2.5 bg-[#f7ebd0]">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border-2 border-[#f59e0b] bg-gradient-to-r from-[#fef3c7] via-[#fde68a] to-[#fef3c7] text-[#78350f] text-xs sm:text-sm font-extrabold shadow-sm">
              <div className="flex items-center gap-2">
                <PixelUiIcon name="firework" size={16} />
                <span>{toast.text}</span>
              </div>
              <span className="shrink-0 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-[#b45309] text-[#fef08a] font-black text-xs">
                <span>+{toast.coins}</span>
                <PixelUiIcon name="honey" size={13} />
              </span>
            </div>
          </div>
        )}

        {/* ==================== Parchment Trophy Cards Grid ==================== */}
        <div
          className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5"
          style={{
            background:
              'linear-gradient(180deg, #f7ebd0 0%, #f1dfb9 55%, #ebd4a5 100%)',
          }}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleStatuses.map((item) => {
              const { def, clampedProgress, pct, unlocked, claimed, claimable } =
                item;
              const catMeta = ACHIEVEMENT_CATEGORY_MAP[def.category];
              const isJustClaimed = recentClaimIds.includes(def.id);

              return (
                <div
                  key={def.id}
                  className={`relative rounded-xl p-3.5 border-2 transition-all duration-200 flex flex-col justify-between gap-3 ${
                    claimable
                      ? 'bg-gradient-to-br from-[#fffbeb] via-[#fef3c7] to-[#fde68a]/80 border-[#f59e0b] shadow-[0_6px_20px_rgba(217,119,6,0.28)]'
                      : claimed
                        ? 'bg-gradient-to-br from-[#fffdf7] to-[#f8eccf] border-[#d9a441] shadow-sm'
                        : 'bg-[#fdf6e4]/90 border-[#cfa974]/80 hover:border-[#b4741a]'
                  } ${isJustClaimed ? 'ring-2 ring-[#f59e0b] scale-[1.01]' : ''}`}
                >
                  {/* Claimable Shimmer Corner Tag */}
                  {claimable && (
                    <span className="absolute -top-2 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-gradient-to-r from-[#f59e0b] to-[#ea580c] text-white shadow border border-[#fef08a]">
                      <PixelUiIcon name="sparkle" size={12} />
                      <span>可领取赏金</span>
                    </span>
                  )}

                  {/* Top Row: Medal Icon + Title & Desc */}
                  <div className="flex items-start gap-3">
                    {/* Medallion */}
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0 border-2 transition-all ${
                        unlocked
                          ? 'bg-gradient-to-br from-[#fef08a] via-[#fbbf24] to-[#d97706] border-[#fffbeb] shadow-[0_4px_12px_rgba(217,119,6,0.38)]'
                          : 'bg-[#e7d4b1] border-[#bfa06e] grayscale-[55%] opacity-80'
                      }`}
                    >
                      <span className="drop-shadow-sm">{def.emoji}</span>
                    </div>

                    {/* Text Body */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3
                          className={`text-sm sm:text-[15px] font-black truncate ${
                            unlocked ? 'text-[#451a03]' : 'text-[#6b4423]'
                          }`}
                        >
                          {def.title}
                        </h3>
                        {activeTab === 'all' && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold border"
                            style={{
                              backgroundColor: catMeta.badgeBg,
                              color: catMeta.badgeText,
                              borderColor: catMeta.badgeBorder,
                            }}
                          >
                            <PixelUiIcon name={CATEGORY_ICON_MAP[def.category]} size={12} />
                            <span>{catMeta.label}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#7c5230] mt-1 leading-relaxed">
                        {def.desc}
                      </p>
                    </div>
                  </div>

                  {/* Bottom Row: Progress Bar + Action Button / Stamp */}
                  <div className="flex items-center gap-3 pt-1 border-t border-[#d4b079]/50">
                    {/* Progress Meter */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                        <span
                          className={
                            unlocked ? 'text-[#b45309]' : 'text-[#8c6239]'
                          }
                        >
                          {unlocked ? '已达成' : '当前进度'}
                        </span>
                        <span className="tabular-nums text-[#5c3317] font-extrabold">
                          {clampedProgress} / {def.target}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#e3cba0] border border-[#c49f68]/70 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            background: unlocked
                              ? 'linear-gradient(90deg, #d97706 0%, #f59e0b 55%, #facc15 100%)'
                              : 'linear-gradient(90deg, #9a6b3e 0%, #c08a4b 100%)',
                          }}
                        />
                      </div>
                    </div>

                    {/* Right Action State */}
                    <div className="shrink-0">
                      {claimable ? (
                        <button
                          type="button"
                          onClick={() => handleClaimSingle(def.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-black text-[#451a03] border-2 border-[#fef08a] shadow-[0_0_16px_rgba(245,158,11,0.55)] hover:brightness-105 active:scale-95 transition-all cursor-pointer"
                          style={{
                            background:
                              'linear-gradient(180deg, #fef08a 0%, #fbbf24 55%, #d97706 100%)',
                          }}
                        >
                          <span>领取 +{def.rewardCoins}</span>
                          <PixelUiIcon name="honey" size={13} />
                        </button>
                      ) : claimed ? (
                        <div
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black border-2 border-[#d99b26] text-[#92400e] shadow-inner select-none"
                          style={{
                            background:
                              'linear-gradient(180deg, #fef9c3 0%, #fde68a 100%)',
                          }}
                        >
                          <PixelUiIcon name="check" size={14} />
                          <span>已领取</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-[#ebdab7] text-[#7c5230] border border-[#c8a36c]">
                          <span>+{def.rewardCoins}</span>
                          <PixelUiIcon name="honey" size={13} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ==================== Cozy Mahogany Footer ==================== */}
        <div
          className="shrink-0 px-4 sm:px-5 py-2.5 border-t-2 border-[#b4741a]/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#e7c79a]"
          style={{
            background:
              'linear-gradient(180deg, #3f1d10 0%, #2d130a 100%)',
          }}
        >
          <span className="inline-flex flex-wrap items-center gap-1">
            <PixelUiIcon name="sparkle" size={14} />
            <span>所有领取的</span>
            <strong className="inline-flex items-center gap-0.5 text-[#fde68a]">
              <PixelUiIcon name="honey" size={13} />
              <span>蜜罐币</span>
            </strong>
            <span>自动同步至全站钱包，可用于风语酒馆扭蛋、农场洒水器与躺平宿舍强化商店。</span>
          </span>
          <span className="font-bold text-[#fcd34d]/90">
            ESC 或点击外部关闭
          </span>
        </div>
      </div>
    </div>
  );
}
