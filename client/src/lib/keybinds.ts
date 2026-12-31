export type DungeonActionId =
  | 'moveLeft'
  | 'moveRight'
  | 'up'
  | 'down'
  | 'jump'
  | 'attack'
  | 'dash'
  | 'spell'
  | 'heal'
  | 'interact';

/**
 * Normalized input code supporting both keyboard keys (e.g. 'a', ' ', 'shift', 'arrowleft')
 * and mouse buttons ('mouse0' left, 'mouse1' middle, 'mouse2' right, 'mouse3'/'mouse4' side buttons).
 */
export type InputCode = string;

export type KeybindSlots = [InputCode | null, InputCode | null];
export type KeybindMap = Record<DungeonActionId, KeybindSlots>;
export type Keybinds = KeybindMap;

export type KeybindPresetId = 'classic_wasd' | 'arrows_zxc' | 'compact_home';

export interface KeybindPreset {
  id: KeybindPresetId;
  name: string;
  summary: string;
  binds: KeybindMap;
}

export interface KeybindConflict {
  code: InputCode;
  actions: DungeonActionId[];
}

export interface ActionMeta {
  id: DungeonActionId;
  label: string;
  emoji: string;
  desc: string;
  allowHold?: boolean;
}

export const DUNGEON_ACTIONS: ActionMeta[] = [
  { id: 'attack', label: '武器攻击 / 连射', emoji: '✦', desc: '朝鼠标光标方向攻击（长按可连射）', allowHold: true },
  { id: 'dash', label: '暗影冲刺', emoji: '»', desc: '高速无敌闪避位移，可穿越弹幕、敌人与陷阱' },
  { id: 'spell', label: '灵魂冲击波', emoji: '★', desc: '消耗 25 灵魂向光标发射强力穿透波' },
  { id: 'jump', label: '跳跃 / 二段跳', emoji: '▲', desc: '仅空格跳跃与二段跳（上下键不触发跳跃）' },
  { id: 'moveLeft', label: '向左移动', emoji: '←', desc: '角色向左奔跑', allowHold: true },
  { id: 'moveRight', label: '向右移动', emoji: '→', desc: '角色向右奔跑', allowHold: true },
  { id: 'up', label: '向上 / 仰视 / 升龙', emoji: '↑', desc: '站立长按向上观察视野；按住+攻击触发升龙挑空斩', allowHold: true },
  { id: 'down', label: '向下 / 俯视 / 下劈', emoji: '↓', desc: '站立长按向下观察陷阱；空中按住+攻击下劈/下砸；下+空格下平台', allowHold: true },
  { id: 'heal', label: '凝聚灵魂回血', emoji: '+', desc: '消耗 33 灵魂恢复 1 格面具生命' },
  { id: 'interact', label: '交互 / 长椅休息', emoji: '◆', desc: '在长椅旁坐下回满状态并存档' },
];

export const DEFAULT_KEYBINDS: KeybindMap = {
  moveLeft: ['a', 'arrowleft'],
  moveRight: ['d', 'arrowright'],
  up: ['w', 'arrowup'],
  down: ['s', 'arrowdown'],
  jump: [' ', null],
  attack: ['mouse0', 'j'],
  dash: ['shift', 'k'],
  spell: ['mouse2', 'u'],
  heal: ['q', 'h'],
  interact: ['e', 'f'],
};

/**
 * Popular action-game preset: Right-Click to Dash, U/Q/Middle-Click for Soul Blast!
 */
export const PRESET_RIGHT_CLICK_DASH: KeybindMap = {
  ...DEFAULT_KEYBINDS,
  dash: ['mouse2', 'shift'],
  spell: ['q', 'u'],
  heal: ['r', 'h'],
};

/**
 * Curated ergonomic keybind presets (all conflict-free and clear of reserved 1-6 / F1-F12 / Escape / Meta keys).
 */
