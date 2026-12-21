import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_CATEGORY_MAP,
  claimAchievementReward,
  claimAllReadyAchievements,
  getAllAchievementStatuses,
  type AchievementCategory,
  type AchievementStatus,
  type TownAchievementDef,
} from '../lib/townAchievements';
import { getTownHoneyCoins } from '../lib/townEconomy';
import { loadStoryTheaterSave, type StoryBookId } from '../lib/storyTheaterTypes';
import { EDITION } from '../lib/editionConfig';
import { soundEngine } from '../lib/sound';
import { useApp } from '../context/AppContext';

const CATEGORY_ICON_MAP: Record<AchievementCategory, PixelUiIconName> = {
  life: 'spring',
  dungeon: 'sword',
  dorm: 'door',
  arcade: 'arcade',
};

const ACHIEVEMENT_ICON_OVERRIDES: Readonly<Record<string, PixelUiIconName>> = {
  // Leisure Life
  life_first_harvest: 'summer',
  life_farm_tycoon: 'autumn',
  life_auto_sprinkler: 'rain',
  life_fishing_novice: 'compass',
  life_fish_codex: 'book',
  life_hotspring_regular: 'sunset',
  life_starlight_treasure: 'map',
  life_flower_hybridist: 'spring',
  life_pixel_photographer: 'camera',
  life_pixel_chef: 'honey',
  friends_gift_7: 'emote',
  friends_bond_max: 'heart',
  explore_npc_friend: 'paw',

  // Dungeon Roguelike
  dungeon_first_relic: 'wand',
  dungeon_relic_collector: 'crown',
  dungeon_dressup_star: 'dressup',
  dungeon_pet_bond: 'paw',
  dungeon_knowledge_seeker: 'books',
  dungeon_abyss_conqueror: 'sword',
  bindings_first: 'lock',
  bindings_four: 'firework',
  bindings_radiant: 'skull',
  hall_of_gods_6: 'hall',
  hall_of_gods_24: 'crown',
  hall_of_gods_radiant: 'star',

  // Lying Flat Dormitory
  dorm_midnight_survivor: 'door',
  dorm_warden_slayer: 'shield',
  dorm_wave_defender: 'sparkle',
  dorm_honey_collector: 'honey',
  dorm_shop_upgrader: 'settings',
  dorm_gacha_player: 'chest',

  // Arcade Mastery
  arcade_sky_takeoff: 'cube3d',
  arcade_sky_ace: 'star',
  arcade_minesweeper_rookie: 'warning',
  arcade_minesweeper_expert: 'skull',
  arcade_gacha_connoisseur: 'chest',
  arcade_master_stargazer: 'sparkle',
  arcade_rhythm_star: 'music',
  arcade_neon_breaker: 'arcade',
  arcade_gomoku_victor: 'crown',
  arcade_furry2048_wolf: 'paw',
  arcade_neonsnake_master: 'gamepad',
  arcade_galaga_ace: 'firework',
  arcade_tetris_stacker: 'cube3d',
  arcade_archery_bullseye: 'bow',
  arcade_monopoly_tycoon: 'coin',
  arcade_whack_fever: 'sword',
  arcade_mahjong_clear: 'fortune',
  arcade_racer_champ: 'trophy',
  arcade_csquiz_scholar: 'books',
  arcade_bubble_popper: 'sparkle',
  arcade_pinball_king: 'star',
  arcade_cipher_solver: 'unlock',
  arcade_cipher_master: 'unlock',
};

