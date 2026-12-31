import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Move,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  DORM_CONTROL_META,
  DORM_CONTROL_ORDER,
  DUNGEON_CONTROL_META,
  DUNGEON_CONTROL_ORDER,
  TOUCH_CONTROL_OPACITY_MAX,
  TOUCH_CONTROL_OPACITY_MIN,
  TOUCH_CONTROL_SCALE_MAX,
  TOUCH_CONTROL_SCALE_MIN,
  TOUCH_LAYOUT_PRESETS,
  TOUCH_TARGET_MIN_PX,
  ZERO_SAFE_AREA_INSETS,
  buildAnchoredSlotFromPx,
  clampNumber,
  createDormPresetLayout,
  createDungeonPresetLayout,
  getViewportMetricScale,
  loadDormTouchLayout,
  loadDungeonTouchLayout,
  mirrorTouchLayoutHorizontally,
  normalizeDungeonLayoutForViewport,
  readCssSafeAreaInsets,
  resetTouchLayoutStorage,
  resolveAccessibleControlScale,
  resolveSlotCenterPx,
  saveTouchLayout,
  subscribeTouchLayoutChanges,
  type AnyTouchControlId,
  type DormTouchControlId,
  type DungeonTouchControlId,
  type TouchControlMeta,
  type TouchControlSlot,
  type TouchLayoutConfig,
  type TouchLayoutPresetId,
  type TouchSafeAreaInsets,
} from '../lib/touchControlsLayout';
import {
  isElementOccludedByBlockingDialog,
  isElementTopmostDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';
import type { FurryClassId, WeaponRarity, WeaponShape } from '../lib/furryWeapons';
import {
  PixelDashGustIcon,
  PixelHoneyPotionIcon,
  PixelJoystickPadSvg,
  PixelJumpWingIcon,
  PixelPawInteractIcon,
  PixelPawKnobSvg,
  PixelSoulStarIcon,
  PixelSwapWeaponIcon,
  PixelWeaponActionIcon,
  getRarityGemColor,
  resolveTouchWeaponArchetype,
} from './TouchPixelIcons';
import { PixelUiIcon, type PixelUiIconName } from './PixelUiIcons';

export interface TouchDirectionState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export type DungeonTouchAction =
  | 'attack'
  | 'jump'
  | 'dash'
  | 'interact'
  | 'heal'
  | 'spell'
  | 'switchWeapon';

export interface DormQuickAction {
  id: string;
  label: string;
  emoji?: string;
  icon?: PixelUiIconName;
  accentClass?: string;
  onPress: () => void;
  disabled?: boolean;
}

function resolveDormQuickActionIcon(action: DormQuickAction): PixelUiIconName {
  if (action.icon) return action.icon;
  switch (action.id) {
    case 'scratch':
      return 'sword';
    case 'claim':
      return 'door';
    case 'spectate':
      return 'compass';
    case 'center':
      return 'hall';
    case 'preview-1':
      return 'decor';
    case 'preview-2':
      return 'settings';
    default:
      return 'sparkle';
  }
}

export interface DungeonTouchControlsProps {
  mode?: 'dungeon' | 'dorm';
  /** Optional parent-controlled visibility toggle; when omitted, defaults OFF on fine-pointer non-touch desktop and ON on touch/coarse-pointer devices (honoring persisted user preference). */
  enabled?: boolean;
  onDirectionChange: (dirs: TouchDirectionState) => void;
  onActionChange?: (action: DungeonTouchAction, pressed: boolean) => void;
  /** Quick tap actions rendered when mode === 'dorm' */
  dormActions?: DormQuickAction[];
  /** Optional extra bottom offset (px) so default controls sit cleanly above bottom docks */
  bottomOffsetPx?: number;
  /** Optional visual indicators for dungeon mode */
  activeWeaponEmoji?: string;
  activeWeaponShape?: WeaponShape;
  activeWeaponClass?: FurryClassId;
  activeWeaponRarity?: WeaponRarity;
  canHeal?: boolean;
  canSpell?: boolean;
  hasMultipleWeapons?: boolean;
  /** When true, turns all controls into draggable/resizable live layout items */
  editMode?: boolean;
  /** Invoked when the player saves or cancels layout edit mode */
  onCloseEdit?: (saved: boolean) => void;
  /** Optional preset override (e.g. 'leftHanded' or 'compactPro') when previewing a layout */
  presetOverride?: TouchLayoutPresetId;
  /** Optional extra className for the root fixed container */
  className?: string;
}

const DUNGEON_TOUCH_PREF_KEY = 'dongdong_dungeon_touch_pref_v1';
const DORM_TOUCH_PREF_KEY = 'dongdong_dorm_touch_pref_v1';
const SHARED_TOUCH_PREF_KEY = 'dongdong_touch_controls_enabled_v1';

function isFinePointerNonTouchDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 768) return false;
  const isCoarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return !isCoarse;
}

function readPersistedTouchPref(mode: 'dungeon' | 'dorm'): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const modeKey = mode === 'dorm' ? DORM_TOUCH_PREF_KEY : DUNGEON_TOUCH_PREF_KEY;
    const modeVal = window.localStorage.getItem(modeKey);
    if (modeVal === '1' || modeVal === 'true') return true;
    if (modeVal === '0' || modeVal === 'false') return false;

    const sharedVal = window.localStorage.getItem(SHARED_TOUCH_PREF_KEY);
    if (sharedVal === '1' || sharedVal === 'true') return true;
    if (sharedVal === '0' || sharedVal === 'false') return false;
  } catch {
    // Ignore storage access errors in restricted/private environments
  }
  return null;
}

function resolveDefaultTouchEnabled(mode: 'dungeon' | 'dorm'): boolean {
  const persisted = readPersistedTouchPref(mode);
  if (persisted !== null) return persisted;
  return !isFinePointerNonTouchDesktop();
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    setReduced(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

const PIXEL_STEP_PRESS_TRANSITION =
  'transform 40ms steps(2), border-color 40ms steps(2), box-shadow 40ms steps(2), filter 60ms steps(2)';

const ZERO_DIRS: TouchDirectionState = {
  left: false,
  right: false,
  up: false,
  down: false,
};

// sin(22.5deg) ≈ 0.3827 -> exact 8-way cardinal + diagonal sectors
const OCTANT_THRESHOLD = 0.3827;

interface HoldActionButtonProps {
  action: DungeonTouchAction;
  onActionChange?: (action: DungeonTouchAction, pressed: boolean) => void;
  disabledInteraction?: boolean;
  reducedMotion?: boolean;
  className: string;
  activeClassName: string;
  ariaLabel: string;
  children: (pressed: boolean) => React.ReactNode;
}

function HoldActionButton({
  action,
  onActionChange,
  disabledInteraction = false,
  reducedMotion = false,
  className,
  activeClassName,
  ariaLabel,
  children,
}: HoldActionButtonProps) {
  const [pressed, setPressed] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const pointerIdsRef = useRef<Set<number>>(new Set());
  const pressedRef = useRef(false);
  const onActionChangeRef = useRef(onActionChange);
  onActionChangeRef.current = onActionChange;

  const setPressedState = useCallback(
    (next: boolean) => {
      if (pressedRef.current === next) return;
      pressedRef.current = next;
      setPressed(next);
      onActionChangeRef.current?.(action, next);
    },
    [action]
  );

  useEffect(() => {
    if (disabledInteraction) {
      if (buttonRef.current) {
        for (const pid of pointerIdsRef.current) {
          try {
            if (buttonRef.current.hasPointerCapture(pid)) {
              buttonRef.current.releasePointerCapture(pid);
            }
          } catch {
            // Ignore unsupported capture release
          }
        }
      }
      pointerIdsRef.current.clear();
      setPressedState(false);
    }
  }, [disabledInteraction, setPressedState]);

  useEffect(() => {
    const releaseAll = () => {
      pointerIdsRef.current.clear();
      setPressedState(false);
    };
    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (buttonRef.current && e.target instanceof Node && buttonRef.current.contains(e.target)) {
        return;
      }
      if (!pointerIdsRef.current.has(e.pointerId)) return;
      pointerIdsRef.current.delete(e.pointerId);
      if (pointerIdsRef.current.size === 0) {
        setPressedState(false);
      }
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        releaseAll();
      }
    };
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pointerup', handleWindowPointerEnd, { capture: true });
    window.addEventListener('pointercancel', handleWindowPointerEnd, { capture: true });
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pointerup', handleWindowPointerEnd, true);
      window.removeEventListener('pointercancel', handleWindowPointerEnd, true);
      document.removeEventListener('visibilitychange', handleVisibility);
      pointerIdsRef.current.clear();
      if (pressedRef.current) {
        pressedRef.current = false;
        onActionChangeRef.current?.(action, false);
      }
    };
  }, [action, setPressedState]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabledInteraction) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/unsupported capture
    }
    pointerIdsRef.current.add(e.pointerId);
    setPressedState(true);
  };

  const handlePointerRelease = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabledInteraction) return;
    if (!pointerIdsRef.current.has(e.pointerId)) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore unsupported capture release
    }
    pointerIdsRef.current.delete(e.pointerId);
    if (pointerIdsRef.current.size === 0) {
      setPressedState(false);
    }
  };

  const isPressed = pressed && !disabledInteraction;

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={ariaLabel}
      aria-pressed={isPressed}
      data-pressed={isPressed ? 'true' : 'false'}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      onLostPointerCapture={handlePointerRelease}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        touchAction: 'none',
        transition: reducedMotion ? 'none' : PIXEL_STEP_PRESS_TRANSITION,
        transform: reducedMotion && isPressed ? 'none' : undefined,
        borderColor: isPressed ? '#fde047' : undefined,
      }}
      className={`min-h-[44px] min-w-[44px] touch-none select-none ${className} ${
        isPressed ? activeClassName : ''
      } ${disabledInteraction ? 'pointer-events-none' : ''}`}
    >
      {children(isPressed)}
    </button>
  );
}