export const KEYBIND_PRESETS: readonly KeybindPreset[] = [
  {
    id: 'classic_wasd',
    name: '经典 WASD + 鼠键',
    summary: 'WASD / 方向键移动，空格跳跃，鼠标左键 / J 攻击，Shift / K 冲刺，鼠标右键 / U 魂波，Q / H 回血，E / F 交互',
    binds: {
      moveLeft: ['a', 'arrowleft'],
      moveRight: ['d', 'arrowright'],
      up: ['w', 'arrowup'],
      down: ['s', 'arrowdown'],
      jump: [' ', null],
      attack: ['mouse0', 'j'],
      dash: ['shift', 'k'],
      spell: ['mouse2', 'u'],
      heal: ['q', 'h'],
      interact: ['e', 'f'],
    },
  },
  {
    id: 'arrows_zxc',
    name: '经典方向键 + ZXC',
    summary: '右手方向键走位，左手 Z 跳跃、X 攻击、C / Shift 冲刺、A 魂波、S 回血、D / Enter 交互，纯键盘动作手感',
    binds: {
      moveLeft: ['arrowleft', null],
      moveRight: ['arrowright', null],
      up: ['arrowup', null],
      down: ['arrowdown', null],
      jump: ['z', ' '],
      attack: ['x', 'mouse0'],
      dash: ['c', 'shift'],
      spell: ['a', 'mouse2'],
      heal: ['s', 'q'],
      interact: ['d', 'enter'],
    },
  },
  {
    id: 'compact_home',
    name: '紧凑主行 WASD + JKL',
    summary: '双手自然停放主键盘行：WASD 移动、空格跳跃、J / 左键攻击、K / 右键冲刺、I / Q 魂波、O / H 回血、E / U 交互',
    binds: {
      moveLeft: ['a', 'arrowleft'],
      moveRight: ['d', 'arrowright'],
      up: ['w', 'arrowup'],
      down: ['s', 'arrowdown'],
      jump: [' ', null],
      attack: ['j', 'mouse0'],
      dash: ['k', 'mouse2'],
      spell: ['i', 'q'],
      heal: ['o', 'h'],
      interact: ['e', 'u'],
    },
  },
];

export function getKeybindPreset(presetId: KeybindPresetId): KeybindPreset {
  return KEYBIND_PRESETS.find((preset) => preset.id === presetId) ?? KEYBIND_PRESETS[0];
}

const STORAGE_KEY = 'dongdong_dungeon_keybinds_v1';
export const KEYBINDS_CHANGED_EVENT = 'dongdong:keybinds-changed';

let memoryOverrideActive = false;
let memoryKeybinds: KeybindMap | null = null;
let keybindCacheInvalidationBound = false;

const handleKeybindStorageInvalidation = (ev: StorageEvent) => {
  try {
    if (ev.storageArea && ev.storageArea !== window.localStorage) {
      return;
    }
  } catch {
    return;
  }
  if (!ev.key || ev.key === STORAGE_KEY) {
    invalidateKeybindsMemoryFallback();
  }
};

const handleKeybindSlotInvalidation = () => {
  invalidateKeybindsMemoryFallback();
};

function detachKeybindCacheInvalidationListeners(): void {
  if (!keybindCacheInvalidationBound) return;
  keybindCacheInvalidationBound = false;
  if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
    window.removeEventListener('storage', handleKeybindStorageInvalidation);
    window.removeEventListener('furrytown:save-slot-changed', handleKeybindSlotInvalidation);
  }
}

export function invalidateKeybindsMemoryFallback(): void {
  memoryOverrideActive = false;
  memoryKeybinds = null;
  detachKeybindCacheInvalidationListeners();
}

function ensureKeybindCacheInvalidationListeners(): void {
  if (
    keybindCacheInvalidationBound ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return;
  }
  keybindCacheInvalidationBound = true;
  window.addEventListener('storage', handleKeybindStorageInvalidation);
  window.addEventListener('furrytown:save-slot-changed', handleKeybindSlotInvalidation);
}

const RESERVED_INPUT_CODES = new Set<string>([
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  'f1',
  'f2',
  'f3',
  'f4',
  'f5',
  'f6',
  'f7',
  'f8',
  'f9',
  'f10',
  'f11',
  'f12',
  'escape',
  'meta',
  'os',
  'unidentified',
  'dead',
  'process',
]);

const FALLBACK_INPUT_CODES: readonly InputCode[] = [
  'a', 'd', 'w', 's', ' ', 'mouse0', 'j', 'shift', 'k', 'mouse2', 'u', 'q', 'h', 'e', 'f',
  'arrowleft', 'arrowright', 'arrowup', 'arrowdown',
  'z', 'x', 'c', 'v', 'b', 'n', 'm', 'g', 'r', 't', 'y', 'i', 'o', 'p', 'l',
  'enter', 'tab', 'mouse1', 'mouse3', 'mouse4',
];

const ALLOWED_NAMED_INPUT_CODES = new Set<string>([
  'shift',
  'enter',
  'tab',
  'backspace',
  'delete',
  'insert',
  'home',
  'end',
  'pageup',
  'pagedown',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
]);

