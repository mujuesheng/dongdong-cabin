import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ARCADE_META_UPDATED_EVENT } from '../lib/arcadeMeta';
import {
  SPECIES_OPTIONS,
  type CharacterConfig,
  type PetConfig,
} from '../lib/character';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import { EDITION } from '../lib/editionConfig';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import {
  FRIEND_BOND_CHANGED_EVENT,
  FRIEND_BOND_IDS,
  FRIEND_BOND_PROFILES,
  getFriendBondInfo,
  type FriendBondId,
} from '../lib/friendBonding';
import { PixelPortrait } from './PixelPortrait';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  FRIEND_MEMORY_CHANGED_EVENT,
  FriendBondMemoryModal,
  getFriendMemoryKeepsake,
  loadUnlockedFriendMemories,
} from './FriendBondMemoryModal';
import { FriendCameoDialogCard } from './FriendCameoDialogCard';
import {
  FRIEND_CAMEO_CHANGED_EVENT,
  FRIEND_CAMEO_DEFS,
  loadFriendCameoSave,
  type FriendCameoDef,
  type FriendCameoSaveState,
  type TriggerCameoResult,
} from '../lib/friendCameoEvents';
import { getTownHoneyCoins } from '../lib/townEconomy';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  TOWN_PROSPERITY_PROJECTS,
  claimMainStoryChapterReward,
  getActiveFriendPerks,
  getMainStoryChapters,
  getProsperityProjectCost,
  loadGameplayLoopState,
  purchaseProsperityProject,
  type ProsperityProjectId,
} from '../lib/townGameplayLoop';
import {
  ALL_STORY_NODES,
  MAIN_STORY_CHANGED_EVENT,
  STORY_ENDINGS_CATALOG,
  STORY_REGION_ARCS,
  getCurrentActiveStoryNode,
  getStoryNodeStatus,
  isStoryRegionUnlocked,
  loadMainStoryState,
  openMainStoryNode,
  resolveActiveStoryEnding,
  setActiveStoryEnding,
  triggerMainStoryWayfindZone,
  type StoryRegionId,
} from '../lib/mainStoryScript';
import {
  STORY_COMPENDIUM_REGIONS,
  computeNarrativeSideProgress,
  computeStoryCastCompendium,
  computeStoryRegionProgress,
} from '../lib/storyCastCompendium';
import {
  SIDE_QUESTS,
  SIDE_QUESTS_CHANGED_EVENT,
  loadSideQuestState,
  openSideQuest,
} from '../lib/storyArcs/sideQuests';
import {
  WORLD_LORE_CHANGED_EVENT,
  WORLD_LORE_EGGS,
  WORLD_LORE_SPOTS,
  loadWorldLoreState,
} from '../lib/storyArcs/worldLoreEggs';
import {
  PASSPORT_TITLES,
  computePassportProfile,
  saveEquippedTitleId,
  type PassportProfile,
  type PassportRadarAxis,
  type PassportRadarAxisKey,
  type PassportTitleDef,
  type PassportTitleId,
} from '../lib/townPassport';

type PassportTabId = 'archive' | 'story' | 'prosperity';

const PROSPERITY_PROJECT_ICON_MAP: Readonly<Record<ProsperityProjectId, PixelUiIconName>> = {
  golden_fountain: 'rain',
  starlight_garland: 'star',
  sakura_gazebo: 'spring',
  arcade_neon_arch: 'arcade',
  furry_golden_monument: 'crown',
};

const PASSPORT_TITLE_ICON_MAP: Readonly<Record<PassportTitleId, PixelUiIconName>> = {
  newcomer: 'compass',
  angler: 'rain',
  farmer: 'autumn',
  botanist: 'spring',
  chef: 'honey',
  pet_lover: 'paw',
  photographer: 'camera',
  treasure_hunter: 'treasure',
  dorm_guardian: 'door',
  dungeon_hero: 'sword',
  arcade_star: 'arcade',
  town_legend: 'crown',
  starlight_watcher: 'star',
};

const PASSPORT_AXIS_ICON_MAP: Readonly<Record<PassportRadarAxisKey, PixelUiIconName>> = {
  pastoral: 'spring',
  dungeon: 'sword',
  dorm: 'door',
  arcade: 'arcade',
  collection: 'chest',
  pet: 'paw',
};

export interface TownPassportModalProps {
  open: boolean;
  character: CharacterConfig;
  pet: PetConfig;
  onClose: () => void;
  onOpenBackup?: () => void;
}

const PORTRAIT_LOGICAL_W = 112;
const PORTRAIT_LOGICAL_H = 68;
const PORTRAIT_SCALE = 2;

const RADAR_W = 260;
const RADAR_H = 230;

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * Draws a crisp Stardew sunlit cabin-porch pixel backdrop for the character & pet portrait.
 */
function drawPassportPortraitBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeMs: number
) {
  // Warm golden morning sky bands
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(0, 0, w, 16);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 16, w, 14);
  ctx.fillStyle = '#fed7aa';
  ctx.fillRect(0, 30, w, 12);

  // Soft pixel sun disc
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(w - 22, 6, 10, 10);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(w - 21, 7, 8, 8);

  // Drifting pixel clouds
  const cloudShift = Math.floor(timeMs / 900) % (w + 30);
  const cx1 = (14 + cloudShift) % (w + 24) - 12;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx1, 8, 16, 4);
  ctx.fillRect(cx1 + 3, 6, 10, 2);

  const cx2 = (66 + Math.floor(cloudShift * 0.6)) % (w + 24) - 12;
  ctx.fillStyle = '#fff7ed';
  ctx.fillRect(cx2, 16, 12, 3);
  ctx.fillRect(cx2 + 2, 14, 7, 2);

  // Distant emerald hills
  ctx.fillStyle = '#86efac';
  ctx.fillRect(0, 34, w, 10);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(0, 37, 42, 7);
  ctx.fillRect(58, 36, 54, 8);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(0, 41, w, 5);

  // Cozy wooden porch deck floor
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 45, w, 23);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 46, w, 4);
  ctx.fillRect(0, 52, w, 4);
  ctx.fillRect(0, 58, w, 4);
  ctx.fillRect(0, 64, w, 4);

  // Plank seam details
  ctx.fillStyle = '#78350f';
  ctx.fillRect(0, 45, w, 1);
  ctx.fillRect(0, 50, w, 1);
  ctx.fillRect(0, 56, w, 1);
  ctx.fillRect(0, 62, w, 1);

  // Tiny porch flowers
  const sway = Math.floor(timeMs / 500) % 2;
  ctx.fillStyle = '#15803d';
  ctx.fillRect(8, 41, 2, 4);
  ctx.fillRect(w - 11, 41, 2, 4);
  ctx.fillStyle = '#fb7185';
  ctx.fillRect(7 + sway, 39, 4, 2);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(w - 12 - sway, 39, 4, 2);

  // Twinkling pixel star motes
  const twinkle = Math.floor(timeMs / 360) % 3;
  if (twinkle !== 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(18, 22, 1, 1);
    ctx.fillRect(92, 24, 1, 1);
  }
  if (twinkle !== 1) {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(54, 12, 1, 1);
  }
}

/**
 * Renders the crisp 260x230 6-Axis Radar Chart on canvas with smooth fill animation.
 */
