export type TouchLayoutMode = 'dungeon' | 'dorm';

export type DungeonTouchControlId =
  | 'joystick'
  | 'attack'
  | 'jump'
  | 'dash'
  | 'interact'
  | 'switchWeapon'
  | 'heal'
  | 'spell';

export type DormTouchControlId = 'joystick' | 'dormActions';

export type AnyTouchControlId = DungeonTouchControlId | DormTouchControlId;

export type TouchLayoutPresetId = 'classic' | 'tabletLarge' | 'leftHanded' | 'compactPro';

export interface TouchControlSlot {
  /** Normalized center X (0..1 of viewport width) */
  x: number;
  /** Normalized center Y (0..1 of viewport height) */
  y: number;
  /** Uniform scale multiplier (0.65..1.85) */
  scale: number;
  /** Nearest horizontal screen edge anchor so cross-viewport resizing never squishes button gaps */
  anchorX?: 'left' | 'right';
  /** Nearest vertical screen edge anchor */
  anchorY?: 'top' | 'bottom';
  /** Distance from anchorX edge in base logical pixels (scaled by viewportMetricScale) */
  offsetX?: number;
  /** Distance from anchorY edge in base logical pixels (scaled by viewportMetricScale) */
  offsetY?: number;
}

export interface TouchLayoutConfig<TId extends string = string> {
  version: 1;
  /** Global opacity of virtual controls (0.35..1.0) */
  opacity: number;
  /** Whether the user has explicitly saved a custom layout */
  customized: boolean;
  items: Record<TId, TouchControlSlot>;
}

export interface StoredTouchLayouts {
  version: 1;
  dungeon?: TouchLayoutConfig<DungeonTouchControlId>;
  dorm?: TouchLayoutConfig<DormTouchControlId>;
}

export interface TouchControlMeta {
  id: AnyTouchControlId;
  label: string;
  shortLabel: string;
  emoji: string;
  baseWidth: number;
  baseHeight: number;
  accentHex: string;
}

export const TOUCH_CONTROL_SCALE_MIN = 0.65;
export const TOUCH_CONTROL_SCALE_MAX = 1.85;
export const TOUCH_CONTROL_OPACITY_MIN = 0.35;
export const TOUCH_CONTROL_OPACITY_MAX = 1.0;
export const TOUCH_TARGET_MIN_PX = 44;

export interface TouchSafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const ZERO_SAFE_AREA_INSETS: TouchSafeAreaInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

export function normalizeSafeAreaInsets(
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchSafeAreaInsets {
  if (!safeArea) return ZERO_SAFE_AREA_INSETS;
  return {
    top: clampNumber(typeof safeArea.top === 'number' ? safeArea.top : 0, 0, 120),
    right: clampNumber(typeof safeArea.right === 'number' ? safeArea.right : 0, 0, 120),
    bottom: clampNumber(typeof safeArea.bottom === 'number' ? safeArea.bottom : 0, 0, 120),
    left: clampNumber(typeof safeArea.left === 'number' ? safeArea.left : 0, 0, 120),
  };
}

/**
 * Measures CSS env(safe-area-inset-*) values in logical pixels on browser viewports.
 * Safe to call in SSR / Node environments (returns zero insets).
 */
export function readCssSafeAreaInsets(): TouchSafeAreaInsets {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) {
    return ZERO_SAFE_AREA_INSETS;
  }
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.position = 'fixed';
  probe.style.top = '0';
  probe.style.left = '0';
  probe.style.width = '0';
  probe.style.height = '0';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
  probe.style.paddingRight = 'env(safe-area-inset-right, 0px)';
  probe.style.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
  probe.style.paddingLeft = 'env(safe-area-inset-left, 0px)';
  document.body.appendChild(probe);
  try {
    const cs = window.getComputedStyle(probe);
    const parsePx = (v: string) => {
      const n = Number.parseFloat(v);
      return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    };
    return normalizeSafeAreaInsets({
      top: parsePx(cs.paddingTop),
      right: parsePx(cs.paddingRight),
      bottom: parsePx(cs.paddingBottom),
      left: parsePx(cs.paddingLeft),
    });
  } catch {
    return ZERO_SAFE_AREA_INSETS;
  } finally {
    probe.remove();
  }
}

export const DUNGEON_CONTROL_META: Record<DungeonTouchControlId, TouchControlMeta> = {
  joystick: {
    id: 'joystick',
    label: '虚拟摇杆',
    shortLabel: '摇杆',
    emoji: '◈',
    baseWidth: 120,
    baseHeight: 120,
    accentHex: '#38bdf8',
  },
  attack: {
    id: 'attack',
    label: '攻击键',
    shortLabel: '攻击',
    emoji: '✦',
    baseWidth: 76,
    baseHeight: 76,
    accentHex: '#fb7185',
  },
  jump: {
    id: 'jump',
    label: '跳跃键',
    shortLabel: '跳跃',
    emoji: '▲',
    baseWidth: 62,
    baseHeight: 62,
    accentHex: '#38bdf8',
  },
  dash: {
    id: 'dash',
    label: '冲刺键',
    shortLabel: '冲刺',
    emoji: '»',
    baseWidth: 56,
    baseHeight: 56,
    accentHex: '#e879f9',
  },
  interact: {
    id: 'interact',
    label: '互动键',
    shortLabel: '互动',
    emoji: '◆',
    baseWidth: 54,
    baseHeight: 54,
    accentHex: '#fbbf24',
  },
  switchWeapon: {
    id: 'switchWeapon',
    label: '切换武器',
    shortLabel: '切武',
    emoji: '⇄',
    baseWidth: 84,
    baseHeight: 44,
    accentHex: '#7dd3fc',
  },
  heal: {
    id: 'heal',
    label: '灵魂回血',
    shortLabel: '回血',
    emoji: '+',
    baseWidth: 60,
    baseHeight: 44,
    accentHex: '#34d399',
  },
  spell: {
    id: 'spell',
    label: '灵魂冲击波',
    shortLabel: '魂波',
    emoji: '★',
    baseWidth: 60,
    baseHeight: 44,
    accentHex: '#a78bfa',
  },
};

