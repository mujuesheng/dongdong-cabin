import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X } from 'lucide-react';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';
import {
  DEFAULT_KEYBINDS,
  DUNGEON_ACTIONS,
  KEYBINDS_CHANGED_EVENT,
  PRESET_RIGHT_CLICK_DASH,
  cloneKeybinds,
  formatInputCode,
  loadKeybinds,
  normalizeKeyboardEvent,
  normalizeMouseButton,
  rebindAction,
  type DungeonActionId,
  type KeybindMap,
} from '../lib/keybinds';
import {
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';

const ACTION_ICON_MAP: Record<DungeonActionId, PixelUiIconName> = {
  attack: 'sword',
  dash: 'firework',
  spell: 'wand',
  jump: 'star',
  moveLeft: 'keyboard',
  moveRight: 'keyboard',
  up: 'keyboard',
  down: 'keyboard',
  heal: 'heart',
  interact: 'door',
};

const RESERVED_CONTROL_KEYS = new Set([
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'PrintScreen',
  'Pause',
  'ContextMenu',
  'Help',
]);

const STANDALONE_MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
]);

function isStandaloneBlockedModifier(e: KeyboardEvent): boolean {
  return (
    e.key === 'Control' ||
    e.key === 'Alt' ||
    e.key === 'Meta' ||
    e.key === 'OS' ||
    STANDALONE_MODIFIER_CODES.has(e.code)
  );
}

function areKeybindsEqual(a: KeybindMap, b: KeybindMap): boolean {
  for (const action of DUNGEON_ACTIONS) {
    const slotsA = a[action.id];
    const slotsB = b[action.id];
    if (
      !slotsA ||
      !slotsB ||
      slotsA[0] !== slotsB[0] ||
      slotsA[1] !== slotsB[1]
    ) {
      return false;
    }
  }
  return true;
}

function getReservedKeyReason(e: KeyboardEvent): string | null {
  if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
    return '数字键 1-6 固定用于切换武器栏，请选择其他键盘按键或鼠标按键';
  }
  if (e.altKey && e.key === 'Enter') {
    return 'Alt + Enter 为弹窗全屏快捷键，无法绑定为动作键位';
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    return 'Ctrl + K 为小镇快捷指令快捷键，无法绑定为动作键位';
  }
  if (/^f([1-9]|1[0-2])$/i.test(e.key)) {
    return 'F1-F12 为系统与窗口保留功能键（如 F1/F2 设置、F11 全屏），请选择其他按键';
  }
  if (e.key === 'Meta' || e.key === 'OS') {
    return 'Win / Command 系统键为保留按键，无法绑定';
  }
  if (e.ctrlKey || e.altKey || e.metaKey) {
    return '暂不支持组合键绑定，请松开 Ctrl / Alt / 系统键后直接按下单个按键';
  }
  if (RESERVED_CONTROL_KEYS.has(e.key)) {
    return '系统锁定与功能键（如 CapsLock / PrintScreen）为保留按键，请选择其他按键';
  }
  if (e.key === 'Process' || e.key === 'Dead' || e.key === 'Unidentified') {
    return '检测到输入法组合键，请切换为英文输入法后再按下按键';
  }
  if (e.key.length === 1) {
    const cp = e.key.charCodeAt(0);
    if (
      (cp >= 0x3000 && cp <= 0x303f) ||
      (cp >= 0xff00 && cp <= 0xffef) ||
      (cp >= 0x4e00 && cp <= 0x9fff) ||
      cp === 0x00b7 ||
      (cp >= 0x2014 && cp <= 0x2026)
    ) {
      return '检测到输入法组合键，请切换为英文输入法后再按下按键';
    }
  }
  return null;
}

type NoticeTone = 'success' | 'warning' | 'info';

export interface KeybindSettingsModalProps {
  keybinds: KeybindMap;
  onChange: (next: KeybindMap) => void;
  onOpenTouchLayout?: () => void;
  dungeonInternal?: boolean;
  onClose: () => void;
}