function resolveAchievementIcon(def: TownAchievementDef): PixelUiIconName {
  const exact = ACHIEVEMENT_ICON_OVERRIDES[def.id];
  if (exact) return exact;

  const key = `${def.id} ${def.title}`.toLowerCase();
  if (key.includes('flower') || key.includes('花')) return 'spring';
  if (key.includes('farm') || key.includes('harvest') || key.includes('农')) return 'autumn';
  if (key.includes('sprinkler') || key.includes('fish') || key.includes('鱼')) return 'rain';
  if (key.includes('cook') || key.includes('chef') || key.includes('honey') || key.includes('蜜')) return 'honey';
  if (key.includes('photo') || key.includes('camera') || key.includes('摄')) return 'camera';
  if (key.includes('music') || key.includes('rhythm') || key.includes('jukebox') || key.includes('音')) return 'music';
  if (key.includes('pet') || key.includes('paw') || key.includes('萌宠')) return 'paw';
  if (key.includes('bond') || key.includes('heart') || key.includes('羁绊')) return 'heart';
  if (key.includes('treasure') || key.includes('map') || key.includes('宝')) return 'treasure';
  if (key.includes('dressup') || key.includes('换装')) return 'dressup';
  if (key.includes('book') || key.includes('quiz') || key.includes('知识')) return 'books';
  if (key.includes('hall') || key.includes('殿堂')) return 'hall';
  if (key.includes('crown') || key.includes('boss') || key.includes('大满贯')) return 'crown';
  if (key.includes('skull') || key.includes('radiant') || key.includes('辐辉')) return 'skull';
  if (key.includes('shield') || key.includes('warden') || key.includes('盾')) return 'shield';
  if (key.includes('lock') || key.includes('binding') || key.includes('锁')) return 'lock';
  if (key.includes('archery') || key.includes('bow') || key.includes('射')) return 'bow';
  if (key.includes('racer') || key.includes('champ') || key.includes('trophy')) return 'trophy';
  if (key.includes('star') || key.includes('星')) return 'star';
  if (key.includes('dorm') || key.includes('ghost') || key.includes('宿舍')) return 'door';
  if (key.includes('dungeon') || key.includes('abyss') || key.includes('sword')) return 'sword';
  return CATEGORY_ICON_MAP[def.category];
}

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
type StatusFilter = 'all' | 'claimable' | 'unlocked' | 'locked';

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
  const { notify } = useApp();
  const [activeTab, setActiveTab] = useState<CategoryFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [statuses, setStatuses] = useState<AchievementStatus[]>(() =>
    getAllAchievementStatuses()
  );
  const [honeyCoins, setHoneyCoins] = useState<number>(() =>
    getTownHoneyCoins()
  );
  const [storySave, setStorySave] = useState(() => loadStoryTheaterSave());
  const [recentClaimIds, setRecentClaimIds] = useState<string[]>([]);
  const [toast, setToast] = useState<ClaimToastState | null>(null);

  const modalRef = useRef<HTMLDivElement | null>(null);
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

    const onSync = () => {
      refreshLiveData();
    };
    window.addEventListener('storage', onSync);
    window.addEventListener('dongdong:coins-changed', onSync);
    return () => {
      window.removeEventListener('storage', onSync);
      window.removeEventListener('dongdong:coins-changed', onSync);
    };
  }, [open, refreshLiveData]);

  // Fullscreen-first ESC key dismissal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key !== 'Escape') return;
      if (modalRef.current?.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopPropagation();
        modalRef.current.removeAttribute('data-px-fullscreen');
        const fsBtn = modalRef.current.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundEngine.playClick();
      onClose();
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

  const categoryStatuses = useMemo(
    () =>
      activeTab === 'all'
        ? statuses
        : statuses.filter((st) => st.def.category === activeTab),
    [activeTab, statuses]
  );

  const statusCounts = useMemo(() => {
    let claimable = 0;
    let unlocked = 0;
    let locked = 0;
    for (const st of categoryStatuses) {
      if (st.claimable) claimable += 1;
      if (st.unlocked) unlocked += 1;
      else locked += 1;
    }
    return {
      all: categoryStatuses.length,
      claimable,
      unlocked,
      locked,
    };
  }, [categoryStatuses]);

  const visibleStatuses = useMemo(() => {
    const filtered = categoryStatuses.filter((st) => {
      if (statusFilter === 'claimable') return st.claimable;
      if (statusFilter === 'unlocked') return st.unlocked;
      if (statusFilter === 'locked') return !st.unlocked;
      return true;
    });
    return [...filtered].sort((a, b) => Number(b.claimable) - Number(a.claimable));
  }, [categoryStatuses, statusFilter]);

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
      notify(`已领取「${res.achievement.title}」+${res.coinsEarned} 蜜罐币`, 'success');
    },
    [flashClaimedCards, notify, showToast]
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
    notify(
      `已一键领取 ${res.claimedCount} 项成就奖励，共 +${res.coinsEarned} 蜜罐币！`,
      'success'
    );
  }, [flashClaimedCards, notify, showToast]);

  const handleSelectTab = useCallback((tab: CategoryFilter) => {
    soundEngine.playClick();
    setActiveTab(tab);
  }, []);

  const handleSelectStatusFilter = useCallback((next: StatusFilter) => {
    soundEngine.playClick();
    setStatusFilter(next);
  }, []);

  if (!open) return null;

  return (
    <div
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-3"
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇全站成就殿堂' : '东东小镇全站成就殿堂'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playClick();
          onClose();
        }
      }}
    >
      {/* 16-Bit Warm-Oak Commercial RPG Trophy Hall Window */}
      <div
        ref={modalRef}
        className="px-modal h-[min(95dvh,760px)] max-h-[96dvh] w-full max-w-5xl"
      >
        {/* ==================== Oak Ribbon Header (Strictly Single-Line flex-nowrap) ==================== */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-3.5 py-2 sm:px-4">
          {/* Title Crest */}
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon name="trophy" size={16} />
            </div>
            <h2 className="truncate text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-lg">
              成就殿堂
            </h2>
            <span className="px-plate hidden shrink-0 whitespace-nowrap !py-0.5 text-xs tabular-nums sm:inline-flex">
              {summary.unlocked}/{summary.total} · {summary.pct}%
            </span>
          </div>

          {/* Wallet + Close */}
          <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
            {onOpenDailyQuests && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenDailyQuests();
                }}
                className="px-btn !min-h-[28px] !px-2.5 !py-1 !text-xs whitespace-nowrap"
              >
                <PixelUiIcon name="notes" size={14} />
                <span>每日悬赏</span>
              </button>
            )}
            <div className="px-plate relative shrink-0 whitespace-nowrap px-2.5 py-1 text-xs">
              <PixelUiIcon name="honey" size={15} />
              <span className="font-black tabular-nums text-[#fef08a]">
                {honeyCoins.toLocaleString()}
              </span>
              {toast && (
                <span
                  key={toast.id}
                  className="absolute -bottom-3 right-1 inline-flex items-center gap-0.5 border-2 border-[var(--px-ink)] bg-[#facc15] px-1.5 py-0.5 text-xs font-black text-[#381e0c] animate-bounce"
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
              className="px-close"
              aria-label="关闭成就殿堂"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ==================== Compact Single-Row Progress & Gleaming Claim-All Strip ==================== */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b-2 border-[var(--px-ink)] bg-[#4a2612] px-3.5 py-1.5 text-[#fff3d1] sm:flex-nowrap sm:px-4">
          <div className="flex min-w-[200px] flex-1 items-center gap-2.5">
            <span className="shrink-0 whitespace-nowrap text-xs font-black tabular-nums text-[#fef3c7]">
              总完成度 {summary.pct}%
            </span>
            <div className="px-bar h-2.5 flex-1">
              <div
                className="px-bar-fill transition-all duration-300"
                style={{
                  width: `${summary.pct}%`,
                  backgroundColor: '#f59e0b',
                }}
              />
            </div>
            <span className="hidden shrink-0 whitespace-nowrap text-xs font-bold tabular-nums text-[#e7c79a] sm:inline">
              已领 {summary.claimed}/{summary.total}
            </span>
          </div>

          {summary.unclaimedReady > 0 ? (
            <button
              type="button"
              onClick={handleClaimAll}
              className="px-btn px-btn-accent shrink-0 whitespace-nowrap !min-h-[28px] px-3 py-1 text-xs ring-2 ring-[#fde047]/85 shadow-[0_0_12px_rgba(250,204,21,0.45)]"
            >
              <PixelUiIcon name="chest" size={14} />
              <span>一键领取全部 (+{summary.unclaimedCoins} 蜜罐币)</span>
              <PixelUiIcon name="sparkle" size={12} />
            </button>
          ) : (
            <span className="px-plate shrink-0 whitespace-nowrap !py-0.5 text-xs">
              <PixelUiIcon name="check" size={13} />
              <span>{summary.claimed === summary.total ? '全部集齐' : '暂无待领'}</span>
            </span>
          )}
        </div>

        {/* ==================== Category Filter Chips + Status Quick-Filter Strip ==================== */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--px-ink)] bg-[#5a3118] px-3.5 py-1.5 lg:flex-nowrap sm:px-4">
          <div
            role="tablist"
            aria-label="按成就分类筛选"
            className="flex flex-wrap items-center gap-1.5"
          >
            {/* All Tab */}
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => handleSelectTab('all')}
              data-active={activeTab === 'all' ? 'true' : undefined}
              className="px-tab relative shrink-0 whitespace-nowrap !py-1 !text-xs"
            >
              <PixelUiIcon name="trophy" size={13} />
              <span>全部</span>
              <span className="ml-0.5 text-[11px] font-black tabular-nums opacity-85">
                {summary.unlocked}/{summary.total}
              </span>
              {summary.unclaimedReady > 0 && (
                <span className="absolute -top-2 -right-2 flex h-[17px] min-w-[17px] items-center justify-center border-2 border-[var(--px-ink)] bg-[#dc3b3b] px-1 text-[10px] font-black text-white">
                  {summary.unclaimedReady}
                </span>
              )}
            </button>

            {/* 4 Category Chips mapped from ACHIEVEMENT_CATEGORIES */}
            {ACHIEVEMENT_CATEGORIES.map((cat) => {
              const st = categoryStats[cat.id];
              const isActive = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectTab(cat.id)}
                  data-active={isActive ? 'true' : undefined}
                  className="px-tab relative shrink-0 whitespace-nowrap !py-1 !text-xs"
                >
                  <PixelUiIcon name={CATEGORY_ICON_MAP[cat.id]} size={13} />
                  <span>{cat.label}</span>
                  <span className="ml-0.5 text-[11px] font-black tabular-nums opacity-85">
                    {st.unlocked}/{st.total}
                  </span>
                  {st.claimable > 0 && (
                    <span className="absolute -top-2 -right-2 flex h-[17px] min-w-[17px] items-center justify-center border-2 border-[var(--px-ink)] bg-[#dc3b3b] px-1 text-[10px] font-black text-white">
                      {st.claimable}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Crisp Unlocked / Locked / Claimable Quick Filter Pills */}
          <div
            role="group"
            aria-label="按解锁状态筛选成就"
            className="flex shrink-0 items-center gap-0.5 border-2 border-[var(--px-ink)] bg-[#3e200e] p-0.5"
          >
            {(
              [
                { id: 'all' as const, label: '全部', count: statusCounts.all },
                ...(statusCounts.claimable > 0 || statusFilter === 'claimable'
                  ? [{ id: 'claimable' as const, label: '可领', count: statusCounts.claimable, accent: true }]
                  : []),
                { id: 'unlocked' as const, label: '已解锁', count: statusCounts.unlocked },
                { id: 'locked' as const, label: '未解锁', count: statusCounts.locked },
              ] as Array<{ id: StatusFilter; label: string; count: number; accent?: boolean }>
            ).map((pill) => {
              const active = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => handleSelectStatusFilter(pill.id)}
                  aria-pressed={active}
                  className={`inline-flex cursor-pointer items-center gap-1 px-2 py-0.5 text-[11px] font-black transition ${
                    active
                      ? pill.accent
                        ? 'bg-[#f59e0b] text-[#2a170b]'
                        : 'bg-[#fae094] text-[#2a170b]'
                      : pill.accent
                        ? 'text-[#fde047] hover:bg-[#5a3118]'
                        : 'text-[#e7c79a] hover:bg-[#5a3118] hover:text-[#fff3d1]'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-85">
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ==================== Celebration Toast Banner ==================== */}
        {toast && (
          <div className="shrink-0 bg-[#ebd1a1] px-3.5 pt-2 sm:px-4">
            <div className="flex items-center justify-between gap-2 border-2 border-[var(--px-ink)] bg-[#fef3c7] px-3 py-1.5 text-xs font-extrabold text-[#3b210e]">
              <div className="flex items-center gap-2">
                <PixelUiIcon name="firework" size={15} />
                <span>{toast.text}</span>
              </div>
              <span className="px-badge shrink-0">
                <span>+{toast.coins}</span>
                <PixelUiIcon name="honey" size={12} />
              </span>
            </div>
          </div>
        )}

        {/* ==================== Parchment Trophy Cards Grid ==================== */}
        <div
          className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-[var(--px-fg)] sm:p-4 [[data-px-fullscreen=true]_&]:space-y-3.5 [[data-px-fullscreen=true]_&]:p-5"
          style={{
            backgroundColor: '#ebd1a1',
            backgroundImage:
              'radial-gradient(rgba(92, 48, 16, 0.12) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        >
          {/* Collapsible Story Relic Pedestals (Default Closed so Achievements are Instant) */}
          <details className="group px-card overflow-hidden !bg-[#f6e6c4]">
            <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-1.5 text-xs font-black text-[#4a2612]">
              <span className="inline-flex items-center gap-1.5">
                <PixelUiIcon name="crown" size={14} />
                <span>
                  剧情剧场纪念陈列（{STORY_TROPHY_SHELF.filter((s) => storySave.clearedBooks.includes(s.bookId)).length}/{STORY_TROPHY_SHELF.length}）
                </span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid grid-cols-1 gap-2 border-t border-[#d4b079] p-2.5 sm:grid-cols-3">
              {STORY_TROPHY_SHELF.map((item) => {
                const unlocked = storySave.clearedBooks.includes(item.bookId);
                const deathsFound = (storySave.discoveredDeaths[item.bookId] ?? []).length;
                return (
                  <div
                    key={item.bookId}
                    className={`flex items-center gap-2.5 border-2 px-2.5 py-2 ${
                      unlocked
                        ? `bg-gradient-to-r ${item.accent}`
                        : 'border-[var(--px-ink)] bg-[#261208] opacity-80'
                    }`}
                  >
                    <span className={`inline-flex shrink-0 items-center justify-center ${unlocked ? '' : 'grayscale opacity-50'}`}>
                      <PixelUiIcon name={item.icon} size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-black text-[#fef3c7]">{item.title}</div>
                      <div className="truncate text-xs text-[#e7c79a]">
                        {unlocked ? '已陈列' : '待解锁'} · 死法 {deathsFound}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </details>

          {visibleStatuses.length === 0 ? (
            <div className="px-card flex flex-col items-center justify-center gap-2 !bg-[#fffaf0] px-4 py-8 text-center">
              <PixelUiIcon name="sparkle" size={22} />
              <div className="text-sm font-black text-[#3b210e]">
                {statusFilter === 'claimable'
                  ? '当前分类下的待领奖励已全部领完！'
                  : statusFilter === 'unlocked'
                    ? '当前分类下暂未解锁成就，快去小镇探索吧！'
                    : '太棒了，当前分类下的成就已全部解锁！'}
              </div>
              <button
                type="button"
                onClick={() => handleSelectStatusFilter('all')}
                className="px-btn px-btn-accent !min-h-[28px] px-3 text-xs"
              >
                <span>查看全部成就</span>
              </button>
            </div>
          ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-3 2xl:[[data-px-fullscreen=true]_&]:grid-cols-4 [[data-px-fullscreen=true]_&]:gap-3">
            {visibleStatuses.map((item) => {
              const { def, clampedProgress, pct, unlocked, claimed, claimable } =
                item;
              const isJustClaimed = recentClaimIds.includes(def.id);

              return (
                <div
                  key={def.id}
                  className={`px-card flex flex-col justify-between gap-2 p-2.5 transition-all duration-150 [[data-px-fullscreen=true]_&]:p-3 ${
                    claimable
                      ? '!bg-[#fff7d6]'
                      : claimed
                        ? '!bg-[#fffaf0]'
                        : '!bg-[#f6e6c4]'
                  } ${isJustClaimed ? 'outline-2 outline-[#d97706]' : ''}`}
                >
                  {/* Top Row: Medal Icon + Title & Concise 1-Line Condition */}
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] p-0.5 ${
                        unlocked
                          ? 'bg-[#b47822]'
                          : 'bg-[#bfa070] grayscale-[55%] opacity-80'
                      }`}
                    >
                      <div
                        className={`flex h-full w-full items-center justify-center border border-[var(--px-ink)] ${
                          unlocked ? 'bg-[#fae094]' : 'bg-[#dec59a]'
                        }`}
                      >
                        <PixelUiIcon name={resolveAchievementIcon(def)} size={19} />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3
                          className={`truncate text-sm font-black ${
                            unlocked ? 'text-[#2a170b]' : 'text-[#5c361a]'
                          }`}
                        >
                          {def.title}
                        </h3>
                        {activeTab === 'all' && (
                          <span
                            className="shrink-0 whitespace-nowrap border px-1 py-0.25 text-[10px] font-black"
                            style={{
                              backgroundColor: ACHIEVEMENT_CATEGORY_MAP[def.category].badgeBg,
                              color: ACHIEVEMENT_CATEGORY_MAP[def.category].badgeText,
                              borderColor: ACHIEVEMENT_CATEGORY_MAP[def.category].badgeBorder,
                            }}
                          >
                            {ACHIEVEMENT_CATEGORY_MAP[def.category].label}
                          </span>
                        )}
                      </div>
                      <p
                        title={def.desc}
                        className="mt-0.5 line-clamp-1 text-xs text-[#6b4222]"
                      >
                        {def.desc}
                      </p>
                    </div>
                  </div>

                  {/* Bottom Row: Compact Progress Bar + Action Button */}
                  <div className="flex items-center gap-2 border-t border-[#d4b079]/70 pt-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <div className="px-bar h-2.5 flex-1">
                        <div
                          className="px-bar-fill transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: unlocked ? '#f59e0b' : '#b47822',
                          }}
                        />
                      </div>
                      <span className="shrink-0 text-xs font-extrabold tabular-nums text-[#3b210e]">
                        {clampedProgress}/{def.target}
                      </span>
                    </div>

                    <div className="shrink-0">
                      {claimable ? (
                        <button
                          type="button"
                          onClick={() => handleClaimSingle(def.id)}
                          className="px-btn px-btn-accent !min-h-[26px] px-2.5 py-0.5 text-xs"
                        >
                          <span>领取 +{def.rewardCoins}</span>
                          <PixelUiIcon name="honey" size={12} />
                        </button>
                      ) : claimed ? (
                        <span className="inline-flex select-none items-center gap-1 border border-[var(--px-ink)] bg-[#fde68a] px-2 py-0.5 text-xs font-black text-[#451a03]">
                          <PixelUiIcon name="check" size={13} />
                          <span>已领</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 border border-[#a87c3e] bg-[#e9ce9c] px-2 py-0.5 text-xs font-extrabold text-[#4a2612]">
                          <span>+{def.rewardCoins}</span>
                          <PixelUiIcon name="honey" size={12} />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>

        {/* ==================== Slim Esc Fullscreen Footer Hint ==================== */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-frame-lo)] px-3.5 py-1 text-[10.5px] font-bold text-[#f6deb4]">
          <span className="truncate">
            成就与奖励实时同步 · Alt + Enter 弹窗全屏 · Esc 退出全屏 / 关闭
          </span>
        </div>
      </div>
    </div>
  );
}