export const DORM_CONTROL_META: Record<DormTouchControlId, TouchControlMeta> = {
  joystick: {
    id: 'joystick',
    label: '虚拟摇杆',
    shortLabel: '摇杆',
    emoji: '◈',
    baseWidth: 120,
    baseHeight: 120,
    accentHex: '#38bdf8',
  },
  dormActions: {
    id: 'dormActions',
    label: '宿舍快捷键组',
    shortLabel: '快捷操作',
    emoji: '◇',
    baseWidth: 128,
    baseHeight: 112,
    accentHex: '#fbbf24',
  },
};

export const DUNGEON_CONTROL_ORDER: DungeonTouchControlId[] = [
  'joystick',
  'attack',
  'jump',
  'dash',
  'interact',
  'switchWeapon',
  'heal',
  'spell',
];

export const DORM_CONTROL_ORDER: DormTouchControlId[] = ['joystick', 'dormActions'];

export const TOUCH_LAYOUT_PRESETS: Array<{
  id: TouchLayoutPresetId;
  label: string;
  desc: string;
  emoji: string;
}> = [
  { id: 'classic', label: '经典默认', desc: '左摇杆 · 右弧形连招键', emoji: '◆' },
  { id: 'tabletLarge', label: '平板大键', desc: '放大1.24×并略微内收，平板更顺手', emoji: '◈' },
  { id: 'leftHanded', label: '左手镜像', desc: '右摇杆 · 左攻击跳跃，左手习惯专属', emoji: '⇄' },
  { id: 'compactPro', label: '精巧视野', desc: '紧凑0.88×半透明，保留最大画面视野', emoji: '◇' },
];

const STORAGE_KEY = 'dongdong_touch_controls_layout_v1';
const LAYOUT_CHANGE_EVENT = 'dongdong-touch-layout-changed';

let memoryOverrideLayouts: StoredTouchLayouts | null = null;
let touchLayoutCacheInvalidationBound = false;

function cloneTouchLayoutConfig<TId extends string>(
  layout: TouchLayoutConfig<TId>
): TouchLayoutConfig<TId> {
  const clonedItems = {} as Record<TId, TouchControlSlot>;
  if (isPlainObject(layout.items)) {
    for (const [k, v] of Object.entries(layout.items) as Array<[TId, TouchControlSlot]>) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (isPlainObject(v)) {
        clonedItems[k] = { ...v };
      }
    }
  }
  return {
    version: 1,
    opacity: layout.opacity,
    customized: layout.customized,
    items: clonedItems,
  };
}

function cloneStoredTouchLayouts(stored: StoredTouchLayouts): StoredTouchLayouts {
  return {
    version: 1,
    dungeon: stored.dungeon ? cloneTouchLayoutConfig(stored.dungeon) : undefined,
    dorm: stored.dorm ? cloneTouchLayoutConfig(stored.dorm) : undefined,
  };
}

const handleTouchLayoutStorageInvalidation = (ev: StorageEvent) => {
  try {
    if (ev.storageArea && ev.storageArea !== window.localStorage) {
      return;
    }
  } catch {
    return;
  }
  if (!ev.key || ev.key === STORAGE_KEY) {
    invalidateTouchLayoutMemoryFallback();
  }
};

const handleTouchLayoutSlotInvalidation = () => {
  invalidateTouchLayoutMemoryFallback();
};

function detachTouchLayoutCacheInvalidationListeners(): void {
  if (!touchLayoutCacheInvalidationBound) return;
  touchLayoutCacheInvalidationBound = false;
  if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
    window.removeEventListener('storage', handleTouchLayoutStorageInvalidation);
    window.removeEventListener('furrytown:save-slot-changed', handleTouchLayoutSlotInvalidation);
  }
}

export function invalidateTouchLayoutMemoryFallback(): void {
  memoryOverrideLayouts = null;
  detachTouchLayoutCacheInvalidationListeners();
}

function ensureTouchLayoutCacheInvalidationListeners(): void {
  if (
    touchLayoutCacheInvalidationBound ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return;
  }
  touchLayoutCacheInvalidationBound = true;
  window.addEventListener('storage', handleTouchLayoutStorageInvalidation);
  window.addEventListener('furrytown:save-slot-changed', handleTouchLayoutSlotInvalidation);
}

export function clampNumber(value: number, min: number, max: number): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) ? max : safeMin;
  const lo = Math.min(safeMin, safeMax);
  const hi = Math.max(safeMin, safeMax);
  if (!Number.isFinite(value)) return lo;
  return Math.max(lo, Math.min(hi, value));
}

function sanitizeViewportDim(v: number, fallback: number): number {
  return Number.isFinite(v) && v > 0 ? Math.min(16384, v) : fallback;
}

export function getViewportMetricScale(vw: number, vh: number): number {
  if (vh <= 360) return 0.78;
  if (vh <= 460) return 0.84;
  if (vw <= 420) return 0.9;
  return 1;
}

/**
 * Computes the rendered scale for a touch control while strictly guaranteeing that
 * both rendered width and height meet >= TOUCH_TARGET_MIN_PX (44px) for touch ergonomics.
 */
export function resolveAccessibleControlScale(
  meta: TouchControlMeta,
  slotScale: number,
  viewportScale: number
): number {
  const cleanScale = clampNumber(slotScale, TOUCH_CONTROL_SCALE_MIN, TOUCH_CONTROL_SCALE_MAX);
  const safeViewportScale =
    Number.isFinite(viewportScale) && viewportScale > 0 ? viewportScale : 1;
  const rawCombined = cleanScale * safeViewportScale;
  const rawMinDim = Math.min(meta.baseWidth, meta.baseHeight);
  const minDimension = Number.isFinite(rawMinDim) ? Math.max(1, rawMinDim) : 1;
  const minAccessibleScale = TOUCH_TARGET_MIN_PX / minDimension;
  return Math.max(rawCombined, minAccessibleScale);
}

export function getEffectiveControlSizePx(
  meta: TouchControlMeta,
  slotScale: number,
  vw: number,
  vh: number
): { width: number; height: number; scale: number } {
  const safeW = Math.max(320, sanitizeViewportDim(vw, 1024));
  const safeH = Math.max(320, sanitizeViewportDim(vh, 640));
  const vScale = getViewportMetricScale(safeW, safeH);
  const scale = resolveAccessibleControlScale(meta, slotScale, vScale);
  return {
    width: meta.baseWidth * scale,
    height: meta.baseHeight * scale,
    scale,
  };
}

