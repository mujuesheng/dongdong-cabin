import { usePhotoCapture, type TakePhoto } from '../lib/photoCapture';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Compass,
  Home,
  Map as MapIcon,
  Menu,
  Music,
  VolumeX,
  X,
} from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  ARCADE_H,
  ARCADE_STATIONS,
  ARCADE_TROPHY_KIOSK_STATION,
  ARCADE_W,
  disposeArcadeRoomSceneCache,
  getDailyFeaturedArcadeStationId,
  renderArcadeHallScene,
  type ArcadeDepthLayer,
  type ArcadeStationDef,
} from '../lib/arcadeRoomScene';
import {
  computeWalkPath,
  findNearestWalkable,
  isPositionWalkable,
  moveWithCollision,
  type WalkPoint,
  type ZoneCollisionMap,
} from '../lib/collision';
import {
  createCompanionFollowMemory,
  stepCompanionPetFollow,
} from '../lib/companionFollow';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { WorldZone } from '../lib/world';
import type { SkyMode } from './PixelCabinExterior';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import { drawPetSpeechBubble, getActivePetBubbleText } from '../lib/petEmotes';
import {
  PLAYER_EMOTES,
  PLAYER_EMOTE_DURATION_MS,
  drawPlayerEmote,
  getPlayerEmoteIconName,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import {
  getCanonicalArcadeRosterIds,
  recordArcadeGameLaunch,
} from '../lib/arcadeMeta';
import { claimDailyActivityReward, getTownHoneyCoins } from '../lib/townEconomy';
import {
  GAMEPLAY_LOOP_CHANGED_EVENT,
  loadGameplayLoopState,
} from '../lib/townGameplayLoop';
import { soundEngine } from '../lib/sound';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { getActiveStoryCutscene } from '../lib/storyArcs/worldOverlayHelper';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import { EDITION } from '../lib/editionConfig';

export interface PixelArcadeHallProps {
  skyMode: SkyMode;
  character: CharacterConfig;
  pet: PetConfig;
  onChangeZone: (zone: WorldZone) => void;
  onOpenMap: () => void;
  onOpenArcade: () => void;
  onLaunchArcadeGame: (gameId: string) => void;
  onOpenStudio?: (tab?: 'character' | 'pet') => void;
  onOpenJukebox?: () => void;
  onOpenTrophyHall?: () => void;
  onOpenPetCare?: () => void;
  onOpenGuide?: () => void;
  onTakePhoto?: TakePhoto;
  equippedTitleLabel?: string;
}

// 1280x720 collision geometry matching Tier B floor islands, Tier C study desks & optional Champion Trophy Kiosk
const BASE_ARCADE_HALL_COLLISION: ZoneCollisionMap = {
  bounds: { x: 40, y: 274, w: 1200, h: 406 },
  blocked: [
    // Tier B central floor islands (1280×720 space)
    { x: 80, y: 392, w: 188, h: 92 }, // racer (x:80..268, y:392..484)
    { x: 342, y: 386, w: 148, h: 112 }, // skyrunner3d (x:342..490, y:386..498 — fixes 12px deck overhang!)
    { x: 568, y: 390, w: 162, h: 98 }, // pinball (x:568..730, y:390..488)
    { x: 790, y: 394, w: 188, h: 92 }, // cards_table + both flanking stools (x:790..978, y:394..486)
    { x: 1018, y: 394, w: 222, h: 90 }, // board_table + stools + seals 22px far-right wall trap (x:1018..1240)
    ...(EDITION.hasStudyFeatures
      ? [
          // Tier C lower study desks
          { x: 114, y: 584, w: 276, h: 96 }, // demidovich (x:114..390, y:584..680)
          { x: 494, y: 584, w: 296, h: 96 }, // leetcode100 (x:494..790, y:584..680)
          { x: 898, y: 584, w: 256, h: 96 }, // csquiz (x:898..1154, y:584..680)
        ]
      : []),
  ],
};

const TROPHY_KIOSK_ARCADE_HALL_COLLISION: ZoneCollisionMap = {
  bounds: BASE_ARCADE_HALL_COLLISION.bounds,
  blocked: [
    ...BASE_ARCADE_HALL_COLLISION.blocked,
    // Champion Trophy Kiosk in lower-right honor corner (prevents walk-through & Z-pop)
    { x: 1164, y: 584, w: 76, h: 90 },
  ],
};

function getArcadeHallCollision(hasTrophyKiosk: boolean): ZoneCollisionMap {
  return hasTrophyKiosk ? TROPHY_KIOSK_ARCADE_HALL_COLLISION : BASE_ARCADE_HALL_COLLISION;
}

function getDepthLayerForY(y: number): ArcadeDepthLayer {
  // Midpoint cutoffs inside Tier B (blocked y=386..484) and Tier C (blocked y=584..680)
  // so actors standing/walking in front aisles or side corridors never pop behind desks.
  if (y < 448) return 'upper';
  if (y < 632) return 'mid';
  return 'lower';
}

const BASE_ARCADE_STATIONS = EDITION.hasStudyFeatures
  ? ARCADE_STATIONS
  : ARCADE_STATIONS.filter(
      (s) => s.id !== 'demidovich' && s.id !== 'leetcode100' && s.id !== 'csquiz'
    );

// Canonical left-to-right index for back-wall stations so alternating stagger rows never shift when focused
const BACK_WALL_INDEX_MAP: ReadonlyMap<string, number> = (() => {
  const m = new Map<string, number>();
  let idx = 0;
  for (const st of ARCADE_STATIONS) {
    if (st.tier === 'back') {
      m.set(st.id, idx++);
    }
  }
  return m;
})();

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.66 : fontSize * 1.16;
  }
  return Math.max(64, Math.ceil(units + 24));
}

function getStationGlyph(st: ArcadeStationDef, isFeatured = false): string {
  if (isFeatured || st.id === 'champion_trophy_kiosk' || st.id === 'trophy_kiosk' || st.id === 'hub_kiosk') {
    return '★';
  }
  if (st.tier === 'mid') return '★';
  if (st.tier === 'front') return '✦';
  return '◆';
}

function drawMiniPixelHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const x = Math.round(cx - 3);
  const y = Math.round(cy - 3);
  ctx.fillStyle = '#881337';
  ctx.fillRect(x + 1, y - 1, 2, 1);
  ctx.fillRect(x + 4, y - 1, 2, 1);
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(x + 1, y, 2, 2);
  ctx.fillRect(x + 4, y, 2, 2);
  ctx.fillRect(x, y + 1, 7, 2);
  ctx.fillRect(x + 1, y + 3, 5, 1);
  ctx.fillRect(x + 2, y + 4, 3, 1);
  ctx.fillRect(x + 3, y + 5, 1, 1);
  ctx.fillStyle = '#fecdd3';
  ctx.fillRect(x + 1, y + 1, 1, 1);
}

function getArcadeStationIcon(stationId: string): PixelUiIconName {
  switch (stationId) {
    case 'exit_loft':
      return 'door';
    case 'dungeon':
      return 'dungeon';
    case 'pacman':
      return 'skull';
    case 'breakout':
      return 'arcade';
    case 'hub_kiosk':
      return 'gamepad';
    case 'tetris':
      return 'cube3d';
    case 'whack':
      return 'sparkle';
    case 'rhythm':
      return 'music';
    case 'archery':
      return 'bow';
    case 'dorm':
      return 'shield';
    case 'racer':
      return 'compass';
    case 'skyrunner3d':
      return 'cube3d';
    case 'pinball':
      return 'star';
    case 'cards_table':
      return 'fortune';
    case 'board_table':
      return 'trophy';
    case 'demidovich':
      return 'notes';
    case 'leetcode100':
      return 'keyboard';
    case 'csquiz':
      return 'books';
    case 'champion_trophy_kiosk':
    case 'trophy_kiosk':
      return 'crown';
    default:
      return 'arcade';
  }
}

function getPickerOptionIcon(gameId: string): PixelUiIconName {
  switch (gameId) {
    case 'breakout':
      return 'arcade';
    case 'galaga':
      return 'firework';
    case 'tetris':
      return 'cube3d';
    case 'neonsnake':
      return 'sparkle';
    case 'whack':
      return 'sword';
    case 'bubble':
      return 'star';
    case 'landlord':
      return 'fortune';
    case 'blackjack':
      return 'coin';
    case 'liarsBar':
      return 'paw';
    case 'monopoly':
      return 'map';
    case 'mahjong':
      return 'decor';
    case 'gomoku':
      return 'trophy';
    case 'minesweeper':
      return 'warning';
    case 'furry2048':
      return 'honey';
    case 'memory':
      return 'heart';
    case 'cipher':
      return 'lock';
    case 'gaokao':
      return 'books';
    case 'csquiz':
      return 'keyboard';
    default:
      return 'gamepad';
  }
}

function isCompactPickerViewport(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 || window.innerHeight <= 520)
  );
}

const ARCADE_DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';

function hasVisibleDialog(excludeSelector?: string): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  return Array.from(document.querySelectorAll<HTMLElement>(ARCADE_DIALOG_SELECTOR)).some((el) => {
    if (excludeSelector && (el.matches(excludeSelector) || Boolean(el.closest(excludeSelector)))) return false;
    if (!el.isConnected || el.hidden) return false;
    if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return el.getClientRects().length > 0;
  });
}

