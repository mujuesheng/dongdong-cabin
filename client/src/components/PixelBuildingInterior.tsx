import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { PixelUiIcon } from './PixelUiIcons';
import type { CharacterConfig, PetConfig } from '../lib/character';
import type { SkyMode } from './PixelCabinExterior';
import {
  computeWalkPath,
  findNearestWalkable,
  hasLineOfSight,
  isPositionWalkable,
  moveWithCollision,
  type WalkPoint,
} from '../lib/collision';
import { createCompanionFollowMemory, stepCompanionPetFollow } from '../lib/companionFollow';
import {
  BUILDING_INTERIOR_COLLISIONS,
  BUILDING_INTERIOR_HOTSPOTS,
  BUILDING_INTERIOR_META,
  BUILDING_INTERIOR_NPCS,
  INTERIOR_H,
  INTERIOR_W,
  claimInteriorNpcDailyGift,
  disposeBuildingInteriorCaches,
  getInteriorPlayerCloneNpcId,
  renderBuildingInteriorScene,
  type BuildingInteriorId,
  type InteriorHotspotDef,
  type InteriorNpcDef,
  type InteriorSpecialTriggerId,
} from '../lib/buildingInteriorScenes';
import {
  claimDailyActivityReward,
  getTownHoneyCoins,
  tryAddTownHoneyCoins,
  type DailyCozyActivityId,
} from '../lib/townEconomy';
import {
  TAVERN_COMMISSIONS,
  bumpLivingWorldMood,
  getLivingWorldSnapshot,
  type LivingWorldSnapshot,
  type TavernDynamicPatron,
} from '../lib/livingNpcSchedule';
import { GachaponModal } from './GachaponModal';
import { FriendGiftBar } from './FriendGiftBar';
import { FriendCameoDialogCard } from './FriendCameoDialogCard';
import {
  triggerFriendCameo,
  type TriggerCameoResult,
} from '../lib/friendCameoEvents';
import {
  PixelPortrait,
  PixelTypewriterText,
  stripLeadingEmoji,
  type PortraitExpression,
} from './PixelPortrait';
import {
  PLAYER_EMOTES,
  getPlayerEmoteIconName,
  PLAYER_EMOTE_DURATION_MS,
  type ActivePlayerEmote,
  type PlayerEmoteId,
} from '../lib/playerEmotes';
import {
  WorldInteractionVfxManager,
  type WorldPlayerActionState,
} from '../lib/worldInteractions';
import { KoiParticleOverlay, type KoiOverlayHandle } from './KoiParticleOverlay';
import { isPixelcoreReducedMotion } from '../lib/pixelcoreLighting2D';
import {
  BARD_BGM_EVENT,
  RfMagicShopModal,
  getMagicShopBardStatus,
  setMagicShopBardMuted,
  startMagicShopBardBgm,
  stopMagicShopBardBgm,
} from './RfMagicShopModal';
import { soundEngine } from '../lib/sound';
import { worldBgmEngine, type WorldBgmStatus } from '../lib/worldBgm';
import { subscribeGamepadFrame } from '../lib/gamepadEngine';
import {
  getCachedVisibleDialogs,
  getFreshVisibleDialogs,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { getActiveStoryCutscene } from '../lib/storyArcs/worldOverlayHelper';
import { EDITION } from '../lib/editionConfig';
import { getActiveSlotId } from '../lib/saveSlotManager';

export interface PixelBuildingInteriorProps {
  buildingId: BuildingInteriorId;
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  onExit: () => void;
  onOpenMap?: () => void;
  onTriggerSpecial?: (specialId: InteriorSpecialTriggerId) => void;
}

interface ActiveNpcDialogState {
  npc: InteriorNpcDef;
  text: string;
  dailyGiftEarned: number;
  lineIdx: number;
  expression?: PortraitExpression;
}

function measureCompactTagWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += /[\u0020-\u007e]/.test(ch) ? fontSize * 0.56 : fontSize * 1.04;
  }
  return Math.max(38, Math.ceil(units + 10));
}

function blurOnMouseClick(e: React.MouseEvent<HTMLButtonElement>): void {
  if (e.detail > 0) {
    e.currentTarget.blur();
  }
}

function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const INTERIOR_INTERACT_RADIUS = 68;
const TAVERN_COMM_STORAGE_KEY = 'dongdong_tavern_comm_v1';
const LEGACY_TAVERN_COMM_DATE_PREFIX = 'dongdong_tavern_comm_';
const LEGACY_TAVERN_COMM_DATE_RE = /^dongdong_tavern_comm_\d{4}-\d{2}-\d{2}$/;

const sessionClaimedCommissions = new Set<string>();
const onSaveSlotChangedClearCommissions = () => {
  sessionClaimedCommissions.clear();
};
if (typeof window !== 'undefined') {
  window.addEventListener('furrytown:save-slot-changed', onSaveSlotChangedClearCommissions);
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChangedClearCommissions);
    });
  }
}

function cleanupLegacyTavernCommKeys(preserveDateKey?: string): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (
        key &&
        key !== TAVERN_COMM_STORAGE_KEY &&
        LEGACY_TAVERN_COMM_DATE_RE.test(key) &&
        (!preserveDateKey || key !== `${LEGACY_TAVERN_COMM_DATE_PREFIX}${preserveDateKey}`)
      ) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage cleanup errors
  }
}

function readClaimedCommissionsForDay(todayKey: string): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  try {
    const raw = localStorage.getItem(TAVERN_COMM_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rec = parsed as { date?: unknown; claimed?: unknown };
        if (
          rec.date === todayKey &&
          rec.claimed &&
          typeof rec.claimed === 'object' &&
          !Array.isArray(rec.claimed)
        ) {
          for (const [k, v] of Object.entries(rec.claimed as Record<string, unknown>)) {
            if (v === true) result[k] = true;
          }
        }
      }
    }

    // Migrate today's legacy date-suffixed key if present
    const legacyTodayKey = `${LEGACY_TAVERN_COMM_DATE_PREFIX}${todayKey}`;
    const legacyRaw = localStorage.getItem(legacyTodayKey);
    if (legacyRaw) {
      try {
        const parsedLegacy: unknown = JSON.parse(legacyRaw);
        if (parsedLegacy && typeof parsedLegacy === 'object' && !Array.isArray(parsedLegacy)) {
          for (const [k, v] of Object.entries(parsedLegacy as Record<string, unknown>)) {
            if (v === true) result[k] = true;
          }
        }
      } catch {
        // ignore malformed legacy value
      }
      try {
        if (Object.keys(result).length > 0) {
          localStorage.setItem(
            TAVERN_COMM_STORAGE_KEY,
            JSON.stringify({ date: todayKey, claimed: result })
          );
        }
        localStorage.removeItem(legacyTodayKey);
      } catch {
        // Keep legacy key until write succeeds
      }
    }

    cleanupLegacyTavernCommKeys(todayKey);
  } catch {
    // ignore storage read failure
  }
  const prefix = `${getActiveSlotId()}:${todayKey}:`;
  for (const key of sessionClaimedCommissions) {
    if (key.startsWith(prefix)) {
      result[key.slice(prefix.length)] = true;
    }
  }
  return result;
}

const TAVERN_PLAYER_CLONE_PATRON_ID: Readonly<Partial<Record<CharacterConfig['species'], string>>> = {
  dongdong: 'npc_dongdong',
  cuicuisha: 'npc_cuicuisha',
  mingsu: 'npc_mingsu',
  lingxun: 'npc_lingxun',
  xiaoyu: 'npc_xiaoyu',
  ramian: 'patron_ramian',
  rf_cui: 'patron_rf_cui',
};

