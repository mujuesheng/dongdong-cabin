import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { EDITION } from '../lib/editionConfig';
import { soundEngine } from '../lib/sound';
import { addTownHoneyCoins } from '../lib/townEconomy';
import { loadCookingState } from '../lib/townCooking';
import { loadDungeonClearRecords } from '../lib/dungeonClearRecords';
import { FRIEND_BOND_CHANGED_EVENT } from '../lib/friendBonding';
import {
  addDishToPantry,
  claimMainStoryChapterReward,
  GAMEPLAY_LOOP_CHANGED_EVENT,
  getMainStoryChapters,
  loadGameplayLoopState,
  type MainStoryChapter,
} from '../lib/townGameplayLoop';
import { PixelUiIcon } from './PixelUiIcons';
import { StorySpeakerPortrait } from './PixelPortrait';

const TRACKER_COLLAPSED_STORAGE_KEY = 'furry_town_tracker_collapsed_v1';
const WELCOME_SEEN_STORAGE_KEY = 'furry_town_welcome_seen_v1';
const WELCOME_GIFT_COINS = 50;
/** Valid recipe ID from COOKING_RECIPES (`狐狸秘制豚骨拉面`) so the starter bento is usable in pantry/dungeon/gifting. */
const WELCOME_GIFT_RECIPE_ID = 'fox_tonkotsu_ramen';

export interface MainStoryTrackerHudProps {
  onOpenPassport?: () => void;
  onOpenGuide?: () => void;
  /** Hide the floating tracker bar while an interactive dialogue card is displayed on screen. */
  hidden?: boolean;
  /** Suppress both tracker HUD and Welcome Card while a blocking overlay such as the Title Screen is open. */
  suppressed?: boolean;
}

function detectTitleScreenOpen(): boolean {
  if (typeof document === 'undefined') return false;
  const flag = document.documentElement.dataset.titleScreenOpen;
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return (
    Boolean(document.querySelector('[data-title-screen="furry-town"]')) ||
    EDITION.showTitleScreen
  );
}