function isValidInputCode(code: string): boolean {
  if (code.length === 1) {
    const cp = code.charCodeAt(0);
    return cp >= 0x20 && cp <= 0x7e;
  }
  return /^mouse[0-4]$/.test(code) || ALLOWED_NAMED_INPUT_CODES.has(code);
}

function sanitizeStoredInputCode(raw: unknown): InputCode | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw === ' ' ? ' ' : raw.trim().toLowerCase();
  if (
    !normalized ||
    RESERVED_INPUT_CODES.has(normalized) ||
    /^f([1-9]|1[0-2])$/.test(normalized) ||
    !isValidInputCode(normalized)
  ) {
    return null;
  }
  return normalized;
}

export function cloneKeybinds(map: KeybindMap): KeybindMap {
  const out = {} as KeybindMap;
  const safeMap = map && typeof map === 'object' ? map : null;
  for (const a of DUNGEON_ACTIONS) {
    const slots =
      safeMap &&
      Object.prototype.hasOwnProperty.call(safeMap, a.id) &&
      Array.isArray(safeMap[a.id])
        ? safeMap[a.id]
        : DEFAULT_KEYBINDS[a.id];
    out[a.id] = [slots[0] ?? null, slots[1] ?? null];
  }
  return out;
}

function sanitizeKeybindMap(
  input: unknown,
  options?: { migrateLegacyUp?: boolean },
): KeybindMap {
  const merged = cloneKeybinds(DEFAULT_KEYBINDS);

  if (input && typeof input === 'object' && !Array.isArray(input)) {
    const record = input as Record<string, unknown>;

    for (const a of DUNGEON_ACTIONS) {
      const entry = Object.prototype.hasOwnProperty.call(record, a.id)
        ? record[a.id]
        : undefined;
      if (Array.isArray(entry)) {
        merged[a.id] = [
          sanitizeStoredInputCode(entry[0]),
          sanitizeStoredInputCode(entry[1]),
        ];
      }
    }

    // Auto-migrate legacy saved keybinds where 'w' was secondary jump:
    // Space is now strictly Jump, while W / ArrowUp are dedicated to Up (Peek / Uppercut)!
    if (
      options?.migrateLegacyUp &&
      (!Object.prototype.hasOwnProperty.call(record, 'up') || !record.up)
    ) {
      merged.up = ['w', 'arrowup'];
      if (merged.jump[0] === 'w' || merged.jump[0] === 'arrowup') merged.jump[0] = ' ';
      if (merged.jump[1] === 'w' || merged.jump[1] === 'arrowup') merged.jump[1] = null;
    }
  }

  // Deduplicate across all actions and within [primary, secondary] slots (first-seen wins),
  // then promote slot 1 to slot 0 if slot 0 is null.
  const claimed = new Set<InputCode>();
  for (const a of DUNGEON_ACTIONS) {
    const slots = merged[a.id];
    for (let i = 0; i < 2; i++) {
      const code = slots[i];
      if (code !== null) {
        if (claimed.has(code)) {
          slots[i] = null;
        } else {
          claimed.add(code);
        }
      }
    }
    if (slots[0] === null && slots[1] !== null) {
      slots[0] = slots[1];
      slots[1] = null;
    }
  }

  // Ensure no action ends up [null, null] by restoring the first non-colliding
  // default binding from DEFAULT_KEYBINDS (or a safe unclaimed fallback if all defaults are claimed).
  for (const a of DUNGEON_ACTIONS) {
    const slots = merged[a.id];
    if (slots[0] === null && slots[1] === null) {
      let restored: InputCode | null = null;
      for (const candidate of DEFAULT_KEYBINDS[a.id]) {
        if (candidate !== null && !claimed.has(candidate)) {
          restored = candidate;
          break;
        }
      }
      if (restored === null) {
        for (const candidate of FALLBACK_INPUT_CODES) {
          if (!claimed.has(candidate)) {
            restored = candidate;
            break;
          }
        }
      }
      if (restored !== null) {
        slots[0] = restored;
        claimed.add(restored);
      }
    }
  }

  return merged;
}

export function loadKeybinds(): KeybindMap {
  if (memoryOverrideActive && memoryKeybinds) {
    return cloneKeybinds(memoryKeybinds);
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return sanitizeKeybindMap(parsed, { migrateLegacyUp: true });
      }
    }
  } catch {
    // ignore storage errors
  }
  return cloneKeybinds(DEFAULT_KEYBINDS);
}

