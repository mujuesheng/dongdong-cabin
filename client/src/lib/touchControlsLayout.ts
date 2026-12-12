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

export const DUNGEON_CONTROL_META: Record<DungeonTouchControlId, TouchControlMeta> = {
  joystick: {
    id: 'joystick',
    label: '虚拟摇杆',
    shortLabel: '摇杆',
    emoji: '🕹️',
    baseWidth: 120,
    baseHeight: 120,
    accentHex: '#38bdf8',
  },
  attack: {
    id: 'attack',
    label: '攻击键',
    shortLabel: '攻击',
    emoji: '⚔️',
    baseWidth: 76,
    baseHeight: 76,
    accentHex: '#fb7185',
  },
  jump: {
    id: 'jump',
    label: '跳跃键',
    shortLabel: '跳跃',
    emoji: '⬆️',
    baseWidth: 60,
    baseHeight: 60,
    accentHex: '#38bdf8',
  },
  dash: {
    id: 'dash',
    label: '冲刺键',
    shortLabel: '冲刺',
    emoji: '💨',
    baseWidth: 54,
    baseHeight: 54,
    accentHex: '#e879f9',
  },
  interact: {
    id: 'interact',
    label: '互动键',
    shortLabel: '互动',
    emoji: '✋',
    baseWidth: 50,
    baseHeight: 50,
    accentHex: '#fbbf24',
  },
  switchWeapon: {
    id: 'switchWeapon',
    label: '切换武器',
    shortLabel: '切武',
    emoji: '🔄',
    baseWidth: 74,
    baseHeight: 28,
    accentHex: '#7dd3fc',
  },
  heal: {
    id: 'heal',
    label: '灵魂回血',
    shortLabel: '回血',
    emoji: '🧪',
    baseWidth: 64,
    baseHeight: 28,
    accentHex: '#34d399',
  },
  spell: {
    id: 'spell',
    label: '灵魂冲击波',
    shortLabel: '魂波',
    emoji: '✨',
    baseWidth: 64,
    baseHeight: 28,
    accentHex: '#a78bfa',
  },
};

