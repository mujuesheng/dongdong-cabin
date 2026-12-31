import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EDITION } from '../lib/editionConfig';
import {
  getConnectedGamepadName,
  subscribeGamepadConnection,
  subscribeGamepadFrame,
} from '../lib/gamepadEngine';
import {
  createNewSaveInSlot,
  deleteSaveSlot,
  duplicateSaveSlot,
  ensureSlotsInitialized,
  getActiveSlotId,
  listSaveSlots,
  saveActiveSlotSnapshot,
  switchToSaveSlot,
  type SaveSlotId,
  type SaveSlotSummary,
} from '../lib/saveSlotManager';
import { soundEngine } from '../lib/sound';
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
import { isElementTopmostDialog } from '../lib/externalDialogTracker';
import {
  KEYBINDS_CHANGED_EVENT,
  cloneKeybinds,
  formatInputCode,
  loadKeybinds,
  type DungeonActionId,
  type KeybindMap,
} from '../lib/keybinds';
import {
  WEBGL2_PREFS_EVENT,
  loadWebGL2Prefs,
  saveWebGL2Prefs,
  type WebGL2CrtLevel,
  type WebGL2UserPrefs,
} from '../lib/webgl2/webgl2Config';
import { worldBgmEngine } from '../lib/worldBgm';
import { SPECIES_OPTIONS } from '../lib/character';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface GamePauseModalProps {
  open: boolean;
  zoneLabel: string;
  onResume: () => void;
  onReturnToTitle: () => void;
  onOpenSaveBackup: () => void;
  onOpenKeybinds?: () => void;
  onSaveSlotChanged: () => void;
}

type PauseView = 'main' | 'slots' | 'settings' | 'controls';

const VIEW_TABS: ReadonlyArray<{ id: PauseView; label: string; icon: PixelUiIconName }> = [
  { id: 'main', label: '主菜单', icon: 'menu' },
  { id: 'slots', label: '存档槽位', icon: 'save' },
  { id: 'settings', label: '画面音频', icon: 'settings' },
  { id: 'controls', label: '键位手柄', icon: 'gamepad' },
];

const TOWN_CONTROL_ROWS: ReadonlyArray<{
  action: string;
  keyboard: string;
  gamepad: string;
}> = [
  { action: '自由移动', keyboard: 'WASD / 方向键', gamepad: '左摇杆 / 十字键' },
  { action: '互动 / 对话 / 进门', keyboard: 'E / Space / Enter', gamepad: 'A / Cross' },
  { action: '冲刺奔跑', keyboard: 'Shift', gamepad: 'RT / RB / LT' },
  { action: '暂停菜单 / 返回', keyboard: 'Esc', gamepad: 'Start / B' },
  { action: '世界地图 / 快捷面板 / 护照', keyboard: 'M / Ctrl+K / J', gamepad: 'Select / X (护照)' },
];

function formatPauseInputCode(code: string | null): string {
  if (!code) return '';
  if (code === ' ') return 'Space';
  return formatInputCode(code);
}

function formatPauseKeybindSlots(binds: KeybindMap, actionId: DungeonActionId): string {
  const slots = binds[actionId];
  const labels = slots
    .map((code) => formatPauseInputCode(code))
    .filter((label) => label.length > 0);
  return labels.length > 0 ? labels.join(' / ') : '未绑定';
}

function formatPauseMoveKeybinds(binds: KeybindMap): string {
  const isDefaultWasdArrows =
    binds.moveLeft[0] === 'a' &&
    binds.moveLeft[1] === 'arrowleft' &&
    binds.moveRight[0] === 'd' &&
    binds.moveRight[1] === 'arrowright' &&
    binds.up[0] === 'w' &&
    binds.up[1] === 'arrowup' &&
    binds.down[0] === 's' &&
    binds.down[1] === 'arrowdown';
  if (isDefaultWasdArrows) return 'WASD / 方向键';
  const dirs = [
    formatPauseInputCode(binds.up[0] ?? binds.up[1]),
    formatPauseInputCode(binds.moveLeft[0] ?? binds.moveLeft[1]),
    formatPauseInputCode(binds.down[0] ?? binds.down[1]),
    formatPauseInputCode(binds.moveRight[0] ?? binds.moveRight[1]),
  ].filter(Boolean);
  return dirs.length > 0 ? dirs.join(' / ') : 'WASD / 方向键';
}