export function saveKeybinds(map: KeybindMap) {
  const saved = sanitizeKeybindMap(map);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    invalidateKeybindsMemoryFallback();
  } catch {
    // Retain user's bindings in-session when localStorage quota is exceeded or blocked
    memoryOverrideActive = true;
    memoryKeybinds = cloneKeybinds(saved);
    ensureKeybindCacheInvalidationListeners();
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent<KeybindMap>(KEYBINDS_CHANGED_EVENT, {
          detail: cloneKeybinds(saved),
        }),
      );
    } catch {
      // ignore event dispatch errors in restricted environments
    }
  }
}

export function normalizeKeyboardEvent(e: KeyboardEvent): InputCode | null {
  const k = e.key.toLowerCase();
  if (k === 'escape' || k === 'unidentified' || k === 'dead' || k === 'process') {
    return null;
  }
  // Ignore number keys 1-6 reserved for weapon hotbar and function keys F1-F12
  if (['1', '2', '3', '4', '5', '6'].includes(k) || /^f([1-9]|1[0-2])$/.test(k)) {
    return null;
  }
  if (k === ' ' || e.code === 'Space') return ' ';
  if (k === 'shift') return 'shift';
  if (k === 'meta' || k === 'os' || RESERVED_INPUT_CODES.has(k)) return null;
  return isValidInputCode(k) ? k : null;
}

export function normalizeMouseButton(button: number): InputCode | null {
  if (Number.isInteger(button) && button >= 0 && button <= 4) {
    return `mouse${button}`;
  }
  return null;
}

export function formatInputCode(code: InputCode | null): string {
  if (typeof code !== 'string' || !code) return '未绑定';
  switch (code) {
    case 'mouse0':
      return '鼠标左键';
    case 'mouse1':
      return '鼠标中键';
    case 'mouse2':
      return '鼠标右键';
    case 'mouse3':
      return '鼠标侧键1';
    case 'mouse4':
      return '鼠标侧键2';
    case ' ':
      return '空格';
    case 'shift':
      return 'Shift';
    case 'control':
      return 'Ctrl';
    case 'alt':
      return 'Alt';
    case 'tab':
      return 'Tab';
    case 'enter':
      return 'Enter';
    case 'backspace':
      return 'Backspace';
    case 'arrowup':
      return '↑';
    case 'arrowdown':
      return '↓';
    case 'arrowleft':
      return '←';
    case 'arrowright':
      return '→';
    default:
      return code.length === 1 ? code.toUpperCase() : code;
  }
}

export function getActionShortLabel(map: KeybindMap, actionId: DungeonActionId): string {
  const slots =
    map &&
    typeof map === 'object' &&
    Object.prototype.hasOwnProperty.call(map, actionId) &&
    Array.isArray(map[actionId])
      ? map[actionId]
      : null;
  const [p, s] = slots ?? [null, null];
  if (p && s) return `${formatInputCode(p)}/${formatInputCode(s)}`;
  if (p) return formatInputCode(p);
  if (s) return formatInputCode(s);
  return '未绑定';
}

export function getActionPrimaryLabel(map: KeybindMap, actionId: DungeonActionId): string {
  const slots =
    map &&
    typeof map === 'object' &&
    Object.prototype.hasOwnProperty.call(map, actionId) &&
    Array.isArray(map[actionId])
      ? map[actionId]
      : null;
  const [p, s] = slots ?? [null, null];
  return formatInputCode(p ?? s);
}

export function isActionInSet(
  map: KeybindMap,
  actionId: DungeonActionId,
  inputSet: Set<InputCode>
): boolean {
  if (
    !map ||
    typeof map !== 'object' ||
    !Object.prototype.hasOwnProperty.call(map, actionId) ||
    !Array.isArray(map[actionId])
  ) {
    return false;
  }
  const slots = map[actionId];
  return (
    (slots[0] !== null && slots[0] !== undefined && inputSet.has(slots[0])) ||
    (slots[1] !== null && slots[1] !== undefined && inputSet.has(slots[1]))
  );
}

/**
 * Rebinds a single slot of an action. If another action already uses `newCode`,
 * removes `newCode` from that conflicting action (or swaps `oldCode` in if it would become empty).
 * Never leaves any action with `[null, null]` — returns `blockedBy` instead if a conflict
 * would wipe another action's only remaining key and cannot be swapped cleanly.
 */
