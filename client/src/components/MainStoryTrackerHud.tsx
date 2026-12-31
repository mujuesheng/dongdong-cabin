import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { EDITION } from '../lib/editionConfig';
import { soundEngine } from '../lib/sound';
import { tryAddTownHoneyCoins } from '../lib/townEconomy';
import { loadCookingState } from '../lib/townCooking';
import { loadDungeonClearRecords } from '../lib/dungeonClearRecords';
import { FRIEND_BOND_CHANGED_EVENT } from '../lib/friendBonding';
import {
  addDishToPantry,
  GAMEPLAY_LOOP_CHANGED_EVENT,
  loadGameplayLoopState,
} from '../lib/townGameplayLoop';
import {
  ALL_STORY_NODES,
  getCurrentActiveStoryNode,
  getStoryRegionArc,
  isStoryNodeGateSatisfied,
  loadMainStoryState,
  MAIN_STORY_CHANGED_EVENT,
  openMainStoryNode,
  triggerMainStoryWayfindZone,
  type MainStorySaveState,
} from '../lib/mainStoryScript';
import type { WorldZone } from '../lib/world';
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import { PixelUiIcon } from './PixelUiIcons';
import { preloadFriendPortraits, StorySpeakerPortrait } from './PixelPortrait';

const TRACKER_COLLAPSED_STORAGE_KEY = 'furry_town_tracker_collapsed_v1';
const WELCOME_SEEN_STORAGE_KEY = 'furry_town_welcome_seen_v1';
const WELCOME_GIFT_COINS = 50;
const WELCOME_GIFT_RECIPE_ID = 'fox_tonkotsu_ramen';