export const DORM_CONTROL_META: Record<DormTouchControlId, TouchControlMeta> = {
  joystick: {
    id: 'joystick',
    label: '虚拟摇杆',
    shortLabel: '摇杆',
    emoji: '🕹️',
    baseWidth: 120,
    baseHeight: 120,
    accentHex: '#38bdf8',
  },
  dormActions: {
    id: 'dormActions',
    label: '宿舍快捷键组',
    shortLabel: '快捷操作',
    emoji: '🛏️',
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
  { id: 'classic', label: '经典默认', desc: '左摇杆 · 右弧形连招键', emoji: '🎯' },
  { id: 'tabletLarge', label: '平板大键', desc: '放大1.24×并略微内收，平板更顺手', emoji: '🖐️' },
  { id: 'leftHanded', label: '左手镜像', desc: '右摇杆 · 左攻击跳跃，左手习惯专属', emoji: '🤚' },
  { id: 'compactPro', label: '精巧视野', desc: '紧凑0.88×半透明，保留最大画面视野', emoji: '📱' },
];

const STORAGE_KEY = 'dongdong_touch_controls_layout_v1';
const LAYOUT_CHANGE_EVENT = 'dongdong-touch-layout-changed';

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function getViewportMetricScale(vw: number, vh: number): number {
  if (vh <= 460) return 0.84;
  if (vw <= 420) return 0.9;
  return 1;
}

export function clampControlCenterPx(
  cx: number,
  cy: number,
  widthPx: number,
  heightPx: number,
  vw: number,
  vh: number
): { cx: number; cy: number; x: number; y: number } {
  const padX = Math.max(10, Math.min(vw * 0.25, widthPx * 0.5 + 8));
  const padY = Math.max(10, Math.min(vh * 0.25, heightPx * 0.5 + 8));
  const clampedX = clampNumber(cx, padX, Math.max(padX, vw - padX));
  const clampedY = clampNumber(cy, padY, Math.max(padY, vh - padY));
  return {
    cx: clampedX,
    cy: clampedY,
    x: vw > 0 ? clampNumber(clampedX / vw, 0.04, 0.96) : 0.5,
    y: vh > 0 ? clampNumber(clampedY / vh, 0.06, 0.94) : 0.5,
  };
}

export function buildAnchoredSlotFromPx(
  cx: number,
  cy: number,
  scale: number,
  meta: TouchControlMeta,
  vw: number,
  vh: number
): TouchControlSlot {
  const safeW = Math.max(320, vw || 1024);
  const safeH = Math.max(320, vh || 640);
  const vScale = getViewportMetricScale(safeW, safeH);
  const cleanScale =
    Math.round(clampNumber(scale, TOUCH_CONTROL_SCALE_MIN, TOUCH_CONTROL_SCALE_MAX) * 100) / 100;
  const w = meta.baseWidth * vScale * cleanScale;
  const h = meta.baseHeight * vScale * cleanScale;
  const clamped = clampControlCenterPx(cx, cy, w, h, safeW, safeH);
  const anchorX: 'left' | 'right' = clamped.cx <= safeW * 0.5 ? 'left' : 'right';
  const anchorY: 'top' | 'bottom' = clamped.cy <= safeH * 0.5 ? 'top' : 'bottom';
  const rawOffX = anchorX === 'left' ? clamped.cx : safeW - clamped.cx;
  const rawOffY = anchorY === 'top' ? clamped.cy : safeH - clamped.cy;
  return {
    x: Math.round(clamped.x * 10000) / 10000,
    y: Math.round(clamped.y * 10000) / 10000,
    scale: cleanScale,
    anchorX,
    anchorY,
    offsetX: Math.round((rawOffX / vScale) * 10) / 10,
    offsetY: Math.round((rawOffY / vScale) * 10) / 10,
  };
}

export function resolveSlotCenterPx(
  slot: TouchControlSlot,
  meta: TouchControlMeta,
  vw: number,
  vh: number
): { cx: number; cy: number; x: number; y: number } {
  const safeW = Math.max(320, vw || 1024);
  const safeH = Math.max(320, vh || 640);
  const vScale = getViewportMetricScale(safeW, safeH);
  const comb = slot.scale * vScale;
  const effW = meta.baseWidth * comb;
  const effH = meta.baseHeight * comb;

  let rawCx = slot.x * safeW;
  let rawCy = slot.y * safeH;
  if (
    (slot.anchorX === 'left' || slot.anchorX === 'right') &&
    (slot.anchorY === 'top' || slot.anchorY === 'bottom') &&
    typeof slot.offsetX === 'number' &&
    Number.isFinite(slot.offsetX) &&
    typeof slot.offsetY === 'number' &&
    Number.isFinite(slot.offsetY)
  ) {
    rawCx = slot.anchorX === 'left' ? slot.offsetX * vScale : safeW - slot.offsetX * vScale;
    rawCy = slot.anchorY === 'top' ? slot.offsetY * vScale : safeH - slot.offsetY * vScale;
  }

  return clampControlCenterPx(rawCx, rawCy, effW, effH, safeW, safeH);
}

function makeSlotFromPx(
  px: number,
  py: number,
  scale: number,
  meta: TouchControlMeta,
  vw: number,
  vh: number
): TouchControlSlot {
  return buildAnchoredSlotFromPx(px, py, scale, meta, vw, vh);
}

export function createDungeonPresetLayout(
  preset: TouchLayoutPresetId,
  vw: number,
  vh: number,
  bottomOffsetPx = 14
): TouchLayoutConfig<DungeonTouchControlId> {
  const safeW = Math.max(320, vw || 1024);
  const safeH = Math.max(320, vh || 640);
  const vScale = getViewportMetricScale(safeW, safeH);
  const scaleMult =
    preset === 'tabletLarge' ? 1.24 : preset === 'compactPro' ? 0.88 : 1.0;
  const opacity = preset === 'compactPro' ? 0.76 : 0.92;
  const edgePadX = (preset === 'tabletLarge' ? 28 : 16) * vScale;
  const edgePadY = (Math.max(12, bottomOffsetPx) + (preset === 'tabletLarge' ? 16 : 6)) * vScale;

  const stickHalf = (DUNGEON_CONTROL_META.joystick.baseWidth * vScale * scaleMult) * 0.5;
  const atkHalf = (DUNGEON_CONTROL_META.attack.baseWidth * vScale * scaleMult) * 0.5;

  const stickCx = edgePadX + stickHalf + 4;
  const stickCy = safeH - edgePadY - stickHalf - 2;

  const atkCx = safeW - edgePadX - atkHalf - 4;
  const atkCy = safeH - edgePadY - atkHalf - 2;

  const gap = vScale * scaleMult;
  const jumpCx = atkCx - 86 * gap;
  const jumpCy = atkCy + 2 * gap;
  const dashCx = atkCx - 66 * gap;
  const dashCy = atkCy - 76 * gap;
  const interactCx = atkCx + 2 * gap;
  const interactCy = atkCy - 86 * gap;

  const pillY = interactCy - 52 * gap;
  const spellCx = atkCx - 2 * gap;
  const healCx = spellCx - 72 * gap;
  const switchCx = healCx - 76 * gap;

  const mirror = (xPx: number) => (preset === 'leftHanded' ? safeW - xPx : xPx);

  return {
    version: 1,
    opacity,
    customized: preset !== 'classic',
    items: {
      joystick: makeSlotFromPx(mirror(stickCx), stickCy, scaleMult, DUNGEON_CONTROL_META.joystick, safeW, safeH),
      attack: makeSlotFromPx(mirror(atkCx), atkCy, scaleMult, DUNGEON_CONTROL_META.attack, safeW, safeH),
      jump: makeSlotFromPx(mirror(jumpCx), jumpCy, scaleMult, DUNGEON_CONTROL_META.jump, safeW, safeH),
      dash: makeSlotFromPx(mirror(dashCx), dashCy, scaleMult, DUNGEON_CONTROL_META.dash, safeW, safeH),
      interact: makeSlotFromPx(mirror(interactCx), interactCy, scaleMult, DUNGEON_CONTROL_META.interact, safeW, safeH),
      switchWeapon: makeSlotFromPx(mirror(switchCx), pillY, scaleMult, DUNGEON_CONTROL_META.switchWeapon, safeW, safeH),
      heal: makeSlotFromPx(mirror(healCx), pillY, scaleMult, DUNGEON_CONTROL_META.heal, safeW, safeH),
      spell: makeSlotFromPx(mirror(spellCx), pillY, scaleMult, DUNGEON_CONTROL_META.spell, safeW, safeH),
    },
  };
}

export function createDormPresetLayout(
  preset: TouchLayoutPresetId,
  vw: number,
  vh: number,
  bottomOffsetPx = 88
): TouchLayoutConfig<DormTouchControlId> {
  const safeW = Math.max(320, vw || 1024);
  const safeH = Math.max(320, vh || 640);
  const vScale = getViewportMetricScale(safeW, safeH);
  const scaleMult =
    preset === 'tabletLarge' ? 1.22 : preset === 'compactPro' ? 0.88 : 1.0;
  const opacity = preset === 'compactPro' ? 0.78 : 0.92;
  const edgePadX = (preset === 'tabletLarge' ? 28 : 16) * vScale;
  const effBottom = safeH <= 460 ? Math.min(bottomOffsetPx, 68) : bottomOffsetPx;

  const stickHalf = (DORM_CONTROL_META.joystick.baseWidth * vScale * scaleMult) * 0.5;
  const actHalfW = (DORM_CONTROL_META.dormActions.baseWidth * vScale * scaleMult) * 0.5;
  const actHalfH = (DORM_CONTROL_META.dormActions.baseHeight * vScale * scaleMult) * 0.5;

  const stickCx = edgePadX + stickHalf + 4;
  const stickCy = safeH - effBottom - stickHalf;
  const actionsCx = safeW - edgePadX - actHalfW;
  const actionsCy = safeH - effBottom - actHalfH;

  const mirror = (xPx: number) => (preset === 'leftHanded' ? safeW - xPx : xPx);

  return {
    version: 1,
    opacity,
    customized: preset !== 'classic',
    items: {
      joystick: makeSlotFromPx(mirror(stickCx), stickCy, scaleMult, DORM_CONTROL_META.joystick, safeW, safeH),
      dormActions: makeSlotFromPx(mirror(actionsCx), actionsCy, scaleMult, DORM_CONTROL_META.dormActions, safeW, safeH),
    },
  };
}

function readRawStored(): StoredTouchLayouts {
  if (typeof window === 'undefined') return { version: 1 };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { version: 1 };
    const parsed = JSON.parse(raw) as Partial<StoredTouchLayouts>;
    if (!parsed || typeof parsed !== 'object') return { version: 1 };
    return {
      version: 1,
      dungeon: parsed.dungeon,
      dorm: parsed.dorm,
    };
  } catch {
    return { version: 1 };
  }
}