export function clampControlCenterPx(
  cx: number,
  cy: number,
  widthPx: number,
  heightPx: number,
  vw: number,
  vh: number,
  safeArea?: Partial<TouchSafeAreaInsets>
): { cx: number; cy: number; x: number; y: number } {
  const safeW = Number.isFinite(vw) ? Math.max(0, vw) : 1024;
  const safeH = Number.isFinite(vh) ? Math.max(0, vh) : 640;
  const insets = normalizeSafeAreaInsets(safeArea);
  const halfW = Number.isFinite(widthPx) && widthPx > 0 ? widthPx * 0.5 : 0;
  const halfH = Number.isFinite(heightPx) && heightPx > 0 ? heightPx * 0.5 : 0;
  let padLeft = Math.max(10, Math.min(safeW * 0.45, halfW + 10 + insets.left));
  let padRight = Math.max(10, Math.min(safeW * 0.45, halfW + 10 + insets.right));
  const maxTotalPadX = Math.max(20, safeW - 24);
  if (padLeft + padRight > maxTotalPadX) {
    const ratio = maxTotalPadX / (padLeft + padRight);
    padLeft *= ratio;
    padRight *= ratio;
  }

  let padTop = Math.max(10, Math.min(safeH * 0.45, halfH + 8 + insets.top));
  let padBottom = Math.max(10, Math.min(safeH * 0.45, halfH + 8 + insets.bottom));
  const maxTotalPadY = Math.max(20, safeH - 24);
  if (padTop + padBottom > maxTotalPadY) {
    const ratio = maxTotalPadY / (padTop + padBottom);
    padTop *= ratio;
    padBottom *= ratio;
  }
  const clampedX = clampNumber(cx, padLeft, Math.max(padLeft, safeW - padRight));
  const clampedY = clampNumber(cy, padTop, Math.max(padTop, safeH - padBottom));
  return {
    cx: clampedX,
    cy: clampedY,
    x: safeW > 0 ? clampNumber(clampedX / safeW, 0.04, 0.96) : 0.5,
    y: safeH > 0 ? clampNumber(clampedY / safeH, 0.06, 0.94) : 0.5,
  };
}