interface TapActionButtonProps {
  action: DormQuickAction;
  disabledInteraction: boolean;
  reducedMotion: boolean;
  minButtonHeightPx: number;
}

function TapActionButton({
  action,
  disabledInteraction,
  reducedMotion,
  minButtonHeightPx,
}: TapActionButtonProps) {
  const [pressed, setPressed] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const pointerIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (disabledInteraction || action.disabled) {
      if (buttonRef.current) {
        for (const pid of pointerIdsRef.current) {
          try {
            if (buttonRef.current.hasPointerCapture(pid)) {
              buttonRef.current.releasePointerCapture(pid);
            }
          } catch {
            // Ignore unsupported capture release
          }
        }
      }
      pointerIdsRef.current.clear();
      setPressed(false);
    }
  }, [disabledInteraction, action.disabled]);

  useEffect(() => {
    const releaseAll = () => {
      pointerIdsRef.current.clear();
      setPressed(false);
    };
    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (buttonRef.current && e.target instanceof Node && buttonRef.current.contains(e.target)) {
        return;
      }
      if (!pointerIdsRef.current.has(e.pointerId)) return;
      pointerIdsRef.current.delete(e.pointerId);
      if (pointerIdsRef.current.size === 0) {
        setPressed(false);
      }
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        releaseAll();
      }
    };
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pointerup', handleWindowPointerEnd, { capture: true });
    window.addEventListener('pointercancel', handleWindowPointerEnd, { capture: true });
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pointerup', handleWindowPointerEnd, true);
      window.removeEventListener('pointercancel', handleWindowPointerEnd, true);
      document.removeEventListener('visibilitychange', handleVisibility);
      pointerIdsRef.current.clear();
    };
  }, []);

  const isPressed = pressed && !disabledInteraction && !action.disabled;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabledInteraction || action.disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    pointerIdsRef.current.add(e.pointerId);
    setPressed(true);
    action.onPress();
  };

  const handlePointerRelease = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabledInteraction) return;
    if (!pointerIdsRef.current.has(e.pointerId)) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture release errors
    }
    pointerIdsRef.current.delete(e.pointerId);
    if (pointerIdsRef.current.size === 0) {
      setPressed(false);
    }
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      disabled={action.disabled}
      aria-pressed={isPressed}
      data-pressed={isPressed ? 'true' : 'false'}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      onLostPointerCapture={handlePointerRelease}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        touchAction: 'none',
        minHeight: `${minButtonHeightPx}px`,
        minWidth: `${TOUCH_TARGET_MIN_PX}px`,
        transition: reducedMotion ? 'none' : PIXEL_STEP_PRESS_TRANSITION,
        transform: reducedMotion && isPressed ? 'none' : undefined,
        borderColor: isPressed ? '#fde047' : undefined,
      }}
      className={`px-touch-pill px-touch-honey min-h-[44px] min-w-[44px] touch-none px-3 py-2 text-xs disabled:opacity-45 ${
        isPressed ? 'px-touch-pressed' : ''
      } ${disabledInteraction ? 'pointer-events-none' : ''}`}
    >
      <PixelUiIcon name={resolveDormQuickActionIcon(action)} size={14} />
      <span>{action.label}</span>
    </button>
  );
}

interface DraggableControlWrapperProps {
  id: AnyTouchControlId;
  meta: TouchControlMeta;
  slot: TouchControlSlot;
  rootRef: React.RefObject<HTMLDivElement | null>;
  viewport: { w: number; h: number };
  viewportScale: number;
  safeArea: TouchSafeAreaInsets;
  opacity: number;
  editMode: boolean;
  selected: boolean;
  onSelect: (id: AnyTouchControlId) => void;
  onDragMove: (id: AnyTouchControlId, nextSlot: TouchControlSlot) => void;
  children: React.ReactNode;
}

function DraggableControlWrapper({
  id,
  meta,
  slot,
  rootRef,
  viewport,
  viewportScale,
  safeArea,
  opacity,
  editMode,
  selected,
  onSelect,
  onDragMove,
  children,
}: DraggableControlWrapperProps) {
  const [dragging, setDragging] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startLocalX: number;
    startLocalY: number;
    startCx: number;
    startCy: number;
  } | null>(null);

  const releaseDragCapture = useCallback(() => {
    const active = dragStateRef.current;
    if (!active || !wrapperRef.current) return;
    try {
      if (
        typeof wrapperRef.current.hasPointerCapture !== 'function' ||
        wrapperRef.current.hasPointerCapture(active.pointerId)
      ) {
        wrapperRef.current.releasePointerCapture(active.pointerId);
      }
    } catch {
      // Ignore unsupported capture release
    }
  }, []);

  useEffect(() => {
    if (!editMode) {
      releaseDragCapture();
      dragStateRef.current = null;
      setDragging(false);
    }
  }, [editMode, releaseDragCapture]);

  useEffect(() => {
    if (!editMode) return;
    const cancelDrag = () => {
      releaseDragCapture();
      dragStateRef.current = null;
      setDragging(false);
    };
    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (wrapperRef.current && e.target instanceof Node && wrapperRef.current.contains(e.target)) {
        return;
      }
      if (!dragStateRef.current || dragStateRef.current.pointerId !== e.pointerId) return;
      cancelDrag();
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        cancelDrag();
      }
    };
    window.addEventListener('blur', cancelDrag);
    window.addEventListener('pointerup', handleWindowPointerEnd, { capture: true });
    window.addEventListener('pointercancel', handleWindowPointerEnd, { capture: true });
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', cancelDrag);
      window.removeEventListener('pointerup', handleWindowPointerEnd, true);
      window.removeEventListener('pointercancel', handleWindowPointerEnd, true);
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseDragCapture();
      dragStateRef.current = null;
    };
  }, [editMode, releaseDragCapture]);

  const combinedScale = resolveAccessibleControlScale(meta, slot.scale, viewportScale);
  const clamped = resolveSlotCenterPx(slot, meta, viewport.w, viewport.h, safeArea);

  const toContainerLocalPoint = (clientX: number, clientY: number) => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      return {
        x: ((clientX - rect.left) / rect.width) * viewport.w,
        y: ((clientY - rect.top) / rect.height) * viewport.h,
      };
    }
    return { x: clientX, y: clientY };
  };

  const handleEditPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editMode) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragStateRef.current !== null && dragStateRef.current.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(id);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    const localStart = toContainerLocalPoint(e.clientX, e.clientY);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startLocalX: localStart.x,
      startLocalY: localStart.y,
      startCx: clamped.cx,
      startCy: clamped.cy,
    };
    setDragging(true);
  };

  const handleEditPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editMode || !dragStateRef.current || dragStateRef.current.pointerId !== e.pointerId) return;
    if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
      handleEditPointerEnd(e);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const localNow = toContainerLocalPoint(e.clientX, e.clientY);
    const dx = localNow.x - dragStateRef.current.startLocalX;
    const dy = localNow.y - dragStateRef.current.startLocalY;
    const nextSlot = buildAnchoredSlotFromPx(
      dragStateRef.current.startCx + dx,
      dragStateRef.current.startCy + dy,
      slot.scale,
      meta,
      viewport.w,
      viewport.h,
      safeArea
    );
    onDragMove(id, nextSlot);
  };

  const handleEditPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current || dragStateRef.current.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore unsupported capture release
    }
    dragStateRef.current = null;
    setDragging(false);
  };

  return (
    <div
      ref={wrapperRef}
      data-touch-control-id={id}
      onPointerDown={editMode ? handleEditPointerDown : undefined}
      onPointerMove={editMode ? handleEditPointerMove : undefined}
      onPointerUp={editMode ? handleEditPointerEnd : undefined}
      onPointerCancel={editMode ? handleEditPointerEnd : undefined}
      onLostPointerCapture={editMode ? handleEditPointerEnd : undefined}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        left: `${clamped.cx}px`,
        top: `${clamped.cy}px`,
        transform: `translate(-50%, -50%) scale(${combinedScale})`,
        opacity: editMode ? Math.max(0.55, opacity) : opacity,
        touchAction: 'none',
        zIndex: editMode ? (dragging ? 60 : selected ? 52 : 45) : 32,
      }}
      className={`pointer-events-auto absolute origin-center select-none ${
        editMode ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      {editMode && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-2 border-2 border-dashed ${
            dragging
              ? 'border-[#fde047] bg-[#f59e0b]/20'
              : selected
              ? 'border-[#fae094] bg-[#e5a93c]/15'
              : 'border-[#f6e4bc]/45 bg-[#2a170b]/15 hover:border-[#fde047]/80'
          }`}
        />
      )}

      {children}

      {editMode && (selected || dragging) && (
        <div
          aria-hidden="true"
          style={{ transform: `translate(-50%, 0) scale(${1 / Math.max(0.65, combinedScale)})` }}
          className="stardew-tag pointer-events-none absolute -top-7 left-1/2 whitespace-nowrap px-2 py-0.5 text-[10px] font-black"
        >
          {meta.shortLabel} · {Math.round(slot.scale * 100)}%
        </div>
      )}
    </div>
  );
}

