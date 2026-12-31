import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import titleKeyArtUrl from '../assets/scenes/furry_town_title_keyart.webp';
import { drawWorldCharacter, drawWorldPet } from '../lib/pixelRenderer';
import {
  SPECIES_OPTIONS,
  type CharacterConfig,
  type PetConfig,
} from '../lib/character';
import type { SkyMode } from './PixelCabinExterior';
import {
  cycleTownSeason,
  getTownSeasonMeta,
  loadTownSeason,
  type TownSeason,
} from '../lib/townSeason';
import { getTownHoneyCoins } from '../lib/townEconomy';
import {
  ALL_STORY_NODES,
  loadMainStoryState,
  MAIN_STORY_CHANGED_EVENT,
} from '../lib/mainStoryScript';
import { loadDungeonClearRecords } from '../lib/dungeonClearRecords';
import {
  FRIEND_BOND_CHANGED_EVENT,
  FRIEND_BOND_IDS,
  getUnlockedFriendKeepsakeIds,
} from '../lib/friendBonding';
import { worldBgmEngine } from '../lib/worldBgm';
import { soundEngine } from '../lib/sound';
import { EDITION } from '../lib/editionConfig';
import {
  WEBGL2_PREFS_EVENT,
  loadWebGL2Prefs,
  saveWebGL2Prefs,
  type WebGL2CrtLevel,
  type WebGL2UserPrefs,
} from '../lib/webgl2/webgl2Config';
import {
  createNewSaveInSlot,
  deleteSaveSlot,
  duplicateSaveSlot,
  getActiveSlotId,
  listSaveSlots,
  switchToSaveSlot,
  type SaveSlotId,
  type SaveSlotSummary,
} from '../lib/saveSlotManager';
import {
  getLastSteamCloudError,
  getSteamBridgeStatus,
  isAppFullscreen,
  pullSteamCloudBackup,
  pushSteamCloudBackup,
  quitDesktopGame,
  subscribeDesktopFullscreenChange,
  toggleAppFullscreen,
  type SteamBridgeStatus,
} from '../lib/steamBridge';
import {
  getConnectedGamepadName,
  subscribeGamepadConnection,
  subscribeGamepadFrame,
} from '../lib/gamepadEngine';
import {
  getFreshVisibleDialogs,
  isElementOccludedByBlockingDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

const NON_BLOCKING_DIALOG_SELECTOR =
  '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]';

function isNonBlockingDialog(el: HTMLElement): boolean {
  return (
    el.matches(NON_BLOCKING_DIALOG_SELECTOR) ||
    Boolean(el.closest(NON_BLOCKING_DIALOG_SELECTOR))
  );
}

const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'image',
  'file',
  'color',
  'hidden',
]);

export interface FurryTownTitleScreenProps {
  character: CharacterConfig;
  pet: PetConfig;
  skyMode: SkyMode;
  suspended?: boolean;
  onCycleSky: () => void;
  onStartGame: (openStudioAfter?: boolean) => void;
  onOpenBackup: () => void;
  onSaveSlotChanged?: () => void;
}

interface TitleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  color: string;
}

function createSeasonalParticles(season: TownSeason): TitleParticle[] {
  const palette =
    season === 'spring'
      ? ['#fbcfe8', '#f9a8d4', '#fff1f2']
      : season === 'summer'
      ? ['#fef08a', '#fde047', '#bbf7d0']
      : season === 'autumn'
      ? ['#fb923c', '#f97316', '#facc15']
      : ['#ffffff', '#e0f2fe', '#bae6fd'];

  const list: TitleParticle[] = [];
  for (let i = 0; i < 30; i++) {
    list.push({
      x: (i * 29.7) % 640,
      y: (i * 19.3) % 360,
      vx: season === 'summer' ? (i % 2 === 0 ? 0.12 : -0.1) : -0.22 - (i % 3) * 0.08,
      vy: season === 'summer' ? -0.14 - (i % 3) * 0.05 : 0.24 + (i % 4) * 0.09,
      size: i % 3 === 0 ? 3 : 2,
      phase: i * 0.85,
      color: palette[i % palette.length],
    });
  }
  return list;
}

function getSpeciesLabel(speciesId: string): string {
  const found = SPECIES_OPTIONS.find((opt) => opt.id === speciesId);
  return found ? found.label : speciesId || '小镇旅人';
}

function formatSlotTimestamp(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '尚未记录';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function readSlotStoryCompleted(
  slotId: SaveSlotId,
  isActive: boolean,
  activeCompleted: number
): number {
  if (isActive) return activeCompleted;
  if (typeof window === 'undefined') return 0;
  const keys = [
    `furry_town_slot_data_${slotId}_v1`,
    `furry_town_slot_backup_${slotId}_v1`,
  ];
  for (const key of keys) {
    try {
      const storage = window.localStorage;
      if (!storage) return 0;
      const raw = storage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { data?: Record<string, string> } | null;
      if (
        !parsed?.data ||
        typeof parsed.data !== 'object' ||
        Array.isArray(parsed.data) ||
        Object.keys(parsed.data).length === 0
      ) {
        continue;
      }
      const storyRaw = parsed.data['furry_town_main_story_v1'];
      if (!storyRaw) return 0;
      const storyParsed = JSON.parse(storyRaw) as { completedNodeIds?: unknown } | null;
      if (Array.isArray(storyParsed?.completedNodeIds)) {
        return new Set(
          storyParsed.completedNodeIds.filter((id): id is string => typeof id === 'string')
        ).size;
      }
      return 0;
    } catch {
      // Fall back to backup key
    }
  }
  return 0;
}

function PixelSelectionCaret({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 8 10"
      width={8}
      height={10}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 transition-opacity duration-75 ${
        active ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <rect x="0" y="0" width="2" height="10" fill="#2a170b" />
      <rect x="2" y="1" width="2" height="8" fill="#2a170b" />
      <rect x="4" y="2" width="2" height="6" fill="#2a170b" />
      <rect x="6" y="4" width="2" height="2" fill="#2a170b" />
      <rect x="1" y="1" width="1" height="8" fill="#fde047" />
      <rect x="2" y="2" width="2" height="6" fill="#fef08a" />
      <rect x="4" y="3" width="2" height="4" fill="#fde047" />
      <rect x="6" y="4" width="1" height="2" fill="#fffbeb" />
    </svg>
  );
}

function SlotPortraitCanvas({
  character,
  pet,
}: {
  character?: CharacterConfig;
  pet?: PetConfig;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(mq?.matches);
    let raf: number | null = null;
    const isOccluded = () => {
      if (typeof document === 'undefined') return false;
      const hostDialog = canvas.closest<HTMLElement>('[role="dialog"], .px-modal');
      if (hostDialog) {
        return isElementOccludedByBlockingDialog(hostDialog);
      }
      const dialogs = getFreshVisibleDialogs(true);
      for (let i = 0; i < dialogs.length; i++) {
        if (!isNonBlockingDialog(dialogs[i])) return true;
      }
      return false;
    };
    let occluded = isOccluded();

    const renderFrame = (now: number) => {
      if (canvas.width <= 0 || canvas.height <= 0) return;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 64, 44);

      // Cozy pixel meadow backdrop strip
      ctx.fillStyle = '#d7ecfa';
      ctx.fillRect(0, 0, 64, 28);
      ctx.fillStyle = '#97c976';
      ctx.fillRect(0, 28, 64, 16);
      ctx.fillStyle = '#7bb05b';
      ctx.fillRect(0, 28, 64, 2);

      if (pet) {
        drawWorldPet(ctx, 18, 39, pet, 'right', 'idle', now);
      }
      if (character) {
        drawWorldCharacter(ctx, pet ? 43 : 32, 39, character, 'right', false, now, false);
      }
    };

    const stopLoop = () => {
      if (raf !== null) {
        window.cancelAnimationFrame(raf);
        raf = null;
      }
    };

    const loop = (now: number) => {
      if (document.hidden || reducedMotion || occluded) {
        raf = null;
        return;
      }
      renderFrame(now);
      raf = window.requestAnimationFrame(loop);
    };

    const syncPlayback = () => {
      if (reducedMotion) {
        stopLoop();
        if (!document.hidden && !occluded) {
          renderFrame(0);
        }
        return;
      }
      if (document.hidden || occluded) {
        stopLoop();
        return;
      }
      if (raf === null) {
        raf = window.requestAnimationFrame(loop);
      }
    };

    const onVisibilityChange = () => syncPlayback();
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      syncPlayback();
    };
    const unsubDialogs = subscribeVisibleDialogs(() => {
      occluded = isOccluded();
      syncPlayback();
    });

    syncPlayback();
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMotionChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onMotionChange);
      }
    }

    return () => {
      stopLoop();
      unsubDialogs();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onMotionChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(onMotionChange);
        }
      }
    };
  }, [character, pet]);

  return (
    <canvas
      ref={ref}
      width={128}
      height={88}
      className="pixel-art h-[66px] w-[96px] shrink-0 border-2 border-[#2a170b] bg-[#d7ecfa]"
    />
  );
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (!el.isConnected || el.offsetParent === null) return false;
    if (el.closest('[inert], [hidden], [aria-hidden="true"]')) return false;
    if (el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true') return false;
    if (window.getComputedStyle(el).visibility === 'hidden') return false;
    return true;
  });
}