function readInitialCollapsed(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(TRACKER_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function shouldShowNewPlayerWelcome(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    if (window.localStorage.getItem(WELCOME_SEEN_STORAGE_KEY) === 'true') {
      return false;
    }
    const isFreshSave =
      loadCookingState().totalCooked === 0 &&
      loadGameplayLoopState().builtProjects.length === 0 &&
      loadDungeonClearRecords().length === 0;
    return isFreshSave;
  } catch {
    return false;
  }
}

function persistWelcomeSeen(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(WELCOME_SEEN_STORAGE_KEY, 'true');
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Compact 16-bit Warm Oak Main Story Tracker HUD + 1-time New-Player Welcome Card.
 * Zero OS emojis: exclusively uses handcrafted `<PixelUiIcon />` glyphs and HD `<StorySpeakerPortrait />`.
 */
export const MainStoryTrackerHud: React.FC<MainStoryTrackerHudProps> = ({
  onOpenPassport,
  onOpenGuide,
  hidden = false,
  suppressed = false,
}) => {
  const [chapters, setChapters] = useState<readonly MainStoryChapter[]>(() =>
    getMainStoryChapters()
  );
  const [collapsed, setCollapsed] = useState<boolean>(() => readInitialCollapsed());
  const [titleScreenActive, setTitleScreenActive] = useState<boolean>(() =>
    detectTitleScreenOpen()
  );
  const isSuppressed = suppressed || titleScreenActive;
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(
    () => !isSuppressed && shouldShowNewPlayerWelcome()
  );
  const [justClaimedCoins, setJustClaimedCoins] = useState<number | null>(null);
  const welcomeClaimedRef = useRef(false);
  const claimToastTimerRef = useRef<number | null>(null);

  const refreshChapters = useCallback(() => {
    setChapters(getMainStoryChapters());
  }, []);

  useEffect(() => {
    const onTitleScreenChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<{ open?: boolean }> | undefined)?.detail;
      if (typeof detail?.open === 'boolean') {
        setTitleScreenActive(detail.open);
      } else {
        setTitleScreenActive(detectTitleScreenOpen());
      }
    };
    setTitleScreenActive(detectTitleScreenOpen());
    window.addEventListener('furrytown:title-screen-changed', onTitleScreenChanged);
    return () => {
      window.removeEventListener('furrytown:title-screen-changed', onTitleScreenChanged);
    };
  }, []);

  useEffect(() => {
    if (isSuppressed) {
      setWelcomeOpen(false);
    } else if (!welcomeClaimedRef.current && shouldShowNewPlayerWelcome()) {
      setWelcomeOpen(true);
    }
  }, [isSuppressed]);

  useEffect(() => {
    refreshChapters();
    const onSync = () => refreshChapters();
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onSync);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, onSync);
    window.addEventListener('dongdong:coins-changed', onSync);
    window.addEventListener('storage', onSync);
    window.addEventListener('focus', onSync);
    return () => {
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onSync);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, onSync);
      window.removeEventListener('dongdong:coins-changed', onSync);
      window.removeEventListener('storage', onSync);
      window.removeEventListener('focus', onSync);
    };
  }, [refreshChapters]);

  useEffect(() => {
    return () => {
      if (claimToastTimerRef.current !== null) {
        window.clearTimeout(claimToastTimerRef.current);
      }
    };
  }, []);

  const handleToggleCollapsed = () => {
    soundEngine.playClick();
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage?.setItem(TRACKER_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const handleClaimChapter = (chapterNum: number) => {
    const res = claimMainStoryChapterReward(chapterNum);
    if (!res.ok) return;
    soundEngine.playSecretUnlock();
    refreshChapters();
    setJustClaimedCoins(res.rewardCoins);
    if (claimToastTimerRef.current !== null) {
      window.clearTimeout(claimToastTimerRef.current);
    }
    claimToastTimerRef.current = window.setTimeout(() => {
      setJustClaimedCoins(null);
      claimToastTimerRef.current = null;
    }, 2400);
  };

  const handleAcceptWelcomeGift = useCallback(() => {
    if (welcomeClaimedRef.current) return;
    welcomeClaimedRef.current = true;
    addTownHoneyCoins(WELCOME_GIFT_COINS);
    addDishToPantry(WELCOME_GIFT_RECIPE_ID, 1);
    persistWelcomeSeen();
    soundEngine.playSecretUnlock();
    setWelcomeOpen(false);
    refreshChapters();
  }, [refreshChapters]);

  const handleSkipWelcome = useCallback(() => {
    soundEngine.playClick();
    persistWelcomeSeen();
    setWelcomeOpen(false);
  }, []);

  useEffect(() => {
    if (isSuppressed || !welcomeOpen) return;
    const onWelcomeKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (inInput) return;

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        handleAcceptWelcomeGift();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleSkipWelcome();
      }
    };
    window.addEventListener('keydown', onWelcomeKeyDown, true);
    return () => window.removeEventListener('keydown', onWelcomeKeyDown, true);
  }, [isSuppressed, welcomeOpen, handleAcceptWelcomeGift, handleSkipWelcome]);

  const handleOpenTrackerCard = useCallback(() => {
    const targetHandler = onOpenGuide ?? onOpenPassport;
    if (!targetHandler) return;
    soundEngine.playClick();
    targetHandler();
  }, [onOpenGuide, onOpenPassport]);

  const hasTrackerTarget = Boolean(onOpenGuide || onOpenPassport);

  const activeChapter = chapters.find((c) => !c.claimed) ?? null;
  const allClaimed = chapters.length > 0 && activeChapter === null;
  const townDisplayName = EDITION.isPureGame ? '福瑞小镇' : '东东的小屋';

  // Segmented pixel bar computation (up to 10 crisp integer cells)
  const segCount = activeChapter
    ? Math.min(Math.max(activeChapter.target, 1), 10)
    : 5;
  const filledSegs = activeChapter
    ? Math.min(
        segCount,
        Math.floor((activeChapter.current / Math.max(1, activeChapter.target)) * segCount)
      )
    : segCount;

  return (
    <>
      {/* ========== FLOATING TOP-LEFT COLLAPSIBLE MAIN STORY TRACKER ========== */}
      {!hidden && !isSuppressed && (
        <div
          data-px-theme="cabin"
          className="fixed top-[58px] left-2.5 z-20 select-none [@media(max-height:460px)]:top-[46px] [@media(max-height:460px)]:left-2"
        >
          {collapsed ? (
            <button
              type="button"
              onClick={handleToggleCollapsed}
              aria-expanded={false}
              title={
                allClaimed
                  ? '展开五章主线荣耀面板'
                  : `展开主线追踪：${activeChapter?.title ?? ''}`
              }
              className="px-hud-bar cursor-pointer !gap-1.5 !px-2 !py-1 text-[11px] font-black text-[#3b210e] transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <PixelUiIcon name={allClaimed ? 'crown' : 'book'} size={12} />
              <span>
                {allClaimed
                  ? '主线 · 全境荣耀'
                  : `主线 · 第${activeChapter?.chapter ?? 1}章`}
              </span>
              {activeChapter?.completed && !activeChapter.claimed && (
                <span className="inline-flex items-center gap-0.5 border border-[#2a170b] bg-[#f59e0b] px-1 py-[1px] text-[9.5px] leading-none font-black text-[#2a170b] animate-pulse">
                  <PixelUiIcon name="honey" size={9} />
                  <span>+{activeChapter.rewardCoins}</span>
                </span>
              )}
              <span className="text-[10px] opacity-70" aria-hidden="true">
                ▸
              </span>
            </button>
          ) : (
            <div
              onClick={hasTrackerTarget ? handleOpenTrackerCard : undefined}
              onKeyDown={
                hasTrackerTarget
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenTrackerCard();
                      }
                    }
                  : undefined
              }
              role={hasTrackerTarget ? 'button' : undefined}
              tabIndex={hasTrackerTarget ? 0 : undefined}
              title={
                hasTrackerTarget
                  ? onOpenGuide
                    ? '点击打开小镇漫游指南'
                    : '点击查看小镇居民手账'
                  : undefined
              }
              className={`w-[228px] max-w-[calc(100vw-20px)] border-2 border-[#2a170b] bg-[#f6e6c4] text-[#3b210e] ${
                hasTrackerTarget
                  ? 'cursor-pointer transition-transform hover:-translate-y-0.5 active:translate-y-0'
                  : ''
              }`}
              style={{
                boxShadow:
                  'inset 0 0 0 2px #6b3d1e, inset 0 2px 0 2px #b87c47, inset 0 -2px 0 2px #3e210e, 0 4px 0 0 rgba(10, 6, 4, 0.65)',
              }}
            >
              {/* Compact Warm Oak Header */}
              <div className="flex items-center justify-between gap-1.5 border-b-2 border-[#2a170b] bg-[#6b3d1e] px-2 py-1 text-[#fff3d1]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <PixelUiIcon name={allClaimed ? 'crown' : 'book'} size={12} />
                  <span className="truncate text-[10.5px] font-black tracking-wide">
                    {allClaimed
                      ? '主线 · 终章荣耀'
                      : `主线 · 第${activeChapter?.chapter ?? 1}章`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleCollapsed();
                  }}
                  aria-expanded={true}
                  title="收起主线追踪"
                  className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 border border-[#2a170b] bg-[#462410] px-1.5 py-[1px] text-[9.5px] leading-tight font-black text-[#fde59c] transition hover:bg-[#5c3016]"
                >
                  <span>收起</span>
                  <span aria-hidden="true">▾</span>
                </button>
              </div>

              {/* Compact Body */}
              <div className="px-2.5 py-2">
                {allClaimed ? (
                  <div className="space-y-1.5">
                    <div
                      className="flex items-center justify-center gap-1.5 border-2 border-[#2a170b] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] px-2 py-1 text-[11px] font-black text-[#3b1b06]"
                      style={{
                        boxShadow:
                          'inset 0 2px 0 rgba(255,255,255,0.55), inset 0 -2px 0 rgba(146,64,14,0.4)',
                      }}
                    >
                      <PixelUiIcon name="crown" size={12} />
                      <span>五章主线 · 全境荣耀</span>
                      <PixelUiIcon name="sparkle" size={11} />
                    </div>
                    {onOpenPassport && (
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            soundEngine.playClick();
                            onOpenPassport();
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-black text-[#7c370f] underline decoration-[#b88246] underline-offset-2 transition hover:text-[#451a03]"
                        >
                          <PixelUiIcon name="passport" size={11} />
                          <span>查看手账</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : activeChapter ? (
                  <div className="space-y-1.5">
                    {/* Chapter Title */}
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[11px] leading-tight font-black text-[#3b210e]">
                        {activeChapter.title}
                      </span>
                    </div>

                    {/* 1-line Objective */}
                    <p
                      title={activeChapter.objective}
                      className="truncate text-[10px] leading-tight font-bold text-[#754a26]"
                    >
                      {activeChapter.objective}
                    </p>

                    {/* Segmented Pixel Progress Bar */}
                    <div className="flex items-center gap-1.5">
                      <div
                        className="flex h-[10px] flex-1 items-stretch gap-[2px] border-2 border-[#2a170b] bg-[#3e210e] p-[1px]"
                        role="progressbar"
                        aria-valuenow={activeChapter.current}
                        aria-valuemin={0}
                        aria-valuemax={activeChapter.target}
                      >
                        {Array.from({ length: segCount }).map((_, idx) => {
                          const isFilled = idx < filledSegs;
                          return (
                            <span
                              key={idx}
                              className="flex-1"
                              style={{
                                backgroundColor: isFilled
                                  ? activeChapter.completed
                                    ? '#22c55e'
                                    : '#f59e0b'
                                  : '#593318',
                                boxShadow: isFilled
                                  ? activeChapter.completed
                                    ? 'inset 0 2px 0 #86efac'
                                    : 'inset 0 2px 0 #fef08a'
                                  : 'none',
                              }}
                            />
                          );
                        })}
                      </div>
                      <span className="shrink-0 text-[10px] font-black text-[#5c3016] tabular-nums">
                        {activeChapter.current}/{activeChapter.target}
                      </span>
                    </div>

                    {/* Action Row: Claim Reward OR View Passport */}
                    <div className="flex items-center justify-between gap-1.5 pt-0.5">
                      {activeChapter.completed && !activeChapter.claimed ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleClaimChapter(activeChapter.chapter);
                          }}
                          className="flex w-full cursor-pointer items-center justify-center gap-1 border-2 border-[#2a170b] bg-gradient-to-b from-[#fde047] via-[#facc15] to-[#eab308] px-2 py-1 text-[11px] font-black text-[#381e0c] transition hover:brightness-105 active:translate-y-[1px]"
                          style={{
                            boxShadow:
                              'inset 0 2px 0 #fef9c3, inset 0 -2px 0 #b45309, 0 2px 0 #2a170b',
                          }}
                        >
                          <PixelUiIcon name="honey" size={11} />
                          <span>领取 +{activeChapter.rewardCoins}</span>
                        </button>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#754a26] tabular-nums">
                            <PixelUiIcon name="honey" size={10} />
                            <span>+{activeChapter.rewardCoins}</span>
                          </span>
                          {onOpenPassport ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                soundEngine.playClick();
                                onOpenPassport();
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-black text-[#7c370f] underline decoration-[#b88246] underline-offset-2 transition hover:text-[#451a03]"
                            >
                              <PixelUiIcon name="passport" size={11} />
                              <span>查看手账</span>
                            </button>
                          ) : null}
                        </>
                      )}
                    </div>
                  </div>
                ) : null}

                {justClaimedCoins !== null && (
                  <div className="mt-1.5 flex items-center justify-center gap-1 border border-[#2a170b] bg-[#dcfce7] px-1.5 py-0.5 text-[10px] font-black text-[#14532d]">
                    <PixelUiIcon name="check" size={10} />
                    <span>已入账 +{justClaimedCoins} 蜜罐币</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========== 1-TIME SKIPPABLE NEW-PLAYER WELCOME CARD ========== */}
      {!isSuppressed && welcomeOpen && (
        <div
          data-px-theme="cabin"
          className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-3"
          role="dialog"
          aria-modal="false"
          aria-label={`欢迎来到${townDisplayName}`}
        >
          <div
            className="pointer-events-auto w-full max-w-[364px] border-2 border-[#2a170b] bg-[#f6e6c4] text-[#3b210e]"
            style={{
              boxShadow:
                'inset 0 0 0 2px #6b3d1e, inset 0 2px 0 2px #b87c47, inset 0 -2px 0 2px #3e210e, 0 8px 0 0 rgba(10, 6, 4, 0.72)',
            }}
          >
            {/* Cozy Warm Oak Title Bar */}
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#2a170b] bg-[#6b3d1e] px-3 py-2 text-[#fff3d1]">
              <div className="flex items-center gap-1.5 text-xs font-black tracking-wide">
                <PixelUiIcon name="sparkle" size={13} />
                <span>欢迎来到{townDisplayName}</span>
              </div>
              <button
                type="button"
                onClick={handleSkipWelcome}
                className="px-close !h-6 !w-6"
                aria-label="跳过欢迎礼卡"
                title="跳过"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-3 p-3.5">
              {/* Dual Friend Portraits */}
              <div className="flex items-center gap-2.5">
                <div className="flex shrink-0 items-center gap-1.5">
                  <StorySpeakerPortrait
                    speakerId="dongdong"
                    speakerName="东东"
                    dialogueText="欢迎来到小镇！超开心！"
                    size="md"
                    tone="wood"
                  />
                  <StorySpeakerPortrait
                    speakerId="cuicuisha"
                    speakerName="脆脆鲨"
                    dialogueText="欢迎你！一起去冒险吧！"
                    size="md"
                    tone="amber"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1 text-xs font-black text-[#6b3d1e]">
                    <PixelUiIcon name="paw" size={12} />
                    <span>东东 &amp; 脆脆鲨</span>
                  </div>
                  <p className="text-[11px] leading-relaxed font-bold text-[#4a2810]">
                    初来{townDisplayName}，先收下我们准备的启程行囊吧！种田、做料理、交亲友、闯地牢全都由你自由探索。
                  </p>
                </div>
              </div>

              {/* Starter Gift Preview Box */}
              <div className="border-2 border-[#b88246] bg-[#fff6e0] px-2.5 py-2">
                <div className="mb-1.5 flex items-center gap-1 text-[10px] font-black tracking-wide text-[#754a26]">
                  <PixelUiIcon name="chest" size={11} />
                  <span>新旅人启程礼</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex items-center gap-1.5 border border-[#b88246] bg-[#fef3c7] px-2 py-1.5 text-[11px] font-black text-[#451a03]">
                    <PixelUiIcon name="honey" size={14} />
                    <span>+50 蜜罐币</span>
                  </div>
                  <div className="flex items-center gap-1.5 border border-[#b88246] bg-[#ffedd5] px-2 py-1.5 text-[11px] font-black text-[#7c2d12]">
                    <PixelUiIcon name="star" size={14} />
                    <span className="truncate">1 份元气拉面便当</span>
                  </div>
                </div>
              </div>

              {/* Primary 1-click CTA */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAcceptWelcomeGift}
                    className="px-btn flex-1 justify-center !py-2 text-xs font-black"
                  >
                    <PixelUiIcon name="sparkle" size={13} />
                    <span>收下新手礼 · 开始冒险</span>
                  </button>
                </div>
                <div className="text-center text-[10px] font-bold text-[#754a26]">
                  Enter / Space 领取 · Esc 跳过
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