function sanitizeSlot(slot: Partial<TouchControlSlot> | undefined, fallback: TouchControlSlot): TouchControlSlot {
  if (!slot || typeof slot !== 'object') return { ...fallback };
  const base: TouchControlSlot = {
    x: clampNumber(typeof slot.x === 'number' ? slot.x : fallback.x, 0.04, 0.96),
    y: clampNumber(typeof slot.y === 'number' ? slot.y : fallback.y, 0.06, 0.94),
    scale: clampNumber(
      typeof slot.scale === 'number' ? slot.scale : fallback.scale,
      TOUCH_CONTROL_SCALE_MIN,
      TOUCH_CONTROL_SCALE_MAX
    ),
  };
  if (
    (slot.anchorX === 'left' || slot.anchorX === 'right') &&
    (slot.anchorY === 'top' || slot.anchorY === 'bottom') &&
    typeof slot.offsetX === 'number' &&
    Number.isFinite(slot.offsetX) &&
    typeof slot.offsetY === 'number' &&
    Number.isFinite(slot.offsetY)
  ) {
    base.anchorX = slot.anchorX;
    base.anchorY = slot.anchorY;
    base.offsetX = clampNumber(slot.offsetX, 12, 1400);
    base.offsetY = clampNumber(slot.offsetY, 12, 1200);
  }
  return base;
}

