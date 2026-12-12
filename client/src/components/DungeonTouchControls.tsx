import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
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
  clampControlCenterPx,
  clampNumber,
  createDormPresetLayout,
  createDungeonPresetLayout,
  getViewportMetricScale,
  loadDormTouchLayout,
  loadDungeonTouchLayout,
  resetTouchLayoutStorage,
  saveTouchLayout,
  subscribeTouchLayoutChanges,
  type AnyTouchControlId,
  type DormTouchControlId,
  type DungeonTouchControlId,
  type TouchControlMeta,
  type TouchControlSlot,
  type TouchLayoutConfig,
  type TouchLayoutPresetId,
} from '../lib/touchControlsLayout';
import { soundEngine } from '../lib/sound';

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
  emoji: string;
  accentClass?: string;
  onPress: () => void;
  disabled?: boolean;
}

export interface DungeonTouchControlsProps {
  mode?: 'dungeon' | 'dorm';
  onDirectionChange: (dirs: TouchDirectionState) => void;
  onActionChange?: (action: DungeonTouchAction, pressed: boolean) => void;
  /** Quick tap actions rendered when mode === 'dorm' */
  dormActions?: DormQuickAction[];
  /** Optional extra bottom offset (px) so default controls sit cleanly above bottom docks */
  bottomOffsetPx?: number;
  /** Optional visual indicators for dungeon mode */
  activeWeaponEmoji?: string;
  canHeal?: boolean;
  canSpell?: boolean;
  hasMultipleWeapons?: boolean;
  /** When true, turns all controls into draggable/resizable live layout items */
  editMode?: boolean;
  /** Invoked when the player saves or cancels layout edit mode */
  onCloseEdit?: (saved: boolean) => void;
  /** Optional extra className for the root fixed container */
  className?: string;
}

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
  className: string;
  activeClassName: string;
  ariaLabel: string;
  children: (pressed: boolean) => React.ReactNode;
}

function HoldActionButton({
  action,
  onActionChange,
  disabledInteraction = false,
  className,
  activeClassName,
  ariaLabel,
  children,
}: HoldActionButtonProps) {
  const [pressed, setPressed] = useState(false);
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
      pointerIdsRef.current.clear();
      setPressedState(false);
    }
  }, [disabledInteraction, setPressedState]);

  useEffect(() => {
    const handleBlur = () => {
      pointerIdsRef.current.clear();
      setPressedState(false);
    };
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      pointerIdsRef.current.clear();
      if (pressedRef.current) {
        pressedRef.current = false;
        onActionChangeRef.current?.(action, false);
      }
    };
  }, [action, setPressedState]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabledInteraction) return;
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
    e.preventDefault();
    e.stopPropagation();
    pointerIdsRef.current.delete(e.pointerId);
    if (pointerIdsRef.current.size === 0) {
      setPressedState(false);
    }
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={pressed}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      onLostPointerCapture={handlePointerRelease}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none' }}
      className={`touch-none select-none transition-transform duration-75 ${className} ${
        pressed && !disabledInteraction ? activeClassName : ''
      } ${disabledInteraction ? 'pointer-events-none' : ''}`}
    >
      {children(pressed && !disabledInteraction)}
    </button>
  );
}

interface DraggableControlWrapperProps {
  id: AnyTouchControlId;
  meta: TouchControlMeta;
  slot: TouchControlSlot;
  viewport: { w: number; h: number };
  viewportScale: number;
  opacity: number;
  editMode: boolean;
  selected: boolean;
  onSelect: (id: AnyTouchControlId) => void;
  onDragMove: (id: AnyTouchControlId, nextX: number, nextY: number) => void;
  children: React.ReactNode;
}

