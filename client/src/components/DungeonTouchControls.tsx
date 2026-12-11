import React, { useCallback, useEffect, useRef, useState } from 'react';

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
  /** Quick tap actions rendered in bottom-right when mode === 'dorm' */
  dormActions?: DormQuickAction[];
  /** Optional extra bottom offset (px) so controls sit cleanly above bottom docks */
  bottomOffsetPx?: number;
  /** Optional visual indicators for dungeon mode */
  activeWeaponEmoji?: string;
  canHeal?: boolean;
  canSpell?: boolean;
  hasMultipleWeapons?: boolean;
  /** Optional extra className for the root fixed container */
  className?: string;
}

const ZERO_DIRS: TouchDirectionState = {
  left: false,
  right: false,
  up: false,
  down: false,
};

const STICK_SIZE = 120;
const STICK_DEADZONE = 16;
const STICK_MAX_RADIUS = 40;
// sin(22.5deg) ≈ 0.3827 -> exact 8-way cardinal + diagonal sectors
const OCTANT_THRESHOLD = 0.3827;

interface HoldActionButtonProps {
  action: DungeonTouchAction;
  onActionChange?: (action: DungeonTouchAction, pressed: boolean) => void;
  className: string;
  activeClassName: string;
  ariaLabel: string;
  children: (pressed: boolean) => React.ReactNode;
}

function HoldActionButton({
  action,
  onActionChange,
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
        pressed ? activeClassName : ''
      }`}
    >
      {children(pressed)}
    </button>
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
  className = '',
}: DungeonTouchControlsProps) {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const lastDirsRef = useRef<TouchDirectionState>(ZERO_DIRS);
  const onDirectionChangeRef = useRef(onDirectionChange);
  onDirectionChangeRef.current = onDirectionChange;

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [activeDirs, setActiveDirs] = useState<TouchDirectionState>(ZERO_DIRS);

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

      const clamped = Math.min(dist, STICK_MAX_RADIUS);
      const nx = dx / dist;
      const ny = dy / dist;
      setKnobOffset({ x: nx * clamped, y: ny * clamped });

      if (dist < STICK_DEADZONE) {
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
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateStickFromClientPoint(e.clientX, e.clientY);
  };

  const handleStickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    resetStick();
  };

  const [compactLandscape, setCompactLandscape] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight <= 460 : false
  );

  useEffect(() => {
    const syncCompact = () => setCompactLandscape(window.innerHeight <= 460);
    window.addEventListener('resize', syncCompact);
    return () => window.removeEventListener('resize', syncCompact);
  }, []);

  const stickSize = compactLandscape ? 98 : STICK_SIZE;
  const effectiveBottomOffset = compactLandscape ? Math.min(bottomOffsetPx, 10) : bottomOffsetPx;
  const bottomStyle = `calc(env(safe-area-inset-bottom, 0px) + ${effectiveBottomOffset}px)`;
  const leftStyle = 'calc(env(safe-area-inset-left, 0px) + 12px)';
  const rightStyle = 'calc(env(safe-area-inset-right, 0px) + 12px)';

  return (
    <div
      className={`game-no-select pointer-events-none fixed inset-0 z-30 select-none ${className}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left Virtual 8-Way Tactile Thumb Joystick */}
      <div
        className="pointer-events-auto absolute [@media(max-height:480px)]:origin-bottom-left [@media(max-height:480px)]:scale-[0.82]"
        style={{
          left: leftStyle,
          bottom: bottomStyle,
        }}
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
            width: stickSize,
            height: stickSize,
            touchAction: 'none',
          }}
          className={`relative flex touch-none items-center justify-center rounded-full border-2 backdrop-blur-[2px] transition-colors ${
            stickActive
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
      </div>

      {/* Right Ergonomic Cluster: Dungeon Combat Mode */}
      {mode === 'dungeon' && (
        <div
          className="pointer-events-auto absolute flex flex-col items-end gap-2 [@media(max-height:480px)]:origin-bottom-right [@media(max-height:480px)]:scale-[0.82] [@media(max-height:480px)]:gap-1"
          style={{
            right: rightStyle,
            bottom: bottomStyle,
          }}
        >
          {/* Compact Secondary Pills tucked neatly above action cluster */}
          <div className="flex items-center gap-1.5">
            <HoldActionButton
              action="switchWeapon"
              onActionChange={onActionChange}
              ariaLabel="切换武器"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-black backdrop-blur-[2px] ${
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

            <HoldActionButton
              action="heal"
              onActionChange={onActionChange}
              ariaLabel="灵魂回血"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-black backdrop-blur-[2px] ${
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

            <HoldActionButton
              action="spell"
              onActionChange={onActionChange}
              ariaLabel="灵魂冲击波"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-black backdrop-blur-[2px] ${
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
          </div>

          {/* Primary 4-Button Arc Cluster (Dead Cells / Hollow Knight Mobile ergonomics) */}
          <div className="relative h-[142px] w-[166px]">
            {/* Dash (Top-Left of Arc) */}
            <div className="absolute top-[10px] left-[22px]">
              <HoldActionButton
                action="dash"
                onActionChange={onActionChange}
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
            </div>

            {/* Interact (Top-Right of Arc) */}
            <div className="absolute top-0 right-[6px]">
              <HoldActionButton
                action="interact"
                onActionChange={onActionChange}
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
            </div>

            {/* Jump (Bottom-Left of Arc — thumb rolls naturally Jump -> Attack) */}
            <div className="absolute bottom-[4px] left-0">
              <HoldActionButton
                action="jump"
                onActionChange={onActionChange}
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
            </div>

            {/* Large Primary Attack (Bottom-Right Anchor — supports tap & press-and-hold charge/channel!) */}
            <div className="absolute right-0 bottom-0">
              <HoldActionButton
                action="attack"
                onActionChange={onActionChange}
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
            </div>
          </div>
        </div>
      )}

      {/* Right Quick-Action Cluster: Dormitory Mode */}
      {mode === 'dorm' && dormActions && dormActions.length > 0 && (
        <div
          className="pointer-events-auto absolute flex flex-col items-end gap-2 [@media(max-height:480px)]:origin-bottom-right [@media(max-height:480px)]:scale-[0.86] [@media(max-height:480px)]:gap-1.5"
          style={{
            right: rightStyle,
            bottom: bottomStyle,
          }}
        >
          {dormActions.map((act) => (
            <button
              key={act.id}
              type="button"
              disabled={act.disabled}
              onPointerDown={(e) => {
                if (act.disabled) return;
                e.preventDefault();
                e.stopPropagation();
                act.onPress();
              }}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none' }}
              className={`inline-flex touch-none items-center gap-1.5 rounded-full border-2 px-3.5 py-2 text-xs font-black shadow-[0_4px_16px_rgba(0,0,0,0.5)] backdrop-blur-[2px] transition active:scale-95 disabled:opacity-45 ${
                act.accentClass ??
                'border-amber-300/80 bg-slate-950/70 text-amber-100'
              }`}
            >
              <span className="text-sm leading-none">{act.emoji}</span>
              <span>{act.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