export function loadDungeonTouchLayout(
  vw: number,
  vh: number,
  bottomOffsetPx = 14
): TouchLayoutConfig<DungeonTouchControlId> {
  const defaults = createDungeonPresetLayout('classic', vw, vh, bottomOffsetPx);
  const stored = readRawStored().dungeon;
  if (!stored || !stored.customized || !stored.items) {
    return defaults;
  }
  const items = {} as Record<DungeonTouchControlId, TouchControlSlot>;
  for (const id of DUNGEON_CONTROL_ORDER) {
    items[id] = sanitizeSlot(stored.items[id], defaults.items[id]);
  }
  return {
    version: 1,
    opacity: clampNumber(
      typeof stored.opacity === 'number' ? stored.opacity : defaults.opacity,
      TOUCH_CONTROL_OPACITY_MIN,
      TOUCH_CONTROL_OPACITY_MAX
    ),
    customized: true,
    items,
  };
}

export function loadDormTouchLayout(
  vw: number,
  vh: number,
  bottomOffsetPx = 88
): TouchLayoutConfig<DormTouchControlId> {
  const defaults = createDormPresetLayout('classic', vw, vh, bottomOffsetPx);
  const stored = readRawStored().dorm;
  if (!stored || !stored.customized || !stored.items) {
    return defaults;
  }
  const items = {} as Record<DormTouchControlId, TouchControlSlot>;
  for (const id of DORM_CONTROL_ORDER) {
    items[id] = sanitizeSlot(stored.items[id], defaults.items[id]);
  }
  return {
    version: 1,
    opacity: clampNumber(
      typeof stored.opacity === 'number' ? stored.opacity : defaults.opacity,
      TOUCH_CONTROL_OPACITY_MIN,
      TOUCH_CONTROL_OPACITY_MAX
    ),
    customized: true,
    items,
  };
}

export function saveTouchLayout(
  mode: 'dungeon',
  layout: TouchLayoutConfig<DungeonTouchControlId>
): void;
export function saveTouchLayout(
  mode: 'dorm',
  layout: TouchLayoutConfig<DormTouchControlId>
): void;
export function saveTouchLayout(
  mode: TouchLayoutMode,
  layout: TouchLayoutConfig<DungeonTouchControlId> | TouchLayoutConfig<DormTouchControlId>
): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readRawStored();
    if (mode === 'dungeon') {
      existing.dungeon = layout as TouchLayoutConfig<DungeonTouchControlId>;
    } else {
      existing.dorm = layout as TouchLayoutConfig<DormTouchControlId>;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
    window.dispatchEvent(new CustomEvent(LAYOUT_CHANGE_EVENT, { detail: { mode } }));
  } catch {
    // Ignore private-mode storage errors
  }
}

export function resetTouchLayoutStorage(mode: TouchLayoutMode): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readRawStored();
    if (mode === 'dungeon') {
      delete existing.dungeon;
    } else {
      delete existing.dorm;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
    window.dispatchEvent(new CustomEvent(LAYOUT_CHANGE_EVENT, { detail: { mode } }));
  } catch {
    // Ignore storage errors
  }
}

export function subscribeTouchLayoutChanges(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(LAYOUT_CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(LAYOUT_CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