function DraggableControlWrapper({
  id,
  meta,
  slot,
  viewport,
  viewportScale,
  opacity,
  editMode,
  selected,
  onSelect,
  onDragMove,
  children,
}: DraggableControlWrapperProps) {
  const [dragging, setDragging] = useState(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startCx: number;
    startCy: number;
  } | null>(null);

  const combinedScale = slot.scale * viewportScale;
  const effW = meta.baseWidth * combinedScale;
  const effH = meta.baseHeight * combinedScale;
  const clamped = clampControlCenterPx(
    slot.x * viewport.w,
    slot.y * viewport.h,
    effW,
    effH,
    viewport.w,
    viewport.h
  );

  const handleEditPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editMode) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(id);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCx: clamped.cx,
      startCy: clamped.cy,
    };
    setDragging(true);
  };

  const handleEditPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editMode || !dragStateRef.current || dragStateRef.current.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const dx = e.clientX - dragStateRef.current.startClientX;
    const dy = e.clientY - dragStateRef.current.startClientY;
    const next = clampControlCenterPx(
      dragStateRef.current.startCx + dx,
      dragStateRef.current.startCy + dy,
      effW,
      effH,
      viewport.w,
      viewport.h
    );
    onDragMove(id, next.x, next.y);
  };

  const handleEditPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current || dragStateRef.current.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = null;
    setDragging(false);
  };

  return (
    <div
      data-touch-control-id={id}
      onPointerDown={editMode ? handleEditPointerDown : undefined}
      onPointerMove={editMode ? handleEditPointerMove : undefined}
      onPointerUp={editMode ? handleEditPointerEnd : undefined}
      onPointerCancel={editMode ? handleEditPointerEnd : undefined}
      onLostPointerCapture={editMode ? handleEditPointerEnd : undefined}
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
          className={`pointer-events-none absolute -inset-2 rounded-2xl border-2 border-dashed transition-colors ${
            dragging
              ? 'border-amber-300 bg-amber-400/12 shadow-[0_0_24px_rgba(251,191,36,0.45)]'
              : selected
              ? 'border-sky-300 bg-sky-400/12 shadow-[0_0_20px_rgba(56,189,248,0.4)]'
              : 'border-white/35 bg-white/5 hover:border-white/65'
          }`}
        />
      )}

      {children}

      {editMode && (selected || dragging) && (
        <div
          aria-hidden="true"
          style={{ transform: `translate(-50%, 0) scale(${1 / Math.max(0.65, combinedScale)})` }}
          className="pointer-events-none absolute -top-7 left-1/2 whitespace-nowrap rounded-full border border-sky-300/80 bg-slate-950/92 px-2 py-0.5 text-[10px] font-black text-sky-100 shadow-lg"
        >
          {meta.emoji} {meta.shortLabel} · {Math.round(slot.scale * 100)}%
        </div>
      )}
    </div>
  );
}