export function FurryTownTitleScreen({
  character,
  pet,
  skyMode,
  suspended = false,
  onCycleSky,
  onStartGame,
  onOpenBackup,
  onSaveSlotChanged,
}: FurryTownTitleScreenProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keyArtRef = useRef<HTMLImageElement | null>(null);
  const menuListRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const saveSlotsModalRef = useRef<HTMLDivElement | null>(null);
  const settingsModalRef = useRef<HTMLDivElement | null>(null);
  const saveSlotsBackdropDownRef = useRef(false);
  const settingsBackdropDownRef = useRef(false);
  const enteringRef = useRef(false);
  const startTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const cloudBusyRef = useRef(false);
  const fullscreenBusyRef = useRef(false);
  const prevModalOpenRef = useRef(false);
  const safeFocusedIdxRef = useRef(0);
  const deleteBtnRefs = useRef<Partial<Record<SaveSlotId, HTMLButtonElement | null>>>({});
  const cancelDeleteBtnRefs = useRef<Partial<Record<SaveSlotId, HTMLButtonElement | null>>>({});
  const emptySlotInputRefs = useRef<Partial<Record<SaveSlotId, HTMLInputElement | null>>>({});
  const prevConfirmDeleteSlotRef = useRef<SaveSlotId | null>(null);
  const restoreDeleteFocusSlotRef = useRef<SaveSlotId | null>(null);

  const [season, setSeason] = useState<TownSeason>(() => loadTownSeason());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveSlotsOpen, setSaveSlotsOpen] = useState(false);

  useEffect(() => {
    saveSlotsBackdropDownRef.current = false;
  }, [saveSlotsOpen, suspended]);

  useEffect(() => {
    settingsBackdropDownRef.current = false;
  }, [settingsOpen, suspended]);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [saveRevision, setSaveRevision] = useState(0);
  const [keyArtReady, setKeyArtReady] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (startTimerRef.current !== null) {
        window.clearTimeout(startTimerRef.current);
        startTimerRef.current = null;
      }
    };
  }, []);

  // Save slots state (3 independent localStorage slots; read-only inspection never creates slots)
  const [slots, setSlots] = useState<[SaveSlotSummary, SaveSlotSummary, SaveSlotSummary]>(() =>
    listSaveSlots({ readOnly: true })
  );
  const [activeSlotId, setActiveSlotId] = useState<SaveSlotId>(() => getActiveSlotId());
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<SaveSlotId | null>(null);
  const [newSlotNames, setNewSlotNames] = useState<Record<SaveSlotId, string>>({
    1: '',
    2: '',
    3: '',
  });

  // Audio / Video / Steam settings state
  const [muted, setMuted] = useState<boolean>(() => worldBgmEngine.getStatus().muted);
  const [bgmVolume, setBgmVolume] = useState<number>(() => worldBgmEngine.getStatus().volume);
  const [sfxVolume, setSfxVolume] = useState<number>(() => soundEngine.getEffectiveSfxVolume());
  const [crtLevel, setCrtLevel] = useState<WebGL2CrtLevel>(
    () => loadWebGL2Prefs().crtLevel ?? 'off'
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isAppFullscreen());
  const [steamStatus, setSteamStatus] = useState<SteamBridgeStatus>(() => getSteamBridgeStatus());
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudPulling, setCloudPulling] = useState(false);
  const [gamepadName, setGamepadName] = useState<string | null>(() => getConnectedGamepadName());

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const t = window.setTimeout(() => setStatusToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusToast]);

  const refreshSlots = useCallback((opts?: { clearDeleteConfirm?: boolean }) => {
    const nextSlots = listSaveSlots({ readOnly: true });
    setSlots(nextSlots);
    setActiveSlotId(getActiveSlotId());
    setSeason(loadTownSeason());
    setSaveRevision((prev) => prev + 1);
    setConfirmDeleteSlot((prev) => {
      if (prev === null) return null;
      if (opts?.clearDeleteConfirm) {
        restoreDeleteFocusSlotRef.current = null;
        return null;
      }
      const target = nextSlots[prev - 1];
      if (!target || target.empty) {
        restoreDeleteFocusSlotRef.current = null;
        return null;
      }
      return prev;
    });
  }, []);

  // Keep live save slots & summary plaque in sync with backup imports, storage/focus, and story/bond updates
  useEffect(() => {
    const bump = () => setSaveRevision((prev) => prev + 1);
    const onSaveSlotChangedEvent = () => refreshSlots({ clearDeleteConfirm: true });
    const onFocusSync = () => refreshSlots();
    const onStorageSync = (ev: StorageEvent) => {
      if (!ev.key || ev.key === 'dongdong_webgl2_prefs_v1') {
        setCrtLevel(loadWebGL2Prefs().crtLevel ?? 'off');
      }
      const isExternalSlotKey =
        !ev.key ||
        ev.key.startsWith('furry_town_slot') ||
        ev.key === 'furry_town_active_slot_v1';
      refreshSlots({ clearDeleteConfirm: isExternalSlotKey });
    };
    const onSeasonChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<TownSeason> | undefined)?.detail;
      setSeason(detail || loadTownSeason());
    };
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChangedEvent);
    window.addEventListener('dongdong:season-changed', onSeasonChanged);
    window.addEventListener('storage', onStorageSync);
    window.addEventListener('focus', onFocusSync);
    window.addEventListener(MAIN_STORY_CHANGED_EVENT, bump);
    window.addEventListener(FRIEND_BOND_CHANGED_EVENT, bump);
    return () => {
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChangedEvent);
      window.removeEventListener('dongdong:season-changed', onSeasonChanged);
      window.removeEventListener('storage', onStorageSync);
      window.removeEventListener('focus', onFocusSync);
      window.removeEventListener(MAIN_STORY_CHANGED_EVENT, bump);
      window.removeEventListener(FRIEND_BOND_CHANGED_EVENT, bump);
    };
  }, [refreshSlots]);

  // Keep fullscreen state in sync if toggled by OS / F11 / Esc / Electron native events
  useEffect(() => {
    return subscribeDesktopFullscreenChange((fs) => {
      setIsFullscreen(fs);
      setSteamStatus(getSteamBridgeStatus());
    });
  }, []);

  // Track gamepad connection for bottom indicator pill
  useEffect(() => {
    return subscribeGamepadConnection((info) => {
      setGamepadName(info.connected ? info.padName : null);
    });
  }, []);

  // Keep BGM & SFX audio controls in sync with global engines
  useEffect(() => {
    const unsubBgm = worldBgmEngine.subscribe((next) => {
      setMuted(next.muted);
      setBgmVolume(next.volume);
    });
    const onSfxChange = (ev: Event) => {
      const detail = (ev as CustomEvent<number> | undefined)?.detail;
      setSfxVolume(
        typeof detail === 'number' ? detail : soundEngine.getEffectiveSfxVolume()
      );
    };
    const onWebgl2PrefsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<WebGL2UserPrefs> | undefined)?.detail;
      setCrtLevel(detail?.crtLevel ?? loadWebGL2Prefs().crtLevel ?? 'off');
    };
    window.addEventListener('dongdong:sfx-volume-changed', onSfxChange);
    window.addEventListener(WEBGL2_PREFS_EVENT, onWebgl2PrefsChange);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:sfx-volume-changed', onSfxChange);
      window.removeEventListener(WEBGL2_PREFS_EVENT, onWebgl2PrefsChange);
    };
  }, []);

  const activeSlot = slots[activeSlotId - 1];
  const usedSlotsCount = useMemo(() => slots.filter((s) => !s.empty).length, [slots]);
  const firstEmptySlotId = useMemo<SaveSlotId | null>(() => {
    const empty = slots.find((s) => s.empty);
    return empty ? empty.slotId : null;
  }, [slots]);

  const hasActiveSave = !activeSlot.empty;
  const displayCharName = hasActiveSave
    ? character.nickname?.trim() || activeSlot.charName
    : character.nickname?.trim() || (EDITION.isPureGame ? '阿绒' : '东东');
  const displaySpeciesId = hasActiveSave
    ? character.species || activeSlot.species
    : character.species;
  const displayIdentity = useMemo(() => {
    const rawSpeciesLabel = getSpeciesLabel(displaySpeciesId);
    const cleanSpeciesLabel = rawSpeciesLabel.replace(/\(福瑞\)$/, '').trim();
    if (!cleanSpeciesLabel) return displayCharName;
    if (cleanSpeciesLabel.includes(displayCharName)) {
      return cleanSpeciesLabel;
    }
    return `${displayCharName} · ${cleanSpeciesLabel}`;
  }, [displaySpeciesId, displayCharName]);

  const liveSaveStats = useMemo(() => {
    void saveRevision;
    void activeSlotId;
    void slots;
    void character;

    let honeyCoins = 0;
    try {
      const liveCoins = getTownHoneyCoins();
      honeyCoins = Number.isFinite(liveCoins) ? Math.max(0, Math.floor(liveCoins)) : 0;
    } catch {
      honeyCoins = activeSlot.empty ? 0 : activeSlot.honeyCoins;
    }

    let storyCompleted = 0;
    const storyTotal = ALL_STORY_NODES.length;
    try {
      storyCompleted = loadMainStoryState().completedNodeIds.length;
    } catch {
      storyCompleted = 0;
    }

    let dungeonClears = 0;
    try {
      dungeonClears = loadDungeonClearRecords().length;
    } catch {
      dungeonClears = activeSlot.empty ? 0 : activeSlot.dungeonClears;
    }

    let keepsakeCount = 0;
    const keepsakeTotal = FRIEND_BOND_IDS.length;
    try {
      keepsakeCount = getUnlockedFriendKeepsakeIds().length;
    } catch {
      keepsakeCount = 0;
    }

    return {
      honeyCoins,
      storyCompleted,
      storyTotal,
      dungeonClears,
      keepsakeCount,
      keepsakeTotal,
    };
  }, [
    saveRevision,
    activeSlotId,
    slots,
    character,
    activeSlot.empty,
    activeSlot.honeyCoins,
    activeSlot.dungeonClears,
  ]);

  const showLiveSavePlaque =
    hasActiveSave ||
    liveSaveStats.storyCompleted > 0 ||
    liveSaveStats.dungeonClears > 0 ||
    liveSaveStats.keepsakeCount > 0;
  const displayHoneyCoins = hasActiveSave ? liveSaveStats.honeyCoins : getTownHoneyCoins();
  const seasonMeta = getTownSeasonMeta(season);

  // Preload bespoke 16:9 Furry Town Panoramic Key Art
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        keyArtRef.current = img;
        setKeyArtReady(true);
      } else {
        keyArtRef.current = null;
        setKeyArtReady(false);
      }
    };
    img.onerror = () => {
      if (cancelled) return;
      keyArtRef.current = null;
      setKeyArtReady(false);
    };
    img.src = titleKeyArtUrl;
    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, []);

  const anyModalOpen = settingsOpen || saveSlotsOpen;

  // Live 60fps Panoramic Key-Art Compositor (640x360 logical x2 = 1280x720, zero blur!)
  // Pauses cleanly when suspended, occluded by a modal/dialog, or tab is hidden,
  // and renders a single static frame on prefers-reduced-motion: reduce.
  useEffect(() => {
    void keyArtReady;
    if (suspended || anyModalOpen) return;
    const particles = createSeasonalParticles(season);
    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(mq?.matches);
    let raf: number | null = null;
    let lastTs = 0;

    const isOccludedByExternalDialog = () => {
      if (typeof document === 'undefined') return false;
      const dialogs = getFreshVisibleDialogs(true);
      if (dialogs.length === 0) return false;
      const root = rootRef.current;
      for (let i = 0; i < dialogs.length; i++) {
        const dlg = dialogs[i];
        if (isNonBlockingDialog(dlg)) continue;
        if (!root || !root.contains(dlg)) return true;
      }
      return false;
    };
    let occluded = isOccludedByExternalDialog();

    const renderFrame = (now: number, advanceMotion: boolean) => {
      const dt =
        advanceMotion && lastTs > 0
          ? Math.min(0.05, Math.max(0, (now - lastTs) / 1000))
          : advanceMotion
          ? 1 / 60
          : 0;
      if (advanceMotion) {
        lastTs = now;
      }
      const step = dt * 60;
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0 && canvas.height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.imageSmoothingEnabled = false;

          // 1. Key-art panoramic town vista
          const img = keyArtRef.current;
          if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
            ctx.drawImage(img, 0, 0, 640, 360);
          } else {
            ctx.fillStyle = '#3875a8';
            ctx.fillRect(0, 0, 640, 360);
          }

          // 2. Sky-mode atmospheric tint + twinkling night stars & warm lantern glow
          if (skyMode === 'sunset') {
            ctx.fillStyle = 'rgba(217, 70, 50, 0.16)';
            ctx.fillRect(0, 0, 640, 360);
          } else if (skyMode === 'night') {
            ctx.fillStyle = 'rgba(12, 18, 46, 0.44)';
            ctx.fillRect(0, 0, 640, 360);
            // Crisp twinkling pixel stars in upper sky negative space
            for (let i = 0; i < 26; i++) {
              const sx = Math.floor((i * 53 + 17) % 620) + 10;
              const sy = Math.floor((i * 29 + 9) % 118) + 8;
              const blink = Math.sin(now * 0.003 + i * 1.7) > 0.15;
              if (blink) {
                ctx.fillStyle = i % 3 === 0 ? '#fef08a' : '#e0f2fe';
                ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
              }
            }
          }

          // 3. Animated Pixel Steam Train chugging across the stone viaduct bridge!
          // Bridge rail line runs cleanly from (352, 206) down-right to (598, 248)
          const cycle = advanceMotion ? ((now * 0.022) % 340) / 340 : 0.42;
          const t = cycle;
          const trainX = 342 + t * 265;
          const trainY = 204 + t * 44;
          if (trainX > 346 && trainX < 596) {
            ctx.save();
            try {
              // 3 linked pixel carriages + locomotive along viaduct slope
              for (let c = 2; c >= 0; c--) {
                const cx = Math.round(trainX - c * 15);
                const cy = Math.round(trainY - c * 2.5);
                if (cx < 344 || cx > 596) continue;
                // Dark ink outline + vintage crimson/gold pixel carriage
                ctx.fillStyle = '#2a170b';
                ctx.fillRect(cx - 1, cy - 6, 13, 7);
                ctx.fillStyle = c === 0 ? '#991b1b' : '#b45309';
                ctx.fillRect(cx, cy - 5, 11, 5);
                // Lit warm windows
                ctx.fillStyle = '#fef08a';
                ctx.fillRect(cx + 2, cy - 4, 2, 2);
                ctx.fillRect(cx + 6, cy - 4, 2, 2);
                // Locomotive smokestack + puffing steam
                if (c === 0) {
                  ctx.fillStyle = '#2a170b';
                  ctx.fillRect(cx + 8, cy - 8, 3, 3);
                  const puffShift = Math.floor((now / 150) % 4);
                  ctx.fillStyle = 'rgba(255,250,240,0.82)';
                  ctx.fillRect(cx + 6 - puffShift * 3, cy - 11 - puffShift, 3, 2);
                  ctx.fillRect(cx + 2 - puffShift * 4, cy - 13 - puffShift, 2, 2);
                }
              }
            } finally {
              ctx.restore();
            }
          }

          // 4. Lighthouse warm rotating beacon beam & cottage chimney smoke wisps
          const beaconOn = !advanceMotion || Math.sin(now * 0.0028) > -0.1;
          if (beaconOn) {
            ctx.fillStyle =
              skyMode === 'night' ? 'rgba(254, 240, 138, 0.52)' : 'rgba(254, 240, 138, 0.28)';
            ctx.fillRect(121, 165, 6, 4);
            ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
            ctx.fillRect(127, 164, 18, 5);
          }

          // Cottage chimney & hot spring gentle steam puffs
          for (let i = 0; i < 3; i++) {
            const p = ((now * 0.015 + i * 11) % 33) / 33;
            const alpha = Math.max(0, 0.65 * (1 - p));
            ctx.fillStyle = `rgba(255, 250, 240, ${alpha.toFixed(2)})`;
            // Cottage chimney around (298, 214)
            ctx.fillRect(
              Math.round(298 + Math.sin(p * 4 + i) * 4 + p * 8),
              Math.round(212 - p * 22),
              p > 0.5 ? 4 : 3,
              2
            );
            // Hot spring bathhouse steam around (452, 248) & (506, 252)
            ctx.fillRect(
              Math.round(452 + Math.sin(p * 5 + i) * 3),
              Math.round(248 - p * 18),
              4,
              2
            );
            ctx.fillRect(
              Math.round(506 + Math.cos(p * 4 + i) * 3),
              Math.round(252 - p * 16),
              3,
              2
            );
          }

          // 5. Seasonal floating pixel particles (sakura / fireflies / maple / snow)
          for (const pt of particles) {
            if (advanceMotion) {
              pt.x += (pt.vx + Math.sin(now * 0.0018 + pt.phase) * 0.14) * step;
              pt.y += pt.vy * step;
              if (pt.x < -6) pt.x = 644;
              if (pt.x > 646) pt.x = -4;
              if (pt.y > 364) pt.y = -4;
              if (pt.y < -6) pt.y = 362;
            }
            const alpha =
              season === 'summer'
                ? 0.45 + 0.55 * Math.abs(Math.sin(now * 0.004 + pt.phase))
                : 0.85;
            ctx.save();
            try {
              ctx.globalAlpha = alpha;
              ctx.fillStyle = pt.color;
              ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
            } finally {
              ctx.restore();
            }
          }

          // 6. Live foreground protagonist & companion standing on the cobblestone garden overlook!
          drawWorldPet(ctx, 118, 336, pet, 'right', 'idle', now);
          drawWorldCharacter(ctx, 160, 334, character, 'right', false, now, false);
        }
      }
    };

    const stopLoop = () => {
      if (raf !== null) {
        window.cancelAnimationFrame(raf);
        raf = null;
      }
      lastTs = 0;
    };

    const render = (now: number) => {
      if (document.hidden || reducedMotion || occluded) {
        raf = null;
        lastTs = 0;
        return;
      }
      renderFrame(now, true);
      raf = window.requestAnimationFrame(render);
    };

    const syncPlayback = () => {
      if (reducedMotion) {
        stopLoop();
        if (!document.hidden && !occluded) {
          renderFrame(0, false);
        }
        return;
      }
      if (document.hidden || occluded) {
        stopLoop();
        return;
      }
      if (raf === null) {
        lastTs = 0;
        raf = window.requestAnimationFrame(render);
      }
    };

    const onVisibilityChange = () => syncPlayback();
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      syncPlayback();
    };
    const unsubDialogs = subscribeVisibleDialogs(() => {
      occluded = isOccludedByExternalDialog();
      syncPlayback();
    });

    syncPlayback();
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMotionChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onMotionChange);
      }
    }

    return () => {
      stopLoop();
      unsubDialogs();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onMotionChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(onMotionChange);
        }
      }
    };
  }, [character, pet, skyMode, season, keyArtReady, suspended, anyModalOpen]);

  const handleBegin = useCallback(
    (openStudioAfter: boolean) => {
      if (enteringRef.current || cloudBusyRef.current) return;
      enteringRef.current = true;
      const liveSlotId = getActiveSlotId();
      const liveSlot = listSaveSlots({ readOnly: true })[liveSlotId - 1];
      if (!liveSlot || liveSlot.empty) {
        const res = createNewSaveInSlot(liveSlotId);
        if (res.persisted === false) {
          enteringRef.current = false;
          soundEngine.playHurt();
          refreshSlots();
          showToast('存储空间不足，存档创建未能写入，请先清理浏览器空间');
          return;
        }
        refreshSlots();
        onSaveSlotChanged?.();
      }
      setEntering(true);
      soundEngine.playSecretUnlock();
      worldBgmEngine.unlock();
      startTimerRef.current = window.setTimeout(() => {
        startTimerRef.current = null;
        onStartGame(openStudioAfter);
      }, 220);
    },
    [refreshSlots, onSaveSlotChanged, onStartGame, showToast]
  );

  const handleEnterSlot = useCallback(
    (slotId: SaveSlotId) => {
      if (enteringRef.current || cloudBusyRef.current) return;
      enteringRef.current = true;
      const res = switchToSaveSlot(slotId);
      if (res.persisted === false) {
        enteringRef.current = false;
        soundEngine.playHurt();
        refreshSlots();
        showToast('存储空间不足，存档切换未能写入，请先清理浏览器空间');
        return;
      }
      soundEngine.playSecretUnlock();
      worldBgmEngine.unlock();
      refreshSlots();
      onSaveSlotChanged?.();
      setSaveSlotsOpen(false);
      setConfirmDeleteSlot(null);
      setEntering(true);
      startTimerRef.current = window.setTimeout(() => {
        startTimerRef.current = null;
        onStartGame(false);
      }, 220);
    },
    [refreshSlots, onSaveSlotChanged, onStartGame, showToast]
  );

  const handleCreateSlot = useCallback(
    (slotId: SaveSlotId) => {
      if (enteringRef.current || cloudBusyRef.current) return;
      const liveSlot = listSaveSlots({ readOnly: true })[slotId - 1];
      if (liveSlot && !liveSlot.empty) return;
      const draft = newSlotNames[slotId]?.trim() || undefined;
      const res = createNewSaveInSlot(slotId, draft);
      if (res.persisted === false) {
        soundEngine.playHurt();
        refreshSlots();
        showToast('存储空间不足，存档创建未能写入，请先清理浏览器空间');
        return;
      }
      soundEngine.playSecretUnlock();
      setNewSlotNames((prev) => ({ ...prev, [slotId]: '' }));
      setConfirmDeleteSlot(null);
      refreshSlots();
      onSaveSlotChanged?.();
      showToast(`已在 存档 ${slotId} 创建新冒险，点击「进入此档」即可出发`);
    },
    [newSlotNames, refreshSlots, onSaveSlotChanged, showToast]
  );

  const handleDuplicateSlot = useCallback(
    (fromSlot: SaveSlotId) => {
      if (enteringRef.current || cloudBusyRef.current) return;
      const targetSlotId =
        listSaveSlots({ readOnly: true }).find((s) => s.empty)?.slotId ?? null;
      if (!targetSlotId) {
        refreshSlots();
        return;
      }
      setConfirmDeleteSlot(null);
      const copied = duplicateSaveSlot(fromSlot, targetSlotId);
      if (!copied || copied.persisted === false) {
        soundEngine.playHurt();
        refreshSlots();
        showToast('存储空间不足，存档复制未能写入，请先清理浏览器空间');
        return;
      }
      soundEngine.playClick();
      refreshSlots();
      onSaveSlotChanged?.();
      showToast(`已将 存档 ${fromSlot} 复制到 存档 ${targetSlotId}`);
    },
    [refreshSlots, onSaveSlotChanged, showToast]
  );

  const handleConfirmDeleteSlot = useCallback(
    (slotId: SaveSlotId) => {
      if (enteringRef.current || cloudBusyRef.current) return;
      restoreDeleteFocusSlotRef.current = null;
      const ok = deleteSaveSlot(slotId);
      setConfirmDeleteSlot(null);
      refreshSlots();
      onSaveSlotChanged?.();
      if (!ok) {
        soundEngine.playHurt();
        showToast(`清空 存档 ${slotId} 失败或回退写入受限，请检查存储空间`);
        window.requestAnimationFrame(() => {
          if (suspendedRef.current) return;
          const deleteBtn = deleteBtnRefs.current[slotId];
          if (deleteBtn && deleteBtn.isConnected && !deleteBtn.disabled) {
            deleteBtn.focus({ preventScroll: true });
          }
        });
        return;
      }
      soundEngine.playClick();
      showToast(`已清空 存档 ${slotId}`);
      window.requestAnimationFrame(() => {
        if (suspendedRef.current) return;
        const inputEl = emptySlotInputRefs.current[slotId];
        if (inputEl && inputEl.isConnected && !inputEl.disabled) {
          inputEl.focus({ preventScroll: true });
        }
      });
    },
    [refreshSlots, onSaveSlotChanged, showToast]
  );

  // Move focus onto the safe "取消" button when confirm-delete opens, and restore focus to "删除" on cancel
  useEffect(() => {
    const prevSlot = prevConfirmDeleteSlotRef.current;
    prevConfirmDeleteSlotRef.current = confirmDeleteSlot;
    if (!saveSlotsOpen || suspended) {
      restoreDeleteFocusSlotRef.current = null;
      return;
    }
    if (confirmDeleteSlot !== null) {
      restoreDeleteFocusSlotRef.current = null;
      const targetSlot = confirmDeleteSlot;
      const rafId = window.requestAnimationFrame(() => {
        if (suspendedRef.current) return;
        const cancelBtn = cancelDeleteBtnRefs.current[targetSlot];
        if (cancelBtn && cancelBtn.isConnected && !cancelBtn.disabled) {
          cancelBtn.focus({ preventScroll: true });
        }
      });
      return () => window.cancelAnimationFrame(rafId);
    }
    const restoreSlot = restoreDeleteFocusSlotRef.current;
    restoreDeleteFocusSlotRef.current = null;
    if (prevSlot !== null && restoreSlot === prevSlot) {
      const rafId = window.requestAnimationFrame(() => {
        if (suspendedRef.current) return;
        const deleteBtn = deleteBtnRefs.current[restoreSlot];
        if (deleteBtn && deleteBtn.isConnected && !deleteBtn.disabled) {
          deleteBtn.focus({ preventScroll: true });
        }
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [confirmDeleteSlot, saveSlotsOpen, suspended]);

  const menuActions = useMemo(() => {
    const items: Array<{
      id: string;
      icon: PixelUiIconName;
      label: string;
      sub?: string;
      run: () => void;
    }> = [
      {
        id: 'continue',
        icon: 'play',
        label: hasActiveSave ? `继续冒险 · 存档 ${activeSlotId}` : `开始新冒险 · 存档 ${activeSlotId}`,
        sub: hasActiveSave ? `${displayCharName} · ${displayHoneyCoins} 蜜罐币` : `踏入${EDITION.appTitle}`,
        run: () => handleBegin(false),
      },
      {
        id: 'slots',
        icon: 'save',
        label: '选择存档槽位',
        sub: `(${usedSlotsCount}/3 已用)`,
        run: () => {
          if (enteringRef.current || cloudBusyRef.current) return;
          soundEngine.playClick();
          refreshSlots();
          setConfirmDeleteSlot(null);
          setSaveSlotsOpen(true);
        },
      },
      {
        id: 'studio',
        icon: 'dressup',
        label: '角色与造型工坊',
        sub: '种族与服饰定制',
        run: () => handleBegin(true),
      },
      {
        id: 'settings',
        icon: 'settings',
        label: '画面与音频设置',
        sub: `CRT: ${crtLevel === 'classic' ? '经典' : crtLevel === 'subtle' ? '轻度' : '关闭'}`,
        run: () => {
          if (enteringRef.current || cloudBusyRef.current) return;
          soundEngine.playClick();
          setSteamStatus(getSteamBridgeStatus());
          setIsFullscreen(isAppFullscreen());
          setBgmVolume(worldBgmEngine.getStatus().volume);
          setMuted(worldBgmEngine.getStatus().muted);
          setSfxVolume(soundEngine.getEffectiveSfxVolume());
          setCrtLevel(loadWebGL2Prefs().crtLevel ?? 'off');
          setSettingsOpen(true);
        },
      },
    ];
    const isElectronDesktop =
      typeof window !== 'undefined' && Boolean(window.furryTownDesktop);
    if (EDITION.canQuitDesktopApp && isElectronDesktop) {
      items.push({
        id: 'quit',
        icon: 'quit',
        label: '退出游戏',
        run: () => {
          if (enteringRef.current || cloudBusyRef.current) return;
          soundEngine.playClick();
          const closed = quitDesktopGame();
          if (!closed) {
            showToast('当前为网页预览模式，在 Electron 桌面端将直接退出游戏');
          }
        },
      });
    }
    return items;
  }, [
    hasActiveSave,
    activeSlotId,
    displayCharName,
    displayHoneyCoins,
    usedSlotsCount,
    crtLevel,
    handleBegin,
    refreshSlots,
    showToast,
  ]);

  const safeFocusedIdx =
    menuActions.length > 0 ? Math.min(focusedIdx, menuActions.length - 1) : 0;
  safeFocusedIdxRef.current = safeFocusedIdx;

  const hasExternalModalOpen = useCallback(() => {
    if (suspendedRef.current) return true;
    if (typeof document === 'undefined') return false;
    const activeInternalModal = settingsModalRef.current ?? saveSlotsModalRef.current;
    if (activeInternalModal && activeInternalModal.isConnected) {
      return isElementOccludedByBlockingDialog(activeInternalModal, { fresh: true });
    }
    const visibleDialogs = getFreshVisibleDialogs(true);
    if (visibleDialogs.length === 0) return false;
    const root = rootRef.current;
    for (let i = 0; i < visibleDialogs.length; i++) {
      const dlg = visibleDialogs[i];
      if (isNonBlockingDialog(dlg)) continue;
      if (!root || !root.contains(dlg)) return true;
    }
    return false;
  }, []);

  // Move focus into save-slots / settings modals on open and restore focus to the triggering menu button on close
  useEffect(() => {
    if (suspended) return;
    const modalEl = settingsOpen
      ? settingsModalRef.current
      : saveSlotsOpen
        ? saveSlotsModalRef.current
        : null;

    if (modalEl) {
      prevModalOpenRef.current = true;
      const rafId = window.requestAnimationFrame(() => {
        if (suspendedRef.current) return;
        if (document.activeElement && modalEl.contains(document.activeElement)) return;
        const focusables = getFocusableElements(modalEl);
        if (focusables.length > 0) {
          focusables[0]!.focus({ preventScroll: true });
        } else {
          modalEl.focus({ preventScroll: true });
        }
      });
      return () => window.cancelAnimationFrame(rafId);
    }

    if (prevModalOpenRef.current) {
      prevModalOpenRef.current = false;
      if (!enteringRef.current && !hasExternalModalOpen()) {
        const rafId = window.requestAnimationFrame(() => {
          if (suspendedRef.current || hasExternalModalOpen()) return;
          menuButtonRefs.current[safeFocusedIdxRef.current]?.focus({ preventScroll: true });
        });
        return () => window.cancelAnimationFrame(rafId);
      }
    }
  }, [saveSlotsOpen, settingsOpen, suspended, hasExternalModalOpen]);

  // Full keyboard navigation (ArrowUp/Down/W/S/Home/End + Enter/Space + Escape)
  useEffect(() => {
    const exitModalFullscreenIfNeeded = (modalEl: HTMLDivElement | null): boolean => {
      if (modalEl?.getAttribute('data-px-fullscreen') !== 'true') return false;
      const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
      if (fsBtn) {
        fsBtn.click();
      } else {
        modalEl.removeAttribute('data-px-fullscreen');
        soundEngine.playClick();
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
      }
      return true;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target &&
          ((target.tagName === 'INPUT' &&
            !NON_TEXT_INPUT_TYPES.has(((target as HTMLInputElement).type || 'text').toLowerCase())) ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      if (hasExternalModalOpen()) return;

      if (e.key === 'Tab' && anyModalOpen) {
        const modalEl = settingsOpen ? settingsModalRef.current : saveSlotsModalRef.current;
        const focusables = getFocusableElements(modalEl);
        if (focusables.length === 0) {
          e.preventDefault();
          modalEl?.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (!active || !modalEl?.contains(active) || active === modalEl || active === first) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else {
          if (!active || !modalEl?.contains(active) || active === last) {
            e.preventDefault();
            first.focus({ preventScroll: true });
          }
        }
        return;
      }

      if (e.key === 'Escape') {
        if (document.fullscreenElement) return;
        if (e.repeat) return;
        if (inInput && target) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          target.blur();
          return;
        }
        if (settingsOpen) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (exitModalFullscreenIfNeeded(settingsModalRef.current)) return;
          if (cloudBusyRef.current) return;
          soundEngine.playClick();
          setSettingsOpen(false);
          return;
        }
        if (saveSlotsOpen) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (confirmDeleteSlot !== null) {
            soundEngine.playClick();
            restoreDeleteFocusSlotRef.current = confirmDeleteSlot;
            setConfirmDeleteSlot(null);
            return;
          }
          if (exitModalFullscreenIfNeeded(saveSlotsModalRef.current)) return;
          soundEngine.playClick();
          setConfirmDeleteSlot(null);
          setSaveSlotsOpen(false);
          return;
        }
      }

      if (anyModalOpen || inInput || entering || menuActions.length === 0) return;

      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        soundEngine.playClick();
        const next = (safeFocusedIdx + 1) % menuActions.length;
        setFocusedIdx(next);
        menuButtonRefs.current[next]?.focus({ preventScroll: true });
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        soundEngine.playClick();
        const next = (safeFocusedIdx - 1 + menuActions.length) % menuActions.length;
        setFocusedIdx(next);
        menuButtonRefs.current[next]?.focus({ preventScroll: true });
      } else if (e.key === 'Home') {
        e.preventDefault();
        soundEngine.playClick();
        setFocusedIdx(0);
        menuButtonRefs.current[0]?.focus({ preventScroll: true });
      } else if (e.key === 'End') {
        e.preventDefault();
        soundEngine.playClick();
        const last = menuActions.length - 1;
        setFocusedIdx(last);
        menuButtonRefs.current[last]?.focus({ preventScroll: true });
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (e.repeat) return;
        if (
          target &&
          target.closest('button') &&
          !menuListRef.current?.contains(target)
        ) {
          return;
        }
        e.preventDefault();
        menuActions[safeFocusedIdx]?.run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    safeFocusedIdx,
    menuActions,
    anyModalOpen,
    settingsOpen,
    saveSlotsOpen,
    confirmDeleteSlot,
    entering,
    hasExternalModalOpen,
  ]);

  // Gamepad navigation via subscribeGamepadFrame
  const navStateRef = useRef({
    anyModalOpen,
    settingsOpen,
    saveSlotsOpen,
    entering,
    focusedIdx: safeFocusedIdx,
    menuActions,
  });
  navStateRef.current = {
    anyModalOpen,
    settingsOpen,
    saveSlotsOpen,
    entering,
    focusedIdx: safeFocusedIdx,
    menuActions,
  };

  useEffect(() => {
    return subscribeGamepadFrame((snap) => {
      if (snap.connected) {
        setGamepadName((prev) => (prev === snap.padName ? prev : snap.padName || 'Standard Gamepad'));
      }
      if (hasExternalModalOpen()) return;
      const st = navStateRef.current;
      if (st.entering) return;
      // Yield to GlobalGamepadFocusNavigator while a title modal is open so fullscreen-first exit + Escape work cleanly
      if (st.anyModalOpen) return;

      if (st.menuActions.length === 0) return;

      if (snap.navDown) {
        soundEngine.playClick();
        const next = (st.focusedIdx + 1) % st.menuActions.length;
        setFocusedIdx(next);
        menuButtonRefs.current[next]?.focus({ preventScroll: true });
      } else if (snap.navUp) {
        soundEngine.playClick();
        const next = (st.focusedIdx - 1 + st.menuActions.length) % st.menuActions.length;
        setFocusedIdx(next);
        menuButtonRefs.current[next]?.focus({ preventScroll: true });
      } else if (snap.justPressed.confirm) {
        st.menuActions[st.focusedIdx]?.run();
      }
    });
  }, [hasExternalModalOpen]);

  const toggleMute = () => {
    if (enteringRef.current || cloudBusyRef.current) return;
    const nextMuted = !worldBgmEngine.getStatus().muted;
    if (!nextMuted && worldBgmEngine.getVolume() <= 0.001) {
      worldBgmEngine.setVolume(0.52);
      setBgmVolume(worldBgmEngine.getStatus().volume);
    }
    worldBgmEngine.setMuted(nextMuted);
    if (!nextMuted) {
      if (worldBgmEngine.isPaused()) {
        worldBgmEngine.resume();
      }
      worldBgmEngine.unlock();
    }
    setMuted(worldBgmEngine.getStatus().muted);
  };

  const handleBgmVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    if (clamped <= 0.001) {
      // Mute without wiping previous non-zero volume so unmuting restores it
      worldBgmEngine.setMuted(true);
      setMuted(true);
      return;
    }
    worldBgmEngine.setVolume(clamped);
    setBgmVolume(worldBgmEngine.getStatus().volume);
    if (muted || worldBgmEngine.getStatus().muted) {
      worldBgmEngine.setMuted(false);
      setMuted(false);
    }
    if (worldBgmEngine.isPaused()) {
      worldBgmEngine.resume();
    }
    worldBgmEngine.unlock();
  };

  const handleSfxVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    if (clamped <= 0.001) {
      soundEngine.setSfxMuted(true);
    } else {
      soundEngine.setSfxMuted(false);
      soundEngine.setSfxVolume(clamped);
    }
    setSfxVolume(soundEngine.getEffectiveSfxVolume());
  };

  const handleTestSfx = () => {
    soundEngine.setSfxMuted(false);
    if (soundEngine.getEffectiveSfxVolume() <= 0.001) {
      soundEngine.setSfxVolume(0.5);
    }
    setSfxVolume(soundEngine.getEffectiveSfxVolume());
    soundEngine.playSecretUnlock();
  };

  const handleSetCrt = (next: WebGL2CrtLevel) => {
    if (enteringRef.current || cloudBusyRef.current) return;
    soundEngine.playClick();
    setCrtLevel(next);
    const cur = loadWebGL2Prefs();
    saveWebGL2Prefs({ ...cur, enabled: next !== 'off' ? true : cur.enabled, crtLevel: next });
  };

  const handleToggleFullscreen = async () => {
    if (enteringRef.current || cloudBusyRef.current || fullscreenBusyRef.current) return;
    fullscreenBusyRef.current = true;
    soundEngine.playClick();
    try {
      const next = await toggleAppFullscreen();
      if (!mountedRef.current) return;
      setIsFullscreen(next);
      setSteamStatus(getSteamBridgeStatus());
    } finally {
      fullscreenBusyRef.current = false;
    }
  };

  const handleCloudSync = async () => {
    if (cloudBusyRef.current || enteringRef.current) return;
    cloudBusyRef.current = true;
    soundEngine.playClick();
    setCloudSyncing(true);
    try {
      const ok = await pushSteamCloudBackup();
      if (!mountedRef.current || enteringRef.current) return;
      const nextStatus = getSteamBridgeStatus();
      setSteamStatus(nextStatus);
      if (ok) {
        soundEngine.playSecretUnlock();
        showToast('Steam Cloud / 桌面云端存档备份已完成');
      } else if (nextStatus.isElectron) {
        const errCode = getLastSteamCloudError();
        if (errCode === 'EMPTY_INSTALL') {
          showToast('当前尚未创建任何冒险存档，暂无需上传云端备份');
        } else if (errCode === 'PAYLOAD_TOO_LARGE') {
          showToast('云端存档体积超出上限，建议改用「跨设备同步码」手动备份');
        } else if (errCode === 'IN_FLIGHT') {
          showToast('云存档同步正在进行中，请稍候再试');
        } else if (errCode === 'STEAM_CLOUD_FALLBACK_LOCAL') {
          showToast('Steam Cloud 暂未写入（可能未开启云同步或受限），已安全备份至本地桌面存档');
        } else {
          showToast(
            `桌面云端存档写入失败${errCode ? `（${errCode}）` : ''}，请稍后重试或使用同步码备份`
          );
        }
      } else {
        showToast('当前为浏览器预览模式，请使用「跨设备同步码」手动导出备份');
      }
    } finally {
      cloudBusyRef.current = false;
      if (mountedRef.current) {
        setCloudSyncing(false);
      }
    }
  };

  const handleCloudPull = async () => {
    if (cloudBusyRef.current || enteringRef.current) return;
    cloudBusyRef.current = true;
    soundEngine.playClick();
    setCloudPulling(true);
    try {
      const res = await pullSteamCloudBackup();
      if (res.ok) {
        if (onSaveSlotChanged) {
          onSaveSlotChanged();
        } else if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('furrytown:save-slot-changed'));
        }
      }
      if (!mountedRef.current || enteringRef.current) return;
      setSteamStatus(getSteamBridgeStatus());
      if (res.ok) {
        soundEngine.playSecretUnlock();
        refreshSlots();
      }
      showToast(res.message);
    } finally {
      cloudBusyRef.current = false;
      if (mountedRef.current) {
        setCloudPulling(false);
      }
    }
  };

  return (
    <div
      ref={rootRef}
      data-px-theme="cabin"
      data-title-screen="furry-town"
      className={`fixed inset-0 z-[45] flex flex-col justify-between overflow-hidden bg-[#1b1512] transition-opacity duration-200 ${
        entering ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Bespoke Panoramic Key Art + Live 60fps Viaduct Train / Weather / Characters */}
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        className="pixel-art pointer-events-none absolute inset-0 h-full w-full object-cover object-[28%_center] sm:object-center"
      />

      {/* Subtle top/bottom vignette keeping the central valley completely unobstructed */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(20,12,6,0.34) 0%, rgba(20,12,6,0.0) 32%, rgba(20,12,6,0.0) 72%, rgba(20,12,6,0.52) 100%)',
        }}
      />

      {/* Top Controls Bar */}
      <div className="relative z-10 flex w-full items-center justify-between pl-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))] pt-[max(0.625rem,var(--safe-top))] sm:pl-[max(1.5rem,var(--safe-left))] sm:pr-[max(1.5rem,var(--safe-right))] sm:pt-[max(0.75rem,var(--safe-top))] [@media(max-height:460px)]:pt-[max(0.375rem,var(--safe-top))]">
        <div className="px-hud-bar gap-1.5">
          <span className="px-plate !py-0.5 text-[10px]">
            {EDITION.isSteam
              ? 'STEAM EDITION'
              : EDITION.isMobileGame
                ? 'MOBILE EDITION'
                : EDITION.isMobileStudy
                  ? 'STUDY EDITION'
                  : 'WEB EDITION'}
          </span>
          <span className="hidden items-center gap-1 text-[11px] font-black text-[#3b210e] sm:inline-flex">
            <PixelUiIcon name={season} size={13} />
            <span>{seasonMeta.label}</span>
          </span>
        </div>

        <div className="px-hud-bar gap-1.5">
          <button
            type="button"
            disabled={entering || cloudSyncing || cloudPulling}
            onClick={() => {
              if (enteringRef.current || cloudBusyRef.current) return;
              soundEngine.playClick();
              setSeason(cycleTownSeason());
            }}
            className="px-btn !px-2 text-[11px]"
          >
            <PixelUiIcon name={season} size={13} />
            <span>四季</span>
          </button>
          <button
            type="button"
            disabled={entering || cloudSyncing || cloudPulling}
            onClick={() => {
              if (enteringRef.current || cloudBusyRef.current) return;
              soundEngine.playClick();
              onCycleSky();
            }}
            className="px-btn !px-2 text-[11px]"
          >
            <PixelUiIcon
              name={skyMode === 'day' ? 'sun' : skyMode === 'sunset' ? 'sunset' : 'rain'}
              size={13}
            />
            <span>{skyMode === 'day' ? '白昼' : skyMode === 'sunset' ? '晚霞' : '夜雨'}</span>
          </button>
          <button
            type="button"
            data-bgm-mute-toggle="true"
            disabled={entering || cloudSyncing || cloudPulling}
            onClick={toggleMute}
            aria-label="切换音乐静音"
            aria-pressed={muted}
            className="px-btn px-btn-icon"
          >
            <PixelUiIcon name={muted ? 'mute' : 'music'} size={14} />
          </button>
        </div>
      </div>

      {/* Golden-Ratio Title Composition: Logo floating cleanly in upper sky negative space,
          Live Save Plaque + Command Menu anchored neatly to lower-right so cottage/bridge/onsen/lighthouse
          and foreground protagonist showcase stay 100% unobstructed at 1280x610! */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-between overflow-y-auto pl-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))] py-2 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] sm:py-3 [@media(max-height:460px)]:gap-1.5 [@media(max-height:460px)]:py-1">
        {/* Upper Sky Negative Space: Handcrafted Wooden Town Signboard */}
        <div className="stardew-wood anim-bob mt-0.5 px-3.5 py-2 text-center sm:mt-1 sm:px-8 sm:py-3 [@media(max-height:460px)]:mt-0 [@media(max-height:460px)]:px-4 [@media(max-height:460px)]:py-1.5">
          <div className="flex items-center justify-center gap-2.5">
            <PixelUiIcon name="paw" size={24} />
            <h1
              className="text-3xl font-black tracking-[0.16em] text-[#3b1e0a] sm:text-4xl [@media(max-height:460px)]:text-2xl"
              style={{
                textShadow: '0 3px 0 #fae094, 0 5px 0 rgba(42,23,11,0.28)',
              }}
            >
              {EDITION.appTitle}
            </h1>
            <PixelUiIcon name="paw" size={24} />
          </div>
          <div className="mt-1.5 inline-flex flex-col items-center gap-0.5 border-2 border-[#2a170b] bg-[#462410] px-2.5 py-0.5 text-[10px] font-black tracking-[0.12em] text-[#fde59c] sm:flex-row sm:gap-2 sm:px-3 sm:text-[11px] [@media(max-height:460px)]:mt-1 [@media(max-height:460px)]:flex-row [@media(max-height:460px)]:gap-1.5">
            <span className="whitespace-nowrap">{EDITION.appEnTitle}</span>
            <span className="hidden sm:inline [@media(max-height:460px)]:inline" aria-hidden="true">·</span>
            <span className="whitespace-nowrap">治愈小镇 × 动作肉鸽 × 怪谈物语</span>
          </div>
        </div>

        {/* Lower-Right Indie Stack (keeps left-center cottage & foreground characters wide open!) */}
        <div className="flex w-full flex-col items-center gap-2 sm:items-end [@media(max-height:460px)]:gap-1.5">
          {/* Sleek Live Save Summary Plaque (shown cleanly when an existing save or active progress exists) */}
          {showLiveSavePlaque && (
            <section
              data-testid="title-live-save-plaque"
              aria-label="当前存档进度摘要"
              className="stardew-wood w-full max-w-[324px] px-2.5 py-2 [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-1 [@media(max-height:460px)_and_(min-width:640px)]:flex [@media(max-height:460px)_and_(min-width:640px)]:max-w-full [@media(max-height:460px)_and_(min-width:640px)]:items-center [@media(max-height:460px)_and_(min-width:640px)]:justify-between [@media(max-height:460px)_and_(min-width:640px)]:gap-1.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#c79557]/85 pb-1.5 [@media(max-height:460px)]:pb-1 [@media(max-height:460px)_and_(min-width:640px)]:min-w-0 [@media(max-height:460px)_and_(min-width:640px)]:shrink [@media(max-height:460px)_and_(min-width:640px)]:border-b-0 [@media(max-height:460px)_and_(min-width:640px)]:pb-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <PixelUiIcon name="paw" size={13} />
                  <span
                    className="truncate text-[11px] font-black text-[#2a170b]"
                    title={displayIdentity}
                  >
                    {displayIdentity}
                  </span>
                </div>
                <span className="shrink-0 border border-[#2a170b] bg-[#462410] px-1.5 py-0.5 text-[10px] font-black leading-none tracking-wider text-[#fde59c]">
                  存档 {activeSlotId}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1 [@media(max-height:460px)]:mt-1 [@media(max-height:460px)_and_(min-width:640px)]:mt-0 [@media(max-height:460px)_and_(min-width:640px)]:shrink-0">
                <span
                  data-testid="save-plaque-coins"
                  title="蜜罐币余额"
                  className="inline-flex items-center gap-1 border border-[#2a170b] bg-[#fef3c7] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#5c2c0e] shadow-[1px_1px_0_0_#2a170b]"
                >
                  <PixelUiIcon name="honey" size={11} />
                  <span>{liveSaveStats.honeyCoins} 蜜罐币</span>
                </span>
                <span
                  data-testid="save-plaque-story"
                  title="主线剧情进度"
                  className="inline-flex items-center gap-1 border border-[#2a170b] bg-[#fff6e0] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#3b210e] shadow-[1px_1px_0_0_#2a170b]"
                >
                  <PixelUiIcon name="book" size={11} />
                  <span>
                    主线 {liveSaveStats.storyCompleted}/{liveSaveStats.storyTotal}
                  </span>
                </span>
                <span
                  data-testid="save-plaque-dungeon"
                  title="深渊地牢通关次数"
                  className="inline-flex items-center gap-1 border border-[#2a170b] bg-[#fde8df] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#5c1f14] shadow-[1px_1px_0_0_#2a170b]"
                >
                  <PixelUiIcon name="sword" size={11} />
                  <span>地牢 {liveSaveStats.dungeonClears}通</span>
                </span>
                {liveSaveStats.keepsakeCount > 0 && (
                  <span
                    data-testid="save-plaque-keepsakes"
                    title="满级羁绊信物收集"
                    className="inline-flex items-center gap-1 border border-[#2a170b] bg-[#fce7f3] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#6b1941] shadow-[1px_1px_0_0_#2a170b]"
                  >
                    <PixelUiIcon name="heart" size={11} />
                    <span>
                      信物 {liveSaveStats.keepsakeCount}/{liveSaveStats.keepsakeTotal}
                    </span>
                  </span>
                )}
              </div>
            </section>
          )}

          {/* Primary Action Command Menu */}
          <div
            ref={menuListRef}
            role="menu"
            aria-label="主标题菜单"
            className="stardew-wood flex w-full max-w-[324px] flex-col gap-1.5 p-2 [@media(max-height:460px)]:max-w-full [@media(max-height:460px)]:flex-row [@media(max-height:460px)]:flex-wrap [@media(max-height:460px)]:gap-1.5 [@media(max-height:460px)]:p-1.5"
          >
            {menuActions.map((item, idx) => {
              const focused = idx === safeFocusedIdx;
              const isPrimary = item.id === 'continue';
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    menuButtonRefs.current[idx] = el;
                  }}
                  type="button"
                  role="menuitem"
                  disabled={entering || cloudSyncing || cloudPulling}
                  data-menu-id={item.id}
                  data-focused={focused ? 'true' : 'false'}
                  aria-current={focused ? 'true' : undefined}
                  onMouseEnter={() => setFocusedIdx(idx)}
                  onFocus={() => setFocusedIdx(idx)}
                  onClick={item.run}
                  className={`px-touch-pill flex w-full items-center justify-between !px-2.5 !py-[7px] text-left transition-transform duration-75 [@media(max-height:460px)]:w-auto [@media(max-height:460px)]:min-w-[116px] [@media(max-height:460px)]:flex-1 [@media(max-height:460px)]:!px-2 [@media(max-height:460px)]:!py-1.5 ${
                    isPrimary ? 'px-touch-honey' : 'px-touch-parchment'
                  } ${focused ? '-translate-x-0.5' : ''}`}
                  style={
                    focused
                      ? {
                          boxShadow:
                            '0 0 0 2px #fde047, inset 0 0 0 2px #fff7cc, 3px 3px 0 0 #2a170b',
                          filter: 'brightness(1.06)',
                          outline: 'none',
                        }
                      : undefined
                  }
                >
                  <span className="flex min-w-0 items-center gap-1.5 text-xs font-black">
                    <PixelSelectionCaret active={focused} />
                    <PixelUiIcon name={item.icon} size={15} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.sub && (
                    <span className="ml-2 inline-flex max-w-[136px] shrink-0 items-center gap-1 truncate text-[10px] font-bold opacity-85 [@media(max-height:460px)]:hidden">
                      {isPrimary && hasActiveSave && <PixelUiIcon name="honey" size={11} />}
                      <span className="truncate">{item.sub}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {statusToast && !anyModalOpen && (
            <div
              role="status"
              aria-live="polite"
              className="stardew-tag px-3 py-1 text-[11px] font-black"
            >
              {statusToast}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Version & Controls Strip */}
      <div className="relative z-10 flex w-full flex-wrap items-center justify-between gap-2 pl-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))] pb-[max(0.625rem,var(--safe-bottom))] text-[11px] font-black text-[#fef3d6] sm:pl-[max(1.5rem,var(--safe-left))] sm:pr-[max(1.5rem,var(--safe-right))] [@media(max-height:460px)]:pb-[max(0.375rem,var(--safe-bottom))]">
        <div className="flex items-center gap-1.5">
          <span className="px-plate">{EDITION.versionLabel}</span>
          {gamepadName && (
            <span
              data-testid="title-gamepad-pill"
              className="px-plate inline-flex items-center gap-1"
              title={gamepadName}
            >
              <PixelUiIcon name="gamepad" size={12} />
              <span>手柄已连接</span>
            </span>
          )}
        </div>
        <span className="px-plate hidden sm:inline-flex">
          {gamepadName
            ? '十字键 / 摇杆 选择 · A 确认 · B 返回 · 100% 离线本地存档'
            : 'W/S / ↑↓ 选择 · Enter / Space 进入 · 100% 离线本地存档'}
        </span>
      </div>

      {/* 3-Slot Independent Save Picker Pixel Modal */}
      {saveSlotsOpen && (
        <div
          className="safe-modal-pad fixed inset-0 z-[48] flex items-center justify-center bg-black/65"
          onMouseDown={(e) => {
            saveSlotsBackdropDownRef.current =
              e.button === 0 &&
              e.target === e.currentTarget &&
              saveSlotsModalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
          }}
          onClick={(e) => {
            const shouldClose = saveSlotsBackdropDownRef.current;
            saveSlotsBackdropDownRef.current = false;
            if (
              shouldClose &&
              e.target === e.currentTarget &&
              saveSlotsModalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
            ) {
              soundEngine.playClick();
              setConfirmDeleteSlot(null);
              setSaveSlotsOpen(false);
            }
          }}
        >
          <div
            ref={saveSlotsModalRef}
            tabIndex={-1}
            data-px-theme="cabin"
            data-testid="save-slots-panel"
            data-esc-substate={confirmDeleteSlot !== null ? 'true' : undefined}
            role="dialog"
            aria-modal="true"
            aria-label="选择存档槽位"
            className="px-modal flex max-h-[min(92dvh,560px)] w-full max-w-3xl flex-col overflow-hidden"
          >
            <div className="px-modal-head shrink-0">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <PixelUiIcon name="save" size={18} />
                <h2 className="truncate text-sm font-black sm:text-base">
                  冒险存档槽位 ({usedSlotsCount}/3 已用)
                </h2>
              </div>
              <button
                type="button"
                aria-label="关闭存档面板"
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmDeleteSlot(null);
                  setSaveSlotsOpen(false);
                }}
                className="px-close shrink-0 text-xs font-black"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-3.5">
              {statusToast && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-2.5 flex items-center gap-2 border-2 border-[#2a170b] bg-[#fef3c7] px-3 py-1.5 text-xs font-black text-[#3b210e]"
                >
                  <PixelUiIcon name="check" size={14} />
                  <span>{statusToast}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {slots.map((slot) => {
                  const isActive = slot.slotId === activeSlotId;
                  const isConfirmingDelete = confirmDeleteSlot === slot.slotId;
                  const slotStoryCompleted = slot.empty
                    ? 0
                    : readSlotStoryCompleted(
                        slot.slotId,
                        isActive,
                        liveSaveStats.storyCompleted
                      );
                  const slotHoneyCoins = isActive ? liveSaveStats.honeyCoins : slot.honeyCoins;
                  const slotDungeonClears = isActive
                    ? liveSaveStats.dungeonClears
                    : slot.dungeonClears;
                  const slotCharacter = isActive ? character : slot.character;
                  const slotPet = isActive ? pet : slot.pet;
                  const slotCharName = isActive
                    ? character.nickname?.trim() || slot.charName
                    : slot.charName;
                  const slotSpecies = isActive ? character.species || slot.species : slot.species;

                  return (
                    <div
                      key={slot.slotId}
                      data-testid={`save-slot-card-${slot.slotId}`}
                      className="px-card flex flex-col justify-between p-2.5"
                      style={
                        isActive
                          ? { outline: '2px solid #e7a93b', outlineOffset: '-4px' }
                          : undefined
                      }
                    >
                      <div>
                        {/* Card Top Badge Row */}
                        <div className="flex items-center justify-between border-b-2 border-[#c79557] pb-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="px-plate !py-0.5 text-[11px]">
                              存档 {slot.slotId}
                            </span>
                            {isActive && (
                              <span className="border-2 border-[#2a170b] bg-[#166534] px-1.5 py-0.5 text-[10px] font-black text-[#f3fff8]">
                                当前
                              </span>
                            )}
                          </div>
                          {!slot.empty && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#754a26]">
                              <PixelUiIcon name="clock" size={11} />
                              <span>{formatSlotTimestamp(slot.updatedAt)}</span>
                            </span>
                          )}
                        </div>

                        {/* Populated Slot Content */}
                        {!slot.empty ? (
                          <div className="mt-2 flex flex-col gap-2">
                            <div className="flex items-center gap-2.5">
                              <SlotPortraitCanvas character={slotCharacter} pet={slotPet} />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-black text-[#2a170b]">
                                  {slotCharName}
                                </div>
                                <div className="mt-0.5 truncate text-[11px] font-bold text-[#754a26]">
                                  {getSpeciesLabel(slotSpecies)}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-1 border-2 border-[#c79557] bg-[#f7e7c5] p-1.5 text-[10px] font-black text-[#3b210e]">
                              <div
                                className="flex flex-col items-center gap-0.5"
                                title="蜜罐币余额"
                              >
                                <PixelUiIcon name="honey" size={13} />
                                <span className="whitespace-nowrap tabular-nums">
                                  {slotHoneyCoins} 蜜罐币
                                </span>
                              </div>
                              <div
                                className="flex flex-col items-center gap-0.5"
                                title="主线剧情进度"
                              >
                                <PixelUiIcon name="book" size={13} />
                                <span className="whitespace-nowrap tabular-nums">
                                  {slotStoryCompleted}/{liveSaveStats.storyTotal}
                                </span>
                              </div>
                              <div
                                className="flex flex-col items-center gap-0.5"
                                title="深渊地牢通关次数"
                              >
                                <PixelUiIcon name="sword" size={13} />
                                <span className="whitespace-nowrap tabular-nums">
                                  地牢 {slotDungeonClears}通
                                </span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* Empty Slot Content */
                          <div className="mt-2 flex flex-col items-center gap-1.5 py-1.5 text-center">
                            <div className="flex h-10 w-10 items-center justify-center border-2 border-dashed border-[#b88246] bg-[#f6e6c4]">
                              <PixelUiIcon name="sparkle" size={18} />
                            </div>
                            <div className="text-xs font-black text-[#5c3618]">空存档槽位</div>
                            <input
                              ref={(el) => {
                                emptySlotInputRefs.current[slot.slotId] = el;
                              }}
                              type="text"
                              maxLength={12}
                              disabled={entering || cloudSyncing || cloudPulling}
                              value={newSlotNames[slot.slotId]}
                              onChange={(e) =>
                                setNewSlotNames((prev) => ({
                                  ...prev,
                                  [slot.slotId]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (
                                  e.key === 'Enter' &&
                                  !e.nativeEvent.isComposing &&
                                  e.keyCode !== 229
                                ) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleCreateSlot(slot.slotId);
                                }
                              }}
                              placeholder="自定义昵称（可选）"
                              aria-label={`存档 ${slot.slotId} 角色昵称`}
                              className="w-full border-2 border-[#2a170b] bg-[#fffaf0] px-2 py-1 text-xs font-bold text-[#2a170b] outline-none focus:border-[#b47822]"
                            />
                          </div>
                        )}
                      </div>

                      {/* Slot Action Buttons */}
                      <div className="mt-2.5 flex flex-col gap-1.5 border-t-2 border-[#d4a96f] pt-2">
                        {!slot.empty ? (
                          <>
                            <button
                              type="button"
                              disabled={entering || cloudSyncing || cloudPulling}
                              onClick={() => handleEnterSlot(slot.slotId)}
                              className="px-touch-pill px-touch-honey flex w-full items-center justify-center gap-1.5 !py-1.5 text-xs font-black"
                            >
                              <PixelUiIcon name="play" size={14} />
                              <span>进入此档</span>
                            </button>

                            {isConfirmingDelete ? (
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  disabled={entering || cloudSyncing || cloudPulling}
                                  onClick={() => handleConfirmDeleteSlot(slot.slotId)}
                                  className="px-touch-pill px-touch-carmine flex items-center justify-center gap-1 !py-1 text-[11px] font-black"
                                >
                                  <PixelUiIcon name="trash" size={12} />
                                  <span>确认删除</span>
                                </button>
                                <button
                                  ref={(el) => {
                                    cancelDeleteBtnRefs.current[slot.slotId] = el;
                                  }}
                                  type="button"
                                  disabled={entering || cloudSyncing || cloudPulling}
                                  onClick={() => {
                                    soundEngine.playClick();
                                    restoreDeleteFocusSlotRef.current = slot.slotId;
                                    setConfirmDeleteSlot(null);
                                  }}
                                  className="px-touch-pill px-touch-parchment flex items-center justify-center !py-1 text-[11px] font-black"
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {firstEmptySlotId !== null && (
                                  <button
                                    type="button"
                                    disabled={entering || cloudSyncing || cloudPulling}
                                    onClick={() => handleDuplicateSlot(slot.slotId)}
                                    className="px-btn flex-1 justify-center !min-h-[26px] !px-2 text-[11px]"
                                    title={`复制到 存档 ${firstEmptySlotId}`}
                                  >
                                    <PixelUiIcon name="copy" size={12} />
                                    <span>复制到空槽</span>
                                  </button>
                                )}
                                <button
                                  ref={(el) => {
                                    deleteBtnRefs.current[slot.slotId] = el;
                                  }}
                                  type="button"
                                  disabled={entering || cloudSyncing || cloudPulling}
                                  onClick={() => {
                                    if (enteringRef.current || cloudBusyRef.current) return;
                                    soundEngine.playClick();
                                    setConfirmDeleteSlot(slot.slotId);
                                  }}
                                  className="px-btn justify-center !min-h-[26px] !px-2 text-[11px]"
                                  aria-label={`删除存档 ${slot.slotId}`}
                                >
                                  <PixelUiIcon name="trash" size={12} />
                                  <span>删除</span>
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={entering || cloudSyncing || cloudPulling}
                            onClick={() => handleCreateSlot(slot.slotId)}
                            className="px-touch-pill px-touch-herb flex w-full items-center justify-center gap-1.5 !py-1.5 text-xs font-black"
                          >
                            <PixelUiIcon name="play" size={14} />
                            <span>在此槽新建存档</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pinned Bottom Bar: New Adventure Slot CTA + Cross-device Sync + Steam Cloud Status */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[#b88246] bg-[#f4e2bc] px-3 py-2 sm:px-4">
              <div className="flex flex-wrap items-center gap-2">
                {firstEmptySlotId !== null ? (
                  <button
                    type="button"
                    disabled={entering || cloudSyncing || cloudPulling}
                    onClick={() => {
                      const targetSlotId =
                        listSaveSlots({ readOnly: true }).find((s) => s.empty)?.slotId ?? null;
                      if (targetSlotId !== null) {
                        handleCreateSlot(targetSlotId);
                      } else {
                        refreshSlots();
                      }
                    }}
                    className="px-touch-pill px-touch-herb inline-flex items-center justify-center gap-1.5 !px-3 !py-1.5 text-xs font-black"
                    title={`在 存档 ${firstEmptySlotId} 新建冒险存档`}
                  >
                    <PixelUiIcon name="play" size={13} />
                    <span>新建冒险存档</span>
                  </button>
                ) : (
                  <span
                    data-testid="save-slots-full-hint"
                    className="px-plate inline-flex items-center gap-1.5 text-[11px]"
                  >
                    <PixelUiIcon name="save" size={12} />
                    <span>3 个存档槽位已满，如需新建请先清空任一旧档</span>
                  </span>
                )}
                <button
                  type="button"
                  disabled={entering || cloudSyncing || cloudPulling}
                  onClick={() => {
                    if (enteringRef.current || cloudBusyRef.current) return;
                    soundEngine.playClick();
                    setSaveSlotsOpen(false);
                    onOpenBackup();
                  }}
                  className="px-btn !min-h-[30px] !px-2.5 text-xs"
                >
                  <PixelUiIcon name="backup" size={14} />
                  <span>跨设备同步码 / 备份</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="px-plate inline-flex items-center gap-1.5 text-[11px]">
                  <PixelUiIcon name={steamStatus.steamConnected ? 'check' : 'save'} size={12} />
                  <span>{steamStatus.modeLabel}</span>
                </span>
                <span className="text-[10px] font-bold text-[#754a26]">Esc / B 返回</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upgraded Audio / Video / Steam Settings Modal */}
      {settingsOpen && (
        <div
          className="safe-modal-pad fixed inset-0 z-[48] flex items-center justify-center bg-black/65"
          onMouseDown={(e) => {
            settingsBackdropDownRef.current =
              e.button === 0 &&
              !cloudBusyRef.current &&
              e.target === e.currentTarget &&
              settingsModalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
          }}
          onClick={(e) => {
            const shouldClose = settingsBackdropDownRef.current;
            settingsBackdropDownRef.current = false;
            if (
              !cloudBusyRef.current &&
              shouldClose &&
              e.target === e.currentTarget &&
              settingsModalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
            ) {
              soundEngine.playClick();
              setSettingsOpen(false);
            }
          }}
        >
          <div
            ref={settingsModalRef}
            tabIndex={-1}
            data-px-theme="cabin"
            data-testid="title-settings-modal"
            role="dialog"
            aria-modal="true"
            aria-label="画面与音频设置"
            className="px-modal flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden"
          >
            <div className="px-modal-head shrink-0">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <PixelUiIcon name="settings" size={17} />
                <h2 className="truncate text-sm font-black">《{EDITION.appTitle}》画面与音频设置</h2>
              </div>
              <button
                type="button"
                aria-label="关闭设置"
                disabled={cloudSyncing || cloudPulling}
                onClick={() => {
                  if (cloudBusyRef.current) return;
                  soundEngine.playClick();
                  setSettingsOpen(false);
                }}
                className="px-close shrink-0 text-xs font-black"
              >
                ×
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
              {statusToast && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2 border-2 border-[#2a170b] bg-[#fef3c7] px-2.5 py-1.5 text-[11px] font-black text-[#3b210e]"
                >
                  <PixelUiIcon name="check" size={13} />
                  <span>{statusToast}</span>
                </div>
              )}

              {/* Independent BGM Volume + Mute */}
              <div className="px-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name={muted ? 'mute' : 'music'} size={14} />
                    <span>背景音乐音量</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-plate !py-0.5 text-[10px]">
                      {muted ? '静音' : `${Math.round(bgmVolume * 100)}%`}
                    </span>
                    <button
                      type="button"
                      data-bgm-mute-toggle="true"
                      disabled={entering || cloudSyncing || cloudPulling}
                      onClick={toggleMute}
                      aria-pressed={muted}
                      className="px-btn !min-h-[24px] !px-2 text-[10px]"
                    >
                      {muted ? '取消静音' : '静音'}
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={muted ? 0 : Math.round(bgmVolume * 100)}
                  onChange={(e) => handleBgmVolumeChange(Number(e.target.value) / 100)}
                  aria-label="背景音乐音量"
                  className="mt-2 w-full accent-[#b47822]"
                />
              </div>

              {/* Independent SFX Volume + Test Chime */}
              <div className="px-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name="volume" size={14} />
                    <span>互动音效音量</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-plate !py-0.5 text-[10px]">
                      {Math.round(sfxVolume * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={handleTestSfx}
                      className="px-btn !min-h-[24px] !px-2 text-[10px]"
                    >
                      试听
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(sfxVolume * 100)}
                  onChange={(e) => handleSfxVolumeChange(Number(e.target.value) / 100)}
                  aria-label="互动音效音量"
                  className="mt-2 w-full accent-[#b47822]"
                />
              </div>

              {/* CRT Scanline Filter */}
              <div className="px-card p-3">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name="arcade" size={14} />
                  <span>CRT 扫描线滤镜</span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'off', label: '关闭' },
                      { id: 'subtle', label: '轻度' },
                      { id: 'classic', label: '经典' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={crtLevel === opt.id}
                      data-active={crtLevel === opt.id ? 'true' : 'false'}
                      onClick={() => handleSetCrt(opt.id)}
                      className={`px-btn justify-center !min-h-[28px] text-[11px] ${
                        crtLevel === opt.id ? 'px-btn-accent' : ''
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Window / Fullscreen Toggle */}
              <button
                type="button"
                aria-pressed={isFullscreen}
                onClick={handleToggleFullscreen}
                className="px-btn justify-between !py-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="fullscreen" size={14} />
                  <span>窗口 / 全屏切换</span>
                </span>
                <span className="px-plate !py-0.5 text-[10px]">
                  {isFullscreen ? '当前：全屏' : '当前：窗口'}
                </span>
              </button>

              {/* Steam / Desktop Bridge + Cloud Backup */}
              <div className="px-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name="save" size={14} />
                    <span>Steam / 桌面桥接</span>
                  </span>
                  <span className="px-plate !py-0.5 text-[10px]">{steamStatus.modeLabel}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#754a26]">
                    玩家：{steamStatus.playerName}
                    {steamStatus.cloudSyncedAt
                      ? ` · 上次云备份 ${formatSlotTimestamp(steamStatus.cloudSyncedAt)}`
                      : ''}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={cloudSyncing || cloudPulling}
                      onClick={handleCloudSync}
                      className="px-btn !min-h-[26px] !px-2.5 text-[11px]"
                    >
                      <PixelUiIcon name="backup" size={12} />
                      <span>{cloudSyncing ? '同步中...' : '云端备份'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={cloudSyncing || cloudPulling}
                      onClick={handleCloudPull}
                      className="px-btn !min-h-[26px] !px-2.5 text-[11px]"
                    >
                      <PixelUiIcon name="save" size={12} />
                      <span>{cloudPulling ? '拉取中...' : '从云端拉取'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Cross-device sync shortcut */}
              <button
                type="button"
                disabled={entering || cloudSyncing || cloudPulling}
                onClick={() => {
                  if (enteringRef.current || cloudBusyRef.current) return;
                  soundEngine.playClick();
                  setSettingsOpen(false);
                  onOpenBackup();
                }}
                className="px-btn justify-between !py-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="backup" size={14} />
                  <span>存档同步码 / 备份迁移</span>
                </span>
                <span className="px-plate !py-0.5 text-[10px]">打开</span>
              </button>

              <div className="border-t-2 border-[#b88246] pt-2 text-[10px] font-bold text-[#754a26]">
                离线原生运行 · 字体：方舟像素体（SIL OFL 1.1）· 发行目标：{EDITION.target} · Esc / B 关闭
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