export function PixelBuildingInterior({
  buildingId,
  character,
  pet,
  skyMode,
  onExit,
  onOpenMap,
  onTriggerSpecial,
}: PixelBuildingInteriorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const needsInteriorCameraSnapRef = useRef<boolean>(true);
  const wasScrollableRef = useRef(false);
  const [canPan, setCanPan] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const [visWorldX, setVisWorldX] = useState<{ min: number; max: number; clipped: boolean }>({
    min: 0,
    max: INTERIOR_W,
    clipped: false,
  });
  const koiRef = useRef<KoiOverlayHandle | null>(null);

  const meta = BUILDING_INTERIOR_META[buildingId];
  const baseHotspots = BUILDING_INTERIOR_HOTSPOTS[buildingId];
  const collisionMap = BUILDING_INTERIOR_COLLISIONS[buildingId];
  const staticNpcs = BUILDING_INTERIOR_NPCS[buildingId];

  // Living autonomous patron state for Windwhisper Tavern (drifts organically every 55s + on skyMode change!)
  const [livingSnapshot, setLivingSnapshot] = useState<LivingWorldSnapshot>(() =>
    getLivingWorldSnapshot(skyMode)
  );
  const [tavernBoardOpen, setTavernBoardOpen] = useState(false);
  const [tavernGachaOpen, setTavernGachaOpen] = useState(false);
  const [claimedCommissions, setClaimedCommissions] = useState<Record<string, boolean>>(() =>
    readClaimedCommissionsForDay(getLocalDateKey())
  );
  const claimingCommissionIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    claimingCommissionIdsRef.current.clear();
    setClaimedCommissions(readClaimedCommissionsForDay(getLocalDateKey()));
  }, [buildingId, tavernBoardOpen]);

  const playerClonePatronId = TAVERN_PLAYER_CLONE_PATRON_ID[character.species];
  const playerCloneStaticNpcId = getInteriorPlayerCloneNpcId(character.species);
  const effectiveAbsentInteriorNpcs = useMemo<ReadonlySet<string>>(() => {
    if (!playerCloneStaticNpcId) return livingSnapshot.absentInteriorNpcs;
    const merged = new Set(livingSnapshot.absentInteriorNpcs);
    merged.add(playerCloneStaticNpcId);
    return merged;
  }, [livingSnapshot.absentInteriorNpcs, playerCloneStaticNpcId]);

  const tavernPatrons: readonly TavernDynamicPatron[] =
    buildingId === 'tavern_interior'
      ? livingSnapshot.tavernPatrons.filter(
          (p) => p.id !== playerClonePatronId && p.id !== playerCloneStaticNpcId
        )
      : buildingId === 'ramen_interior'
        ? livingSnapshot.ramenPatrons.filter(
            (p) => p.id !== playerClonePatronId && p.id !== playerCloneStaticNpcId
          )
        : [];

  const filteredBaseHotspots = baseHotspots.filter(
    (sp) => sp.kind !== 'npc' || !sp.npcId || !effectiveAbsentInteriorNpcs.has(sp.npcId)
  );

  const hotspots: readonly InteriorHotspotDef[] =
    buildingId === 'tavern_interior' || buildingId === 'ramen_interior'
      ? [
          ...filteredBaseHotspots,
          ...tavernPatrons.map((p): InteriorHotspotDef => {
            const rawWalkX = Math.max(46, Math.min(594, p.x + (p.facing === 'right' ? 24 : -24)));
            const rawWalkY = Math.max(248, Math.min(324, p.y + 16));
            const safeWalk = findNearestWalkable(rawWalkX, rawWalkY, collisionMap, 64) ?? {
              x: rawWalkX,
              y: rawWalkY,
            };
            return {
              id: p.id,
              emoji: '◆',
              label: `${p.name}（${p.activityLabel}）`,
              shortLabel: p.shortName,
              subLabel: p.activityLabel,
              x: Math.round(p.x - 18),
              y: Math.round(p.y - 44),
              w: 36,
              h: 50,
              tagX: p.x,
              tagY: Math.round(p.y - 56),
              walkX: safeWalk.x,
              walkY: safeWalk.y,
              accent: p.accent,
              kind: 'npc',
              npcId: p.id,
            };
          }),
        ]
      : filteredBaseHotspots;

  const npcs = staticNpcs.filter((n) => !effectiveAbsentInteriorNpcs.has(n.id));

  // Core UI state
  const [coins, setCoins] = useState<number>(() => getTownHoneyCoins());
  const [bgmStatus, setBgmStatus] = useState<WorldBgmStatus>(() => worldBgmEngine.getStatus());
  const [showAllTags, setShowAllTags] = useState(false);
  const [emoteBarOpen, setEmoteBarOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  const [playerAction, setPlayerAction] = useState<WorldPlayerActionState | null>(null);
  const [activeNpcDialog, setActiveNpcDialog] = useState<ActiveNpcDialogState | null>(null);
  const [activeCameo, setActiveCameo] = useState<TriggerCameoResult | null>(null);
  const [logbookModalOpen, setLogbookModalOpen] = useState(false);
  const [magicShopModalTab, setMagicShopModalTab] = useState<'shop' | 'bard' | null>(null);
  const [bardBgmStatus, setBardBgmStatus] = useState(() => getMagicShopBardStatus());
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Per-NPC cycling dialogue index
  const npcLineCursorRef = useRef<Record<string, number>>({});
  const chalkFoxDrawnRef = useRef<boolean>(false);

  // 60fps animation refs (always verified walkable on mount)
  const initialAvatarPos =
    findNearestWalkable(meta.spawnX, meta.spawnY, collisionMap, 120) ?? {
      x: meta.spawnX,
      y: meta.spawnY,
    };
  const initialPetPos =
    findNearestWalkable(meta.petSpawnX, meta.petSpawnY, collisionMap, 120) ?? {
      x: meta.petSpawnX,
      y: meta.petSpawnY,
    };
  const avatarRef = useRef({
    x: initialAvatarPos.x,
    y: initialAvatarPos.y,
    facing: 'right' as 'left' | 'right',
    moving: false,
  });
  const petRef = useRef({
    x: initialPetPos.x,
    y: initialPetPos.y,
    facing: 'right' as 'left' | 'right',
    state: 'idle' as 'idle' | 'walking' | 'sleeping' | 'happy',
  });
  const pathQueueRef = useRef<WalkPoint[]>([]);
  const petPathQueueRef = useRef<WalkPoint[]>([]);
  const petRepathAtRef = useRef<number>(0);
  const pendingHotspotRef = useRef<InteriorHotspotDef | null>(null);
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
  const petBubbleRef = useRef<{ text: string; until: number } | null>(null);
  const activeEmoteRef = useRef<ActivePlayerEmote | null>(null);
  const playerActionRef = useRef<WorldPlayerActionState | null>(null);
  const vfxRef = useRef<WorldInteractionVfxManager>(new WorldInteractionVfxManager());
  const pendingDialogTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Live prop refs for rAF loop
  const buildingIdRef = useRef<BuildingInteriorId>(buildingId);
  const skyModeRef = useRef<SkyMode>(skyMode);
  const characterRef = useRef<CharacterConfig>(character);
  const petConfigRef = useRef<PetConfig>(pet);
  const hoveredIdRef = useRef<string | null>(hoveredId);
  const nearbyIdRef = useRef<string | null>(nearbyId);
  const modalOpenRef = useRef<boolean>(false);
  const activeNpcDialogRef = useRef<ActiveNpcDialogState | null>(null);
  const activeCameoRef = useRef<TriggerCameoResult | null>(null);
  const logbookModalOpenRef = useRef<boolean>(false);
  const tavernBoardOpenRef = useRef<boolean>(false);
  const tavernGachaOpenRef = useRef<boolean>(false);
  const magicShopModalTabRef = useRef<'shop' | 'bard' | null>(null);
  const emoteBarOpenRef = useRef<boolean>(false);
  const tavernPatronsRef = useRef<readonly TavernDynamicPatron[]>(tavernPatrons);
  const absentInteriorNpcsRef = useRef<ReadonlySet<string>>(effectiveAbsentInteriorNpcs);
  const effectiveHotspotsRef = useRef<readonly InteriorHotspotDef[]>(hotspots);

  buildingIdRef.current = buildingId;
  skyModeRef.current = skyMode;
  characterRef.current = character;
  petConfigRef.current = pet;
  hoveredIdRef.current = hoveredId;
  nearbyIdRef.current = nearbyId;
  activeNpcDialogRef.current = activeNpcDialog;
  activeCameoRef.current = activeCameo;
  logbookModalOpenRef.current = logbookModalOpen;
  tavernBoardOpenRef.current = tavernBoardOpen;
  tavernGachaOpenRef.current = tavernGachaOpen;
  magicShopModalTabRef.current = magicShopModalTab;
  emoteBarOpenRef.current = emoteBarOpen;
  tavernPatronsRef.current = tavernPatrons;
  absentInteriorNpcsRef.current = effectiveAbsentInteriorNpcs;
  effectiveHotspotsRef.current = hotspots;
  modalOpenRef.current = Boolean(
    activeNpcDialog ||
      activeCameo ||
      logbookModalOpen ||
      tavernBoardOpen ||
      tavernGachaOpen ||
      magicShopModalTab
  );

  // Sync Windwhisper Tavern living patrons on skyMode change or every 55s
  useEffect(() => {
    setLivingSnapshot(getLivingWorldSnapshot(skyMode));
    const id = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.titleScreenOpen === 'true') return;
      setLivingSnapshot(getLivingWorldSnapshot(skyMode));
    }, 55000);
    return () => window.clearInterval(id);
  }, [skyMode, buildingId]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const clearPendingDialogTimer = useCallback(() => {
    if (pendingDialogTimerRef.current !== null) {
      window.clearTimeout(pendingDialogTimerRef.current);
      pendingDialogTimerRef.current = null;
    }
  }, []);

  const interiorRootRef = useRef<HTMLDivElement | null>(null);
  const preActionSafePosRef = useRef<{ x: number; y: number } | null>(null);

  const clearPlayerAction = useCallback(() => {
    clearPendingDialogTimer();
    if (playerActionRef.current !== null) {
      playerActionRef.current = null;
      setPlayerAction(null);
    }
    const col = BUILDING_INTERIOR_COLLISIONS[buildingIdRef.current];
    const av = avatarRef.current;
    if (!isPositionWalkable(av.x, av.y, col)) {
      const saved = preActionSafePosRef.current;
      if (saved && isPositionWalkable(saved.x, saved.y, col)) {
        av.x = saved.x;
        av.y = saved.y;
      } else {
        const safe = findNearestWalkable(av.x, av.y, col, 120);
        if (safe) {
          av.x = safe.x;
          av.y = safe.y;
        }
      }
    }
    const pt = petRef.current;
    if (!isPositionWalkable(pt.x, pt.y, col)) {
      const safePet = findNearestWalkable(pt.x, pt.y, col, 120);
      if (safePet) {
        pt.x = safePet.x;
        pt.y = safePet.y;
      }
    }
    preActionSafePosRef.current = null;
  }, [clearPendingDialogTimer]);

  const startPlayerAction = useCallback((next: WorldPlayerActionState) => {
    const col = BUILDING_INTERIOR_COLLISIONS[buildingIdRef.current];
    const av = avatarRef.current;
    if (!playerActionRef.current && isPositionWalkable(av.x, av.y, col)) {
      preActionSafePosRef.current = { x: av.x, y: av.y };
    } else if (!preActionSafePosRef.current) {
      const safe = findNearestWalkable(next.x, next.y, col, 120);
      if (safe) preActionSafePosRef.current = safe;
    }
    playerActionRef.current = next;
    setPlayerAction(next);
  }, []);

  const clearPlayerActionRef = useRef(clearPlayerAction);
  clearPlayerActionRef.current = clearPlayerAction;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  const lastScrollMetricsRef = useRef({
    scrollW: 0,
    clientW: 0,
    scrollL: 0,
    maxScroll: 0,
    measured: false,
    canPanLeft: false,
    canPanRight: false,
    visMin: 0,
    visMax: INTERIOR_W,
    visClipped: false,
    lastVisCommitAt: 0,
    lastScrollMoveAt: 0,
    visSettleTimer: null as number | null,
  });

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

  const syncInteriorViewport = useCallback((forceCommit = false) => {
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
      if (m.visClipped || m.visMin !== 0 || m.visMax !== INTERIOR_W) {
        m.visMin = 0;
        m.visMax = INTERIOR_W;
        m.visClipped = false;
        m.lastVisCommitAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        setVisWorldX((prev) =>
          prev.clipped || prev.min !== 0 || prev.max !== INTERIOR_W
            ? { min: 0, max: INTERIOR_W, clipped: false }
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
    const nextMin = Math.round(((m.scrollL / m.scrollW) * INTERIOR_W) * 2) / 2;
    const nextMax =
      Math.round((((m.scrollL + m.clientW) / m.scrollW) * INTERIOR_W) * 2) / 2;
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
              syncInteriorViewportRef.current(true);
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
        (avatarRef.current.x / INTERIOR_W) * m.scrollW - m.clientW / 2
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
    syncInteriorViewport(true);
  }, [measureScrollMetrics, syncInteriorViewport]);

  const syncInteriorViewportRef = useRef(syncInteriorViewport);
  syncInteriorViewportRef.current = syncInteriorViewport;
  const centerCameraOnPlayerRef = useRef(centerCameraOnPlayer);
  centerCameraOnPlayerRef.current = centerCameraOnPlayer;

  const panInteriorBy = useCallback((dir: -1 | 1) => {
    const el = stageScrollRef.current;
    if (!el) return;
    const m = lastScrollMetricsRef.current;
    if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
      measureScrollMetrics(el);
    }
    if (m.scrollW <= m.clientW) return;
    needsInteriorCameraSnapRef.current = false;
    const step = Math.max(160, Math.round(m.clientW * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }, [measureScrollMetrics]);

  useEffect(() => {
    const scrollEl = stageScrollRef.current;
    const syncViewport = () => {
      const m = measureScrollMetrics(scrollEl);
      const isScrollable = m.scrollW > m.clientW + 2;
      const becameScrollable = isScrollable && !wasScrollableRef.current;
      wasScrollableRef.current = isScrollable;
      if (isScrollable && (needsInteriorCameraSnapRef.current || becameScrollable)) {
        centerCameraOnPlayer();
        needsInteriorCameraSnapRef.current = false;
        return;
      }
      syncInteriorViewport(true);
    };
    const onStageScroll = () => {
      if (!scrollEl) return;
      const m = lastScrollMetricsRef.current;
      if (!m.measured || m.scrollW <= 0 || m.clientW <= 0) {
        measureScrollMetrics(scrollEl);
      } else {
        m.scrollL = scrollEl.scrollLeft;
      }
      syncInteriorViewport(false);
    };
    const cancelPendingSnap = () => {
      const m = lastScrollMetricsRef.current;
      if (scrollEl && (!m.measured || m.scrollW <= 0 || m.clientW <= 0)) {
        measureScrollMetrics(scrollEl);
      }
      if (m.scrollW > m.clientW + 2) {
        needsInteriorCameraSnapRef.current = false;
      }
    };
    syncViewport();
    let ro: ResizeObserver | null = null;
    if (scrollEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncViewport);
      ro.observe(scrollEl);
      if (scrollEl.firstElementChild) {
        ro.observe(scrollEl.firstElementChild);
      }
    }
    window.addEventListener('resize', syncViewport, { passive: true });
    scrollEl?.addEventListener('scroll', onStageScroll, { passive: true });
    scrollEl?.addEventListener('pointerdown', cancelPendingSnap, { passive: true });
    scrollEl?.addEventListener('touchstart', cancelPendingSnap, { passive: true });
    return () => {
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
  }, [centerCameraOnPlayer, measureScrollMetrics, syncInteriorViewport]);

  // Reset spawn & atmosphere when entering a building
  useEffect(() => {
    const nextMeta = BUILDING_INTERIOR_META[buildingId];
    const nextCol = BUILDING_INTERIOR_COLLISIONS[buildingId];
    const safeAvSpawn =
      findNearestWalkable(nextMeta.spawnX, nextMeta.spawnY, nextCol, 120) ?? {
        x: nextMeta.spawnX,
        y: nextMeta.spawnY,
      };
    const safePetSpawn =
      findNearestWalkable(nextMeta.petSpawnX, nextMeta.petSpawnY, nextCol, 120) ?? {
        x: nextMeta.petSpawnX,
        y: nextMeta.petSpawnY,
      };
    avatarRef.current = {
      x: safeAvSpawn.x,
      y: safeAvSpawn.y,
      facing: buildingId === 'school_interior' ? 'left' : 'right',
      moving: false,
    };
    petRef.current = {
      x: safePetSpawn.x,
      y: safePetSpawn.y,
      facing: buildingId === 'school_interior' ? 'left' : 'right',
      state: 'idle',
    };
    pathQueueRef.current = [];
    petPathQueueRef.current = [];
    petRepathAtRef.current = 0;
    preActionSafePosRef.current = null;
    pendingHotspotRef.current = null;
    keysRef.current.clear();
    clearGamepadDirs();
    petBubbleRef.current = null;
    clearPendingDialogTimer();
    playerActionRef.current = null;
    setPlayerAction(null);
    setActiveNpcDialog(null);
    setActiveCameo(null);
    setLogbookModalOpen(false);
    setTavernBoardOpen(false);
    setTavernGachaOpen(false);
    setMagicShopModalTab(null);
    setHoveredId(null);
    setNearbyId(null);
    setEmoteBarOpen(false);
    vfxRef.current.clear();
    showToast(nextMeta.welcomeToast);

    const isTitleScreenOpen = () => {
      if (typeof document === 'undefined') return false;
      const flag = document.documentElement.dataset.titleScreenOpen;
      return (
        flag === 'true' ||
        (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]')))
      );
    };

    let bardActive = false;
    const syncBardForTitleScreen = () => {
      const shouldRun = buildingId === 'magic_shop_interior' && !isTitleScreenOpen();
      if (shouldRun && !bardActive) {
        bardActive = true;
        startMagicShopBardBgm();
        setBardBgmStatus(getMagicShopBardStatus());
      } else if (!shouldRun) {
        bardActive = false;
        stopMagicShopBardBgm();
        setBardBgmStatus(getMagicShopBardStatus());
      }
    };
    syncBardForTitleScreen();
    window.addEventListener('furrytown:title-screen-changed', syncBardForTitleScreen);
    window.addEventListener('furrytown:title-screen', syncBardForTitleScreen);

    needsInteriorCameraSnapRef.current = true;
    const trySnap = (allowClear: boolean) => {
      if (!needsInteriorCameraSnapRef.current) return;
      const el = stageScrollRef.current;
      const m = measureScrollMetrics(el);
      if (el && m.scrollW > m.clientW + 2) {
        centerCameraOnPlayer();
        if (allowClear) {
          needsInteriorCameraSnapRef.current = false;
        }
      } else {
        syncInteriorViewport(true);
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
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('furrytown:title-screen-changed', syncBardForTitleScreen);
      window.removeEventListener('furrytown:title-screen', syncBardForTitleScreen);
      if (buildingId === 'magic_shop_interior') {
        stopMagicShopBardBgm();
      }
    };
  }, [buildingId, showToast, clearPendingDialogTimer, centerCameraOnPlayer, syncInteriorViewport]);

  // Sync unified Honey Coins, save-slot changes & BGM state
  useEffect(() => {
    const unsubBgm = worldBgmEngine.subscribe((st) => setBgmStatus(st));
    const syncBard = () => setBardBgmStatus(getMagicShopBardStatus());
    const syncCoins = () => setCoins(getTownHoneyCoins());
    const handleSaveSlotChanged = () => {
      sessionClaimedCommissions.clear();
      claimingCommissionIdsRef.current.clear();
      npcLineCursorRef.current = {};
      chalkFoxDrawnRef.current = false;
      clearPendingDialogTimer();
      setClaimedCommissions(readClaimedCommissionsForDay(getLocalDateKey()));
      setCoins(getTownHoneyCoins());
      setLivingSnapshot(getLivingWorldSnapshot(skyModeRef.current));
      setActiveNpcDialog(null);
      setActiveCameo(null);
      setTavernBoardOpen(false);
      setTavernGachaOpen(false);
      setLogbookModalOpen(false);
      setMagicShopModalTab(null);
      setEmoteBarOpen(false);
      keysRef.current.clear();
      clearGamepadDirs();
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      petBubbleRef.current = null;
      activeEmoteRef.current = null;
      vfxRef.current.clear();
      clearPlayerActionRef.current();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToastMsg(null);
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
        key === TAVERN_COMM_STORAGE_KEY ||
        key === 'furry_town_active_slot_v1'
      ) {
        setClaimedCommissions(readClaimedCommissionsForDay(getLocalDateKey()));
      }
      if (
        key === null ||
        key === 'dongdong_lying_flat_v1' ||
        key === 'dongdong_town_meta_v1' ||
        key === 'furry_town_active_slot_v1'
      ) {
        syncCoins();
      }
    };
    window.addEventListener(BARD_BGM_EVENT, syncBard);
    window.addEventListener('dongdong:coins-changed', syncCoins);
    window.addEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
    window.addEventListener('storage', onStorage);
    const timer = window.setInterval(() => {
      if (document.hidden || document.documentElement.dataset.titleScreenOpen === 'true') return;
      syncCoins();
    }, 2500);
    return () => {
      unsubBgm();
      window.removeEventListener(BARD_BGM_EVENT, syncBard);
      window.removeEventListener('dongdong:coins-changed', syncCoins);
      window.removeEventListener('furrytown:save-slot-changed', handleSaveSlotChanged);
      window.removeEventListener('storage', onStorage);
      window.clearInterval(timer);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (pendingDialogTimerRef.current !== null) window.clearTimeout(pendingDialogTimerRef.current);
    };
  }, [clearPendingDialogTimer]);

  useEffect(() => {
    return () => {
      disposeBuildingInteriorCaches();
    };
  }, []);

  // Trigger physical interaction or NPC dialogue when arriving at a hotspot
  const activateHotspot = useCallback(
    (spot: InteriorHotspotDef) => {
      setEmoteBarOpen(false);
      clearPendingDialogTimer();
      const curBuilding = buildingIdRef.current;
      const now = performance.now();

      // 1. Exit Door -> step right back outside!
      if (spot.kind === 'exit' || spot.id === 'exitDoor') {
        soundEngine.playDoorOpen();
        onExitRef.current();
        return;
      }

      // 2. Interior-Exclusive Furry NPC OR Living Windwhisper Tavern Patron -> Greet + Daily Gift + Dialog!
      if (spot.kind === 'npc' && spot.npcId) {
        const rawStaticNpc = BUILDING_INTERIOR_NPCS[curBuilding].find((n) => n.id === spot.npcId);
        const staticNpc =
          rawStaticNpc && !absentInteriorNpcsRef.current.has(rawStaticNpc.id)
            ? rawStaticNpc
            : undefined;
        const dynamicPatron = !staticNpc
          ? tavernPatronsRef.current.find((p) => p.id === spot.npcId)
          : undefined;
        const npc: InteriorNpcDef | undefined =
          staticNpc ??
          (dynamicPatron
            ? {
                id: dynamicPatron.id,
                buildingId: curBuilding,
                name: dynamicPatron.name,
                shortName: dynamicPatron.shortName,
                emoji: '◆',
                title: `${dynamicPatron.title} · ${dynamicPatron.activityLabel}`,
                x: dynamicPatron.x,
                y: dynamicPatron.y,
                facing: dynamicPatron.facing,
                accent: dynamicPatron.accent,
                dailyGiftCoins: dynamicPatron.dailyGiftCoins,
                greeting: dynamicPatron.greeting,
                lines: dynamicPatron.lines,
              }
            : undefined);
        if (!npc) return;

        const facingNpc: 'left' | 'right' = spot.walkX <= npc.x ? 'right' : 'left';
        soundEngine.playJump();
        startPlayerAction({
          kind: 'greet',
          x: spot.walkX,
          y: spot.walkY,
          facing: facingNpc,
          startedAt: now,
          durationMs: 760,
          label: `与${npc.shortName}挥手打招呼`,
          propId: npc.id,
        });
        vfxRef.current.spawnHeartBurst(npc.x, npc.y - 16, 7, `${npc.shortName}：欢迎光临～`);
        koiRef.current?.burst(npc.x / INTERIOR_W, (npc.y - 20) / INTERIOR_H, npc.accent, {
          count: 14,
          withPaw: true,
        });

        const giftNpcId = dynamicPatron?.interiorNpcId ?? npc.id;
        const gift = claimInteriorNpcDailyGift(giftNpcId, npc.dailyGiftCoins);
        setCoins(gift.coinsTotal);
        if (gift.granted) {
          soundEngine.playSecretUnlock();
          vfxRef.current.spawnSparkBurst(npc.x, npc.y - 26, '#fde047', 12);
          vfxRef.current.spawnFeedbackPill(
            npc.x,
            Math.max(22, npc.y - 84),
            `蜜罐币 +${gift.coinsEarned} 问候见面礼！`,
            '#fde047'
          );
        }

        const prevCursor = npcLineCursorRef.current[npc.id] ?? -1;
        const text =
          prevCursor < 0
            ? npc.greeting
            : npc.lines[prevCursor % npc.lines.length]!;
        npcLineCursorRef.current[npc.id] = prevCursor + 1;

        pendingDialogTimerRef.current = window.setTimeout(() => {
          pendingDialogTimerRef.current = null;
          setActiveNpcDialog({
            npc,
            text,
            dailyGiftEarned: gift.granted ? gift.coinsEarned : 0,
            lineIdx: prevCursor,
          });
        }, 380);
        return;
      }

      // 3. Per-Building Bespoke Physical Props!
      if (curBuilding === 'barn') {
        if (spot.id === 'hayBale') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 96,
            y: 258,
            facing: 'right',
            startedAt: now,
            label: '坐软绵绵干草垛小憩',
            propId: 'hayBale',
          });
          vfxRef.current.spawnSparkBurst(96, 236, '#facc15', 10, '软绵绵的干草散发太阳香气～');
          return;
        }
        if (spot.id === 'milkBucket') {
          const res = claimDailyActivityReward('barn_milk' as DailyCozyActivityId, 6, 2);
          setCoins(res.coinsTotal);
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 500,
            y: 256,
            facing: 'right',
            startedAt: now,
            durationMs: 900,
            label: '挤鲜奶与手打奶油中！',
            propId: 'milkBucket',
          });
          const pill = res.granted
            ? `鲜奶奶油打好啦！+${res.coinsEarned}蜜罐币 (${res.usedToday}/${res.dailyLimit})`
            : '香浓奶油打好啦！（今日奖励已领完）';
          vfxRef.current.spawnSparkBurst(548, 224, '#e0f2fe', 14, pill);
          if (res.granted) {
            koiRef.current?.burst(548 / INTERIOR_W, 224 / INTERIOR_H, '#fde047', { count: 16 });
          }
          return;
        }
        if (spot.id === 'barnCow') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 246,
            y: 236,
            facing: 'right',
            startedAt: now,
            durationMs: 850,
            label: '摸摸黑白花牛与小绵羊',
            propId: 'barnCow',
          });
          vfxRef.current.spawnHeartBurst(246, 184, 10, '哞～ 咩～开心甩尾巴！');
          return;
        }
      }

      if (curBuilding === 'windmill') {
        if (spot.id === 'millstone') {
          const res = claimDailyActivityReward('windmill_grind' as DailyCozyActivityId, 6, 2);
          setCoins(res.coinsTotal);
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'shake_tree',
            x: 228,
            y: 274,
            facing: 'right',
            startedAt: now,
            durationMs: 920,
            label: '推动青石磨盘研磨金小麦！',
            propId: 'millstone',
          });
          const pill = res.granted
            ? `磨出香喷喷金面粉！+${res.coinsEarned}蜜罐币 (${res.usedToday}/${res.dailyLimit})`
            : '石磨轰隆转动，麦香四溢！（今日奖励已领完）';
          vfxRef.current.spawnSparkBurst(228, 218, '#fde047', 16, pill);
          if (res.granted) {
            koiRef.current?.burst(228 / INTERIOR_W, 218 / INTERIOR_H, '#facc15', { count: 18 });
          }
          return;
        }
        if (spot.id === 'lookoutWindow') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'telescope_peek',
            x: 388,
            y: 234,
            facing: 'right',
            startedAt: now,
            label: '凭窗远眺绒谷田野与旋转风帆',
            propId: 'lookoutWindow',
          });
          vfxRef.current.spawnFeedbackPill(388, 174, '清风拂面，满目绒谷翠野～', '#7dd3fc');
          return;
        }
        if (spot.id === 'millBench') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 98,
            y: 282,
            facing: 'right',
            startedAt: now,
            label: '坐面粉袋旁长凳听齿轮滴答',
            propId: 'millBench',
          });
          vfxRef.current.spawnFeedbackPill(98, 240, '咔哒、咔哒……齿轮节拍好解压～', '#fde047');
          return;
        }
      }

      if (curBuilding === 'school_interior') {
        if (spot.id === 'studentDesk') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 286,
            y: 272,
            facing: 'right',
            startedAt: now,
            label: '坐进课桌静心温习功课',
            secondaryLabel: onTriggerSpecial ? '重温学园副本' : undefined,
            propId: 'studentDesk',
          });
          vfxRef.current.spawnFeedbackPill(286, 232, '翻开笔记，午后自习专注力 +100%！', '#7dd3fc');
          return;
        }
        if (spot.id === 'chalkboard') {
          chalkFoxDrawnRef.current = true;
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'bell_ring',
            x: 312,
            y: 230,
            facing: 'right',
            startedAt: now,
            durationMs: 850,
            label: '在黑板画一只小狐狸简笔画！',
            propId: 'chalkboard',
          });
          vfxRef.current.spawnSparkBurst(368, 144, '#fef08a', 14, '嚓嚓～黑板角落多了一只可爱小狐狸！');
          return;
        }
        if (spot.id === 'waterDispenser') {
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'sip_tea',
            x: 484,
            y: 244,
            facing: 'left',
            startedAt: now,
            label: '接一杯温开水润润喉',
            propId: 'waterDispenser',
            cupColor: '#e0f2fe',
          });
          vfxRef.current.spawnFeedbackPill(484, 204, '咕噜咕噜～课间补充水分真舒服！', '#67e8f9');
          return;
        }
      }

      if (curBuilding === 'zhaosheng_interior') {
        if (spot.id === 'velvetSofa') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 98,
            y: 282,
            facing: 'right',
            startedAt: now,
            label: '落座晶辉大堂丝绒沙发',
            secondaryLabel: onTriggerSpecial ? '进入昭盛剧情' : undefined,
            propId: 'velvetSofa',
          });
          vfxRef.current.spawnFeedbackPill(98, 240, '水晶吊灯光影轻拂，从容优雅～', '#e9d5ff');
          return;
        }
        if (spot.id === 'espressoBar') {
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'sip_tea',
            x: 486,
            y: 274,
            facing: 'right',
            startedAt: now,
            label: '品尝现磨黑巧美式咖啡',
            propId: 'espressoBar',
            cupColor: '#451a03',
          });
          vfxRef.current.spawnFeedbackPill(486, 232, '丝滑微苦带黑巧回甘，精神焕发！', '#fde68a');
          return;
        }
        if (spot.id === 'holoCrest') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'bell_ring',
            x: 320,
            y: 284,
            facing: 'right',
            startedAt: now,
            durationMs: 850,
            label: '轻触全息集团徽章底座！',
            propId: 'holoCrest',
          });
          vfxRef.current.spawnSparkBurst(320, 214, '#38bdf8', 16, '青金全息星芒绚丽绽放！');
          koiRef.current?.burst(320 / INTERIOR_W, 214 / INTERIOR_H, '#38bdf8', { count: 16 });
          return;
        }
      }

      if (curBuilding === 'seaside_cafe') {
        if (spot.id === 'cafeStool') {
          const res = claimDailyActivityReward('seaside_latte' as DailyCozyActivityId, 8, 2);
          setCoins(res.coinsTotal);
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'sip_tea',
            x: 144,
            y: 260,
            facing: 'right',
            startedAt: now,
            label: '吧台细品海盐焦糖拿铁',
            propId: 'cafeStool',
            cupColor: '#fef3c7',
          });
          const pill = res.granted
            ? `海盐焦糖拿铁真治愈！+${res.coinsEarned}蜜罐币 (${res.usedToday}/${res.dailyLimit})`
            : '绵密奶泡配窗外海浪，太惬意啦～';
          vfxRef.current.spawnFeedbackPill(144, 218, pill, '#7dd3fc');
          if (res.granted) {
            koiRef.current?.burst(144 / INTERIOR_W, 238 / INTERIOR_H, '#22d3ee', { count: 16 });
          }
          return;
        }
        if (spot.id === 'cafeVinyl') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'dance_groove',
            x: 496,
            y: 274,
            facing: 'right',
            startedAt: now,
            label: '伴着海风爵士黑胶轻松摇摆',
            propId: 'cafeVinyl',
          });
          vfxRef.current.spawnFeedbackPill(496, 224, '慵懒海岸爵士响起，跟着节拍摇摆～', '#f472b6');
          return;
        }
        if (spot.id === 'pastryCase') {
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'pet_cuddle',
            x: 302,
            y: 266,
            facing: 'right',
            startedAt: now,
            durationMs: 850,
            label: '闻一闻刚出炉的黄油可颂',
            propId: 'pastryCase',
          });
          vfxRef.current.spawnSparkBurst(302, 194, '#fbbf24', 14, '酥脆黄油与浆果挞香气扑鼻而来');
          return;
        }
      }

      if (curBuilding === 'lighthouse_interior') {
        if (spot.id === 'keeperChair') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 96,
            y: 278,
            facing: 'right',
            startedAt: now,
            label: '坐灯塔守夜扶手椅听海涛',
            propId: 'keeperChair',
          });
          vfxRef.current.spawnFeedbackPill(96, 236, '提灯暖光摇曳，听远海潮汐声～', '#fda4af');
          return;
        }
        if (spot.id === 'lighthouseTelescope') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'telescope_peek',
            x: 212,
            y: 236,
            facing: 'left',
            startedAt: now,
            label: '透过黄铜望远镜眺望雾海航线',
            propId: 'lighthouseTelescope',
          });
          vfxRef.current.spawnSparkBurst(210, 174, '#7dd3fc', 12, '雾海深处闪过一抹金色航标微光');
          return;
        }
        if (spot.id === 'nauticalTable') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'bell_ring',
            x: 338,
            y: 290,
            facing: 'right',
            startedAt: now,
            durationMs: 720,
            label: '翻阅《雾海守夜人航海志》',
            propId: 'nauticalTable',
          });
          vfxRef.current.spawnSparkBurst(356, 244, '#fde047', 16, '泛黄海图泛起星穹金辉！');
          pendingDialogTimerRef.current = window.setTimeout(() => {
            pendingDialogTimerRef.current = null;
            setLogbookModalOpen(true);
          }, 360);
        }
      }

      if (curBuilding === 'fortress_interior') {
        if (spot.id === 'bunkerStove') {
          const res = claimDailyActivityReward('fortress_soup' as DailyCozyActivityId, 8, 2);
          setCoins(res.coinsTotal);
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'warm_hands',
            x: 482,
            y: 274,
            facing: 'right',
            startedAt: now,
            label: '铁炉烤手煮热汤',
            propId: 'bunkerStove',
          });
          const pill = res.granted
            ? `铜壶热汤暖进心坎！+${res.coinsEarned}蜜罐币 (${res.usedToday}/${res.dailyLimit})`
            : '铸铁炉火噼啪作响，双手暖烘烘～';
          vfxRef.current.spawnSparkBurst(534, 224, '#fb923c', 14, pill);
          if (res.granted) {
            koiRef.current?.burst(534 / INTERIOR_W, 224 / INTERIOR_H, '#fb923c', { count: 16 });
          }
          return;
        }
        if (spot.id === 'radarMonitor') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'telescope_peek',
            x: 292,
            y: 238,
            facing: 'right',
            startedAt: now,
            label: '检查外围警戒雷达',
            secondaryLabel: onTriggerSpecial ? '进入末世剧情' : undefined,
            propId: 'radarMonitor',
          });
          vfxRef.current.spawnSparkBurst(292, 146, '#34d399', 16, '警戒雷达扫描正常，太阳能蓄电满格！');
          koiRef.current?.burst(292 / INTERIOR_W, 146 / INTERIOR_H, '#34d399', { count: 16 });
          return;
        }
        if (spot.id === 'bunkerBench') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 104,
            y: 278,
            facing: 'right',
            startedAt: now,
            label: '坐毛毯长凳整理物资清单',
            propId: 'bunkerBench',
          });
          vfxRef.current.spawnFeedbackPill(104, 236, '桃子罐头与净水齐备，安全感满满～', '#a7f3d0');
          return;
        }
      }

      if (curBuilding === 'ramen_interior') {
        if (spot.id === 'ramenStool') {
          const res = claimDailyActivityReward('market_ramen' as DailyCozyActivityId, 8, 2);
          setCoins(res.coinsTotal);
          soundEngine.playHeal();
          startPlayerAction({
            kind: 'sip_tea',
            x: 152,
            y: 260,
            facing: 'right',
            startedAt: now,
            label: '吧台嗦热腾腾豚骨拉面',
            propId: 'ramenStool',
            cupColor: '#fef3c7',
          });
          const pill = res.granted
            ? `豚骨浓汤配溏心蛋太香啦！+${res.coinsEarned}蜜罐币 (${res.usedToday}/${res.dailyLimit})`
            : '热腾腾的豚骨拉面暖胃又治愈～';
          vfxRef.current.spawnFeedbackPill(152, 218, pill, '#fde68a');
          if (res.granted) {
            koiRef.current?.burst(152 / INTERIOR_W, 238 / INTERIOR_H, '#fb923c', { count: 16 });
          }
          return;
        }
        if (spot.id === 'bobaCounter') {
          soundEngine.playSecretUnlock();
          startPlayerAction({
            kind: 'shake_tree',
            x: 280,
            y: 266,
            facing: 'right',
            startedAt: now,
            durationMs: 880,
            label: '摇一杯黑糖波霸珍珠奶茶！',
            propId: 'bobaCounter',
          });
          vfxRef.current.spawnSparkBurst(284, 194, '#f59e0b', 16, '沙沙摇匀！琥珀黑糖波霸奶茶出杯');
          koiRef.current?.burst(284 / INTERIOR_W, 194 / INTERIOR_H, '#fbbf24', { count: 16 });
          return;
        }
        if (spot.id === 'lanternCorner') {
          soundEngine.playJump();
          startPlayerAction({
            kind: 'dance_groove',
            x: 492,
            y: 274,
            facing: 'right',
            startedAt: now,
            label: '听着夜市轻音乐随节拍摇摆',
            propId: 'lanternCorner',
          });
          vfxRef.current.spawnFeedbackPill(492, 224, '红灯笼轻晃配夜市旋律，心情飞扬～', '#f472b6');
          return;
        }
      }

      if (curBuilding === 'magic_shop_interior') {
        if (spot.id === 'magicCounter') {
          soundEngine.playMagicSparkle();
          setMagicShopModalTab('shop');
          vfxRef.current.spawnSparkBurst(118, 184, '#60a5fa', 16, '翻开星弦魔法小物清单');
          return;
        }
        if (spot.id === 'fortuneOrb') {
          soundEngine.playMagicSparkle();
          const fortunes = [
            '水晶球闪耀蓝金星芒：「今日大吉！冒险爆率与心情双丰收」',
            '星尘缓缓聚成狼耳轮廓：「温柔的旋律会为你挡去所有小烦恼」',
            '球心浮现一朵翠绿幸运草：「今天适合逛夜市、泡温泉和交新朋友」',
          ];
          const msg = fortunes[Math.floor(now / 137) % fortunes.length]!;
          startPlayerAction({
            kind: 'telescope_peek',
            x: 508,
            y: 282,
            facing: 'right',
            startedAt: now,
            label: '翻阅魔导书架与占卜水晶球',
            propId: 'fortuneOrb',
          });
          vfxRef.current.spawnSparkBurst(518, 182, '#c084fc', 18, msg);
          koiRef.current?.burst(518 / INTERIOR_W, 182 / INTERIOR_H, '#a78bfa', { count: 18 });
          return;
        }
        if (spot.id === 'bardStage') {
          if (document.documentElement.dataset.titleScreenOpen !== 'true') {
            startMagicShopBardBgm();
          }
          startPlayerAction({
            kind: 'dance_groove',
            x: 280,
            y: 284,
            facing: 'right',
            startedAt: now,
            label: '在聚光灯舞台前聆听 RF崔铭哲 治愈弹唱',
            propId: 'bardStage',
          });
          setMagicShopModalTab('bard');
          vfxRef.current.spawnSparkBurst(272, 212, '#34d399', 22, '聚光灯亮起，找 RF崔铭哲 切换吟唱曲吧');
          koiRef.current?.burst(272 / INTERIOR_W, 212 / INTERIOR_H, '#34d399', { count: 24 });
          return;
        }
      }

      if (curBuilding === 'tavern_interior') {
        if (spot.id === 'tavernBar') {
          soundEngine.playTavernClink();
          startPlayerAction({
            kind: 'sip_tea',
            x: 224,
            y: 262,
            facing: 'right',
            startedAt: now,
            label: '在风语橡木吧台品饮风薄荷麦芽酒',
            propId: 'tavernBar',
            cupColor: '#2dd4bf',
          });
          vfxRef.current.spawnSparkBurst(224, 214, '#2dd4bf', 14, '冰爽风薄荷麦芽酒满杯！微醺好惬意～');
          return;
        }
        if (spot.id === 'tavernHearth') {
          soundEngine.playHearthWarm();
          startPlayerAction({
            kind: 'warm_hands',
            x: 92,
            y: 266,
            facing: 'left',
            startedAt: now,
            label: '在风语酒馆石砌壁炉前暖手',
            propId: 'tavernHearth',
          });
          vfxRef.current.spawnWarmEmbers(84, 218, 12, '暖炉噼啪作响，酒馆里暖烘烘的～');
          return;
        }
        if (spot.id === 'tavernTable') {
          soundEngine.playClick();
          startPlayerAction({
            kind: 'sit',
            x: 344,
            y: 298,
            facing: 'right',
            startedAt: now,
            label: '落座烛光橡木酒桌小憩',
            propId: 'tavernTable',
          });
          vfxRef.current.spawnFeedbackPill(368, 258, '听着酒馆风铃与欢笑声歇歇脚～', '#fde047');
          return;
        }
        if (spot.id === 'tavernGacha') {
          soundEngine.playGachaCrank();
          setTavernGachaOpen(true);
          vfxRef.current.spawnSparkBurst(439, 198, '#fbbf24', 14, '转动酒馆角落的幸运扭蛋机！');
          return;
        }
        if (spot.id === 'tavernBoard') {
          soundEngine.playBountyStamp();
          setTavernBoardOpen(true);
          vfxRef.current.spawnSparkBurst(548, 166, '#2dd4bf', 14, '展开凌巽的冒险者委托板 & 活态客簿！');
          return;
        }
      }
    },
    [clearPendingDialogTimer, onTriggerSpecial, startPlayerAction]
  );

  const activateHotspotRef = useRef(activateHotspot);
  activateHotspotRef.current = activateHotspot;

  const handleSecondaryAction = useCallback(() => {
    const act = playerActionRef.current;
    if (!act || !onTriggerSpecial) return;
    soundEngine.playSecretUnlock();
    if (act.propId === 'studentDesk') {
      onTriggerSpecial('school_story');
    } else if (act.propId === 'velvetSofa') {
      onTriggerSpecial('zhaosheng_story');
    } else if (act.propId === 'radarMonitor') {
      onTriggerSpecial('fortress_story');
    }
  }, [onTriggerSpecial]);

  const handleSecondaryActionRef = useRef(handleSecondaryAction);
  handleSecondaryActionRef.current = handleSecondaryAction;

  const lastInteractAtRef = useRef<number>(0);

  const interactNearest = useCallback((): boolean => {
    if (
      modalOpenRef.current ||
      emoteBarOpenRef.current ||
      document.documentElement.dataset.titleScreenOpen === 'true' ||
      getFreshVisibleDialogs(true).length > 0 ||
      getActiveStoryCutscene().active
    ) {
      return false;
    }
    const now = performance.now();
    if (now - lastInteractAtRef.current < 120) {
      return false;
    }
    if (
      playerActionRef.current?.durationMs !== undefined ||
      pendingDialogTimerRef.current !== null
    ) {
      return false;
    }
    if (playerActionRef.current?.secondaryLabel) {
      lastInteractAtRef.current = now;
      handleSecondaryActionRef.current();
      return true;
    }
    const av = avatarRef.current;
    const spots = effectiveHotspotsRef.current;
    let closest: InteriorHotspotDef | null = null;
    let best = INTERIOR_INTERACT_RADIUS;
    for (const sp of spots) {
      const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
      if (d < best) {
        best = d;
        closest = sp;
      }
    }
    if (closest) {
      lastInteractAtRef.current = now;
      activateHotspotRef.current(closest);
      return true;
    }
    return false;
  }, []);

  const interactNearestRef = useRef(interactNearest);
  interactNearestRef.current = interactNearest;

  const isSceneClickBlocked = () =>
    Boolean(
      activeNpcDialog ||
        activeCameo ||
        logbookModalOpen ||
        tavernBoardOpen ||
        tavernGachaOpen ||
        magicShopModalTab ||
        emoteBarOpen
    ) ||
    document.documentElement.dataset.titleScreenOpen === 'true' ||
    getFreshVisibleDialogs(true).length > 0 ||
    getActiveStoryCutscene().active;

  const handleHotspotClick = (spot: InteriorHotspotDef, immediate = false) => {
    if (isSceneClickBlocked()) {
      return;
    }
    const av = avatarRef.current;
    const dist = Math.hypot(av.x - spot.walkX, av.y - spot.walkY);
    if (immediate || dist < 56) {
      clearPlayerAction();
      pathQueueRef.current = [];
      pendingHotspotRef.current = null;
      activateHotspot(spot);
      return;
    }
    clearPlayerAction();
    const path = computeWalkPath(av.x, av.y, spot.walkX, spot.walkY, collisionMap, 8);
    pathQueueRef.current = path.length > 0 ? path : [{ x: spot.walkX, y: spot.walkY }];
    pendingHotspotRef.current = spot;
    soundEngine.playClick();
  };

  // Clear held movement keys & cancel pending dialogue/logbook timers whenever any modal or popover opens
  useEffect(() => {
    if (
      activeNpcDialog ||
      activeCameo ||
      logbookModalOpen ||
      tavernBoardOpen ||
      tavernGachaOpen ||
      magicShopModalTab ||
      emoteBarOpen
    ) {
      keysRef.current.clear();
      clearGamepadDirs();
      clearPendingDialogTimer();
    }
  }, [
    activeNpcDialog,
    activeCameo,
    logbookModalOpen,
    tavernBoardOpen,
    tavernGachaOpen,
    magicShopModalTab,
    emoteBarOpen,
    clearPendingDialogTimer,
  ]);

  // Keyboard WASD/Arrows + E/Enter interact + Fullscreen-first capture-phase ESC stand-up / close / exit!
  useEffect(() => {
    const onEscapeCapture = (e: KeyboardEvent) => {
      if (document.fullscreenElement) return;
      if (e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if (e.defaultPrevented || document.documentElement.dataset.titleScreenOpen === 'true') {
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }

      const consumeEscape = () => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      };

      // Yield to active keybind capture or any external/child [role="dialog"] modal (Settings, Guide, WorldMap, Gachapon, MagicShop, Cameo)
      // so Escape cancels keybind listening or handles the visible topmost dialog instead of hijacking fullscreen or closing a hidden inline panel.
      if (Boolean(document.querySelector('[data-keybind-capturing="true"]'))) {
        return;
      }
      const hasExternalDialog = getFreshVisibleDialogs().some(
        (el) => !el.closest('[data-interior-inline-dialog]')
      );
      if (
        hasExternalDialog ||
        activeCameoRef.current ||
        tavernGachaOpenRef.current ||
        magicShopModalTabRef.current
      ) {
        return;
      }

      const fsModal = document.querySelector<HTMLElement>(
        '[data-interior-inline-dialog] .px-modal[data-px-fullscreen="true"]'
      );
      if (fsModal) {
        consumeEscape();
        fsModal.removeAttribute('data-px-fullscreen');
        const fsBtn = fsModal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        fsBtn?.setAttribute('aria-pressed', 'false');
        soundEngine.playClick();
        window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        return;
      }
      if (tavernBoardOpenRef.current) {
        consumeEscape();
        soundEngine.playClick();
        setTavernBoardOpen(false);
      } else if (logbookModalOpenRef.current) {
        consumeEscape();
        soundEngine.playClick();
        setLogbookModalOpen(false);
      } else if (activeNpcDialogRef.current) {
        consumeEscape();
        soundEngine.playClick();
        setActiveNpcDialog(null);
      } else if (emoteBarOpenRef.current) {
        consumeEscape();
        soundEngine.playClick();
        setEmoteBarOpen(false);
      } else if (playerActionRef.current) {
        consumeEscape();
        soundEngine.playClick();
        clearPlayerActionRef.current();
      } else {
        if (EDITION.isPureGame) return;
        consumeEscape();
        soundEngine.playDoorOpen();
        onExitRef.current();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }

      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (
        modalOpenRef.current ||
        emoteBarOpenRef.current ||
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        getFreshVisibleDialogs().length > 0
      ) {
        keysRef.current.clear();
        clearGamepadDirs();
        return;
      }

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        const activeEl = document.activeElement as HTMLElement | null;
        if (
          activeEl &&
          activeEl.tagName !== 'INPUT' &&
          activeEl.tagName !== 'TEXTAREA' &&
          activeEl.tagName !== 'SELECT' &&
          !activeEl.isContentEditable
        ) {
          const focusedBtn = activeEl.matches('button, [role="button"]')
            ? activeEl
            : activeEl.closest<HTMLElement>('button, [role="button"]');
          focusedBtn?.blur();
        }
        e.preventDefault();
        clearPlayerActionRef.current();
        keysRef.current.add(k);
        pathQueueRef.current = [];
        pendingHotspotRef.current = null;
      } else if (k === 'e' || k === 'enter' || k === ' ') {
        if (e.repeat) return;
        const targetEl = e.target as HTMLElement | null;
        if (
          (k === 'enter' || k === ' ') &&
          targetEl &&
          Boolean(targetEl.closest('button, a, [role="button"]'))
        ) {
          return;
        }
        if (interactNearestRef.current()) {
          e.preventDefault();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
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
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      keysRef.current.clear();
      clearGamepadDirs();
      window.removeEventListener('keydown', onEscapeCapture, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Native Gamepad movement & interaction inside building interiors
  useEffect(() => {
    const unsubscribe = subscribeGamepadFrame((snap) => {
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

      const hasExternalDialog = hasCachedVisibleDialog({
        excludeAttr: 'data-interior-inline-dialog',
      });
      if (
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        activeCameoRef.current ||
        tavernGachaOpenRef.current ||
        magicShopModalTabRef.current ||
        tavernBoardOpenRef.current ||
        logbookModalOpenRef.current ||
        activeNpcDialogRef.current ||
        emoteBarOpenRef.current ||
        hasExternalDialog
      ) {
        clearGamepadDirs();
        return;
      }

      if (snap.justPressed.cancel) {
        if (playerActionRef.current) {
          soundEngine.playClick();
          clearPlayerActionRef.current();
          return;
        }
      }

      if (modalOpenRef.current || emoteBarOpenRef.current) {
        clearGamepadDirs();
        return;
      }

      if (snap.justPressed.confirm) {
        interactNearestRef.current();
      }

      if (snap.justPressed.spell) {
        soundEngine.playClick();
        setEmoteBarOpen((v) => !v);
      }

      const gp = gamepadDirsRef.current;
      const syncDir = (dir: 'left' | 'right' | 'up' | 'down', key: string, active: boolean) => {
        if (active && !gp[dir]) {
          gp[dir] = true;
          clearPlayerActionRef.current();
          pathQueueRef.current = [];
          pendingHotspotRef.current = null;
          keysRef.current.add(key);
        } else if (!active && gp[dir]) {
          gp[dir] = false;
          keysRef.current.delete(key);
        }
      };

      syncDir('left', 'gp_left', snap.moveX < -0.25);
      syncDir('right', 'gp_right', snap.moveX > 0.25);
      syncDir('up', 'gp_up', snap.moveY < -0.35);
      syncDir('down', 'gp_down', snap.moveY > 0.35);
    }, { claimDirectInput: true });

    return () => {
      unsubscribe();
      clearGamepadDirs();
    };
  }, []);

  // Main 60fps Koi-Density Native 1280×720 Render & Physics Loop
  useEffect(() => {
    let rafId = 0;
    let mounted = true;
    let lastTs = performance.now();
    let nearAccum = 0;
    const petFollowMem = createCompanionFollowMemory(-1);

    const computeDialogState = () => {
      const root = interiorRootRef.current;
      const list = getCachedVisibleDialogs(true);
      let isOccluded = false;
      for (let i = 0; i < list.length; i++) {
        const el = list[i];
        if (root && el.contains(root)) continue;
        if (
          el.hasAttribute('data-interior-inline-dialog') ||
          el.matches('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]') ||
          Boolean(el.closest('[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]'))
        ) {
          continue;
        }
        isOccluded = true;
        break;
      }
      return {
        occluded: isOccluded,
        anyDialog: getCachedVisibleDialogs(false).length > 0,
      };
    };
    let { occluded, anyDialog } = computeDialogState();

    const isLoopPaused = () => {
      const flag = document.documentElement.dataset.titleScreenOpen;
      return (
        document.hidden ||
        occluded ||
        flag === 'true' ||
        (flag === undefined && Boolean(document.querySelector('[data-title-screen="furry-town"]')))
      );
    };

    const loop = (now: number) => {
      rafId = 0;
      if (!mounted || isLoopPaused()) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const curId = buildingIdRef.current;
      const curCol = BUILDING_INTERIOR_COLLISIONS[curId];
      const curSpots = effectiveHotspotsRef.current;
      const curMeta = BUILDING_INTERIOR_META[curId];
      const av = avatarRef.current;
      const pt = petRef.current;

      // Expire timed physical actions (via clearPlayerActionRef so avatar always returns to verified walkable ground)
      const curAct = playerActionRef.current;
      if (curAct?.durationMs !== undefined && now - curAct.startedAt >= curAct.durationMs) {
        clearPlayerActionRef.current();
      }
      const activeAction = playerActionRef.current;

      const inputBlocked =
        modalOpenRef.current ||
        emoteBarOpenRef.current ||
        document.documentElement.dataset.titleScreenOpen === 'true' ||
        anyDialog;

      if (inputBlocked) {
        if (keysRef.current.size > 0) keysRef.current.clear();
        clearGamepadDirs();
        if (pathQueueRef.current.length > 0) pathQueueRef.current = [];
        if (pendingHotspotRef.current) pendingHotspotRef.current = null;
        clearPendingDialogTimer();
        av.moving = false;
      }

      // Movement & A* pathing
      if (activeAction) {
        av.x = activeAction.x;
        av.y = activeAction.y;
        av.facing = activeAction.facing;
        av.moving = false;
      } else if (!inputBlocked) {
        let vx = 0;
        let vy = 0;
        const keys = keysRef.current;
        if (keys.has('a') || keys.has('arrowleft') || keys.has('gp_left')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright') || keys.has('gp_right')) vx += 1;
        if (keys.has('w') || keys.has('arrowup') || keys.has('gp_up')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown') || keys.has('gp_down')) vy += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy) || 1;
          const speed = 120 * dt;
          const moved = moveWithCollision(av.x, av.y, (vx / len) * speed, (vy / len) * speed, curCol);
          av.x = moved.x;
          av.y = moved.y;
          av.moving = moved.moved;
          if (vx < 0) av.facing = 'left';
          if (vx > 0) av.facing = 'right';
        } else if (pathQueueRef.current.length > 0) {
          const wp = pathQueueRef.current[0]!;
          const dx = wp.x - av.x;
          const dy = wp.y - av.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 4) {
            av.x = wp.x;
            av.y = wp.y;
            pathQueueRef.current.shift();
            av.moving = pathQueueRef.current.length > 0;
            if (pathQueueRef.current.length === 0 && pendingHotspotRef.current) {
              const spot = pendingHotspotRef.current;
              pendingHotspotRef.current = null;
              activateHotspotRef.current(spot);
            }
          } else {
            const speed = Math.min(dist, 126 * dt);
            const moved = moveWithCollision(
              av.x,
              av.y,
              (dx / dist) * speed,
              (dy / dist) * speed,
              curCol
            );
            av.x = moved.x;
            av.y = moved.y;
            av.moving = moved.moved;
            if (dx < -0.5) av.facing = 'left';
            if (dx > 0.5) av.facing = 'right';
            if (!moved.moved) {
              const finalGoal = pathQueueRef.current[pathQueueRef.current.length - 1];
              const reroute = finalGoal
                ? computeWalkPath(av.x, av.y, finalGoal.x, finalGoal.y, curCol, 8)
                : [];
              if (reroute.length > 0 && Math.hypot(reroute[0]!.x - wp.x, reroute[0]!.y - wp.y) > 2) {
                pathQueueRef.current = reroute;
              } else {
                pathQueueRef.current.shift();
                if (pathQueueRef.current.length === 0 && pendingHotspotRef.current) {
                  const spot = pendingHotspotRef.current;
                  pendingHotspotRef.current = null;
                  if (Math.hypot(av.x - spot.walkX, av.y - spot.walkY) < 92) {
                    activateHotspotRef.current(spot);
                  }
                }
              }
            }
          }
        } else {
          av.moving = false;
        }
      } else {
        av.moving = false;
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
          if (isScrollable && (needsInteriorCameraSnapRef.current || becameScrollable)) {
            centerCameraOnPlayerRef.current();
            needsInteriorCameraSnapRef.current = false;
          } else {
            syncInteriorViewportRef.current(true);
          }
        }
      }

      if (av.moving) {
        if (stageEl && m.scrollW > m.clientW + 2) {
          needsInteriorCameraSnapRef.current = false;
          const targetLeft = Math.max(
            0,
            Math.min(m.maxScroll, (av.x / INTERIOR_W) * m.scrollW - m.clientW / 2)
          );
          const diff = targetLeft - m.scrollL;
          if (Math.abs(diff) > 0.5) {
            const alpha = Math.min(1, 1 - Math.exp(-9 * dt));
            const nextScrollL = Math.max(0, Math.min(m.maxScroll, m.scrollL + diff * alpha));
            stageEl.scrollLeft = nextScrollL;
            m.scrollL = nextScrollL;
            syncInteriorViewportRef.current(false);
          }
        }
        soundEngine.playFootstep('wood');
      } else if (stageEl && m.scrollW > m.clientW + 2 && needsInteriorCameraSnapRef.current) {
        centerCameraOnPlayerRef.current();
        needsInteriorCameraSnapRef.current = false;
      }

      // Smooth collision-aware companion pet follow (Schmitt-trigger hysteresis + speed matching + throttled A*)
      stepCompanionPetFollow(
        pt,
        { x: av.x, y: av.y, facing: av.facing, moving: av.moving, speed: 84 },
        curCol,
        petFollowMem,
        {
          offsetX: 26,
          offsetY: 4,
          maxSpeed: 96,
          dtSec: dt,
          nowMs: now,
          idleState: petBubbleRef.current && now < petBubbleRef.current.until ? 'happy' : 'idle',
          usePathfinding: true,
          gridStep: 8,
          fallback: { x: curMeta.petSpawnX, y: curMeta.petSpawnY },
        }
      );

      // Periodic nearby hotspot highlight check
      nearAccum += dt;
      if (nearAccum >= 0.14) {
        nearAccum = 0;
        let near: string | null = null;
        let best = INTERIOR_INTERACT_RADIUS;
        for (const sp of curSpots) {
          const d = Math.hypot(av.x - sp.walkX, av.y - sp.walkY);
          if (d < best) {
            best = d;
            near = sp.id;
          }
        }
        nearbyIdRef.current = near;
        setNearbyId((prev) => (prev === near ? prev : near));
      }

      if (activeEmoteRef.current && now >= activeEmoteRef.current.expiresAt) {
        activeEmoteRef.current = null;
      }
      const bubbleText =
        petBubbleRef.current && now < petBubbleRef.current.until ? petBubbleRef.current.text : null;

      vfxRef.current.update(dt, activeAction);

      // Render 2× native 1280×720 pixel art canvas
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx && ctx.canvas.width > 0 && ctx.canvas.height > 0) {
          const reducedMotion = isPixelcoreReducedMotion();
          const fxTimeMs = reducedMotion ? 0 : now;
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          renderBuildingInteriorScene(ctx, {
            buildingId: curId,
            timeMs: fxTimeMs,
            skyMode: skyModeRef.current,
            playerX: av.x,
            playerY: av.y,
            playerFacing: av.facing,
            playerMoving: av.moving,
            character: characterRef.current,
            petX: pt.x,
            petY: pt.y,
            petFacing: pt.facing,
            petState: pt.state,
            pet: petConfigRef.current,
            petBubbleText: bubbleText,
            activeEmote: activeEmoteRef.current,
            hoveredId: hoveredIdRef.current,
            suppressNpcNameplateId: hoveredIdRef.current ?? nearbyIdRef.current,
            playerAction: activeAction,
            chalkFoxDrawn: chalkFoxDrawnRef.current,
            tavernPatrons: tavernPatronsRef.current,
            absentInteriorNpcs: absentInteriorNpcsRef.current,
          });
          ctx.save();
          try {
            ctx.imageSmoothingEnabled = false;
            vfxRef.current.render(ctx, fxTimeMs / 1000);
          } finally {
            ctx.restore();
          }
        }
      }

      if (mounted && !isLoopPaused() && !rafId) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const syncLoopPauseState = () => {
      if (!mounted) return;
      ({ occluded, anyDialog } = computeDialogState());
      if (isLoopPaused()) {
        if (keysRef.current.size > 0) keysRef.current.clear();
        clearGamepadDirs();
        if (pathQueueRef.current.length > 0) pathQueueRef.current = [];
        if (pendingHotspotRef.current) pendingHotspotRef.current = null;
        clearPendingDialogTimer();
        avatarRef.current.moving = false;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(loop);
      }
    };

    document.addEventListener('visibilitychange', syncLoopPauseState);
    window.addEventListener('furrytown:title-screen-changed', syncLoopPauseState);
    const unsubVisibleDialogs = subscribeVisibleDialogs(syncLoopPauseState);
    if (!isLoopPaused()) {
      rafId = window.requestAnimationFrame(loop);
    }
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', syncLoopPauseState);
      window.removeEventListener('furrytown:title-screen-changed', syncLoopPauseState);
      unsubVisibleDialogs();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }, []);

  // Click-to-walk on room floor + pat companion pet
  const handleGroundClick = (e: React.MouseEvent<SVGRectElement>) => {
    if (isSceneClickBlocked()) {
      return;
    }
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const x = ((e.clientX - r.left) / r.width) * INTERIOR_W;
    const y = ((e.clientY - r.top) / r.height) * INTERIOR_H;

    // Pat pet!
    const pt = petRef.current;
    if (Math.hypot(x - pt.x, y - (pt.y - 10)) < 22) {
      soundEngine.playCatMeow();
      const lines = meta.petLines;
      petBubbleRef.current = {
        text: lines[Math.floor(Math.random() * lines.length)]!,
        until: performance.now() + 3400,
      };
      vfxRef.current.spawnHeartBurst(pt.x, pt.y, 6, '摸摸头～');
      koiRef.current?.burst(x / INTERIOR_W, y / INTERIOR_H, '#f472b6', { count: 14, withPaw: true });
      return;
    }

    // Auto stand-up on empty-floor click!
    clearPlayerAction();
    const tx = Math.max(36, Math.min(INTERIOR_W - 36, x));
    const ty = Math.max(meta.walkFloorMinY, Math.min(INTERIOR_H - 16, y));
    pendingHotspotRef.current = null;
    const av = avatarRef.current;
    const path = computeWalkPath(av.x, av.y, tx, ty, collisionMap, 8);
    if (path.length > 0) {
      pathQueueRef.current = path;
    }
  };

  const triggerEmote = (id: PlayerEmoteId) => {
    soundEngine.playClick();
    const now = performance.now();
    activeEmoteRef.current = {
      id,
      startedAt: now,
      expiresAt: now + PLAYER_EMOTE_DURATION_MS,
    };
    setEmoteBarOpen(false);
  };

  const handleTriggerInteriorCameo = useCallback(
    (kind: 'ramen' | 'tavern' | 'magic_shop') => {
      if (kind === 'tavern') {
        soundEngine.playTavernClink();
      } else if (kind === 'magic_shop') {
        soundEngine.playMagicSparkle();
      }
      const res =
        kind === 'magic_shop'
          ? triggerFriendCameo('rainy_magic_bookstore_eavesdrop', {
              secretConditionMet:
                skyModeRef.current === 'night' ||
                livingSnapshot.dialogueContext?.weather === 'rain',
            })
          : triggerFriendCameo(
              kind === 'ramen' ? 'ramen_rfcui_ramian_duo' : 'tavern_mingsu_lingxun_toast'
            );
      setActiveNpcDialog(null);
      setTavernBoardOpen(false);
      setMagicShopModalTab(null);
      setActiveCameo(res);
      setCoins(getTownHoneyCoins());
    },
    [livingSnapshot.dialogueContext?.weather]
  );

  const cycleNpcLine = () => {
    if (!activeNpcDialog) return;
    soundEngine.playClick();
    const nextIdx = (activeNpcDialog.lineIdx + 1) % activeNpcDialog.npc.lines.length;
    setActiveNpcDialog({
      ...activeNpcDialog,
      text: activeNpcDialog.npc.lines[nextIdx]!,
      lineIdx: nextIdx,
    });
  };

  const musicOn =
    buildingId === 'magic_shop_interior'
      ? !bardBgmStatus.muted
      : !bgmStatus.muted && bgmStatus.playing;
  const pxTheme =
    buildingId === 'barn' || buildingId === 'windmill'
      ? 'cabin'
      : buildingId === 'ramen_interior'
        ? 'lantern'
        : buildingId === 'magic_shop_interior'
          ? 'dungeon'
          : buildingId === 'seaside_cafe'
          ? 'seaside'
          : buildingId === 'lighthouse_interior'
            ? 'lighthouse'
            : buildingId === 'school_interior'
              ? 'school'
              : buildingId === 'zhaosheng_interior'
                ? 'zhaosheng'
                : buildingId === 'tavern_interior'
                  ? 'tavern'
                  : 'fortress';
  const residentSummary =
    buildingId === 'tavern_interior'
      ? tavernPatrons.map((n) => n.shortName).join(' · ')
      : npcs.map((n) => n.shortName).join(' · ');

  // Hide all in-world hover/proximity SVG tags while an interior dialog or overlay is open so tooltips never bleed through behind modals
  const interiorOverlayOpen = Boolean(
    activeNpcDialog ||
      activeCameo ||
      logbookModalOpen ||
      tavernBoardOpen ||
      tavernGachaOpen ||
      magicShopModalTab ||
      emoteBarOpen
  );

  const backdropDownRef = useRef(false);
  const handleBackdropMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    backdropDownRef.current =
      e.button === 0 &&
      e.target === e.currentTarget &&
      !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]');
  };
  const handleBackdropClick = (
    e: React.MouseEvent<HTMLDivElement>,
    onClose: () => void
  ) => {
    const startedOnBackdrop = backdropDownRef.current;
    backdropDownRef.current = false;
    if (
      startedOnBackdrop &&
      e.target === e.currentTarget &&
      !e.currentTarget.querySelector('.px-modal[data-px-fullscreen="true"]')
    ) {
      onClose();
    }
  };

  useEffect(() => {
    backdropDownRef.current = false;
  }, [interiorOverlayOpen, logbookModalOpen, tavernBoardOpen, tavernGachaOpen, magicShopModalTab]);

  useEffect(() => {
    if (interiorOverlayOpen) {
      setHoveredId(null);
    }
  }, [interiorOverlayOpen]);

  // Hide prop tag while seated/sipping so floating labels NEVER cover the seated character's face!
  // Also skip static overhead SVG tags for NPCs (they already have a crisp canvas nameplate below
  // their feet) unless hovered or nearby so there is never duplicate floating text!
  const visibleTags =
    interiorOverlayOpen || playerAction?.kind === 'greet'
      ? []
      : hotspots.filter((sp) => {
          if (
            playerAction?.propId === sp.id &&
            (playerAction.kind === 'sit' ||
              playerAction.kind === 'sip_tea' ||
              playerAction.kind === 'warm_hands' ||
              playerAction.kind === 'telescope_peek' ||
              playerAction.kind === 'dance_groove')
          ) {
            return false;
          }
        const isHover = hoveredId === sp.id;
        const isNear = nearbyId === sp.id;
        if (sp.kind === 'npc') {
          return isHover || isNear;
        }
        return showAllTags || isHover || isNear;
      });

  return (
    <div
      ref={interiorRootRef}
      data-px-theme={pxTheme}
      className="game-no-select relative h-full w-full overflow-hidden"
      style={{ backgroundColor: meta.bgHex }}
    >
      {/* ========== RESPONSIVE 16:9 STAGE (DESKTOP/TABLET/LANDSCAPE ZERO-CROP + PORTRAIT PAN) ========== */}
      <div
        ref={stageScrollRef}
        className="no-scrollbar touch-pan-x-smooth relative flex h-full w-full items-center overflow-x-auto overflow-y-hidden md:justify-center md:overflow-hidden [@media(orientation:landscape)]:justify-center [@media(orientation:landscape)]:overflow-hidden"
      >
        <div
          className={`world-stage-fullbleed relative aspect-video h-full w-[calc(100dvh*16/9)] shrink-0 md:h-auto md:w-[min(100vw,calc(100dvh*16/9))] md:border-y ${meta.borderClass} md:shadow-[0_0_32px_rgba(0,0,0,0.7)] [@media(orientation:landscape)]:h-auto [@media(orientation:landscape)]:w-[min(100vw,calc(100dvh*16/9))]`}
        >
          <canvas
            ref={canvasRef}
            width={INTERIOR_W * 2}
            height={INTERIOR_H * 2}
            data-webgl2-scene="cozy_indoor"
            onContextMenu={(e) => e.preventDefault()}
            className="pixel-art block h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Interactive 640×360 SVG Hitboxes & Floating Tags */}
          <svg
            viewBox="0 0 640 360"
            preserveAspectRatio="none"
            onContextMenu={(e) => e.preventDefault()}
            className="game-no-select absolute inset-0 h-full w-full"
          >
            {/* Walkable indoor floor + pet pat target */}
            <rect
              x="0"
              y="214"
              width="640"
              height="146"
              fill="transparent"
              onClick={handleGroundClick}
              className="cursor-pointer"
            />

            {/* Hotspot Hitboxes (Props, Interior NPCs, Exit Door) */}
            {hotspots.map((sp) => (
              <rect
                key={sp.id}
                x={sp.x}
                y={sp.y}
                width={sp.w}
                height={sp.h}
                rx="4"
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(sp.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === sp.id ? null : prev))}
                onClick={(e) => {
                  e.stopPropagation();
                  handleHotspotClick(sp);
                }}
              />
            ))}

            {/* Floating Compact SVG Tags (auto-hidden when seated/sipping on that prop!) */}
            {visibleTags.map((sp) => {
              if (
                visWorldX.clipped &&
                (sp.tagX < visWorldX.min + 4 || sp.tagX > visWorldX.max - 4)
              ) {
                return null;
              }
              const isNear = nearbyId === sp.id;
              const isHover = hoveredId === sp.id;
              const isFocused = isHover || (!hoveredId && isNear);
              const useDetail = isFocused && (!showAllTags || sp.kind === 'npc');
              const titleText = stripLeadingEmoji(useDetail ? sp.label : sp.shortLabel);
              const hintText = stripLeadingEmoji(isNear ? '按 E / 点击互动' : sp.subLabel);

              const titleFs = useDetail ? 4.8 : 4.5;
              const hintFs = 3.8;
              const boxW = Math.min(
                useDetail ? 96 : 72,
                Math.max(
                  measureCompactTagWidth(titleText, titleFs) + 6,
                  useDetail ? measureCompactTagWidth(hintText, hintFs) + 4 : 0
                )
              );
              const boxH = useDetail ? 14.2 : 9.0;
              const cxMin = visWorldX.clipped ? visWorldX.min + boxW / 2 + 6 : boxW / 2 + 5;
              const cxMax = visWorldX.clipped
                ? visWorldX.max - boxW / 2 - 6
                : INTERIOR_W - boxW / 2 - 5;
              const cx =
                cxMin <= cxMax
                  ? Math.max(cxMin, Math.min(cxMax, sp.tagX))
                  : (visWorldX.min + visWorldX.max) / 2;
              const targetTagY =
                sp.kind === 'exit' && visWorldX.clipped ? Math.min(296, sp.tagY) : sp.tagY;
              const ty = Math.max(6, Math.min(INTERIOR_H - boxH - 6, targetTagY));
              const accentCol = isFocused ? sp.accent : meta.accentHex;
              const dotX = cx - boxW / 2 + 4.4;
              const dotY = ty + (useDetail ? 4.6 : boxH / 2);

              return (
                <g
                  key={`tag-${sp.id}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(sp.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === sp.id ? null : prev))}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleHotspotClick(sp, true);
                  }}
                >
                  <rect
                    x={cx - boxW / 2 + 0.9}
                    y={ty + 1.1}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill="#080c18"
                    opacity="0.58"
                  />
                  <rect
                    x={cx - boxW / 2}
                    y={ty}
                    width={boxW}
                    height={boxH}
                    rx="0"
                    fill="#14182b"
                    fillOpacity={isFocused ? '0.96' : '0.86'}
                    stroke={accentCol}
                    strokeWidth={isFocused ? '1.05' : '0.65'}
                  />
                  {/* Crisp 4x4 pixel diamond accent dot */}
                  <polygon
                    points={`${dotX},${dotY - 2} ${dotX + 2},${dotY} ${dotX},${dotY + 2} ${dotX - 2},${dotY}`}
                    fill={accentCol}
                    shapeRendering="crispEdges"
                  />
                  <rect
                    x={dotX - 0.65}
                    y={dotY - 0.65}
                    width={1.3}
                    height={1.3}
                    fill="#fef9c3"
                    shapeRendering="crispEdges"
                  />
                  <polygon
                    points={`${cx - 2.3},${ty + boxH} ${cx + 2.3},${ty + boxH} ${cx},${ty + boxH + 2.7}`}
                    fill={accentCol}
                  />
                  <text
                    x={cx + 2.2}
                    y={ty + (useDetail ? 6.0 : 5.9)}
                    textAnchor="middle"
                    fontSize={titleFs}
                    fontWeight="800"
                    fill="#fef9c3"
                    style={{ userSelect: 'none' }}
                  >
                    {titleText}
                  </text>
                  {useDetail && (
                    <text
                      x={cx}
                      y={ty + 11.4}
                      textAnchor="middle"
                      fontSize={hintFs}
                      fontWeight="700"
                      fill={isNear ? '#67e8f9' : '#cbd5e1'}
                      style={{ userSelect: 'none' }}
                    >
                      {hintText}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* ========== KOI-DENSITY PARTICLE BURST OVERLAY ========== */}
      <KoiParticleOverlay ref={koiRef} zIndexClass="z-40" />

      {/* ========== PORTRAIT-MOBILE EDGE PAN CHEVRONS ========== */}
      {!activeNpcDialog &&
        !activeCameo &&
        !logbookModalOpen &&
        !tavernBoardOpen &&
        !tavernGachaOpen &&
        !magicShopModalTab &&
        !emoteBarOpen &&
        canPan.left && (
          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playClick();
              panInteriorBy(-1);
            }}
            aria-label="向左滑动查看场景"
            className="px-btn fixed top-1/2 left-[max(0.35rem,var(--safe-left))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
          >
            ‹
          </button>
        )}
      {!activeNpcDialog &&
        !activeCameo &&
        !logbookModalOpen &&
        !tavernBoardOpen &&
        !tavernGachaOpen &&
        !magicShopModalTab &&
        !emoteBarOpen &&
        canPan.right && (
          <button
            type="button"
            onClick={(e) => {
              blurOnMouseClick(e);
              soundEngine.playClick();
              panInteriorBy(1);
            }}
            aria-label="向右滑动查看场景"
            className="px-btn fixed top-1/2 right-[max(0.35rem,var(--safe-right))] z-20 -translate-y-1/2 !min-h-[38px] !min-w-[30px] !px-1.5 text-lg leading-none font-black opacity-90 shadow-md md:hidden [@media(orientation:landscape)]:hidden"
          >
            ›
          </button>
        )}

      {/* ========== BOTTOM-RIGHT ACTION / INTERACT CONTROL BAR ========== */}
      {!activeNpcDialog &&
        !activeCameo &&
        !logbookModalOpen &&
        !tavernBoardOpen &&
        !tavernGachaOpen &&
        !magicShopModalTab && (
          <div className="px-hud-bar fixed right-[max(0.75rem,var(--safe-right))] bottom-[max(0.75rem,var(--safe-bottom))] z-20 inline-flex [@media(max-height:460px)]:right-[max(0.5rem,var(--safe-right))] [@media(max-height:460px)]:bottom-[max(0.5rem,var(--safe-bottom))]">
            <button
              type="button"
              onClick={(e) => {
                blurOnMouseClick(e);
                soundEngine.playClick();
                setEmoteBarOpen((v) => !v);
              }}
              data-active={emoteBarOpen ? 'true' : undefined}
              title="角色动作 & 表情"
              aria-label="角色动作与表情"
              aria-expanded={emoteBarOpen}
              className="px-btn gap-1 px-2 max-md:!min-h-[34px]"
            >
              <PixelUiIcon name="emote" size={14} />
              <span className="text-[11px] font-black">动作</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                blurOnMouseClick(e);
                soundEngine.playClick();
                interactNearestRef.current();
              }}
              className="px-btn !min-h-[34px] px-3 md:!hidden"
            >
              <span>互动</span>
            </button>
          </div>
        )}

      {/* ========== BOTTOM-CENTER PHYSICAL ACTION PILL ========== */}
      {!activeNpcDialog && !activeCameo && !logbookModalOpen && playerAction && (
        <div
          data-gamepad-scope="modal"
          className="pointer-events-none fixed bottom-[max(1rem,var(--safe-bottom))] left-1/2 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center justify-center max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.5rem+var(--safe-bottom))] [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)]"
        >
          <div className="px-hud-bar pointer-events-auto max-w-full flex-wrap justify-center gap-1.5 px-3 py-1.5">
            <PixelUiIcon name="sparkle" size={12} />
            <span className="min-w-0 max-w-full truncate text-xs font-black whitespace-nowrap text-[var(--px-fg)]">
              {stripLeadingEmoji(playerAction.label)}
            </span>
            {buildingId === 'ramen_interior' &&
              (playerAction.propId === 'ramenStool' ||
                playerAction.propId === 'bobaCounter' ||
                playerAction.propId === 'lanternCorner') && (
                <button
                  type="button"
                  onClick={() => handleTriggerInteriorCameo('ramen')}
                  className="px-btn px-btn-accent inline-flex items-center gap-1"
                >
                  <PixelUiIcon name="sparkle" size={12} />
                  <span>星辉控温彩蛋</span>
                </button>
              )}
            {buildingId === 'tavern_interior' &&
              (playerAction.propId === 'tavernBar' ||
                playerAction.propId === 'tavernTable' ||
                playerAction.propId === 'tavernHearth') && (
                <button
                  type="button"
                  onClick={() => handleTriggerInteriorCameo('tavern')}
                  className="px-btn px-btn-accent inline-flex items-center gap-1"
                >
                  <PixelUiIcon name="crown" size={12} />
                  <span>午夜碰杯彩蛋</span>
                </button>
              )}
            {buildingId === 'magic_shop_interior' &&
              (playerAction.propId === 'fortuneOrb' || playerAction.propId === 'bardStage') && (
                <button
                  type="button"
                  onClick={() => handleTriggerInteriorCameo('magic_shop')}
                  className="px-btn px-btn-accent inline-flex items-center gap-1"
                >
                  <PixelUiIcon name="rain" size={12} />
                  <span>魔导书架彩蛋</span>
                </button>
              )}
            {playerAction.secondaryLabel && (
              <button
                type="button"
                onClick={handleSecondaryAction}
                className="px-btn px-btn-accent"
              >
                {stripLeadingEmoji(playerAction.secondaryLabel)}
              </button>
            )}
            {playerAction.durationMs === undefined && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  clearPlayerAction();
                }}
                className="px-btn"
              >
                起身
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========== WELCOME / FEEDBACK TOAST BANNER ========== */}
      {toastMsg && !activeNpcDialog && !logbookModalOpen && (
        <div
          className={`pointer-events-none fixed left-1/2 z-[46] w-[min(calc(100%-1.5rem),460px)] -translate-x-1/2 [@media(max-height:460px)]:max-w-[min(calc(100%-1.5rem),460px)] ${
            playerAction && !activeCameo
              ? 'bottom-[max(4.25rem,calc(var(--safe-bottom)+3.4rem))] max-md:bottom-[calc(10.5rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(6.75rem+var(--safe-bottom))]'
              : 'bottom-[max(1rem,var(--safe-bottom))] max-md:bottom-[calc(7.25rem+var(--safe-bottom))] [@media(max-height:460px)]:!bottom-[calc(3.75rem+var(--safe-bottom))]'
          }`}
        >
          <div className="px-hud-bar w-full justify-center px-3.5 py-2 text-center text-xs font-black text-[var(--px-fg)] [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 [@media(max-height:460px)]:text-[11px]">
            {stripLeadingEmoji(toastMsg)}
          </div>
        </div>
      )}

      {/* ========== SLIM SINGLE-ROW TOP HUD (MOBILE & DESKTOP) ========== */}
      <div className="pointer-events-none fixed top-[max(0.5rem,var(--safe-top))] right-[max(0.5rem,var(--safe-right))] left-[max(0.5rem,var(--safe-left))] z-20 flex items-center justify-between gap-1.5 md:top-[max(0.75rem,var(--safe-top))] md:right-[max(0.75rem,var(--safe-right))] md:left-[max(0.75rem,var(--safe-left))] [@media(max-height:460px)]:top-[max(0.375rem,var(--safe-top))]">
        <div className="px-hud-bar pointer-events-auto min-w-0 overflow-hidden max-sm:gap-0.5 max-sm:px-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.playDoorOpen();
              onExit();
            }}
            title={`走出建筑 · 返回${meta.returnZoneLabel}`}
            className="px-btn"
          >
            <PixelUiIcon name="door" size={14} />
            <span>出门</span>
          </button>

          {onOpenMap && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onOpenMap();
              }}
              title="世界地图"
              className="px-btn"
            >
              <PixelUiIcon name="map" size={14} />
              <span>地图</span>
            </button>
          )}

          <span
            title={residentSummary ? `${meta.name} · 常驻：${residentSummary}` : meta.name}
            className="px-plate min-w-0 overflow-hidden max-sm:px-1"
          >
            <span className="hidden min-[410px]:inline-flex min-w-0 items-center gap-1 truncate">
              <PixelUiIcon name="hall" size={13} />
              <span className="truncate">{meta.shortName}</span>
            </span>
            <span className="hidden min-[410px]:inline shrink-0 opacity-45">·</span>
            <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
              <PixelUiIcon name="honey" size={13} />
              <span className="tabular-nums">{coins}</span>
            </span>
          </span>
        </div>

        <div className="px-hud-bar pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowAllTags((v) => !v);
            }}
            data-active={showAllTags ? 'true' : undefined}
            title={showAllTags ? '隐藏室内标签' : '显示室内标签'}
            aria-label={showAllTags ? '隐藏室内标签' : '显示室内标签'}
            className="px-btn px-btn-icon"
          >
            <PixelUiIcon name="compass" size={14} />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setEmoteBarOpen((v) => !v);
            }}
            data-active={emoteBarOpen ? 'true' : undefined}
            title="角色气泡表情"
            aria-label="角色气泡表情"
            className="px-btn px-btn-icon"
          >
            <PixelUiIcon name="emote" size={14} />
          </button>

          {buildingId === 'tavern_interior' && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTavernBoardOpen(true);
              }}
              title="点击查看凌巽实时行踪、酒馆酒客与每日冒险者委托"
              className="px-btn hidden max-w-[220px] items-center gap-1 truncate px-2 py-1 text-[10px] font-black text-teal-200 sm:inline-flex"
            >
              <PixelUiIcon name="compass" size={12} />
              <span className="truncate">{stripLeadingEmoji(livingSnapshot.lingxunStatusLabel)}</span>
            </button>
          )}

          {buildingId === 'magic_shop_interior' && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setMagicShopModalTab('bard');
              }}
              title="点击找 RF崔铭哲 切换店铺吟唱背景音乐"
              className="px-btn hidden max-w-[180px] items-center gap-1 truncate px-2 py-1 text-[10px] font-black text-emerald-200 sm:inline-flex"
            >
              <PixelUiIcon name="music" size={13} />
              <span className="truncate">{bardBgmStatus.title}</span>
            </button>
          )}

          <button
            type="button"
            data-bgm-mute-toggle="true"
            onClick={() => {
              if (buildingId === 'magic_shop_interior') {
                const nextMuted = !bardBgmStatus.muted;
                setMagicShopBardMuted(nextMuted);
                if (worldBgmEngine.getStatus().muted !== nextMuted) {
                  worldBgmEngine.setMuted(nextMuted);
                }
              } else {
                if (!bgmStatus.muted && bgmStatus.paused) {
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
              }
            }}
            data-active={musicOn ? 'true' : undefined}
            title={
              buildingId === 'magic_shop_interior'
                ? musicOn
                  ? '静音 RF 吟唱音乐'
                  : '开启 RF 吟唱音乐'
                : musicOn
                  ? '静音背景音乐'
                  : '开启背景音乐'
            }
            aria-label={musicOn ? '静音背景音乐' : '开启背景音乐'}
            className="px-btn px-btn-icon"
          >
            <PixelUiIcon
              name={musicOn ? 'music' : 'mute'}
              size={14}
              className={musicOn ? '' : 'opacity-75'}
            />
          </button>
        </div>
      </div>

      {/* ========== QUICK EMOTE PICKER POPOVER ========== */}
      {emoteBarOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="角色气泡表情"
            data-interior-inline-dialog="true"
            data-px-theme={pxTheme}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-end justify-center bg-black/35 md:items-start md:justify-end md:pt-[max(4rem,calc(var(--safe-top)+3.25rem))] md:pr-[max(1rem,var(--safe-right))]"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setEmoteBarOpen(false))}
          >
            <div
              data-no-fullscreen="true"
              className="px-modal max-h-[calc(100%-16px)] w-full max-w-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-modal-head shrink-0 flex-nowrap gap-2">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name="emote" size={14} className="shrink-0" />
                  <span className="truncate">角色气泡表情</span>
                </span>
                <button
                  type="button"
                  onClick={() => setEmoteBarOpen(false)}
                  aria-label="关闭"
                  className="px-close shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto flex flex-wrap gap-1.5 p-3">
                {PLAYER_EMOTES.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => triggerEmote(em.id)}
                    className="px-btn gap-1"
                  >
                    <PixelUiIcon name={getPlayerEmoteIconName(em.id)} size={13} />
                    <span>{em.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ========== EXCLUSIVE INTERIOR NPC DIALOGUE MODAL ========== */}
      {activeNpcDialog &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeNpcDialog.npc.name}
            data-interior-inline-dialog="true"
            data-px-theme={pxTheme}
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-end justify-center bg-black/68 sm:items-center [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setActiveNpcDialog(null))}
          >
            <div
              data-no-fullscreen="true"
              className="px-modal max-h-full w-full max-w-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-modal-head shrink-0 flex-nowrap items-start gap-2 sm:items-center [@media(max-height:480px)]:!px-2.5 [@media(max-height:480px)]:!py-1">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <PixelUiIcon name="paw" size={16} className="shrink-0" />
                    <span className="truncate text-sm font-black">
                      {activeNpcDialog.npc.name}
                    </span>
                  </span>
                  <span
                    title={activeNpcDialog.npc.title}
                    className="px-plate max-w-full min-w-0 !whitespace-normal text-[10px] leading-snug"
                  >
                    {activeNpcDialog.npc.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNpcDialog(null)}
                  aria-label="关闭"
                  className="px-close shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-4 text-[var(--px-fg)] [@media(max-height:480px)]:space-y-1.5 [@media(max-height:480px)]:p-2">
                {activeNpcDialog.dailyGiftEarned > 0 && (
                  <div className="px-card flex items-center gap-1.5 border-[var(--px-accent)] px-3 py-1.5 text-xs font-black [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px]">
                    <PixelUiIcon name="sparkle" size={13} />
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <span>每日首次问候礼：获赠 +{activeNpcDialog.dailyGiftEarned}</span>
                      <PixelUiIcon name="honey" size={12} />
                      <span>蜜罐币！</span>
                    </span>
                  </div>
                )}

                <div className="px-card flex items-start gap-3 p-3 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:p-1.5">
                  <PixelPortrait
                    npcId={activeNpcDialog.npc.id}
                    speakerName={activeNpcDialog.npc.name}
                    expression={activeNpcDialog.expression}
                    dialogueText={activeNpcDialog.text}
                    size="lg"
                    tone="wood"
                    className="[@media(max-height:480px)]:!h-12 [@media(max-height:480px)]:!w-12"
                  />
                  <p className="min-w-0 flex-1 text-sm leading-relaxed font-bold [@media(max-height:480px)]:text-xs [@media(max-height:480px)]:leading-snug">
                    「<PixelTypewriterText text={activeNpcDialog.text} speakerId={activeNpcDialog.npc.id} />」
                  </p>
                </div>

                <FriendGiftBar
                  npcId={activeNpcDialog.npc.id}
                  onGiftGiven={(res) => {
                    setCoins(getTownHoneyCoins());
                    setActiveNpcDialog((prev) =>
                      prev
                        ? {
                            ...prev,
                            text: res.replyText,
                            expression: res.leveledUp ? 'surprised' : 'happy',
                          }
                        : prev
                    );
                  }}
                />
              </div>

              <div className="shrink-0 border-t border-[var(--px-card-border)]/40 px-4 py-2.5 text-[var(--px-fg)] [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {buildingId === 'ramen_interior' && (
                      <button
                        type="button"
                        onClick={() => handleTriggerInteriorCameo('ramen')}
                        className="px-btn px-btn-accent inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs"
                      >
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>星辉控温彩蛋</span>
                      </button>
                    )}

                    {buildingId === 'tavern_interior' && (
                      <button
                        type="button"
                        onClick={() => handleTriggerInteriorCameo('tavern')}
                        className="px-btn px-btn-accent inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs"
                      >
                        <PixelUiIcon name="crown" size={12} />
                        <span>午夜碰杯彩蛋</span>
                      </button>
                    )}

                    {buildingId === 'magic_shop_interior' && (
                      <button
                        type="button"
                        onClick={() => handleTriggerInteriorCameo('magic_shop')}
                        className="px-btn px-btn-accent inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs"
                      >
                        <PixelUiIcon name="rain" size={12} />
                        <span>魔导书架彩蛋</span>
                      </button>
                    )}

                    {activeNpcDialog.npc.specialAction && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playSecretUnlock();
                          const specialId = activeNpcDialog.npc.specialAction!.specialId;
                          setActiveNpcDialog(null);
                          if (specialId === 'rf_magic_shop') {
                            setMagicShopModalTab('shop');
                          } else if (onTriggerSpecial) {
                            onTriggerSpecial(specialId);
                          }
                        }}
                        className="px-btn px-btn-accent inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs"
                      >
                        <PixelUiIcon name="sparkle" size={12} />
                        <span>{stripLeadingEmoji(activeNpcDialog.npc.specialAction.label)}</span>
                      </button>
                    )}
                  </div>

                  <div className="ml-auto flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={cycleNpcLine}
                      className="px-btn inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs"
                    >
                      <PixelUiIcon name="emote" size={13} />
                      <span>继续聊聊</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setActiveNpcDialog(null);
                      }}
                      className="px-btn shrink-0 whitespace-nowrap px-3 py-1.5 text-xs"
                    >
                      再见
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ========== RF CUI MINGZHE MAGIC SHOP & BARD HEAL MODAL ========== */}
      {magicShopModalTab &&
        typeof document !== 'undefined' &&
        createPortal(
          <RfMagicShopModal
            initialTab={magicShopModalTab}
            onClose={() => setMagicShopModalTab(null)}
            onCoinsChange={(nextCoins) => setCoins(nextCoins)}
            onCastVfx={(text, color, isHealSong) => {
              const tx = isHealSong ? 356 : 168;
              const ty = isHealSong ? 210 : 210;
              vfxRef.current.spawnSparkBurst(tx, ty, color, isHealSong ? 22 : 16, text);
              koiRef.current?.burst(tx / INTERIOR_W, ty / INTERIOR_H, color, {
                count: isHealSong ? 24 : 16,
              });
            }}
          />,
          document.body
        )}

      {/* ========== WINDWHISPER TAVERN COMMISSION BOARD & LIVING WORLD TRACKER ========== */}
      {tavernBoardOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="风语酒馆委托悬赏板"
            data-interior-inline-dialog="true"
            data-px-theme="cabin"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/65"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setTavernBoardOpen(false))}
          >
            <div
              className="px-modal w-full max-w-lg max-h-[88%]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-modal-head shrink-0 flex-nowrap gap-2">
                <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                  <PixelUiIcon name="notes" size={15} className="shrink-0" />
                  <span className="truncate">风语酒馆 · 委托悬赏板 & 活态客簿</span>
                </div>
                <button
                  type="button"
                  onClick={() => setTavernBoardOpen(false)}
                  aria-label="关闭"
                  className="px-close shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-4 text-[var(--px-fg)]">
              {/* Live Lingxun & Tavern Patrons Status */}
              <div className="px-card space-y-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-black text-amber-900">
                    <PixelUiIcon name="compass" size={13} />
                    <span>
                      此刻小镇活态行踪（{skyMode === 'night' ? '夜晚·酒馆热闹时段' : skyMode === 'sunset' ? '黄昏·陆续入座' : '白天·自由闲逛'}）
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      bumpLivingWorldMood();
                      setLivingSnapshot(getLivingWorldSnapshot(skyMode));
                      showToast('一阵清风拂过风语酒馆，镇民与凌巽各自换了新去处～');
                    }}
                    className="px-btn inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black"
                  >
                    <PixelUiIcon name="sparkle" size={12} />
                    <span>顺风换场</span>
                  </button>
                </div>
                <div className="border border-amber-900/25 bg-teal-50/90 px-2.5 py-1.5 text-xs font-black text-teal-950">
                  {stripLeadingEmoji(livingSnapshot.lingxunStatusLabel)}
                </div>
                <div className="flex flex-wrap items-center gap-1 text-[11px] font-bold text-amber-950/90">
                  <PixelUiIcon name="hall" size={12} />
                  <span>
                    当前在馆内喝酒/看板的客人：
                    {tavernPatrons.length > 0
                      ? tavernPatrons.map((p) => `${p.shortName}(${p.drinkName})`).join('、')
                      : '暂时清静'}
                  </span>
                </div>
              </div>

              {/* 4 Daily Claimable Lingxun Commissions */}
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1 text-xs font-black text-amber-950">
                  <PixelUiIcon name="sword" size={13} />
                  <span>今日冒险者委托（点击接单即领蜜罐币）</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {TAVERN_COMMISSIONS.map((c) => {
                    const done = Boolean(claimedCommissions[c.id]);
                    return (
                      <div key={c.id} className="px-card flex flex-col justify-between gap-1.5 p-2.5">
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-black text-amber-950">{c.title}</span>
                          </div>
                          <div className="mt-0.5 text-[10px] font-bold text-teal-800">
                            {c.rank} · 委托人：{c.poster}
                          </div>
                          <p className="mt-1 text-[10px] leading-snug text-amber-900/90">{c.flavor}</p>
                        </div>
                        <button
                          type="button"
                          disabled={done}
                          onClick={() => {
                            const todayKey = getLocalDateKey();
                            const sessionKey = `${getActiveSlotId()}:${todayKey}:${c.id}`;
                            if (
                              done ||
                              claimingCommissionIdsRef.current.has(c.id) ||
                              sessionClaimedCommissions.has(sessionKey)
                            ) {
                              return;
                            }
                            const freshMap = readClaimedCommissionsForDay(todayKey);
                            if (freshMap[c.id]) {
                              setClaimedCommissions((prev) => ({ ...prev, ...freshMap }));
                              return;
                            }
                            claimingCommissionIdsRef.current.add(c.id);
                            const nextMap = { ...freshMap, [c.id]: true };
                            let prevRaw: string | null = null;
                            try {
                              prevRaw = localStorage.getItem(TAVERN_COMM_STORAGE_KEY);
                            } catch {
                              prevRaw = null;
                            }
                            let persisted = false;
                            try {
                              localStorage.setItem(
                                TAVERN_COMM_STORAGE_KEY,
                                JSON.stringify({ date: todayKey, claimed: nextMap })
                              );
                              persisted = true;
                            } catch {
                              persisted = false;
                            }
                            if (!persisted) {
                              claimingCommissionIdsRef.current.delete(c.id);
                              setClaimedCommissions(freshMap);
                              showToast('本地存储空间已满，今日委托状态未能写入，请清理存储后重试');
                              return;
                            }
                            const credit = tryAddTownHoneyCoins(c.reward, {
                              skipArcadeMultiplier: true,
                            });
                            if (!credit.ok) {
                              try {
                                if (prevRaw === null) {
                                  localStorage.removeItem(TAVERN_COMM_STORAGE_KEY);
                                } else {
                                  localStorage.setItem(TAVERN_COMM_STORAGE_KEY, prevRaw);
                                }
                              } catch {
                                // ignore storage rollback error
                              }
                              claimingCommissionIdsRef.current.delete(c.id);
                              sessionClaimedCommissions.delete(sessionKey);
                              setClaimedCommissions(freshMap);
                              setCoins(credit.coins);
                              showToast('本地存储空间已满，蜜罐币入账失败，已自动回滚今日委托领赏状态');
                              return;
                            }
                            cleanupLegacyTavernCommKeys();
                            sessionClaimedCommissions.add(sessionKey);
                            setClaimedCommissions(nextMap);
                            soundEngine.playBountyStamp();
                            setCoins(credit.coins);
                            vfxRef.current.spawnSparkBurst(548, 166, '#fde047', 16, `完成委托 +${credit.appliedDelta} 蜜罐币！`);
                          }}
                          className={`px-btn inline-flex w-full items-center justify-center gap-1 py-1 text-[10px] font-black tabular-nums ${
                            done ? 'opacity-55' : 'px-btn-accent'
                          }`}
                        >
                          {done ? (
                            <>
                              <PixelUiIcon name="check" size={12} />
                              <span>今日已领赏</span>
                            </>
                          ) : (
                            <>
                              <PixelUiIcon name="notes" size={12} />
                              <span>承接委托 (+{c.reward}</span>
                              <PixelUiIcon name="honey" size={11} />
                              <span>)</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleTriggerInteriorCameo('tavern')}
                    className="px-btn px-btn-accent inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-black"
                  >
                    <PixelUiIcon name="crown" size={13} />
                    <span>午夜碰杯彩蛋</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setTavernBoardOpen(false);
                      setTavernGachaOpen(true);
                    }}
                    className="px-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-black"
                  >
                    <PixelUiIcon name="fortune" size={14} />
                    <span>酒馆角落·幸运扭蛋机</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setTavernBoardOpen(false);
                  }}
                  className="px-btn px-btn-accent px-3.5 py-1.5 text-xs font-black"
                >
                  收起委托板
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* Classic 16-item Gachapon Modal preserved inside Windwhisper Tavern corner */}
      {typeof document !== 'undefined' &&
        createPortal(
          <GachaponModal
            open={tavernGachaOpen}
            onClose={() => {
              setTavernGachaOpen(false);
              setCoins(getTownHoneyCoins());
            }}
          />,
          document.body
        )}

      {/* ========== LIGHTHOUSE NAUTICAL LOGBOOK MODAL ========== */}
      {logbookModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="雾海守夜人航海志"
            data-interior-inline-dialog="true"
            data-px-theme="lighthouse"
            className="pixel-ui-scope safe-modal-pad fixed inset-0 z-[70] flex items-center justify-center bg-black/60"
            onMouseDown={handleBackdropMouseDown}
            onClick={(e) => handleBackdropClick(e, () => setLogbookModalOpen(false))}
          >
            <div
              data-px-theme="lighthouse"
              data-no-fullscreen="true"
              className="px-modal max-h-[calc(100%-16px)] w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-modal-head shrink-0 flex-nowrap gap-2">
                <div className="flex min-w-0 items-center gap-2 text-sm font-black">
                  <PixelUiIcon name="compass" size={15} className="shrink-0" />
                  <span className="truncate">《雾海守夜人航海志》</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLogbookModalOpen(false)}
                  aria-label="关闭"
                  className="px-close shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-4 text-[var(--px-fg)]">
                <p className="px-card p-3 text-xs leading-relaxed font-bold">
                  泛黄的航海羊皮纸上密密麻麻记着潮汐时刻与航标倾角，夹页里留着老海鸥船长「白帆」手绘的星穹罗盘——每当浓雾笼罩绒海，古灯塔顶层的菲涅耳透镜便会映出一段来自旧时光的温暖回声……
                </p>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {onTriggerSpecial && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSecretUnlock();
                        setLogbookModalOpen(false);
                        onTriggerSpecial('lighthouse_mystery');
                      }}
                      className="px-btn px-btn-accent inline-flex items-center gap-1 px-3.5 py-1.5 text-xs"
                    >
                      <PixelUiIcon name="compass" size={13} />
                      <span>探索《雾海灯塔》</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setLogbookModalOpen(false);
                    }}
                    className="px-btn px-3 py-1.5 text-xs"
                  >
                    合上航海志
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {typeof document !== 'undefined' &&
        createPortal(
          <FriendCameoDialogCard
            result={activeCameo}
            onClose={() => {
              setActiveCameo(null);
              setCoins(getTownHoneyCoins());
            }}
          />,
          document.body
        )}
    </div>
  );
}