function buildDungeonControlRows(
  binds: KeybindMap
): ReadonlyArray<{ action: string; keyboard: string; gamepad: string }> {
  return [
    { action: '移动与走位', keyboard: formatPauseMoveKeybinds(binds), gamepad: '左摇杆 / 十字键' },
    { action: '跳跃 / 二段跳', keyboard: formatPauseKeybindSlots(binds, 'jump'), gamepad: 'A' },
    { action: '暗影冲刺闪避', keyboard: formatPauseKeybindSlots(binds, 'dash'), gamepad: 'B' },
    { action: '近战连斩 / 普攻', keyboard: formatPauseKeybindSlots(binds, 'attack'), gamepad: 'X' },
    { action: '灵魂冲击波', keyboard: formatPauseKeybindSlots(binds, 'spell'), gamepad: 'Y' },
    { action: '凝聚灵魂回血', keyboard: formatPauseKeybindSlots(binds, 'heal'), gamepad: 'LT' },
    { action: '交互 / 长椅休息', keyboard: formatPauseKeybindSlots(binds, 'interact'), gamepad: 'RT' },
    { action: '切换武器栏', keyboard: '1-6 / 滚轮', gamepad: 'LB / RB' },
    { action: '地牢地图 / 暂停战斗', keyboard: 'M / Esc', gamepad: 'Select / Start' },
  ];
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

export function GamePauseModal({
  open,
  zoneLabel,
  onResume,
  onReturnToTitle,
  onOpenSaveBackup,
  onOpenKeybinds,
  onSaveSlotChanged,
}: GamePauseModalProps) {
  const [view, setView] = useState<PauseView>('main');
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Slots state
  const [slots, setSlots] = useState<[SaveSlotSummary, SaveSlotSummary, SaveSlotSummary]>(() => {
    ensureSlotsInitialized();
    return listSaveSlots();
  });
  const [activeSlotId, setActiveSlotId] = useState<SaveSlotId>(() => getActiveSlotId());
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<SaveSlotId | null>(null);
  const [newSlotNames, setNewSlotNames] = useState<Record<SaveSlotId, string>>({
    1: '',
    2: '',
    3: '',
  });

  // Audio / Video / Steam state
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
  const [keybinds, setKeybinds] = useState<KeybindMap>(() => loadKeybinds());

  // Guard against immediately closing on the exact frame Start opened the pause modal
  const openedAtRef = useRef<number>(0);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const skipNextMainAutoFocusRef = useRef(false);
  const deleteTriggerRefs = useRef<Partial<Record<SaveSlotId, HTMLButtonElement | null>>>({});
  const cancelDeleteBtnRef = useRef<HTMLButtonElement | null>(null);
  const emptySlotInputRefs = useRef<Partial<Record<SaveSlotId, HTMLInputElement | null>>>({});
  const backdropDownRef = useRef(false);
  const mountedRef = useRef(true);
  const openRef = useRef(open);
  openRef.current = open;
  const cloudBusyRef = useRef(false);
  const fullscreenBusyRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const exitModalFullscreenIfNeeded = useCallback((): boolean => {
    const modalEl = modalRef.current;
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
  }, []);

  const refreshSlots = useCallback(() => {
    ensureSlotsInitialized();
    setSlots(listSaveSlots());
    setActiveSlotId(getActiveSlotId());
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Reset view & refresh state each time modal opens
  useEffect(() => {
    if (!open) {
      backdropDownRef.current = false;
      skipNextMainAutoFocusRef.current = false;
      return;
    }
    openedAtRef.current =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    setView('main');
    setFocusedIdx(0);
    setConfirmDeleteSlot(null);
    setNewSlotNames({ 1: '', 2: '', 3: '' });
    setToast(null);
    refreshSlots();
    setMuted(worldBgmEngine.getStatus().muted);
    setBgmVolume(worldBgmEngine.getStatus().volume);
    setSfxVolume(soundEngine.getEffectiveSfxVolume());
    setCrtLevel(loadWebGL2Prefs().crtLevel ?? 'off');
    setIsFullscreen(isAppFullscreen());
    setSteamStatus(getSteamBridgeStatus());
    setGamepadName(getConnectedGamepadName());
    setKeybinds(loadKeybinds());
  }, [open, refreshSlots]);

  // Focus the primary main-menu button whenever opening or returning to 'main' so Enter/Space immediately resumes
  useEffect(() => {
    if (!open || view !== 'main') {
      skipNextMainAutoFocusRef.current = false;
      return;
    }
    setFocusedIdx(0);
    if (skipNextMainAutoFocusRef.current) {
      skipNextMainAutoFocusRef.current = false;
      return;
    }
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    if (activeEl && tabButtonRefs.current.some((btn) => btn === activeEl)) {
      return;
    }
    const focusPrimary = () => {
      const btn = menuButtonRefs.current[0];
      if (btn && btn.isConnected) {
        btn.focus({ preventScroll: true });
        btn.scrollIntoView({ block: 'nearest' });
        return true;
      }
      return false;
    };
    if (!focusPrimary()) {
      const rafId = window.requestAnimationFrame(() => {
        focusPrimary();
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [open, view]);

  // Focus the inline cancel button (safe default) when slot-delete confirmation opens
  useEffect(() => {
    if (!open || view !== 'slots' || confirmDeleteSlot === null) return;
    const rafId = window.requestAnimationFrame(() => {
      cancelDeleteBtnRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, view, confirmDeleteSlot]);

  useEffect(() => {
    if (!open) return;
    return subscribeDesktopFullscreenChange((fs) => {
      setIsFullscreen(fs);
      setSteamStatus(getSteamBridgeStatus());
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    return subscribeGamepadConnection((info) => {
      setGamepadName(info.connected ? info.padName : null);
    });
  }, [open]);

  // Keep live BGM & SFX state in sync with external audio changes while open
  useEffect(() => {
    if (!open) return;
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
    const onKeybindsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<KeybindMap> | undefined)?.detail;
      setKeybinds(detail ? cloneKeybinds(detail) : loadKeybinds());
    };
    const onStorageChange = (ev: StorageEvent) => {
      const key = ev.key;
      if (!key || key === 'dongdong_dungeon_keybinds_v1') {
        setKeybinds(loadKeybinds());
      }
      if (!key || key === 'dongdong_webgl2_prefs_v1') {
        setCrtLevel(loadWebGL2Prefs().crtLevel ?? 'off');
      }
      if (
        !key ||
        key === 'furry_town_active_slot_v1' ||
        key.startsWith('furry_town_slot_')
      ) {
        refreshSlots();
        setConfirmDeleteSlot(null);
      }
    };
    const onSaveSlotChangedEvent = () => {
      backdropDownRef.current = false;
      refreshSlots();
      setConfirmDeleteSlot(null);
      setNewSlotNames({ 1: '', 2: '', 3: '' });
    };
    window.addEventListener('dongdong:sfx-volume-changed', onSfxChange);
    window.addEventListener(WEBGL2_PREFS_EVENT, onWebgl2PrefsChange);
    window.addEventListener(KEYBINDS_CHANGED_EVENT, onKeybindsChange);
    window.addEventListener('storage', onStorageChange);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChangedEvent);
    return () => {
      unsubBgm();
      window.removeEventListener('dongdong:sfx-volume-changed', onSfxChange);
      window.removeEventListener(WEBGL2_PREFS_EVENT, onWebgl2PrefsChange);
      window.removeEventListener(KEYBINDS_CHANGED_EVENT, onKeybindsChange);
      window.removeEventListener('storage', onStorageChange);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChangedEvent);
    };
  }, [open, refreshSlots]);

  const dungeonControlRows = useMemo(() => buildDungeonControlRows(keybinds), [keybinds]);

  const firstEmptySlotId = useMemo<SaveSlotId | null>(() => {
    const empty = slots.find((s) => s.empty);
    return empty ? empty.slotId : null;
  }, [slots]);

  const handleReturnTitle = useCallback(() => {
    soundEngine.playClick();
    saveActiveSlotSnapshot();
    onReturnToTitle();
  }, [onReturnToTitle]);

  const handleQuitGame = useCallback(() => {
    soundEngine.playClick();
    saveActiveSlotSnapshot();
    const closed = quitDesktopGame();
    if (!closed) {
      showToast('当前为网页预览模式，在 Electron 桌面端将直接退出游戏');
    }
  }, [showToast]);

  const mainMenuItems = useMemo(() => {
    const crtText =
      crtLevel === 'classic' ? '经典' : crtLevel === 'subtle' ? '轻度' : '关闭';
    const items: Array<{
      id: string;
      icon: PixelUiIconName;
      label: string;
      sub?: string;
      primary?: boolean;
      run: () => void;
    }> = [
      {
        id: 'resume',
        icon: 'play',
        label: '继续冒险',
        sub: 'Esc / Start',
        primary: true,
        run: () => {
          soundEngine.playClick();
          onResume();
        },
      },
      {
        id: 'slots',
        icon: 'save',
        label: '存档槽位切换 (1 / 2 / 3)',
        sub: `当前：存档 ${activeSlotId}`,
        run: () => {
          soundEngine.playClick();
          refreshSlots();
          setView('slots');
        },
      },
      {
        id: 'settings',
        icon: 'settings',
        label: '画面与音频设置',
        sub: `BGM ${muted ? '静音' : `${Math.round(bgmVolume * 100)}%`} · CRT ${crtText}`,
        run: () => {
          soundEngine.playClick();
          setSteamStatus(getSteamBridgeStatus());
          setIsFullscreen(isAppFullscreen());
          setView('settings');
        },
      },
      {
        id: 'controls',
        icon: 'gamepad',
        label: '键位与手柄说明',
        sub: '键盘 + Xbox / PS / Deck',
        run: () => {
          soundEngine.playClick();
          setView('controls');
        },
      },
      {
        id: 'title',
        icon: 'door',
        label: '返回标题界面',
        sub: '自动保存快照',
        run: handleReturnTitle,
      },
    ];

    const isElectronDesktop =
      typeof window !== 'undefined' && Boolean(window.furryTownDesktop);
    if (EDITION.canQuitDesktopApp && isElectronDesktop) {
      items.push({
        id: 'quit',
        icon: 'quit',
        label: '退出游戏',
        sub: '保存并关闭',
        run: handleQuitGame,
      });
    }

    return items;
  }, [
    crtLevel,
    activeSlotId,
    muted,
    bgmVolume,
    onResume,
    refreshSlots,
    handleReturnTitle,
    handleQuitGame,
  ]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (!isElementTopmostDialog(modalRef.current)) return;

      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.repeat) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (inInput && target) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          target.blur();
          return;
        }
        if (cloudBusyRef.current) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          return;
        }
        if (confirmDeleteSlot !== null) {
          const cancelledSlot = confirmDeleteSlot;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          soundEngine.playClick();
          setConfirmDeleteSlot(null);
          window.requestAnimationFrame(() => {
            deleteTriggerRefs.current[cancelledSlot]?.focus({ preventScroll: true });
          });
          return;
        }
        if (exitModalFullscreenIfNeeded()) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        soundEngine.playClick();
        if (view !== 'main') {
          setConfirmDeleteSlot(null);
          setView('main');
        } else {
          onResume();
        }
        return;
      }

      if (inInput || view !== 'main') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (mainMenuItems.length === 0) return;

      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        const next = (focusedIdx + 1) % mainMenuItems.length;
        setFocusedIdx(next);
        menuButtonRefs.current[next]?.focus({ preventScroll: true });
        menuButtonRefs.current[next]?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playClick();
        const next = (focusedIdx - 1 + mainMenuItems.length) % mainMenuItems.length;
        setFocusedIdx(next);
        menuButtonRefs.current[next]?.focus({ preventScroll: true });
        menuButtonRefs.current[next]?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' || e.key === ' ') {
        const interactiveTarget = target?.closest('button, a, [role="button"]');
        if (interactiveTarget && !interactiveTarget.hasAttribute('data-pause-action')) {
          return;
        }
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        const actionId = interactiveTarget?.getAttribute('data-pause-action');
        const matchedItem = actionId
          ? mainMenuItems.find((item) => item.id === actionId)
          : mainMenuItems[focusedIdx];
        matchedItem?.run();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, view, confirmDeleteSlot, focusedIdx, mainMenuItems, onResume, exitModalFullscreenIfNeeded]);

  // Gamepad navigation
  const gpRef = useRef({ view, focusedIdx, mainMenuItems, onResume });
  gpRef.current = { view, focusedIdx, mainMenuItems, onResume };

  useEffect(() => {
    if (!open) return;

    return subscribeGamepadFrame((snap) => {
      if (snap.connected) {
        setGamepadName((prev) => (prev === snap.padName ? prev : snap.padName || 'Standard Gamepad'));
      }
      if (!isElementTopmostDialog(modalRef.current)) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const isEditableFocused = Boolean(
        activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable)
      );
      if (isEditableFocused) return;

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const withinOpenGuard = now - openedAtRef.current < 180;
      const st = gpRef.current;

      if (!withinOpenGuard && snap.justPressed.start) {
        if (cloudBusyRef.current) return;
        soundEngine.playClick();
        st.onResume();
        return;
      }

      // Non-'main' tabs delegate B/LB/RB/focus navigation to GlobalGamepadFocusNavigator to avoid double-handling
      if (st.view !== 'main') return;

      if (!withinOpenGuard && snap.justPressed.cancel) {
        if (exitModalFullscreenIfNeeded()) {
          return;
        }
        if (cloudBusyRef.current) return;
        soundEngine.playClick();
        st.onResume();
        return;
      }

      if (snap.justPressed.lb || snap.justPressed.rb) {
        if (cloudBusyRef.current) return;
        soundEngine.playClick();
        const curIdx = VIEW_TABS.findIndex((t) => t.id === st.view);
        const delta = snap.justPressed.rb ? 1 : -1;
        const nextTab = VIEW_TABS[(curIdx + delta + VIEW_TABS.length) % VIEW_TABS.length];
        setConfirmDeleteSlot(null);
        setView(nextTab.id);
        return;
      }

      if (snap.navDown) {
        soundEngine.playClick();
        const next = (st.focusedIdx + 1) % st.mainMenuItems.length;
        setFocusedIdx(next);
        menuButtonRefs.current[next]?.focus({ preventScroll: true });
        menuButtonRefs.current[next]?.scrollIntoView({ block: 'nearest' });
      } else if (snap.navUp) {
        soundEngine.playClick();
        const next = (st.focusedIdx - 1 + st.mainMenuItems.length) % st.mainMenuItems.length;
        setFocusedIdx(next);
        menuButtonRefs.current[next]?.focus({ preventScroll: true });
        menuButtonRefs.current[next]?.scrollIntoView({ block: 'nearest' });
      } else if (snap.justPressed.confirm) {
        st.mainMenuItems[st.focusedIdx]?.run();
      }
    });
  }, [open, exitModalFullscreenIfNeeded]);

  if (!open) return null;

  const handleQuickSaveSnapshot = () => {
    if (cloudBusyRef.current) return;
    const snap = saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
    refreshSlots();
    if (snap.persisted === false) {
      soundEngine.playHurt();
      showToast('存储空间不足，存档快照未能写入，请先清理浏览器空间');
      return;
    }
    soundEngine.playSecretUnlock();
    showToast(`已将当前进度保存至 存档 ${activeSlotId}`);
  };

  const handleSwitchSlot = (slotId: SaveSlotId) => {
    if (cloudBusyRef.current) return;
    setConfirmDeleteSlot(null);
    const res = switchToSaveSlot(slotId);
    if (res.persisted === false) {
      soundEngine.playHurt();
      refreshSlots();
      showToast('存储空间不足，存档切换未能写入，请先清理浏览器空间');
      return;
    }
    soundEngine.playSecretUnlock();
    refreshSlots();
    onSaveSlotChanged();
    showToast(`已切换至 存档 ${slotId}，角色与小镇数据已刷新`);
  };

  const handleCreateSlot = (slotId: SaveSlotId) => {
    if (cloudBusyRef.current) return;
    setConfirmDeleteSlot(null);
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
    refreshSlots();
    onSaveSlotChanged();
    showToast(`已在 存档 ${slotId} 创建并切换至新冒险`);
  };

  const handleDuplicateSlot = (fromSlot: SaveSlotId) => {
    if (cloudBusyRef.current) return;
    const activeBefore = getActiveSlotId();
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
    if (targetSlotId === activeBefore) {
      onSaveSlotChanged();
    }
    showToast(`已将 存档 ${fromSlot} 复制到 存档 ${targetSlotId}`);
  };

  const handleConfirmDeleteSlot = (slotId: SaveSlotId) => {
    if (cloudBusyRef.current) return;
    soundEngine.playClick();
    const wasActive = slotId === getActiveSlotId();
    const deleted = deleteSaveSlot(slotId);
    setConfirmDeleteSlot(null);
    refreshSlots();
    if (wasActive) {
      onSaveSlotChanged();
    }
    if (!deleted) {
      soundEngine.playHurt();
      showToast(`删除 存档 ${slotId} 失败，本地存储不可用或受限，请稍后重试`);
      window.requestAnimationFrame(() => {
        deleteTriggerRefs.current[slotId]?.focus({ preventScroll: true });
      });
      return;
    }
    showToast(`已清空 存档 ${slotId}`);
    window.requestAnimationFrame(() => {
      emptySlotInputRefs.current[slotId]?.focus({ preventScroll: true });
    });
  };

  const handleToggleMute = () => {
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
      worldBgmEngine.setMuted(true);
      setMuted(true);
      return;
    }
    worldBgmEngine.setVolume(clamped);
    setBgmVolume(worldBgmEngine.getStatus().volume);
    if (muted) {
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
    if (soundEngine.isSfxMuted()) {
      soundEngine.setSfxMuted(false);
      if (soundEngine.getSfxVolume() <= 0.001) {
        soundEngine.setSfxVolume(0.8);
      }
      setSfxVolume(soundEngine.getEffectiveSfxVolume());
    }
    soundEngine.playSecretUnlock();
  };

  const handleSetCrt = (next: WebGL2CrtLevel) => {
    soundEngine.playClick();
    setCrtLevel(next);
    const cur = loadWebGL2Prefs();
    saveWebGL2Prefs({
      ...cur,
      enabled: next !== 'off' ? true : cur.enabled,
      crtLevel: next,
    });
  };

  const handleToggleFullscreen = async () => {
    if (fullscreenBusyRef.current) return;
    fullscreenBusyRef.current = true;
    soundEngine.playClick();
    try {
      const next = await toggleAppFullscreen();
      if (!mountedRef.current || !openRef.current) return;
      setIsFullscreen(next);
      setSteamStatus(getSteamBridgeStatus());
    } finally {
      fullscreenBusyRef.current = false;
    }
  };

  const handleCloudSync = async () => {
    if (cloudBusyRef.current || cloudSyncing || cloudPulling) return;
    cloudBusyRef.current = true;
    soundEngine.playClick();
    setCloudSyncing(true);
    try {
      saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
      const ok = await pushSteamCloudBackup();
      if (!mountedRef.current || !openRef.current) return;
      const nextStatus = getSteamBridgeStatus();
      setSteamStatus(nextStatus);
      if (ok) {
        soundEngine.playSecretUnlock();
        showToast('Steam Cloud / 桌面云端存档已同步');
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
        showToast('当前为浏览器预览模式，请点击「跨设备同步码」导出备份');
      }
    } finally {
      cloudBusyRef.current = false;
      if (mountedRef.current) {
        setCloudSyncing(false);
      }
    }
  };

  const handleCloudPull = async () => {
    if (cloudBusyRef.current || cloudSyncing || cloudPulling) return;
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
      if (!mountedRef.current || !openRef.current) return;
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
      className="safe-modal-pad fixed inset-0 z-[90] flex items-center justify-center bg-black/65 [@media(max-height:480px)]:pt-[max(0.25rem,var(--safe-top))] [@media(max-height:480px)]:pr-[max(0.25rem,var(--safe-right))] [@media(max-height:480px)]:pb-[max(0.25rem,var(--safe-bottom))] [@media(max-height:480px)]:pl-[max(0.25rem,var(--safe-left))]"
      onMouseDown={(e) => {
        if (cloudBusyRef.current) {
          backdropDownRef.current = false;
          return;
        }
        backdropDownRef.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (cloudBusyRef.current) return;
        if (
          shouldClose &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          soundEngine.playClick();
          onResume();
        }
      }}
    >
      <div
        ref={modalRef}
        data-px-theme="cabin"
        data-testid="game-pause-modal"
        data-gamepad-owned={view === 'main' ? 'true' : undefined}
        data-esc-substate={confirmDeleteSlot !== null ? 'true' : undefined}
        role="dialog"
        aria-modal="true"
        aria-label="游戏暂停菜单"
        className="px-modal flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden [@media(max-height:480px)]:max-h-full"
      >
        {/* Slim Header Bar */}
        <div
          className="px-modal-head flex items-center justify-between gap-2 px-4 py-2.5 !text-[#fff9e6] [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1"
          style={{ color: '#fff9e6' }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <PixelUiIcon name="menu" size={18} />
            <h2
              className="truncate text-base font-black !text-[#fff9e6]"
              style={{ color: '#fff9e6', textShadow: '0 2px 0 #2a170b' }}
            >
              游戏暂停
            </h2>
            <span
              className="hidden text-xs font-bold !text-[#fff9e6] sm:inline"
              style={{ color: '#fff9e6' }}
            >
              {zoneLabel || '福瑞小镇'} · 存档 {activeSlotId}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {gamepadName && (
              <span
                className="px-plate hidden items-center gap-1 !py-0.5 text-[10px] !text-[#fff9e6] sm:inline-flex"
                style={{ color: '#fff9e6' }}
                title={gamepadName}
              >
                <PixelUiIcon name="gamepad" size={11} />
                <span>手柄</span>
              </span>
            )}
            <button
              type="button"
              disabled={cloudSyncing || cloudPulling}
              aria-label="继续冒险"
              onClick={() => {
                if (cloudBusyRef.current) return;
                soundEngine.playClick();
                onResume();
              }}
              className="px-close text-xs font-black !text-[#fff9e6] disabled:cursor-not-allowed disabled:opacity-50"
              style={{ color: '#fff9e6' }}
            >
              ×
            </button>
          </div>
        </div>

        {/* Clean View Switcher Tabs */}
        <div
          role="tablist"
          aria-label="暂停菜单分页"
          onKeyDown={(e) => {
            if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (cloudBusyRef.current) return;
            if (e.altKey || e.ctrlKey || e.metaKey) return;
            const focusedTabIdx = tabButtonRefs.current.findIndex((btn) => btn === e.target);
            const curIdx =
              focusedTabIdx >= 0 ? focusedTabIdx : VIEW_TABS.findIndex((t) => t.id === view);
            if (curIdx < 0) return;
            let nextIdx: number | null = null;
            if (e.key === 'ArrowRight') {
              nextIdx = (curIdx + 1) % VIEW_TABS.length;
            } else if (e.key === 'ArrowLeft') {
              nextIdx = (curIdx - 1 + VIEW_TABS.length) % VIEW_TABS.length;
            } else if (e.key === 'Home') {
              nextIdx = 0;
            } else if (e.key === 'End') {
              nextIdx = VIEW_TABS.length - 1;
            }
            if (nextIdx === null || nextIdx === curIdx) return;
            e.preventDefault();
            e.stopPropagation();
            const nextTab = VIEW_TABS[nextIdx];
            if (!nextTab) return;
            soundEngine.playClick();
            if (nextTab.id === 'main' && view !== 'main') {
              skipNextMainAutoFocusRef.current = true;
            }
            setConfirmDeleteSlot(null);
            setView(nextTab.id);
            tabButtonRefs.current[nextIdx]?.focus({ preventScroll: true });
          }}
          className="grid shrink-0 grid-cols-4 gap-1 border-b-2 border-[#b88246] bg-[#ebd1a1] px-2 py-1.5 sm:gap-1.5 sm:px-3 sm:py-2 [@media(max-height:480px)]:py-1"
        >
          {VIEW_TABS.map((tab, idx) => {
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                id={`pause-tab-${tab.id}`}
                ref={(el) => {
                  tabButtonRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                disabled={cloudSyncing || cloudPulling}
                aria-selected={active}
                aria-controls={active ? `pause-panel-${tab.id}` : undefined}
                tabIndex={active ? 0 : -1}
                data-pause-tab={tab.id}
                data-active={active ? 'true' : 'false'}
                onClick={() => {
                  if (cloudBusyRef.current) return;
                  soundEngine.playClick();
                  setConfirmDeleteSlot(null);
                  setView(tab.id);
                }}
                className="px-tab justify-center !px-1 !py-1.5 text-[11px] disabled:cursor-not-allowed disabled:opacity-50 sm:!px-1.5 [@media(max-height:480px)]:!py-1"
              >
                <span className="hidden shrink-0 sm:inline-flex">
                  <PixelUiIcon name={tab.icon} size={13} />
                </span>
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-3.5 pb-5 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1.5">
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 border-2 border-[#2a170b] bg-[#fef3c7] px-3 py-1.5 text-xs font-black text-[#3b210e]"
            >
              <PixelUiIcon name="check" size={14} />
              <span>{toast}</span>
            </div>
          )}

          {/* VIEW 1: MAIN MENU */}
          {view === 'main' && (
            <div
              role="tabpanel"
              id="pause-panel-main"
              aria-labelledby="pause-tab-main"
              className="flex flex-col gap-2 [@media(max-height:480px)]:gap-1"
            >
              {mainMenuItems.map((item, idx) => {
                const focused = idx === focusedIdx;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      menuButtonRefs.current[idx] = el;
                    }}
                    type="button"
                    data-pause-action={item.id}
                    onMouseEnter={() => setFocusedIdx(idx)}
                    onFocus={() => setFocusedIdx(idx)}
                    onClick={item.run}
                    className={`px-touch-pill flex w-full items-center justify-between !px-3.5 !py-2.5 text-left [@media(max-height:480px)]:!py-1.5 ${
                      item.primary ? 'px-touch-honey' : 'px-touch-parchment'
                    }`}
                    style={
                      focused
                        ? { outline: '2px solid #fde047', outlineOffset: '-4px' }
                        : undefined
                    }
                  >
                    <span className="flex items-center gap-2 text-xs font-black sm:text-sm">
                      <PixelUiIcon name={item.icon} size={16} />
                      <span>{focused ? `▸ ${item.label}` : item.label}</span>
                    </span>
                    {item.sub && (
                      <span className="text-[10px] font-bold opacity-85 sm:text-[11px]">
                        {item.sub}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#c79557] pt-2 text-[10px] font-bold text-[#754a26] [@media(max-height:480px)]:hidden">
                <span>所在区域：{zoneLabel || '福瑞小镇'}</span>
                <span>↑↓ / 十字键 选择 · Enter / A 确认 · LB/RB 切换分页</span>
              </div>
            </div>
          )}

          {/* VIEW 2: 3-SLOT SAVE SWITCHER */}
          {view === 'slots' && (
            <div
              role="tabpanel"
              id="pause-panel-slots"
              aria-labelledby="pause-tab-slots"
              className="flex flex-col gap-2.5 pb-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={cloudSyncing || cloudPulling}
                  onClick={handleQuickSaveSnapshot}
                  className="px-touch-pill px-touch-honey flex items-center gap-1.5 !px-3 !py-1.5 text-xs font-black disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PixelUiIcon name="save" size={14} />
                  <span>保存当前槽位 (存档 {activeSlotId})</span>
                </button>
                <button
                  type="button"
                  disabled={cloudSyncing || cloudPulling}
                  onClick={() => {
                    if (cloudBusyRef.current) return;
                    soundEngine.playClick();
                    saveActiveSlotSnapshot({ allowCreateIfEmpty: true });
                    onOpenSaveBackup();
                  }}
                  className="px-btn !min-h-[30px] !px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PixelUiIcon name="backup" size={14} />
                  <span>跨设备同步码 / 备份</span>
                </button>
              </div>

              <div className="flex flex-col gap-2">
                {slots.map((slot) => {
                  const isActive = slot.slotId === activeSlotId;
                  const isConfirmingDelete = confirmDeleteSlot === slot.slotId;

                  return (
                    <div
                      key={slot.slotId}
                      data-testid={`pause-slot-card-${slot.slotId}`}
                      className="px-card px-3 py-2.5"
                      style={
                        isActive
                          ? { outline: '2px solid #e7a93b', outlineOffset: '-4px' }
                          : undefined
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="px-plate !py-0.5 text-[11px]">存档 {slot.slotId}</span>
                          {isActive && (
                            <span className="border-2 border-[#2a170b] bg-[#166534] px-1.5 py-0.5 text-[10px] font-black text-[#f3fff8]">
                              当前游玩
                            </span>
                          )}
                          {!slot.empty ? (
                            <span className="text-xs font-black text-[#2a170b]">
                              {slot.charName} ·{' '}
                              <span className="font-bold text-[#754a26]">
                                {getSpeciesLabel(slot.species)}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-[#754a26]">空存档槽位</span>
                          )}
                        </div>
                        {!slot.empty && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#754a26]">
                            <PixelUiIcon name="clock" size={11} />
                            <span>{formatSlotTimestamp(slot.updatedAt)}</span>
                          </span>
                        )}
                      </div>

                      {!slot.empty ? (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#d4a96f] pt-2">
                          <div className="flex items-center gap-3 text-[11px] font-black text-[#3b210e]">
                            <span className="inline-flex items-center gap-1">
                              <PixelUiIcon name="honey" size={13} />
                              <span>{slot.honeyCoins}</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <PixelUiIcon name="trophy" size={13} />
                              <span>
                                {slot.achievementsUnlocked}/{slot.achievementsTotal}
                              </span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <PixelUiIcon name="sword" size={13} />
                              <span>{slot.dungeonClears} 次通关</span>
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {!isActive ? (
                              <button
                                type="button"
                                disabled={cloudSyncing || cloudPulling}
                                onClick={() => handleSwitchSlot(slot.slotId)}
                                className="px-touch-pill px-touch-honey flex items-center gap-1 !px-2.5 !py-1 text-[11px] font-black disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <PixelUiIcon name="play" size={12} />
                                <span>切换至此档</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={cloudSyncing || cloudPulling}
                                onClick={handleQuickSaveSnapshot}
                                className="px-btn !min-h-[26px] !px-2 text-[11px] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <PixelUiIcon name="check" size={12} />
                                <span>刷新快照</span>
                              </button>
                            )}

                            {firstEmptySlotId !== null && (
                              <button
                                type="button"
                                disabled={cloudSyncing || cloudPulling}
                                onClick={() => handleDuplicateSlot(slot.slotId)}
                                className="px-btn !min-h-[26px] !px-2 text-[11px] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <PixelUiIcon name="copy" size={12} />
                                <span>复制到空槽</span>
                              </button>
                            )}

                            {isConfirmingDelete ? (
                              <>
                                <button
                                  type="button"
                                  disabled={cloudSyncing || cloudPulling}
                                  onClick={() => handleConfirmDeleteSlot(slot.slotId)}
                                  className="px-touch-pill px-touch-carmine !px-2 !py-1 text-[11px] font-black disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  确认删除
                                </button>
                                <button
                                  ref={cancelDeleteBtnRef}
                                  type="button"
                                  disabled={cloudSyncing || cloudPulling}
                                  onClick={() => {
                                    if (cloudBusyRef.current) return;
                                    const cancelledSlot = slot.slotId;
                                    soundEngine.playClick();
                                    setConfirmDeleteSlot(null);
                                    window.requestAnimationFrame(() => {
                                      deleteTriggerRefs.current[cancelledSlot]?.focus({
                                        preventScroll: true,
                                      });
                                    });
                                  }}
                                  className="px-btn !min-h-[26px] !px-2 text-[11px] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  取消
                                </button>
                              </>
                            ) : (
                              <button
                                ref={(el) => {
                                  deleteTriggerRefs.current[slot.slotId] = el;
                                }}
                                type="button"
                                disabled={cloudSyncing || cloudPulling}
                                onClick={() => {
                                  if (cloudBusyRef.current) return;
                                  soundEngine.playClick();
                                  setConfirmDeleteSlot(slot.slotId);
                                }}
                                className="px-btn !min-h-[26px] !px-2 text-[11px] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <PixelUiIcon name="trash" size={12} />
                                <span>删除</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 flex flex-wrap items-center gap-2 border-t-2 border-[#d4a96f] pt-2">
                          <input
                            ref={(el) => {
                              emptySlotInputRefs.current[slot.slotId] = el;
                            }}
                            type="text"
                            maxLength={12}
                            value={newSlotNames[slot.slotId]}
                            onChange={(e) =>
                              setNewSlotNames((prev) => ({
                                ...prev,
                                [slot.slotId]: e.target.value,
                              }))
                            }
                            placeholder={
                              EDITION.isPureGame
                                ? '新角色昵称（留空默认阿绒）'
                                : '新角色昵称（留空默认东东）'
                            }
                            aria-label={`新建存档 ${slot.slotId} 昵称`}
                            className="min-w-[140px] flex-1 border-2 border-[#2a170b] bg-[#fffaf0] px-2 py-1 text-xs font-bold text-[#2a170b] outline-none focus:border-[#b47822]"
                          />
                          <button
                            type="button"
                            disabled={cloudSyncing || cloudPulling}
                            onClick={() => handleCreateSlot(slot.slotId)}
                            className="px-touch-pill px-touch-herb flex items-center gap-1 !px-3 !py-1 text-[11px] font-black disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <PixelUiIcon name="sparkle" size={12} />
                            <span>新建并切换</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={cloudSyncing || cloudPulling}
                onClick={() => {
                  if (cloudBusyRef.current) return;
                  soundEngine.playClick();
                  setView('main');
                }}
                className="px-btn justify-center !py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
              >
                返回暂停主菜单 (Esc / B)
              </button>
            </div>
          )}

          {/* VIEW 3: AUDIO / VIDEO / STEAM SETTINGS */}
          {view === 'settings' && (
            <div
              role="tabpanel"
              id="pause-panel-settings"
              aria-labelledby="pause-tab-settings"
              className="flex flex-col gap-3"
            >
              {/* BGM Volume + Mute */}
              <div className="px-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name={muted ? 'mute' : 'music'} size={14} />
                    <span>背景音乐音量</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-plate !py-0.5 text-[10px]">
                      {muted ? '已静音' : `${Math.round(bgmVolume * 100)}%`}
                    </span>
                    <button
                      type="button"
                      data-bgm-mute-toggle="true"
                      aria-pressed={muted}
                      onClick={handleToggleMute}
                      className="px-btn !min-h-[24px] !px-2 text-[10px]"
                    >
                      {muted ? '开启音乐' : '静音'}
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

              {/* SFX Volume + Test */}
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
                      试听音效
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

              {/* CRT Filter */}
              <div className="px-card p-3">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <PixelUiIcon name="arcade" size={14} />
                  <span>复古 CRT 扫描线滤镜</span>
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

              {/* Fullscreen Toggle */}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="px-btn justify-between !py-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PixelUiIcon name="fullscreen" size={14} />
                  <span>窗口 / 全屏切换</span>
                </span>
                <span className="px-plate !py-0.5 text-[10px]">
                  {isFullscreen ? '全屏模式' : '窗口模式'}
                </span>
              </button>

              {/* Steam Cloud Sync */}
              <div className="px-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name="save" size={14} />
                    <span>Steam Cloud / 桌面云备份</span>
                  </span>
                  <span className="px-plate !py-0.5 text-[10px]">{steamStatus.modeLabel}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#754a26]">
                    玩家：{steamStatus.playerName}
                    {steamStatus.cloudSyncedAt
                      ? ` · 上次同步 ${formatSlotTimestamp(steamStatus.cloudSyncedAt)}`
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
                      <span>{cloudSyncing ? '同步中...' : '手动同步云端'}</span>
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

              <button
                type="button"
                disabled={cloudSyncing || cloudPulling}
                onClick={() => {
                  if (cloudBusyRef.current) return;
                  soundEngine.playClick();
                  setView('main');
                }}
                className="px-btn justify-center !py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
              >
                返回暂停主菜单 (Esc / B)
              </button>
            </div>
          )}

          {/* VIEW 4: KEYBOARD & GAMEPAD CONTROLS */}
          {view === 'controls' && (
            <div
              role="tabpanel"
              id="pause-panel-controls"
              aria-labelledby="pause-tab-controls"
              className="flex flex-col gap-3"
            >
              {/* Town Exploration Table */}
              <div className="px-card p-3">
                <div className="mb-2 flex items-center justify-between border-b-2 border-[#c79557] pb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name="compass" size={14} />
                    <span>小镇探索操作</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#754a26]">
                    键盘 / Xbox · PS · Steam Deck
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 text-[11px]">
                  {TOWN_CONTROL_ROWS.map((row) => (
                    <div
                      key={row.action}
                      className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#e2c28b] pb-1.5 last:border-b-0 last:pb-0 sm:grid sm:grid-cols-[1fr_auto_auto] sm:gap-2 sm:pb-1"
                    >
                      <span className="font-black text-[#3b210e]">{row.action}</span>
                      <span className="border border-[#2a170b] bg-[#f7e7c5] px-1.5 py-0.5 text-[10px] font-black text-[#3b210e]">
                        {row.keyboard}
                      </span>
                      <span className="px-plate !py-0.5 text-[10px]">{row.gamepad}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dungeon Combat Table */}
              <div className="px-card p-3">
                <div className="mb-2 flex items-center justify-between border-b-2 border-[#c79557] pb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black">
                    <PixelUiIcon name="sword" size={14} />
                    <span>地下城动作战斗</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#754a26]">
                    <PixelUiIcon name="gamepad" size={12} />
                    <span>{gamepadName ? '已识别手柄' : '即插即用'}</span>
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 text-[11px]">
                  {dungeonControlRows.map((row) => (
                    <div
                      key={row.action}
                      className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#e2c28b] pb-1.5 last:border-b-0 last:pb-0 sm:grid sm:grid-cols-[1fr_auto_auto] sm:gap-2 sm:pb-1"
                    >
                      <span className="font-black text-[#3b210e]">{row.action}</span>
                      <span className="border border-[#2a170b] bg-[#f7e7c5] px-1.5 py-0.5 text-[10px] font-black text-[#3b210e]">
                        {row.keyboard}
                      </span>
                      <span className="px-plate !py-0.5 text-[10px]">{row.gamepad}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onOpenKeybinds && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onOpenKeybinds();
                    }}
                    className="px-touch-pill px-touch-honey flex flex-1 items-center justify-center gap-1.5 !py-2 text-xs font-black"
                  >
                    <PixelUiIcon name="keyboard" size={15} />
                    <span>自定义键盘按键绑定</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setView('main');
                  }}
                  className="px-btn flex-1 justify-center !py-2 text-xs"
                >
                  返回暂停主菜单 (Esc / B)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