export interface MainStoryTrackerHudProps {
  currentZone?: WorldZone;
  onOpenPassport?: () => void;
  onOpenGuide?: () => void;
  /** Hide the floating tracker bar while an interactive dialogue card or fullscreen modal is active. */
  hidden?: boolean;
  /** Suppress both tracker HUD and Welcome Card while Title Screen is open. */
  suppressed?: boolean;
  /** Default to compact 1-line collapsed pill inside indoor rooms so door/bookshelf hotspots stay unobstructed. */
  compactIndoor?: boolean;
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
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    return storage.getItem(TRACKER_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readWelcomeSeen(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    return storage.getItem(WELCOME_SEEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function shouldShowNewPlayerWelcome(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (!window.localStorage) return false;
    if (readWelcomeSeen()) {
      return false;
    }
    const isFreshSave =
      loadCookingState().totalCooked === 0 &&
      loadGameplayLoopState().builtProjects.length === 0 &&
      loadDungeonClearRecords().length === 0 &&
      loadMainStoryState().completedNodeIds.length === 0;
    return isFreshSave;
  } catch {
    return false;
  }
}

function persistWelcomeSeen(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storage = window.localStorage;
    if (!storage) return false;
    storage.setItem(WELCOME_SEEN_STORAGE_KEY, 'true');
    return true;
  } catch {
    // ignore storage quota errors
    return false;
  }
}

/**
 * Global Genshin-Style 6-Region × 36-Stage Main Story Tracker HUD + 1-Time Welcome Card.
 * Tracks the active Archon Quest node across all 6 outdoor regions with 1-click wayfinding
 * and direct story launch. Zero OS emojis.
 */
export const MainStoryTrackerHud: React.FC<MainStoryTrackerHudProps> = ({
  currentZone,
  onOpenPassport,
  onOpenGuide,
  hidden = false,
  suppressed = false,
  compactIndoor = false,
}) => {
  const [storyState, setStoryState] = useState<MainStorySaveState>(() =>
    loadMainStoryState(),
  );
  const [, setSyncTick] = useState(0);
  const [collapsed, setCollapsed] = useState<boolean>(() => readInitialCollapsed());
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      (window.innerHeight <= 460 || window.innerWidth < 768),
  );
  const autoCompactZone = compactIndoor || currentZone === 'farm' || isCompactViewport;
  const [zoneCompactExpanded, setZoneCompactExpanded] = useState<boolean>(false);
  const effectiveCollapsed = autoCompactZone ? !zoneCompactExpanded : collapsed;
  const [titleScreenActive, setTitleScreenActive] = useState<boolean>(() =>
    detectTitleScreenOpen(),
  );
  const isSuppressed = suppressed || titleScreenActive;
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(
    () => !isSuppressed && !hidden && shouldShowNewPlayerWelcome(),
  );
  const [welcomeError, setWelcomeError] = useState<string | null>(null);
  const [welcomePartialClaimed, setWelcomePartialClaimed] = useState<boolean>(false);
  const welcomeClaimedRef = useRef(false);
  const welcomeDismissedInSessionRef = useRef(false);
  const welcomeDialogRef = useRef<HTMLDivElement | null>(null);

  const refreshState = useCallback(() => {
    setStoryState(loadMainStoryState());
    setSyncTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (shouldShowNewPlayerWelcome()) {
      preloadFriendPortraits('dongdong');
      preloadFriendPortraits('cuicuisha');
    }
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
    if (isSuppressed || hidden) {
      setWelcomeOpen(false);
    } else if (
      !welcomeClaimedRef.current &&
      !welcomeDismissedInSessionRef.current &&
      shouldShowNewPlayerWelcome()
    ) {
      setWelcomeOpen(true);
    }
  }, [isSuppressed, hidden]);

  useEffect(() => {
    const onSaveSlotChanged = () => {
      welcomeClaimedRef.current = readWelcomeSeen();
      welcomeDismissedInSessionRef.current = false;
      setCollapsed(readInitialCollapsed());
      setZoneCompactExpanded(false);
      setWelcomeError(null);
      setWelcomePartialClaimed(false);
      refreshState();
      setWelcomeOpen(!isSuppressed && !hidden && shouldShowNewPlayerWelcome());
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, [isSuppressed, hidden, refreshState]);

  useEffect(() => {
    refreshState();
    const onSync = () => refreshState();
    const onStorageSync = (ev: Event) => {
      const key = 'key' in ev ? (ev as StorageEvent).key : null;
      if (key === null || key === undefined || key === TRACKER_COLLAPSED_STORAGE_KEY) {
        setCollapsed(readInitialCollapsed());
      }
      if (key === null || key === undefined || key === WELCOME_SEEN_STORAGE_KEY) {
        if (readWelcomeSeen()) {
          welcomeClaimedRef.current = true;
          welcomeDismissedInSessionRef.current = true;
          setWelcomeError(null);
          setWelcomePartialClaimed(false);
          setWelcomeOpen(false);
        }
      }
      refreshState();
    };
    window.addEventListener(MAIN_STORY_CHANGED_EVENT, onSync);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onSync);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, onSync);
    window.addEventListener('dongdong:coins-changed', onSync);
    window.addEventListener('storage', onStorageSync);
    window.addEventListener('focus', onSync);
    return () => {
      window.removeEventListener(MAIN_STORY_CHANGED_EVENT, onSync);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, onSync);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, onSync);
      window.removeEventListener('dongdong:coins-changed', onSync);
      window.removeEventListener('storage', onStorageSync);
      window.removeEventListener('focus', onSync);
    };
  }, [refreshState]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setIsCompactViewport(window.innerHeight <= 460 || window.innerWidth < 768);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setZoneCompactExpanded(false);
  }, [autoCompactZone, currentZone]);

  const handleToggleCollapsed = () => {
    soundEngine.playClick();
    if (autoCompactZone) {
      setZoneCompactExpanded((prev) => !prev);
      return;
    }
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage?.setItem(TRACKER_COLLAPSED_STORAGE_KEY, String(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleAcceptWelcomeGift = useCallback(() => {
    if (welcomeClaimedRef.current) {
      if (welcomePartialClaimed) {
        soundEngine.playClick();
        setWelcomeError(null);
        setWelcomePartialClaimed(false);
        setWelcomeOpen(false);
        if (!loadMainStoryState().completedNodeIds.includes('q01_1')) {
          openMainStoryNode('q01_1');
        }
      }
      return;
    }
    if (readWelcomeSeen()) {
      welcomeClaimedRef.current = true;
      welcomeDismissedInSessionRef.current = true;
      setWelcomeError(null);
      setWelcomePartialClaimed(false);
      setWelcomeOpen(false);
      return;
    }
    setWelcomeError(null);
    if (!persistWelcomeSeen()) {
      soundEngine.playHurt();
      setWelcomeError('本地存储空间已满，无法保存启程礼领取状态，请清理浏览器存储后重试。');
      return;
    }
    welcomeClaimedRef.current = true;
    const credit = tryAddTownHoneyCoins(WELCOME_GIFT_COINS, {
      skipArcadeMultiplier: true,
    });
    if (!credit.ok) {
      try {
        window.localStorage?.removeItem(WELCOME_SEEN_STORAGE_KEY);
      } catch {
        // best-effort rollback
      }
      welcomeClaimedRef.current = false;
      soundEngine.playHurt();
      setWelcomeError('本地存储空间已满，无法写入蜜罐币启程礼，请清理浏览器存储后重试。');
      return;
    }
    welcomeDismissedInSessionRef.current = true;
    const pantryResult = addDishToPantry(WELCOME_GIFT_RECIPE_ID, 1, {
      recordDailyPillar: false,
    });
    refreshState();
    if (!pantryResult.persisted) {
      soundEngine.playHurt();
      setWelcomePartialClaimed(true);
      setWelcomeError(
        `+${WELCOME_GIFT_COINS} 蜜罐币已发放，但本地存储空间不足，元气拉面便当未能写入食橱（清理空间后可在像素厨房补做）。`,
      );
      return;
    }
    soundEngine.playSecretUnlock();
    setWelcomeError(null);
    setWelcomePartialClaimed(false);
    setWelcomeOpen(false);
    if (!loadMainStoryState().completedNodeIds.includes('q01_1')) {
      openMainStoryNode('q01_1');
    }
  }, [refreshState, welcomePartialClaimed]);

  const handleSkipWelcome = useCallback(() => {
    welcomeDismissedInSessionRef.current = true;
    soundEngine.playClick();
    persistWelcomeSeen();
    setWelcomeError(null);
    setWelcomePartialClaimed(false);
    setWelcomeOpen(false);
  }, []);

  useEffect(() => {
    if (isSuppressed || hidden || !welcomeOpen) return;
    const onWelcomeKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !isElementTopmostDialog(welcomeDialogRef.current)) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.keyCode === 229 || e.repeat) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput) return;

      if (e.key === 'Enter' || e.key === ' ') {
        if (target?.closest?.('button, a, [role="button"]')) return;
        e.preventDefault();
        e.stopPropagation();
        handleAcceptWelcomeGift();
      } else if (e.key === 'Escape') {
        if (document.fullscreenElement) return;
        e.preventDefault();
        e.stopPropagation();
        handleSkipWelcome();
      }
    };
    window.addEventListener('keydown', onWelcomeKeyDown, true);
    return () => window.removeEventListener('keydown', onWelcomeKeyDown, true);
  }, [isSuppressed, hidden, welcomeOpen, handleAcceptWelcomeGift, handleSkipWelcome]);

  const activeNode = getCurrentActiveStoryNode(storyState);
  const allDone = activeNode === null;
  const regionArc = activeNode ? getStoryRegionArc(activeNode.regionId) : null;
  const gateSatisfied = activeNode ? isStoryNodeGateSatisfied(activeNode) : true;
  const inTargetZone = Boolean(
    activeNode && currentZone && activeNode.targetZone === currentZone,
  );
  const completedCount = storyState.completedNodeIds.length;
  const totalCount = ALL_STORY_NODES.length;
  const townDisplayName = EDITION.isPureGame ? '福瑞小镇' : '东东的小屋';
  const objectiveReadyHere = Boolean(!allDone && activeNode && gateSatisfied && inTargetZone);
  const unmetGate =
    activeNode && !gateSatisfied && activeNode.gate.type !== 'none'
      ? activeNode.gate
      : null;
  const targetNpcParts = activeNode
    ? activeNode.targetNpcLabel
        .split('·')
        .map((part) => part.trim())
        .filter(Boolean)
    : [];
  const targetZoneShort = targetNpcParts[0] ?? '';
  const targetActorShort = targetNpcParts[1] ?? targetNpcParts[0] ?? '';

  const handleOpenPassportCard = useCallback(() => {
    const handler = onOpenPassport ?? onOpenGuide;
    if (!handler) return;
    soundEngine.playClick();
    handler();
  }, [onOpenPassport, onOpenGuide]);

  const handlePrimaryAction = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!activeNode) {
        soundEngine.playClick();
        openMainStoryNode('q06_6');
        return;
      }
      if (!gateSatisfied && activeNode.gate.type !== 'none') {
        soundEngine.playClick();
        triggerMainStoryWayfindZone(activeNode.gate.targetZone);
        return;
      }
      if (!inTargetZone) {
        soundEngine.playClick();
        triggerMainStoryWayfindZone(activeNode.targetZone);
      } else {
        soundEngine.playClick();
      }
    },
    [activeNode, gateSatisfied, inTargetZone],
  );

  // Region 6-stage progress cells
  const regionTotalInArc = regionArc ? regionArc.nodes.length : 6;
  const regionCompletedInArc = regionArc
    ? regionArc.nodes.filter((n) => storyState.completedNodeIds.includes(n.id)).length
    : regionTotalInArc;

  const collapsedTooltip = allDone
    ? [
        `《星穹归航纪事》全 ${totalCount}/${totalCount} 幕已归航`,
        '点击展开终章荣耀面板与大祭典重温入口',
      ].join('\n')
    : activeNode && regionArc
      ? [
          `${regionArc.chapterCode} · ${regionArc.regionName}（本区 ${regionCompletedInArc}/${regionTotalInArc} · 总进度 ${completedCount}/${totalCount}）`,
          `第 ${activeNode.order} 幕：${activeNode.title}${activeNode.puzzle ? ' [含机关]' : ''}`,
          `目标：${unmetGate ? `前置未完成 — ${unmetGate.hintText}` : activeNode.objectiveLine}`,
          objectiveReadyHere
            ? `当前可触发：寻找 ${activeNode.targetNpcLabel} 头顶金色 [!] 交互`
            : `指引：${unmetGate ? unmetGate.actionLabel : `前往 ${activeNode.locationLabel} 寻找 ${activeNode.targetNpcLabel}`}`,
          compactIndoor
            ? '室内自动收起以避让门户热区 · 点击展开'
            : currentZone === 'farm'
              ? '农场自动收起以避让选种耕作栏 · 点击展开'
              : isCompactViewport
                ? '紧凑视口自动收起 · 点击展开'
                : '点击展开主线追踪卡片',
        ].join('\n')
      : '点击展开主线追踪';

  const expandedTooltip = allDone
    ? `《星穹归航纪事》全 ${totalCount}/${totalCount} 幕已归航 · 点击打开主线手账`
    : activeNode && regionArc
      ? [
          `${regionArc.chapterCode} · ${regionArc.regionName}（本区 ${regionCompletedInArc}/${regionTotalInArc}）`,
          `第 ${activeNode.order}/${totalCount} 幕：${activeNode.title}`,
          unmetGate ? `前置：${unmetGate.hintText}` : `目标：${activeNode.objectiveLine}`,
          `点击查看《星穹归航纪事》六大地区 ${totalCount} 幕手账`,
        ].join('\n')
      : `点击查看《星穹归航纪事》六大地区 ${totalCount} 幕手账`;

  return (
    <>
      {/* ========== FLOATING TOP-LEFT COLLAPSIBLE ARCHON QUEST TRACKER ========== */}
      {!hidden && !isSuppressed && (
        <div
          data-px-theme="cabin"
          className={`pointer-events-none fixed left-[max(0.75rem,var(--safe-left))] z-20 select-none ${
            currentZone === 'farm'
              ? 'top-[calc(max(0.45rem,var(--safe-top))+142px)] max-md:[@media(pointer:coarse)_and_(min-height:461px)]:top-[calc(max(0.45rem,var(--safe-top))+160px)] md:top-[calc(max(0.5rem,var(--safe-top))+88px)] [@media(max-height:460px)_and_(max-width:439px)]:top-[calc(max(0.45rem,var(--safe-top))+124px)] [@media(max-height:460px)_and_(max-width:439px)]:left-[max(0.5rem,var(--safe-left))] [@media(max-height:460px)_and_(min-width:440px)]:!top-auto [@media(max-height:460px)_and_(min-width:440px)]:bottom-[max(0.5rem,var(--safe-bottom))] [@media(max-height:460px)_and_(min-width:440px)_and_(max-width:767px)]:left-[calc(max(0.5rem,var(--safe-left))+108px)] [@media(max-height:460px)_and_(min-width:768px)]:left-[calc(max(0.75rem,var(--safe-left))+108px)]'
              : 'top-[calc(max(0.5rem,var(--safe-top))+50px)] [@media(min-height:461px)_and_(max-height:640px)]:top-[calc(max(0.5rem,var(--safe-top))+48px)] [@media(max-height:460px)]:top-[calc(max(0.375rem,var(--safe-top))+42px)] [@media(max-height:460px)]:left-[max(0.5rem,var(--safe-left))]'
          }`}
        >
          {effectiveCollapsed ? (
            <button
              type="button"
              onClick={handleToggleCollapsed}
              aria-expanded={false}
              aria-label={collapsedTooltip}
              title={collapsedTooltip}
              className={`px-hud-bar pointer-events-auto max-w-[calc(100vw-24px)] cursor-pointer !gap-1.5 !px-2 !py-1 font-black text-[#3b210e] transition-transform hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-[#fde047] ${
                autoCompactZone ? 'text-[10.5px]' : 'text-[11px]'
              } ${objectiveReadyHere ? '!border-[#b45309]' : ''}`}
            >
              {objectiveReadyHere && (
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 shrink-0 animate-pulse border border-[#2a170b] bg-[#facc15]"
                />
              )}
              <PixelUiIcon name={allDone ? 'crown' : 'star'} size={12} />
              <span className={`truncate ${autoCompactZone ? 'max-w-[96px]' : 'max-w-[120px]'}`}>
                {allDone
                  ? '主线 · 全境归航'
                  : `主线 · ${regionArc?.regionName ?? '福瑞绒谷'}`}
              </span>
              {allDone ? (
                <span className="inline-flex shrink-0 items-center border border-[#2a170b] bg-[#fde047] px-1 py-[1px] font-mono text-[10px] leading-none font-black text-[#2a170b] tabular-nums">
                  {totalCount}/{totalCount}
                </span>
              ) : (
                <>
                  <span
                    className="inline-flex shrink-0 items-center border border-[#2a170b] bg-[#fde047] px-1 py-[1px] font-mono text-[10px] leading-none font-black text-[#2a170b] tabular-nums"
                    title={`本区进度 ${regionCompletedInArc}/${regionTotalInArc}`}
                  >
                    {regionCompletedInArc}/{regionTotalInArc}
                  </span>
                  {!autoCompactZone && (
                    <span className="hidden shrink-0 font-mono text-[10px] leading-none font-bold text-[#6b3d1e]/85 tabular-nums sm:inline">
                      总 {completedCount}/{totalCount}
                    </span>
                  )}
                </>
              )}
              {objectiveReadyHere && (
                <span className="shrink-0 border border-[#78350f] bg-[#f59e0b] px-1 py-[1px] font-mono text-[10px] leading-none font-black text-[#fffbeb]">
                  [!]
                </span>
              )}
              <span className="shrink-0 text-[10px] opacity-70" aria-hidden="true">
                ▸
              </span>
            </button>
          ) : (
            <div
              onClick={onOpenPassport || onOpenGuide ? handleOpenPassportCard : undefined}
              title={expandedTooltip}
              className="pointer-events-auto w-[252px] max-w-[calc(100vw-24px)] cursor-pointer border-2 border-[#2a170b] bg-[#f6e6c4] text-[#3b210e] transition-transform hover:-translate-y-0.5 active:translate-y-0 [@media(max-height:460px)]:max-h-[calc(100dvh-132px)] [@media(max-height:460px)]:overflow-y-auto [@media(max-height:460px)]:overscroll-contain"
              style={{
                boxShadow:
                  'inset 0 0 0 2px #6b3d1e, inset 0 2px 0 2px #b87c47, inset 0 -2px 0 2px #3e210e, 0 4px 0 0 rgba(10, 6, 4, 0.65)',
              }}
            >
              {/* Warm Oak Header */}
              <div className="flex items-center justify-between gap-1.5 border-b-2 border-[#2a170b] bg-[#6b3d1e] px-2 py-1 text-[#fff3d1]">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  {objectiveReadyHere && (
                    <span
                      aria-hidden="true"
                      className="inline-block h-2 w-2 shrink-0 border border-[#2a170b] bg-[#fde047]"
                    />
                  )}
                  <PixelUiIcon name={allDone ? 'crown' : 'star'} size={12} />
                  <span className="truncate text-[11px] font-black tracking-wide">
                    {allDone ? '主线 · 星穹归航' : (regionArc?.regionName ?? '主线')}
                  </span>
                  <span className="shrink-0 border border-[#2a170b] bg-[#fde047] px-1 py-[0.5px] font-mono text-[10px] leading-none font-black text-[#2a170b] tabular-nums">
                    {allDone ? `${totalCount}/${totalCount}` : `${activeNode?.order}/${totalCount}`}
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
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-0.5 border border-[#2a170b] bg-[#462410] px-1.5 py-[1px] text-[10px] leading-tight font-black text-[#fde59c] transition hover:bg-[#5c3016] [@media(pointer:coarse)]:min-h-[30px] [@media(pointer:coarse)]:min-w-[30px]"
                >
                  <span>收起</span>
                  <span aria-hidden="true">▾</span>
                </button>
              </div>

              {/* Body */}
              <div className="px-2 py-1.5">
                {allDone ? (
                  <div className="space-y-1.5">
                    <div
                      className="flex items-center justify-center gap-1.5 border-2 border-[#2a170b] bg-gradient-to-b from-[#fef08a] to-[#f59e0b] px-2 py-1 text-[11px] font-black text-[#3b1b06] tabular-nums"
                      style={{
                        boxShadow:
                          'inset 0 2px 0 rgba(255,255,255,0.55), inset 0 -2px 0 rgba(146,64,14,0.4)',
                      }}
                    >
                      <PixelUiIcon name="crown" size={12} />
                      <span>{totalCount} 幕主线 · 四海零距离</span>
                      <PixelUiIcon name="sparkle" size={11} />
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={handlePrimaryAction}
                        className="inline-flex cursor-pointer items-center gap-1 border border-[#2a170b] bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#451a03] transition hover:bg-[#fde68a]"
                      >
                        <PixelUiIcon name="play" size={10} />
                        <span>重温大祭典</span>
                      </button>
                      {(onOpenPassport || onOpenGuide) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenPassportCard();
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-black text-[#7c370f] underline decoration-[#b88246] underline-offset-2 transition hover:text-[#451a03]"
                        >
                          <PixelUiIcon name={onOpenPassport ? 'passport' : 'guide'} size={11} />
                          <span>{onOpenPassport ? '剧情手账' : '冒险指南'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : activeNode && regionArc ? (
                  <div className="space-y-1">
                    {/* Stage Title */}
                    <div className="flex items-start justify-between gap-1.5">
                      <span
                        title={`第 ${activeNode.order} 幕：${activeNode.title} · ${activeNode.subtitle}`}
                        className="line-clamp-2 text-[11px] leading-snug font-black text-[#3b210e]"
                      >
                        {activeNode.title}
                      </span>
                      {unmetGate ? (
                        <span className="shrink-0 border border-[#9f1239] bg-[#ffe4e6] px-1 py-[0.5px] text-[10px] font-black text-[#881337]">
                          前置
                        </span>
                      ) : activeNode.puzzle ? (
                        <span className="shrink-0 border border-[#7c370f] bg-[#fef3c7] px-1 py-[0.5px] text-[10px] font-black text-[#7c370f]">
                          含机关
                        </span>
                      ) : null}
                    </div>

                    {/* Objective 1-2 lines */}
                    <p
                      title={
                        unmetGate ? unmetGate.hintText : activeNode.objectiveLine
                      }
                      className="line-clamp-2 text-[10px] leading-snug font-bold text-[#754a26]"
                    >
                      {unmetGate ? unmetGate.hintText : activeNode.objectiveLine}
                    </p>

                    {/* 6-Stage Regional Progress Bar */}
                    <div className="flex items-center gap-1.5">
                      <div
                        className="flex h-[8px] flex-1 items-stretch gap-[2px] border-2 border-[#2a170b] bg-[#3e210e] p-[1px]"
                        role="progressbar"
                        aria-label={`本区主线进度 ${regionCompletedInArc} / ${regionTotalInArc}`}
                        aria-valuenow={regionCompletedInArc}
                        aria-valuemin={0}
                        aria-valuemax={regionTotalInArc}
                      >
                        {regionArc.nodes.map((node, idx) => {
                          const filled = storyState.completedNodeIds.includes(node.id);
                          const current = node.id === activeNode.id;
                          return (
                            <span
                              key={node.id}
                              title={`第 ${idx + 1} 幕：${node.title}（${filled ? '已完成' : current ? '进行中' : '未解锁'}）`}
                              className={`flex-1 ${current && objectiveReadyHere ? 'animate-pulse' : ''}`}
                              style={{
                                backgroundColor: filled
                                  ? '#22c55e'
                                  : current
                                    ? '#facc15'
                                    : '#593318',
                              }}
                            />
                          );
                        })}
                      </div>
                      <span
                        title={`${regionArc.regionName} 已完成 ${regionCompletedInArc}/${regionTotalInArc} 幕 · 当前第 ${activeNode.stageIndex} 幕`}
                        className="shrink-0 font-mono text-[10px] font-black text-[#5c3016] tabular-nums"
                      >
                        本区 {regionCompletedInArc}/{regionTotalInArc}
                      </span>
                    </div>

                    {/* Action Row */}
                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      {objectiveReadyHere ? (
                        <div
                          title={`当前区域可直接触发：在场景中寻找 ${activeNode.targetNpcLabel} 头顶金色 [!] 交互`}
                          className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 border-2 border-[#b45309] bg-[#fef3c7] px-1.5 py-0.5 text-[10px] font-black text-[#78350f]"
                        >
                          <span
                            aria-hidden="true"
                            className="inline-block h-1.5 w-1.5 shrink-0 animate-pulse bg-[#d97706]"
                          />
                          <PixelUiIcon name="star" size={10} />
                          <span className="truncate">
                            找金色 [!] · {targetActorShort}
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={handlePrimaryAction}
                          className="inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 border-2 border-[#2a170b] bg-[#fff4d4] px-1.5 py-0.5 text-[10px] font-black text-[#451a03] transition hover:bg-[#fde68a] active:translate-y-[1px]"
                        >
                          <PixelUiIcon
                            name={
                              unmetGate
                                ? unmetGate.type === 'instance_cleared'
                                  ? 'sword'
                                  : 'lock'
                                : 'compass'
                            }
                            size={10}
                          />
                          <span className="truncate">
                            {unmetGate
                              ? unmetGate.actionLabel
                              : `前往 · ${targetZoneShort}`}
                          </span>
                        </button>
                      )}

                      {(onOpenPassport || onOpenGuide) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenPassportCard();
                          }}
                          aria-label={
                            onOpenPassport
                              ? `查看 ${totalCount} 幕主线手账与人物志`
                              : '查看冒险指南与主线说明'
                          }
                          title={
                            onOpenPassport
                              ? `查看 ${totalCount} 幕主线手账与人物志`
                              : '查看冒险指南与主线说明'
                          }
                          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-0.5 border border-[#7c370f] bg-[#f4e3bd] px-1.5 py-0.5 text-[10px] font-black text-[#5c3016] transition hover:bg-[#fde68a] [@media(pointer:coarse)]:min-h-[30px] [@media(pointer:coarse)]:min-w-[30px]"
                        >
                          <PixelUiIcon name={onOpenPassport ? 'passport' : 'guide'} size={10} />
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========== 1-TIME SKIPPABLE NEW-PLAYER WELCOME CARD ========== */}
      {!isSuppressed && !hidden && welcomeOpen && (
        <div
          ref={welcomeDialogRef}
          data-px-theme="cabin"
          className="safe-modal-pad pointer-events-none fixed inset-0 z-30 flex items-center justify-center"
          role="dialog"
          aria-modal="false"
          aria-label={`欢迎来到${townDisplayName}`}
        >
          <div
            data-no-fullscreen="true"
            data-gamepad-scope="modal"
            className="pointer-events-auto max-h-[96dvh] w-full max-w-[376px] overflow-y-auto border-2 border-[#2a170b] bg-[#f6e6c4] text-[#3b210e]"
            style={{
              boxShadow:
                'inset 0 0 0 2px #6b3d1e, inset 0 2px 0 2px #b87c47, inset 0 -2px 0 2px #3e210e, 0 8px 0 0 rgba(10, 6, 4, 0.72)',
            }}
          >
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

            <div className="space-y-3 p-3.5">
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
                    拿着这张发烫的 404 号旧车票，收下启程行囊吧！一段横跨六大地区、三十六幕的长篇星穹物语正等你亲自揭开。
                  </p>
                </div>
              </div>

              <div className="border-2 border-[#b88246] bg-[#fff6e0] px-2.5 py-2">
                <div className="mb-1.5 flex items-center gap-1 text-[10px] font-black tracking-wide text-[#754a26]">
                  <PixelUiIcon name="chest" size={11} />
                  <span>新旅人启程礼</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex items-center gap-1.5 border border-[#b88246] bg-[#fef3c7] px-2 py-1.5 text-[11px] font-black text-[#451a03] tabular-nums">
                    <PixelUiIcon name="honey" size={14} />
                    <span>+{WELCOME_GIFT_COINS} 蜜罐币</span>
                  </div>
                  <div className="flex items-center gap-1.5 border border-[#b88246] bg-[#ffedd5] px-2 py-1.5 text-[11px] font-black text-[#7c2d12] tabular-nums">
                    <PixelUiIcon name="star" size={14} />
                    <span className="truncate">1 份元气拉面便当</span>
                  </div>
                </div>
              </div>

              {welcomeError && (
                <div
                  role="alert"
                  className="border-2 border-[#991b1b] bg-[#fee2e2] px-2.5 py-1.5 text-[11px] leading-snug font-bold text-[#7f1d1d]"
                >
                  {welcomeError}
                </div>
              )}

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={handleAcceptWelcomeGift}
                  className="px-btn flex w-full justify-center !py-2 text-xs font-black"
                >
                  <PixelUiIcon name="sparkle" size={13} />
                  <span>
                    {welcomePartialClaimed
                      ? '知道了 · 开启序章《十月十五日的早饭》'
                      : '收下启程礼 · 开启序章《十月十五日的早饭》'}
                  </span>
                </button>
                <div className="text-center text-[10px] font-bold text-[#754a26]">
                  Enter / Space 领取并启程 · Esc 跳过
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