export function PixelArcadeHall({
  skyMode,
  character,
  pet,
  onChangeZone,
  onOpenMap,
  onOpenArcade,
  onLaunchArcadeGame,
  onOpenStudio,
  onOpenJukebox,
  onOpenTrophyHall,
  onOpenPetCare,
  onOpenGuide,
  onTakePhoto,
  equippedTitleLabel,
}: PixelArcadeHallProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photo = usePhotoCapture();
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const [canPan, setCanPan] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const [visWorldX, setVisWorldX] = useState<{ min: number; max: number; clipped: boolean }>({
    min: 0,
    max: ARCADE_W,
    clipped: false,
  });
  const needsCameraSnapRef = useRef(true);
  const wasScrollableRef = useRef(false);
  const lastScrollMetricsRef = useRef({
    scrollW: 0,
    clientW: 0,
    scrollL: 0,
    maxScroll: 0,
    measured: false,
    canPanLeft: false,
    canPanRight: false,
    visMin: 0,
    visMax: ARCADE_W,
    visClipped: false,
    lastVisCommitAt: 0,
    lastScrollMoveAt: 0,
    visSettleTimer: null as number | null,
  });
  const pickerBackdropDownRef = useRef(false);
  const moreMenuBackdropDownRef = useRef(false);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>('hub_kiosk');
  const [pickerStation, setPickerStation] = useState<ArcadeStationDef | null>(null);
  const [showAllTags, setShowAllTags] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [emotePickerOpen, setEmotePickerOpen] = useState(false);
  useEffect(() => {
    pickerBackdropDownRef.current = false;
  }, [pickerStation]);
  useEffect(() => {
    moreMenuBackdropDownRef.current = false;
  }, [moreMenuOpen]);
  useEffect(() => {
    if (!emotePickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as Element | null;
      if (
        target?.closest(
          '[data-arcade-inline-dialog="emote"], [data-arcade-emote-toggle="true"]'
        )
      ) {
        return;
      }
      setEmotePickerOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [emotePickerOpen]);
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [hasTrophyKiosk, setHasTrophyKiosk] = useState<boolean>(() =>
    loadGameplayLoopState().builtProjects.includes('arcade_neon_arch')
  );
  const [kioskToast, setKioskToast] = useState<string | null>(null);
  const kioskToastTimerRef = useRef<number | null>(null);
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const musicOn = !bgmStatus.muted;

  // Player & companion pet physics in native 1280x720 coordinates
  const avatarRef = useRef({
    x: 552,
    y: 326,
    facing: 'right' as 'left' | 'right',
    moving: false,
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const pendingStationRef = useRef<ArcadeStationDef | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const gamepadDirsRef = useRef({ left: false, right: false, up: false, down: false });

  const clearGamepadDirs = () => {
    const gp = gamepadDirsRef.current;
    if (gp.left) {
      gp.left = false;
      keysRef.current.delete('gp_left');
    }
    if (gp.right) {
      gp.right = false;
      keysRef.current.delete('gp_right');
    }
    if (gp.up) {
      gp.up = false;
      keysRef.current.delete('gp_up');
    }
    if (gp.down) {
      gp.down = false;
      keysRef.current.delete('gp_down');
    }
  };

  const petRef = useRef({
    x: 620,
    y: 332,
    facing: 'left' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const monotonicNow = () =>
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  const petFollowMemRef = useRef(createCompanionFollowMemory(-1));
  const petTargetRef = useRef<{ x: number; y: number } | null>(null);
  const petFollowUntilRef = useRef<number>(monotonicNow() + 4500);
  const petPauseUntilRef = useRef<number>(monotonicNow() + 1200);
  const petHeartUntilRef = useRef<number>(0);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const featuredStationId = getDailyFeaturedArcadeStationId();

  const stateRef = useRef({
    skyMode,
    character,
    pet,
    hoveredId,
    nearbyId,
    musicOn,
    pickerStation,
    moreMenuOpen,
    emotePickerOpen,
    hasTrophyKiosk,
  });
  stateRef.current = {
    skyMode,
    character,
    pet,
    hoveredId,
    nearbyId,
    musicOn,
    pickerStation,
    moreMenuOpen,
    emotePickerOpen,
    hasTrophyKiosk,
  };

  // Sync parent .pixel-ui-scope to the neon purple/cyan arcade theme so sibling HUD controls
  // (such as the global bottom-left 系统设置 button) match the arcade HUD instead of warm oak!
  useEffect(() => {
    const scopeEl = rootRef.current?.closest('.pixel-ui-scope') as HTMLElement | null;
    if (!scopeEl) return;
    const prevTheme = scopeEl.getAttribute('data-px-theme');
    scopeEl.setAttribute('data-px-theme', 'arcade');
    return () => {
      if (prevTheme === null) {
        scopeEl.removeAttribute('data-px-theme');
      } else {
        scopeEl.setAttribute('data-px-theme', prevTheme);
      }
    };
  }, []);

  // Keep BGM status & honey coins synced
  useEffect(() => {
    return worldBgmEngine.subscribe((st) => setBgmStatus(st));
  }, []);

  useEffect(() => {
    const refresh = () => {
      setCoins(getTownHoneyCoins());
      setHasTrophyKiosk(loadGameplayLoopState().builtProjects.includes('arcade_neon_arch'));
    };
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.storageArea && ev.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      const key = ev.key;
      if (
        key === null ||
        key === 'dongdong_lying_flat_v1' ||
        key === 'dongdong_town_meta_v1' ||
        key === 'furry_town_gameplay_loop_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        refresh();
      }
    };
    const handleSaveSlotChanged = () => {
      refresh();
      if (kioskToastTimerRef.current !== null) {
        window.clearTimeout(kioskToastTimerRef.current);
        kioskToastTimerRef.current = null;
      }
      setKioskToast(null);
      setPickerStation(null);
      setMoreMenuOpen(false);
      setEmotePickerOpen(false);
      pathQueueRef.current = [];
      pendingStationRef.current = null;
      keysRef.current.clear();
      clearGamepadDirs();
      activeEmoteRef.current = null;
      petHeartUntilRef.current = 0;
      const nextHasTrophyKiosk = loadGameplayLoopState().builtProjects.includes('arcade_neon_arch');
      const colMap = getArcadeHallCollision(nextHasTrophyKiosk);
      const av = avatarRef.current;
      if (!isPositionWalkable(av.x, av.y, colMap)) {
        const safe = findNearestWalkable(av.x, av.y, colMap, 160);
        if (safe) {
          av.x = safe.x;
          av.y = safe.y;
        }
      }
    };
    const id = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.titleScreenOpen === 'true') return;
      refresh();
    }, 2500);
    window.addEventListener('focus', refresh);
    window.addEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, refresh);
    window.addEventListener('dongdong:coins-changed', refresh);
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(GAMEPLAY_LOOP_CHANGED_EVENT, refresh);
      window.removeEventListener('dongdong:coins-changed', refresh);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('storage', onStorage);
      if (kioskToastTimerRef.current !== null) {
        window.clearTimeout(kioskToastTimerRef.current);
        kioskToastTimerRef.current = null;
      }
    };
  }, []);

  const measureScrollMetrics = useCallback((scrollEl?: HTMLDivElement | null) => {
    const el = scrollEl ?? stageScrollRef.current;
    const m = lastScrollMetricsRef.current;
    if (!el) {
      m.scrollW = 0;
      m.clientW = 0;
      m.scrollL = 0;
      m.maxScroll = 0;
      m.measured = false;
      return m;
    }
    const sw = el.scrollWidth;
    const cw = el.clientWidth;
    m.scrollW = sw;
    m.clientW = cw;
    m.scrollL = el.scrollLeft;
    m.maxScroll = Math.max(0, sw - cw);
    m.measured = sw > 0 && cw > 0;
    return m;
  }, []);

  const syncArcadeViewport = useCallback((forceCommit = false) => {
    const m = lastScrollMetricsRef.current;
    if (m.scrollW <= m.clientW + 2) {
      if (m.visSettleTimer !== null) {
        window.clearTimeout(m.visSettleTimer);
        m.visSettleTimer = null;
      }
      if (m.canPanLeft || m.canPanRight) {
        m.canPanLeft = false;
        m.canPanRight = false;
        setCanPan({ left: false, right: false });
      }
      if (m.visClipped || m.visMin !== 0 || m.visMax !== ARCADE_W) {
        m.visMin = 0;
        m.visMax = ARCADE_W;
        m.visClipped = false;
        m.lastVisCommitAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        setVisWorldX((prev) =>
          prev.clipped || prev.min !== 0 || prev.max !== ARCADE_W
            ? { min: 0, max: ARCADE_W, clipped: false }
            : prev
        );
      }
      return;
    }
    const nextLeft = m.scrollL > 12;
    const nextRight = m.scrollL < m.maxScroll - 12;
    if (nextLeft !== m.canPanLeft || nextRight !== m.canPanRight) {
      m.canPanLeft = nextLeft;
      m.canPanRight = nextRight;
      setCanPan({ left: nextLeft, right: nextRight });
    }
    const nextMin = Math.round(((m.scrollL / m.scrollW) * ARCADE_W) * 2) / 2;
    const nextMax =
      Math.round((((m.scrollL + m.clientW) / m.scrollW) * ARCADE_W) * 2) / 2;
    if (m.visClipped && m.visMin === nextMin && m.visMax === nextMax) {
      return;
    }
    const now =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    const clippedFlipped = !m.visClipped;
    const deltaEnough =
      Math.abs(nextMin - m.visMin) >= 10 || Math.abs(nextMax - m.visMax) >= 10;
    const timeReady = now - m.lastVisCommitAt >= 100;
    if (forceCommit || clippedFlipped || (deltaEnough && timeReady)) {
      if (m.visSettleTimer !== null) {
        window.clearTimeout(m.visSettleTimer);
        m.visSettleTimer = null;
      }
      m.visMin = nextMin;
      m.visMax = nextMax;
      m.visClipped = true;
      m.lastVisCommitAt = now;
      setVisWorldX((prev) =>
        prev.clipped && prev.min === nextMin && prev.max === nextMax
          ? prev
          : { min: nextMin, max: nextMax, clipped: true }
      );
    } else {
      m.lastScrollMoveAt = now;
      if (m.visSettleTimer === null) {
        const scheduleSettle = (delayMs: number) => {
          m.visSettleTimer = window.setTimeout(() => {
            m.visSettleTimer = null;
            const tNow =
              typeof performance !== 'undefined' && typeof performance.now === 'function'
                ? performance.now()
                : Date.now();
            const sinceMove = tNow - m.lastScrollMoveAt;
            if (sinceMove < 110) {
              scheduleSettle(Math.max(30, 120 - sinceMove));
            } else {
              syncArcadeViewportRef.current(true);
            }
          }, delayMs);
        };
        scheduleSettle(140);
      }
    }
  }, []);

  const centerCameraOnPlayer = useCallback(() => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = measureScrollMetrics(el);
    if (m.scrollW > m.clientW + 2) {
      const targetLeft = Math.round(
        (avatarRef.current.x / ARCADE_W) * m.scrollW - m.clientW / 2
      );
      const clamped = Math.max(0, Math.min(m.maxScroll, targetLeft));
      try {
        el.scrollTo({ left: clamped, behavior: 'instant' as ScrollBehavior });
      } catch {
        el.scrollLeft = clamped;
      }
      m.scrollL = clamped;
      wasScrollableRef.current = true;
    }
    syncArcadeViewport(true);
  }, [measureScrollMetrics, syncArcadeViewport]);

  const syncArcadeViewportRef = useRef(syncArcadeViewport);
  syncArcadeViewportRef.current = syncArcadeViewport;
  const centerCameraOnPlayerRef = useRef(centerCameraOnPlayer);
  centerCameraOnPlayerRef.current = centerCameraOnPlayer;

  const panBy = useCallback((dir: -1 | 1) => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = lastScrollMetricsRef.current;
    if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
      measureScrollMetrics(el);
    }
    if (m.scrollW <= m.clientW) return;
    needsCameraSnapRef.current = false;
    const step = Math.max(160, Math.round(m.clientW * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }, [measureScrollMetrics]);

  // Center horizontal panoramic viewport on player + keep canPan & visWorldX synced across resize/scroll (zero 60Hz DOM layout thrashing)
  useEffect(() => {
    const scrollEl = stageScrollRef.current;
    const canvasEl = canvasRef.current;
    needsCameraSnapRef.current = true;
    const trySnap = (allowClear: boolean) => {
      if (!needsCameraSnapRef.current) return;
      const el = stageScrollRef.current;
      const m = measureScrollMetrics(el);
      if (el && m.scrollW > m.clientW + 2) {
        centerCameraOnPlayer();
        if (allowClear) {
          needsCameraSnapRef.current = false;
        }
      } else {
        syncArcadeViewport(true);
      }
    };
    const syncViewport = () => {
      const m = measureScrollMetrics(scrollEl);
      const isScrollable = m.scrollW > m.clientW + 2;
      const becameScrollable = isScrollable && !wasScrollableRef.current;
      wasScrollableRef.current = isScrollable;
      if (isScrollable && (needsCameraSnapRef.current || becameScrollable)) {
        centerCameraOnPlayer();
        needsCameraSnapRef.current = false;
        return;
      }
      syncArcadeViewport(true);
    };
    const onStageScroll = () => {
      if (!scrollEl) return;
      const m = lastScrollMetricsRef.current;
      if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
        measureScrollMetrics(scrollEl);
      } else {
        m.scrollL = scrollEl.scrollLeft;
      }
      syncArcadeViewport(false);
    };
    const cancelPendingSnap = () => {
      const m = lastScrollMetricsRef.current;
      if (scrollEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        measureScrollMetrics(scrollEl);
      }
      if (m.scrollW > m.clientW + 2) {
        needsCameraSnapRef.current = false;
      }
    };
    trySnap(false);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        trySnap(true);
      });
    });
    const fallbackTimer = window.setTimeout(() => {
      trySnap(true);
    }, 120);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncViewport);
      if (scrollEl) {
        ro.observe(scrollEl);
        if (scrollEl.firstElementChild) {
          ro.observe(scrollEl.firstElementChild);
        }
      }
      if (canvasEl) ro.observe(canvasEl);
    }
    window.addEventListener('resize', syncViewport, { passive: true });
    scrollEl?.addEventListener('scroll', onStageScroll, { passive: true });
    scrollEl?.addEventListener('pointerdown', cancelPendingSnap, { passive: true });
    scrollEl?.addEventListener('touchstart', cancelPendingSnap, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(fallbackTimer);
      ro?.disconnect();
      window.removeEventListener('resize', syncViewport);
      scrollEl?.removeEventListener('scroll', onStageScroll);
      scrollEl?.removeEventListener('pointerdown', cancelPendingSnap);
      scrollEl?.removeEventListener('touchstart', cancelPendingSnap);
      if (lastScrollMetricsRef.current.visSettleTimer !== null) {
        window.clearTimeout(lastScrollMetricsRef.current.visSettleTimer);
        lastScrollMetricsRef.current.visSettleTimer = null;
      }
    };
  }, [centerCameraOnPlayer, measureScrollMetrics, syncArcadeViewport]);

  const executeStation = (station: ArcadeStationDef) => {
    setMoreMenuOpen(false);
    setEmotePickerOpen(false);
    if (station.pickerOptions && station.pickerOptions.length > 0) {
      soundEngine.playClick();
      setPickerStation(station);
      return;
    }

    setPickerStation(null);
    switch (station.action) {
      case 'exit_loft':
        soundEngine.playDoorOpen();
        onChangeZone('loft');
        break;
      case 'dungeon':
        recordArcadeGameLaunch(
          'dungeon',
          getCanonicalArcadeRosterIds(!EDITION.hasStudyFeatures)
        );
        soundEngine.playDoorOpen();
        onChangeZone('dungeon');
        break;
      case 'dorm':
        recordArcadeGameLaunch(
          'dorm',
          getCanonicalArcadeRosterIds(!EDITION.hasStudyFeatures)
        );
        soundEngine.playDoorOpen();
        onChangeZone('dorm');
        break;
      case 'hub':
        soundEngine.playDoorOpen();
        onOpenArcade();
        break;
      case 'trophy_kiosk': {
        soundEngine.playSecretUnlock();
        triggerPlayerEmote('sparkle');
        const reward = claimDailyActivityReward('landmark_arcade_trophy', 10, 1);
        setCoins(reward.coinsTotal);
        const msg = reward.granted
          ? `星穹冠军奖杯台点亮！领取今日游艺幸运代币 +${reward.coinsEarned} 蜜罐币（全游艺厅永久 +15% 收益生效中）`
          : '星穹冠军奖杯台熠熠生辉！全游艺厅蜜罐币永久 +15% 加成持续生效中';
        setKioskToast(msg);
        if (kioskToastTimerRef.current !== null) {
          window.clearTimeout(kioskToastTimerRef.current);
        }
        kioskToastTimerRef.current = window.setTimeout(() => {
          setKioskToast(null);
          kioskToastTimerRef.current = null;
        }, 4200);
        break;
      }
      default:
        soundEngine.playDoorOpen();
        onLaunchArcadeGame(station.action);
        break;
    }
  };

  const executeStationRef = useRef(executeStation);
  executeStationRef.current = executeStation;

  const navigateToPoint = (tx: number, ty: number) => {
    const av = avatarRef.current;
    const colMap = getArcadeHallCollision(stateRef.current.hasTrophyKiosk);
    const safeGoal = findNearestWalkable(tx, ty, colMap, 140);
    if (!safeGoal) return;
    const path = computeWalkPath(av.x, av.y, safeGoal.x, safeGoal.y, colMap, 16);
    pathQueueRef.current = path.length > 0 ? path : [safeGoal];
  };

  const isSceneClickBlocked = () =>
    moreMenuOpen ||
    (Boolean(pickerStation) && isCompactPickerViewport()) ||
    (typeof document !== 'undefined' &&
      (document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasVisibleDialog('[data-arcade-inline-dialog]'))) ||
    getActiveStoryCutscene().active;

  const handleStationClick = (station: ArcadeStationDef, immediate = false) => {
    if (isSceneClickBlocked()) return;
    setEmotePickerOpen(false);
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - station.walkX, av.y - station.walkY);

    // Picker stations open immediately while walking over for tactile feedback
    if (station.pickerOptions && station.pickerOptions.length > 0) {
      navigateToPoint(station.walkX, station.walkY);
      pendingStationRef.current = null;
      executeStation(station);
      return;
    }

    // Direct stations: launch immediately if close, or if clicked a second time while walking
    if (
      immediate ||
      dist <= 220 ||
      pendingStationRef.current?.id === station.id
    ) {
      pendingStationRef.current = null;
      navigateToPoint(station.walkX, station.walkY);
      executeStation(station);
      return;
    }

    soundEngine.playClick();
    setPickerStation(null);
    navigateToPoint(station.walkX, station.walkY);
    pendingStationRef.current = station;
  };

  const triggerPlayerEmote = (id: PlayerEmoteId) => {
    const now = monotonicNow();
    activeEmoteRef.current = {
      id,
      startedAt: now,
      expiresAt: now + PLAYER_EMOTE_DURATION_MS,
    };
    if (id === 'wave') soundEngine.playClick();
    else if (id === 'heart') soundEngine.playCatMeow();
    else if (id === 'music') soundEngine.playHeal();
    else if (id === 'sparkle') soundEngine.playSecretUnlock();
    else soundEngine.playSleepChime();
    petHeartUntilRef.current = now + 2000;
    petPauseUntilRef.current = now + 2000;
    petTargetRef.current = null;
    petRef.current.state = 'happy';
    setEmotePickerOpen(false);
  };

  const handleStationClickRef = useRef(handleStationClick);
  handleStationClickRef.current = handleStationClick;
  const triggerPlayerEmoteRef = useRef(triggerPlayerEmote);
  triggerPlayerEmoteRef.current = triggerPlayerEmote;
  const onLaunchArcadeGameRef = useRef(onLaunchArcadeGame);
  onLaunchArcadeGameRef.current = onLaunchArcadeGame;

  const arcadeCatalogCount = EDITION.hasStudyFeatures ? 29 : 25;

  // Keyboard movement + [E] interact + Escape dismissal (mounted once via refs — zero listener thrashing!)
  useEffect(() => {
    const isBlockedByExternalOverlay = () =>
      typeof document !== 'undefined' &&
      (document.documentElement.dataset.titleScreenOpen === 'true' ||
        hasVisibleDialog('[data-arcade-inline-dialog]'));

    const onEscapeCapture = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key !== 'Escape' || e.defaultPrevented || isBlockedByExternalOverlay()) return;
      if (document.fullscreenElement) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return;
      }
      const ui = stateRef.current;
      if (!ui.pickerStation && !ui.moreMenuOpen && !ui.emotePickerOpen) return;
      if (e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
      if (ui.pickerStation) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setPickerStation(null);
        return;
      }
      if (ui.moreMenuOpen) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setMoreMenuOpen(false);
        return;
      }
      if (ui.emotePickerOpen) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setEmotePickerOpen(false);
      }
    };

    const onDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.defaultPrevented || e.key === 'Escape') return;
      if (isBlockedByExternalOverlay()) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }
      const ui = stateRef.current;

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return;
      }

      if (ui.moreMenuOpen) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        if (ui.pickerStation && isCompactPickerViewport()) {
          return;
        }
        if (ui.emotePickerOpen) setEmotePickerOpen(false);
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body && active.closest('button, a[href], [role="button"]')) {
          active.blur();
        }
        pathQueueRef.current = [];
        pendingStationRef.current = null;
        if (ui.pickerStation) setPickerStation(null);
        keysRef.current.add(k);
      } else if (!e.repeat && (k === 'e' || k === ' ' || k === 'enter') && ui.nearbyId && !ui.pickerStation) {
        if (
          (k === ' ' || k === 'enter') &&
          targetEl &&
          Boolean(targetEl.closest('button, a, [role="button"]'))
        ) {
          return;
        }
        e.preventDefault();
        const st = (ui.hasTrophyKiosk
          ? [...BASE_ARCADE_STATIONS, ARCADE_TROPHY_KIOSK_STATION]
          : BASE_ARCADE_STATIONS
        ).find((item) => item.id === ui.nearbyId);
        if (st) handleStationClickRef.current(st, true);
      } else if (!e.repeat && ui.pickerStation?.pickerOptions && /^[1-9]$/.test(e.key)) {
        const opt = ui.pickerStation.pickerOptions[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          soundEngine.playDoorOpen();
          setPickerStation(null);
          onLaunchArcadeGameRef.current(opt.gameId);
        }
      } else if (!e.repeat && !ui.pickerStation) {
        const matched = PLAYER_EMOTES.find((em) => em.key === e.key);
        if (matched) triggerPlayerEmoteRef.current(matched.id);
      }
    };
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    const onBlur = () => {
      keysRef.current.clear();
      clearGamepadDirs();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        keysRef.current.clear();
        clearGamepadDirs();
      }
    };
    window.addEventListener('keydown', onEscapeCapture, true);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      keysRef.current.clear();
      clearGamepadDirs();
      window.removeEventListener('keydown', onEscapeCapture, true);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Native Gamepad navigation & movement (source-separated from keyboard keys)
  useEffect(() => {
    const onBlur = () => clearGamepadDirs();
    const onVisibilityChange = () => {
      if (document.hidden) clearGamepadDirs();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const unsubscribe = subscribeGamepadFrame(
      (snap) => {
        if (!snap.connected) {
          clearGamepadDirs();
          return;
        }

        const activeEl = document.activeElement as HTMLElement | null;
        if (
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable)
        ) {
          clearGamepadDirs();
          return;
        }

        const hasExternalDialog =
          typeof document !== 'undefined' &&
          (document.documentElement.dataset.titleScreenOpen === 'true' ||
            hasCachedVisibleDialog({ excludeSelector: '[data-arcade-inline-dialog]' }));
        if (hasExternalDialog) {
          clearGamepadDirs();
          return;
        }

        const ui = stateRef.current;

        if (ui.moreMenuOpen || ui.pickerStation) {
          clearGamepadDirs();
          // GlobalGamepadFocusNavigator owns B -> synthetic Escape -> onEscapeCapture for inline dialogs
          return;
        }

        if (snap.justPressed.confirm && ui.nearbyId && !ui.emotePickerOpen) {
          const stationsPool = ui.hasTrophyKiosk
            ? [...BASE_ARCADE_STATIONS, ARCADE_TROPHY_KIOSK_STATION]
            : BASE_ARCADE_STATIONS;
          const st = stationsPool.find((item) => item.id === ui.nearbyId);
          if (st) {
            handleStationClickRef.current(st, true);
            return;
          }
        }

        const moveLeft = snap.moveX < -0.25;
        const moveRight = snap.moveX > 0.25;
        const moveUp = snap.moveY < -0.35;
        const moveDown = snap.moveY > 0.35;
        if (ui.emotePickerOpen && (moveLeft || moveRight || moveUp || moveDown)) {
          setEmotePickerOpen(false);
        }

        const gp = gamepadDirsRef.current;
        const syncDir = (
          dir: 'left' | 'right' | 'up' | 'down',
          key: string,
          active: boolean,
        ) => {
          if (active && !gp[dir]) {
            gp[dir] = true;
            pathQueueRef.current = [];
            pendingStationRef.current = null;
            keysRef.current.add(key);
          } else if (!active && gp[dir]) {
            gp[dir] = false;
            keysRef.current.delete(key);
          }
        };

        syncDir('left', 'gp_left', moveLeft);
        syncDir('right', 'gp_right', moveRight);
        syncDir('up', 'gp_up', moveUp);
        syncDir('down', 'gp_down', moveDown);
      },
      { claimDirectInput: true },
    );

    return () => {
      unsubscribe();
      clearGamepadDirs();
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Main 60fps-normalized Arcade Hall Render + RPG Movement + Companion Pet AI Loop
  useEffect(() => {
    let raf = 0;
    let mounted = true;
    let lastNearbyCheck = 0;
    let lastTimeMs = performance.now();

    const isLoopPaused = () => {
      const flag = document.documentElement.dataset.titleScreenOpen;
      return (
        document.hidden ||
        hasCachedVisibleDialog({
          excludeSelector:
            '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"], [data-arcade-inline-dialog]',
        }) ||
        flag === 'true' ||
        (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]')))
      );
    };

    const scheduleNext = () => {
      if (mounted && !isLoopPaused() && !raf) {
        raf = window.requestAnimationFrame(loop);
      }
    };

    const loop = (timeMs: number) => {
      raf = 0;
      if (!mounted || isLoopPaused()) return;
      const dt = Math.min(0.05, Math.max(0.001, (timeMs - lastTimeMs) / 1000));
      lastTimeMs = timeMs;
      const frameScale = dt * 60;

      const s = stateRef.current;
      const keys = keysRef.current;
      const av = avatarRef.current;
      const pt = petRef.current;

      // 1. Update Player Avatar with dt-normalized smooth sliding collision (native 1280x720)
      const overlayLocked =
        s.moreMenuOpen ||
        (Boolean(s.pickerStation) && isCompactPickerViewport()) ||
        (typeof document !== 'undefined' &&
          (document.documentElement.dataset.titleScreenOpen === 'true' ||
            hasCachedVisibleDialog({ excludeSelector: '[data-arcade-inline-dialog]' }))) ||
        getActiveStoryCutscene().active;

      if (overlayLocked) {
        if (keys.size > 0) keys.clear();
        clearGamepadDirs();
        if (pathQueueRef.current.length > 0) pathQueueRef.current = [];
        if (pendingStationRef.current) pendingStationRef.current = null;
        av.moving = false;
      } else {
        const colMap = getArcadeHallCollision(s.hasTrophyKiosk);
        if (!isPositionWalkable(av.x, av.y, colMap)) {
          const safe = findNearestWalkable(av.x, av.y, colMap, 160);
          if (safe) {
            av.x = safe.x;
            av.y = safe.y;
          }
        }
        let vx = 0;
        let vy = 0;
        if (keys.has('a') || keys.has('arrowleft') || keys.has('gp_left')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright') || keys.has('gp_right')) vx += 1;
        if (keys.has('w') || keys.has('arrowup') || keys.has('gp_up')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown') || keys.has('gp_down')) vy += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy) || 1;
          const speed = 5.4 * frameScale;
          const dx = (vx / len) * speed;
          const dy = (vy / len) * speed;
          const res = moveWithCollision(av.x, av.y, dx, dy, colMap);
          av.x = res.x;
          av.y = res.y;
          if (vx < 0) av.facing = 'left';
          if (vx > 0) av.facing = 'right';
          av.moving = res.moved;
        } else if (pathQueueRef.current.length > 0) {
          const wp = pathQueueRef.current[0]!;
          const tx = wp.x - av.x;
          const ty = wp.y - av.y;
          const dist = Math.hypot(tx, ty);
          if (dist <= 7) {
            av.x = wp.x;
            av.y = wp.y;
            pathQueueRef.current.shift();
            av.moving = pathQueueRef.current.length > 0;
          } else {
            const step = Math.min(dist, 6.4 * frameScale);
            const res = moveWithCollision(
              av.x,
              av.y,
              (tx / dist) * step,
              (ty / dist) * step,
              colMap
            );
            av.x = res.x;
            av.y = res.y;
            if (Math.abs(tx) > 0.5) av.facing = tx < 0 ? 'left' : 'right';
            av.moving = res.moved;
            if (!res.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, colMap, 16)
                : [];
              if (reroute.length > 0 && Math.hypot(reroute[0]!.x - wp.x, reroute[0]!.y - wp.y) > 4) {
                pathQueueRef.current = reroute;
              } else {
                pathQueueRef.current.shift();
              }
            }
          }
        } else {
          av.moving = false;
        }
      }

      const stageEl = stageScrollRef.current;
      const m = lastScrollMetricsRef.current;
      if (stageEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        const sw = stageEl.scrollWidth;
        const cw = stageEl.clientWidth;
        if (sw > 0 && cw > 0) {
          m.scrollW = sw;
          m.clientW = cw;
          m.scrollL = stageEl.scrollLeft;
          m.maxScroll = Math.max(0, sw - cw);
          m.measured = true;
          const isScrollable = sw > cw + 2;
          const becameScrollable = isScrollable && !wasScrollableRef.current;
          wasScrollableRef.current = isScrollable;
          if (isScrollable && (needsCameraSnapRef.current || becameScrollable)) {
            centerCameraOnPlayerRef.current();
            needsCameraSnapRef.current = false;
          } else {
            syncArcadeViewportRef.current(true);
          }
        }
      }

      if (av.moving) {
        if (stageEl && m.scrollW > m.clientW + 2) {
          needsCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (av.x / ARCADE_W) * m.scrollW - m.clientW / 2)
          );
          const diff = targetLeft - m.scrollL;
          if (Math.abs(diff) > 0.5) {
            const alpha = Math.min(1, 1 - Math.exp(-9 * dt));
            const nextScrollL = Math.max(0, Math.min(m.maxScroll, m.scrollL + diff * alpha));
            stageEl.scrollLeft = nextScrollL;
            m.scrollL = nextScrollL;
            syncArcadeViewportRef.current(false);
          }
        }
      } else if (stageEl && m.scrollW > m.clientW + 2 && needsCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsCameraSnapRef.current = false;
      }

      // Launch pending station only once the player arrives within reach (cancel if blocked far away)
      if (pendingStationRef.current) {
        const station = pendingStationRef.current;
        const dist = Math.hypot(av.x - station.walkX, av.y - station.walkY);
        if (dist <= 56) {
          pendingStationRef.current = null;
          pathQueueRef.current = [];
          executeStationRef.current(station);
        } else if (pathQueueRef.current.length === 0) {
          pendingStationRef.current = null;
          if (dist <= 112) {
            executeStationRef.current(station);
          }
        }
      }

      // 2. Companion Pet AI (dt-normalized A* follow & aisle wander with collision)
      const petColMap = getArcadeHallCollision(s.hasTrophyKiosk);
      if (!isPositionWalkable(pt.x, pt.y, petColMap)) {
        const escaped =
          findNearestWalkable(pt.x, pt.y, petColMap, 160) ??
          findNearestWalkable(av.x, av.y, petColMap, 160);
        if (escaped) {
          pt.x = escaped.x;
          pt.y = escaped.y;
          petTargetRef.current = null;
          petFollowMemRef.current.path.length = 0;
        }
      }
      const now = monotonicNow();
      const petCheering = timeMs < petHeartUntilRef.current;
      const distToPlayer = Math.hypot(av.x - pt.x, av.y - pt.y);
      if (distToPlayer > 175) {
        petFollowUntilRef.current = now + 2600;
      }

      if (petCheering) {
        pt.state = 'happy';
      } else if (now < petFollowUntilRef.current) {
        petTargetRef.current = null;
        stepCompanionPetFollow(
          pt,
          { x: av.x, y: av.y, facing: av.facing, moving: av.moving, speed: 220 },
          petColMap,
          petFollowMemRef.current,
          {
            offsetX: 64,
            offsetY: 8,
            yMin: 286,
            yMax: 660,
            maxSpeed: 228,
            dtSec: dt,
            nowMs: timeMs,
            idleState: 'happy',
            usePathfinding: true,
            gridStep: 16,
          }
        );
      } else if (now >= petPauseUntilRef.current) {
        if (petFollowMemRef.current.path.length > 0) {
          petFollowMemRef.current.path.length = 0;
        }
        if (!petTargetRef.current) {
          if (Math.random() < 0.2) {
            petPauseUntilRef.current = now + 2400 + Math.random() * 1800;
            pt.state = 'sleeping';
          } else {
            const rx = Math.max(80, Math.min(1200, av.x + (Math.random() - 0.5) * 260));
            const ry = Math.random() < 0.55 ? 292 + Math.random() * 54 : 504 + Math.random() * 44;
            if (isPositionWalkable(rx, ry, petColMap)) {
              petTargetRef.current = { x: rx, y: ry };
            }
          }
        } else {
          const t = petTargetRef.current;
          const pdx = t.x - pt.x;
          const pdy = t.y - pt.y;
          const dist = Math.hypot(pdx, pdy);
          if (dist <= 6) {
            petTargetRef.current = null;
            petPauseUntilRef.current = now + 1400 + Math.random() * 1800;
            pt.state = 'idle';
          } else {
            const wanderStep = Math.min(dist, 2.2 * frameScale);
            const pres = moveWithCollision(
              pt.x,
              pt.y,
              (pdx / dist) * wanderStep,
              (pdy / dist) * wanderStep,
              petColMap
            );
            pt.x = pres.x;
            pt.y = pres.y;
            pt.facing = pdx < 0 ? 'left' : 'right';
            pt.state = pres.moved ? 'walking' : 'idle';
            if (!pres.moved) petTargetRef.current = null;
          }
        }
      }

      // 3. Nearest station proximity check every 140ms
      if (timeMs - lastNearbyCheck > 140) {
        lastNearbyCheck = timeMs;
        let bestId: string | null = null;
        let bestDist = 112;
        const stationsPool = s.hasTrophyKiosk
          ? [...BASE_ARCADE_STATIONS, ARCADE_TROPHY_KIOSK_STATION]
          : BASE_ARCADE_STATIONS;
        for (const st of stationsPool) {
          const d = Math.hypot(av.x - st.walkX, av.y - st.walkY);
          if (d < bestDist) {
            bestDist = d;
            bestId = st.id;
          }
        }
        setNearbyId((prev) => (prev === bestId ? prev : bestId));
      }

      // 4. Render 1280x720 Koi-Fish-Density Arcade Hall + Depth-Sorted Character & Pet!
      const canvas = canvasRef.current;
      if (canvas) {
        if (canvas.width <= 0 || canvas.height <= 0) {
          scheduleNext();
          return;
        }
        const shot = photo.begin(canvas);
        try {
          const ctx = shot?.ctx ?? canvas.getContext('2d');
          if (ctx && ctx.canvas.width > 0 && ctx.canvas.height > 0) {
            const avLayer = getDepthLayerForY(av.y);
            const ptLayer = getDepthLayerForY(pt.y);
            const isPettingNow = timeMs < petHeartUntilRef.current;

            const drawPlayerAndEmote = () => {
              if (shot) return;
              ctx.save();
              try {
                ctx.setTransform(2, 0, 0, 2, 0, 0);
                ctx.imageSmoothingEnabled = false;
                drawWorldCharacter(
                  ctx,
                  av.x / 2,
                  av.y / 2,
                  s.character,
                  av.facing,
                  av.moving,
                  timeMs
                );
                if (activeEmoteRef.current) {
                  if (timeMs >= activeEmoteRef.current.expiresAt) {
                    activeEmoteRef.current = null;
                  } else {
                    drawPlayerEmote(ctx, av.x / 2, av.y / 2, activeEmoteRef.current, timeMs);
                  }
                }
              } finally {
                ctx.restore();
              }
            };

            const drawPetAndBubble = () => {
              ctx.save();
              try {
                ctx.setTransform(2, 0, 0, 2, 0, 0);
                ctx.imageSmoothingEnabled = false;
                drawWorldPet(
                  ctx,
                  pt.x / 2,
                  pt.y / 2,
                  s.pet,
                  pt.facing,
                  pt.state,
                  timeMs
                );
                if (isPettingNow) {
                  const hProg = 1 - (petHeartUntilRef.current - timeMs) / 2000;
                  drawMiniPixelHeart(ctx, pt.x / 2, pt.y / 2 - 28 - hProg * 18);
                }
                const bubbleText = getActivePetBubbleText(
                  {
                    zone: 'arcade',
                    skyMode: s.skyMode,
                    petName: s.pet.name,
                    musicOn: s.musicOn,
                    pettingActive: isPettingNow,
                  },
                  timeMs
                );
                if (bubbleText) {
                  drawPetSpeechBubble(ctx, pt.x / 2, pt.y / 2, bubbleText, timeMs, isPettingNow);
                }
              } finally {
                ctx.restore();
              }
            };

            renderArcadeHallScene(
              ctx,
              timeMs / 1000,
              s.hoveredId ?? s.nearbyId,
              { x: av.x, y: av.y },
              (layer) => {
                const drawAv = avLayer === layer;
                const drawPt = ptLayer === layer;
                if (drawAv && drawPt) {
                  if (pt.y < av.y) {
                    drawPetAndBubble();
                    drawPlayerAndEmote();
                  } else {
                    drawPlayerAndEmote();
                    drawPetAndBubble();
                  }
                } else if (drawAv) {
                  drawPlayerAndEmote();
                } else if (drawPt) {
                  drawPetAndBubble();
                }
              },
              s.hasTrophyKiosk,
              isPixelcoreReducedMotion()
            );
          }
        } finally {
          shot?.finish();
        }
      }

      scheduleNext();
    };

    const syncLoopPauseState = () => {
      if (!mounted) return;
      if (isLoopPaused()) {
        if (keysRef.current.size > 0) keysRef.current.clear();
        clearGamepadDirs();
        if (pathQueueRef.current.length > 0) pathQueueRef.current = [];
        if (pendingStationRef.current) pendingStationRef.current = null;
        avatarRef.current.moving = false;
        if (raf) {
          window.cancelAnimationFrame(raf);
          raf = 0;
        }
      } else if (!raf) {
        lastTimeMs = performance.now();
        raf = window.requestAnimationFrame(loop);
      }
    };

    document.addEventListener('visibilitychange', syncLoopPauseState);
    window.addEventListener('furrytown:title-screen-changed', syncLoopPauseState);
    const unsubVisibleDialogs = subscribeVisibleDialogs(syncLoopPauseState);
    if (!isLoopPaused()) {
      raf = window.requestAnimationFrame(loop);
    }
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', syncLoopPauseState);
      window.removeEventListener('furrytown:title-screen-changed', syncLoopPauseState);
      unsubVisibleDialogs();
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
      disposeArcadeRoomSceneCache();
    };
  }, []);

  const handleFloorClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (isSceneClickBlocked()) return;
    setEmotePickerOpen(false);
    setPickerStation(null);
    pendingStationRef.current = null;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm || ctm.a === 0 || ctm.d === 0) return;
    let inv: ReturnType<typeof ctm.inverse>;
    try {
      inv = ctm.inverse();
    } catch {
      return;
    }
    const loc = pt.matrixTransform(inv);

    // Check if user clicked on the roaming pet!
    const petPos = petRef.current;
    if (Math.hypot(loc.x - petPos.x, loc.y - (petPos.y - 22)) < 48) {
      soundEngine.playCatMeow();
      const nowMono = monotonicNow();
      petHeartUntilRef.current = nowMono + 2000;
      petFollowUntilRef.current = nowMono + 7000;
      petPauseUntilRef.current = 0;
      petRef.current.state = 'happy';
      return;
    }

    const tx = Math.max(44, Math.min(1236, loc.x));
    const ty = Math.max(278, Math.min(676, loc.y));
    navigateToPoint(tx, ty);
  };

  // Render compact tags: on hover show hovered tag cleanly on top; avoid cluttering two adjacent tags!
  const activeStations = hasTrophyKiosk
    ? [...BASE_ARCADE_STATIONS, ARCADE_TROPHY_KIOSK_STATION]
    : BASE_ARCADE_STATIONS;

  const visibleTags = activeStations.filter((st) => {
    if (showAllTags) return true;
    if (hoveredId) return st.id === hoveredId;
    return st.id === nearbyId;
  }).sort((a, b) => {
    const rank = (s: ArcadeStationDef) =>
      hoveredId === s.id ? 2 : nearbyId === s.id ? 1 : 0;
    return rank(a) - rank(b);
  });

  // Position floating mini-popover cleanly above/beside the picked station in percentage of 1280x720 stage
  const getPickerPopoverStyle = (st: ArcadeStationDef): React.CSSProperties => {
    const centerPct = ((st.x + st.w / 2) / ARCADE_W) * 100;
    const clampedLeft = Math.max(15, Math.min(85, centerPct));
    const anchorTopPct = (st.y / ARCADE_H) * 100;
    const openBelow = anchorTopPct < 36;
    return openBelow
      ? {
          left: `${clampedLeft}%`,
          top: `${Math.min(72, ((st.y + st.h) / ARCADE_H) * 100 + 1.5)}%`,
          transform: 'translateX(-50%)',
        }
      : {
          left: `${clampedLeft}%`,
          bottom: `${Math.min(82, 100 - anchorTopPct + 1.5)}%`,
          transform: 'translateX(-50%)',
        };
  };

  const indoorTabs: readonly [WorldZone, string][] = [
    ['living', '客厅'],
    ['loft', '阁楼'],
    ['sunroom', '展馆'],
    ['arcade', '游艺厅'],
  ];

  return (
    <div
      ref={rootRef}
      data-px-theme="arcade"
      className="relative h-full w-full overflow-hidden bg-[#120c1a]"
    >
      {kioskToast && (
        <div className="pointer-events-none fixed bottom-[max(3.5rem,calc(var(--safe-bottom)+3.25rem))] left-1/2 z-40 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1.5 border-2 border-[#fde047] bg-[#1e1b4b]/95 px-4 py-2 text-xs font-black text-[#fef9c3] shadow-[0_4px_0_#09090b] max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(min-width:768px)_and_(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]">
          <PixelUiIcon name="crown" size={14} />
          <span>{kioskToast}</span>
        </div>
      )}
      {/* Shared 16:9 Stage: panoramic horizontal touch-pan on portrait phones, crisp uncropped 16:9 fit on >= md so all 18 models & labels align 1:1 */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div
          className="world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y md:border-indigo-900/75 md:shadow-[0_0_32px_rgba(0,0,0,0.7)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]"
        >
          <canvas
            ref={canvasRef}
            data-webgl2-scene="cozy_indoor"
            width={ARCADE_W}
            height={ARCADE_H}
            onContextMenu={(e) => e.preventDefault()}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 1280x720 SVG Hitbox & Crisp Tooltip Layer (preserveAspectRatio="none" keeps 1:1 lock with canvas at every window aspect!) */}
          <svg
            viewBox="0 0 1280 720"
            preserveAspectRatio="none"
            onContextMenu={(e) => e.preventDefault()}
            className="absolute inset-0 h-full w-full"
          >
            {/* Walkable floor click target */}
            <rect
              x="0"
              y="260"
              width="1280"
              height="460"
              fill="transparent"
              onClick={handleFloorClick}
              className="cursor-pointer"
            />

            {/* Miniature Game Station Hitboxes (+ Built Champion Trophy Kiosk) */}
            {activeStations.map((st) => (
              <rect
                key={st.id}
                x={st.x}
                y={st.y}
                width={st.w}
                height={st.h}
                rx="8"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(st.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === st.id ? null : prev))}
                onClick={(e) => {
                  e.stopPropagation();
                  handleStationClick(st);
                }}
              />
            ))}

            {/* Crisp Compact Floating Nameplates & Hover/Proximity Badges (1280x610 legible, zero HUD overlap!) */}
            {visibleTags.map((st) => {
              const rawCx = Math.round(st.x + st.w / 2);
              if (
                visWorldX.clipped &&
                (rawCx < visWorldX.min + 8 || rawCx > visWorldX.max - 8)
              ) {
                return null;
              }
              const isNear = nearbyId === st.id;
              const isHovered = hoveredId === st.id;
              const isFeatured = featuredStationId === st.id;
              const isFocused = isHovered || (!hoveredId && isNear);
              // Compact mode when showing all 18 tags; crisp high-legibility detail pill when focused
              const useDetail = isFocused && !showAllTags;
              const glyph = getStationGlyph(st, isFeatured);
              const resolvedLabel =
                st.id === 'hub_kiosk' ? `全部${arcadeCatalogCount}款总目录机` : st.label;
              const resolvedShortLabel =
                st.id === 'hub_kiosk' ? `${arcadeCatalogCount}款总目录` : st.shortLabel;
              const resolvedSubLabel =
                st.id === 'hub_kiosk'
                  ? `一键浏览${EDITION.isPureGame ? '全镇' : '全站'}${arcadeCatalogCount}款完整游戏`
                  : st.subLabel;
              const titleText = useDetail
                ? `${glyph} ${resolvedLabel}`
                : `${glyph} ${resolvedShortLabel}`;
              const baseHint = isNear
                ? '按 [E] / 点击游玩'
                : st.pickerOptions
                  ? `点击挑 ${st.pickerOptions.length} 款`
                  : resolvedSubLabel;
              const hintText = isFeatured ? `今日精选 · ${baseHint}` : baseHint;

              const titleFs = useDetail ? 12.2 : 10;
              const hintFs = 9.8;
              const boxW = Math.round(
                Math.min(
                  useDetail ? 244 : 120,
                  Math.max(
                    measureCompactTagWidth(titleText, titleFs),
                    useDetail ? measureCompactTagWidth(hintText, hintFs) : 0
                  )
                )
              );
              const boxH = useDetail ? 38 : 22;
              const edgePad = 44;
              const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 8 : boxW / 2 + edgePad;
              const cxMax = visWorldX.clipped
                ? visWorldX.max - boxW / 2 - 8
                : ARCADE_W - boxW / 2 - edgePad;
              const cx = Math.round(
                cxMin <= cxMax
                  ? Math.max(cxMin, Math.min(cxMax, rawCx))
                  : (visWorldX.min + visWorldX.max) / 2
              );

              // Anchor tightly centered to each model; stagger alternating back-wall pills using canonical left-to-right order
              let ty: number;
              let pointerBelow = true;
              if (st.tier === 'back') {
                const canonicalIdx = BACK_WALL_INDEX_MAP.get(st.id) ?? 0;
                const stagger = showAllTags && !isHovered ? (canonicalIdx % 2 === 0 ? 0 : 24) : 0;
                ty = Math.round(st.y + st.h - 1 + stagger);
                pointerBelow = false;
              } else {
                // Mid islands & lower scholar desks: sit neatly right above the top edge
                ty = Math.round(st.y - boxH - 6);
                pointerBelow = true;
              }
              // Keep clear of Top HUD bar (y < 58) and Bottom HUD bar (y > 676 - boxH) at 1280x610
              ty = Math.round(Math.max(58, Math.min(ARCADE_H - boxH - 44, ty)));
              const boxX = Math.round(cx - boxW / 2);
              const strokeCol = isFocused
                ? isFeatured
                  ? '#fde047'
                  : st.accent
                : isFeatured
                  ? '#f59e0b'
                  : '#6366f1';

              return (
                <g
                  key={`tag-${st.id}`}
                  className={showAllTags && !isFocused ? 'pointer-events-none' : 'cursor-pointer'}
                  onMouseEnter={() => setHoveredId(st.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === st.id ? null : prev))}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStationClick(st, true);
                  }}
                >
                  {/* Crisp pixel drop shadow */}
                  <rect
                    x={boxX + 2}
                    y={ty + 2}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill="#070412"
                    opacity="0.65"
                  />
                  {/* Compact neon-trimmed dark arcade pill */}
                  <rect
                    x={boxX}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="3"
                    fill="#120c28"
                    fillOpacity={isFocused ? '0.98' : '0.93'}
                    stroke={strokeCol}
                    strokeWidth={isFocused ? '2' : '1.25'}
                    shapeRendering="crispEdges"
                  />
                  {/* Pointer chevron toward model */}
                  {(() => {
                    const ptrX = Math.round(
                      Math.max(boxX + 10, Math.min(boxX + boxW - 10, rawCx))
                    );
                    return pointerBelow ? (
                      <polygon
                        points={`${ptrX - 5},${ty + boxH} ${ptrX + 5},${ty + boxH} ${ptrX},${ty + boxH + 5}`}
                        fill={strokeCol}
                      />
                    ) : (
                      <polygon
                        points={`${ptrX - 5},${ty} ${ptrX + 5},${ty} ${ptrX},${ty - 5}`}
                        fill={strokeCol}
                      />
                    );
                  })()}
                  <text
                    x={cx}
                    y={ty + (useDetail ? 16 : 15)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill={isFeatured ? '#fde047' : '#fef9c3'}
                    style={{ userSelect: 'none' }}
                  >
                    {titleText}
                  </text>
                  {useDetail && (
                    <text
                      x={cx}
                      y={ty + 31}
                      textAnchor="middle"
                      fontSize={hintFs}
                      fontWeight="700"
                      fill={isNear ? '#67e8f9' : isFeatured ? '#fde68a' : '#e2e8f0'}
                      style={{ userSelect: 'none' }}
                    >
                      {hintText}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Crisp Floating Mini-Popover for Twin Cabinets & Multi-Game Tables (Desktop/Tablet tall viewports) */}
          {pickerStation && pickerStation.pickerOptions && (
            <div
              role="dialog"
              aria-modal="false"
              aria-label={pickerStation.label}
              data-arcade-inline-dialog="picker"
              data-no-fullscreen="true"
              style={getPickerPopoverStyle(pickerStation)}
              className="px-modal absolute z-30 hidden w-[276px] max-w-[90%] md:flex [@media(max-height:520px)]:hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-modal-head flex-nowrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name={getArcadeStationIcon(pickerStation.id)} size={14} />
                    <span className="truncate">{pickerStation.label}</span>
                  </div>
                  <div className="text-[10px] font-bold opacity-80">
                    点击或按数字键 1–{pickerStation.pickerOptions.length} 立即开玩
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setPickerStation(null);
                  }}
                  className="px-close"
                  aria-label="关闭游戏选择浮窗"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid max-h-[240px] grid-cols-1 gap-1.5 overflow-y-auto p-2.5">
                {pickerStation.pickerOptions.map((opt, idx) => (
                  <button
                    key={opt.gameId}
                    type="button"
                    onClick={() => {
                      soundEngine.playDoorOpen();
                      setPickerStation(null);
                      onLaunchArcadeGame(opt.gameId);
                    }}
                    className="px-card group flex cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-left transition hover:brightness-115"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-[var(--px-card-border)] bg-black/35">
                        <PixelUiIcon name={getPickerOptionIcon(opt.gameId)} size={18} />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black text-[var(--px-fg)]">
                          <span className="mr-1 font-mono text-[10px] tabular-nums opacity-65">[{idx + 1}]</span>
                          {opt.title}
                        </div>
                        <div className="truncate text-[10px] font-semibold text-[var(--px-muted)]">
                          {opt.tag}
                        </div>
                      </div>
                    </div>
                    <span className="px-plate inline-flex shrink-0 items-center gap-1 text-[10px]">
                      <span>开玩</span>
                      <PixelUiIcon name="play" size={10} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ========== PORTRAIT-MOBILE EDGE PAN CHEVRONS ========== */}
      {!pickerStation && !moreMenuOpen && !emotePickerOpen && canPan.left && (
        <button
          type="button"
          onClick={(e) => {
            if (e.detail > 0) e.currentTarget.blur();
            soundEngine.playClick();
            panBy(-1);
          }}
          aria-label="向左滑动查看游艺厅"
          className="px-btn fixed top-1/2 left-[max(0.35rem,var(--safe-left))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ‹
        </button>
      )}
      {!pickerStation && !moreMenuOpen && !emotePickerOpen && canPan.right && (
        <button
          type="button"
          onClick={(e) => {
            if (e.detail > 0) e.currentTarget.blur();
            soundEngine.playClick();
            panBy(1);
          }}
          aria-label="向右滑动查看游艺厅"
          className="px-btn fixed top-1/2 right-[max(0.35rem,var(--safe-right))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
        >
          ›
        </button>
      )}

      {/* Centered Touch-Friendly Picker Sheet for Portrait Phones (390x844) & Short Landscape (844x390) — Zero Off-Screen Clipping! */}
      {pickerStation &&
        pickerStation.pickerOptions &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={pickerStation.label}
            data-px-theme="arcade"
            data-arcade-inline-dialog="picker"
            className="safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/60 md:hidden [@media(max-height:520px)]:flex"
            onMouseDown={(e) => {
              pickerBackdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
            }}
            onClick={(e) => {
              const shouldClose = pickerBackdropDownRef.current && e.target === e.currentTarget;
              pickerBackdropDownRef.current = false;
              if (shouldClose) {
                soundEngine.playClick();
                setPickerStation(null);
              }
            }}
          >
            <div
              data-no-fullscreen="true"
              className="px-modal max-h-[calc(100dvh-24px)] w-full max-w-sm [@media(max-height:520px)]:max-w-md"
              onMouseDown={(e) => {
                pickerBackdropDownRef.current = false;
                e.stopPropagation();
              }}
            >
              <div className="px-modal-head shrink-0 flex-nowrap">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name={getArcadeStationIcon(pickerStation.id)} size={14} />
                  <span className="truncate">{pickerStation.label}</span>
                </div>
                <div className="text-[10px] font-bold opacity-80">
                  点击任意游戏 · 立即开玩
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setPickerStation(null);
                }}
                className="px-close"
                aria-label="关闭游戏选择浮窗"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-1.5 overflow-y-auto p-3 [@media(max-height:520px)]:grid-cols-2">
              {pickerStation.pickerOptions.map((opt) => (
                <button
                  key={opt.gameId}
                  type="button"
                  onClick={() => {
                    soundEngine.playDoorOpen();
                    setPickerStation(null);
                    onLaunchArcadeGame(opt.gameId);
                  }}
                  className="px-card group flex min-h-[46px] cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-left transition hover:brightness-115 active:scale-[0.99]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-[var(--px-card-border)] bg-black/35">
                      <PixelUiIcon name={getPickerOptionIcon(opt.gameId)} size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black text-[var(--px-fg)]">
                        {opt.title}
                      </div>
                      <div className="truncate text-[10px] font-semibold text-[var(--px-muted)]">
                        {opt.tag}
                      </div>
                    </div>
                  </div>
                    <span className="px-plate inline-flex shrink-0 items-center gap-1 text-[10px]">
                      <span>开玩</span>
                      <PixelUiIcon name="play" size={10} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ========== SLIM SINGLE-ROW TOP HUD (MOBILE & DESKTOP) ========== */}
      <div className="pointer-events-none fixed top-[max(0.5rem,var(--safe-top))] right-[max(0.5rem,var(--safe-right))] left-[max(0.5rem,var(--safe-left))] z-20 flex items-center justify-between gap-1 sm:gap-2 md:top-[max(0.75rem,var(--safe-top))] md:right-[max(0.75rem,var(--safe-right))] md:left-[max(0.75rem,var(--safe-left))] [@media(max-height:460px)]:top-[max(0.375rem,var(--safe-top))]">
        <div className="px-hud-bar pointer-events-auto min-w-0 gap-1 px-1.5 sm:gap-2 sm:px-3">
          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playClick();
              onOpenMap();
            }}
            title="世界地图"
            className="px-btn max-sm:gap-1 max-sm:px-1.5 max-sm:text-[10px]"
          >
            <MapIcon className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span>地图</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playDoorOpen();
              onChangeZone('loft');
            }}
            title="返回二楼阁楼"
            className="px-btn max-sm:gap-1 max-sm:px-1.5 max-sm:text-[10px]"
          >
            <Home className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span>回阁楼</span>
          </button>

          <span
            title={`当前位置 · 称号：${equippedTitleLabel || '绒谷初访者'}`}
            className="px-plate min-w-0 inline-flex items-center gap-1 max-sm:gap-0.5 max-sm:px-1.5 max-sm:text-[10px] border-[#22d3ee]/65 bg-[#0f0721]/95 text-[#67e8f9]"
          >
            <PixelUiIcon name="arcade" size={12} />
            <span className="truncate font-black text-[#f5ebff]">游艺厅</span>
            <span className="shrink-0 text-[#a855f7]">·</span>
            <PixelUiIcon name="honey" size={12} />
            <span className="shrink-0 font-mono font-black text-[#fef08a] tabular-nums">{coins}</span>
          </span>
        </div>

        <div className="px-hud-bar pointer-events-auto shrink-0 gap-1 px-1.5 sm:gap-2 sm:px-3">
          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playClick();
              setShowAllTags((v) => !v);
            }}
            data-active={showAllTags ? 'true' : undefined}
            aria-pressed={showAllTags}
            title={showAllTags ? '隐藏机台标签' : '显示全部机台标签'}
            aria-label={showAllTags ? '隐藏机台标签' : '显示全部机台标签'}
            className="px-btn px-btn-icon hidden sm:inline-flex"
          >
            <Compass className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            data-bgm-mute-toggle={!onOpenJukebox ? 'true' : undefined}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              if (onOpenJukebox) {
                worldBgmEngine.unlock();
                soundEngine.playClick();
                onOpenJukebox();
              } else if (!bgmStatus.muted && bgmStatus.paused) {
                worldBgmEngine.unlock();
                worldBgmEngine.resume();
              } else {
                const nextMuted = worldBgmEngine.toggleMute();
                if (!nextMuted) {
                  worldBgmEngine.unlock();
                  if (worldBgmEngine.isPaused()) {
                    worldBgmEngine.resume();
                  }
                }
              }
            }}
            data-active={musicOn ? 'true' : undefined}
            aria-pressed={musicOn}
            title={`黑胶点唱机：${bgmStatus.title}`}
            aria-label="切换背景音乐或点唱机"
            className="px-btn px-btn-icon"
          >
            {musicOn ? <Music className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 opacity-75" />}
          </button>

          <button
            type="button"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playClick();
              setMoreMenuOpen((v) => !v);
            }}
            data-active={moreMenuOpen ? 'true' : undefined}
            aria-expanded={moreMenuOpen}
            title={moreMenuOpen ? '收起菜单' : '更多功能'}
            aria-label={moreMenuOpen ? '收起菜单' : '更多功能'}
            className="px-btn px-btn-icon"
          >
            {moreMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* ========== UNIFIED "更多" DRAWER (Mobile Bottom Sheet + Desktop Popover) ========== */}
      {moreMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-px-theme="arcade"
            role="dialog"
            aria-modal="true"
            aria-label="像素游艺厅 · 快捷工具"
            data-arcade-inline-dialog="more-menu"
            className="safe-modal-pad fixed inset-0 z-[70] flex items-end justify-center bg-black/60 md:items-start md:justify-end md:bg-black/30 md:pt-[max(4rem,calc(var(--safe-top)+3.25rem))] md:pr-[max(1rem,var(--safe-right))] [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center"
            onMouseDown={(e) => {
              moreMenuBackdropDownRef.current = e.button === 0 && e.target === e.currentTarget;
            }}
            onClick={(e) => {
              const shouldClose = moreMenuBackdropDownRef.current && e.target === e.currentTarget;
              moreMenuBackdropDownRef.current = false;
              if (shouldClose) {
                setMoreMenuOpen(false);
              }
            }}
          >
            <div
              data-no-fullscreen="true"
              className="px-modal safe-pb max-h-[calc(100dvh-16px)] w-full max-w-sm [@media(max-height:520px)]:max-w-lg"
              onMouseDown={(e) => {
                moreMenuBackdropDownRef.current = false;
                e.stopPropagation();
              }}
            >
              <div className="px-modal-head shrink-0 flex-nowrap">
              <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                <PixelUiIcon name="arcade" size={15} />
                <span className="truncate">像素游艺厅 · 快捷工具</span>
              </div>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                aria-label="关闭"
                className="px-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-3 gap-2 overflow-y-auto p-3 [@media(max-height:520px)]:grid-cols-4 [@media(max-height:520px)]:gap-1.5 [@media(max-height:520px)]:p-2">
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  onOpenArcade();
                }}
                className="px-btn flex min-h-[54px] flex-col gap-0.5 px-2 py-2"
              >
                <PixelUiIcon name="gamepad" size={16} />
                <span>{arcadeCatalogCount}款目录</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playClick();
                  setShowAllTags((v) => !v);
                }}
                className="px-btn flex min-h-[54px] flex-col gap-0.5 px-2 py-2"
              >
                <PixelUiIcon name="compass" size={16} />
                <span>{showAllTags ? '隐藏标签' : '全部标签'}</span>
              </button>
              {onOpenStudio && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenStudio('character');
                  }}
                  className="px-btn flex min-h-[54px] flex-col gap-0.5 px-2 py-2"
                >
                  <PixelUiIcon name="sparkle" size={16} />
                  <span>角色换装</span>
                </button>
              )}
              {onOpenPetCare && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playCatMeow();
                    onOpenPetCare();
                  }}
                  className="px-btn flex min-h-[54px] flex-col gap-0.5 px-2 py-2"
                >
                  <PixelUiIcon name="paw" size={16} />
                  <span>萌宠互动</span>
                </button>
              )}
              {onOpenTrophyHall && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenTrophyHall();
                  }}
                  className="px-btn flex min-h-[54px] flex-col gap-0.5 px-2 py-2"
                >
                  <PixelUiIcon name="trophy" size={16} />
                  <span>成就殿堂</span>
                </button>
              )}
              {onTakePhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playSecretUnlock();
                    photo.request(canvasRef.current, '像素游艺厅', onTakePhoto);
                  }}
                  className="px-btn flex min-h-[54px] flex-col gap-0.5 px-2 py-2"
                >
                  <PixelUiIcon name="camera" size={16} />
                  <span>拍立得</span>
                </button>
              )}
              <button
                type="button"
                data-bgm-mute-toggle={!onOpenJukebox ? 'true' : undefined}
                onClick={() => {
                  setMoreMenuOpen(false);
                  if (onOpenJukebox) {
                    worldBgmEngine.unlock();
                    soundEngine.playClick();
                    onOpenJukebox();
                  } else if (!bgmStatus.muted && bgmStatus.paused) {
                    worldBgmEngine.unlock();
                    worldBgmEngine.resume();
                  } else {
                    const nextMuted = worldBgmEngine.toggleMute();
                    if (!nextMuted) {
                      worldBgmEngine.unlock();
                      if (worldBgmEngine.isPaused()) {
                        worldBgmEngine.resume();
                      }
                    }
                  }
                }}
                className="px-btn flex min-h-[54px] flex-col gap-0.5 px-2 py-2"
              >
                <PixelUiIcon name="music" size={16} />
                <span>点唱机</span>
              </button>
              {onOpenGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    soundEngine.playClick();
                    onOpenGuide();
                  }}
                  className="px-btn flex min-h-[54px] flex-col gap-0.5 px-2 py-2"
                >
                  <PixelUiIcon name="books" size={16} />
                  <span>漫游指南</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  soundEngine.playDoorOpen();
                  onChangeZone('yard');
                }}
                className="px-btn flex min-h-[54px] flex-col gap-0.5 px-2 py-2"
              >
                <PixelUiIcon name="door" size={16} />
                <span>去庭院</span>
              </button>
            </div>
            </div>
          </div>,
          document.body
        )}

      {/* Desktop Bottom-Left Control Hint (cleared past bottom-left 系统设置 button) */}
      <div className="px-plate pointer-events-none fixed bottom-[max(0.35rem,var(--safe-bottom))] left-[max(8.25rem,calc(var(--safe-left)+7.75rem))] z-20 hidden items-center gap-1.5 border-[#22d3ee]/70 bg-[#140b29]/95 px-2 py-1 text-[10px] font-bold text-[#67e8f9] shadow-[0_3px_0_#0a0518] xl:inline-flex">
        WASD / 点击散步 · [E] 互动 · [1-{PLAYER_EMOTES.length}] 表情 · [Ctrl+K] 传送
      </div>

      {/* Desktop Bottom-Right Compact Emotes + 4-Room Switcher (ultra-compact at bottom-1 right-2 so bottom study desks stay 100% unobstructed) */}
      <div
        className={`fixed right-[max(0.5rem,var(--safe-right))] bottom-[max(0.25rem,var(--safe-bottom))] hidden items-center gap-1 md:flex ${emotePickerOpen ? 'z-30' : 'z-20'}`}
      >
        <div className="px-hud-bar relative shrink-0 !p-0.5">
          {emotePickerOpen && (
            <div
              role="dialog"
              aria-modal="false"
              aria-label="角色表情"
              data-arcade-inline-dialog="emote"
              data-no-fullscreen="true"
              className="px-modal absolute right-0 bottom-full mb-2 max-h-[calc(100dvh-112px)] w-44 overflow-y-auto [@media(max-height:460px)]:w-72"
            >
              <div className="px-modal-head flex-nowrap py-1.5 text-[10px]">
                <span className="inline-flex min-w-0 items-center gap-1 font-black">
                  <PixelUiIcon name="sparkle" size={11} />
                  <span className="truncate">角色表情</span>
                </span>
                <span className="shrink-0 font-mono tabular-nums opacity-75">1-{PLAYER_EMOTES.length}</span>
              </div>
              <div className="flex flex-col gap-1 p-1.5 [@media(max-height:460px)]:grid [@media(max-height:460px)]:grid-cols-2">
                {PLAYER_EMOTES.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur();
                      triggerPlayerEmote(em.id);
                    }}
                    className="px-btn w-full justify-between px-2 py-1"
                  >
                    <span className="flex items-center gap-1.5">
                      <PixelUiIcon name={getPlayerEmoteIconName(em.id)} size={13} />
                      <span>{em.label}</span>
                    </span>
                    <span className="font-mono text-[10px] tabular-nums opacity-80">
                      {em.key}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            data-arcade-emote-toggle="true"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              soundEngine.playClick();
              setEmotePickerOpen((v) => !v);
            }}
            data-active={emotePickerOpen ? 'true' : undefined}
            aria-label="角色像素表情动作"
            aria-expanded={emotePickerOpen}
            title={`角色像素表情动作（快捷键 1–${PLAYER_EMOTES.length}）`}
            className="px-btn px-btn-icon [@media(pointer:fine)]:!min-h-[24px] [@media(pointer:fine)]:!min-w-[24px]"
          >
            <PixelUiIcon name="emote" size={13} />
          </button>
        </div>

        <div className="px-hud-bar !gap-1 !p-0.5">
          {indoorTabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                if (id === 'arcade') return;
                soundEngine.playDoorOpen();
                onChangeZone(id);
              }}
              className={`[@media(pointer:fine)]:!min-h-[24px] !px-2 !py-0.5 text-[10.5px] ${id === 'arcade' ? 'px-btn px-btn-accent' : 'px-btn'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Bottom 4-Room Switcher + Emote Picker (< 768px — docked at bottom matching PixelRoomInterior so zero collision with MainStoryTrackerHud) */}
      <div
        className={`fixed right-[max(0.625rem,var(--safe-right))] bottom-[max(0.5rem,var(--safe-bottom))] left-[max(0.625rem,var(--safe-left))] flex justify-center md:hidden ${emotePickerOpen ? 'z-30' : 'z-20'}`}
      >
        <div className="px-hud-bar relative inline-flex w-full max-w-md items-center justify-between !gap-1 !p-1">
          <div className="relative shrink-0">
            {emotePickerOpen && (
              <div
                role="dialog"
                aria-modal="false"
                aria-label="角色表情"
                data-arcade-inline-dialog="emote"
                data-no-fullscreen="true"
                className="px-modal absolute bottom-full left-0 mb-2 max-h-[calc(100dvh-112px)] w-44 overflow-y-auto [@media(max-height:460px)]:w-72"
              >
                <div className="px-modal-head flex-nowrap py-1.5 text-[10px]">
                  <span className="inline-flex min-w-0 items-center gap-1 font-black">
                    <PixelUiIcon name="sparkle" size={11} />
                    <span className="truncate">角色表情</span>
                  </span>
                  <span className="shrink-0 font-mono tabular-nums opacity-75">1-{PLAYER_EMOTES.length}</span>
                </div>
                <div className="flex flex-col gap-1 p-1.5 [@media(max-height:460px)]:grid [@media(max-height:460px)]:grid-cols-2">
                  {PLAYER_EMOTES.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        triggerPlayerEmote(em.id);
                      }}
                      className="px-btn w-full justify-between px-2 py-1 max-md:!min-h-9"
                    >
                      <span className="flex items-center gap-1.5">
                        <PixelUiIcon name={getPlayerEmoteIconName(em.id)} size={13} />
                        <span>{em.label}</span>
                      </span>
                      <span className="font-mono text-[10px] tabular-nums opacity-80">
                        {em.key}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button
              type="button"
              data-arcade-emote-toggle="true"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                soundEngine.playClick();
                setEmotePickerOpen((v) => !v);
              }}
              data-active={emotePickerOpen ? 'true' : undefined}
              title={`角色像素表情动作（快捷键 1–${PLAYER_EMOTES.length}）`}
              aria-label="角色像素表情动作"
              aria-expanded={emotePickerOpen}
              className="px-btn px-btn-icon [@media(pointer:fine)]:!min-h-[24px] [@media(pointer:fine)]:!min-w-[24px]"
            >
              <PixelUiIcon name="emote" size={14} />
            </button>
          </div>
          {indoorTabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                if (id === 'arcade') return;
                soundEngine.playDoorOpen();
                onChangeZone(id);
              }}
              className={`flex-1 [@media(pointer:fine)]:!min-h-[24px] !px-2 !py-0.5 text-[10.5px] ${id === 'arcade' ? 'px-btn px-btn-accent' : 'px-btn'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