function drawPassportRadarChart(
  ctx: CanvasRenderingContext2D,
  axes: readonly PassportRadarAxis[],
  progress: number,
  pulsePhase: number
) {
  const w = RADAR_W;
  const h = RADAR_H;
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2 + 2;
  const radius = 64;
  const count = axes.length || 6;
  const startAngle = -Math.PI / 2;

  const getVertex = (index: number, r: number): [number, number] => {
    const angle = startAngle + (index * Math.PI * 2) / count;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  };

  // 1. Soft parchment backdrop octagon disc
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const [vx, vy] = getVertex(i, radius);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(254, 243, 199, 0.55)';
  ctx.fill();

  // 2. Concentric hexagonal grid rings (25%, 50%, 75%, 100%)
  const rings = [0.25, 0.5, 0.75, 1];
  for (let ri = 0; ri < rings.length; ri++) {
    const ringR = radius * rings[ri];
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const [vx, vy] = getVertex(i, ringR);
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.strokeStyle =
      ri === rings.length - 1
        ? 'rgba(146, 64, 14, 0.55)'
        : 'rgba(146, 64, 14, 0.22)';
    ctx.lineWidth = ri === rings.length - 1 ? 1.5 : 1;
    ctx.stroke();
  }

  // 3. Radial spokes from center to each vertex
  for (let i = 0; i < count; i++) {
    const [vx, vy] = getVertex(i, radius);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(vx, vy);
    ctx.strokeStyle = 'rgba(146, 64, 14, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Center pin dot
  ctx.beginPath();
  ctx.arc(cx, cy, 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(146, 64, 14, 0.45)';
  ctx.fill();

  // 4. Animated Data Polygon (minimum visual floor 8% so even newcomers see a crisp golden star)
  const animT = easeOutCubic(progress);
  const dataPoints: Array<[number, number]> = axes.map((axis, i) => {
    const ratio = Math.max(0.08, axis.score / 100) * animT;
    return getVertex(i, radius * ratio);
  });

  if (dataPoints.length > 0) {
    const polyGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    polyGrad.addColorStop(0, 'rgba(251, 191, 36, 0.52)');
    polyGrad.addColorStop(0.65, 'rgba(245, 158, 11, 0.36)');
    polyGrad.addColorStop(1, 'rgba(217, 119, 6, 0.24)');

    ctx.beginPath();
    dataPoints.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = polyGrad;
    ctx.fill();

    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Inner bright highlight rim
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.75)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Crisp ringed vertex markers
    const pulseR = 3.2 + Math.sin(pulsePhase) * 0.5;
    for (let i = 0; i < dataPoints.length; i++) {
      const [px, py] = dataPoints[i];
      ctx.beginPath();
      ctx.arc(px, py, pulseR + 1.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  // 5. Crisp Vertex Labels + Scores around the hexagon
  ctx.textBaseline = 'middle';
  for (let i = 0; i < count; i++) {
    const axis = axes[i];
    const angle = startAngle + (i * Math.PI * 2) / count;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    let lx = cx + cosA * (radius + 20);
    let ly = cy + sinA * (radius + 17);

    if (Math.abs(cosA) < 0.2) {
      ctx.textAlign = 'center';
      ly = sinA < 0 ? cy - radius - 22 : cy + radius + 21;
    } else if (cosA > 0) {
      ctx.textAlign = 'left';
      lx = cx + cosA * (radius + 12);
      ly = cy + sinA * (radius + 13);
    } else {
      ctx.textAlign = 'right';
      lx = cx + cosA * (radius + 12);
      ly = cy + sinA * (radius + 13);
    }

    // Clamp cleanly inside 260x230 viewport
    lx = Math.max(6, Math.min(w - 6, lx));
    ly = Math.max(14, Math.min(h - 16, ly));

    ctx.font =
      '700 11px ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#451a03';
    ctx.fillText(axis.label, lx, ly - 5);

    ctx.font =
      '800 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.fillStyle = axis.score >= 70 ? '#b45309' : '#78350f';
    ctx.fillText(`${axis.score} pt`, lx, ly + 8);
  }
}

export function TownPassportModal({
  open,
  character,
  pet,
  onClose,
  onOpenBackup,
}: TownPassportModalProps) {
  const [profile, setProfile] = useState<PassportProfile>(() =>
    computePassportProfile()
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [activeTab, setActiveTab] = useState<PassportTabId>('story');
  const [storySubTab, setStorySubTab] = useState<
    'arcs' | 'endings' | 'sidequests' | 'lore' | 'cast' | 'milestones'
  >('arcs');
  const [selectedLoreId, setSelectedLoreId] = useState<string | null>(null);
  const [showAllClues, setShowAllClues] = useState(false);
  const [castRegionFilter, setCastRegionFilter] = useState<'all' | StoryRegionId>('all');
  const [selectedStoryRegion, setSelectedStoryRegion] = useState<StoryRegionId>(() => {
    const active = getCurrentActiveStoryNode();
    return active?.regionId ?? 'valley';
  });
  const [equipToast, setEquipToast] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<{
    text: string;
    tone: 'gold' | 'warn';
  } | null>(null);
  const [selectedAxisKey, setSelectedAxisKey] = useState<string | null>(null);
  const [selectedFriendId, setSelectedFriendId] = useState<FriendBondId | null>(null);
  const [memoryFriendId, setMemoryFriendId] = useState<FriendBondId | null>(null);
  const [cameoSave, setCameoSave] = useState<FriendCameoSaveState>(() =>
    loadFriendCameoSave()
  );
  const [replayCameo, setReplayCameo] = useState<TriggerCameoResult | null>(null);
  const [bondVersion, setBondVersion] = useState(0);
  const [loopVersion, setLoopVersion] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const navTablistRef = useRef<HTMLElement | null>(null);
  const backdropDownRef = useRef<boolean>(false);
  const portraitCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const actionToastTimerRef = useRef<number | null>(null);

  const refreshProfile = useCallback(() => {
    setProfile(computePassportProfile());
    setCameoSave(loadFriendCameoSave());
    setLoopVersion((v) => v + 1);
  }, []);

  const clearToastTimers = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (actionToastTimerRef.current !== null) {
      window.clearTimeout(actionToastTimerRef.current);
      actionToastTimerRef.current = null;
    }
    setEquipToast(null);
    setActionToast(null);
  }, []);

  const flashActionToast = useCallback((text: string, tone: 'gold' | 'warn' = 'gold') => {
    setActionToast({ text, tone });
    if (actionToastTimerRef.current !== null) {
      window.clearTimeout(actionToastTimerRef.current);
    }
    actionToastTimerRef.current = window.setTimeout(() => {
      setActionToast(null);
      actionToastTimerRef.current = null;
    }, 2800);
  }, []);

  // Recompute live data whenever the Passport opens or storage updates
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      clearToastTimers();
      setSelectedLoreId(null);
      setReplayCameo(null);
      setMemoryFriendId(null);
      return;
    }
    setSelectedStoryRegion(getCurrentActiveStoryNode()?.regionId ?? 'valley');
    refreshProfile();

    const handleRefresh = () => {
      refreshProfile();
      setBondVersion((v) => v + 1);
    };
    const handleSaveSlotChanged = () => {
      backdropDownRef.current = false;
      clearToastTimers();
      setSelectedLoreId(null);
      setSelectedFriendId(null);
      setMemoryFriendId(null);
      setReplayCameo(null);
      setSelectedStoryRegion(getCurrentActiveStoryNode()?.regionId ?? 'valley');
      refreshProfile();
      setBondVersion((v) => v + 1);
    };
    window.addEventListener('storage', handleRefresh);
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('dongdong:equipped-title-changed', handleRefresh);
    window.addEventListener('dongdong:coins-changed', handleRefresh);
    window.addEventListener('dongdong:photo-album-changed', handleRefresh);
    window.addEventListener('dongdong:pet-bond-changed', handleRefresh);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, handleRefresh);
    window.addEventListener(FRIEND_MEMORY_CHANGED_EVENT, handleRefresh);
    window.addEventListener(FRIEND_CAMEO_CHANGED_EVENT, handleRefresh);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, handleRefresh);
    window.addEventListener(ARCADE_META_UPDATED_EVENT, handleRefresh);
    window.addEventListener(MAIN_STORY_CHANGED_EVENT, handleRefresh);
    window.addEventListener(SIDE_QUESTS_CHANGED_EVENT, handleRefresh);
    window.addEventListener(WORLD_LORE_CHANGED_EVENT, handleRefresh);
    return () => {
      window.removeEventListener('storage', handleRefresh);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener(
        'dongdong:equipped-title-changed',
        handleRefresh
      );
      window.removeEventListener('dongdong:coins-changed', handleRefresh);
      window.removeEventListener('dongdong:photo-album-changed', handleRefresh);
      window.removeEventListener('dongdong:pet-bond-changed', handleRefresh);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, handleRefresh);
      window.removeEventListener(FRIEND_MEMORY_CHANGED_EVENT, handleRefresh);
      window.removeEventListener(FRIEND_CAMEO_CHANGED_EVENT, handleRefresh);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, handleRefresh);
      window.removeEventListener(ARCADE_META_UPDATED_EVENT, handleRefresh);
      window.removeEventListener(MAIN_STORY_CHANGED_EVENT, handleRefresh);
      window.removeEventListener(SIDE_QUESTS_CHANGED_EVENT, handleRefresh);
      window.removeEventListener(WORLD_LORE_CHANGED_EVENT, handleRefresh);
    };
  }, [open, refreshProfile, clearToastTimers]);

  // Fullscreen-first ESC key dismissal (only close when topmost visible dialog)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      if (!isElementTopmostDialog(dialogRef.current)) return;
      if (typeof document !== 'undefined' && document.fullscreenElement) return;
      const fsModal = dialogRef.current?.querySelector<HTMLElement>(
        '.px-modal[data-px-fullscreen="true"]'
      );
      if (fsModal) {
        e.preventDefault();
        e.stopPropagation();
        fsModal.removeAttribute('data-px-fullscreen');
        fsModal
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
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Cleanup toast timers
  useEffect(() => {
    return () => {
      clearToastTimers();
    };
  }, [clearToastTimers]);

  // Subscribe to OS prefers-reduced-motion preference (with Safari addListener fallback)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (ev: MediaQueryListEvent) => {
      setPrefersReducedMotion(ev.matches);
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(onChange);
      return () => mq.removeListener(onChange);
    }
  }, []);

  // Animated Pixel Character + Pet Portrait Canvas (pauses on hidden tab or external occlusion; static frame on reduced motion)
  useEffect(() => {
    if (!open || activeTab !== 'archive') return;
    const canvas = portraitCanvasRef.current;
    if (!canvas) return;
    if (canvas.width <= 0 || canvas.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawPortraitFrame = (now: number) => {
      if (canvas.width <= 0 || canvas.height <= 0) return;
      ctx.save();
      try {
        ctx.setTransform(PORTRAIT_SCALE, 0, 0, PORTRAIT_SCALE, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, PORTRAIT_LOGICAL_W, PORTRAIT_LOGICAL_H);

        drawPassportPortraitBackdrop(
          ctx,
          PORTRAIT_LOGICAL_W,
          PORTRAIT_LOGICAL_H,
          now
        );
        drawWorldCharacter(ctx, 38, 60, character, 'right', false, now, false);
        drawWorldPet(ctx, 78, 60, pet, 'left', 'happy', now);
      } finally {
        ctx.restore();
      }
    };

    if (prefersReducedMotion) {
      drawPortraitFrame(0);
      return;
    }

    const isOccluded = () =>
      isElementOccludedByBlockingDialog(modalRef.current);

    let mounted = true;
    let rafId = 0;
    let pausedByOcclusion = isOccluded();

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (!mounted || rafId || document.hidden || pausedByOcclusion) return;
      rafId = window.requestAnimationFrame(render);
    };

    const render = (now: number) => {
      rafId = 0;
      if (!mounted || document.hidden || pausedByOcclusion) return;
      drawPortraitFrame(now);
      if (mounted && !document.hidden && !pausedByOcclusion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const onVisibilityChange = () => {
      if (!mounted) return;
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const onVisibleDialogsChange = () => {
      if (!mounted) return;
      const occluded = isOccluded();
      if (occluded === pausedByOcclusion) return;
      pausedByOcclusion = occluded;
      if (pausedByOcclusion) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    const unsubDialogs = subscribeVisibleDialogs(onVisibleDialogsChange);
    startLoop();
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubDialogs();
      stopLoop();
    };
  }, [open, activeTab, character, pet, prefersReducedMotion]);

  // Animated 260x230 6-Axis Radar Chart Canvas (pauses on hidden tab or external occlusion; static settled frame on reduced motion)
  useEffect(() => {
    if (!open || activeTab !== 'archive') return;
    const canvas = radarCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncDpr = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const nextW = Math.max(1, Math.round(RADAR_W * dpr));
      const nextH = Math.max(1, Math.round(RADAR_H * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      return canvas.width > 0 && canvas.height > 0;
    };

    const drawRadarFrame = (progress: number, pulsePhase: number) => {
      if (!syncDpr()) return;
      ctx.save();
      try {
        ctx.setTransform(canvas.width / RADAR_W, 0, 0, canvas.height / RADAR_H, 0, 0);
        drawPassportRadarChart(ctx, profile.axes, progress, pulsePhase);
      } finally {
        ctx.restore();
      }
    };

    if (!syncDpr()) return;

    if (prefersReducedMotion) {
      drawRadarFrame(1, 0);
      const onResize = () => drawRadarFrame(1, 0);
      window.addEventListener('resize', onResize);
      return () => {
        window.removeEventListener('resize', onResize);
      };
    }

    const isOccluded = () =>
      isElementOccludedByBlockingDialog(modalRef.current);

    const startedAt = performance.now();
    const animDurationMs = 680;
    let mounted = true;
    let rafId = 0;
    let pausedByOcclusion = isOccluded();

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (!mounted || rafId || document.hidden || pausedByOcclusion) return;
      rafId = window.requestAnimationFrame(renderRadar);
    };

    const renderRadar = (now: number) => {
      rafId = 0;
      if (!mounted || document.hidden || pausedByOcclusion) return;
      const elapsed = Math.max(0, now - startedAt);
      const progress = Math.min(1, elapsed / animDurationMs);
      const pulsePhase = elapsed / 520;

      drawRadarFrame(progress, pulsePhase);

      if (mounted && !document.hidden && !pausedByOcclusion) {
        rafId = window.requestAnimationFrame(renderRadar);
      }
    };

    const onResize = () => {
      if (!mounted) return;
      syncDpr();
    };

    const onVisibilityChange = () => {
      if (!mounted) return;
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const onVisibleDialogsChange = () => {
      if (!mounted) return;
      const occluded = isOccluded();
      if (occluded === pausedByOcclusion) return;
      pausedByOcclusion = occluded;
      if (pausedByOcclusion) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    const unsubDialogs = subscribeVisibleDialogs(onVisibleDialogsChange);
    startLoop();
    return () => {
      mounted = false;
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubDialogs();
      stopLoop();
    };
  }, [open, activeTab, profile.axes, prefersReducedMotion]);

  const titleStates = useMemo(() => {
    return PASSPORT_TITLES.map((def) => ({
      def,
      unlocked: def.isUnlocked(),
      equipped: profile.equippedTitle.id === def.id,
    }));
  }, [profile]);

  const speciesMeta = useMemo(
    () => SPECIES_OPTIONS.find((s) => s.id === character.species),
    [character.species]
  );

  const nextRankProgressPct = useMemo(() => {
    const { minScore, nextScore } = profile.rankMeta;
    if (nextScore === null) return 100;
    const span = Math.max(1, nextScore - minScore);
    return Math.max(
      0,
      Math.min(100, Math.round(((profile.totalScore - minScore) / span) * 100))
    );
  }, [profile]);

  const activeAxisInfo = useMemo(() => {
    if (!selectedAxisKey) return null;
    return profile.axes.find((a) => a.key === selectedAxisKey) ?? null;
  }, [profile.axes, selectedAxisKey]);

  const unlockedMemories = useMemo(() => {
    void bondVersion;
    void open;
    return loadUnlockedFriendMemories();
  }, [bondVersion, open]);

  const unlockedMemoryCount = useMemo(
    () => FRIEND_BOND_IDS.filter((id) => Boolean(unlockedMemories[id])).length,
    [unlockedMemories]
  );

  const gameplaySnapshot = useMemo(() => {
    void loopVersion;
    void bondVersion;
    const chapters = getMainStoryChapters();
    const loopState = loadGameplayLoopState();
    const storyState = loadMainStoryState();
    const sideQuestState = loadSideQuestState();
    const worldLoreState = loadWorldLoreState();
    const activePerks = getActiveFriendPerks();
    const honeyCoins = getTownHoneyCoins();
    const claimableChaptersCount = chapters.filter(
      (c) => c.completed && !c.claimed
    ).length;
    const completedChaptersCount = chapters.filter((c) => c.completed).length;
    const claimedChaptersCount = chapters.filter((c) => c.claimed).length;
    const regionProgress = computeStoryRegionProgress(storyState.completedNodeIds);
    const castCompendium = computeStoryCastCompendium({
      completedNodeIds: storyState.completedNodeIds,
      metCharacterIds: storyState.metCharacterIds,
    });
    const narrativeSideProgress = computeNarrativeSideProgress({
      completedSideQuestIds: sideQuestState.completedIds,
      collectedLoreIds: worldLoreState.collectedIds,
    });
    const metCastCount = castCompendium.filter((c) => c.met).length;
    return {
      chapters,
      loopState,
      storyState,
      sideQuestState,
      worldLoreState,
      regionProgress,
      castCompendium,
      narrativeSideProgress,
      metCastCount,
      activePerks,
      honeyCoins,
      claimableChaptersCount,
      completedChaptersCount,
      claimedChaptersCount,
    };
  }, [loopVersion, bondVersion, open]);

  // Track horizontal overflow on narrow-viewport tablist bar for edge fades & chevrons
  useEffect(() => {
    if (!open) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const el = navTablistRef.current;
    if (!el) return;
    let cancelled = false;
    const updateScrollCues = () => {
      if (cancelled) return;
      const left = el.scrollLeft > 2;
      const right = Math.ceil(el.scrollLeft + el.clientWidth) < Math.floor(el.scrollWidth) - 1;
      setCanScrollLeft((prev) => (prev === left ? prev : left));
      setCanScrollRight((prev) => (prev === right ? prev : right));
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
    const modalEl = modalRef.current;
    el.addEventListener('scroll', updateScrollCues, { passive: true });
    window.addEventListener('resize', updateScrollCues);
    modalEl?.addEventListener('animationend', updateScrollCues);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollCues) : null;
    if (ro) {
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(timerId);
      el.removeEventListener('scroll', updateScrollCues);
      window.removeEventListener('resize', updateScrollCues);
      modalEl?.removeEventListener('animationend', updateScrollCues);
      ro?.disconnect();
    };
  }, [
    open,
    activeTab,
    storySubTab,
    profile.unlockedTitleCount,
    gameplaySnapshot.loopState.builtProjects.length,
    gameplaySnapshot.storyState.completedNodeIds.length,
  ]);

  const handleClaimChapter = useCallback(
    (chapterNum: number, chapterTitle: string) => {
      const res = claimMainStoryChapterReward(chapterNum);
      if (!res.ok) {
        soundEngine.playHurt();
        flashActionToast('存档写入失败，请清理存储空间后重试', 'warn');
        return;
      }
      soundEngine.playSecretUnlock();
      refreshProfile();
      flashActionToast(
        `已领取「${chapterTitle}」里程碑赏金 +${res.rewardCoins} 蜜罐币！`,
        'gold'
      );
    },
    [refreshProfile, flashActionToast]
  );

  const handleBuildProject = useCallback(
    (projectId: ProsperityProjectId, projectName: string) => {
      const res = purchaseProsperityProject(projectId);
      if (!res.ok) {
        if (res.reason === 'insufficient_coins') {
          soundEngine.playClick();
          flashActionToast(
            `蜜罐币不足！建设「${projectName}」需要 ${res.cost} 蜜罐币（当前 ${res.coinsLeft}）`,
            'warn'
          );
        } else {
          soundEngine.playHurt();
          flashActionToast('存档写入失败，请清理存储空间后重试', 'warn');
        }
        return;
      }
      soundEngine.playLevelUp();
      refreshProfile();
      flashActionToast(
        `投资成功！「${projectName}」已正式落成（消耗 ${res.cost} 蜜罐币）`,
        'gold'
      );
    },
    [refreshProfile, flashActionToast]
  );

  const handleReplayCameo = useCallback(
    (cameo: FriendCameoDef, hasSecret: boolean) => {
      soundEngine.playPageTurn();
      const isSecretVariant = Boolean(
        hasSecret && cameo.secretLines && cameo.secretLines.length > 0
      );
      setReplayCameo({
        cameo,
        lines:
          isSecretVariant && cameo.secretLines
            ? cameo.secretLines
            : cameo.defaultLines,
        isFirstDiscovery: false,
        isSecretVariant,
        rewardCoins: 0,
        totalDiscovered: cameoSave.discoveredIds.length,
      });
    },
    [cameoSave.discoveredIds.length]
  );

  const handleEquipTitle = useCallback(
    (title: PassportTitleDef, unlocked: boolean) => {
      if (!unlocked) {
        soundEngine.playClick();
        return;
      }
      if (profile.equippedTitle.id === title.id) {
        soundEngine.playClick();
        return;
      }
      const savedId: PassportTitleId = saveEquippedTitleId(title.id);
      if (savedId === title.id) {
        soundEngine.playSecretUnlock();
        refreshProfile();
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        setEquipToast(`已佩戴专属称号「${title.name}」`);
        toastTimerRef.current = window.setTimeout(() => {
          setEquipToast(null);
          toastTimerRef.current = null;
        }, 2600);
      } else {
        soundEngine.playHurt();
        flashActionToast('存档写入失败，请清理存储空间后重试', 'warn');
      }
    },
    [profile.equippedTitle.id, refreshProfile, flashActionToast]
  );

  if (!open) return null;

  const navTabMaskImage =
    canScrollLeft && canScrollRight
      ? 'linear-gradient(to right, transparent 0px, black 28px, black calc(100% - 28px), transparent 100%)'
      : canScrollLeft
        ? 'linear-gradient(to right, transparent 0px, black 28px, black 100%)'
        : canScrollRight
          ? 'linear-gradient(to right, black 0px, black calc(100% - 28px), transparent 100%)'
          : undefined;

  return (
    <div
      ref={dialogRef}
      data-px-theme="cabin"
      className="safe-modal-pad fixed inset-0 z-50 flex items-center justify-center bg-[#18120c]/75 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      role="dialog"
      aria-modal="true"
      aria-label={EDITION.isPureGame ? '福瑞小镇全镇冒险者护照' : '东东小镇全站冒险者护照'}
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
      {/* Handcrafted Warm-Oak Outer Frame + Warm Cream Editorial Dossier */}
      <div
        ref={modalRef}
        className="px-modal flex h-[min(100%,760px)] max-h-full w-full max-w-5xl flex-col !bg-[#f8f3e8] !text-[#1f1b16]"
      >
        {/* ==================== Slim Warm-Oak Header ==================== */}
        <div className="px-modal-head flex flex-nowrap items-center justify-between gap-1.5 px-2.5 py-2 sm:gap-2.5 sm:px-5 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name="passport" size={18} />
            <h2 className="truncate text-sm font-black tracking-wide text-[var(--px-head-fg)] sm:text-base">
              {EDITION.isPureGame ? '福瑞小镇' : '东东小镇'} · 冒险者手账
            </h2>
            <span className="hidden shrink-0 font-mono text-[11px] font-bold text-[#f6e6c4]/85 tabular-nums sm:inline">
              · {profile.rank} 级 · {profile.totalScore}/{profile.maxScore}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="px-plate hidden items-center gap-1.5 !py-1 text-xs sm:inline-flex">
              <PixelUiIcon name="honey" size={13} />
              <span className="font-mono font-black tabular-nums">
                {gameplaySnapshot.honeyCoins.toLocaleString()}
              </span>
            </span>
            {onOpenBackup && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenBackup();
                }}
                aria-label="存档备份"
                title={EDITION.isPureGame ? '导出或导入全镇存档' : '导出或导入全站存档'}
                className="px-btn px-btn-accent !min-h-[28px] !px-2 text-xs sm:!px-2.5 [@media(max-height:480px)]:!min-h-[26px]"
              >
                <PixelUiIcon name="backup" size={13} />
                <span className="hidden sm:inline">存档备份</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="px-close text-xs font-black"
              aria-label="关闭冒险者手账"
            >
              ×
            </button>
          </div>
        </div>

        {/* ==================== Editorial Master-Detail Interior ==================== */}
        <div className="editorial-surface flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f8f3e8] text-[#1f1b16] lg:flex-row">
          {/* Left Navigation Sidebar on wide screens; single-row scrollable tab bar on narrow screens */}
          <div className="flex w-full min-w-0 shrink-0 items-stretch border-b border-[#dfd6c5] bg-[#f1eadc] lg:w-auto lg:min-h-0 lg:border-b-0">
          {(canScrollLeft || canScrollRight) && (
            <div className="flex shrink-0 items-center border-r border-[#dfd6c5]/80 bg-[#f1eadc] px-0.5 sm:px-1 lg:hidden">
              <button
                type="button"
                aria-label="向左滚动目录"
                disabled={!canScrollLeft}
                onClick={() => {
                  const el = navTablistRef.current;
                  if (!el) return;
                  el.scrollBy({
                    left: -Math.round(el.clientWidth * 0.72),
                    behavior: 'smooth',
                  });
                }}
                className="px-btn px-btn-accent h-7 w-7 !min-h-[28px] !min-w-[28px] !px-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none"
              >
                <ChevronLeft className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="relative flex min-w-0 flex-1 lg:min-h-0 lg:flex-none">
          <aside
            ref={navTablistRef}
            role="tablist"
            aria-label="手账目录"
            style={
              navTabMaskImage
                ? { maskImage: navTabMaskImage, WebkitMaskImage: navTabMaskImage }
                : undefined
            }
            onKeyDown={(e) => {
              if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (
                e.key !== 'ArrowLeft' &&
                e.key !== 'ArrowRight' &&
                e.key !== 'ArrowUp' &&
                e.key !== 'ArrowDown' &&
                e.key !== 'Home' &&
                e.key !== 'End'
              ) {
                return;
              }
              const tabs = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
              );
              if (tabs.length === 0) return;
              const focusedIdx = tabs.findIndex((btn) => btn === document.activeElement);
              const selectedIdx = tabs.findIndex(
                (btn) => btn.getAttribute('aria-selected') === 'true'
              );
              const curIdx = focusedIdx >= 0 ? focusedIdx : Math.max(0, selectedIdx);
              let nextIdx = curIdx;
              if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                nextIdx = (curIdx + 1) % tabs.length;
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
              } else if (e.key === 'Home') {
                nextIdx = 0;
              } else if (e.key === 'End') {
                nextIdx = tabs.length - 1;
              }
              e.preventDefault();
              const target = tabs[nextIdx];
              if (target) {
                target.focus();
                target.scrollIntoView({ block: 'nearest', inline: 'center' });
                target.click();
              }
            }}
            className="no-scrollbar touch-pan-x-smooth scroll-px-6 scroll-pr-8 snap-x snap-proximity flex min-w-0 flex-1 flex-row flex-nowrap gap-1 overflow-x-auto bg-[#f1eadc] px-1.5 py-1.5 sm:px-2 [@media(max-height:480px)]:py-1 lg:w-[192px] lg:flex-none lg:flex-col lg:justify-between lg:overflow-x-visible lg:overflow-y-auto lg:border-r lg:border-[#dfd6c5] lg:p-3 lg:![mask-image:none] lg:![-webkit-mask-image:none] [[data-px-fullscreen=true]_&]:lg:w-[216px] [[data-px-fullscreen=true]_&]:lg:p-3.5"
          >
            <div className="flex w-max shrink-0 flex-row flex-nowrap gap-1 pr-2 sm:gap-1.5 lg:w-full lg:flex-col lg:gap-1.5 lg:pr-0">
              <div className="hidden px-2 pt-0.5 pb-1 text-[11px] font-semibold tracking-wider text-[#786c5c] lg:block">
                剧情手账
              </div>
              {(
                [
                  {
                    key: 'arcs',
                    tab: 'story' as const,
                    sub: 'arcs' as const,
                    icon: 'book' as const,
                    label: '主线进度',
                    count: `${gameplaySnapshot.storyState.completedNodeIds.length}/${ALL_STORY_NODES.length}`,
                  },
                  {
                    key: 'endings',
                    tab: 'story' as const,
                    sub: 'endings' as const,
                    icon: 'trophy' as const,
                    label: '三结局档案',
                    count: `${gameplaySnapshot.storyState.unlockedEndings.length}/${STORY_ENDINGS_CATALOG.length}`,
                  },
                  {
                    key: 'sidequests',
                    tab: 'story' as const,
                    sub: 'sidequests' as const,
                    icon: 'sparkle' as const,
                    label: '支线传说',
                    count: `${gameplaySnapshot.sideQuestState.completedIds.length}/${SIDE_QUESTS.length}`,
                  },
                  {
                    key: 'lore',
                    tab: 'story' as const,
                    sub: 'lore' as const,
                    icon: 'star' as const,
                    label: '奇闻彩蛋',
                    count: `${gameplaySnapshot.worldLoreState.collectedIds.length}/${WORLD_LORE_EGGS.length}`,
                  },
                  {
                    key: 'cast',
                    tab: 'story' as const,
                    sub: 'cast' as const,
                    icon: 'paw' as const,
                    label: '叙事档案',
                    count: `${gameplaySnapshot.metCastCount}/${gameplaySnapshot.castCompendium.length}`,
                  },
                  {
                    key: 'milestones',
                    tab: 'story' as const,
                    sub: 'milestones' as const,
                    icon: 'chest' as const,
                    label: '赏金里程碑',
                    count:
                      gameplaySnapshot.claimableChaptersCount > 0
                        ? `+${gameplaySnapshot.claimableChaptersCount}`
                        : `${gameplaySnapshot.claimedChaptersCount}/${gameplaySnapshot.chapters.length}`,
                    highlight: gameplaySnapshot.claimableChaptersCount > 0,
                  },
                ]
              ).map((item) => {
                const isSelected = activeTab === item.tab && storySubTab === item.sub;
                return (
                  <button
                    key={item.key}
                    id={`passport-tab-${item.key}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls="passport-tabpanel"
                    tabIndex={isSelected ? 0 : -1}
                    data-active={isSelected ? 'true' : 'false'}
                    onClick={(e) => {
                      soundEngine.playPageTurn();
                      setActiveTab(item.tab);
                      setStorySubTab(item.sub);
                      e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' });
                    }}
                    className="px-tab shrink-0 snap-start !justify-between gap-1 !px-1.5 !py-1 text-left text-[10.5px] sm:gap-1.5 sm:!px-2.5 sm:!py-1.5 sm:text-xs [@media(max-height:480px)]:!min-h-[26px] [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:text-[10.5px] lg:w-full lg:!py-2"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap lg:min-w-0">
                      <PixelUiIcon name={item.icon} size={13} className="shrink-0" />
                      <span className="whitespace-nowrap lg:truncate">{item.label}</span>
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                        item.highlight
                          ? 'bg-[#b83b3b] px-1.5 py-0.5 text-[#faf6ee]'
                          : isSelected
                            ? 'text-[#381e0c]'
                            : 'text-[#fde5a0]/90'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}

              <div className="my-2 hidden border-t border-[#dfd6c5] lg:block" />
              <div className="hidden px-2 pb-1 text-[11px] font-semibold tracking-wider text-[#786c5c] lg:block">
                小镇档案
              </div>

              {(
                [
                  {
                    key: 'archive',
                    tab: 'archive' as const,
                    icon: 'passport' as const,
                    label: '护照与称号',
                    count: `${profile.unlockedTitleCount}/${profile.totalTitleCount}`,
                  },
                  {
                    key: 'prosperity',
                    tab: 'prosperity' as const,
                    icon: 'crown' as const,
                    label: '城镇繁荣',
                    count: `${gameplaySnapshot.loopState.builtProjects.length}/${TOWN_PROSPERITY_PROJECTS.length}`,
                  },
                ]
              ).map((item) => {
                const isSelected = activeTab === item.tab;
                return (
                  <button
                    key={item.key}
                    id={`passport-tab-${item.key}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls="passport-tabpanel"
                    tabIndex={isSelected ? 0 : -1}
                    data-active={isSelected ? 'true' : 'false'}
                    onClick={(e) => {
                      soundEngine.playPageTurn();
                      setActiveTab(item.tab);
                      e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' });
                    }}
                    className="px-tab shrink-0 snap-start !justify-between gap-1 !px-1.5 !py-1 text-left text-[10.5px] sm:gap-1.5 sm:!px-2.5 sm:!py-1.5 sm:text-xs [@media(max-height:480px)]:!min-h-[26px] [@media(max-height:480px)]:!px-1.5 [@media(max-height:480px)]:text-[10.5px] lg:w-full lg:!py-2"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap lg:min-w-0">
                      <PixelUiIcon name={item.icon} size={13} className="shrink-0" />
                      <span className="whitespace-nowrap lg:truncate">{item.label}</span>
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                        isSelected ? 'text-[#381e0c]' : 'text-[#fde5a0]/90'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 hidden border-t border-[#dfd6c5] pt-2.5 text-[11px] text-[#786c5c] lg:block">
              <div className="flex items-center gap-1.5 font-medium text-[#5c5346]">
                <PixelUiIcon name="heart" size={12} />
                <span className="truncate">萌宠 Lv.{profile.petLevel}</span>
              </div>
              <div className="mt-1 text-[11px] [@media(pointer:coarse)]:!hidden">按 ESC 或 J 合上手账</div>
            </div>
          </aside>
          </div>
          {(canScrollLeft || canScrollRight) && (
            <div className="flex shrink-0 items-center border-l border-[#dfd6c5]/80 bg-[#f1eadc] px-0.5 sm:px-1 lg:hidden">
              <button
                type="button"
                aria-label="向右滚动目录"
                disabled={!canScrollRight}
                onClick={() => {
                  const el = navTablistRef.current;
                  if (!el) return;
                  el.scrollBy({
                    left: Math.round(el.clientWidth * 0.72),
                    behavior: 'smooth',
                  });
                }}
                className="px-btn px-btn-accent h-7 w-7 !min-h-[28px] !min-w-[28px] !px-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none"
              >
                <ChevronRight className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
              </button>
            </div>
          )}
          </div>

          {/* Right Single-Focus Editorial Paper Content Area */}
          <div
            role="tabpanel"
            id="passport-tabpanel"
            aria-labelledby={`passport-tab-${activeTab === 'story' ? storySubTab : activeTab}`}
            className="min-h-0 flex-1 overflow-y-auto bg-[#f8f3e8] p-4 sm:p-5 [[data-px-fullscreen=true]_&]:p-6"
          >
          {actionToast && (
            <div
              role={actionToast.tone === 'warn' ? 'alert' : 'status'}
              aria-live={actionToast.tone === 'warn' ? 'assertive' : 'polite'}
              className={`mb-3.5 flex items-center gap-2 border border-l-[3px] px-3.5 py-2.5 text-xs font-semibold ${
                actionToast.tone === 'warn'
                  ? 'border-[#e6c2c2] border-l-[#b83b3b] bg-[#fbeeee] text-[#8f2626]'
                  : 'border-[#dfd2b5] border-l-[#8c5a14] bg-[#fdf7ea] text-[#5e3c0d]'
              }`}
            >
              <PixelUiIcon
                name={actionToast.tone === 'warn' ? 'warning' : 'sparkle'}
                size={14}
              />
              <span>{actionToast.text}</span>
            </div>
          )}

          {activeTab === 'archive' && (
          <div className="space-y-4 [[data-px-fullscreen=true]_&]:space-y-5">
          {/* ==================== Compact Cross-System Mastery Strip ==================== */}
          <section
            aria-label="小镇精通总览"
            className="border border-[#dfd6c5] bg-[#fffdf8] p-3.5"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[#ebe3d5] pb-2">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1f1b16]">
                <PixelUiIcon name="compass" size={14} />
                <span>小镇精通总览</span>
              </div>
              <span className="font-mono text-xs font-semibold text-[#8c5a14] tabular-nums">
                综合评分 {profile.totalScore} / {profile.maxScore}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
              {/* Tile 1: Main Story */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playPageTurn();
                  setActiveTab('story');
                  setStorySubTab('arcs');
                }}
                className="flex min-w-0 cursor-pointer items-center gap-2 border border-[#e3dac9] bg-[#f8f3e8] px-2 py-2 text-left transition-colors hover:border-[#1e6b52] hover:bg-[#f2f8f5] sm:gap-2.5 sm:px-3"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#fffdf8]">
                  <PixelUiIcon name="book" size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] leading-tight font-medium text-[#786c5c]">
                    主线剧情
                  </div>
                  <div className="font-mono text-xs leading-tight font-bold text-[#1f1b16] tabular-nums sm:text-[13px]">
                    {profile.mastery.mainStoryActsCleared}/{profile.mastery.mainStoryTotalActs}
                  </div>
                </div>
              </button>

              {/* Tile 2: Arcade Hall */}
              <div className="flex min-w-0 items-center gap-2 border border-[#e3dac9] bg-[#f8f3e8] px-2 py-2 sm:gap-2.5 sm:px-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#fffdf8]">
                  <PixelUiIcon name="arcade" size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] leading-tight font-medium text-[#786c5c]">
                    游艺厅
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-1 font-mono text-xs leading-tight font-bold text-[#1f1b16] tabular-nums sm:text-[13px]">
                    <span>
                      <span className="text-[#8c5a14]">★</span>
                      {profile.mastery.arcadeTotalStars}
                    </span>
                    {profile.mastery.arcadePlayedGames > 0 && (
                      <span className="text-[11px] font-medium text-[#786c5c]">
                        ({profile.mastery.arcadePlayedGames}款)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Tile 3: Abyssal Dungeon */}
              <div className="flex min-w-0 items-center gap-2 border border-[#e3dac9] bg-[#f8f3e8] px-2 py-2 sm:gap-2.5 sm:px-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#fffdf8]">
                  <PixelUiIcon name="sword" size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] leading-tight font-medium text-[#786c5c]">
                    深渊地牢
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-1 font-mono text-xs leading-tight font-bold text-[#1f1b16] tabular-nums sm:text-[13px]">
                    <span>{profile.mastery.dungeonClearedCount}通</span>
                    {profile.mastery.dungeonBestGrade ? (
                      <span className="text-[11px] font-semibold text-[#8c5a14]">
                        (最高 {profile.mastery.dungeonBestGrade})
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-[#786c5c]">
                        (待通关)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Tile 4: Fresh Crop Stock & Recipes */}
              <div className="flex min-w-0 items-center gap-2 border border-[#e3dac9] bg-[#f8f3e8] px-2 py-2 sm:gap-2.5 sm:px-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#fffdf8]">
                  <PixelUiIcon name="spring" size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] leading-tight font-medium text-[#786c5c]">
                    鲜蔬<span className="hidden sm:inline">储备</span> / 菜谱
                  </div>
                  <div className="font-mono text-xs leading-tight font-bold text-[#1f1b16] tabular-nums sm:text-[13px]">
                    ×{profile.mastery.freshCropStock} / {profile.mastery.uniqueDishesCooked}道
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ==================== Compact 7-Friend Bond Keepsake Shelf ==================== */}
          <section
            aria-label="七友羁绊信物架"
            data-bond-version={bondVersion}
            className="border border-[#dfd6c5] bg-[#fffdf8] p-3.5"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#ebe3d5] pb-2">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1f1b16]">
                <PixelUiIcon name="heart" size={14} />
                <span>七友羁绊信物架</span>
              </div>
              <span className="font-mono text-xs font-medium text-[#5c5346] tabular-nums">
                已集齐 {profile.mastery.maxBondFriends} / {profile.mastery.totalFriends} 枚满绊信物
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {profile.friendBonds.map((fb) => (
                <button
                  key={fb.id}
                  type="button"
                  title={
                    fb.isMaxBond
                      ? `${fb.shortName} · ${fb.maxBondTitle}（点击重温满绊回忆剧场）`
                      : `${fb.shortName} · Lv.${fb.level}（Lv.5 解锁满绊信物「${fb.maxBondTitle}」）`
                  }
                  onClick={() => {
                    if (fb.isMaxBond) {
                      soundEngine.playDoorOpen();
                      setMemoryFriendId(fb.id);
                    } else {
                      soundEngine.playClick();
                      setSelectedFriendId(fb.id);
                    }
                  }}
                  className={`relative flex min-w-0 cursor-pointer flex-col justify-between gap-1.5 overflow-hidden border px-2.5 py-2 text-left transition-colors ${
                    fb.isMaxBond
                      ? 'border-[#c9a259] bg-[#fdf7ea] hover:bg-[#f9efd8]'
                      : 'border-[#dfd6c5] bg-[#f8f3e8] hover:border-[#b5a78f] hover:bg-[#fffdf8]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 right-0 left-0 h-[3px]"
                    style={{ backgroundColor: fb.accent }}
                  />
                  <div className="pt-0.5">
                    <div className="text-xs leading-tight font-bold whitespace-nowrap text-[#1f1b16]">
                      {fb.shortName}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[11px] font-medium">
                    <span
                      className={`shrink-0 px-1 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                        fb.isMaxBond
                          ? 'bg-[#f3e3bd] text-[#70470e]'
                          : 'bg-[#efe8da] text-[#5c5346]'
                      }`}
                    >
                      Lv.{fb.level}
                    </span>
                    <span
                      className={`truncate ${
                        fb.isMaxBond ? 'font-semibold text-[#8c5a14]' : 'text-[#786c5c]'
                      }`}
                    >
                      {fb.isMaxBond ? '★信物' : '待解锁'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 border border-[#d8cebc] bg-[#fffdf8] lg:grid-cols-2 lg:divide-x lg:divide-[#dfd6c5]">
            {/* ==================== LEFT PAGE: Portrait, Rank Crest, Ribbon & 6-Axis Radar ==================== */}
            <section className="relative flex flex-col gap-3.5 border-b border-[#dfd6c5] p-4 sm:p-5 lg:border-b-0">
              {/* Page Corner Label */}
              <div className="flex items-center justify-between border-b border-[#dfd6c5] pb-2 text-xs font-semibold text-[#786c5c]">
                <span className="tracking-wider">PAGE 01 · 冒险者档案</span>
                <span className="font-mono text-[11px] text-[#5c5346] tabular-nums">
                  {EDITION.isPureGame ? 'NO. FT-' : 'NO. DD-'}{String(profile.totalScore).padStart(3, '0')}
                </span>
              </div>

              {/* Portrait Canvas + Identity Card */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-col items-center gap-3.5 sm:flex-row sm:items-start">
                  {/* Side-by-Side Pixel Character & Pet Canvas Frame */}
                  <div className="relative shrink-0 border border-[#cbbda6] bg-[#f8f3e8] p-1.5">
                    <canvas
                      ref={portraitCanvasRef}
                      width={PORTRAIT_LOGICAL_W * PORTRAIT_SCALE}
                      height={PORTRAIT_LOGICAL_H * PORTRAIT_SCALE}
                      className="block h-[92px] w-[150px] max-w-full border border-[#cbbda6] [[data-px-fullscreen=true]_&]:h-[108px] [[data-px-fullscreen=true]_&]:w-[176px]"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    {/* Official Vermilion Wax-Ink Passport Stamp */}
                    <div className="pointer-events-none absolute -right-2 -bottom-2 rotate-[-5deg] border border-[#7c2222] bg-[#b83b3b] px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-[#faf6ee]">
                      {EDITION.isPureGame ? '福瑞认证' : '东东认证'}
                    </div>
                  </div>

                  {/* Nickname + Golden Explorer Rank Crest */}
                  <div className="flex w-full min-w-0 flex-1 flex-col justify-between gap-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className="truncate text-[10px] font-semibold tracking-[0.06em] text-[#786c5c] uppercase">
                          ADVENTURER
                        </div>
                        <h3 className="mt-0.5 truncate text-lg font-bold text-[#1f1b16]">
                          {character.nickname}
                        </h3>
                      </div>

                      {/* Explorer Rank Crest */}
                      <div
                        className="flex h-12 w-12 shrink-0 flex-col items-center justify-center border border-[#c9a259] bg-[#fdf7ea]"
                        title={`探险等级：${profile.rank} · ${profile.rankMeta.label}`}
                      >
                        <span className="text-[10px] leading-none font-semibold text-[#8c5a14]">
                          RANK
                        </span>
                        <span className="mt-0.5 text-base leading-none font-bold text-[#1f1b16]">
                          {profile.rank}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#5c5346]">
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <PixelUiIcon name="paw" size={12} />
                        <span>{speciesMeta?.label ?? '旅人'}</span>
                      </span>
                      {pet.name.trim().length > 0 && (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <PixelUiIcon name="pet" size={12} />
                          <span>
                            {pet.name.trim()} Lv.{profile.petLevel}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Rank Title & Score Bar */}
                <div className="border border-[#e3dac9] bg-[#f8f3e8] px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1f1b16]">
                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                      <PixelUiIcon name="crown" size={13} />
                      <span className="truncate">{profile.rankMeta.label}</span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-[#8c5a14] tabular-nums">
                      {profile.totalScore} / {profile.maxScore}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden bg-[#dfd6c5]">
                    <div
                      className="h-full bg-[#8c5a14] transition-all duration-500"
                      style={{ width: `${nextRankProgressPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Active Equipped Title Ribbon */}
              <div
                className="relative flex items-center justify-between gap-2 border border-[#dfd6c5] border-l-4 bg-[#f8f3e8] px-3.5 py-2.5"
                style={{ borderLeftColor: profile.equippedTitle.color }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center border bg-[#fffdf8]"
                    style={{ borderColor: profile.equippedTitle.color }}
                  >
                    <PixelUiIcon
                      name={PASSPORT_TITLE_ICON_MAP[profile.equippedTitle.id]}
                      size={18}
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] leading-none font-medium text-[#786c5c]">
                      当前佩戴称号
                    </div>
                    <div
                      className="mt-1 truncate text-sm font-bold tracking-wide sm:text-[15px]"
                      style={{ color: profile.equippedTitle.color }}
                    >
                      {profile.equippedTitle.name}
                    </div>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 bg-[#e6f2ec] px-2 py-0.5 text-[11px] font-semibold text-[#175440]">
                  <PixelUiIcon name="sparkle" size={11} />
                  <span>佩戴中</span>
                </span>
              </div>

              {/* Live Honey Coins & Global Achievement Count */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2.5 border border-[#e3dac9] bg-[#f8f3e8] px-3 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#fffdf8]">
                    <PixelUiIcon name="honey" size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#786c5c]">
                      蜜罐币余额
                    </div>
                    <div className="font-mono text-sm font-bold text-[#1f1b16] tabular-nums sm:text-base">
                      {profile.honeyCoins.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 border border-[#e3dac9] bg-[#f8f3e8] px-3 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#d8cebc] bg-[#fffdf8]">
                    <PixelUiIcon name="trophy" size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#786c5c]">
                      {EDITION.isPureGame ? '全镇成就进度' : '全站成就进度'}
                    </div>
                    <div className="font-mono text-sm font-bold text-[#1f1b16] tabular-nums sm:text-base">
                      {profile.achievementsUnlocked} / {profile.achievementsTotal}
                    </div>
                  </div>
                </div>
              </div>

              {/* Crisp 260 x 230 6-Axis Explorer Radar Chart */}
              <div className="flex flex-col items-center border border-[#e3dac9] bg-[#f8f3e8] p-3.5">
                <div className="mb-1 flex w-full flex-wrap items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#1f1b16]">
                    <PixelUiIcon name="compass" size={14} />
                    <span>六维探险能力雷达</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#786c5c]">
                    满分 600 · 点击下方维度查看明细
                  </span>
                </div>

                <canvas
                  ref={radarCanvasRef}
                  width={RADAR_W}
                  height={RADAR_H}
                  className="block aspect-[260/230] h-auto w-[260px] max-w-full"
                  aria-label="六维探险能力雷达图"
                />

                {/* Interactive 6-Pillar Compact Strip */}
                <div className="mt-1.5 grid w-full grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {profile.axes.map((axis) => {
                    const isSelected = selectedAxisKey === axis.key;
                    return (
                      <button
                        key={axis.key}
                        type="button"
                        data-active={isSelected ? 'true' : undefined}
                        aria-pressed={isSelected}
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedAxisKey(isSelected ? null : axis.key);
                        }}
                        className={`flex cursor-pointer items-center justify-between border px-2 py-1 text-[11px] transition-colors ${
                          isSelected
                            ? 'border-[#1e6b52] bg-[#1e6b52] font-semibold text-[#faf6ee]'
                            : 'border-[#d8cebc] bg-[#fffdf8] font-medium text-[#2a251f] hover:border-[#1e6b52]'
                        }`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-1 truncate">
                          <PixelUiIcon name={PASSPORT_AXIS_ICON_MAP[axis.key]} size={12} />
                          <span className="truncate">{axis.label}</span>
                        </span>
                        <span
                          className={`ml-1 font-mono font-semibold tabular-nums ${
                            isSelected ? 'text-[#faf6ee]' : 'text-[#8c5a14]'
                          }`}
                        >
                          {axis.score}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeAxisInfo && (
                  <div className="mt-2.5 flex w-full items-center justify-between gap-2 border border-[#d8cebc] border-l-[3px] border-l-[#1e6b52] bg-[#fffdf8] px-3 py-2 text-xs text-[#1f1b16]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <PixelUiIcon
                        name={PASSPORT_AXIS_ICON_MAP[activeAxisInfo.key]}
                        size={13}
                      />
                      <span>
                        {activeAxisInfo.label}：{activeAxisInfo.detail}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono font-bold text-[#1e6b52] tabular-nums">
                      {activeAxisInfo.score}/100
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* ==================== RIGHT PAGE: Unlockable Adventurer Title Cabinet ==================== */}
            <section className="relative flex flex-col gap-3 p-4 sm:p-5">
              {/* Page Corner Label */}
              <div className="flex items-center justify-between border-b border-[#dfd6c5] pb-2 text-xs font-semibold text-[#786c5c]">
                <span className="tracking-wider">PAGE 02 · 荣耀称号徽章柜</span>
                <span className="font-mono text-[11px] text-[#5c5346] tabular-nums">
                  已解锁 {profile.unlockedTitleCount} / {profile.totalTitleCount}
                </span>
              </div>

              {/* Cabinet Heading */}
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1f1b16]">
                  <PixelUiIcon name="crown" size={15} />
                  <span>{profile.totalTitleCount} 款专属称号徽章柜</span>
                </h3>
                <p className="mt-0.5 text-xs text-[#786c5c]">
                  解锁小镇各大玩法点亮限定徽章，点击已解锁徽章立即切换佩戴
                </p>
              </div>

              {/* Equip Confirmation Toast */}
              {equipToast && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-1.5 border border-[#b7d6c8] bg-[#e6f2ec] px-3 py-2 text-xs font-semibold text-[#175440]"
                >
                  <PixelUiIcon name="sparkle" size={14} />
                  <span>{equipToast}</span>
                </div>
              )}

              {/* Title Badge Cards Grid */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-3 [[data-px-fullscreen=true]_&]:gap-2.5">
                {titleStates.map(({ def, unlocked, equipped }) => (
                  <div
                    key={def.id}
                    className={`relative flex flex-col justify-between gap-2.5 border p-2.5 transition-colors ${
                      equipped
                        ? 'border-[#1e6b52] bg-[#f2f8f5]'
                        : unlocked
                          ? 'border-[#dfd6c5] bg-[#fffdf8]'
                          : 'border-[#e3dac9] bg-[#f4efe4] opacity-85'
                    }`}
                  >
                    {/* Badge Pill + Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center border p-0.5 ${
                            unlocked ? '' : 'opacity-55 grayscale'
                          }`}
                          style={
                            unlocked
                              ? {
                                  backgroundColor: def.bg,
                                  borderColor: def.color,
                                }
                              : {
                                  backgroundColor: '#ebe3d3',
                                  borderColor: '#d8cebc',
                                }
                          }
                        >
                          <PixelUiIcon
                            name={PASSPORT_TITLE_ICON_MAP[def.id]}
                            size={18}
                          />
                        </span>
                        <div className="min-w-0">
                          <div
                            className="truncate text-[13px] font-bold"
                            style={{
                              color: unlocked ? def.color : '#786c5c',
                            }}
                          >
                            {def.name}
                          </div>
                          <div className="mt-0.5 text-[11px] leading-snug text-[#5c5346]">
                            {unlocked ? '已点亮荣耀徽章' : def.unlockHint}
                          </div>
                        </div>
                      </div>

                      {!unlocked && (
                        <PixelUiIcon name="lock" size={12} className="mt-0.5 shrink-0 opacity-65" />
                      )}
                    </div>

                    {/* Action Row */}
                    {unlocked ? (
                      <button
                        type="button"
                        data-active={equipped ? 'true' : undefined}
                        aria-pressed={equipped}
                        aria-label={equipped ? `已佩戴称号：${def.name}` : `佩戴称号：${def.name}`}
                        onClick={() => handleEquipTitle(def, unlocked)}
                        className={`inline-flex w-full cursor-pointer items-center justify-center gap-1 py-1 text-[11px] font-semibold transition-colors ${
                          equipped
                            ? 'bg-[#1e6b52] text-[#faf6ee]'
                            : 'border border-[#d8cebc] bg-[#f8f3e8] text-[#1f1b16] hover:border-[#1e6b52] hover:text-[#1e6b52]'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <PixelUiIcon name="check" size={11} />
                            <span>佩戴中</span>
                          </>
                        ) : (
                          <>
                            <PixelUiIcon name="sparkle" size={11} />
                            <span>佩戴称号</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="flex w-full items-center justify-center gap-1 border border-[#e3dac9] bg-[#efe8da] px-2 py-1 text-center text-[11px] font-medium text-[#5c5346]">
                        <PixelUiIcon name="lock" size={11} />
                        <span>达成条件后自动解锁</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* ==================== PAGE 03: 7 Core Friends 16-Bit Portrait Bond Gallery ==================== */}
          <section
            data-bond-version={bondVersion}
            className="border border-[#dfd6c5] bg-[#fffdf8] p-4"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-2">
              <div className="flex items-center gap-2">
                <PixelUiIcon name="heart" size={15} />
                <span className="text-xs font-bold tracking-wider text-[#1f1b16]">
                  PAGE 03 · 7 位核心亲友羁绊手札
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] font-medium text-[#5c5346] tabular-nums">
                <span>
                  满级挚友{' '}
                  {FRIEND_BOND_IDS.filter((id) => getFriendBondInfo(id).isMax).length} /{' '}
                  {FRIEND_BOND_IDS.length}
                </span>
                <span className="text-[#cbbda6]">·</span>
                <span>
                  回忆珍藏 {unlockedMemoryCount} / {FRIEND_BOND_IDS.length}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 [[data-px-fullscreen=true]_&]:lg:grid-cols-4">
              {FRIEND_BOND_IDS.map((fid) => {
                const bond = getFriendBondInfo(fid);
                const meta = FRIEND_BOND_PROFILES[fid];
                const memoryRecord = unlockedMemories[fid];
                const keepsake = getFriendMemoryKeepsake(fid);
                const isSelected = selectedFriendId === fid;
                const span =
                  bond.nextLevelXp !== null
                    ? Math.max(1, bond.nextLevelXp - bond.currentLevelXp)
                    : 1;
                const pct =
                  bond.nextLevelXp !== null
                    ? Math.max(
                        0,
                        Math.min(100, Math.round(((bond.xp - bond.currentLevelXp) / span) * 100))
                      )
                    : 100;

                return (
                  <div
                    key={fid}
                    className={`flex flex-col gap-2 border p-3 text-left transition-colors ${
                      bond.isMax
                        ? 'border-[#c9a259] bg-[#fdf7ea]'
                        : 'border-[#dfd6c5] bg-[#fcfaf4]'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isSelected}
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedFriendId(isSelected ? null : fid);
                      }}
                      className="flex w-full cursor-pointer flex-col gap-2 text-left"
                    >
                      <div className="flex items-center gap-2.5">
                        <PixelPortrait
                          npcId={fid}
                          speakerName={meta.name}
                          expression={bond.isMax ? 'happy' : bond.level >= 3 ? 'happy' : 'neutral'}
                          size="sm"
                          tone={bond.isMax ? 'amber' : 'wood'}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span
                              title={meta.shortName}
                              className="truncate text-[13px] font-bold text-[#1f1b16]"
                            >
                              {meta.shortName}
                            </span>
                            <span
                              className={`shrink-0 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                bond.isMax
                                  ? 'bg-[#f3e3bd] text-[#70470e]'
                                  : 'bg-[#f1eadc] text-[#5c5346]'
                              }`}
                            >
                              {bond.isMax ? 'MAX' : `Lv.${bond.level}`}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-0.5" aria-label={`羁绊等级 ${bond.level} / 5`}>
                            {[1, 2, 3, 4, 5].map((lv) => (
                              <span
                                key={lv}
                                className={lv <= bond.level ? 'opacity-100' : 'opacity-25 grayscale'}
                              >
                                <PixelUiIcon name="heart" size={11} />
                              </span>
                            ))}
                          </div>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <div className="h-1.5 flex-1 overflow-hidden bg-[#dfd6c5]">
                              <div
                                className={`h-full ${bond.isMax ? 'bg-[#8c5a14]' : 'bg-[#b83b3b]'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] text-[#786c5c] tabular-nums">
                              {bond.isMax ? `${bond.xp}` : `${bond.xp}/${bond.nextLevelXp}`}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-[#ebe3d5] pt-1.5 text-[11px] font-medium text-[#5c5346]">
                        <span className="inline-flex min-w-0 items-center gap-1 truncate">
                          <PixelUiIcon name={bond.isMax ? 'crown' : 'sparkle'} size={11} />
                          <span className="truncate">
                            {bond.isMax ? meta.maxBondTitle : bond.title}
                          </span>
                        </span>
                        <span className="shrink-0 text-[11px] text-[#1e6b52]">
                          {isSelected ? '收起' : '手札'}
                        </span>
                      </div>
                    </button>

                    {/* Lv.5 Memory Keepsake Status & Direct Theater Launch */}
                    <div
                      className={`flex items-center justify-between gap-1.5 border px-2 py-1.5 text-[11px] ${
                        bond.isMax
                          ? memoryRecord
                            ? 'border-[#d2b174] bg-[#f9f1de] font-semibold text-[#70470e]'
                            : 'border-[#d2b174] bg-[#fffdf8] font-semibold text-[#8c5a14]'
                          : 'border-[#e3dac9] bg-[#f1eadc] text-[#5c5346]'
                      }`}
                    >
                      <span
                        className="inline-flex min-w-0 items-center gap-1 truncate"
                        title={
                          bond.isMax
                            ? memoryRecord
                              ? `已珍藏纪念品：${memoryRecord.keepsakeTitle}（${keepsake.subtitle}）`
                              : `满级可触发回忆剧场：${keepsake.sceneTitle}`
                            : `羁绊达到 Lv.5 后解锁专属回忆剧场与纪念品「${keepsake.title}」`
                        }
                      >
                        <PixelUiIcon
                          name={
                            bond.isMax
                              ? memoryRecord
                                ? keepsake.icon
                                : 'book'
                              : 'lock'
                          }
                          size={11}
                        />
                        <span className="truncate">
                          {bond.isMax
                            ? memoryRecord
                              ? `已珍藏：${memoryRecord.keepsakeTitle}`
                              : '待触发回忆'
                            : 'Lv.5 解锁回忆'}
                        </span>
                      </span>

                      {bond.isMax && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            soundEngine.playDoorOpen();
                            setMemoryFriendId(fid);
                          }}
                          className={`inline-flex shrink-0 cursor-pointer items-center gap-1 px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                            memoryRecord
                              ? 'border border-[#c9a259] bg-[#fffdf8] text-[#70470e] hover:bg-[#f3e3bd]'
                              : 'bg-[#8c5a14] text-[#faf6ee] hover:bg-[#70470e]'
                          }`}
                        >
                          <PixelUiIcon name="book" size={10} />
                          <span>回忆剧场</span>
                        </button>
                      )}
                    </div>

                    {isSelected && (
                      <div className="border-l-2 border-[#8c5a14] bg-[#f8f3e8] px-2.5 py-2 text-xs leading-relaxed text-[#4a4238]">
                        {bond.isMax
                          ? meta.maxBondQuote
                          : `前往小镇找到「${meta.shortName}」赠送暖茶、拉面或蜂蜜蛋糕，满级解锁专属称号「${meta.maxBondTitle}」与回忆小剧场！`}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 20 Cross-Scene Friend Cameo Easter Eggs Collection Tracker */}
            <div className="mt-4 border-t border-[#dfd6c5] pt-3.5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PixelUiIcon name="sparkle" size={15} />
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#1f1b16]">
                      小镇奇遇彩蛋收集
                    </h4>
                    <p className="text-xs text-[#786c5c]">
                      造访外域城镇、小屋庭院与夜间建筑偶遇亲友彩蛋，首次发现奖励 +35 蜜罐币
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-[#5c5346] tabular-nums">
                  已发现 {cameoSave.discoveredIds.length} / {FRIEND_CAMEO_DEFS.length}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:[[data-px-fullscreen=true]_&]:grid-cols-4">
                {FRIEND_CAMEO_DEFS.map((cameo) => {
                  const discovered = cameoSave.discoveredIds.includes(cameo.id);
                  const hasSecret = cameoSave.secretTriggeredIds.includes(cameo.id);

                  if (!discovered) {
                    return (
                      <div
                        key={cameo.id}
                        className="flex flex-col justify-between gap-1.5 border border-[#e3dac9] bg-[#f4efe4] p-3 text-left"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[#786c5c]">
                            <PixelUiIcon name="lock" size={12} className="shrink-0 opacity-70" />
                            <span className="truncate">未发现奇遇</span>
                          </span>
                          <span className="shrink-0 bg-[#ebe3d3] px-1.5 py-0.5 text-[11px] font-medium text-[#5c5346]">
                            {cameo.zoneLabel}
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-[#5c5346]">
                          线索：{cameo.clueHint}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={cameo.id}
                      className="flex flex-col justify-between gap-2.5 border border-[#d2b174] bg-[#fdf7ea] p-3 text-left"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#c9a259] bg-[#f9f1de]">
                              <PixelUiIcon name={cameo.icon} size={13} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span className="truncate text-xs font-bold text-[#1f1b16]">
                                  {cameo.title}
                                </span>
                                <PixelUiIcon name="check" size={11} className="shrink-0" />
                              </div>
                              <div className="text-[11px] text-[#786c5c]">
                                {cameo.zoneLabel}
                              </div>
                            </div>
                          </div>

                          {hasSecret && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 bg-[#f3e3bd] px-1.5 py-0.5 text-[11px] font-semibold text-[#70470e]">
                              <PixelUiIcon name="sparkle" size={10} />
                              <span>限定彩蛋</span>
                            </span>
                          )}
                        </div>

                        <p className="text-xs leading-relaxed text-[#4a4238]">
                          {cameo.summary}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleReplayCameo(cameo, hasSecret)}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-1 border border-[#d8cebc] bg-[#fffdf8] py-1 text-[11px] font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                      >
                        <PixelUiIcon name="play" size={10} />
                        <span>重温对话</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
          </div>
          )}

          {/* ==================== STORY JOURNAL SECTIONS (Single-Focus, Zero Stacked Sub-Tabs) ==================== */}
          {activeTab === 'story' && (
            <section className="space-y-4">
              {/* Dedicated Single-Focus View: 3-Ending Collector Archive Wall + Stance Compass + Case Clues */}
              {storySubTab === 'endings' && (() => {
                const st = gameplaySnapshot.storyState;
                const truthPts = st.stance?.truth ?? 0;
                const shelterPts = st.stance?.shelter ?? 0;
                const totalPts = Math.max(1, truthPts + shelterPts);
                const truthPct = Math.round((truthPts / totalPts) * 100);
                const activeEndingId = resolveActiveStoryEnding(st);
                const activeEndingMeta = STORY_ENDINGS_CATALOG.find((e) => e.id === activeEndingId) ?? null;
                const canReplayFinale =
                  st.finaleTitleUnlocked ||
                  st.completedNodeIds.includes('q06_5') ||
                  st.completedNodeIds.includes('q06_6');
                const allThreeEndings = st.unlockedEndings.length >= STORY_ENDINGS_CATALOG.length;

                return (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-3">
                      <div>
                        <h3 className="text-base font-bold text-[#1f1b16]">
                          星穹归航 · 三结局档案墙
                        </h3>
                        <p className="mt-0.5 text-xs text-[#786c5c]">
                          收集全部 3 条终局，可随时切换当前小镇后日谈世界线
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {allThreeEndings && (
                          <span className="inline-flex items-center gap-1 bg-[#f9f1de] px-2.5 py-1 text-xs font-semibold text-[#8c5a14]">
                            <PixelUiIcon name="crown" size={12} />
                            <span>星穹全境见证者 · 3/3</span>
                          </span>
                        )}
                        {canReplayFinale && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onClose();
                              openMainStoryNode('q06_6');
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#1e6b52] px-3 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                          >
                            <PixelUiIcon name="star" size={12} />
                            <span>重赴终章抉择</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 3 Clean Ending Cards */}
                    <div className="grid gap-3 md:grid-cols-3">
                      {STORY_ENDINGS_CATALOG.map((endMeta) => {
                        const unlocked = st.unlockedEndings.includes(endMeta.id);
                        const isActiveWorldline = unlocked && activeEndingId === endMeta.id;
                        return (
                          <div
                            key={endMeta.id}
                            className={`flex flex-col justify-between border p-4 transition-colors ${
                              isActiveWorldline
                                ? 'border-[#1e6b52] bg-[#f2f8f5]'
                                : unlocked
                                  ? 'border-[#dfd6c5] bg-[#fffdf8]'
                                  : 'border-[#e3dac9] bg-[#f4efe4]'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="px-2 py-0.5 font-mono text-[11px] font-semibold text-[#faf6ee]"
                                  style={{
                                    backgroundColor: unlocked ? endMeta.accent : '#786c5c',
                                  }}
                                >
                                  {endMeta.code}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold ${
                                    isActiveWorldline
                                      ? 'text-[#1e6b52]'
                                      : unlocked
                                        ? 'text-[#8c5a14]'
                                        : 'text-[#786c5c]'
                                  }`}
                                >
                                  {isActiveWorldline ? '当前世界线' : unlocked ? '已达成' : '未解锁'}
                                </span>
                              </div>
                              <div className="mt-2.5 text-sm font-bold text-[#1f1b16]">
                                {unlocked ? endMeta.title : '待见证的终局'}
                              </div>
                              <p className="mt-1.5 text-xs leading-relaxed text-[#4a4238]">
                                {unlocked ? endMeta.quote : endMeta.unlockHint}
                              </p>
                            </div>

                            {unlocked && (
                              <div className="mt-3.5 border-t border-[#dfd6c5] pt-2.5">
                                {isActiveWorldline ? (
                                  <div className="inline-flex w-full items-center justify-center gap-1.5 bg-[#e6f2ec] px-2 py-1 text-xs font-semibold text-[#175440]">
                                    <PixelUiIcon name="check" size={12} />
                                    <span>7 位亲友已同步此线后日谈</span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      soundEngine.playClick();
                                      setActiveStoryEnding(endMeta.id);
                                    }}
                                    className="w-full cursor-pointer border border-[#d8cebc] bg-[#fffdf8] py-1.5 text-xs font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                                  >
                                    切换此世界线后日谈
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Clean Stance Compass */}
                    <div className="border border-[#dfd6c5] bg-[#fffdf8] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#1f1b16]">
                        <span className="inline-flex items-center gap-1.5">
                          <PixelUiIcon name="compass" size={14} />
                          <span>调查立场天平</span>
                        </span>
                        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                          <span className="text-[#b83b3b]">直面真实 {truthPts}</span>
                          <span className="text-[#2f5d7c]">护住安稳 {shelterPts}</span>
                          {activeEndingMeta && (
                            <span className="text-[#786c5c]">· {activeEndingMeta.worldlineLabel}</span>
                          )}
                        </div>
                      </div>
                      {(truthPts > 0 || shelterPts > 0) && (
                        <div className="mt-2.5 flex h-2 w-full overflow-hidden bg-[#d6e2eb]">
                          <div
                            className="h-full bg-[#b83b3b] transition-all"
                            style={{ width: `${truthPct}%` }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Case-File Clues (only if collected) */}
                    {st.collectedCaseClues.length > 0 && (
                      <div>
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold text-[#1f1b16]">
                            已收录关键物证 ({st.collectedCaseClues.length})
                          </h4>
                          {st.collectedCaseClues.length > 6 && (
                            <button
                              type="button"
                              aria-expanded={showAllClues}
                              onClick={() => {
                                soundEngine.playClick();
                                setShowAllClues((prev) => !prev);
                              }}
                              className="cursor-pointer border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1 text-[11px] font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                            >
                              {showAllClues
                                ? '收起'
                                : `展开全部 (${st.collectedCaseClues.length})`}
                            </button>
                          )}
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-3">
                          {(showAllClues
                            ? st.collectedCaseClues
                            : st.collectedCaseClues.slice(0, 6)
                          ).map((clue) => (
                            <div
                              key={clue.id}
                              className="border border-[#dfd6c5] border-l-[3px] border-l-[#b83b3b] bg-[#fffdf8] px-3 py-2.5 text-xs text-[#4a4238]"
                            >
                              <div className="font-bold text-[#b83b3b]">◆ {clue.title}</div>
                              <div className="mt-1 leading-relaxed text-[#5c5346]">
                                {clue.summary}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* SUB-TAB 1: 6-Region × 36-Stage Archon Quest Tree */}
              {storySubTab === 'arcs' && (
                <div className="space-y-3.5">
                  {/* Compact Narrative Progress Overview Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border border-[#dfd6c5] bg-[#fffdf8] px-3.5 py-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#1f1b16]">
                      <span className="inline-flex items-center gap-1.5">
                        <PixelUiIcon name="book" size={13} />
                        <span className="font-mono tabular-nums">
                          主线 {gameplaySnapshot.storyState.completedNodeIds.length}/{ALL_STORY_NODES.length} 幕
                        </span>
                      </span>
                      <span className="font-mono text-[#5c5346] tabular-nums">
                        支线 {gameplaySnapshot.narrativeSideProgress.sideQuestsDone}/
                        {gameplaySnapshot.narrativeSideProgress.sideQuestsTotal} · 奇闻{' '}
                        {gameplaySnapshot.narrativeSideProgress.loreEggsFound}/
                        {gameplaySnapshot.narrativeSideProgress.loreEggsTotal}
                      </span>
                      <span className="font-mono text-[#8c5a14] tabular-nums">
                        登场人物 {gameplaySnapshot.metCastCount}/{gameplaySnapshot.castCompendium.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playPageTurn();
                        setCastRegionFilter(selectedStoryRegion);
                        setStorySubTab('cast');
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 border border-[#d8cebc] bg-[#f8f3e8] px-2.5 py-1 text-[11px] font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                    >
                      <PixelUiIcon name="paw" size={11} />
                      <span>叙事档案</span>
                    </button>
                  </div>

                  {/* Region Selector Strip */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {STORY_REGION_ARCS.map((arc) => {
                      const unlocked = isStoryRegionUnlocked(
                        arc.regionId,
                        gameplaySnapshot.storyState
                      );
                      const regionStat = gameplaySnapshot.regionProgress.find(
                        (r) => r.regionId === arc.regionId
                      );
                      const doneInArc = regionStat?.completedActs ?? 0;
                      const totalInArc = regionStat?.totalActs ?? arc.nodes.length;
                      const pctInArc = regionStat?.pct ?? 0;
                      const selected = selectedStoryRegion === arc.regionId;
                      return (
                        <button
                          key={arc.regionId}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            soundEngine.playClick();
                            setSelectedStoryRegion(arc.regionId);
                          }}
                          className={`flex cursor-pointer flex-col items-start gap-1 border px-2.5 py-2 text-left transition-colors ${
                            selected
                              ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                              : unlocked
                                ? 'border-[#dfd6c5] bg-[#fffdf8] text-[#1f1b16] hover:border-[#b5a78f] hover:bg-[#fcf8ef]'
                                : 'border-[#e3dac9] bg-[#f4efe4] text-[#786c5c]'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1 text-[11px] font-semibold">
                            <span className="truncate font-mono">{arc.chapterCode}</span>
                            <PixelUiIcon
                              name={
                                doneInArc === totalInArc
                                  ? 'check'
                                  : unlocked
                                    ? 'star'
                                    : 'lock'
                              }
                              size={11}
                            />
                          </div>
                          <span
                            title={arc.regionName}
                            className="w-full truncate text-xs font-bold"
                          >
                            {arc.regionName}
                          </span>
                          <span className="font-mono text-[11px] opacity-80 tabular-nums">
                            {unlocked ? `${doneInArc}/${totalInArc} 幕` : '迷雾封锁'}
                          </span>
                          <div className="mt-0.5 h-1.5 w-full overflow-hidden bg-[#dfd6c5]">
                            <div
                              className="h-full transition-all duration-300"
                              style={{
                                width: `${pctInArc}%`,
                                backgroundColor:
                                  pctInArc >= 100 ? '#1e6b52' : arc.themeAccent,
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Selected Region Detail & Its Acts */}
                  {(() => {
                    const arc =
                      STORY_REGION_ARCS.find((a) => a.regionId === selectedStoryRegion) ??
                      STORY_REGION_ARCS[0];
                    const regionUnlocked = isStoryRegionUnlocked(
                      arc.regionId,
                      gameplaySnapshot.storyState
                    );

                    return (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#dfd6c5] bg-[#fffdf8] px-3.5 py-2.5">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#faf6ee]"
                                style={{ backgroundColor: arc.themeAccent }}
                              >
                                {arc.chapterCode}
                              </span>
                              <h4 className="text-[13.5px] font-bold text-[#1f1b16] sm:text-sm">
                                {arc.regionName} · 《{arc.arcTitle}》
                              </h4>
                              <span className="text-[11px] font-medium text-[#8c5a14]">
                                星穹锚点：{arc.anchorName}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#5c5346]">
                              {regionUnlocked ? arc.arcSubtitle : arc.unlockHint}
                            </p>
                          </div>
                          {regionUnlocked && (
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                onClose();
                                triggerMainStoryWayfindZone(arc.entryZone);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#1e6b52] px-3 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                            >
                              <PixelUiIcon name="compass" size={12} />
                              <span>传送至该地区</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 lg:[[data-px-fullscreen=true]_&]:grid-cols-2">
                        {arc.nodes.map((node) => {
                          const status = getStoryNodeStatus(
                            node.id,
                            gameplaySnapshot.storyState
                          );
                          return (
                            <div
                              key={node.id}
                              className={`flex flex-col gap-2.5 border p-3 sm:flex-row sm:items-center sm:justify-between ${
                                status === 'completed'
                                  ? 'border-[#b7d6c8] bg-[#f2f8f5]'
                                  : status === 'active_ready' || status === 'active_gated'
                                    ? 'border-[#c9a259] border-l-[3px] border-l-[#8c5a14] bg-[#fdf7ea]'
                                    : 'border-[#e3dac9] bg-[#f4efe4] opacity-85'
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                                      status === 'completed'
                                        ? 'bg-[#e6f2ec] text-[#175440]'
                                        : status === 'active_ready'
                                          ? 'bg-[#f3e3bd] text-[#70470e]'
                                          : status === 'active_gated'
                                            ? 'bg-[#eaf1f6] text-[#2f5d7c]'
                                            : 'bg-[#ebe3d3] text-[#5c5346]'
                                    }`}
                                  >
                                    <PixelUiIcon
                                      name={
                                        status === 'completed'
                                          ? 'check'
                                          : status === 'active_ready'
                                            ? 'star'
                                            : status === 'active_gated'
                                              ? 'sword'
                                              : 'lock'
                                      }
                                      size={10}
                                    />
                                    <span>{node.code}</span>
                                  </span>
                                  <h5 className="text-[13px] font-bold text-[#1f1b16]">
                                    {node.title}
                                  </h5>
                                  {node.puzzle && (
                                    <span className="bg-[#f9f1de] px-1.5 py-0.5 text-[11px] font-medium text-[#8c5a14]">
                                      含机关解谜
                                    </span>
                                  )}
                                  <span className="text-[11px] text-[#786c5c]">
                                    · {node.targetNpcLabel}
                                  </span>
                                </div>

                                <p className="text-xs leading-relaxed text-[#5c5346]">
                                  {status === 'locked'
                                    ? '完成前置主线幕次后展开本段剧情……'
                                    : node.synopsis}
                                </p>

                                {status === 'active_gated' && node.gate.type !== 'none' && (
                                  <p className="text-xs font-semibold text-[#2f5d7c]">
                                    解锁条件：{node.gate.hintText}
                                  </p>
                                )}
                              </div>

                              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#ebe3d5] pt-2 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#8c5a14] tabular-nums">
                                  <span>+{node.rewardCoins}</span>
                                  <PixelUiIcon name="honey" size={11} />
                                </span>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  {status === 'completed' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        soundEngine.playPageTurn();
                                        onClose();
                                        openMainStoryNode(node.id);
                                      }}
                                      className="inline-flex cursor-pointer items-center gap-1 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1 text-[11px] font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                                    >
                                      <PixelUiIcon name="play" size={10} />
                                      <span>重温剧场</span>
                                    </button>
                                  )}

                                  {status === 'active_ready' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        soundEngine.playClick();
                                        onClose();
                                        triggerMainStoryWayfindZone(node.targetZone);
                                      }}
                                      className="inline-flex cursor-pointer items-center gap-1 bg-[#1e6b52] px-2.5 py-1 text-[11px] font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                                    >
                                      <PixelUiIcon name="compass" size={10} />
                                      <span>前往实地触发</span>
                                    </button>
                                  )}

                                  {status === 'active_gated' && node.gate.type !== 'none' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        soundEngine.playClick();
                                        onClose();
                                        triggerMainStoryWayfindZone(
                                          node.gate.type !== 'none'
                                            ? node.gate.targetZone
                                            : node.targetZone
                                        );
                                      }}
                                      className="inline-flex cursor-pointer items-center gap-1 bg-[#1e6b52] px-2.5 py-1 text-[11px] font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                                    >
                                      <PixelUiIcon
                                        name={
                                          node.gate.type === 'instance_cleared'
                                            ? 'sword'
                                            : 'compass'
                                        }
                                        size={10}
                                      />
                                      <span>{node.gate.actionLabel}</span>
                                    </button>
                                  )}

                                  {status === 'locked' && (
                                    <span className="inline-flex items-center gap-1 bg-[#efe8da] px-2 py-0.5 text-[11px] font-medium text-[#5c5346]">
                                      <PixelUiIcon name="lock" size={10} />
                                      <span>待解锁</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* SUB-TAB 2: 12 Regional & Friend Side Quests */}
              {storySubTab === 'sidequests' && (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-3">
                  {SIDE_QUESTS.map((sq) => {
                    const completed = gameplaySnapshot.sideQuestState.completedIds.includes(
                      sq.id
                    );
                    const regionUnlocked = isStoryRegionUnlocked(
                      sq.regionId,
                      gameplaySnapshot.storyState
                    );
                    const reqNodeMet =
                      !sq.requiresNodeId ||
                      gameplaySnapshot.storyState.completedNodeIds.includes(
                        sq.requiresNodeId
                      );
                    const finaleMet =
                      !sq.requiresFinale ||
                      gameplaySnapshot.storyState.finaleTitleUnlocked;
                    const canPlay = regionUnlocked && reqNodeMet && finaleMet;
                    const reqNode = sq.requiresNodeId
                      ? ALL_STORY_NODES.find((n) => n.id === sq.requiresNodeId)
                      : null;

                    return (
                      <div
                        key={sq.id}
                        className={`flex flex-col justify-between gap-2.5 border p-3.5 ${
                          completed
                            ? 'border-[#b7d6c8] bg-[#f2f8f5]'
                            : canPlay
                              ? 'border-[#dfd6c5] bg-[#fffdf8]'
                              : 'border-[#e3dac9] bg-[#f4efe4] opacity-85'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <PixelPortrait
                            npcId={sq.leadSpeakerId}
                            speakerName={sq.leadSpeakerName}
                            size="sm"
                            tone={sq.category === 'friend' ? 'amber' : 'wood'}
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="bg-[#f1eadc] px-1.5 py-0.5 text-[11px] font-semibold text-[#5c5346]">
                                {sq.regionName}
                              </span>
                              {sq.puzzle && (
                                <span className="bg-[#f9f1de] px-1.5 py-0.5 text-[11px] font-semibold text-[#8c5a14]">
                                  含机关
                                </span>
                              )}
                              {completed && (
                                <span className="bg-[#e6f2ec] px-1.5 py-0.5 text-[11px] font-semibold text-[#175440]">
                                  已完成
                                </span>
                              )}
                            </div>
                            <h5 className="text-[13px] font-bold text-[#1f1b16]">
                              {sq.title}
                            </h5>
                            <p className="text-xs leading-relaxed text-[#5c5346]">
                              {canPlay
                                ? sq.synopsis
                                : sq.requiresFinale && !finaleMet
                                  ? sq.category === 'epilogue'
                                    ? '完成六大地区主线终章《终章 · 第 404 号协议的终审》后解锁后日谈。'
                                    : '完成六大地区主线终章《终章 · 第 404 号协议的终审》后解锁此支线。'
                                  : !regionUnlocked
                                    ? `解锁【${sq.regionName}】地区后可开启此支线。`
                                    : !reqNodeMet && reqNode
                                      ? `完成主线【${reqNode.code} · ${reqNode.title}】后解锁此支线。`
                                      : `解锁【${sq.regionName}】地区后可开启此支线。`}
                            </p>
                            {completed && (
                              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8c5a14]">
                                <PixelUiIcon name="star" size={11} />
                                <span>纪念信物：{sq.keepsakeName}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-[#ebe3d5] pt-2">
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#8c5a14] tabular-nums">
                            <PixelUiIcon name="honey" size={11} />
                            <span>+{sq.rewardCoins}</span>
                          </span>
                          {canPlay ? (
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playPageTurn();
                                onClose();
                                openSideQuest(sq.id);
                              }}
                              className={`inline-flex cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                completed
                                  ? 'border border-[#d8cebc] bg-[#fffdf8] text-[#1f1b16] hover:border-[#1e6b52] hover:text-[#1e6b52]'
                                  : 'bg-[#1e6b52] text-[#faf6ee] hover:bg-[#175440]'
                              }`}
                            >
                              <PixelUiIcon name="play" size={10} />
                              <span>{completed ? '重温支线' : '开启支线'}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#786c5c]">
                              <PixelUiIcon name="lock" size={10} />
                              <span>待解锁</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* SUB-TAB 3: 12 Collectible World Lore Tablets & Easter Eggs */}
              {storySubTab === 'lore' && (
                <div className="space-y-3.5">
                  {selectedLoreId &&
                    (() => {
                      const egg = WORLD_LORE_EGGS.find((e) => e.id === selectedLoreId);
                      if (!egg) return null;
                      return (
                        <div className="border border-[#cbbda6] border-l-[3px] border-l-[#8c5a14] bg-[#fffdf8] p-4">
                          <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#dfd6c5] pb-2">
                            <div>
                              <div className="text-sm font-bold text-[#1f1b16]">
                                {egg.title}
                              </div>
                              <div className="mt-0.5 text-[11px] font-medium text-[#8c5a14]">
                                {egg.regionName} · {egg.locationHint}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playClick();
                                setSelectedLoreId(null);
                              }}
                              className="cursor-pointer border border-[#d8cebc] bg-[#f8f3e8] px-2.5 py-1 text-[11px] font-semibold text-[#5c5346] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                            >
                              收起卷宗
                            </button>
                          </div>
                          <div className="space-y-2.5 text-[13px] leading-relaxed text-[#2a251f]">
                            {egg.fullText.map((para, idx) => (
                              <p key={idx}>{para}</p>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                  <div className="grid gap-2.5 sm:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-3">
                    {WORLD_LORE_EGGS.map((egg) => {
                      const collected =
                        gameplaySnapshot.worldLoreState.collectedIds.includes(egg.id);
                      const regionUnlocked = isStoryRegionUnlocked(
                        egg.regionId,
                        gameplaySnapshot.storyState
                      );
                      const catLabel =
                        egg.category === 'easter_egg'
                          ? '趣味彩蛋'
                          : egg.category === 'diary'
                            ? '人物手记'
                            : egg.category === 'folklore'
                              ? '古卷民俗'
                              : '星轨档案';

                      return (
                        <div
                          key={egg.id}
                          className={`flex flex-col justify-between gap-2.5 border p-3.5 ${
                            collected
                              ? 'border-[#b7d6c8] bg-[#f2f8f5]'
                              : regionUnlocked
                                ? 'border-[#dfd6c5] bg-[#fffdf8]'
                                : 'border-[#e3dac9] bg-[#f4efe4] opacity-85'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="bg-[#f9f1de] px-1.5 py-0.5 text-[11px] font-semibold text-[#8c5a14]">
                                {egg.regionName}
                              </span>
                              <span className="bg-[#f1eadc] px-1.5 py-0.5 text-[11px] font-medium text-[#5c5346]">
                                {catLabel}
                              </span>
                              {collected && (
                                <span className="bg-[#e6f2ec] px-1.5 py-0.5 text-[11px] font-semibold text-[#175440]">
                                  已收录
                                </span>
                              )}
                            </div>
                            <h5 className="text-[13px] font-bold text-[#1f1b16]">
                              {collected ? egg.title : regionUnlocked ? `${egg.regionName} · 未拾取残卷` : '？？？ · 未解封残卷'}
                            </h5>
                            <p className="text-xs leading-relaxed text-[#5c5346]">
                              {collected
                                ? egg.excerpt
                                : regionUnlocked
                                  ? `实地线索：${egg.locationHint}（在大世界地面找到闪光卷轴拾取）`
                                  : `解锁【${egg.regionName}】后可前往大世界探索拾取。`}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 border-t border-[#ebe3d5] pt-2">
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#8c5a14] tabular-nums">
                              <PixelUiIcon name="honey" size={11} />
                              <span>+{egg.rewardCoins}</span>
                            </span>
                            {collected ? (
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playPageTurn();
                                  setSelectedLoreId(egg.id);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 border border-[#d8cebc] bg-[#fffdf8] px-2.5 py-1 text-[11px] font-semibold text-[#1f1b16] transition-colors hover:border-[#1e6b52] hover:text-[#1e6b52]"
                              >
                                <PixelUiIcon name="book" size={11} />
                                <span>重读卷宗</span>
                              </button>
                            ) : regionUnlocked ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const spot = WORLD_LORE_SPOTS[egg.id];
                                  soundEngine.playClick();
                                  onClose();
                                  if (spot) {
                                    triggerMainStoryWayfindZone(spot.zone);
                                  }
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 bg-[#1e6b52] px-2.5 py-1 text-[11px] font-semibold text-[#faf6ee] transition-colors hover:bg-[#175440]"
                              >
                                <PixelUiIcon name="compass" size={11} />
                                <span>前往实地拾取</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#786c5c]">
                                <PixelUiIcon name="lock" size={10} />
                                <span>待解锁</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SUB-TAB 4: 叙事档案 / 登场人物与奇闻 */}
              {storySubTab === 'cast' && (() => {
                const { regionProgress, castCompendium, narrativeSideProgress, metCastCount } =
                  gameplaySnapshot;
                const filteredCast =
                  castRegionFilter === 'all'
                    ? castCompendium
                    : castCompendium.filter((c) => c.regions.includes(castRegionFilter));
                const filteredMetCount = filteredCast.filter((c) => c.met).length;
                const totalActsDone = regionProgress.reduce((sum, r) => sum + r.completedActs, 0);
                const totalActsAll = regionProgress.reduce((sum, r) => sum + r.totalActs, 0);

                return (
                  <div className="space-y-3.5" aria-label="叙事档案：登场人物与奇闻">
                    {/* Compact Narrative Dossier Header + Side-Quest & World-Lore Counters */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border border-[#dfd6c5] bg-[#fffdf8] px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-bold text-[#1f1b16]">
                          <PixelUiIcon name="book" size={14} />
                          <span>叙事档案 · 登场人物与奇闻</span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#786c5c]">
                          六大地区主线完成度、支线与奇闻收录进度及全主线登场人物名录
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold text-[#5c5346] tabular-nums">
                        <span className="bg-[#f1eadc] px-2 py-0.5">
                          主线 {totalActsDone}/{totalActsAll} 幕
                        </span>
                        <span className="bg-[#f1eadc] px-2 py-0.5">
                          支线 {narrativeSideProgress.sideQuestsDone}/{narrativeSideProgress.sideQuestsTotal} · 奇闻 {narrativeSideProgress.loreEggsFound}/{narrativeSideProgress.loreEggsTotal}
                        </span>
                        <span className="bg-[#e6f2ec] px-2 py-0.5 text-[#175440]">
                          已结识 {metCastCount}/{castCompendium.length}
                        </span>
                      </div>
                    </div>

                    {/* 6-Region Main Story Completion Bars (X/6 幕) + Per-Region Side/Lore Counters */}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {regionProgress.map((reg) => {
                        const sideRow = narrativeSideProgress.regionSummary.find(
                          (s) => s.regionId === reg.regionId
                        );
                        const isRegionSelected = castRegionFilter === reg.regionId;
                        const isCleared = reg.completedActs >= reg.totalActs && reg.totalActs > 0;
                        return (
                          <button
                            key={reg.regionId}
                            type="button"
                            aria-pressed={isRegionSelected}
                            onClick={() => {
                              soundEngine.playClick();
                              setCastRegionFilter(
                                isRegionSelected ? 'all' : reg.regionId
                              );
                            }}
                            className={`flex cursor-pointer flex-col gap-1.5 border px-3 py-2 text-left transition-colors ${
                              isRegionSelected
                                ? 'border-[#1e6b52] bg-[#e6f2ec] text-[#175440]'
                                : 'border-[#dfd6c5] bg-[#fffdf8] text-[#1f1b16] hover:border-[#b5a78f] hover:bg-[#fcf8ef]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-1.5">
                              <span className="truncate text-xs font-bold">
                                {reg.shortRegionName}
                              </span>
                              <span className="shrink-0 font-mono text-[11px] font-semibold text-[#8c5a14] tabular-nums">
                                {reg.completedActs}/{reg.totalActs} 幕
                              </span>
                            </div>

                            <div className="flex w-full items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden bg-[#dfd6c5]">
                                <div
                                  className="h-full transition-all duration-300"
                                  style={{
                                    width: `${reg.pct}%`,
                                    backgroundColor: isCleared
                                      ? '#1e6b52'
                                      : reg.themeAccent,
                                  }}
                                />
                              </div>
                              <span className="w-8 shrink-0 text-right font-mono text-[11px] font-medium text-[#786c5c] tabular-nums">
                                {reg.pct}%
                              </span>
                            </div>

                            {sideRow && (
                              <div className="flex items-center justify-between gap-1 text-[11px] text-[#786c5c] tabular-nums">
                                <span>
                                  支线 {sideRow.sideQuestsDone}/{sideRow.sideQuestsTotal} · 奇闻{' '}
                                  {sideRow.loreEggsFound}/{sideRow.loreEggsTotal}
                                </span>
                                {isCleared && (
                                  <span className="font-semibold text-[#1e6b52]">已通关</span>
                                )}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Region Filter Strip (全部地区 + 6 Regions) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#dfd6c5] py-2">
                      <div
                        className="flex flex-wrap items-center gap-1"
                        role="group"
                        aria-label="按地区筛选登场人物"
                      >
                        <button
                          type="button"
                          aria-pressed={castRegionFilter === 'all'}
                          onClick={() => {
                            soundEngine.playClick();
                            setCastRegionFilter('all');
                          }}
                          className={`cursor-pointer px-2.5 py-1 text-[11px] transition-colors ${
                            castRegionFilter === 'all'
                              ? 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                              : 'text-[#5c5346] hover:bg-[#efe8da] hover:text-[#1f1b16]'
                          }`}
                        >
                          全部地区{' '}
                          <span className="font-mono tabular-nums">
                            ({castCompendium.length})
                          </span>
                        </button>
                        {STORY_COMPENDIUM_REGIONS.map((reg) => {
                          const regCount = castCompendium.filter((c) =>
                            c.regions.includes(reg.regionId)
                          ).length;
                          const active = castRegionFilter === reg.regionId;
                          return (
                            <button
                              key={reg.regionId}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                soundEngine.playClick();
                                setCastRegionFilter(reg.regionId);
                              }}
                              className={`cursor-pointer px-2.5 py-1 text-[11px] transition-colors ${
                                active
                                  ? 'bg-[#1e6b52] font-semibold text-[#faf6ee]'
                                  : 'text-[#5c5346] hover:bg-[#efe8da] hover:text-[#1f1b16]'
                              }`}
                            >
                              {reg.shortRegionName}{' '}
                              <span className="font-mono tabular-nums">({regCount})</span>
                            </button>
                          );
                        })}
                      </div>

                      <span className="font-mono text-[11px] font-medium text-[#786c5c] tabular-nums">
                        当前显示 {filteredMetCount}/{filteredCast.length} 已结识
                      </span>
                    </div>

                    {/* Cast Compendium Grid with Met/Unmet Badges & Multi-Region Tags */}
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-3 xl:[[data-px-fullscreen=true]_&]:grid-cols-4">
                      {filteredCast.map((entry) => (
                        <div
                          key={entry.speakerId}
                          className={`flex items-start gap-2.5 border p-3 ${
                            entry.met
                              ? 'border-[#dfd6c5] bg-[#fffdf8]'
                              : 'border-[#e3dac9] bg-[#f4efe4] opacity-85'
                          }`}
                        >
                          {entry.met ? (
                            <PixelPortrait
                              npcId={entry.speakerId}
                              speakerName={entry.name}
                              size="sm"
                              tone={entry.group === 'core' ? 'amber' : 'wood'}
                            />
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#cbbda6] bg-[#e5dccb] text-[#5c5346]">
                              <PixelUiIcon name="lock" size={16} />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <span className="truncate text-[13px] font-bold text-[#1f1b16]">
                                  {entry.met ? entry.name : '？？？'}
                                </span>
                                <span
                                  className={`shrink-0 px-1.5 py-0.5 text-[11px] font-semibold ${
                                    entry.met
                                      ? 'bg-[#e6f2ec] text-[#175440]'
                                      : 'bg-[#ebe3d3] text-[#5c5346]'
                                  }`}
                                >
                                  {entry.met ? '已结识' : '未结识'}
                                </span>
                                {entry.met && entry.group === 'core' && (
                                  <span className="shrink-0 bg-[#f9f1de] px-1.5 py-0.5 text-[11px] font-semibold text-[#8c5a14]">
                                    核心亲友
                                  </span>
                                )}
                              </div>
                              <span className="shrink-0 font-mono text-[11px] text-[#786c5c] tabular-nums">
                                {entry.lineCount}句
                              </span>
                            </div>

                            <div className="truncate text-[11px] font-medium text-[#786c5c]">
                              {entry.met
                                ? entry.role
                                : `推进【${entry.regionNames[0] ?? '主线'}】剧情后结识`}
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              {entry.regionNames.map((rName) => (
                                <span
                                  key={rName}
                                  className="bg-[#f1eadc] px-1.5 py-0.5 text-[11px] font-medium text-[#5c5346]"
                                >
                                  {rName}
                                </span>
                              ))}
                            </div>

                            <p className="line-clamp-2 text-xs leading-relaxed text-[#4a4238]">
                              {entry.met
                                ? gameplaySnapshot.storyState.finaleTitleUnlocked
                                  ? entry.bondNote
                                  : entry.teaser
                                : '尚未在主线旅途中正式相识……'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* SUB-TAB 5: Classic 5-Chapter Coin Milestones (Preserved 100%) */}
              {storySubTab === 'milestones' && (
                <div className="grid grid-cols-1 gap-3 lg:[[data-px-fullscreen=true]_&]:grid-cols-2">
                  {gameplaySnapshot.chapters.map((ch) => {
                    const pct = Math.max(
                      0,
                      Math.min(100, Math.round((ch.current / Math.max(1, ch.target)) * 100))
                    );
                    const canClaim = ch.completed && !ch.claimed;

                    return (
                      <div
                        key={ch.chapter}
                        className={`flex flex-col gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between ${
                          ch.claimed
                            ? 'border-[#b7d6c8] bg-[#f2f8f5]'
                            : canClaim
                              ? 'border-[#c9a259] border-l-[3px] border-l-[#8c5a14] bg-[#fdf7ea]'
                              : 'border-[#dfd6c5] bg-[#fffdf8]'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                ch.claimed
                                  ? 'bg-[#e6f2ec] text-[#175440]'
                                  : canClaim
                                    ? 'bg-[#f3e3bd] text-[#70470e]'
                                    : 'bg-[#f1eadc] text-[#5c5346]'
                              }`}
                            >
                              <PixelUiIcon
                                name={ch.claimed ? 'check' : canClaim ? 'sparkle' : 'compass'}
                                size={11}
                              />
                              <span>MILE.0{ch.chapter}</span>
                            </span>
                            <h4 className="text-[13.5px] font-bold text-[#1f1b16]">
                              {ch.title}
                            </h4>
                            <span className="text-xs text-[#786c5c]">
                              · {ch.subtitle}
                            </span>
                          </div>

                          <p className="text-xs text-[#4a4238]">
                            里程碑目标：{ch.objective}
                          </p>

                          <div className="flex items-center gap-2.5">
                            <div className="h-1.5 flex-1 overflow-hidden bg-[#dfd6c5]">
                              <div
                                className="h-full transition-all duration-300"
                                style={{
                                  width: `${Math.max(ch.current > 0 ? 6 : 0, pct)}%`,
                                  backgroundColor: ch.claimed
                                    ? '#1e6b52'
                                    : '#8c5a14',
                                }}
                              />
                            </div>
                            <span className="shrink-0 font-mono text-xs font-semibold text-[#5c5346] tabular-nums">
                              {ch.current} / {ch.target}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#ebe3d5] pt-2 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#8c5a14] tabular-nums">
                            <span>+{ch.rewardCoins}</span>
                            <PixelUiIcon name="honey" size={12} />
                          </span>

                          {ch.claimed ? (
                            <span className="inline-flex items-center gap-1 bg-[#e6f2ec] px-2.5 py-1 text-[11px] font-semibold text-[#175440]">
                              <PixelUiIcon name="check" size={11} />
                              <span>已领奖</span>
                            </span>
                          ) : canClaim ? (
                            <button
                              type="button"
                              onClick={() => handleClaimChapter(ch.chapter, ch.title)}
                              className="inline-flex cursor-pointer items-center gap-1 bg-[#8c5a14] px-3 py-1.5 text-xs font-semibold text-[#faf6ee] transition-colors hover:bg-[#70470e]"
                            >
                              <PixelUiIcon name="chest" size={12} />
                              <span>领奖</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-[#f1eadc] px-2.5 py-1 text-[11px] font-medium text-[#5c5346]">
                              <PixelUiIcon name="clock" size={11} />
                              <span>进行中</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ==================== PAGE 05: Town Prosperity Coin Sinks & 7 Friend Passive Perks ==================== */}
          {activeTab === 'prosperity' && (
            <div className="space-y-4">
              {/* TOP: 5 Town Prosperity Coin-Sink Projects */}
              <section className="border border-[#dfd6c5] bg-[#fffdf8] p-4">
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-2.5">
                  <div className="flex items-center gap-2">
                    <PixelUiIcon name="crown" size={16} />
                    <div>
                      <h3 className="text-sm font-bold text-[#1f1b16] sm:text-base">
                        PAGE 05 · 城镇繁荣建设投资
                      </h3>
                      <p className="text-xs text-[#786c5c]">
                        投入蜜罐币点亮小镇永久地标景观与全局冒险收益加成
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {gameplaySnapshot.activePerks.prosperityDiscountMult < 1 && (
                      <span className="inline-flex items-center gap-1 bg-[#f9f1de] px-2 py-0.5 text-[11px] font-semibold text-[#8c5a14]">
                        <PixelUiIcon name="sparkle" size={11} />
                        <span>
                          崔铭哲贵宾{' '}
                          {Math.round(gameplaySnapshot.activePerks.prosperityDiscountMult * 10)} 折生效
                        </span>
                      </span>
                    )}
                    <span className="font-mono text-xs font-semibold text-[#5c5346] tabular-nums">
                      已落成 {gameplaySnapshot.loopState.builtProjects.length} /{' '}
                      {TOWN_PROSPERITY_PROJECTS.length}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:[[data-px-fullscreen=true]_&]:grid-cols-3">
                  {TOWN_PROSPERITY_PROJECTS.map((proj) => {
                    const isBuilt = gameplaySnapshot.loopState.builtProjects.includes(proj.id);
                    const liveCost = getProsperityProjectCost(proj.id);
                    const hasDiscount = liveCost < proj.baseCost;
                    const canAfford = gameplaySnapshot.honeyCoins >= liveCost;

                    return (
                      <div
                        key={proj.id}
                        className={`flex flex-col justify-between gap-3 border p-3.5 ${
                          isBuilt
                            ? 'border-[#c9a259] bg-[#fdf7ea]'
                            : 'border-[#dfd6c5] bg-[#fcfaf4]'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center border ${
                                  isBuilt
                                    ? 'border-[#c9a259] bg-[#f9f1de]'
                                    : 'border-[#d8cebc] bg-[#f1eadc]'
                                }`}
                              >
                                <PixelUiIcon
                                  name={PROSPERITY_PROJECT_ICON_MAP[proj.id]}
                                  size={16}
                                />
                              </span>
                              <div className="min-w-0">
                                <h4 className="truncate text-[13.5px] font-bold text-[#1f1b16]">
                                  {proj.name}
                                </h4>
                                <p className="text-[11px] text-[#786c5c]">
                                  {proj.visualEffect}
                                </p>
                              </div>
                            </div>

                            {isBuilt && (
                              <span className="inline-flex shrink-0 items-center gap-1 bg-[#e6f2ec] px-2 py-0.5 text-[11px] font-semibold text-[#175440]">
                                <PixelUiIcon name="check" size={11} />
                                <span>已落成</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 border-l-2 border-[#8c5a14] bg-[#f8f3e8] px-2.5 py-1.5 text-xs font-medium text-[#5e3c0d]">
                            <PixelUiIcon name="sparkle" size={11} />
                            <span>{proj.bonusSummary}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-[#ebe3d5] pt-2.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#1f1b16]">
                            <PixelUiIcon name="honey" size={13} />
                            <span className="font-mono tabular-nums">{liveCost}</span>
                            {hasDiscount && (
                              <>
                                <span className="font-mono text-[11px] font-medium text-[#786c5c] line-through tabular-nums">
                                  {proj.baseCost}
                                </span>
                                <span className="bg-[#f9f1de] px-1.5 py-0.5 text-[11px] font-semibold text-[#8c5a14]">
                                  崔铭哲折扣
                                </span>
                              </>
                            )}
                          </div>

                          {isBuilt ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1e6b52]">
                              <PixelUiIcon name="crown" size={12} />
                              <span>永久生效中</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleBuildProject(proj.id, proj.name)}
                              className={`inline-flex cursor-pointer items-center gap-1 px-3 py-1.5 text-xs font-semibold transition-colors ${
                                canAfford
                                  ? 'bg-[#8c5a14] text-[#faf6ee] hover:bg-[#70470e]'
                                  : 'border border-[#d8cebc] bg-[#efe8da] text-[#5c5346]'
                              }`}
                            >
                              <PixelUiIcon name="coin" size={12} />
                              <span>投资建设</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* BOTTOM: 7 Core Friend Passive Perks Live Status Table */}
              <section
                data-bond-version={bondVersion}
                className="border border-[#dfd6c5] bg-[#fffdf8] p-4"
              >
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c5] pb-2.5">
                  <div className="flex items-center gap-2">
                    <PixelUiIcon name="heart" size={16} />
                    <div>
                      <h3 className="text-sm font-bold text-[#1f1b16] sm:text-base">
                        7 位核心亲友专属被动特权总览
                      </h3>
                      <p className="text-xs text-[#786c5c]">
                        羁绊达 Lv.3 激活初阶特权，达 Lv.5 解锁满级终极特权（赠送自制最爱料理冲级最快）
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#5c5346] tabular-nums">
                    已激活 {gameplaySnapshot.activePerks.unlockedCount} /{' '}
                    {gameplaySnapshot.activePerks.details.length} · 满级{' '}
                    {gameplaySnapshot.activePerks.maxedCount}
                  </span>
                </div>

                <div className="overflow-x-auto border border-[#dfd6c5] bg-[#fffdf8]">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#dfd6c5] bg-[#f1eadc] text-xs font-semibold text-[#5c5346]">
                        <th className="px-3.5 py-2.5">核心亲友</th>
                        <th className="px-3.5 py-2.5">羁绊等级</th>
                        <th className="px-3.5 py-2.5">专属被动特权</th>
                        <th className="px-3.5 py-2.5">当前生效状态</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gameplaySnapshot.activePerks.details.map((row) => {
                        const isMax = row.tier === 2;
                        const isHalf = row.tier === 1;
                        return (
                          <tr
                            key={row.perk.friendId}
                            className={`border-b border-[#ebe3d5] last:border-b-0 ${
                              isMax
                                ? 'bg-[#fdf7ea]'
                                : isHalf
                                  ? 'bg-[#fcfaf4]'
                                  : ''
                            }`}
                          >
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <PixelPortrait
                                  npcId={row.perk.friendId}
                                  speakerName={row.perk.friendName}
                                  expression={isMax ? 'happy' : isHalf ? 'happy' : 'neutral'}
                                  size="sm"
                                  tone={isMax ? 'amber' : 'wood'}
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-[#1f1b16]">
                                    {row.perk.friendName}
                                  </div>
                                  <div className="text-[11px] text-[#786c5c]">
                                    最爱：{row.perk.favoriteDishLabel}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                  isMax
                                    ? 'bg-[#f3e3bd] text-[#70470e]'
                                    : isHalf
                                      ? 'bg-[#e6f2ec] text-[#175440]'
                                      : 'bg-[#f1eadc] text-[#5c5346]'
                                }`}
                              >
                                <PixelUiIcon name="heart" size={10} />
                                <span>Lv.{row.level}</span>
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5">
                              <div className="font-bold text-[#1f1b16]">
                                {row.perk.perkTitle}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#5c5346]">
                                Lv.3: {row.perk.lv3Summary} · Lv.5: {row.perk.lv5Summary}
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5">
                              {isMax ? (
                                <span className="inline-flex items-center gap-1 bg-[#f9f1de] px-2 py-1 text-[11px] font-semibold text-[#8c5a14]">
                                  <PixelUiIcon name="crown" size={11} />
                                  <span>Lv.5 满级生效 · {row.perk.lv5Summary}</span>
                                </span>
                              ) : isHalf ? (
                                <span className="inline-flex items-center gap-1 bg-[#e6f2ec] px-2 py-1 text-[11px] font-semibold text-[#175440]">
                                  <PixelUiIcon name="star" size={11} />
                                  <span>Lv.3 生效中 · {row.perk.lv3Summary}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 bg-[#f1eadc] px-2 py-1 text-[11px] font-medium text-[#5c5346]">
                                  <PixelUiIcon name="lock" size={10} />
                                  <span>{row.activeLabel}</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
          </div>
        </div>

        {/* ==================== Slim Esc Fullscreen Footer Hint ==================== */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-[var(--px-ink)] bg-[var(--px-frame-lo)] px-2.5 py-1 text-[11px] font-bold text-[#f6deb4] sm:px-4">
          <span className="truncate sm:hidden [@media(pointer:coarse)]:!inline">
            冒险者手账实时同步 · 左右滑动切换目录
          </span>
          <span className="hidden truncate sm:inline [@media(pointer:coarse)]:!hidden">
            冒险者手账实时同步 · Alt + Enter 弹窗全屏 · Esc 退出全屏 / 关闭
          </span>
        </div>
      </div>

      {typeof document !== 'undefined' &&
        memoryFriendId !== null &&
        createPortal(
          <FriendBondMemoryModal
            key={memoryFriendId}
            open={true}
            friendId={memoryFriendId}
            onClose={() => setMemoryFriendId(null)}
          />,
          document.body
        )}

      {typeof document !== 'undefined' &&
        replayCameo !== null &&
        createPortal(
          <div className="pixel-ui-scope pointer-events-none fixed inset-0 z-[75]">
            <FriendCameoDialogCard
              result={replayCameo}
              onClose={() => setReplayCameo(null)}
            />
          </div>,
          document.body
        )}
    </div>
  );
}
