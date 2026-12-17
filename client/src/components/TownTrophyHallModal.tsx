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
  type TownAchievementDef,
} from '../lib/townAchievements';
import { getTownHoneyCoins } from '../lib/townEconomy';
import { loadStoryTheaterSave, type StoryBookId } from '../lib/storyTheaterTypes';
import { EDITION } from '../lib/editionConfig';
import { soundEngine } from '../lib/sound';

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
      data-px-theme="cabin"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5"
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
      <div className="px-modal max-h-[92vh] w-full max-w-4xl">
        {/* ==================== Oak Ribbon Header ==================== */}
        <div className="px-modal-head flex-wrap gap-3 px-4 py-3 sm:px-5">
          {/* Title Crest */}
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] bg-[#fae094] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#b47822]">
              <PixelUiIcon name="trophy" size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black tracking-wide text-[var(--px-head-fg)] sm:text-xl">
                  {EDITION.isPureGame ? '福瑞小镇' : '东东小镇'} · 全站成就殿堂
                </h2>
                <span className="px-badge hidden sm:inline-flex">
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>{summary.total} 项全球成就</span>
                </span>
              </div>
              <p className="mt-0.5 text-xs font-semibold text-[#fde59c]/90">
                记录你在田园生活、地牢肉鸽、躺平宿舍、三大剧情副本与 {EDITION.hasStudyFeatures ? 29 : 25} 款游艺街机中的每一步闪耀足迹
              </p>
            </div>
          </div>

          {/* Wallet + Close */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-2.5">
            {onOpenDailyQuests && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenDailyQuests();
                }}
                className="px-btn"
              >
                <PixelUiIcon name="notes" size={15} />
                <span>每日悬赏</span>
              </button>
            )}
            <div className="px-plate relative px-3 py-1.5">
              <PixelUiIcon name="honey" size={18} />
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] font-bold text-[#fde59c]/85">
                  蜜罐币钱包
                </span>
                <span className="text-sm font-black tabular-nums text-[#fef08a] sm:text-base">
                  {honeyCoins.toLocaleString()}
                </span>
              </div>
              {toast && (
                <span
                  key={toast.id}
                  className="absolute -bottom-3 right-1 inline-flex items-center gap-0.5 border-2 border-[var(--px-ink)] bg-[#facc15] px-1.5 py-0.5 text-[10px] font-black text-[#381e0c] animate-bounce"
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

        {/* ==================== Overall Progress, Claim-All & Story Relics Band ==================== */}
        <div className="shrink-0 border-b-2 border-[var(--px-ink)] bg-[#4a2612] px-4 py-3 text-[#fff3d1] sm:px-5">
          {/* Overall Progress & Claim-All Bar */}
          <div className="flex flex-col gap-3 border-2 border-[var(--px-ink)] bg-[#361b0c] p-3 shadow-[inset_0_2px_0_rgba(255,224,150,0.12),inset_0_-2px_0_rgba(0,0,0,0.45)] sm:flex-row sm:items-center sm:p-3.5">
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <PixelUiIcon name="star" size={16} />
                  <span className="font-extrabold text-[#fef3c7]">
                    {summary.unlocked} / {summary.total} 成就已解锁
                  </span>
                  <span className="font-semibold text-[#e7c79a]">
                    ({summary.pct}%)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      const sample =
                        statuses.find((s) => s.unlocked)?.def ?? statuses[0]?.def;
                      window.dispatchEvent(
                        new CustomEvent('dongdong:achievement-toast-preview', {
                          detail: sample
                            ? {
                                id: `preview_${sample.id}_${Date.now()}`,
                                category: sample.category,
                                title: sample.title,
                                desc: sample.desc,
                                rewardCoins: sample.rewardCoins,
                              }
                            : undefined,
                        })
                      );
                    }}
                    title="预览 Steam 风格 16-bit 成就解锁横幅动画"
                    className="inline-flex items-center gap-1 border border-[#facc15]/60 bg-[#522910] px-1.5 py-0.5 text-[10px] font-black text-[#fef08a] transition hover:bg-[#6b3616]"
                  >
                    <PixelUiIcon name="sparkle" size={11} />
                    <span>预览横幅</span>
                  </button>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#e7c79a]">
                  <span>
                    已领奖{' '}
                    <strong className="text-[#fde68a]">
                      {summary.claimed}/{summary.total}
                    </strong>
                  </span>
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    累计赏金{' '}
                    <strong className="inline-flex items-center gap-0.5 text-[#fbbf24]">
                      <span>{summary.earnedCoins}/{summary.totalRewardPool}</span>
                      <PixelUiIcon name="honey" size={13} />
                    </strong>
                  </span>
                </div>
              </div>

              {/* 16-Bit Segmented Golden Progress Bar */}
              <div className="px-bar h-3.5 w-full">
                <div
                  className="px-bar-fill transition-all duration-300"
                  style={{
                    width: `${summary.pct}%`,
                    backgroundColor: '#f59e0b',
                  }}
                />
              </div>
            </div>

            {/* One-click Claim All Button whenever unclaimedReady > 0 */}
            {summary.unclaimedReady > 0 ? (
              <button
                type="button"
                onClick={handleClaimAll}
                className="px-btn px-btn-accent shrink-0 px-4 py-2 text-xs sm:text-sm"
              >
                <PixelUiIcon name="chest" size={16} className="animate-bounce" />
                <span>一键领取全部奖励</span>
                <span className="inline-flex items-center gap-0.5 border border-[var(--px-ink)] bg-[#351b09]/15 px-1.5 py-0.5 text-[11px] font-black text-[#351b09]">
                  <span>+{summary.unclaimedCoins}</span>
                  <PixelUiIcon name="honey" size={12} />
                </span>
              </button>
            ) : (
              <div className="px-plate shrink-0 px-3 py-2 text-xs">
                <PixelUiIcon name="check" size={14} />
                <span>
                  {summary.claimed === summary.total
                    ? '全站荣誉已圆满集齐！'
                    : '暂无待领取赏金'}
                </span>
              </div>
            )}
          </div>

          {/* 3 Story Dungeon Relic Pedestals */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {STORY_TROPHY_SHELF.map((item) => {
              const unlocked = storySave.clearedBooks.includes(item.bookId);
              const deathsFound = (storySave.discoveredDeaths[item.bookId] ?? []).length;
              return (
                <div
                  key={item.bookId}
                  className={`flex items-center gap-2.5 border-2 px-3 py-2 transition ${
                    unlocked
                      ? `bg-gradient-to-r ${item.accent}`
                      : 'border-[var(--px-ink)] bg-[#261208] opacity-80'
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
                        className={`shrink-0 border px-1.5 py-0.5 text-[9px] font-black ${
                          unlocked
                            ? 'border-emerald-400/60 bg-emerald-950/75 text-emerald-200'
                            : 'border-[var(--px-ink)] bg-black/45 text-amber-200/75'
                        }`}
                      >
                        {unlocked ? '已陈列' : '待解锁'}
                      </span>
                    </div>
                    <div className="truncate text-[10px] font-semibold text-[#e7c79a]">
                      {item.landmark} · 死法图鉴 {deathsFound}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ==================== Category Filter Tabs ==================== */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b-2 border-[var(--px-ink)] bg-[#5a3118] px-4 py-2.5 sm:px-5">
          {/* All Tab */}
          <button
            type="button"
            onClick={() => handleSelectTab('all')}
            data-active={activeTab === 'all' ? 'true' : undefined}
            className="px-tab shrink-0"
          >
            <PixelUiIcon name="trophy" size={15} />
            <span>全部 {TOWN_ACHIEVEMENTS.length}</span>
            <span
              className={`ml-0.5 border border-[var(--px-ink)] px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                activeTab === 'all'
                  ? 'bg-[#381e0c]/15 text-[#381e0c]'
                  : 'bg-[#2a170b]/55 text-[#fde59c]'
              }`}
            >
              {summary.unlocked}/{summary.total}
            </span>
            {summary.unclaimedReady > 0 && (
              <span className="absolute -top-2 -right-2 flex h-[18px] min-w-[18px] items-center justify-center border-2 border-[var(--px-ink)] bg-[#dc3b3b] px-1 text-[10px] font-black text-white">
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
                data-active={isActive ? 'true' : undefined}
                className="px-tab shrink-0"
              >
                <PixelUiIcon name={CATEGORY_ICON_MAP[cat.id]} size={15} />
                <span>{cat.label}</span>
                <span
                  className={`ml-0.5 border border-[var(--px-ink)] px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                    isActive
                      ? 'bg-[#381e0c]/15 text-[#381e0c]'
                      : 'bg-[#2a170b]/55 text-[#fde59c]'
                  }`}
                >
                  {st.unlocked}/{st.total}
                </span>
                {st.claimable > 0 && (
                  <span className="absolute -top-2 -right-2 flex h-[18px] min-w-[18px] items-center justify-center border-2 border-[var(--px-ink)] bg-[#dc3b3b] px-1 text-[10px] font-black text-white">
                    {st.claimable}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ==================== Celebration Toast Banner ==================== */}
        {toast && (
          <div className="shrink-0 bg-[#ebd1a1] px-4 pt-2.5 sm:px-5">
            <div className="flex items-center justify-between gap-2 border-2 border-[var(--px-ink)] bg-[#fef3c7] px-3.5 py-2 text-xs font-extrabold text-[#3b210e] shadow-[inset_0_2px_0_#fffbeb,3px_3px_0_rgba(42,23,11,0.3)] sm:text-sm">
              <div className="flex items-center gap-2">
                <PixelUiIcon name="firework" size={16} />
                <span>{toast.text}</span>
              </div>
              <span className="px-badge shrink-0">
                <span>+{toast.coins}</span>
                <PixelUiIcon name="honey" size={13} />
              </span>
            </div>
          </div>
        )}

        {/* ==================== Parchment Trophy Cards Grid ==================== */}
        <div
          className="min-h-0 flex-1 overflow-y-auto p-4 text-[var(--px-fg)] sm:p-5"
          style={{
            backgroundColor: '#ebd1a1',
            backgroundImage:
              'radial-gradient(rgba(92, 48, 16, 0.12) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        >
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {visibleStatuses.map((item) => {
              const { def, clampedProgress, pct, unlocked, claimed, claimable } =
                item;
              const catMeta = ACHIEVEMENT_CATEGORY_MAP[def.category];
              const isJustClaimed = recentClaimIds.includes(def.id);

              return (
                <div
                  key={def.id}
                  className={`px-card relative flex flex-col justify-between gap-3 p-3.5 transition-all duration-150 ${
                    claimable
                      ? '!bg-[#fff7d6]'
                      : claimed
                        ? '!bg-[#fffaf0]'
                        : '!bg-[#f6e6c4]'
                  } ${isJustClaimed ? 'outline-2 outline-[#d97706]' : ''}`}
                >
                  {/* Claimable Shimmer Corner Tag */}
                  {claimable && (
                    <span className="absolute -top-2.5 right-3 inline-flex items-center gap-1 border-2 border-[var(--px-ink)] bg-[#ea580c] px-2 py-0.5 text-[10px] font-black text-[#fffbeb]">
                      <PixelUiIcon name="sparkle" size={12} />
                      <span>可领取赏金</span>
                    </span>
                  )}

                  {/* Top Row: Medal Icon + Title & Desc */}
                  <div className="flex items-start gap-3">
                    {/* Medallion */}
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center border-2 border-[var(--px-ink)] p-1 transition-all ${
                        unlocked
                          ? 'bg-[#b47822] shadow-[inset_0_2px_0_#fff7d6,inset_0_-2px_0_#6b3d1e]'
                          : 'bg-[#bfa070] grayscale-[55%] opacity-80 shadow-[inset_0_2px_0_rgba(42,23,11,0.22)]'
                      }`}
                    >
                      <div
                        className={`flex h-full w-full items-center justify-center border border-[var(--px-ink)] ${
                          unlocked
                            ? 'bg-[#fae094] shadow-[inset_0_2px_0_rgba(42,23,11,0.2),inset_0_-1px_0_#fff7d6]'
                            : 'bg-[#dec59a] shadow-[inset_0_2px_0_rgba(42,23,11,0.18)]'
                        }`}
                      >
                        <PixelUiIcon name={resolveAchievementIcon(def)} size={22} />
                      </div>
                    </div>

                    {/* Text Body */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3
                          className={`truncate text-sm font-black sm:text-[15px] ${
                            unlocked ? 'text-[#2a170b]' : 'text-[#5c361a]'
                          }`}
                        >
                          {def.title}
                        </h3>
                        {activeTab === 'all' && (
                          <span
                            className="inline-flex items-center gap-0.5 border px-1.5 py-0.5 text-[10px] font-bold"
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
                      <p className="mt-1 text-xs leading-relaxed text-[#6b4222]">
                        {def.desc}
                      </p>
                    </div>
                  </div>

                  {/* Bottom Row: Progress Bar + Action Button / Stamp */}
                  <div className="flex items-center gap-3 border-t-2 border-[#d4b079]/70 pt-2">
                    {/* Progress Meter */}
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                        <span
                          className={
                            unlocked ? 'text-[#9a3412]' : 'text-[#754a26]'
                          }
                        >
                          {unlocked ? '已达成' : '当前进度'}
                        </span>
                        <span className="font-extrabold tabular-nums text-[#3b210e]">
                          {clampedProgress} / {def.target}
                        </span>
                      </div>
                      <div className="px-bar h-2.5 w-full">
                        <div
                          className="px-bar-fill transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: unlocked ? '#f59e0b' : '#b47822',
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
                          className="px-btn px-btn-accent px-3 py-1.5 text-xs"
                        >
                          <span>领取 +{def.rewardCoins}</span>
                          <PixelUiIcon name="honey" size={13} />
                        </button>
                      ) : claimed ? (
                        <div className="inline-flex select-none items-center gap-1 border-2 border-[var(--px-ink)] bg-[#fde68a] px-2.5 py-1 text-xs font-black text-[#451a03]">
                          <PixelUiIcon name="check" size={14} />
                          <span>已领取</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1 border-2 border-[#a87c3e] bg-[#e9ce9c] px-2.5 py-1 text-xs font-extrabold text-[#4a2612]">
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

        {/* ==================== Cozy Oak Footer ==================== */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-head-bg)] px-4 py-2.5 text-[11px] text-[#fff3d1] sm:px-5">
          <span className="inline-flex flex-wrap items-center gap-1">
            <PixelUiIcon name="sparkle" size={14} />
            <span>所有领取的</span>
            <strong className="inline-flex items-center gap-0.5 text-[#fde68a]">
              <PixelUiIcon name="honey" size={13} />
              <span>蜜罐币</span>
            </strong>
            <span>自动同步至全站钱包，可用于风语酒馆扭蛋、农场洒水器与躺平宿舍强化商店。</span>
          </span>
          <span className="font-bold text-[#fde59c]">
            ESC 或点击外部关闭
          </span>
        </div>
      </div>
    </div>
  );
}
