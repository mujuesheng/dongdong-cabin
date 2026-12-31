import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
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
import { FRIEND_BOND_CHANGED_EVENT } from '../lib/friendBonding';
import { GAMEPLAY_LOOP_CHANGED_EVENT } from '../lib/townGameplayLoop';
import { loadStoryTheaterSave, type StoryBookId } from '../lib/storyTheaterTypes';
import { EDITION } from '../lib/editionConfig';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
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
  arcade_cipher_master: 'crown',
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
    accent: 'border-[#c5d3de] border-l-[#2f5d7c] bg-[#f5f8fa]',
  },
  {
    bookId: 'zhenjiaqianjin',
    icon: 'crown',
    title: '昭盛控股金印',
    landmark: '昭盛绒光集团大楼',
    storyTitle: '《真假千金 · 昭盛股权大翻盘》',
    accent: 'border-[#dbc9d2] border-l-[#7c3f58] bg-[#faf5f7]',
  },
  {
    bookId: 'moshi',
    icon: 'shield',
    title: '曙光钢铁盾',
    landmark: '雾岭三层老宅堡垒',
    storyTitle: '《末世重生 · 72小时坚果堡垒》',
    accent: 'border-[#d8be90] border-l-[#8c5a14] bg-[#fdfaf2]',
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
  const [canScrollTabsLeft, setCanScrollTabsLeft] = useState(false);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const tablistRef = useRef<HTMLDivElement | null>(null);
  const backdropDownRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const clearTransientTimers = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, []);

  const refreshLiveData = useCallback(() => {
    setStatuses(getAllAchievementStatuses());
    setHoneyCoins(getTownHoneyCoins());
    setStorySave(loadStoryTheaterSave());
  }, []);

  // Refresh live progress every time the modal opens; clear transient timers on close
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      clearTransientTimers();
      setToast(null);
      setRecentClaimIds([]);
      return;
    }
    refreshLiveData();

    const onSync = () => {
      refreshLiveData();
    };
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (
        ev.key !== null &&
        ((!ev.key.startsWith('dongdong_') && !ev.key.startsWith('furry_town_')) ||
          ev.key === 'furry_town_settings_v1' ||
          ev.key === 'dongdong_audio_prefs_v1' ||
          ev.key === 'dongdong_world_bgm_v1' ||
          ev.key === 'dongdong_jukebox_mode_v1' ||
          ev.key === 'dongdong_gacha_lighting_v1' ||
          ev.key === 'dongdong_demidovich_ai_cfg_v1')
      ) {
        return;
      }
      refreshLiveData();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('dongdong:coins-changed', onSync);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, onSync);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onSync);
    window.addEventListener('dongdong:achievement-check', onSync);
    window.addEventListener('dongdong:photo-album-changed', onSync);
    window.addEventListener('dongdong:pet-bond-changed', onSync);
    window.addEventListener('dongdong:story-theater-changed', onSync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dongdong:coins-changed', onSync);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, onSync);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onSync);
      window.removeEventListener('dongdong:achievement-check', onSync);
      window.removeEventListener('dongdong:photo-album-changed', onSync);
      window.removeEventListener('dongdong:pet-bond-changed', onSync);
      window.removeEventListener('dongdong:story-theater-changed', onSync);
      clearTransientTimers();
    };
  }, [open, refreshLiveData, clearTransientTimers]);

  // Reset transient state, filters, and reload live data unconditionally on save-slot switches
  useEffect(() => {
    const onSaveSlotChanged = () => {
      clearTransientTimers();
      backdropDownRef.current = false;
      setToast(null);
      setRecentClaimIds([]);
      setActiveTab('all');
      setStatusFilter('all');
      refreshLiveData();
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [clearTransientTimers, refreshLiveData]);

  // Track horizontal overflow on category tablist for edge fades & chevrons
  useEffect(() => {
    if (!open) return;
    const el = tablistRef.current;
    if (!el) return;
    let cancelled = false;
    const updateScrollCues = () => {
      if (cancelled) return;
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setCanScrollTabsLeft((prev) => (prev === left ? prev : left));
      setCanScrollTabsRight((prev) => (prev === right ? prev : right));
    };
    updateScrollCues();
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      updateScrollCues();
      raf2 = window.requestAnimationFrame(updateScrollCues);
    });
    const timerId = window.setTimeout(updateScrollCues, 160);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) updateScrollCues();
      });
    }
    el.addEventListener('scroll', updateScrollCues, { passive: true });
    window.addEventListener('resize', updateScrollCues);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollCues) : null;
    if (ro) {
      ro.observe(el);
      for (const child of Array.from(el.children)) {
        ro.observe(child);
      }
    }
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(timerId);
      el.removeEventListener('scroll', updateScrollCues);
      window.removeEventListener('resize', updateScrollCues);
      ro?.disconnect();
    };
  }, [open, statuses]);

  // Topmost-dialog & fullscreen-first ESC key dismissal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      if (e.key !== 'Escape') return;
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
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
      clearTransientTimers();
    };
  }, [clearTransientTimers]);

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
      if (!res.ok) {
        if (!res.alreadyClaimed && !res.notUnlocked && !res.notFound) {
          soundEngine.playHurt();
          notify('本地存档空间不足，暂无法领取成就奖励，请先清理或导出备份', 'error');
        }
        return;
      }
      if (!res.achievement) return;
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
    if (res.ok === false) {
      soundEngine.playHurt();
      notify('本地存档空间不足，暂无法领取成就奖励，请先清理或导出备份', 'error');
      return;
    }
    if (res.claimedCount <= 0) return;
    soundEngine.playSecretUnlock();
    setHoneyCoins(res.coinsTotal);
    setStatuses(getAllAchievementStatuses());
    flashClaimedCards(res.newlyClaimedIds);
    showToast(
      `已领取 ${res.claimedCount} 项成就奖励`,
      res.coinsEarned
    );
    notify(
      `已一键领取 ${res.claimedCount} 项成就奖励，共 +${res.coinsEarned} 蜜罐币`,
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

  const tabMaskImage =
    canScrollTabsLeft && canScrollTabsRight
      ? 'linear-gradient(to right, transparent 0px, black 28px, black calc(100% - 28px), transparent 100%)'
      : canScrollTabsLeft
        ? 'linear-gradient(to right, transparent 0px, black 28px, black 100%)'
        : canScrollTabsRight
          ? 'linear-gradient(to right, black 0px, black calc(100% - 28px), transparent 100%)'
          : undefined;

  return (
    <div
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#18120c]/75"
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇全镇成就殿堂' : '东东小镇全站成就殿堂'}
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
      {/* Warm Oak Outer Frame + Editorial Cream Paper Trophy Hall */}
      <div
        ref={modalRef}
        className="px-modal h-[min(100%,760px)] max-h-full w-full max-w-5xl !bg-[#f8f3e8] !text-[#1f1b16]"
      >
        {/* ==================== Warm Oak Header ==================== */}
        <div className="px-modal-head shrink-0 flex-nowrap gap-2 px-3 py-2 sm:px-5 [@media(max-height:480px)]:py-1">
          {/* Title Crest */}
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name="trophy" size={18} className="shrink-0" />
            <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              成就殿堂
            </h2>
            <span className="hidden shrink-0 whitespace-nowrap text-[11px] font-bold text-[#f6e6c4]/85 tabular-nums sm:inline">
              · {summary.unlocked}/{summary.total} ({summary.pct}%)
            </span>
          </div>

          {/* Actions, Wallet & Close */}
          <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
            {onOpenDailyQuests && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenDailyQuests();
                }}
                title="每日悬赏"
                aria-label="打开每日悬赏"
                className="px-btn !px-2 !py-1 text-xs whitespace-nowrap sm:!px-2.5"
              >
                <PixelUiIcon name="notes" size={13} />
                <span className="hidden sm:inline">每日悬赏</span>
              </button>
            )}
            <div className="px-plate inline-flex shrink-0 items-center gap-1 !px-2 !py-0.5 text-xs whitespace-nowrap tabular-nums sm:!px-2.5">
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
              aria-label="关闭成就殿堂"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ==================== Editorial Cream Paper Interior ==================== */}
        <div className="editorial-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16]">
          {/* Single-Row Progress & Calm Claim-All Strip */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#dfd6c5] bg-[#f1eadc] px-4 py-2.5 md:flex-nowrap sm:px-5 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1">
            <div className="flex min-w-0 flex-1 items-center gap-3 text-xs">
              <span className="shrink-0 whitespace-nowrap font-semibold text-[#1f1b16] tabular-nums">
                总完成度 {summary.pct}%
              </span>
              <div className="h-1.5 flex-1 overflow-hidden bg-[#dfd6c5]">
                <div
                  className="h-full bg-[#1e6b52] transition-all duration-300"
                  style={{ width: `${summary.pct}%` }}
                />
              </div>
              <span className="hidden shrink-0 whitespace-nowrap font-mono text-xs text-[#6b6052] tabular-nums sm:inline">
                已领 {summary.claimed}/{summary.total}
              </span>
            </div>

            {summary.unclaimedReady > 0 ? (
              <button
                type="button"
                onClick={handleClaimAll}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap bg-[#8c5a14] px-3 py-1.5 text-xs font-semibold text-[#faf6ee] tabular-nums transition-colors hover:bg-[#70470e]"
              >
                <PixelUiIcon name="chest" size={13} />
                <span>一键领取全部 (+{summary.unclaimedCoins} 蜜罐币)</span>
              </button>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-[#6b6052]">
                <PixelUiIcon name="check" size={13} />
                <span>{summary.claimed === summary.total ? '全部集齐' : '暂无待领'}</span>
              </span>
            )}
          </div>

          {/* Clean Underline Category Tabs + Quiet Status Quick-Filter Bar */}
          <div className="flex shrink-0 flex-col items-stretch gap-1 border-b border-[#dfd6c5] bg-[#f1eadc] px-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:px-5 lg:flex-nowrap [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)_and_(min-width:640px)]:flex-nowrap [@media(max-height:480px)_and_(min-width:640px)]:gap-1.5">
            <div className="flex min-w-0 w-full items-center gap-1 lg:w-auto lg:flex-1 [@media(max-height:480px)_and_(min-width:640px)]:w-auto [@media(max-height:480px)_and_(min-width:640px)]:flex-1">
              {(canScrollTabsLeft || canScrollTabsRight) && (
                <button
                  type="button"
                  title="向左滚动分类"
                  aria-label="向左滚动分类"
                  disabled={!canScrollTabsLeft}
                  onClick={() => {
                    tablistRef.current?.scrollBy({ left: -160, behavior: 'smooth' });
                  }}
                  className="px-btn px-btn-accent inline-flex h-7 w-7 shrink-0 !min-h-[28px] !min-w-[28px] !px-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none"
                >
                  <ChevronLeft className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                </button>
              )}
              <div className="relative min-w-0 flex-1 overflow-hidden">
                <div
                  ref={tablistRef}
                  role="tablist"
                  aria-label="按成就分类筛选"
                  style={
                    tabMaskImage
                      ? { maskImage: tabMaskImage, WebkitMaskImage: tabMaskImage }
                      : undefined
                  }
                  onKeyDown={(e) => {
                    if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
                    if (
                      e.key !== 'ArrowLeft' &&
                      e.key !== 'ArrowRight' &&
                      e.key !== 'Home' &&
                      e.key !== 'End'
                    ) {
                      return;
                    }
                    const tabIds: ReadonlyArray<'all' | AchievementCategory> = [
                      'all',
                      ...ACHIEVEMENT_CATEGORIES.map((c) => c.id),
                    ];
                    const tabs = Array.from(
                      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                    );
                    if (tabs.length === 0) return;
                    const focusedIdx = tabs.findIndex((btn) => btn === document.activeElement);
                    const curIdx =
                      focusedIdx >= 0 ? focusedIdx : Math.max(0, tabIds.indexOf(activeTab));
                    let nextIdx = curIdx;
                    if (e.key === 'ArrowRight') {
                      nextIdx = (curIdx + 1) % tabIds.length;
                    } else if (e.key === 'ArrowLeft') {
                      nextIdx = (curIdx - 1 + tabIds.length) % tabIds.length;
                    } else if (e.key === 'Home') {
                      nextIdx = 0;
                    } else if (e.key === 'End') {
                      nextIdx = tabIds.length - 1;
                    }
                    e.preventDefault();
                    const nextId = tabIds[nextIdx];
                    if (nextId !== undefined) {
                      handleSelectTab(nextId);
                      const target = tabs[nextIdx];
                      target?.focus();
                      target?.scrollIntoView({ block: 'nearest', inline: 'center' });
                    }
                  }}
                  className="flex w-full items-center gap-1 sm:gap-1.5 overflow-x-auto overflow-y-hidden py-1.5 pr-7 scroll-px-6 scroll-pr-7 snap-x snap-proximity no-scrollbar [@media(max-height:480px)]:py-1"
                >
              {/* All Tab */}
              <button
                id="trophy-tab-all"
                type="button"
                role="tab"
                aria-selected={activeTab === 'all'}
                aria-controls="trophy-hall-tabpanel"
                tabIndex={activeTab === 'all' ? 0 : -1}
                onClick={(e) => {
                  handleSelectTab('all');
                  e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' });
                }}
                data-active={activeTab === 'all' ? 'true' : 'false'}
                className="px-tab shrink-0 snap-start !px-2 !py-1 sm:!px-2.5 sm:!py-1.5 text-xs [@media(max-height:480px)]:!min-h-[26px] [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px] [@media(max-height:480px)]:gap-1"
              >
                <PixelUiIcon name="trophy" size={13} />
                <span>全部</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">
                  {summary.unlocked}/{summary.total}
                </span>
                {summary.unclaimedReady > 0 && (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center bg-[#b83b3b] px-1 font-mono text-[11px] font-semibold text-[#faf6ee] tabular-nums">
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
                    id={`trophy-tab-${cat.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls="trophy-hall-tabpanel"
                    tabIndex={isActive ? 0 : -1}
                    onClick={(e) => {
                      handleSelectTab(cat.id);
                      e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' });
                    }}
                    data-active={isActive ? 'true' : 'false'}
                    className="px-tab shrink-0 snap-start !px-2 !py-1 sm:!px-2.5 sm:!py-1.5 text-xs [@media(max-height:480px)]:!min-h-[26px] [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:!py-0.5 [@media(max-height:480px)]:!text-[11px] [@media(max-height:480px)]:gap-1"
                  >
                    <PixelUiIcon name={CATEGORY_ICON_MAP[cat.id]} size={13} />
                    <span>{cat.label}</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-75">
                      {st.unlocked}/{st.total}
                    </span>
                    {st.claimable > 0 && (
                      <span className="inline-flex h-4 min-w-[16px] items-center justify-center bg-[#b83b3b] px-1 font-mono text-[11px] font-semibold text-[#faf6ee] tabular-nums">
                        {st.claimable}
                      </span>
                    )}
                  </button>
                );
              })}
                </div>
              </div>
              {(canScrollTabsLeft || canScrollTabsRight) && (
                <button
                  type="button"
                  title="向右滚动分类"
                  aria-label="向右滚动分类"
                  disabled={!canScrollTabsRight}
                  onClick={() => {
                    tablistRef.current?.scrollBy({ left: 160, behavior: 'smooth' });
                  }}
                  className="px-btn px-btn-accent inline-flex h-7 w-7 shrink-0 !min-h-[28px] !min-w-[28px] !px-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none"
                >
                  <ChevronRight className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Quiet Status Segmented Filter */}
            <div
              role="group"
              aria-label="按解锁状态筛选成就"
              className="mb-1.5 mt-0 inline-flex shrink-0 self-start items-center border border-[#d8cebc] bg-[#fffdf8] text-[11px] sm:my-1.5 sm:self-auto [@media(max-height:480px)]:mb-1 [@media(max-height:480px)]:mt-0 [@media(max-height:480px)_and_(min-width:640px)]:my-1"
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
                    className={`inline-flex cursor-pointer items-center gap-1 px-2.5 py-1 transition-colors tabular-nums [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[10.5px] ${
                      active
                        ? pill.accent
                          ? 'bg-[#8c5a14] font-semibold text-[#faf6ee]'
                          : 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                        : pill.accent
                          ? 'font-semibold text-[#8c5a14] hover:bg-[#fdf7ea]'
                          : 'font-medium text-[#5c5346] hover:bg-[#f1eadc] hover:text-[#1f1b16]'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span className="font-mono text-[11px] opacity-80 [@media(max-height:480px)]:text-[10px]">
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Calm Claim Toast Banner */}
          {toast && (
            <div className="shrink-0 px-4 pt-3 sm:px-5">
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between gap-2 border border-[#b7d8c9] bg-[#e6f2ec] px-3.5 py-2 text-xs font-semibold text-[#154534]"
              >
                <div className="flex items-center gap-2">
                  <PixelUiIcon name="check" size={14} />
                  <span>{toast.text}</span>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono font-semibold text-[#1e6b52] tabular-nums">
                  <span>+{toast.coins}</span>
                  <PixelUiIcon name="honey" size={12} />
                </span>
              </div>
            </div>
          )}

          {/* Warm Paper Trophy Cards Grid */}
          <div
            role="tabpanel"
            id="trophy-hall-tabpanel"
            aria-labelledby={`trophy-tab-${activeTab}`}
            className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5 [@media(max-height:480px)]:space-y-2 [@media(max-height:480px)]:p-2 [[data-px-fullscreen=true]_&]:space-y-4 [[data-px-fullscreen=true]_&]:p-6"
          >
            {/* Collapsible Story Relic Pedestals (Default Closed so Achievements are Instant) */}
            <details className="group overflow-hidden border border-[#dfd6c5] bg-[#fffdf8]">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[#1f1b16] hover:bg-[#f8f3e8] [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1.5">
                <span className="inline-flex items-center gap-2">
                  <PixelUiIcon name="crown" size={14} />
                  <span>
                    剧情剧场纪念陈列（{STORY_TROPHY_SHELF.filter((s) => storySave.clearedBooks.includes(s.bookId)).length}/{STORY_TROPHY_SHELF.length}）
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#786c5c] transition-transform group-open:rotate-180" />
              </summary>
              <div className="grid grid-cols-1 gap-2.5 border-t border-[#ebe3d5] bg-[#f8f3e8] p-3 sm:grid-cols-3">
                {STORY_TROPHY_SHELF.map((item) => {
                  const unlocked = storySave.clearedBooks.includes(item.bookId);
                  const deathsFound = (storySave.discoveredDeaths[item.bookId] ?? []).length;
                  return (
                    <div
                      key={item.bookId}
                      title={`${item.storyTitle} · ${item.landmark}`}
                      className={`flex items-center gap-2.5 border border-l-[3px] px-3 py-2.5 ${
                        unlocked
                          ? item.accent
                          : 'border-[#dfd6c5] border-l-[#cfc4b0] bg-[#f1eadc] opacity-75'
                      }`}
                    >
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center border border-[#dfd6c5] bg-[#fffdf8] ${
                          unlocked ? '' : 'grayscale opacity-55'
                        }`}
                      >
                        <PixelUiIcon name={item.icon} size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-[#1f1b16]">
                          {item.title}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#6b6052]">
                          {unlocked ? '已陈列' : '待解锁'} · 死法 {deathsFound}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </details>

            {visibleStatuses.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 border border-[#dfd6c5] bg-[#fffdf8] px-6 py-10 text-center">
                <PixelUiIcon name="sparkle" size={20} />
                <div className="text-sm font-semibold text-[#1f1b16]">
                  {statusFilter === 'claimable'
                    ? '当前分类下的待领奖励已全部领取。'
                    : statusFilter === 'unlocked'
                      ? '当前分类暂未解锁成就，前往小镇探索即可积累进度。'
                      : '当前分类下的成就已全部解锁。'}
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectStatusFilter('all')}
                  className="cursor-pointer bg-[#1e6b52] px-4 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                >
                  查看全部成就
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
                      className={`flex flex-col justify-between gap-2.5 border border-l-[3px] p-3 transition-colors [[data-px-fullscreen=true]_&]:p-3.5 ${
                        claimable
                          ? 'border-[#d8be90] border-l-[#8c5a14] bg-[#fdfaf2]'
                          : claimed
                            ? 'border-[#b7d8c9] border-l-[#1e6b52] bg-[#f7faf8]'
                            : 'border-[#dfd6c5] border-l-[#cfc4b0] bg-[#fffdf8]'
                      } ${isJustClaimed ? 'ring-1 ring-[#1e6b52]' : ''}`}
                    >
                      {/* Top Row: Medal Icon + Title & Concise 2-Line Condition */}
                      <div className="flex items-start gap-2.5">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center border ${
                            claimable
                              ? 'border-[#d8be90] bg-[#fdf7ea]'
                              : unlocked
                                ? 'border-[#b7d8c9] bg-[#e6f2ec]'
                                : 'border-[#e5ddd0] bg-[#f1eadc] grayscale opacity-70'
                          }`}
                        >
                          <PixelUiIcon name={resolveAchievementIcon(def)} size={19} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3
                              className={`truncate text-[13.5px] font-bold ${
                                unlocked ? 'text-[#1f1b16]' : 'text-[#5c5346]'
                              }`}
                            >
                              {def.title}
                            </h3>
                            {activeTab === 'all' && (
                              <span className="shrink-0 whitespace-nowrap border border-[#e5ddd0] bg-[#f1eadc] px-1.5 py-0.5 text-[11px] font-medium text-[#6b6052]">
                                {ACHIEVEMENT_CATEGORY_MAP[def.category].label}
                              </span>
                            )}
                          </div>
                          <p
                            title={def.desc}
                            className="mt-0.5 line-clamp-2 text-xs leading-snug text-[#6b6052]"
                          >
                            {def.desc}
                          </p>
                        </div>
                      </div>

                      {/* Bottom Row: Clean Progress Bar + Action Button */}
                      <div className="flex items-center gap-2.5 border-t border-[#ebe3d5] pt-2.5">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden bg-[#e5ddd0]">
                            <div
                              className={`h-full transition-all duration-300 ${
                                claimable ? 'bg-[#8c5a14]' : 'bg-[#1e6b52]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="shrink-0 font-mono text-xs font-medium text-[#5c5346] tabular-nums">
                            {clampedProgress}/{def.target}
                          </span>
                        </div>

                        <div className="shrink-0">
                          {claimable ? (
                            <button
                              type="button"
                              onClick={() => handleClaimSingle(def.id)}
                              className="inline-flex cursor-pointer items-center gap-1 bg-[#1e6b52] px-2.5 py-1 text-xs font-semibold text-[#faf6ee] tabular-nums transition-colors hover:bg-[#175440]"
                            >
                              <span>领取 +{def.rewardCoins}</span>
                              <PixelUiIcon name="honey" size={12} />
                            </button>
                          ) : claimed ? (
                            <span className="inline-flex select-none items-center gap-1 border border-[#b7d8c9] bg-[#e6f2ec] px-2 py-0.5 text-xs font-medium text-[#175440]">
                              <PixelUiIcon name="check" size={12} />
                              <span>已领</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 border border-[#dfd6c5] bg-[#f1eadc] px-2 py-0.5 font-mono text-xs font-medium text-[#6b6052] tabular-nums">
                              <span>+{def.rewardCoins}</span>
                              <PixelUiIcon name="honey" size={11} />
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

          {/* ==================== Editorial Footer ==================== */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#dfd6c5] bg-[#f1eadc] px-4 py-2 text-xs text-[#6b6052] sm:px-5 [@media(max-height:480px)]:hidden">
            <span className="truncate">
              <span className="sm:hidden">成就与奖励实时同步 · 右上角可全屏或关闭</span>
              <span className="hidden sm:inline">
                成就与奖励实时同步 · Alt + Enter 弹窗全屏 · Esc 退出全屏或关闭
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