export function buildAnchoredSlotFromPx(
  cx: number,
  cy: number,
  scale: number,
  meta: TouchControlMeta,
  vw: number,
  vh: number,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchControlSlot {
  const safeW = Math.max(320, sanitizeViewportDim(vw, 1024));
  const safeH = Math.max(320, sanitizeViewportDim(vh, 640));
  const vScale = getViewportMetricScale(safeW, safeH);
  const cleanScale =
    Math.round(clampNumber(scale, TOUCH_CONTROL_SCALE_MIN, TOUCH_CONTROL_SCALE_MAX) * 100) / 100;
  const effScale = resolveAccessibleControlScale(meta, cleanScale, vScale);
  const w = meta.baseWidth * effScale;
  const h = meta.baseHeight * effScale;
  const clamped = clampControlCenterPx(cx, cy, w, h, safeW, safeH, safeArea);
  const anchorX: 'left' | 'right' = clamped.cx <= safeW * 0.5 ? 'left' : 'right';
  const anchorY: 'top' | 'bottom' = clamped.cy <= safeH * 0.5 ? 'top' : 'bottom';
  const rawOffX = anchorX === 'left' ? clamped.cx : safeW - clamped.cx;
  const rawOffY = anchorY === 'top' ? clamped.cy : safeH - clamped.cy;
  const clampedOffX = clampNumber(rawOffX / vScale, 12, 1400);
  const clampedOffY = clampNumber(rawOffY / vScale, 12, 1200);
  return {
    x: Math.round(clamped.x * 10000) / 10000,
    y: Math.round(clamped.y * 10000) / 10000,
    scale: cleanScale,
    anchorX,
    anchorY,
    offsetX: Math.round(clampedOffX * 10) / 10,
    offsetY: Math.round(clampedOffY * 10) / 10,
  };
}

export function resolveSlotCenterPx(
  slot: TouchControlSlot,
  meta: TouchControlMeta,
  vw: number,
  vh: number,
  safeArea?: Partial<TouchSafeAreaInsets>
): { cx: number; cy: number; x: number; y: number } {
  const safeW = Math.max(320, sanitizeViewportDim(vw, 1024));
  const safeH = Math.max(320, sanitizeViewportDim(vh, 640));
  const safeSlot: TouchControlSlot = isPlainObject(slot)
    ? (slot as TouchControlSlot)
    : { x: 0.5, y: 0.5, scale: 1 };
  const vScale = getViewportMetricScale(safeW, safeH);
  const effScale = resolveAccessibleControlScale(meta, safeSlot.scale, vScale);
  const effW = meta.baseWidth * effScale;
  const effH = meta.baseHeight * effScale;

  let rawCx =
    (typeof safeSlot.x === 'number' && Number.isFinite(safeSlot.x) ? safeSlot.x : 0.5) * safeW;
  let rawCy =
    (typeof safeSlot.y === 'number' && Number.isFinite(safeSlot.y) ? safeSlot.y : 0.5) * safeH;
  if (
    (safeSlot.anchorX === 'left' || safeSlot.anchorX === 'right') &&
    (safeSlot.anchorY === 'top' || safeSlot.anchorY === 'bottom') &&
    typeof safeSlot.offsetX === 'number' &&
    Number.isFinite(safeSlot.offsetX) &&
    typeof safeSlot.offsetY === 'number' &&
    Number.isFinite(safeSlot.offsetY)
  ) {
    const scaledOffX = safeSlot.offsetX * vScale;
    const scaledOffY = safeSlot.offsetY * vScale;
    rawCx = safeSlot.anchorX === 'left' ? scaledOffX : safeW - scaledOffX;
    rawCy = safeSlot.anchorY === 'top' ? scaledOffY : safeH - scaledOffY;
  }

  return clampControlCenterPx(rawCx, rawCy, effW, effH, safeW, safeH, safeArea);
}

function makeSlotFromPx(
  px: number,
  py: number,
  scale: number,
  meta: TouchControlMeta,
  vw: number,
  vh: number,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchControlSlot {
  return buildAnchoredSlotFromPx(px, py, scale, meta, vw, vh, safeArea);
}

export function createDungeonPresetLayout(
  preset: TouchLayoutPresetId,
  vw: number,
  vh: number,
  bottomOffsetPx = 14,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchLayoutConfig<DungeonTouchControlId> {
  const safeW = Math.max(320, sanitizeViewportDim(vw, 1024));
  const safeH = Math.max(320, sanitizeViewportDim(vh, 640));
  const safeBottomOffsetPx = Number.isFinite(bottomOffsetPx)
    ? clampNumber(bottomOffsetPx, 0, 4096)
    : 14;
  const insets = normalizeSafeAreaInsets(safeArea);
  const vScale = getViewportMetricScale(safeW, safeH);
  const scaleMult =
    preset === 'tabletLarge' ? 1.24 : preset === 'compactPro' ? 0.88 : 1.0;
  const opacity = preset === 'compactPro' ? 0.76 : 0.92;
  const compactHeight = safeH <= 460;
  const playfieldH = (Math.min(safeW, (safeH * 16) / 9) * 9) / 16;
  const playfieldBottomY = safeH * 0.5 + playfieldH * 0.5;
  const lowerMarginH = safeH - playfieldBottomY - insets.bottom;

  const baseEdgePadX = compactHeight
    ? safeH <= 360
      ? 10
      : 12
    : (preset === 'tabletLarge' ? 28 : 16) * vScale;
  const edgePadLeft = baseEdgePadX + (preset === 'leftHanded' ? insets.right : insets.left);
  const edgePadRight = baseEdgePadX + (preset === 'leftHanded' ? insets.left : insets.right);
  const stdEdgePadY = compactHeight
    ? (safeH <= 360 ? Math.min(8, safeBottomOffsetPx * 0.5) : Math.min(12, safeBottomOffsetPx)) + insets.bottom
    : (Math.max(12, safeBottomOffsetPx) + (preset === 'tabletLarge' ? 16 : 6)) * vScale + insets.bottom;

  const stickHalf =
    DUNGEON_CONTROL_META.joystick.baseWidth *
    resolveAccessibleControlScale(DUNGEON_CONTROL_META.joystick, scaleMult, vScale) *
    0.5;
  const atkHalf =
    DUNGEON_CONTROL_META.attack.baseWidth *
    resolveAccessibleControlScale(DUNGEON_CONTROL_META.attack, scaleMult, vScale) *
    0.5;
  const jumpHalf =
    DUNGEON_CONTROL_META.jump.baseWidth *
    resolveAccessibleControlScale(DUNGEON_CONTROL_META.jump, scaleMult, vScale) *
    0.5;

  const gap = vScale * scaleMult;
  const dashScale = resolveAccessibleControlScale(DUNGEON_CONTROL_META.dash, scaleMult, vScale);
  const interactScale = resolveAccessibleControlScale(DUNGEON_CONTROL_META.interact, scaleMult, vScale);
  const pillScale = resolveAccessibleControlScale(DUNGEON_CONTROL_META.spell, scaleMult, vScale);
  const switchScale = resolveAccessibleControlScale(DUNGEON_CONTROL_META.switchWeapon, scaleMult, vScale);
  const dashHalf = DUNGEON_CONTROL_META.dash.baseWidth * dashScale * 0.5;
  const interactHalf = DUNGEON_CONTROL_META.interact.baseWidth * interactScale * 0.5;
  const spellHalf = DUNGEON_CONTROL_META.spell.baseWidth * pillScale * 0.5;
  const switchHalf = DUNGEON_CONTROL_META.switchWeapon.baseWidth * switchScale * 0.5;
  const switchHalfH = DUNGEON_CONTROL_META.switchWeapon.baseHeight * switchScale * 0.5;
  const pillHalfH = DUNGEON_CONTROL_META.spell.baseHeight * pillScale * 0.5;

  const stdStickCy = safeH - stdEdgePadY - stickHalf - 2;
  const stdAtkCy = safeH - stdEdgePadY - atkHalf - 2;
  const stdDashCy = compactHeight ? stdAtkCy - 56 * scaleMult : stdAtkCy - 82 * gap;
  const stdInteractCy = compactHeight ? stdAtkCy - 56 * scaleMult : stdAtkCy - 88 * gap;
  const stdClusterTop = Math.min(
    stdInteractCy - interactHalf,
    stdDashCy - dashHalf,
    stdStickCy - stickHalf
  );
  const useTallPortraitDock =
    safeW < 480 &&
    lowerMarginH >= 156 &&
    stdClusterTop >= playfieldBottomY + 8 + pillHalfH * 2 + 6;
  const useCompactPortraitDock = safeW < 480 && lowerMarginH >= 96 && !useTallPortraitDock;
  const edgePadY = useCompactPortraitDock ? 8 + insets.bottom : stdEdgePadY;

  let stickCx: number;
  let stickCy: number;
  let atkCx: number;
  let atkCy: number;
  let jumpCx: number;
  let jumpCy: number;
  let dashCx: number;
  let dashCy: number;
  let interactCx: number;
  let interactCy: number;
  let pillY: number;
  let spellCx: number;
  let healCx: number;
  let switchCx: number;
  let switchY: number;

  if (useCompactPortraitDock) {
    const dockEdgeLeft = 10 + (preset === 'leftHanded' ? insets.right : insets.left);
    const dockEdgeRight = 10 + (preset === 'leftHanded' ? insets.left : insets.right);
    stickCx = dockEdgeLeft + stickHalf;
    stickCy = safeH - edgePadY - stickHalf - 2;
    atkCx = safeW - dockEdgeRight - atkHalf;
    atkCy = safeH - edgePadY - atkHalf - 2;
    jumpCx = atkCx - atkHalf - jumpHalf - 4;
    jumpCy = safeH - edgePadY - jumpHalf - 4;
    interactCx = Math.min(atkCx + 2 * gap, safeW - dockEdgeRight - interactHalf);
    const desiredInteractCy = atkCy - atkHalf - interactHalf - 4;
    const minInteractCy = playfieldBottomY + interactHalf + 1;
    interactCy =
      desiredInteractCy >= minInteractCy
        ? desiredInteractCy
        : Math.min(atkCy - atkHalf - interactHalf, minInteractCy);
    dashCx = jumpCx;
    dashCy = interactCy;

    const channelLeft = stickCx + stickHalf;
    const channelRight = jumpCx - jumpHalf;
    const channelW = channelRight - channelLeft;
    const fitsCenterChannel =
      channelW >= spellHalf * 4 + 4 && channelW >= switchHalf * 2 + 4;

    if (fitsCenterChannel) {
      const channelMid = (channelLeft + channelRight) * 0.5;
      healCx = Math.max(channelLeft + spellHalf + 1, channelMid - spellHalf - 2);
      spellCx = Math.min(channelRight - spellHalf - 1, channelMid + spellHalf + 2);
      pillY = Math.max(playfieldBottomY + pillHalfH + 4, safeH - edgePadY - pillHalfH * 3 - 8);
      switchCx = channelMid;
      switchY = safeH - edgePadY - switchHalfH;
    } else {
      pillY = Math.min(interactCy - interactHalf, dashCy - dashHalf) - pillHalfH - 6;
      spellCx = Math.min(atkCx - 2 * gap, safeW - dockEdgeRight - spellHalf - 4);
      healCx = spellCx - (spellHalf * 2 + 6);
      switchCx = Math.max(dockEdgeLeft + switchHalf + 2, stickCx);
      switchY = Math.min(stickCy - stickHalf - switchHalfH - 6, pillY);
    }
  } else {
    stickCx = edgePadLeft + stickHalf + 4;
    stickCy = safeH - edgePadY - stickHalf - 2;

    atkCx = safeW - edgePadRight - atkHalf - 4;
    atkCy = safeH - edgePadY - atkHalf - 2;

    jumpCx = compactHeight ? atkCx - 66 * scaleMult : atkCx - 90 * gap;
    jumpCy = atkCy + 2 * gap;
    dashCx = compactHeight ? atkCx - 62 * scaleMult : atkCx - 74 * gap;
    dashCy = compactHeight ? atkCy - 56 * scaleMult : atkCy - 82 * gap;
    interactCx = Math.min(atkCx + 2 * gap, safeW - edgePadRight - interactHalf - 4);
    interactCy = compactHeight ? atkCy - 56 * scaleMult : atkCy - 88 * gap;

    if (useTallPortraitDock) {
      pillY = playfieldBottomY + pillHalfH + 8;
      spellCx = Math.min(atkCx - 2 * gap, safeW - edgePadRight - spellHalf - 4);
      healCx = spellCx - (spellHalf * 2 + 10);
      switchCx = Math.max(edgePadLeft + switchHalf + 2, stickCx);
      switchY = pillY;
    } else {
      pillY = compactHeight
        ? interactCy - Math.max(49, interactHalf + pillHalfH + 5)
        : interactCy - Math.max(60 * gap, 35 * interactScale + 30 * pillScale + 4);
      spellCx = Math.min(atkCx - 2 * gap, safeW - edgePadRight - spellHalf - 4);
      healCx = spellCx - 92 * pillScale;
      const inlineSwitchCx = healCx - 98 * pillScale;
      const placeSwitchOnLeft = safeW < 480 || safeH <= 360;
      const stackSwitchRow = !placeSwitchOnLeft && inlineSwitchCx <= safeW * 0.5;
      switchCx = placeSwitchOnLeft
        ? Math.max(edgePadLeft + switchHalf + 2, stickCx)
        : stackSwitchRow
          ? spellCx
          : inlineSwitchCx;
      switchY = placeSwitchOnLeft
        ? stickCy - stickHalf - Math.max(22, switchHalfH) - 8
        : stackSwitchRow
          ? pillY - 62 * pillScale
          : pillY;
    }
  }

  const mirror = (xPx: number) => (preset === 'leftHanded' ? safeW - xPx : xPx);

  return {
    version: 1,
    opacity,
    customized: preset !== 'classic',
    items: {
      joystick: makeSlotFromPx(mirror(stickCx), stickCy, scaleMult, DUNGEON_CONTROL_META.joystick, safeW, safeH, insets),
      attack: makeSlotFromPx(mirror(atkCx), atkCy, scaleMult, DUNGEON_CONTROL_META.attack, safeW, safeH, insets),
      jump: makeSlotFromPx(mirror(jumpCx), jumpCy, scaleMult, DUNGEON_CONTROL_META.jump, safeW, safeH, insets),
      dash: makeSlotFromPx(mirror(dashCx), dashCy, scaleMult, DUNGEON_CONTROL_META.dash, safeW, safeH, insets),
      interact: makeSlotFromPx(mirror(interactCx), interactCy, scaleMult, DUNGEON_CONTROL_META.interact, safeW, safeH, insets),
      switchWeapon: makeSlotFromPx(mirror(switchCx), switchY, scaleMult, DUNGEON_CONTROL_META.switchWeapon, safeW, safeH, insets),
      heal: makeSlotFromPx(mirror(healCx), pillY, scaleMult, DUNGEON_CONTROL_META.heal, safeW, safeH, insets),
      spell: makeSlotFromPx(mirror(spellCx), pillY, scaleMult, DUNGEON_CONTROL_META.spell, safeW, safeH, insets),
    },
  };
}

export function createDormPresetLayout(
  preset: TouchLayoutPresetId,
  vw: number,
  vh: number,
  bottomOffsetPx = 88,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchLayoutConfig<DormTouchControlId> {
  const safeW = Math.max(320, sanitizeViewportDim(vw, 1024));
  const safeH = Math.max(320, sanitizeViewportDim(vh, 640));
  const safeBottomOffsetPx = Number.isFinite(bottomOffsetPx)
    ? clampNumber(bottomOffsetPx, 0, 4096)
    : 88;
  const insets = normalizeSafeAreaInsets(safeArea);
  const vScale = getViewportMetricScale(safeW, safeH);
  const scaleMult =
    preset === 'tabletLarge' ? 1.22 : preset === 'compactPro' ? 0.88 : 1.0;
  const opacity = preset === 'compactPro' ? 0.78 : 0.92;
  const baseEdgePadX = (preset === 'tabletLarge' ? 28 : 16) * vScale;
  const edgePadLeft = baseEdgePadX + (preset === 'leftHanded' ? insets.right : insets.left);
  const edgePadRight = baseEdgePadX + (preset === 'leftHanded' ? insets.left : insets.right);
  const effBottom =
    (safeH <= 460 ? Math.min(safeBottomOffsetPx, 84) : safeBottomOffsetPx) + insets.bottom;

  const stickHalf =
    DORM_CONTROL_META.joystick.baseWidth *
    resolveAccessibleControlScale(DORM_CONTROL_META.joystick, scaleMult, vScale) *
    0.5;
  const actHalfW =
    DORM_CONTROL_META.dormActions.baseWidth *
    resolveAccessibleControlScale(DORM_CONTROL_META.dormActions, scaleMult, vScale) *
    0.5;
  const actHalfH =
    DORM_CONTROL_META.dormActions.baseHeight *
    resolveAccessibleControlScale(DORM_CONTROL_META.dormActions, scaleMult, vScale) *
    0.5;

  const stickCx = edgePadLeft + stickHalf + 4;
  const stickCy = safeH - effBottom - stickHalf;
  const actionsCx = safeW - edgePadRight - actHalfW;
  const actionsCy = safeH - effBottom - actHalfH;

  const mirror = (xPx: number) => (preset === 'leftHanded' ? safeW - xPx : xPx);

  return {
    version: 1,
    opacity,
    customized: preset !== 'classic',
    items: {
      joystick: makeSlotFromPx(mirror(stickCx), stickCy, scaleMult, DORM_CONTROL_META.joystick, safeW, safeH, insets),
      dormActions: makeSlotFromPx(mirror(actionsCx), actionsCy, scaleMult, DORM_CONTROL_META.dormActions, safeW, safeH, insets),
    },
  };
}

/**
 * Mirrors every control in a layout across the horizontal center axis (left-handed <-> right-handed),
 * preserving each control's custom scale, vertical position, and safe-area clamping.
 */
export function mirrorTouchLayoutHorizontally<TId extends AnyTouchControlId>(
  mode: TouchLayoutMode,
  layout: TouchLayoutConfig<TId>,
  vw: number,
  vh: number,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchLayoutConfig<TId> {
  const safeW = Math.max(320, sanitizeViewportDim(vw, 1024));
  const safeH = Math.max(320, sanitizeViewportDim(vh, 640));
  const metaMap = mode === 'dorm' ? DORM_CONTROL_META : DUNGEON_CONTROL_META;
  const nextItems = {} as Record<TId, TouchControlSlot>;
  let defaultItemsCache: Record<string, TouchControlSlot> | null = null;
  const getDefaultSlotForId = (controlId: string): TouchControlSlot => {
    if (!defaultItemsCache) {
      defaultItemsCache =
        mode === 'dorm'
          ? createDormPresetLayout('classic', safeW, safeH, 88, safeArea).items
          : createDungeonPresetLayout('classic', safeW, safeH, 14, safeArea).items;
    }
    return Object.prototype.hasOwnProperty.call(defaultItemsCache, controlId)
      ? defaultItemsCache[controlId]
      : { x: 0.5, y: 0.5, scale: 1 };
  };

  for (const [id, slot] of Object.entries(layout.items) as Array<[TId, TouchControlSlot]>) {
    const rawKey: string = id;
    if (rawKey === '__proto__' || rawKey === 'constructor' || rawKey === 'prototype') {
      continue;
    }
    const meta = Object.prototype.hasOwnProperty.call(metaMap, id)
      ? (metaMap[id as keyof typeof metaMap] as TouchControlMeta)
      : undefined;
    if (!meta) {
      const rawSlot = isPlainObject(slot) ? (slot as Partial<TouchControlSlot>) : undefined;
      const safeX =
        typeof rawSlot?.x === 'number' && Number.isFinite(rawSlot.x)
          ? clampNumber(rawSlot.x, 0.04, 0.96)
          : 0.5;
      const safeY =
        typeof rawSlot?.y === 'number' && Number.isFinite(rawSlot.y)
          ? clampNumber(rawSlot.y, 0.06, 0.94)
          : 0.5;
      const safeScale =
        typeof rawSlot?.scale === 'number' && Number.isFinite(rawSlot.scale)
          ? clampNumber(rawSlot.scale, TOUCH_CONTROL_SCALE_MIN, TOUCH_CONTROL_SCALE_MAX)
          : 1;
      const mirroredSlot: TouchControlSlot = {
        x: Math.round((1 - safeX) * 10000) / 10000,
        y: Math.round(safeY * 10000) / 10000,
        scale: safeScale,
        anchorX:
          rawSlot?.anchorX === 'left'
            ? 'right'
            : rawSlot?.anchorX === 'right'
              ? 'left'
              : undefined,
      };
      if (rawSlot?.anchorY === 'top' || rawSlot?.anchorY === 'bottom') {
        mirroredSlot.anchorY = rawSlot.anchorY;
      }
      if (typeof rawSlot?.offsetX === 'number' && Number.isFinite(rawSlot.offsetX)) {
        mirroredSlot.offsetX = clampNumber(rawSlot.offsetX, 12, 1400);
      }
      if (typeof rawSlot?.offsetY === 'number' && Number.isFinite(rawSlot.offsetY)) {
        mirroredSlot.offsetY = clampNumber(rawSlot.offsetY, 12, 1200);
      }
      nextItems[id] = mirroredSlot;
      continue;
    }
    const validSlot = isPlainObject(slot) ? (slot as TouchControlSlot) : getDefaultSlotForId(rawKey);
    const resolved = resolveSlotCenterPx(validSlot, meta, safeW, safeH, safeArea);
    nextItems[id] = buildAnchoredSlotFromPx(
      safeW - resolved.cx,
      resolved.cy,
      validSlot.scale,
      meta,
      safeW,
      safeH,
      safeArea
    );
  }

  return {
    ...layout,
    customized: true,
    items: nextItems,
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function readRawStored(): StoredTouchLayouts {
  if (memoryOverrideLayouts !== null) {
    return cloneStoredTouchLayouts(memoryOverrideLayouts);
  }
  if (typeof window === 'undefined') return { version: 1 };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { version: 1 };
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return { version: 1 };
    const partial = parsed as Partial<StoredTouchLayouts>;
    return {
      version: 1,
      dungeon: isPlainObject(partial.dungeon)
        ? (partial.dungeon as TouchLayoutConfig<DungeonTouchControlId>)
        : undefined,
      dorm: isPlainObject(partial.dorm)
        ? (partial.dorm as TouchLayoutConfig<DormTouchControlId>)
        : undefined,
    };
  } catch {
    return { version: 1 };
  }
}

function sanitizeSlot(slot: Partial<TouchControlSlot> | undefined, fallback: TouchControlSlot): TouchControlSlot {
  if (!isPlainObject(slot)) return { ...fallback };
  const s = slot as Partial<TouchControlSlot>;
  const base: TouchControlSlot = {
    x: clampNumber(
      typeof s.x === 'number' && Number.isFinite(s.x) ? s.x : fallback.x,
      0.04,
      0.96
    ),
    y: clampNumber(
      typeof s.y === 'number' && Number.isFinite(s.y) ? s.y : fallback.y,
      0.06,
      0.94
    ),
    scale: clampNumber(
      typeof s.scale === 'number' && Number.isFinite(s.scale) ? s.scale : fallback.scale,
      TOUCH_CONTROL_SCALE_MIN,
      TOUCH_CONTROL_SCALE_MAX
    ),
  };
  if (
    (s.anchorX === 'left' || s.anchorX === 'right') &&
    (s.anchorY === 'top' || s.anchorY === 'bottom') &&
    typeof s.offsetX === 'number' &&
    Number.isFinite(s.offsetX) &&
    typeof s.offsetY === 'number' &&
    Number.isFinite(s.offsetY)
  ) {
    base.anchorX = s.anchorX;
    base.anchorY = s.anchorY;
    base.offsetX = clampNumber(s.offsetX, 12, 1400);
    base.offsetY = clampNumber(s.offsetY, 12, 1200);
  }
  return base;
}

export function normalizeDungeonLayoutForViewport(
  layout: TouchLayoutConfig<DungeonTouchControlId>,
  vw: number,
  vh: number,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchLayoutConfig<DungeonTouchControlId> {
  const safeW = Math.max(320, sanitizeViewportDim(vw, 1024));
  const safeH = Math.max(320, sanitizeViewportDim(vh, 640));
  if (safeW >= 480) return layout;

  const switchSlot = layout.items.switchWeapon;
  const healSlot = layout.items.heal;
  const spellSlot = layout.items.spell;
  if (!switchSlot || !healSlot || !spellSlot) return layout;

  const switchPos = resolveSlotCenterPx(
    switchSlot,
    DUNGEON_CONTROL_META.switchWeapon,
    safeW,
    safeH,
    safeArea
  );
  const healPos = resolveSlotCenterPx(
    healSlot,
    DUNGEON_CONTROL_META.heal,
    safeW,
    safeH,
    safeArea
  );
  const spellPos = resolveSlotCenterPx(
    spellSlot,
    DUNGEON_CONTROL_META.spell,
    safeW,
    safeH,
    safeArea
  );

  const switchSize = getEffectiveControlSizePx(
    DUNGEON_CONTROL_META.switchWeapon,
    switchSlot.scale,
    safeW,
    safeH
  );
  const healSize = getEffectiveControlSizePx(
    DUNGEON_CONTROL_META.heal,
    healSlot.scale,
    safeW,
    safeH
  );
  const spellSize = getEffectiveControlSizePx(
    DUNGEON_CONTROL_META.spell,
    spellSlot.scale,
    safeW,
    safeH
  );

  const bandThreshold = Math.max(switchSize.height, healSize.height, spellSize.height) * 0.9;
  const sameBandAsHeal = Math.abs(switchPos.cy - healPos.cy) < bandThreshold;
  const sameBandAsSpell = Math.abs(switchPos.cy - spellPos.cy) < bandThreshold;
  if (!sameBandAsHeal && !sameBandAsSpell) return layout;

  const spellOnRight = spellPos.cx >= safeW * 0.5;
  const switchOnOppositeEdge = spellOnRight
    ? switchPos.cx + switchSize.width * 0.5 <= safeW * 0.5
    : switchPos.cx - switchSize.width * 0.5 >= safeW * 0.5;
  const crossesMidline =
    !switchOnOppositeEdge &&
    (spellOnRight
      ? switchPos.cx - switchSize.width * 0.5 < safeW * 0.5
      : switchPos.cx + switchSize.width * 0.5 > safeW * 0.5);
  const overlapsHeal =
    sameBandAsHeal &&
    Math.abs(switchPos.cx - healPos.cx) < (switchSize.width + healSize.width) * 0.5 + 4;
  const overlapsSpell =
    sameBandAsSpell &&
    Math.abs(switchPos.cx - spellPos.cx) < (switchSize.width + spellSize.width) * 0.5 + 4;

  if (!crossesMidline && !overlapsHeal && !overlapsSpell) return layout;

  const pillScale = Math.max(spellSize.scale, switchSize.scale);
  const pillY = Math.min(spellPos.cy, healPos.cy);
  const stackedSwitchSlot = buildAnchoredSlotFromPx(
    spellPos.cx,
    pillY - 62 * pillScale,
    switchSlot.scale,
    DUNGEON_CONTROL_META.switchWeapon,
    safeW,
    safeH,
    safeArea
  );

  return {
    ...layout,
    items: {
      ...layout.items,
      switchWeapon: stackedSwitchSlot,
    },
  };
}

export function loadDungeonTouchLayout(
  vw: number,
  vh: number,
  bottomOffsetPx = 14,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchLayoutConfig<DungeonTouchControlId> {
  const defaults = createDungeonPresetLayout('classic', vw, vh, bottomOffsetPx, safeArea);
  const stored = readRawStored().dungeon;
  if (!isPlainObject(stored) || stored.customized !== true || !isPlainObject(stored.items)) {
    return defaults;
  }
  const items = {} as Record<DungeonTouchControlId, TouchControlSlot>;
  for (const id of DUNGEON_CONTROL_ORDER) {
    const rawSlot = Object.prototype.hasOwnProperty.call(stored.items, id)
      ? stored.items[id]
      : undefined;
    items[id] = sanitizeSlot(rawSlot, defaults.items[id]);
  }
  const loaded: TouchLayoutConfig<DungeonTouchControlId> = {
    version: 1,
    opacity: clampNumber(
      typeof stored.opacity === 'number' && Number.isFinite(stored.opacity)
        ? stored.opacity
        : defaults.opacity,
      TOUCH_CONTROL_OPACITY_MIN,
      TOUCH_CONTROL_OPACITY_MAX
    ),
    customized: true,
    items,
  };
  return normalizeDungeonLayoutForViewport(loaded, vw, vh, safeArea);
}

export function loadDormTouchLayout(
  vw: number,
  vh: number,
  bottomOffsetPx = 88,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchLayoutConfig<DormTouchControlId> {
  const defaults = createDormPresetLayout('classic', vw, vh, bottomOffsetPx, safeArea);
  const stored = readRawStored().dorm;
  if (!isPlainObject(stored) || stored.customized !== true || !isPlainObject(stored.items)) {
    return defaults;
  }
  const items = {} as Record<DormTouchControlId, TouchControlSlot>;
  for (const id of DORM_CONTROL_ORDER) {
    const rawSlot = Object.prototype.hasOwnProperty.call(stored.items, id)
      ? stored.items[id]
      : undefined;
    items[id] = sanitizeSlot(rawSlot, defaults.items[id]);
  }
  return {
    version: 1,
    opacity: clampNumber(
      typeof stored.opacity === 'number' && Number.isFinite(stored.opacity)
        ? stored.opacity
        : defaults.opacity,
      TOUCH_CONTROL_OPACITY_MIN,
      TOUCH_CONTROL_OPACITY_MAX
    ),
    customized: true,
    items,
  };
}

export function applyTouchLayoutPreset(
  mode: 'dungeon',
  preset: TouchLayoutPresetId,
  vw: number,
  vh: number,
  bottomOffsetPx?: number,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchLayoutConfig<DungeonTouchControlId>;
export function applyTouchLayoutPreset(
  mode: 'dorm',
  preset: TouchLayoutPresetId,
  vw: number,
  vh: number,
  bottomOffsetPx?: number,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchLayoutConfig<DormTouchControlId>;
export function applyTouchLayoutPreset(
  mode: TouchLayoutMode,
  preset: TouchLayoutPresetId,
  vw: number,
  vh: number,
  bottomOffsetPx?: number,
  safeArea?: Partial<TouchSafeAreaInsets>
): TouchLayoutConfig<DungeonTouchControlId> | TouchLayoutConfig<DormTouchControlId> {
  if (mode === 'dorm') {
    const next = createDormPresetLayout(preset, vw, vh, bottomOffsetPx ?? 88, safeArea);
    const persisted: TouchLayoutConfig<DormTouchControlId> = { ...next, customized: true };
    saveTouchLayout('dorm', persisted);
    return persisted;
  }
  const next = createDungeonPresetLayout(preset, vw, vh, bottomOffsetPx ?? 14, safeArea);
  const persisted: TouchLayoutConfig<DungeonTouchControlId> = { ...next, customized: true };
  saveTouchLayout('dungeon', persisted);
  return persisted;
}

export function saveTouchLayout(
  mode: 'dungeon',
  layout: TouchLayoutConfig<DungeonTouchControlId>
): boolean;
export function saveTouchLayout(
  mode: 'dorm',
  layout: TouchLayoutConfig<DormTouchControlId>
): boolean;
export function saveTouchLayout(
  mode: TouchLayoutMode,
  layout: TouchLayoutConfig<DungeonTouchControlId> | TouchLayoutConfig<DormTouchControlId>
): boolean {
  const existing = readRawStored();
  if (mode === 'dungeon') {
    existing.dungeon = cloneTouchLayoutConfig(
      layout as TouchLayoutConfig<DungeonTouchControlId>
    );
  } else {
    existing.dorm = cloneTouchLayoutConfig(layout as TouchLayoutConfig<DormTouchControlId>);
  }

  let persisted = false;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
      invalidateTouchLayoutMemoryFallback();
      persisted = true;
    } catch {
      memoryOverrideLayouts = cloneStoredTouchLayouts(existing);
      ensureTouchLayoutCacheInvalidationListeners();
      persisted = false;
    }
    try {
      window.dispatchEvent(new CustomEvent(LAYOUT_CHANGE_EVENT, { detail: { mode } }));
    } catch {
      // Ignore event dispatch errors in restricted environments
    }
  } else {
    memoryOverrideLayouts = cloneStoredTouchLayouts(existing);
  }
  return persisted;
}

export function resetTouchLayoutStorage(mode: TouchLayoutMode): boolean {
  const existing = readRawStored();
  if (mode === 'dungeon') {
    delete existing.dungeon;
  } else {
    delete existing.dorm;
  }

  let persisted = false;
  if (typeof window !== 'undefined') {
    try {
      if (!existing.dungeon && !existing.dorm) {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
      }
      invalidateTouchLayoutMemoryFallback();
      persisted = true;
    } catch {
      memoryOverrideLayouts = cloneStoredTouchLayouts(existing);
      ensureTouchLayoutCacheInvalidationListeners();
      persisted = false;
    }
    try {
      window.dispatchEvent(new CustomEvent(LAYOUT_CHANGE_EVENT, { detail: { mode } }));
    } catch {
      // Ignore event dispatch errors in restricted environments
    }
  } else {
    memoryOverrideLayouts = cloneStoredTouchLayouts(existing);
  }
  return persisted;
}

export function subscribeTouchLayoutChanges(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  const onStorage = (ev: StorageEvent) => {
    if (!ev.key || ev.key === STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener(LAYOUT_CHANGE_EVENT, handler);
  window.addEventListener('storage', onStorage);
  window.addEventListener('furrytown:save-slot-changed', handler);
  return () => {
    window.removeEventListener(LAYOUT_CHANGE_EVENT, handler);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('furrytown:save-slot-changed', handler);
  };
}