export function DungeonTouchControls({
  mode = 'dungeon',
  enabled,
  onDirectionChange,
  onActionChange,
  dormActions,
  bottomOffsetPx = 14,
  activeWeaponShape,
  activeWeaponClass,
  activeWeaponRarity,
  canHeal = false,
  canSpell = false,
  hasMultipleWeapons = true,
  editMode = false,
  onCloseEdit,
  presetOverride,
  className = '',
}: DungeonTouchControlsProps) {
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => resolveDefaultTouchEnabled(mode));
  const reducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const editorDialogRef = useRef<HTMLDivElement | null>(null);
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const lastDirsRef = useRef<TouchDirectionState>(ZERO_DIRS);
  const onDirectionChangeRef = useRef(onDirectionChange);
  onDirectionChangeRef.current = onDirectionChange;

  const isVisible = editMode || (typeof enabled === 'boolean' ? enabled : touchEnabled);

  const measureContainerViewport = useCallback((): { w: number; h: number } => {
    const vvW =
      typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1024;
    const vvH =
      typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 640;
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      return {
        w: Math.floor(Math.min(rect.width, vvW)),
        h: Math.floor(Math.min(rect.height, vvH)),
      };
    }
    if (typeof window !== 'undefined') {
      return { w: Math.floor(vvW), h: Math.floor(vvH) };
    }
    return { w: 1024, h: 640 };
  }, []);

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? {
          w: Math.floor(window.visualViewport?.width ?? window.innerWidth),
          h: Math.floor(window.visualViewport?.height ?? window.innerHeight),
        }
      : { w: 1024, h: 640 }
  );
  const [safeArea, setSafeArea] = useState<TouchSafeAreaInsets>(() => ZERO_SAFE_AREA_INSETS);
  const safeAreaRef = useRef<TouchSafeAreaInsets>(safeArea);
  safeAreaRef.current = safeArea;

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [activeDirs, setActiveDirs] = useState<TouchDirectionState>(ZERO_DIRS);
  const [occludedByBlockingDialog, setOccludedByBlockingDialog] = useState(false);

  const loadLayoutForViewport = useCallback(
    (
      vw: number,
      vh: number,
      insets: TouchSafeAreaInsets = safeAreaRef.current
    ): TouchLayoutConfig<AnyTouchControlId> => {
      if (presetOverride) {
        if (mode === 'dorm') {
          return createDormPresetLayout(
            presetOverride,
            vw,
            vh,
            bottomOffsetPx,
            insets
          ) as TouchLayoutConfig<AnyTouchControlId>;
        }
        return createDungeonPresetLayout(
          presetOverride,
          vw,
          vh,
          bottomOffsetPx,
          insets
        ) as TouchLayoutConfig<AnyTouchControlId>;
      }
      if (mode === 'dorm') {
        return loadDormTouchLayout(vw, vh, bottomOffsetPx, insets) as TouchLayoutConfig<AnyTouchControlId>;
      }
      return loadDungeonTouchLayout(vw, vh, bottomOffsetPx, insets) as TouchLayoutConfig<AnyTouchControlId>;
    },
    [mode, bottomOffsetPx, presetOverride]
  );

  const [savedLayout, setSavedLayout] = useState<TouchLayoutConfig<AnyTouchControlId>>(() =>
    loadLayoutForViewport(viewport.w, viewport.h, ZERO_SAFE_AREA_INSETS)
  );
  const [draftLayout, setDraftLayout] = useState<TouchLayoutConfig<AnyTouchControlId>>(() =>
    loadLayoutForViewport(viewport.w, viewport.h, ZERO_SAFE_AREA_INSETS)
  );
  const [selectedId, setSelectedId] = useState<AnyTouchControlId>('joystick');
  const [activePresetId, setActivePresetId] = useState<TouchLayoutPresetId | null>(
    presetOverride ?? null
  );
  const [toolbarAtBottom, setToolbarAtBottom] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [editorNotice, setEditorNotice] = useState<string | null>(null);

  // Sync container viewport size (via ResizeObserver on rootRef), CSS safe-area insets & recalculate layout
  useLayoutEffect(() => {
    if (!isVisible) return;
    const syncViewportAndInsets = () => {
      const nextVp = measureContainerViewport();
      const nextInsets = readCssSafeAreaInsets();
      safeAreaRef.current = nextInsets;
      setViewport((prev) =>
        prev.w === nextVp.w && prev.h === nextVp.h ? prev : nextVp
      );
      setSafeArea((prev) =>
        prev.top === nextInsets.top &&
        prev.right === nextInsets.right &&
        prev.bottom === nextInsets.bottom &&
        prev.left === nextInsets.left
          ? prev
          : nextInsets
      );
      const reloaded = loadLayoutForViewport(nextVp.w, nextVp.h, nextInsets);
      setSavedLayout(reloaded);
      setDraftLayout((prev) => {
        if (!editMode || !prev.customized) {
          return reloaded;
        }
        if (mode === 'dungeon') {
          return normalizeDungeonLayoutForViewport(
            prev as TouchLayoutConfig<DungeonTouchControlId>,
            nextVp.w,
            nextVp.h,
            nextInsets
          ) as TouchLayoutConfig<AnyTouchControlId>;
        }
        return prev;
      });
    };
    syncViewportAndInsets();
    const rafId = window.requestAnimationFrame(syncViewportAndInsets);
    window.addEventListener('resize', syncViewportAndInsets);
    window.addEventListener('orientationchange', syncViewportAndInsets);
    window.visualViewport?.addEventListener('resize', syncViewportAndInsets);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        syncViewportAndInsets();
      });
      if (rootRef.current) {
        ro.observe(rootRef.current);
      }
      if (typeof document !== 'undefined' && document.documentElement) {
        ro.observe(document.documentElement);
      }
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', syncViewportAndInsets);
      window.removeEventListener('orientationchange', syncViewportAndInsets);
      window.visualViewport?.removeEventListener('resize', syncViewportAndInsets);
    };
  }, [editMode, isVisible, loadLayoutForViewport, measureContainerViewport, mode]);

  // Listen for external layout changes (e.g. saved in another component/tab)
  useEffect(() => {
    const sync = () => {
      const vp = measureContainerViewport();
      const fresh = loadLayoutForViewport(vp.w, vp.h, safeAreaRef.current);
      setSavedLayout(fresh);
      if (!editMode) {
        setDraftLayout(fresh);
      }
    };
    return subscribeTouchLayoutChanges(sync);
  }, [editMode, loadLayoutForViewport, measureContainerViewport]);

  // Refresh draft snapshot whenever entering editMode
  useEffect(() => {
    if (editMode) {
      const freshInsets = readCssSafeAreaInsets();
      safeAreaRef.current = freshInsets;
      setSafeArea(freshInsets);
      const vp = measureContainerViewport();
      setViewport((prev) => (prev.w === vp.w && prev.h === vp.h ? prev : vp));
      const fresh = loadLayoutForViewport(vp.w, vp.h, freshInsets);
      setSavedLayout(fresh);
      setDraftLayout({
        ...fresh,
        items: Object.fromEntries(
          Object.entries(fresh.items).map(([k, v]) => [k, { ...v }])
        ) as Record<AnyTouchControlId, TouchControlSlot>,
      });
      setSelectedId('joystick');
      setActivePresetId(presetOverride ?? null);
      setToolbarAtBottom(false);
      setPanelCollapsed(false);
      setEditorNotice(null);
    }
  }, [editMode, loadLayoutForViewport, measureContainerViewport, presetOverride]);

  const prevEditModeRef = useRef(editMode);
  const savedInCurrentEditRef = useRef(false);

  // Re-sync default touch visibility when exiting editMode without saving, while preserving visibility after save
  useEffect(() => {
    const wasEditing = prevEditModeRef.current;
    prevEditModeRef.current = editMode;
    if (!wasEditing && editMode) {
      savedInCurrentEditRef.current = false;
    } else if (wasEditing && !editMode && typeof enabled !== 'boolean') {
      if (savedInCurrentEditRef.current) {
        savedInCurrentEditRef.current = false;
        setTouchEnabled(true);
      } else {
        setTouchEnabled(resolveDefaultTouchEnabled(mode));
      }
    }
  }, [editMode, enabled, mode]);

  const savedLayoutRef = useRef(savedLayout);
  savedLayoutRef.current = savedLayout;

  const handleCancelEdit = useCallback(() => {
    soundEngine.playClick();
    setDraftLayout(savedLayoutRef.current);
    onCloseEdit?.(false);
  }, [onCloseEdit]);

  // ESC cancels edit mode cleanly (with IME guard, higher-dialog yield, stopImmediatePropagation, and savedLayout restore)
  useEffect(() => {
    if (!editMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        if (document.fullscreenElement) return;
        if (!isElementTopmostDialog(editorDialogRef.current ?? rootRef.current)) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        handleCancelEdit();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [editMode, handleCancelEdit]);

  const activeLayout = editMode ? draftLayout : savedLayout;
  const viewportScale = getViewportMetricScale(viewport.w, viewport.h);

  const emitDirs = useCallback((next: TouchDirectionState) => {
    const prev = lastDirsRef.current;
    if (
      prev.left === next.left &&
      prev.right === next.right &&
      prev.up === next.up &&
      prev.down === next.down
    ) {
      return;
    }
    lastDirsRef.current = next;
    setActiveDirs(next);
    onDirectionChangeRef.current(next);
  }, []);

  const resetStick = useCallback(() => {
    stickPointerIdRef.current = null;
    setStickActive(false);
    setKnobOffset({ x: 0, y: 0 });
    emitDirs(ZERO_DIRS);
  }, [emitDirs]);

  // Auto-sync touch visibility on pointer-capability, storage, or real touch-input changes
  useEffect(() => {
    const syncTouchCapability = () => {
      setTouchEnabled(resolveDefaultTouchEnabled(mode));
    };
    syncTouchCapability();

    const onStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === DUNGEON_TOUCH_PREF_KEY ||
        e.key === DORM_TOUCH_PREF_KEY ||
        e.key === SHARED_TOUCH_PREF_KEY
      ) {
        syncTouchCapability();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && readPersistedTouchPref(mode) === null) {
        setTouchEnabled(true);
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let mq: MediaQueryList | null = null;
    if (typeof window.matchMedia === 'function') {
      mq = window.matchMedia('(pointer: coarse)');
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', syncTouchCapability);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(syncTouchCapability);
      }
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pointerdown', onPointerDown);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', syncTouchCapability);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(syncTouchCapability);
        }
      }
    };
  }, [mode]);

  useEffect(() => {
    if (editMode || !isVisible) {
      setOccludedByBlockingDialog(false);
      return;
    }
    const syncOcclusion = () => {
      setOccludedByBlockingDialog(isElementOccludedByBlockingDialog(rootRef.current));
    };
    syncOcclusion();
    return subscribeVisibleDialogs(syncOcclusion);
  }, [editMode, isVisible]);

  useEffect(() => {
    if (editMode || !isVisible || occludedByBlockingDialog) {
      const activePointerId = stickPointerIdRef.current;
      if (activePointerId !== null && stickBaseRef.current) {
        try {
          if (stickBaseRef.current.hasPointerCapture(activePointerId)) {
            stickBaseRef.current.releasePointerCapture(activePointerId);
          }
        } catch {
          // Ignore unsupported capture release
        }
      }
      resetStick();
    }
  }, [editMode, isVisible, occludedByBlockingDialog, resetStick]);

  useEffect(() => {
    const handleBlur = () => resetStick();
    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (stickBaseRef.current && e.target instanceof Node && stickBaseRef.current.contains(e.target)) {
        return;
      }
      if (stickPointerIdRef.current !== e.pointerId) return;
      resetStick();
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        resetStick();
      }
    };
    window.addEventListener('blur', handleBlur);
    window.addEventListener('pointerup', handleWindowPointerEnd, { capture: true });
    window.addEventListener('pointercancel', handleWindowPointerEnd, { capture: true });
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('pointerup', handleWindowPointerEnd, true);
      window.removeEventListener('pointercancel', handleWindowPointerEnd, true);
      document.removeEventListener('visibilitychange', handleVisibility);
      stickPointerIdRef.current = null;
      const prev = lastDirsRef.current;
      if (prev.left || prev.right || prev.up || prev.down) {
        lastDirsRef.current = ZERO_DIRS;
        onDirectionChangeRef.current(ZERO_DIRS);
      }
    };
  }, [resetStick]);

  const updateStickFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const base = stickBaseRef.current;
      if (!base) return;
      const box = base.getBoundingClientRect();
      const cx = box.left + box.width * 0.5;
      const cy = box.top + box.height * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);

      if (dist <= 0.001) {
        setKnobOffset({ x: 0, y: 0 });
        emitDirs(ZERO_DIRS);
        return;
      }

      // Scale visual travel and deadzone seamlessly with custom joystick size!
      const renderedRadius = Math.max(24, box.width * 0.5);
      const deadzone = renderedRadius * 0.25;
      const maxClientTravel = renderedRadius * 0.67;
      // Convert visual offset back into unscaled local coordinates (base is 120px)
      const localPerClient = 120 / Math.max(1, box.width);
      const clampedLocal = Math.min(dist, maxClientTravel) * localPerClient;
      const nx = dx / dist;
      const ny = dy / dist;
      setKnobOffset({ x: nx * clampedLocal, y: ny * clampedLocal });

      if (dist < deadzone) {
        emitDirs(ZERO_DIRS);
        return;
      }

      emitDirs({
        left: nx < -OCTANT_THRESHOLD,
        right: nx > OCTANT_THRESHOLD,
        up: ny < -OCTANT_THRESHOLD,
        down: ny > OCTANT_THRESHOLD,
      });
    },
    [emitDirs]
  );

  const handleStickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editMode || occludedByBlockingDialog) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isElementOccludedByBlockingDialog(rootRef.current, { fresh: true })) {
      setOccludedByBlockingDialog(true);
      return;
    }
    if (stickPointerIdRef.current !== null && stickPointerIdRef.current !== e.pointerId) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported pointer capture
    }
    stickPointerIdRef.current = e.pointerId;
    setStickActive(true);
    updateStickFromClientPoint(e.clientX, e.clientY);
  };

  const handleStickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editMode || occludedByBlockingDialog) return;
    if (stickPointerIdRef.current !== e.pointerId) return;
    if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
      resetStick();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    updateStickFromClientPoint(e.clientX, e.clientY);
  };

  const handleStickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editMode) return;
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture release errors
    }
    resetStick();
  };

  const handleDragMove = useCallback((id: AnyTouchControlId, nextSlot: TouchControlSlot) => {
    setActivePresetId(null);
    setDraftLayout((prev) => {
      if (!prev.items[id]) return prev;
      return {
        ...prev,
        customized: true,
        items: {
          ...prev.items,
          [id]: nextSlot,
        },
      };
    });
  }, []);

  const updateSelectedScale = useCallback((nextScale: number) => {
    const clamped =
      Math.round(clampNumber(nextScale, TOUCH_CONTROL_SCALE_MIN, TOUCH_CONTROL_SCALE_MAX) * 100) /
      100;
    setActivePresetId(null);
    setDraftLayout((prev) => {
      const cur = prev.items[selectedId];
      if (!cur) return prev;
      return {
        ...prev,
        customized: true,
        items: {
          ...prev.items,
          [selectedId]: { ...cur, scale: clamped },
        },
      };
    });
  }, [selectedId]);

  const nudgeSelectedPos = useCallback(
    (dxPct: number, dyPct: number) => {
      const metaMap = mode === 'dorm' ? DORM_CONTROL_META : DUNGEON_CONTROL_META;
      const meta = metaMap[selectedId as keyof typeof metaMap] as TouchControlMeta | undefined;
      if (!meta) return;
      setActivePresetId(null);
      setDraftLayout((prev) => {
        const cur = prev.items[selectedId];
        if (!cur) return prev;
        const resolved = resolveSlotCenterPx(cur, meta, viewport.w, viewport.h, safeArea);
        const nextSlot = buildAnchoredSlotFromPx(
          resolved.cx + dxPct * viewport.w,
          resolved.cy + dyPct * viewport.h,
          cur.scale,
          meta,
          viewport.w,
          viewport.h,
          safeArea
        );
        return {
          ...prev,
          customized: true,
          items: {
            ...prev.items,
            [selectedId]: nextSlot,
          },
        };
      });
    },
    [mode, selectedId, viewport.w, viewport.h, safeArea]
  );

  const handleApplyPreset = (presetId: TouchLayoutPresetId) => {
    soundEngine.playClick();
    const next =
      mode === 'dorm'
        ? (createDormPresetLayout(
            presetId,
            viewport.w,
            viewport.h,
            bottomOffsetPx,
            safeArea
          ) as TouchLayoutConfig<AnyTouchControlId>)
        : (createDungeonPresetLayout(
            presetId,
            viewport.w,
            viewport.h,
            bottomOffsetPx,
            safeArea
          ) as TouchLayoutConfig<AnyTouchControlId>);
    setDraftLayout({ ...next, customized: true });
    setActivePresetId(presetId);
    const presetMeta = TOUCH_LAYOUT_PRESETS.find((p) => p.id === presetId);
    setEditorNotice(`已套用预设「${presetMeta?.label ?? presetId}」，可继续拖动微调后点保存`);
  };

  const handleMirrorHorizontally = () => {
    soundEngine.playClick();
    setDraftLayout((prev) =>
      mirrorTouchLayoutHorizontally(mode, prev, viewport.w, viewport.h, safeArea)
    );
    setActivePresetId(null);
    setEditorNotice('已水平镜像全部摇杆与按键（左/右手互换），点击保存生效');
  };

  const handleResetSingle = () => {
    soundEngine.playClick();
    const defaults =
      mode === 'dorm'
        ? (createDormPresetLayout(
            'classic',
            viewport.w,
            viewport.h,
            bottomOffsetPx,
            safeArea
          ) as TouchLayoutConfig<AnyTouchControlId>)
        : (createDungeonPresetLayout(
            'classic',
            viewport.w,
            viewport.h,
            bottomOffsetPx,
            safeArea
          ) as TouchLayoutConfig<AnyTouchControlId>);
    const defSlot = defaults.items[selectedId];
    if (!defSlot) return;
    setActivePresetId(null);
    setDraftLayout((prev) => ({
      ...prev,
      customized: true,
      items: {
        ...prev.items,
        [selectedId]: { ...defSlot },
      },
    }));
    const meta =
      mode === 'dorm'
        ? DORM_CONTROL_META[selectedId as DormTouchControlId]
        : DUNGEON_CONTROL_META[selectedId as DungeonTouchControlId];
    setEditorNotice(`已将「${meta?.label ?? selectedId}」复原为默认位置与大小`);
  };

  const handleResetAll = () => {
    soundEngine.playClick();
    const defaults =
      mode === 'dorm'
        ? (createDormPresetLayout(
            'classic',
            viewport.w,
            viewport.h,
            bottomOffsetPx,
            safeArea
          ) as TouchLayoutConfig<AnyTouchControlId>)
        : (createDungeonPresetLayout(
            'classic',
            viewport.w,
            viewport.h,
            bottomOffsetPx,
            safeArea
          ) as TouchLayoutConfig<AnyTouchControlId>);
    setDraftLayout({ ...defaults, customized: false });
    setActivePresetId('classic');
    setEditorNotice('已重置预览为默认布局，点击「保存布局」生效');
  };

  const handleSaveLayout = () => {
    soundEngine.playClick();
    if (typeof enabled !== 'boolean') {
      savedInCurrentEditRef.current = true;
      setTouchEnabled(true);
    }
    if (!draftLayout.customized) {
      const persisted = resetTouchLayoutStorage(mode);
      const resetCopy: TouchLayoutConfig<AnyTouchControlId> = {
        ...draftLayout,
        customized: false,
      };
      setSavedLayout(resetCopy);
      if (!persisted) {
        setPanelCollapsed(false);
        setEditorNotice('浏览器存储空间已满或受限，默认布局重置仅在本次会话内生效');
        return;
      }
      onCloseEdit?.(true);
      return;
    }
    const toSave: TouchLayoutConfig<AnyTouchControlId> = {
      ...draftLayout,
      customized: true,
    };
    const persisted =
      mode === 'dorm'
        ? saveTouchLayout('dorm', toSave as TouchLayoutConfig<DormTouchControlId>)
        : saveTouchLayout('dungeon', toSave as TouchLayoutConfig<DungeonTouchControlId>);
    setSavedLayout(toSave);
    if (!persisted) {
      setPanelCollapsed(false);
      setEditorNotice('浏览器存储空间已满或受限，自定义布局已仅在本次会话内生效（刷新后可能无法保留）');
      return;
    }
    onCloseEdit?.(true);
  };

  const controlOrder: AnyTouchControlId[] = useMemo(
    () => (mode === 'dorm' ? DORM_CONTROL_ORDER : DUNGEON_CONTROL_ORDER),
    [mode]
  );

  const selectedMeta: TouchControlMeta =
    mode === 'dorm'
      ? DORM_CONTROL_META[(selectedId as DormTouchControlId) in DORM_CONTROL_META ? (selectedId as DormTouchControlId) : 'joystick']
      : DUNGEON_CONTROL_META[(selectedId as DungeonTouchControlId) in DUNGEON_CONTROL_META ? (selectedId as DungeonTouchControlId) : 'joystick'];

  const selectedSlot: TouchControlSlot =
    activeLayout.items[selectedMeta.id] ?? { x: 0.5, y: 0.5, scale: 1 };

  const joystickSlot = activeLayout.items.joystick ?? { x: 0.12, y: 0.8, scale: 1 };
  const dormActionsSlot = activeLayout.items.dormActions ?? { x: 0.88, y: 0.76, scale: 1 };
  const dormActionsScale = resolveAccessibleControlScale(
    DORM_CONTROL_META.dormActions,
    dormActionsSlot.scale,
    viewportScale
  );
  const dormMinButtonHeightPx = Math.max(
    TOUCH_TARGET_MIN_PX,
    Math.ceil(TOUCH_TARGET_MIN_PX / Math.max(0.5, dormActionsScale))
  );
  const weaponArchetype = resolveTouchWeaponArchetype(activeWeaponShape, activeWeaponClass);
  const weaponRarityHex = getRarityGemColor(activeWeaponRarity);
  const effectiveDormActions: DormQuickAction[] =
    dormActions && dormActions.length > 0
      ? dormActions
      : editMode
      ? [
          { id: 'preview-1', icon: 'decor', label: '快捷操作 1', onPress: () => {} },
          { id: 'preview-2', icon: 'settings', label: '快捷操作 2', onPress: () => {} },
        ]
      : [];

  if (!isVisible) {
    return null;
  }

  return (
    <div
      ref={rootRef}
      data-touch-controls-root="true"
      data-touch-edit-mode={editMode ? 'true' : 'false'}
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
      }}
      className={`game-no-select fixed inset-0 select-none ${
        editMode ? 'pointer-events-auto z-[84]' : 'pointer-events-none z-30'
      } ${className}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Blueprint Grid Overlay in Visual Edit Mode (Crisp Pixel Grid — Zero Blur!) */}
      {editMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#1a0f08]/62"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(246,207,112,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(246,207,112,0.14) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        >
          {/* Center Alignment Crosshairs */}
          <div className="absolute top-0 bottom-0 left-1/2 w-[2px] bg-[#fde047]/25" />
          <div className="absolute right-0 left-0 top-1/2 h-[2px] bg-[#fde047]/25" />
        </div>
      )}

      {/* ========== 1. FURRY TOWN HANDCRAFTED WARM-OAK PIXEL PAW JOYSTICK ========== */}
      <DraggableControlWrapper
        id="joystick"
        meta={mode === 'dorm' ? DORM_CONTROL_META.joystick : DUNGEON_CONTROL_META.joystick}
        slot={joystickSlot}
        rootRef={rootRef}
        viewport={viewport}
        viewportScale={viewportScale}
        safeArea={safeArea}
        opacity={activeLayout.opacity}
        editMode={editMode}
        selected={selectedMeta.id === 'joystick'}
        onSelect={setSelectedId}
        onDragMove={handleDragMove}
      >
        <div
          ref={stickBaseRef}
          role="application"
          aria-label="虚拟方向摇杆"
          onPointerDown={handleStickPointerDown}
          onPointerMove={handleStickPointerMove}
          onPointerUp={handleStickPointerUp}
          onPointerCancel={handleStickPointerUp}
          onLostPointerCapture={handleStickPointerUp}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            width: 120,
            height: 120,
            touchAction: 'none',
          }}
          className={`relative flex touch-none items-center justify-center ${
            editMode || occludedByBlockingDialog ? 'pointer-events-none' : ''
          }`}
        >
          {/* Warm Oak Octagonal Pixel Compass Base + 4 Cardinal Lamps */}
          <PixelJoystickPadSvg active={stickActive || editMode} dirs={activeDirs} />

          {/* Draggable Honey-Gold Furry Paw Pad Thumbstick Knob */}
          <div
            aria-hidden="true"
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
            className="pointer-events-none absolute flex h-[52px] w-[52px] items-center justify-center"
          >
            <PixelPawKnobSvg active={stickActive} />
          </div>
        </div>
      </DraggableControlWrapper>

      {/* ========== 2. DUNGEON COMBAT INDIVIDUAL PIXEL KEYCAPS ========== */}
      {mode === 'dungeon' && (
        <>
          {/* Switch Weapon Plaque */}
          <DraggableControlWrapper
            id="switchWeapon"
            meta={DUNGEON_CONTROL_META.switchWeapon}
            slot={activeLayout.items.switchWeapon ?? { x: 0.76, y: 0.6, scale: 1 }}
            rootRef={rootRef}
            viewport={viewport}
            viewportScale={viewportScale}
            safeArea={safeArea}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'switchWeapon'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="switchWeapon"
              onActionChange={onActionChange}
              disabledInteraction={editMode || occludedByBlockingDialog}
              reducedMotion={reducedMotion}
              ariaLabel="切换武器"
              className={`px-touch-pill min-h-[44px] min-w-[84px] px-2.5 ${
                hasMultipleWeapons ? 'px-touch-parchment' : 'px-touch-wood-dim'
              }`}
              activeClassName="px-touch-pressed"
            >
              {() => (
                <>
                  <PixelSwapWeaponIcon size={14} />
                  <span>切武</span>
                  <PixelWeaponActionIcon archetype={weaponArchetype} size={14} />
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Heal Plaque */}
          <DraggableControlWrapper
            id="heal"
            meta={DUNGEON_CONTROL_META.heal}
            slot={activeLayout.items.heal ?? { x: 0.84, y: 0.6, scale: 1 }}
            rootRef={rootRef}
            viewport={viewport}
            viewportScale={viewportScale}
            safeArea={safeArea}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'heal'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="heal"
              onActionChange={onActionChange}
              disabledInteraction={editMode || occludedByBlockingDialog}
              reducedMotion={reducedMotion}
              ariaLabel="灵魂回血"
              className={`px-touch-pill min-h-[44px] min-w-[60px] px-1.5 ${
                canHeal ? 'px-touch-herb' : 'px-touch-wood-dim'
              }`}
              activeClassName="px-touch-pressed"
            >
              {() => (
                <>
                  <PixelHoneyPotionIcon size={14} />
                  <span>回血</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Soul Spell Plaque */}
          <DraggableControlWrapper
            id="spell"
            meta={DUNGEON_CONTROL_META.spell}
            slot={activeLayout.items.spell ?? { x: 0.92, y: 0.6, scale: 1 }}
            rootRef={rootRef}
            viewport={viewport}
            viewportScale={viewportScale}
            safeArea={safeArea}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'spell'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="spell"
              onActionChange={onActionChange}
              disabledInteraction={editMode || occludedByBlockingDialog}
              reducedMotion={reducedMotion}
              ariaLabel="灵魂冲击波"
              className={`px-touch-pill min-h-[44px] min-w-[60px] px-1.5 ${
                canSpell ? 'px-touch-berry' : 'px-touch-wood-dim'
              }`}
              activeClassName="px-touch-pressed"
            >
              {() => (
                <>
                  <PixelSoulStarIcon size={14} />
                  <span>魂波</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Dash Keycap */}
          <DraggableControlWrapper
            id="dash"
            meta={DUNGEON_CONTROL_META.dash}
            slot={activeLayout.items.dash ?? { x: 0.84, y: 0.72, scale: 1 }}
            rootRef={rootRef}
            viewport={viewport}
            viewportScale={viewportScale}
            safeArea={safeArea}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'dash'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="dash"
              onActionChange={onActionChange}
              disabledInteraction={editMode || occludedByBlockingDialog}
              reducedMotion={reducedMotion}
              ariaLabel="暗影冲刺"
              className="px-touch-key px-touch-berry h-[56px] w-[56px] gap-0.5 pb-1"
              activeClassName="px-touch-pressed"
            >
              {() => (
                <>
                  <PixelDashGustIcon size={20} />
                  <span className="text-[10px] font-black leading-none">冲刺</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Interact Keycap */}
          <DraggableControlWrapper
            id="interact"
            meta={DUNGEON_CONTROL_META.interact}
            slot={activeLayout.items.interact ?? { x: 0.92, y: 0.7, scale: 1 }}
            rootRef={rootRef}
            viewport={viewport}
            viewportScale={viewportScale}
            safeArea={safeArea}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'interact'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="interact"
              onActionChange={onActionChange}
              disabledInteraction={editMode || occludedByBlockingDialog}
              reducedMotion={reducedMotion}
              ariaLabel="互动交互"
              className="px-touch-key px-touch-honey h-[54px] w-[54px] gap-0.5 pb-1"
              activeClassName="px-touch-pressed"
            >
              {() => (
                <>
                  <PixelPawInteractIcon size={18} />
                  <span className="text-[10px] font-black leading-none">互动</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Jump Keycap */}
          <DraggableControlWrapper
            id="jump"
            meta={DUNGEON_CONTROL_META.jump}
            slot={activeLayout.items.jump ?? { x: 0.82, y: 0.87, scale: 1 }}
            rootRef={rootRef}
            viewport={viewport}
            viewportScale={viewportScale}
            safeArea={safeArea}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'jump'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="jump"
              onActionChange={onActionChange}
              disabledInteraction={editMode || occludedByBlockingDialog}
              reducedMotion={reducedMotion}
              ariaLabel="跳跃或二段跳"
              className="px-touch-key px-touch-sky h-[62px] w-[62px] gap-0.5 pb-1"
              activeClassName="px-touch-pressed"
            >
              {() => (
                <>
                  <PixelJumpWingIcon size={22} />
                  <span className="text-[10px] font-black leading-none">跳</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Large Primary Dynamic-Weapon Attack Keycap */}
          <DraggableControlWrapper
            id="attack"
            meta={DUNGEON_CONTROL_META.attack}
            slot={activeLayout.items.attack ?? { x: 0.915, y: 0.86, scale: 1 }}
            rootRef={rootRef}
            viewport={viewport}
            viewportScale={viewportScale}
            safeArea={safeArea}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'attack'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="attack"
              onActionChange={onActionChange}
              disabledInteraction={editMode || occludedByBlockingDialog}
              reducedMotion={reducedMotion}
              ariaLabel="武器攻击（支持长按蓄力与连射）"
              className="px-touch-key px-touch-carmine h-[76px] w-[76px] gap-0.5 pb-1"
              activeClassName="px-touch-pressed"
            >
              {() => (
                <>
                  {/* Top-right rarity pixel gem indicator */}
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: weaponRarityHex }}
                    className="pointer-events-none absolute top-[3px] right-[3px] h-[6px] w-[6px] border border-[#2a170b]"
                  />
                  <PixelWeaponActionIcon archetype={weaponArchetype} size={32} />
                  <span className="text-[11px] font-black leading-none tracking-wide">攻击</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>
        </>
      )}

      {/* ========== 3. DORM QUICK-ACTION CLUSTER ========== */}
      {mode === 'dorm' && effectiveDormActions.length > 0 && (
        <DraggableControlWrapper
          id="dormActions"
          meta={DORM_CONTROL_META.dormActions}
          slot={dormActionsSlot}
          rootRef={rootRef}
          viewport={viewport}
          viewportScale={viewportScale}
          safeArea={safeArea}
          opacity={activeLayout.opacity}
          editMode={editMode}
          selected={selectedMeta.id === 'dormActions'}
          onSelect={setSelectedId}
          onDragMove={handleDragMove}
        >
          <div className="flex flex-col items-end gap-2">
            {effectiveDormActions.map((act) => (
              <TapActionButton
                key={act.id}
                action={act}
                disabledInteraction={editMode || occludedByBlockingDialog}
                reducedMotion={reducedMotion}
                minButtonHeightPx={dormMinButtonHeightPx}
              />
            ))}
          </div>
        </DraggableControlWrapper>
      )}

      {/* ========== 4. FLOATING VISUAL LAYOUT EDITOR INSPECTOR PANEL (FURRY TOWN OAK PIXEL UI) ========== */}
      {editMode && (
        <div
          ref={editorDialogRef}
          data-touch-layout-editor="true"
          data-collapsed={panelCollapsed ? 'true' : 'false'}
          data-px-theme="cabin"
          role="dialog"
          aria-modal="true"
          aria-label="自定义触控按键布局"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            top: toolbarAtBottom ? undefined : 'calc(8px + env(safe-area-inset-top, 0px))',
            bottom: toolbarAtBottom ? 'calc(8px + env(safe-area-inset-bottom, 0px))' : undefined,
            left: 'calc(50% + (env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)) / 2)',
            width: panelCollapsed
              ? 'min(540px, calc(100% - 16px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)))'
              : 'min(600px, calc(100% - 16px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)))',
          }}
          className={`stardew-wood pointer-events-auto absolute z-20 -translate-x-1/2 max-h-[min(60dvh,490px)] overflow-y-auto sm:max-h-[calc(100%-16px-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] ${
            panelCollapsed
              ? 'px-2 py-1 sm:px-2.5 sm:py-1.5 [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-1'
              : 'p-2 sm:p-3 [@media(max-height:460px)]:p-1.5'
          }`}
        >
          {/* Header Row */}
          <div
            className={`flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 [@media(max-height:460px)]:gap-1.5 ${
              panelCollapsed ? '' : 'border-b-2 border-[#b88246] pb-1.5 sm:pb-2 [@media(max-height:460px)]:pb-1'
            }`}
          >
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2 [@media(max-height:460px)]:gap-1.5">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[#2a170b] bg-[#6b3d1e] text-[#fde59c] sm:h-7 sm:w-7 [@media(max-height:460px)]:h-6 [@media(max-height:460px)]:w-6">
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 truncate text-xs font-black tracking-wide text-[#2a170b] sm:text-sm [@media(max-height:460px)]:text-xs">
                  <span className="truncate">
                    {panelCollapsed ? '布局编辑' : '自定义摇杆与触控按键布局'}
                  </span>
                  {panelCollapsed && (
                    <span className="px-plate shrink-0 !py-0.5 text-[10px]">
                      {selectedMeta.shortLabel} {Math.round(selectedSlot.scale * 100)}%
                    </span>
                  )}
                </div>
                {!panelCollapsed && (
                  <div className="hidden text-[10px] font-bold text-[#754a26] sm:block [@media(max-height:460px)]:hidden">
                    直接拖动画面中任意摇杆/按键调整位置 · 选中后调节缩放大小与透明度
                  </div>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 [@media(max-height:460px)]:gap-1">
              <button
                type="button"
                data-touch-editor-collapse="true"
                aria-expanded={!panelCollapsed}
                onClick={() => {
                  soundEngine.playClick();
                  setPanelCollapsed((v) => !v);
                }}
                title={
                  panelCollapsed
                    ? '展开完整布局工具面板'
                    : '收起面板以露出更多画面区域自由拖动按键'
                }
                className="px-btn min-h-[36px] !px-2 text-[11px] sm:!min-h-[36px] sm:!px-2.5 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2"
              >
                {panelCollapsed ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )}
                <span>{panelCollapsed ? '展开面板' : '收起面板'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setToolbarAtBottom((v) => !v);
                }}
                title="切换工具栏停靠在顶部或底部，避免遮挡目标区域"
                className="px-btn min-h-[36px] !px-2 text-[11px] sm:!min-h-[36px] sm:!px-2.5 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2"
              >
                <Move className="h-3.5 w-3.5" />
                <span>{toolbarAtBottom ? '移至顶部' : '移至底部'}</span>
              </button>
              {panelCollapsed && (
                <button
                  type="button"
                  onClick={handleSaveLayout}
                  className="px-touch-pill px-touch-herb min-h-[36px] !px-2.5 !py-0.5 text-[11px] sm:!min-h-[36px] sm:!px-3 sm:!py-1 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2.5"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>保存布局</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCancelEdit}
                aria-label="取消并退出布局编辑"
                className="px-btn px-btn-icon min-h-[36px] min-w-[36px] w-[36px] h-[36px] sm:!min-h-[36px] sm:!min-w-[36px] sm:!w-[36px] sm:!h-[36px] [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!min-w-[28px] [@media(max-height:460px)]:!w-[28px] [@media(max-height:460px)]:!h-[28px]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!panelCollapsed && (
            <>
              {/* Control Selection Strip */}
              <div className="mt-1.5 flex flex-wrap items-center gap-1 overflow-visible pb-0.5 sm:mt-2 sm:gap-1.5 sm:pb-0 [@media(max-height:460px)]:mt-1 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:gap-1 [@media(max-height:460px)]:overflow-x-auto">
                {controlOrder.map((cid) => {
                  const meta =
                    mode === 'dorm'
                      ? DORM_CONTROL_META[cid as DormTouchControlId]
                      : DUNGEON_CONTROL_META[cid as DungeonTouchControlId];
                  const active = selectedMeta.id === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedId(cid);
                      }}
                      aria-pressed={active}
                      data-active={active ? 'true' : undefined}
                      className={`px-btn shrink-0 min-h-[36px] !px-2 !py-0.5 text-[11px] sm:shrink sm:!min-h-[36px] sm:!px-2.5 sm:!py-1 [@media(max-height:460px)]:shrink-0 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2 [@media(max-height:460px)]:!py-0.5 ${
                        active ? 'px-btn-accent' : ''
                      }`}
                    >
                      <span>{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sliders + Fine Position Nudge */}
              <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:mt-2.5 sm:grid-cols-2 sm:gap-2 [@media(max-height:460px)]:mt-1.5 [@media(max-height:460px)_and_(min-width:560px)]:grid-cols-2 [@media(max-height:460px)]:gap-1.5">
                {/* Selected Control Scale */}
                <div className="min-w-0 border-2 border-[#6b3d1e] bg-[#fff6e0] px-2 py-1.5 sm:px-2.5 sm:py-2 [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-1">
                  <div className="flex items-center justify-between text-[11px] font-black">
                    <span className="truncate text-[#3b210e]">{selectedMeta.label}大小</span>
                    <span className="px-plate shrink-0 !py-0.5 text-[10px]">
                      {Math.round(selectedSlot.scale * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1 sm:mt-1.5 sm:gap-1.5 [@media(max-height:460px)]:mt-1 [@media(max-height:460px)]:gap-1">
                    <button
                      type="button"
                      aria-label={`缩小${selectedMeta.label}`}
                      onClick={() => updateSelectedScale(selectedSlot.scale - 0.05)}
                      className="px-btn min-h-[36px] min-w-[36px] !px-1.5 !py-0 text-xs sm:!min-h-[36px] sm:!min-w-[36px] sm:!px-2 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!min-w-[28px] [@media(max-height:460px)]:!px-1.5"
                    >
                      −
                    </button>
                    <input
                      type="range"
                      aria-label="当前按键大小缩放"
                      min={Math.round(TOUCH_CONTROL_SCALE_MIN * 100)}
                      max={Math.round(TOUCH_CONTROL_SCALE_MAX * 100)}
                      step={5}
                      value={Math.round(selectedSlot.scale * 100)}
                      onChange={(e) => updateSelectedScale(Number(e.target.value) / 100)}
                      className="h-4 min-w-0 w-full flex-1 cursor-pointer accent-[#b47822]"
                    />
                    <button
                      type="button"
                      aria-label={`放大${selectedMeta.label}`}
                      onClick={() => updateSelectedScale(selectedSlot.scale + 0.05)}
                      className="px-btn min-h-[36px] min-w-[36px] !px-1.5 !py-0 text-xs sm:!min-h-[36px] sm:!min-w-[36px] sm:!px-2 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!min-w-[28px] [@media(max-height:460px)]:!px-1.5"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={handleResetSingle}
                      title="仅重置当前选中按键的位置与大小"
                      className="px-btn min-h-[36px] !px-2 !py-0 text-[11px] sm:!min-h-[36px] sm:!px-2.5 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2"
                    >
                      复原
                    </button>
                  </div>
                </div>

                {/* Opacity + Micro Nudge */}
                <div className="min-w-0 border-2 border-[#6b3d1e] bg-[#fff6e0] px-2 py-1.5 sm:px-2.5 sm:py-2 [@media(max-height:460px)]:px-2 [@media(max-height:460px)]:py-1">
                  <div className="flex items-center justify-between text-[11px] font-black">
                    <span className="truncate text-[#3b210e]">按键整体透明度</span>
                    <span className="px-plate shrink-0 !py-0.5 text-[10px]">
                      {Math.round(draftLayout.opacity * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-center sm:mt-1.5 [@media(max-height:460px)]:mt-1">
                    <input
                      type="range"
                      aria-label="按键整体透明度"
                      min={Math.round(TOUCH_CONTROL_OPACITY_MIN * 100)}
                      max={Math.round(TOUCH_CONTROL_OPACITY_MAX * 100)}
                      step={5}
                      value={Math.round(draftLayout.opacity * 100)}
                      onChange={(e) =>
                        setDraftLayout((prev) => ({
                          ...prev,
                          customized: true,
                          opacity: clampNumber(
                            Number(e.target.value) / 100,
                            TOUCH_CONTROL_OPACITY_MIN,
                            TOUCH_CONTROL_OPACITY_MAX
                          ),
                        }))
                      }
                      className="h-4 min-w-0 w-full flex-1 cursor-pointer accent-[#248f55]"
                    />
                  </div>
                  {/* Fine 1% D-pad nudge */}
                  <div className="mt-1 flex items-center justify-between gap-1 sm:mt-1.5 sm:gap-1.5 [@media(max-height:460px)]:mt-1">
                    <span className="truncate text-[10px] font-black text-[#754a26]">微调位置 (1%)</span>
                    <div className="flex shrink-0 items-center gap-0.5 sm:gap-1 [@media(max-height:460px)]:gap-0.5" title="微调当前按键位置">
                      <button
                        type="button"
                        aria-label="微调左移"
                        onClick={() => nudgeSelectedPos(-0.01, 0)}
                        className="px-btn min-h-[36px] min-w-[36px] !px-1 !py-0 sm:!min-h-[36px] sm:!min-w-[36px] sm:!px-1.5 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!min-w-[28px] [@media(max-height:460px)]:!px-1"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="微调上移"
                        onClick={() => nudgeSelectedPos(0, -0.01)}
                        className="px-btn min-h-[36px] min-w-[36px] !px-1 !py-0 sm:!min-h-[36px] sm:!min-w-[36px] sm:!px-1.5 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!min-w-[28px] [@media(max-height:460px)]:!px-1"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="微调下移"
                        onClick={() => nudgeSelectedPos(0, 0.01)}
                        className="px-btn min-h-[36px] min-w-[36px] !px-1 !py-0 sm:!min-h-[36px] sm:!min-w-[36px] sm:!px-1.5 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!min-w-[28px] [@media(max-height:460px)]:!px-1"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="微调右移"
                        onClick={() => nudgeSelectedPos(0.01, 0)}
                        className="px-btn min-h-[36px] min-w-[36px] !px-1 !py-0 sm:!min-h-[36px] sm:!min-w-[36px] sm:!px-1.5 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!min-w-[28px] [@media(max-height:460px)]:!px-1"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Preset Bar + Save/Reset Footer */}
              <div className="mt-1.5 flex flex-col gap-1.5 border-t-2 border-[#b88246] pt-1.5 sm:mt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:pt-2 [@media(max-height:460px)]:mt-1.5 [@media(max-height:460px)]:gap-1 [@media(max-height:460px)]:pt-1.5">
                <div className="flex w-full flex-wrap items-center gap-1 overflow-visible pb-0.5 sm:w-auto sm:gap-1.5 sm:pb-0 [@media(max-height:460px)]:flex-nowrap [@media(max-height:460px)]:gap-1 [@media(max-height:460px)]:overflow-x-auto">
                  <span className="shrink-0 text-[10px] font-black text-[#754a26]">快捷预设:</span>
                  {TOUCH_LAYOUT_PRESETS.map((preset) => {
                    const isActive = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.desc}
                        aria-pressed={isActive}
                        data-active={isActive ? 'true' : undefined}
                        onClick={() => handleApplyPreset(preset.id)}
                        className={`px-btn shrink-0 min-h-[36px] !px-2 !py-0.5 text-[11px] sm:shrink sm:!min-h-[36px] sm:!px-2.5 sm:!py-1 [@media(max-height:460px)]:shrink-0 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2 [@media(max-height:460px)]:!py-0.5 ${
                          isActive ? 'px-btn-accent' : ''
                        }`}
                      >
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    title="将当前自定义布局左右水平镜像（左手/右手快速互换）"
                    onClick={handleMirrorHorizontally}
                    className="px-btn shrink-0 min-h-[36px] !px-2 !py-0.5 text-[11px] sm:shrink sm:!min-h-[36px] sm:!px-2.5 sm:!py-1 [@media(max-height:460px)]:shrink-0 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2 [@media(max-height:460px)]:!py-0.5"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>左右镜像</span>
                  </button>
                </div>

                <div className="flex w-full items-center justify-end gap-1.5 sm:w-auto [@media(max-height:460px)]:gap-1">
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="px-btn min-h-[36px] !px-2 text-[11px] sm:!min-h-[36px] sm:!px-2.5 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    全部重置
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="px-btn min-h-[36px] !px-2.5 text-[11px] sm:!min-h-[36px] sm:!px-3 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveLayout}
                    className="px-touch-pill px-touch-herb min-h-[36px] !px-3 !py-1 text-[11px] sm:!min-h-[36px] sm:!px-3.5 sm:!py-1.5 [@media(max-height:460px)]:!min-h-[28px] [@media(max-height:460px)]:!px-2.5 [@media(max-height:460px)]:!py-0.5"
                  >
                    <Check className="h-3.5 w-3.5" />
                    保存布局
                  </button>
                </div>
              </div>

              {editorNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="stardew-tag mt-1.5 px-2 py-0.5 text-[10px] font-black sm:mt-2 sm:px-2.5 sm:py-1 [@media(max-height:460px)]:mt-1 [@media(max-height:460px)]:py-0.5"
                >
                  {editorNotice}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