export function KeybindSettingsModal({
  keybinds,
  onChange,
  onOpenTouchLayout,
  dungeonInternal = false,
  onClose,
}: KeybindSettingsModalProps) {
  const [syncedKeybinds, setSyncedKeybinds] = useState<KeybindMap>(() =>
    cloneKeybinds(keybinds)
  );
  const [listening, setListening] = useState<{
    actionId: DungeonActionId;
    slotIndex: 0 | 1;
  } | null>(null);
  const [notice, setNotice] = useState<{
    text: string;
    tone: NoticeTone;
  } | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const slotRebindBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const backdropDownRef = useRef(false);
  const clickSuppressCleanupRef = useRef<(() => void) | null>(null);
  const latestKeybindsRef = useRef<KeybindMap>(syncedKeybinds);
  latestKeybindsRef.current = syncedKeybinds;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const cloned = cloneKeybinds(keybinds);
    if (!areKeybindsEqual(latestKeybindsRef.current, cloned)) {
      latestKeybindsRef.current = cloned;
      setSyncedKeybinds(cloned);
    }
  }, [keybinds]);

  useEffect(() => {
    const syncExternal = (incoming: KeybindMap) => {
      const cloned = cloneKeybinds(incoming);
      if (areKeybindsEqual(latestKeybindsRef.current, cloned)) return;
      latestKeybindsRef.current = cloned;
      setSyncedKeybinds(cloned);
      onChangeRef.current(cloned);
    };

    const onKeybindsChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<KeybindMap> | undefined)?.detail;
      syncExternal(detail ?? loadKeybinds());
    };

    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === 'dongdong_dungeon_keybinds_v1') {
        syncExternal(loadKeybinds());
      }
    };

    const onSaveSlotChanged = () => {
      backdropDownRef.current = false;
      setListening(null);
      setNotice(null);
      syncExternal(loadKeybinds());
    };

    window.addEventListener(KEYBINDS_CHANGED_EVENT, onKeybindsChanged);
    window.addEventListener('storage', onStorage);
    window.addEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    return () => {
      window.removeEventListener(KEYBINDS_CHANGED_EVENT, onKeybindsChanged);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('furrytown:save-slot-changed', onSaveSlotChanged);
    };
  }, []);

  const commitKeybinds = useCallback((next: KeybindMap) => {
    const cloned = cloneKeybinds(next);
    latestKeybindsRef.current = cloned;
    setSyncedKeybinds(cloned);
    onChangeRef.current(cloned);
  }, []);

  useEffect(() => {
    return () => {
      backdropDownRef.current = false;
      clickSuppressCleanupRef.current?.();
      clickSuppressCleanupRef.current = null;
    };
  }, []);

  const playTactileClick = useCallback(() => {
    if (soundEngine.getEffectiveSfxVolume() > 0.001) {
      soundEngine.playClick();
    }
  }, []);

  const playTactileSwitch = useCallback((positive: boolean) => {
    if (soundEngine.getEffectiveSfxVolume() > 0.001) {
      soundEngine.playLampSwitch(positive);
    }
  }, []);

  useEffect(() => {
    if (!listening) {
      const handleEscClose = (e: KeyboardEvent) => {
        if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.repeat || e.key !== 'Escape') return;
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const modalEl = modalRef.current;
        if (!isElementTopmostDialog(modalEl)) return;
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (modalEl?.getAttribute('data-px-fullscreen') === 'true') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          const fsBtn = modalEl.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
          if (fsBtn) {
            fsBtn.click();
          } else {
            modalEl.removeAttribute('data-px-fullscreen');
            playTactileClick();
            window.requestAnimationFrame(() => {
              window.dispatchEvent(new Event('resize'));
            });
          }
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        playTactileClick();
        onClose();
      };
      window.addEventListener('keydown', handleEscClose, false);
      return () => window.removeEventListener('keydown', handleEscClose, false);
    }

    let armed = false;
    const armTimer = window.setTimeout(() => {
      armed = true;
    }, 30);

    const armClickSuppressor = () => {
      clickSuppressCleanupRef.current?.();
      let timerId: number | null = null;
      const suppressClick = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        clickSuppressCleanupRef.current = null;
      };
      window.addEventListener('click', suppressClick, { capture: true, once: true });
      timerId = window.setTimeout(() => {
        window.removeEventListener('click', suppressClick, true);
        timerId = null;
        clickSuppressCleanupRef.current = null;
      }, 250);
      clickSuppressCleanupRef.current = () => {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        window.removeEventListener('click', suppressClick, true);
      };
    };

    const applyBind = (code: string) => {
      const { next, conflictLabel, blockedBy } = rebindAction(
        syncedKeybinds,
        listening.actionId,
        listening.slotIndex,
        code
      );
      if (blockedBy) {
        const blockerMeta = DUNGEON_ACTIONS.find((a) => a.id === blockedBy);
        const blockerName = blockerMeta?.label ?? conflictLabel ?? blockedBy;
        setListening(null);
        playTactileSwitch(false);
        setNotice({
          tone: 'warning',
          text: `「${blockerName}」仅剩 1 个按键（${formatInputCode(code)}），每个动作至少需要保留 1 个按键；请先为其绑定备用键位，或点击主键位进行互换`,
        });
        return;
      }
      const targetMeta = DUNGEON_ACTIONS.find((a) => a.id === listening.actionId);
      commitKeybinds(next);
      setListening(null);
      playTactileSwitch(true);
      if (conflictLabel) {
        setNotice({
          tone: 'warning',
          text: `已将「${targetMeta?.label}」设为 ${formatInputCode(code)}，并自动解除了与「${conflictLabel}」的键位冲突`,
        });
      } else {
        setNotice({
          tone: 'success',
          text: `已将「${targetMeta?.label}」设为 ${formatInputCode(code)}`,
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isElementTopmostDialog(modalRef.current)) return;

      // Never immediately bind standalone Control / Alt / Meta on keydown so OS/app chords
      // like Alt+Tab, Alt+Enter, and Ctrl+K are never hijacked (Shift remains bindable for Dash).
      if (isStandaloneBlockedModifier(e)) {
        if (!e.repeat) {
          if (e.key === 'Meta' || e.key === 'OS' || e.code === 'MetaLeft' || e.code === 'MetaRight') {
            playTactileSwitch(false);
            setNotice({
              tone: 'warning',
              text: 'Win / Command 系统键为保留按键，无法绑定',
            });
          } else {
            playTactileSwitch(false);
            setNotice({
              tone: 'warning',
              text: 'Ctrl / Alt 为系统组合修饰键，暂不支持单独绑定，请选择 Shift 或其他按键',
            });
          }
        }
        return;
      }

      // Let OS task-switching shortcuts (Alt+Tab) pass through untouched
      if (e.altKey && e.key === 'Tab') {
        return;
      }

      if (e.key === 'Escape' && typeof document !== 'undefined' && document.fullscreenElement) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      if (e.repeat) return;

      if (e.isComposing || e.keyCode === 229) {
        playTactileSwitch(false);
        setNotice({
          tone: 'warning',
          text: '检测到输入法组合键，请切换为英文输入法后再按下按键',
        });
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        setListening(null);
        playTactileSwitch(false);
        setNotice({ tone: 'info', text: '已取消本次按键绑定' });
        return;
      }

      const reservedReason = getReservedKeyReason(e);
      if (reservedReason) {
        playTactileSwitch(false);
        setNotice({ tone: 'warning', text: reservedReason });
        return;
      }

      const code = normalizeKeyboardEvent(e);
      if (!code) {
        playTactileSwitch(false);
        setNotice({
          tone: 'warning',
          text: '该按键暂不支持绑定，请选择其他键盘按键或鼠标按键',
        });
        return;
      }
      applyBind(code);
    };

    const cancelCaptureOnFocusLoss = () => {
      setListening(null);
      setNotice({ tone: 'info', text: '窗口失焦，已自动取消本次按键录制' });
    };

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        cancelCaptureOnFocusLoss();
      }
    };

    const onFullscreenChange = () => {
      if (typeof document !== 'undefined' && !document.fullscreenElement) {
        setListening(null);
        setNotice({ tone: 'info', text: '已退出全屏并自动取消本次按键录制' });
      }
    };

    const unsubDialogs = subscribeVisibleDialogs(() => {
      if (!isElementTopmostDialog(modalRef.current)) {
        setListening(null);
        setNotice({ tone: 'info', text: '已自动取消本次按键录制' });
      }
    });

    const onMouseDown = (e: MouseEvent) => {
      if (!armed) return;
      if (!isElementTopmostDialog(modalRef.current)) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-cancel-keybind="true"]')) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.button === 0) armClickSuppressor();
        setListening(null);
        playTactileSwitch(false);
        setNotice({ tone: 'info', text: '已取消本次按键绑定' });
        return;
      }
      if (target?.closest('.px-close') || target?.closest('.px-fullscreen-btn')) {
        setListening(null);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const code = normalizeMouseButton(e.button);
      if (code) {
        if (e.button === 0) armClickSuppressor();
        applyBind(code);
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (!isElementTopmostDialog(modalRef.current)) return;
      e.preventDefault();
      e.stopPropagation();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('contextmenu', onContextMenu, true);
    window.addEventListener('blur', cancelCaptureOnFocusLoss);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      window.clearTimeout(armTimer);
      unsubDialogs();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('contextmenu', onContextMenu, true);
      window.removeEventListener('blur', cancelCaptureOnFocusLoss);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [listening, syncedKeybinds, commitKeybinds, onClose, playTactileClick, playTactileSwitch]);

  const handleClearSlot = (actionId: DungeonActionId, slotIndex: 0 | 1) => {
    const slots = syncedKeybinds[actionId];
    // Prevent clearing the only remaining binding on an action
    const otherSlot = slots[slotIndex === 0 ? 1 : 0];
    if (!otherSlot) {
      playTactileSwitch(false);
      setNotice({
        tone: 'warning',
        text: '每个动作至少需要保留 1 个按键，可直接点击按钮重新绑定',
      });
      return;
    }
    const { next } = rebindAction(syncedKeybinds, actionId, slotIndex, null);
    commitKeybinds(next);
    playTactileSwitch(false);
    setNotice({ tone: 'info', text: '已清除该备用键位' });
    window.requestAnimationFrame(() => {
      const btn = slotRebindBtnRefs.current[`${actionId}-${slotIndex}`];
      if (btn && btn.isConnected) {
        btn.focus({ preventScroll: true });
      }
    });
  };

  const applyPreset = (preset: KeybindMap, message: string) => {
    setListening(null);
    commitKeybinds(cloneKeybinds(preset));
    playTactileSwitch(true);
    setNotice({ tone: 'success', text: message });
  };

  const listeningActionLabel = listening
    ? DUNGEON_ACTIONS.find((a) => a.id === listening.actionId)?.label
    : null;

  const modalContent = (
    <div
      data-px-theme="dungeon"
      data-dungeon-internal-dialog={dungeonInternal ? 'true' : undefined}
      role="dialog"
      aria-modal="true"
      aria-labelledby="keybind-settings-title"
      className="safe-modal-pad fixed inset-0 z-[85] flex items-center justify-center bg-black/72"
      onContextMenu={(e) => e.preventDefault()}
      onMouseDown={(e) => {
        backdropDownRef.current =
          e.button === 0 &&
          !listening &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true';
      }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current;
        backdropDownRef.current = false;
        if (
          shouldClose &&
          !listening &&
          e.target === e.currentTarget &&
          modalRef.current?.getAttribute('data-px-fullscreen') !== 'true'
        ) {
          playTactileClick();
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        data-keybind-capturing={listening ? 'true' : undefined}
        className="px-modal flex max-h-[min(100%,92dvh,640px)] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:max-h-full w-full max-w-4xl flex-col overflow-hidden"
      >
        {/* ==================== Slim Single-Line Arcane Header ==================== */}
        <div className="px-modal-head flex items-center justify-between gap-2.5 px-3.5 py-2 [@media(max-height:480px)]:py-1">
          <div className="flex min-w-0 items-center gap-2">
            <PixelUiIcon name="keyboard" size={18} />
            <h2
              id="keybind-settings-title"
              className="truncate text-sm font-black tracking-wide text-[#fde8b8] sm:text-base"
            >
              键位设置
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              setListening(null);
              playTactileClick();
              onClose();
            }}
            className="px-close"
            aria-label="关闭键位设置"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ==================== Presets & Quick Tools Bar ==================== */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#3d3452] bg-[#14111f] px-3.5 py-2 [@media(max-height:480px)]:py-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                applyPreset(
                  PRESET_RIGHT_CLICK_DASH,
                  '已切换「鼠标右键冲刺」推荐方案（灵魂冲击波已设为 Q / U）'
                )
              }
              className="px-btn px-btn-accent !min-h-[28px] !px-2.5 text-[11px] font-black"
            >
              <PixelUiIcon name="sparkle" size={13} />
              <span>一键：鼠标右键冲刺</span>
            </button>
            <button
              type="button"
              onClick={() => applyPreset(DEFAULT_KEYBINDS, '已恢复默认地牢键位配置')}
              className="px-btn !min-h-[28px] !px-2.5 text-[11px] font-bold"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>恢复默认</span>
            </button>
            {onOpenTouchLayout && (
              <button
                type="button"
                onClick={() => {
                  setListening(null);
                  playTactileClick();
                  onOpenTouchLayout();
                }}
                className="px-btn !min-h-[28px] !px-2.5 text-[11px] font-black"
              >
                <PixelUiIcon name="gamepad" size={14} />
                <span>自定义摇杆与触控按键</span>
              </button>
            )}
          </div>
          <span className="inline-flex items-center gap-1.5 border border-[#5e527a] bg-[#221d33] px-2 py-0.5 text-[10.5px] font-bold text-[#c7bddc] [@media(max-height:480px)]:hidden">
            <PixelUiIcon name="sword" size={11} />
            <span>
              武器栏：<strong className="font-mono text-[#fde8b8]">1-6</strong> /{' '}
              <strong className="text-[#fde8b8]">滚轮</strong>（保留键位）
            </span>
          </span>
        </div>

        {/* ==================== Listening Prompt / Status Notice Banner ==================== */}
        {listening ? (
          <div
            role="status"
            aria-live="polite"
            className="shrink-0 border-b-2 border-[#38bdf8] bg-[#0c2d48] px-3.5 py-1.5 text-xs font-black text-[#e0f2fe]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <PixelUiIcon name="sparkle" size={14} className="animate-pulse" />
                <span className="truncate">
                  正在为「{listeningActionLabel}」
                  {listening.slotIndex === 0 ? '主键位' : '备用键位'}
                  录制 — 请按下键盘按键或点击鼠标键
                </span>
              </div>
              <button
                type="button"
                data-cancel-keybind="true"
                onClick={() => {
                  setListening(null);
                  playTactileSwitch(false);
                  setNotice({ tone: 'info', text: '已取消本次按键绑定' });
                }}
                className="shrink-0 border-2 border-[#7dd3fc] bg-[#0369a1] px-2 py-0.5 text-[11px] font-black text-white hover:brightness-110"
              >
                取消 (Esc)
              </button>
            </div>
            {notice && notice.tone === 'warning' && (
              <div className="mt-1 flex items-center gap-1.5 border-t border-[#38bdf8]/40 pt-1 text-[11px] font-bold text-[#fde68a]">
                <PixelUiIcon name="warning" size={12} />
                <span className="truncate">{notice.text}</span>
              </div>
            )}
          </div>
        ) : notice ? (
          <div
            role="status"
            aria-live="polite"
            className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-1.5 text-[11px] font-bold ${
              notice.tone === 'warning'
                ? 'border-[#d97706] bg-[#3b2509] text-[#fde68a]'
                : notice.tone === 'success'
                ? 'border-[#16a34a] bg-[#0f2f1e] text-[#bbf7d0]'
                : 'border-[#5e527a] bg-[#221d33] text-[#ddd6fe]'
            }`}
          >
            <PixelUiIcon
              name={
                notice.tone === 'warning'
                  ? 'warning'
                  : notice.tone === 'success'
                  ? 'check'
                  : 'sparkle'
              }
              size={13}
            />
            <span className="truncate">{notice.text}</span>
          </div>
        ) : null}

        {/* ==================== Compact 2-Column Scannable Keybind Grid ==================== */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-2.5">
          <div className="mx-auto w-full max-w-6xl">
            {/* Column Headers (hidden on <sm stacked cards, 1 col on sm, 2 cols on desktop 1280x610) */}
            <div className="mb-1.5 hidden grid-cols-1 gap-x-2.5 sm:grid md:grid-cols-2">
              <div className="grid grid-cols-[1fr_104px_104px] items-center gap-1.5 px-2 text-[10.5px] font-black tracking-wide text-[#a096bd]">
                <span>动作说明</span>
                <span className="text-center">主键位</span>
                <span className="text-center">备用键位</span>
              </div>
              <div className="hidden grid-cols-[1fr_104px_104px] items-center gap-1.5 px-2 text-[10.5px] font-black tracking-wide text-[#a096bd] md:grid">
                <span>动作说明</span>
                <span className="text-center">主键位</span>
                <span className="text-center">备用键位</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2 md:gap-x-2.5">
              {DUNGEON_ACTIONS.map((action) => {
                const slots = syncedKeybinds[action.id];
                const isRowActive = listening?.actionId === action.id;
                return (
                  <div
                    key={action.id}
                    className={`flex flex-col gap-1.5 border-2 px-2.5 py-2 transition-colors sm:grid sm:grid-cols-[1fr_104px_104px] sm:items-center sm:py-1.5 ${
                      isRowActive
                        ? 'border-[#38bdf8] bg-[#182742]'
                        : 'border-[#4a3f66] bg-[#221d33] hover:border-[#716394]'
                    }`}
                  >
                    <div className="min-w-0 sm:pr-1">
                      <div className="flex items-center gap-1.5 text-xs font-black text-[#fef3c7]">
                        <PixelUiIcon name={ACTION_ICON_MAP[action.id]} size={14} className="shrink-0" />
                        <span className="sm:truncate">{action.label}</span>
                      </div>
                      <div
                        title={action.desc}
                        className="text-[10.5px] leading-snug font-medium text-[#a096bd] sm:truncate sm:text-[10px]"
                      >
                        {action.desc}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 sm:contents">
                      {([0, 1] as const).map((slotIndex) => {
                        const code = slots[slotIndex];
                        const isListeningThis =
                          listening?.actionId === action.id &&
                          listening?.slotIndex === slotIndex;
                        const isMouseCode = code?.startsWith('mouse');

                        return (
                          <div key={slotIndex} className="flex min-w-0 flex-col gap-0.5 sm:block">
                            <span className="text-[10px] font-bold text-[#a096bd] sm:hidden">
                              {slotIndex === 0 ? '主键位' : '备用键位'}
                            </span>
                            <div className="flex min-w-0 items-stretch">
                              <button
                                ref={(el) => {
                                  slotRebindBtnRefs.current[`${action.id}-${slotIndex}`] = el;
                                }}
                                type="button"
                                aria-label={`${action.label}${slotIndex === 0 ? '主键位' : '备用键位'}：${formatInputCode(code)}`}
                                onClick={() => {
                                  playTactileClick();
                                  setNotice(null);
                                  setListening({ actionId: action.id, slotIndex });
                                }}
                                className={`min-w-0 flex-1 truncate border-2 px-1.5 py-1 font-mono text-[11px] font-black transition ${
                                  isListeningThis
                                    ? 'animate-pulse border-[#7dd3fc] bg-[#0284c7] text-white'
                                    : code
                                    ? isMouseCode
                                      ? 'border-[#c084fc] bg-[#3b1c52] text-[#f5d0fe] hover:border-[#e879f9]'
                                      : 'border-[#716394] bg-[#312947] text-[#fef3c7] hover:border-[#f59e0b]'
                                    : 'border-dashed border-[#4a3f66] bg-[#161321] text-[#9b91b8] hover:border-[#716394] hover:text-[#c7bddc]'
                                }`}
                              >
                                {isListeningThis ? '请按键...' : formatInputCode(code)}
                              </button>
                              {code && slots[slotIndex === 0 ? 1 : 0] && !isListeningThis && (
                                <button
                                  type="button"
                                  title="清除此键位"
                                  aria-label={`清除${action.label}${slotIndex === 0 ? '主键位' : '备用键位'}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleClearSlot(action.id, slotIndex);
                                  }}
                                  className="flex w-6 sm:w-5 shrink-0 items-center justify-center border-2 border-l-0 border-[#716394] bg-[#141020] text-[11px] leading-none font-black text-[#c7bddc] transition hover:border-[#fb7185] hover:bg-[#4c0519] hover:text-[#fecdd3]"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ==================== Footer ==================== */}
        <div className="flex shrink-0 flex-col gap-1.5 border-t-[3px] border-[var(--px-ink)] bg-[var(--px-frame-lo)] px-3.5 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-2 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:items-center [@media(max-height:480px)]:justify-between [@media(max-height:480px)]:py-1">
          <span className="min-w-0 flex-1 whitespace-normal text-[11px] leading-snug font-bold text-[#c7bddc] sm:truncate [@media(max-height:480px)_and_(min-width:520px)]:truncate [@media(max-height:480px)_and_(max-width:519px)]:text-[10.5px] [@media(max-height:480px)_and_(max-width:519px)]:leading-tight">
            {dungeonInternal ? '打开设置时地牢自动暂停' : '设置已自动保存'}
            <span className="hidden md:inline [@media(pointer:coarse)]:!hidden">
              {' · 录制中按 Esc 取消录制 · Alt + Enter 切换弹窗全屏'}
            </span>
            <span className="inline md:hidden [@media(pointer:coarse)]:!inline">
              {' · 点击键位框录制，点取消可中止修改'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setListening(null);
              playTactileClick();
              onClose();
            }}
            className="px-btn px-btn-accent w-full sm:w-auto [@media(max-height:480px)]:w-auto shrink-0 !min-h-[30px] !px-3.5 text-xs font-black"
          >
            <PixelUiIcon name="check" size={14} />
            <span>{dungeonInternal ? '完成并返回战斗' : '完成并返回'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