export function DungeonTouchControls({
  mode = 'dungeon',
  onDirectionChange,
  onActionChange,
  dormActions,
  bottomOffsetPx = 14,
  activeWeaponEmoji,
  canHeal = false,
  canSpell = false,
  hasMultipleWeapons = true,
  editMode = false,
  onCloseEdit,
  className = '',
}: DungeonTouchControlsProps) {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const lastDirsRef = useRef<TouchDirectionState>(ZERO_DIRS);
  const onDirectionChangeRef = useRef(onDirectionChange);
  onDirectionChangeRef.current = onDirectionChange;

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1024, h: 640 }
  );

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [activeDirs, setActiveDirs] = useState<TouchDirectionState>(ZERO_DIRS);

  const loadLayoutForViewport = useCallback(
    (vw: number, vh: number): TouchLayoutConfig<AnyTouchControlId> => {
      if (mode === 'dorm') {
        return loadDormTouchLayout(vw, vh, bottomOffsetPx) as TouchLayoutConfig<AnyTouchControlId>;
      }
      return loadDungeonTouchLayout(vw, vh, bottomOffsetPx) as TouchLayoutConfig<AnyTouchControlId>;
    },
    [mode, bottomOffsetPx]
  );

  const [savedLayout, setSavedLayout] = useState<TouchLayoutConfig<AnyTouchControlId>>(() =>
    loadLayoutForViewport(viewport.w, viewport.h)
  );
  const [draftLayout, setDraftLayout] = useState<TouchLayoutConfig<AnyTouchControlId>>(() =>
    loadLayoutForViewport(viewport.w, viewport.h)
  );
  const [selectedId, setSelectedId] = useState<AnyTouchControlId>('joystick');
  const [toolbarAtBottom, setToolbarAtBottom] = useState(false);
  const [editorNotice, setEditorNotice] = useState<string | null>(null);

  // Sync viewport size & recalculate default layout if uncustomized
  useEffect(() => {
    const handleResize = () => {
      const nextVp = { w: window.innerWidth, h: window.innerHeight };
      setViewport(nextVp);
      const reloaded = loadLayoutForViewport(nextVp.w, nextVp.h);
      setSavedLayout(reloaded);
      if (!editMode) {
        setDraftLayout(reloaded);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [editMode, loadLayoutForViewport]);

  // Listen for external layout changes (e.g. saved in another component/tab)
  useEffect(() => {
    const sync = () => {
      const fresh = loadLayoutForViewport(window.innerWidth, window.innerHeight);
      setSavedLayout(fresh);
      if (!editMode) {
        setDraftLayout(fresh);
      }
    };
    return subscribeTouchLayoutChanges(sync);
  }, [editMode, loadLayoutForViewport]);

  // Refresh draft snapshot whenever entering editMode
  useEffect(() => {
    if (editMode) {
      const fresh = loadLayoutForViewport(window.innerWidth, window.innerHeight);
      setSavedLayout(fresh);
      setDraftLayout({
        ...fresh,
        items: Object.fromEntries(
          Object.entries(fresh.items).map(([k, v]) => [k, { ...v }])
        ) as Record<AnyTouchControlId, TouchControlSlot>,
      });
      setSelectedId('joystick');
      setToolbarAtBottom(false);
      setEditorNotice(null);
    }
  }, [editMode, loadLayoutForViewport]);

  // ESC cancels edit mode cleanly
  useEffect(() => {
    if (!editMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseEdit?.(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [editMode, onCloseEdit]);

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

  useEffect(() => {
    if (editMode) {
      resetStick();
    }
  }, [editMode, resetStick]);

  useEffect(() => {
    const handleBlur = () => resetStick();
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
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
    if (editMode) return;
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
    if (editMode) return;
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateStickFromClientPoint(e.clientX, e.clientY);
  };

  const handleStickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editMode) return;
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    resetStick();
  };

  const handleDragMove = useCallback((id: AnyTouchControlId, nextX: number, nextY: number) => {
    setDraftLayout((prev) => {
      const cur = prev.items[id];
      if (!cur) return prev;
      return {
        ...prev,
        customized: true,
        items: {
          ...prev.items,
          [id]: {
            ...cur,
            x: Math.round(nextX * 10000) / 10000,
            y: Math.round(nextY * 10000) / 10000,
          },
        },
      };
    });
  }, []);

  const updateSelectedScale = useCallback((nextScale: number) => {
    const clamped =
      Math.round(clampNumber(nextScale, TOUCH_CONTROL_SCALE_MIN, TOUCH_CONTROL_SCALE_MAX) * 100) /
      100;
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
      setDraftLayout((prev) => {
        const cur = prev.items[selectedId];
        if (!cur) return prev;
        const comb = cur.scale * viewportScale;
        const next = clampControlCenterPx(
          (cur.x + dxPct) * viewport.w,
          (cur.y + dyPct) * viewport.h,
          meta.baseWidth * comb,
          meta.baseHeight * comb,
          viewport.w,
          viewport.h
        );
        return {
          ...prev,
          customized: true,
          items: {
            ...prev.items,
            [selectedId]: {
              ...cur,
              x: Math.round(next.x * 10000) / 10000,
              y: Math.round(next.y * 10000) / 10000,
            },
          },
        };
      });
    },
    [mode, selectedId, viewport.w, viewport.h, viewportScale]
  );

  const handleApplyPreset = (presetId: TouchLayoutPresetId) => {
    soundEngine.playClick();
    const next =
      mode === 'dorm'
        ? (createDormPresetLayout(
            presetId,
            viewport.w,
            viewport.h,
            bottomOffsetPx
          ) as TouchLayoutConfig<AnyTouchControlId>)
        : (createDungeonPresetLayout(
            presetId,
            viewport.w,
            viewport.h,
            bottomOffsetPx
          ) as TouchLayoutConfig<AnyTouchControlId>);
    setDraftLayout({ ...next, customized: true });
    const presetMeta = TOUCH_LAYOUT_PRESETS.find((p) => p.id === presetId);
    setEditorNotice(`已套用预设「${presetMeta?.label ?? presetId}」，可继续拖动微调后点保存`);
  };

  const handleResetSingle = () => {
    soundEngine.playClick();
    const defaults =
      mode === 'dorm'
        ? (createDormPresetLayout(
            'classic',
            viewport.w,
            viewport.h,
            bottomOffsetPx
          ) as TouchLayoutConfig<AnyTouchControlId>)
        : (createDungeonPresetLayout(
            'classic',
            viewport.w,
            viewport.h,
            bottomOffsetPx
          ) as TouchLayoutConfig<AnyTouchControlId>);
    const defSlot = defaults.items[selectedId];
    if (!defSlot) return;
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
    resetTouchLayoutStorage(mode);
    const defaults =
      mode === 'dorm'
        ? (createDormPresetLayout(
            'classic',
            viewport.w,
            viewport.h,
            bottomOffsetPx
          ) as TouchLayoutConfig<AnyTouchControlId>)
        : (createDungeonPresetLayout(
            'classic',
            viewport.w,
            viewport.h,
            bottomOffsetPx
          ) as TouchLayoutConfig<AnyTouchControlId>);
    setDraftLayout(defaults);
    setSavedLayout(defaults);
    setEditorNotice('已恢复全部摇杆与按键为默认布局');
  };

  const handleSaveLayout = () => {
    soundEngine.playClick();
    const toSave: TouchLayoutConfig<AnyTouchControlId> = {
      ...draftLayout,
      customized: true,
    };
    if (mode === 'dorm') {
      saveTouchLayout('dorm', toSave as TouchLayoutConfig<DormTouchControlId>);
    } else {
      saveTouchLayout('dungeon', toSave as TouchLayoutConfig<DungeonTouchControlId>);
    }
    setSavedLayout(toSave);
    onCloseEdit?.(true);
  };

  const handleCancelEdit = () => {
    soundEngine.playClick();
    setDraftLayout(savedLayout);
    onCloseEdit?.(false);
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
  const effectiveDormActions: DormQuickAction[] =
    dormActions && dormActions.length > 0
      ? dormActions
      : editMode
      ? [
          { id: 'preview-1', emoji: '🛏️', label: '快捷操作 1', onPress: () => {} },
          { id: 'preview-2', emoji: '🔧', label: '快捷操作 2', onPress: () => {} },
        ]
      : [];

  return (
    <div
      data-touch-controls-root="true"
      data-touch-edit-mode={editMode ? 'true' : 'false'}
      className={`game-no-select fixed inset-0 select-none ${
        editMode ? 'pointer-events-auto z-[92]' : 'pointer-events-none z-30'
      } ${className}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Blueprint Grid Overlay in Visual Edit Mode */}
      {editMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-slate-950/58 backdrop-blur-[1.5px]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(56,189,248,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.12) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        >
          {/* Subtle Center Alignment Crosshairs */}
          <div className="absolute top-0 bottom-0 left-1/2 w-px bg-sky-300/20" />
          <div className="absolute right-0 left-0 top-1/2 h-px bg-sky-300/20" />
        </div>
      )}

      {/* ========== 1. VIRTUAL 8-WAY TACTILE JOYSTICK ========== */}
      <DraggableControlWrapper
        id="joystick"
        meta={mode === 'dorm' ? DORM_CONTROL_META.joystick : DUNGEON_CONTROL_META.joystick}
        slot={joystickSlot}
        viewport={viewport}
        viewportScale={viewportScale}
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
          className={`relative flex touch-none items-center justify-center rounded-full border-2 backdrop-blur-[2px] transition-colors ${
            editMode
              ? 'pointer-events-none border-sky-300/75 bg-slate-950/60 shadow-[0_6px_22px_rgba(0,0,0,0.55)]'
              : stickActive
              ? 'border-sky-300/75 bg-slate-950/50 shadow-[0_0_24px_rgba(56,189,248,0.3)]'
              : 'border-slate-300/35 bg-slate-950/32 shadow-[0_6px_20px_rgba(0,0,0,0.45)]'
          }`}
        >
          {/* Inner Deadzone Guide Ring */}
          <div className="pointer-events-none absolute h-12 w-12 rounded-full border border-dashed border-white/15" />

          {/* 4-Way Direction Indicators */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1.5 text-[10px] font-black transition-all ${
              activeDirs.up ? 'scale-125 text-sky-300' : 'text-white/30'
            }`}
          >
            ▲
          </span>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-1.5 text-[10px] font-black transition-all ${
              activeDirs.down ? 'scale-125 text-sky-300' : 'text-white/30'
            }`}
          >
            ▼
          </span>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-2 text-[10px] font-black transition-all ${
              activeDirs.left ? 'scale-125 text-sky-300' : 'text-white/30'
            }`}
          >
            ◀
          </span>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute right-2 text-[10px] font-black transition-all ${
              activeDirs.right ? 'scale-125 text-sky-300' : 'text-white/30'
            }`}
          >
            ▶
          </span>

          {/* Draggable Glowing Thumbstick Knob */}
          <div
            aria-hidden="true"
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
            className={`pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border-2 transition-[background-color,border-color,box-shadow] duration-75 ${
              stickActive
                ? 'border-sky-200 bg-gradient-to-br from-sky-400/80 via-cyan-500/75 to-indigo-600/85 shadow-[0_0_20px_rgba(56,189,248,0.65)]'
                : 'border-white/45 bg-gradient-to-br from-slate-200/35 via-slate-400/30 to-slate-700/50 shadow-[0_4px_12px_rgba(0,0,0,0.45)]'
            }`}
          >
            <div
              className={`h-4 w-4 rounded-full ${
                stickActive ? 'bg-white/90' : 'bg-white/40'
              }`}
            />
          </div>
        </div>
      </DraggableControlWrapper>

      {/* ========== 2. DUNGEON COMBAT INDIVIDUAL BUTTONS ========== */}
      {mode === 'dungeon' && (
        <>
          {/* Switch Weapon Pill */}
          <DraggableControlWrapper
            id="switchWeapon"
            meta={DUNGEON_CONTROL_META.switchWeapon}
            slot={activeLayout.items.switchWeapon ?? { x: 0.76, y: 0.6, scale: 1 }}
            viewport={viewport}
            viewportScale={viewportScale}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'switchWeapon'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="switchWeapon"
              onActionChange={onActionChange}
              disabledInteraction={editMode}
              ariaLabel="切换武器"
              className={`inline-flex whitespace-nowrap items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-black backdrop-blur-[2px] ${
                hasMultipleWeapons
                  ? 'border-sky-300/60 bg-slate-950/60 text-sky-100 shadow-[0_2px_10px_rgba(0,0,0,0.4)]'
                  : 'border-slate-600/50 bg-slate-950/40 text-slate-400'
              }`}
              activeClassName="scale-95 border-sky-200 bg-sky-500/55 text-white"
            >
              {() => (
                <>
                  <span>🔄</span>
                  <span>切武{activeWeaponEmoji ? ` ${activeWeaponEmoji}` : ''}</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Heal Pill */}
          <DraggableControlWrapper
            id="heal"
            meta={DUNGEON_CONTROL_META.heal}
            slot={activeLayout.items.heal ?? { x: 0.84, y: 0.6, scale: 1 }}
            viewport={viewport}
            viewportScale={viewportScale}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'heal'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="heal"
              onActionChange={onActionChange}
              disabledInteraction={editMode}
              ariaLabel="灵魂回血"
              className={`inline-flex whitespace-nowrap items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-black backdrop-blur-[2px] ${
                canHeal
                  ? 'border-emerald-300/80 bg-emerald-950/65 text-emerald-100 shadow-[0_0_12px_rgba(52,211,153,0.4)]'
                  : 'border-slate-600/55 bg-slate-950/45 text-slate-300'
              }`}
              activeClassName="scale-95 border-emerald-200 bg-emerald-500/65 text-white"
            >
              {() => (
                <>
                  <span>🧪</span>
                  <span>回血</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Soul Spell Pill */}
          <DraggableControlWrapper
            id="spell"
            meta={DUNGEON_CONTROL_META.spell}
            slot={activeLayout.items.spell ?? { x: 0.92, y: 0.6, scale: 1 }}
            viewport={viewport}
            viewportScale={viewportScale}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'spell'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="spell"
              onActionChange={onActionChange}
              disabledInteraction={editMode}
              ariaLabel="灵魂冲击波"
              className={`inline-flex whitespace-nowrap items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-black backdrop-blur-[2px] ${
                canSpell
                  ? 'border-violet-300/80 bg-violet-950/65 text-violet-100 shadow-[0_0_12px_rgba(167,139,250,0.4)]'
                  : 'border-slate-600/55 bg-slate-950/45 text-slate-300'
              }`}
              activeClassName="scale-95 border-violet-200 bg-violet-500/65 text-white"
            >
              {() => (
                <>
                  <span>✨</span>
                  <span>魂波</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Dash Button */}
          <DraggableControlWrapper
            id="dash"
            meta={DUNGEON_CONTROL_META.dash}
            slot={activeLayout.items.dash ?? { x: 0.84, y: 0.72, scale: 1 }}
            viewport={viewport}
            viewportScale={viewportScale}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'dash'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="dash"
              onActionChange={onActionChange}
              disabledInteraction={editMode}
              ariaLabel="暗影冲刺"
              className="flex h-[54px] w-[54px] flex-col items-center justify-center rounded-full border-2 border-fuchsia-300/65 bg-fuchsia-950/50 text-fuchsia-100 shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-[2px]"
              activeClassName="scale-92 border-fuchsia-200 bg-fuchsia-500/65 text-white shadow-[0_0_20px_rgba(232,121,249,0.65)]"
            >
              {() => (
                <>
                  <span className="text-base leading-none">💨</span>
                  <span className="mt-0.5 text-[9px] font-black leading-none">冲刺</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Interact Button */}
          <DraggableControlWrapper
            id="interact"
            meta={DUNGEON_CONTROL_META.interact}
            slot={activeLayout.items.interact ?? { x: 0.92, y: 0.7, scale: 1 }}
            viewport={viewport}
            viewportScale={viewportScale}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'interact'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="interact"
              onActionChange={onActionChange}
              disabledInteraction={editMode}
              ariaLabel="互动交互"
              className="flex h-[50px] w-[50px] flex-col items-center justify-center rounded-full border-2 border-amber-300/65 bg-amber-950/50 text-amber-100 shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-[2px]"
              activeClassName="scale-92 border-amber-200 bg-amber-500/65 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.65)]"
            >
              {() => (
                <>
                  <span className="text-sm leading-none">✋</span>
                  <span className="mt-0.5 text-[9px] font-black leading-none">互动</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Jump Button */}
          <DraggableControlWrapper
            id="jump"
            meta={DUNGEON_CONTROL_META.jump}
            slot={activeLayout.items.jump ?? { x: 0.82, y: 0.87, scale: 1 }}
            viewport={viewport}
            viewportScale={viewportScale}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'jump'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="jump"
              onActionChange={onActionChange}
              disabledInteraction={editMode}
              ariaLabel="跳跃或二段跳"
              className="flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full border-2 border-sky-300/75 bg-sky-950/55 text-sky-100 shadow-[0_4px_16px_rgba(0,0,0,0.5)] backdrop-blur-[2px]"
              activeClassName="scale-92 border-sky-200 bg-sky-500/70 text-white shadow-[0_0_22px_rgba(56,189,248,0.7)]"
            >
              {() => (
                <>
                  <span className="text-lg leading-none">⬆️</span>
                  <span className="mt-0.5 text-[10px] font-black leading-none">跳</span>
                </>
              )}
            </HoldActionButton>
          </DraggableControlWrapper>

          {/* Large Primary Attack Button */}
          <DraggableControlWrapper
            id="attack"
            meta={DUNGEON_CONTROL_META.attack}
            slot={activeLayout.items.attack ?? { x: 0.915, y: 0.86, scale: 1 }}
            viewport={viewport}
            viewportScale={viewportScale}
            opacity={activeLayout.opacity}
            editMode={editMode}
            selected={selectedMeta.id === 'attack'}
            onSelect={setSelectedId}
            onDragMove={handleDragMove}
          >
            <HoldActionButton
              action="attack"
              onActionChange={onActionChange}
              disabledInteraction={editMode}
              ariaLabel="武器攻击（支持长按蓄力与连射）"
              className="relative flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full border-2 border-rose-300/85 bg-gradient-to-br from-rose-600/65 via-orange-600/60 to-amber-500/60 text-white shadow-[0_6px_22px_rgba(244,63,94,0.42)] backdrop-blur-[2px]"
              activeClassName="scale-95 border-amber-200 bg-gradient-to-br from-rose-500/90 via-orange-500/85 to-amber-400/85 shadow-[0_0_28px_rgba(251,146,60,0.85)]"
            >
              {(pressed) => (
                <>
                  {pressed && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-1.5 animate-ping rounded-full border-2 border-amber-300/65"
                    />
                  )}
                  <span className="relative z-10 text-2xl leading-none">⚔️</span>
                  <span className="relative z-10 mt-0.5 text-[11px] font-black leading-none tracking-wide">
                    攻击
                  </span>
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
          slot={activeLayout.items.dormActions ?? { x: 0.88, y: 0.76, scale: 1 }}
          viewport={viewport}
          viewportScale={viewportScale}
          opacity={activeLayout.opacity}
          editMode={editMode}
          selected={selectedMeta.id === 'dormActions'}
          onSelect={setSelectedId}
          onDragMove={handleDragMove}
        >
          <div className="flex flex-col items-end gap-2">
            {effectiveDormActions.map((act) => (
              <button
                key={act.id}
                type="button"
                disabled={act.disabled}
                onPointerDown={(e) => {
                  if (editMode || act.disabled) return;
                  e.preventDefault();
                  e.stopPropagation();
                  act.onPress();
                }}
                onContextMenu={(e) => e.preventDefault()}
                style={{ touchAction: 'none' }}
                className={`inline-flex whitespace-nowrap touch-none items-center gap-1.5 rounded-full border-2 px-3.5 py-2 text-xs font-black shadow-[0_4px_16px_rgba(0,0,0,0.5)] backdrop-blur-[2px] transition active:scale-95 disabled:opacity-45 ${
                  editMode ? 'pointer-events-none' : ''
                } ${
                  act.accentClass ??
                  'border-amber-300/80 bg-slate-950/70 text-amber-100'
                }`}
              >
                <span className="text-sm leading-none">{act.emoji}</span>
                <span>{act.label}</span>
              </button>
            ))}
          </div>
        </DraggableControlWrapper>
      )}

      {/* ========== 4. FLOATING VISUAL LAYOUT EDITOR INSPECTOR PANEL ========== */}
      {editMode && (
        <div
          data-touch-layout-editor="true"
          onPointerDown={(e) => e.stopPropagation()}
          className={`pointer-events-auto fixed left-1/2 z-[96] w-[min(600px,calc(100vw-16px))] -translate-x-1/2 rounded-2xl border border-sky-400/65 bg-slate-950/94 p-3 text-slate-100 shadow-[0_14px_45px_rgba(0,0,0,0.85)] backdrop-blur-md ${
            toolbarAtBottom ? 'bottom-3' : 'top-3'
          }`}
        >
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-400/50 bg-sky-500/20 text-sky-300">
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </div>
              <div>
                <div className="text-xs font-black tracking-wide text-white sm:text-sm">
                  自定义摇杆与触控按键布局
                </div>
                <div className="text-[10px] text-slate-400">
                  直接拖动画面中任意摇杆/按键调整位置 · 选中后调节缩放大小与透明度
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setToolbarAtBottom((v) => !v)}
                title="切换工具栏停靠在顶部或底部，避免遮挡目标区域"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2 py-1 text-[10px] font-bold text-slate-200 hover:border-sky-400/70 hover:text-white"
              >
                <Move className="h-3 w-3 text-sky-300" />
                {toolbarAtBottom ? '移至顶部' : '移至底部'}
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                aria-label="取消并退出布局编辑"
                className="rounded-lg border border-slate-700 bg-slate-900/90 p-1 text-slate-400 hover:border-rose-400/70 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Control Selection Strip */}
          <div className="mt-2 flex flex-wrap items-center gap-1">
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
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black transition ${
                    active
                      ? 'border-sky-300 bg-sky-500/30 text-white shadow-[0_0_12px_rgba(56,189,248,0.35)]'
                      : 'border-slate-700/80 bg-slate-900/75 text-slate-300 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  <span>{meta.emoji}</span>
                  <span>{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Sliders + Fine Position Nudge */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {/* Selected Control Scale */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 px-2.5 py-2">
              <div className="flex items-center justify-between text-[11px] font-black">
                <span className="text-sky-200">
                  {selectedMeta.emoji} {selectedMeta.label}大小
                </span>
                <span className="font-mono text-amber-300">
                  {Math.round(selectedSlot.scale * 100)}%
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateSelectedScale(selectedSlot.scale - 0.05)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[11px] font-black text-slate-200 hover:border-sky-400 hover:text-white"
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
                  className="h-1.5 flex-1 cursor-pointer accent-sky-400"
                />
                <button
                  type="button"
                  onClick={() => updateSelectedScale(selectedSlot.scale + 0.05)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[11px] font-black text-slate-200 hover:border-sky-400 hover:text-white"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={handleResetSingle}
                  title="仅重置当前选中按键的位置与大小"
                  className="rounded-md border border-slate-700 bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 hover:border-amber-400/70 hover:text-amber-200"
                >
                  复原
                </button>
              </div>
            </div>

            {/* Opacity + Micro Nudge */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 px-2.5 py-2">
              <div className="flex items-center justify-between text-[11px] font-black">
                <span className="text-slate-200">👁️ 按键整体透明度</span>
                <span className="font-mono text-sky-300">
                  {Math.round(draftLayout.opacity * 100)}%
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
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
                  className="h-1.5 flex-1 cursor-pointer accent-emerald-400"
                />
                {/* Fine 1% D-pad nudge */}
                <div className="flex items-center gap-0.5" title="微调当前按键位置">
                  <button
                    type="button"
                    aria-label="微调左移"
                    onClick={() => nudgeSelectedPos(-0.01, 0)}
                    className="rounded border border-slate-700 bg-slate-800 p-0.5 text-slate-300 hover:border-sky-400 hover:text-white"
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="微调上移"
                    onClick={() => nudgeSelectedPos(0, -0.01)}
                    className="rounded border border-slate-700 bg-slate-800 p-0.5 text-slate-300 hover:border-sky-400 hover:text-white"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="微调下移"
                    onClick={() => nudgeSelectedPos(0, 0.01)}
                    className="rounded border border-slate-700 bg-slate-800 p-0.5 text-slate-300 hover:border-sky-400 hover:text-white"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="微调右移"
                    onClick={() => nudgeSelectedPos(0.01, 0)}
                    className="rounded border border-slate-700 bg-slate-800 p-0.5 text-slate-300 hover:border-sky-400 hover:text-white"
                  >
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Preset Bar + Save/Reset Footer */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-bold text-slate-400">快捷预设:</span>
              {TOUCH_LAYOUT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.desc}
                  onClick={() => handleApplyPreset(preset.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700/90 bg-slate-900/85 px-2 py-1 text-[10px] font-black text-slate-200 hover:border-amber-400/70 hover:text-amber-100"
                >
                  <span>{preset.emoji}</span>
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-black text-slate-300 hover:border-rose-400/70 hover:text-rose-200"
              >
                <RotateCcw className="h-3 w-3" />
                全部重置
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-black text-slate-300 hover:border-slate-500 hover:text-white"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveLayout}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/80 bg-emerald-600/90 px-3 py-1 text-[11px] font-black text-white shadow-[0_0_16px_rgba(16,185,129,0.45)] hover:bg-emerald-500"
              >
                <Check className="h-3.5 w-3.5" />
                保存布局
              </button>
            </div>
          </div>

          {editorNotice && (
            <div className="mt-1.5 rounded-lg border border-sky-500/35 bg-sky-950/50 px-2.5 py-1 text-[10px] font-bold text-sky-200">
              ✨ {editorNotice}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