export function rebindAction(
  map: KeybindMap,
  actionId: DungeonActionId,
  slotIndex: 0 | 1,
  newCode: InputCode | null
): {
  next: KeybindMap;
  conflictLabel: string | null;
  blockedBy?: DungeonActionId;
} {
  if (slotIndex !== 0 && slotIndex !== 1) {
    return {
      next: cloneKeybinds(map),
      conflictLabel: null,
    };
  }

  let normalizedCode: InputCode | null = null;
  if (newCode !== null) {
    normalizedCode = sanitizeStoredInputCode(newCode);
    if (normalizedCode === null) {
      return {
        next: cloneKeybinds(map),
        conflictLabel: null,
      };
    }
  }

  const next = cloneKeybinds(map);
  if (!Object.prototype.hasOwnProperty.call(next, actionId)) {
    return {
      next,
      conflictLabel: null,
    };
  }
  const oldCode = next[actionId][slotIndex];
  const otherSlot: 0 | 1 = slotIndex === 0 ? 1 : 0;
  let conflictLabel: string | null = null;

  if (normalizedCode === null) {
    // Prevent clearing the only remaining binding on this action
    if (next[actionId][otherSlot] === null) {
      return {
        next: cloneKeybinds(map),
        conflictLabel: null,
        blockedBy: actionId,
      };
    }
  } else {
    // Check conflicts with other actions before mutating so we never leave any action [null, null]
    for (const meta of DUNGEON_ACTIONS) {
      if (meta.id === actionId) continue;
      const slots = next[meta.id];
      for (let i = 0; i < 2; i++) {
        if (slots[i] === normalizedCode) {
          const remaining = slots[i === 0 ? 1 : 0];
          if (remaining === null && oldCode === null) {
            return {
              next: cloneKeybinds(map),
              conflictLabel: meta.label,
              blockedBy: meta.id,
            };
          }
        }
      }
    }

    // Prevent duplicate within the same action's other slot
    if (next[actionId][otherSlot] === normalizedCode) {
      next[actionId][otherSlot] = oldCode;
    }

    // Resolve conflicts with other actions cleanly
    for (const meta of DUNGEON_ACTIONS) {
      if (meta.id === actionId) continue;
      const slots = next[meta.id];
      for (let i = 0; i < 2; i++) {
        if (slots[i] === normalizedCode) {
          conflictLabel = meta.label;
          const remaining = slots[i === 0 ? 1 : 0];
          if (remaining !== null) {
            // Other action still has another valid key — promote remaining to slot 0 if needed
            slots[0] = remaining;
            slots[1] = null;
          } else {
            // Swap our non-null oldCode into that action so it isn't left unplayable
            slots[i] = oldCode;
          }
        }
      }
    }
  }

  next[actionId][slotIndex] = normalizedCode;
  // Keep primary slot populated if secondary has a value and primary is null
  if (next[actionId][0] === null && next[actionId][1] !== null) {
    next[actionId][0] = next[actionId][1];
    next[actionId][1] = null;
  }

  return { next, conflictLabel };
}

/**
 * Applies a named ergonomic preset, persists it to localStorage, and returns a fresh cloned KeybindMap.
 */
export function applyKeybindPreset(presetId: KeybindPresetId): KeybindMap {
  const preset = getKeybindPreset(presetId);
  const next = cloneKeybinds(preset.binds);
  saveKeybinds(next);
  return next;
}

/**
 * Detects duplicate key bindings across (or within) actions.
 * Returns an empty array when the binding map is completely conflict-free.
 */
export function detectKeybindConflicts(binds: Partial<KeybindMap>): KeybindConflict[] {
  if (!binds || typeof binds !== 'object') {
    return [];
  }
  const codeToActions = new Map<InputCode, DungeonActionId[]>();

  for (const meta of DUNGEON_ACTIONS) {
    const slots = Object.prototype.hasOwnProperty.call(binds, meta.id)
      ? binds[meta.id]
      : undefined;
    if (!Array.isArray(slots)) continue;
    for (const raw of slots) {
      if (typeof raw !== 'string' || raw.length === 0) continue;
      const code: InputCode = raw === ' ' ? ' ' : raw.toLowerCase();
      const existing = codeToActions.get(code);
      if (existing) {
        existing.push(meta.id);
      } else {
        codeToActions.set(code, [meta.id]);
      }
    }
  }

  const conflicts: KeybindConflict[] = [];
  for (const [code, actions] of codeToActions.entries()) {
    if (actions.length > 1) {
      conflicts.push({ code, actions });
    }
  }
  return conflicts;
}
