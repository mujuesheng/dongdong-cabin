/**
 * Native W3C Gamepad API Engine for 《福瑞小镇》 (Furry Town)
 * Supports Xbox / DualSense / PlayStation / Nintendo Switch / Steam Deck standard controllers,
 * canonical edge-triggered synthetic KeyboardEvent translation for non-direct-input scenes,
 * plus a deterministic `window.__FURRY_VIRTUAL_GAMEPAD__` test override hook.
 */

import { hasCachedVisibleDialog } from './externalDialogTracker';

export const GAMEPAD_CONNECTION_EVENT = 'furrytown:gamepad-connection';

export type GamepadLayout = 'xbox' | 'playstation' | 'switch' | 'generic';

export interface ConnectedGamepadInfo {
  connected: boolean;
  name: string;
  layout: GamepadLayout;
}

export type GamepadButtonAction =
  | 'confirm'   // A / Cross (button 0)
  | 'cancel'    // B / Circle (button 1)
  | 'attack'    // X / Square (button 2)
  | 'spell'     // Y / Triangle (button 3)
  | 'lb'        // LB / L1 (button 4)
  | 'rb'        // RB / R1 (button 5)
  | 'lt'        // LT / L2 (button 6)
  | 'rt'        // RT / R2 (button 7)
  | 'select'    // Back / Share (button 8)
  | 'start'     // Start / Options (button 9)
  | 'dpadUp'    // D-pad Up (button 12)
  | 'dpadDown'  // D-pad Down (button 13)
  | 'dpadLeft'  // D-pad Left (button 14)
  | 'dpadRight';// D-pad Right (button 15)

export interface GamepadSnapshot {
  connected: boolean;
  padName: string;
  moveX: number; // -1..1 deadzone-filtered left stick or dpad
  moveY: number; // -1..1
  aimX: number;  // right stick X (-1..1)
  aimY: number;  // right stick Y (-1..1)
  held: Record<GamepadButtonAction, boolean>;
  justPressed: Record<GamepadButtonAction, boolean>;
  /** Auto-repeating UI navigation edges (initial 320ms delay, 120ms repeat) */
  navUp: boolean;
  navDown: boolean;
  navLeft: boolean;
  navRight: boolean;
}

export interface GamepadConnectionInfo extends ConnectedGamepadInfo {
  padName: string;
}

export interface GamepadFrameSubscribeOptions {
  claimDirectInput?: boolean;
}

export interface VirtualGamepadState {
  connected?: boolean;
  name?: string;
  moveX?: number;
  moveY?: number;
  aimX?: number;
  aimY?: number;
  buttons?: Partial<Record<GamepadButtonAction, boolean>>;
}

declare global {
  interface Window {
    __FURRY_VIRTUAL_GAMEPAD__?: VirtualGamepadState;
  }
}

export const STICK_DEADZONE = 0.22;
export const SYNTH_STICK_DEADZONE = 0.28;
export const TRIGGER_THRESHOLD = 0.35;
const NAV_AXIS_THRESHOLD = 0.5;
const NAV_INITIAL_DELAY_MS = 320;
const NAV_REPEAT_INTERVAL_MS = 120;
const CONNECTION_WATCH_INTERVAL_MS = 250;

interface KeyDescriptor {
  key: string;
  code: string;
}

export function detectGamepadLayout(id: string): GamepadLayout {
  const lower = (id || '').toLowerCase();
  if (/dualsense|dualshock|sony|054c|playstation/.test(lower)) {
    return 'playstation';
  }
  if (/nintendo|pro controller|joy-con|057e/.test(lower)) {
    return 'switch';
  }
  if (/xbox|xinput|microsoft|045e/.test(lower)) {
    return 'xbox';
  }
  return 'generic';
}

function isEditableElementFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  const tag = active.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    active.isContentEditable
  );
}

const NON_BLOCKING_OVERLAY_SELECTOR = '[aria-modal="false"]';

function isUiOverlayActive(): boolean {
  if (typeof document === 'undefined') return false;
  if (
    hasCachedVisibleDialog({
      includePxModal: true,
      excludeSelector: NON_BLOCKING_OVERLAY_SELECTOR,
    })
  ) {
    return true;
  }
  const extraOverlays = document.querySelectorAll<HTMLElement>(
    '[data-gamepad-scope="modal"], [data-title-screen]',
  );
  for (const el of extraOverlays) {
    if (
      !el.isConnected ||
      el.hidden ||
      el.closest('[aria-hidden="true"], [inert], [hidden]')
    ) {
      continue;
    }
    if (el.getClientRects().length === 0) continue;
    const style = window.getComputedStyle(el);
    if (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.visibility !== 'collapse' &&
      Number.parseFloat(style.opacity || '1') > 0.01
    ) {
      return true;
    }
  }
  return false;
}

function isRawButtonDown(pad: Gamepad, index: number, analogThreshold = 0.5): boolean {
  const btn = pad.buttons?.[index];
  if (!btn) return false;
  if (index === 6 || index === 7) {
    if (typeof btn.value === 'number' && btn.value > 0) {
      return btn.value >= TRIGGER_THRESHOLD;
    }
    return Boolean(btn.pressed);
  }
  return Boolean(btn.pressed || (typeof btn.value === 'number' && btn.value >= analogThreshold));
}

const ALL_BUTTON_ACTIONS: readonly GamepadButtonAction[] = [
  'confirm',
  'cancel',
  'attack',
  'spell',
  'lb',
  'rb',
  'lt',
  'rt',
  'select',
  'start',
  'dpadUp',
  'dpadDown',
  'dpadLeft',
  'dpadRight',
] as const;

const STANDARD_BUTTON_INDEX: Record<GamepadButtonAction, number> = {
  confirm: 0,
  cancel: 1,
  attack: 2,
  spell: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  select: 8,
  start: 9,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
};

type NavDir = 'up' | 'down' | 'left' | 'right';

interface NavRepeatState {
  held: boolean;
  nextRepeatAt: number;
}

function createButtonRecord(initial = false): Record<GamepadButtonAction, boolean> {
  return {
    confirm: initial,
    cancel: initial,
    attack: initial,
    spell: initial,
    lb: initial,
    rb: initial,
    lt: initial,
    rt: initial,
    select: initial,
    start: initial,
    dpadUp: initial,
    dpadDown: initial,
    dpadLeft: initial,
    dpadRight: initial,
  };
}

function createEmptySnapshot(): GamepadSnapshot {
  return {
    connected: false,
    padName: '',
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    held: createButtonRecord(false),
    justPressed: createButtonRecord(false),
    navUp: false,
    navDown: false,
    navLeft: false,
    navRight: false,
  };
}

function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone = STICK_DEADZONE,
): [number, number] {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const mag = Math.hypot(x, y);
  if (mag <= deadzone || mag === 0) return [0, 0];
  const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
  const nx = (x / mag) * scaled;
  const ny = (y / mag) * scaled;
  return [
    Math.max(-1, Math.min(1, nx)),
    Math.max(-1, Math.min(1, ny)),
  ];
}

let activePadIndex: number | null = null;

function hasNativePadActivity(pad: Gamepad): boolean {
  const buttons = pad.buttons ?? [];
  for (let i = 0; i < buttons.length; i++) {
    if (isRawButtonDown(pad, i)) return true;
  }
  const axes = pad.axes ?? [];
  for (let i = 0; i < Math.min(axes.length, 4); i++) {
    const v = axes[i];
    if (Number.isFinite(v) && Math.abs(v) >= STICK_DEADZONE) {
      return true;
    }
  }
  return false;
}

function readNativeGamepad(): Gamepad | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    activePadIndex = null;
    return null;
  }
  let pads: (Gamepad | null)[];
  try {
    pads = Array.from(navigator.getGamepads() ?? []);
  } catch {
    activePadIndex = null;
    return null;
  }
  const connectedPads: Gamepad[] = [];
  for (const pad of pads) {
    if (pad && pad.connected) {
      connectedPads.push(pad);
    }
  }
  if (connectedPads.length === 0) {
    activePadIndex = null;
    return null;
  }

  const currentPad =
    activePadIndex !== null
      ? connectedPads.find((p) => p.index === activePadIndex) ?? null
      : null;

  if (!currentPad || !hasNativePadActivity(currentPad)) {
    const activeOther = connectedPads.find(
      (p) => p !== currentPad && hasNativePadActivity(p),
    );
    if (activeOther) {
      activePadIndex = activeOther.index;
      return activeOther;
    }
  }

  if (currentPad) {
    return currentPad;
  }

  const chosen =
    connectedPads.find((p) => p.mapping === 'standard') ?? connectedPads[0]!;
  activePadIndex = chosen.index;
  return chosen;
}

function readVirtualGamepad(): VirtualGamepadState | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.__FURRY_VIRTUAL_GAMEPAD__;
}

function hasActiveVirtualGamepad(): boolean {
  const v = readVirtualGamepad();
  return v !== undefined && v.connected !== false;
}

function isButtonPressed(pad: Gamepad, action: GamepadButtonAction): boolean {
  const idx = STANDARD_BUTTON_INDEX[action];
  const btn = pad.buttons?.[idx];
  if (!btn) return false;
  if (action === 'lt' || action === 'rt') {
    // Support both analog triggers (value 0..1 with 0.35 threshold) and digital triggers
    if (typeof btn.value === 'number' && btn.value > 0) {
      return btn.value >= TRIGGER_THRESHOLD;
    }
    return Boolean(btn.pressed);
  }
  return Boolean(btn.pressed || (typeof btn.value === 'number' && btn.value >= 0.5));
}

class GamepadEngine {
  private prevHeld: Record<GamepadButtonAction, boolean> = createButtonRecord(false);
  private navState: Record<NavDir, NavRepeatState> = {
    up: { held: false, nextRepeatAt: 0 },
    down: { held: false, nextRepeatAt: 0 },
    left: { held: false, nextRepeatAt: 0 },
    right: { held: false, nextRepeatAt: 0 },
  };
  private latestSnapshot: GamepadSnapshot = createEmptySnapshot();

  private frameListeners = new Set<(snap: GamepadSnapshot) => void>();
  private connectionListeners = new Set<(info: GamepadConnectionInfo) => void>();

  private rafId: number | null = null;
  private connWatchTimer: number | null = null;
  private nativeEventsBound = false;
  private windowSafetyBound = false;

  // Edge-triggered synthetic keyboard bridge (strictly 0 idle RAF when no gamepad connected)
  private synthStarted = false;
  private synthRafId: number | null = null;
  private heldSynthKeys = new Map<string, KeyDescriptor>();
  private directInputConsumerCount = 0;
  private suppressedUntilRelease = new Set<number>();
  private suppressedActionsUntilRelease = new Set<GamepadButtonAction>();
  private suppressedNavDirsUntilRelease = new Set<NavDir>();
  private suppressEdgesOnNextResume = false;
  private suppressSynthEdgesOnNextResume = false;

  private lastConnected = false;
  private lastConnectedPadName = '';
  private lastConnectedPadIndex: number | null = null;

  private getNow(nowMs?: number): number {
    if (typeof nowMs === 'number' && Number.isFinite(nowMs)) return nowMs;
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  private resolveCurrentConnection(): GamepadConnectionInfo & { padIndex: number | null } {
    const virtual = readVirtualGamepad();
    if (virtual !== undefined) {
      if (virtual.connected === false) {
        return { connected: false, padName: '', name: '', layout: 'generic', padIndex: null };
      }
      const name = typeof virtual.name === 'string' && virtual.name.trim()
        ? virtual.name.trim()
        : 'Virtual Gamepad';
      return {
        connected: true,
        padName: name,
        name,
        layout: detectGamepadLayout(name),
        padIndex: -1,
      };
    }
    const nativePad = readNativeGamepad();
    if (nativePad) {
      const name = nativePad.id?.trim() || 'Standard Gamepad';
      return {
        connected: true,
        padName: name,
        name,
        layout: detectGamepadLayout(name),
        padIndex: nativePad.index,
      };
    }
    return { connected: false, padName: '', name: '', layout: 'generic', padIndex: null };
  }

  private emitConnectionChange(info: GamepadConnectionInfo): void {
    const listeners = Array.from(this.connectionListeners);
    for (const cb of listeners) {
      if (this.connectionListeners.has(cb)) {
        try {
          cb(info);
        } catch (err) {
          console.error('[gamepadEngine] connection subscriber error:', err);
        }
      }
    }
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(
          new CustomEvent<GamepadConnectionInfo>(GAMEPAD_CONNECTION_EVENT, {
            detail: info,
          }),
        );
      } catch {
        // ignore event dispatch errors in restricted environments
      }
    }
  }

  private checkConnectionTransition(
    connected: boolean,
    padName: string,
    padIndex: number | null = null,
    emitIdleOnDisconnect = true,
  ): void {
    if (connected !== this.lastConnected) {
      const prevName = this.lastConnectedPadName;
      this.lastConnected = connected;
      this.clearPrevHeld();
      this.resetNavRepeats();
      this.releaseAllSynthKeys();
      this.suppressedUntilRelease.clear();
      this.suppressedActionsUntilRelease.clear();
      this.suppressedNavDirsUntilRelease.clear();
      if (this.isDocumentVisible() && (this.isDocumentFocused() || hasActiveVirtualGamepad())) {
        this.suppressEdgesOnNextResume = false;
        this.suppressSynthEdgesOnNextResume = false;
      }
      if (connected) {
        this.lastConnectedPadName = padName;
        this.lastConnectedPadIndex = padIndex;
        this.syncWatchers();
        if (this.synthStarted) {
          this.startSynthLoopIfNeeded();
        }
        this.emitConnectionChange({
          connected: true,
          padName,
          name: padName,
          layout: detectGamepadLayout(padName),
        });
      } else {
        const departedName = prevName || padName || 'Standard Gamepad';
        this.lastConnectedPadName = '';
        this.lastConnectedPadIndex = null;
        if (emitIdleOnDisconnect && this.latestSnapshot.connected) {
          this.emitDisconnectedIdleSnapshot();
        }
        this.syncWatchers();
        this.emitConnectionChange({
          connected: false,
          padName: departedName,
          name: departedName,
          layout: detectGamepadLayout(departedName),
        });
      }
      return;
    }
    const padIdChanged = Boolean(padName) && padName !== this.lastConnectedPadName;
    const padIndexChanged =
      padIndex !== null &&
      this.lastConnectedPadIndex !== null &&
      padIndex !== this.lastConnectedPadIndex;
    if (connected && (padIdChanged || padIndexChanged)) {
      if (padName) this.lastConnectedPadName = padName;
      if (padIndex !== null) this.lastConnectedPadIndex = padIndex;
      this.clearPrevHeld();
      this.resetNavRepeats();
      this.releaseAllSynthKeys();
      this.suppressedUntilRelease.clear();
      this.suppressedActionsUntilRelease.clear();
      this.suppressedNavDirsUntilRelease.clear();
      if (this.isDocumentVisible() && (this.isDocumentFocused() || hasActiveVirtualGamepad())) {
        this.suppressEdgesOnNextResume = false;
        this.suppressSynthEdgesOnNextResume = false;
      }
      if (this.synthStarted) {
        this.startSynthLoopIfNeeded();
      }
      const resolvedName = padName || this.lastConnectedPadName;
      this.emitConnectionChange({
        connected: true,
        padName: resolvedName,
        name: resolvedName,
        layout: detectGamepadLayout(resolvedName),
      });
    } else if (connected && this.lastConnectedPadIndex === null && padIndex !== null) {
      this.lastConnectedPadIndex = padIndex;
    }
  }

  private stepNavRepeat(dir: NavDir, active: boolean, now: number): boolean {
    const st = this.navState[dir];
    if (!active) {
      this.suppressedNavDirsUntilRelease.delete(dir);
      st.held = false;
      st.nextRepeatAt = 0;
      return false;
    }
    if (this.suppressedNavDirsUntilRelease.has(dir)) {
      st.held = false;
      st.nextRepeatAt = 0;
      return false;
    }
    if (!st.held) {
      st.held = true;
      st.nextRepeatAt = now + NAV_INITIAL_DELAY_MS;
      return true;
    }
    if (now >= st.nextRepeatAt) {
      st.nextRepeatAt = now + NAV_REPEAT_INTERVAL_MS;
      return true;
    }
    return false;
  }

  private clearPrevHeld(): void {
    for (const action of ALL_BUTTON_ACTIONS) {
      this.prevHeld[action] = false;
    }
  }

  public resetNavRepeats(): void {
    this.navState.up.held = false;
    this.navState.up.nextRepeatAt = 0;
    this.navState.down.held = false;
    this.navState.down.nextRepeatAt = 0;
    this.navState.left.held = false;
    this.navState.left.nextRepeatAt = 0;
    this.navState.right.held = false;
    this.navState.right.nextRepeatAt = 0;
  }

  public suppressHeldGamepadNavUntilRelease(): void {
    const snap = this.latestSnapshot;
    const activeDirs: Array<[NavDir, boolean]> = [
      ['up', this.navState.up.held || snap.held.dpadUp || snap.moveY <= -NAV_AXIS_THRESHOLD],
      ['down', this.navState.down.held || snap.held.dpadDown || snap.moveY >= NAV_AXIS_THRESHOLD],
      ['left', this.navState.left.held || snap.held.dpadLeft || snap.moveX <= -NAV_AXIS_THRESHOLD],
      ['right', this.navState.right.held || snap.held.dpadRight || snap.moveX >= NAV_AXIS_THRESHOLD],
    ];
    for (const [dir, isActive] of activeDirs) {
      if (isActive) {
        this.suppressedNavDirsUntilRelease.add(dir);
      }
    }
    this.resetNavRepeats();
  }

  public getConnectedGamepadName(): string | null {
    const info = this.resolveCurrentConnection();
    return info.connected ? info.padName : null;
  }

  public getConnectedGamepadInfo(): ConnectedGamepadInfo {
    const info = this.resolveCurrentConnection();
    return {
      connected: info.connected,
      name: info.name,
      layout: info.layout,
    };
  }

  private dispatchSyntheticKey(type: 'keydown' | 'keyup', desc: KeyDescriptor): void {
    if (typeof window === 'undefined') return;
    try {
      window.dispatchEvent(
        new KeyboardEvent(type, {
          key: desc.key,
          code: desc.code,
          bubbles: true,
          cancelable: true,
        }),
      );
    } catch {
      // ignore synthetic event dispatch errors
    }
  }

  private releaseAllSynthKeys = (): void => {
    if (this.heldSynthKeys.size === 0) return;
    const entries = Array.from(this.heldSynthKeys.entries());
    this.heldSynthKeys.clear();
    for (const [, desc] of entries) {
      this.dispatchSyntheticKey('keyup', desc);
    }
  };

  private emitDisconnectedIdleSnapshot(): void {
    this.clearPrevHeld();
    this.resetNavRepeats();
    const idleSnap = createEmptySnapshot();
    this.latestSnapshot = idleSnap;
    const listeners = Array.from(this.frameListeners);
    for (const cb of listeners) {
      if (this.frameListeners.has(cb)) {
        try {
          cb(idleSnap);
        } catch (err) {
          console.error('[gamepadEngine] frame subscriber error:', err);
        }
      }
    }
  }

  private suppressCurrentlyPressedRawButtons(fallbackPad?: Gamepad | null): void {
    const pads: Gamepad[] = [];
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      try {
        for (const p of Array.from(navigator.getGamepads() ?? [])) {
          if (p && p.connected) {
            pads.push(p);
          }
        }
      } catch {
        // fall back to fallbackPad below
      }
    }
    if (pads.length === 0 && fallbackPad) {
      pads.push(fallbackPad);
    }
    for (const p of pads) {
      const btnCount = Math.max(16, p.buttons?.length ?? 0);
      for (let i = 0; i < btnCount; i++) {
        if (isRawButtonDown(p, i)) {
          this.suppressedUntilRelease.add(i);
        }
      }
    }
  }

  private isDocumentVisible(): boolean {
    return typeof document === 'undefined' || (!document.hidden && document.visibilityState === 'visible');
  }

  private isDocumentFocused(): boolean {
    if (typeof document === 'undefined') return true;
    if (typeof document.hasFocus !== 'function') return true;
    return document.hasFocus();
  }

  private handleWindowBlur = (): void => {
    this.releaseAllSynthKeys();
    const pad = readNativeGamepad();
    if (pad) {
      this.suppressCurrentlyPressedRawButtons(pad);
    }
    this.suppressSynthEdgesOnNextResume = true;
    if (!hasActiveVirtualGamepad()) {
      this.suppressEdgesOnNextResume = true;
      if (this.latestSnapshot.connected) {
        this.emitDisconnectedIdleSnapshot();
      } else {
        this.clearPrevHeld();
        this.resetNavRepeats();
      }
    }
    this.stopSynthLoop();
    this.syncWatchers();
  };

  private handleWindowFocus = (): void => {
    this.syncWatchers();
    if (this.synthStarted) {
      this.startSynthLoopIfNeeded();
    }
  };

  private handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (!this.isDocumentVisible()) {
      this.releaseAllSynthKeys();
      this.suppressEdgesOnNextResume = true;
      this.suppressSynthEdgesOnNextResume = true;
      if (this.latestSnapshot.connected) {
        this.emitDisconnectedIdleSnapshot();
      } else {
        this.clearPrevHeld();
        this.resetNavRepeats();
      }
      this.stopSynthLoop();
      this.syncWatchers();
    } else {
      this.syncWatchers();
      if (this.synthStarted) {
        this.startSynthLoopIfNeeded();
      }
    }
  };

  private stopSynthLoop(): void {
    if (this.synthRafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.synthRafId);
    }
    this.synthRafId = null;
  }

  private startSynthLoopIfNeeded(): void {
    if (
      !this.synthStarted ||
      this.synthRafId !== null ||
      this.directInputConsumerCount > 0 ||
      typeof window === 'undefined'
    ) {
      return;
    }
    if (!this.isDocumentVisible()) {
      return;
    }
    if (!this.isDocumentFocused()) {
      return;
    }
    if (!readNativeGamepad()) return;
    this.synthRafId = window.requestAnimationFrame(this.synthTick);
  }

  private synthTick = (): void => {
    this.synthRafId = null;

    if (!this.synthStarted) {
      this.releaseAllSynthKeys();
      return;
    }

    if (this.directInputConsumerCount > 0) {
      this.releaseAllSynthKeys();
      return;
    }

    if (!this.isDocumentVisible()) {
      this.releaseAllSynthKeys();
      this.clearPrevHeld();
      this.resetNavRepeats();
      return;
    }

    const pad = readNativeGamepad();
    if (!pad) {
      this.releaseAllSynthKeys();
      this.suppressedUntilRelease.clear();
      this.suppressSynthEdgesOnNextResume = false;
      const info = this.resolveCurrentConnection();
      if (!info.connected) {
        this.checkConnectionTransition(false, this.lastConnectedPadName, null);
      }
      return;
    }

    if (!this.isDocumentFocused()) {
      this.suppressCurrentlyPressedRawButtons(pad);
      this.suppressSynthEdgesOnNextResume = true;
      this.releaseAllSynthKeys();
      return;
    }

    if (isEditableElementFocused() || isUiOverlayActive()) {
      this.suppressCurrentlyPressedRawButtons(pad);
      this.releaseAllSynthKeys();
      if (
        this.synthRafId === null &&
        this.synthStarted &&
        this.directInputConsumerCount === 0 &&
        typeof window !== 'undefined' &&
        this.isDocumentVisible()
      ) {
        this.synthRafId = window.requestAnimationFrame(this.synthTick);
      }
      return;
    }

    if (this.suppressSynthEdgesOnNextResume) {
      this.suppressSynthEdgesOnNextResume = false;
      this.suppressCurrentlyPressedRawButtons(pad);
    }

    for (const idx of Array.from(this.suppressedUntilRelease)) {
      if (!isRawButtonDown(pad, idx)) {
        this.suppressedUntilRelease.delete(idx);
      }
    }
    const isSynthBtnDown = (index: number): boolean =>
      !this.suppressedUntilRelease.has(index) && isRawButtonDown(pad, index);

    const desired = new Map<string, KeyDescriptor>();
    const addKey = (desc: KeyDescriptor) => {
      if (!desired.has(desc.code)) {
        desired.set(desc.code, desc);
      }
    };

    const axisX = Number.isFinite(pad.axes?.[0]) ? pad.axes[0] : 0;
    const axisY = Number.isFinite(pad.axes?.[1]) ? pad.axes[1] : 0;

    // Canonical non-direct-input synthetic key dispatch (decoupled from Dungeon keybind presets;
    // HollowDungeonGame claims direct input and reads custom keybinds directly).
    // Left Stick / D-Pad (12=Up, 13=Down, 14=Left, 15=Right)
    if (axisX <= -SYNTH_STICK_DEADZONE || isSynthBtnDown(14)) {
      addKey({ key: 'a', code: 'KeyA' });
    }
    if (axisX >= SYNTH_STICK_DEADZONE || isSynthBtnDown(15)) {
      addKey({ key: 'd', code: 'KeyD' });
    }
    if (axisY <= -SYNTH_STICK_DEADZONE || isSynthBtnDown(12)) {
      addKey({ key: 'w', code: 'KeyW' });
    }
    if (axisY >= SYNTH_STICK_DEADZONE || isSynthBtnDown(13)) {
      addKey({ key: 's', code: 'KeyS' });
    }

    // Button 0 (A / Cross / Switch B) -> Space (confirm / jump / dialogue advance)
    if (isSynthBtnDown(0)) {
      addKey({ key: ' ', code: 'Space' });
    }
    // Button 1 (B / Circle / Switch A) -> Escape (cancel / back)
    if (isSynthBtnDown(1)) {
      addKey({ key: 'Escape', code: 'Escape' });
    }
    // Button 2 (X / Square / Switch Y) -> KeyJ (attack / passport)
    if (isSynthBtnDown(2)) {
      addKey({ key: 'j', code: 'KeyJ' });
    }
    // Button 3 (Y / Triangle / Switch X) -> KeyE (interact)
    if (isSynthBtnDown(3)) {
      addKey({ key: 'e', code: 'KeyE' });
    }
    // Button 4 (LB / L1 / Switch L) -> KeyQ (heal)
    if (isSynthBtnDown(4)) {
      addKey({ key: 'q', code: 'KeyQ' });
    }
    // Button 6 (LT / L2 / Switch ZL) -> KeyK (spell / secondary skill)
    if (isSynthBtnDown(6)) {
      addKey({ key: 'k', code: 'KeyK' });
    }
    // Button 7 (RT / R2 / Switch ZR) -> ShiftLeft (dash)
    if (isSynthBtnDown(7)) {
      addKey({ key: 'Shift', code: 'ShiftLeft' });
    }
    // Button 8 (Select / Share / Switch -) -> KeyM (world map)
    if (isSynthBtnDown(8)) {
      addKey({ key: 'm', code: 'KeyM' });
    }
    // Button 9 (Start / Options / Switch +) -> Escape (pause / menu)
    if (isSynthBtnDown(9)) {
      addKey({ key: 'Escape', code: 'Escape' });
    }

    // Edge-triggered keyup for released keys
    for (const [code, desc] of Array.from(this.heldSynthKeys.entries())) {
      if (!desired.has(code)) {
        this.heldSynthKeys.delete(code);
        this.dispatchSyntheticKey('keyup', desc);
      }
    }

    // Edge-triggered keydown for newly pressed keys
    for (const [code, desc] of desired.entries()) {
      if (!this.heldSynthKeys.has(code)) {
        this.heldSynthKeys.set(code, desc);
        this.dispatchSyntheticKey('keydown', desc);
      }
    }

    if (
      this.synthRafId === null &&
      this.synthStarted &&
      this.directInputConsumerCount === 0 &&
      typeof window !== 'undefined' &&
      this.isDocumentVisible()
    ) {
      this.synthRafId = window.requestAnimationFrame(this.synthTick);
    }
  };

  public startGamepadEngine(): void {
    if (typeof window === 'undefined') return;
    if (this.synthStarted) {
      this.startSynthLoopIfNeeded();
      return;
    }
    this.synthStarted = true;

    // Start polling ONLY if a native gamepad is already present (0 idle CPU otherwise)
    const nativePad = readNativeGamepad();
    if (nativePad) {
      const name = nativePad.id?.trim() || 'Standard Gamepad';
      this.checkConnectionTransition(true, name, nativePad.index);
      this.startSynthLoopIfNeeded();
    }

    this.syncWatchers();
  }

  public stopGamepadEngine(): void {
    if (!this.synthStarted) return;
    this.synthStarted = false;
    this.stopSynthLoop();
    this.releaseAllSynthKeys();
    this.suppressedUntilRelease.clear();
    this.suppressSynthEdgesOnNextResume = false;

    this.syncWatchers();
  }

  public getLatestSnapshot(): GamepadSnapshot {
    return this.latestSnapshot;
  }

  private shouldSuppressPolling(): boolean {
    if (typeof document === 'undefined') return false;
    if (!this.isDocumentVisible()) return true;
    if (
      !hasActiveVirtualGamepad() &&
      typeof document.hasFocus === 'function' &&
      !document.hasFocus()
    ) {
      return true;
    }
    return false;
  }

  public pollGamepad(nowMs?: number): GamepadSnapshot {
    return this.pollGamepadInternal(nowMs, true);
  }

  private pollGamepadInternal(
    nowMs?: number,
    emitIdleOnDisconnect = true,
  ): GamepadSnapshot {
    const now = this.getNow(nowMs);
    const virtual = readVirtualGamepad();

    if (this.shouldSuppressPolling()) {
      this.suppressEdgesOnNextResume = true;
      this.clearPrevHeld();
      this.resetNavRepeats();
      const idleSnapshot = createEmptySnapshot();
      this.latestSnapshot = idleSnapshot;
      return idleSnapshot;
    }

    let connected = false;
    let padName = '';
    let padIndex: number | null = null;
    let moveX = 0;
    let moveY = 0;
    let aimX = 0;
    let aimY = 0;
    const held = createButtonRecord(false);

    if (virtual !== undefined) {
      if (virtual.connected !== false) {
        connected = true;
        padIndex = -1;
        padName =
          typeof virtual.name === 'string' && virtual.name.trim()
            ? virtual.name.trim()
            : 'Virtual Gamepad';
        [moveX, moveY] = applyRadialDeadzone(virtual.moveX ?? 0, virtual.moveY ?? 0);
        [aimX, aimY] = applyRadialDeadzone(virtual.aimX ?? 0, virtual.aimY ?? 0);
        const vBtns = virtual.buttons;
        if (vBtns) {
          for (const action of ALL_BUTTON_ACTIONS) {
            held[action] = Boolean(vBtns[action]);
          }
        }
      }
    } else {
      const pad = readNativeGamepad();
      if (pad) {
        connected = true;
        padIndex = pad.index;
        padName = pad.id?.trim() || 'Standard Gamepad';
        [moveX, moveY] = applyRadialDeadzone(pad.axes?.[0] ?? 0, pad.axes?.[1] ?? 0);
        [aimX, aimY] = applyRadialDeadzone(pad.axes?.[2] ?? 0, pad.axes?.[3] ?? 0);
        for (const action of ALL_BUTTON_ACTIONS) {
          held[action] = isButtonPressed(pad, action);
        }
      }
    }

    this.checkConnectionTransition(connected, padName, padIndex, emitIdleOnDisconnect);

    const justPressed = createButtonRecord(false);
    let navUp = false;
    let navDown = false;
    let navLeft = false;
    let navRight = false;

    if (connected) {
      let resumedFromSuppress = false;
      if (this.suppressEdgesOnNextResume) {
        this.suppressEdgesOnNextResume = false;
        resumedFromSuppress = true;
        for (const action of ALL_BUTTON_ACTIONS) {
          if (held[action]) {
            this.suppressedActionsUntilRelease.add(action);
          }
        }
      }

      for (const action of ALL_BUTTON_ACTIONS) {
        if (this.suppressedActionsUntilRelease.has(action)) {
          if (!held[action]) {
            this.suppressedActionsUntilRelease.delete(action);
          } else {
            held[action] = false;
            justPressed[action] = false;
            this.prevHeld[action] = false;
            continue;
          }
        }
        justPressed[action] = held[action] && !this.prevHeld[action];
        this.prevHeld[action] = held[action];
      }

      // Fold D-pad cleanly into moveX / moveY when pressed
      if (held.dpadLeft && !held.dpadRight) moveX = -1;
      else if (held.dpadRight && !held.dpadLeft) moveX = 1;

      if (held.dpadUp && !held.dpadDown) moveY = -1;
      else if (held.dpadDown && !held.dpadUp) moveY = 1;

      const activeUp = held.dpadUp || moveY <= -NAV_AXIS_THRESHOLD;
      const activeDown = held.dpadDown || moveY >= NAV_AXIS_THRESHOLD;
      const activeLeft = held.dpadLeft || moveX <= -NAV_AXIS_THRESHOLD;
      const activeRight = held.dpadRight || moveX >= NAV_AXIS_THRESHOLD;

      if (resumedFromSuppress) {
        if (activeUp) this.suppressedNavDirsUntilRelease.add('up');
        if (activeDown) this.suppressedNavDirsUntilRelease.add('down');
        if (activeLeft) this.suppressedNavDirsUntilRelease.add('left');
        if (activeRight) this.suppressedNavDirsUntilRelease.add('right');
      }

      navUp = this.stepNavRepeat('up', activeUp && !activeDown, now);
      navDown = this.stepNavRepeat('down', activeDown && !activeUp, now);
      navLeft = this.stepNavRepeat('left', activeLeft && !activeRight, now);
      navRight = this.stepNavRepeat('right', activeRight && !activeLeft, now);
    } else {
      this.clearPrevHeld();
      this.resetNavRepeats();
      this.suppressedNavDirsUntilRelease.clear();
    }

    const snapshot: GamepadSnapshot = {
      connected,
      padName,
      moveX,
      moveY,
      aimX,
      aimY,
      held,
      justPressed,
      navUp,
      navDown,
      navLeft,
      navRight,
    };

    this.latestSnapshot = snapshot;
    return snapshot;
  }

  private tick = (now: number) => {
    this.rafId = null;
    const overlayBefore =
      this.synthStarted && this.directInputConsumerCount === 0 ? isUiOverlayActive() : false;

    const isVisible = this.isDocumentVisible();
    if (
      this.frameListeners.size === 0 ||
      !isVisible ||
      !(this.lastConnected || hasActiveVirtualGamepad())
    ) {
      this.syncWatchers();
      return;
    }

    if (this.shouldSuppressPolling()) {
      const wasConnectedSnap = this.latestSnapshot.connected;
      this.suppressEdgesOnNextResume = true;
      this.clearPrevHeld();
      this.resetNavRepeats();
      const idleSnap = createEmptySnapshot();
      this.latestSnapshot = idleSnap;
      if (wasConnectedSnap) {
        const listeners = Array.from(this.frameListeners);
        for (const cb of listeners) {
          if (this.frameListeners.has(cb)) {
            try {
              cb(idleSnap);
            } catch (err) {
              console.error('[gamepadEngine] frame subscriber error:', err);
            }
          }
        }
      }
      this.syncWatchers();
      return;
    }

    const snap = this.pollGamepadInternal(now, false);
    if (overlayBefore && this.synthStarted && this.directInputConsumerCount === 0) {
      this.suppressCurrentlyPressedRawButtons(readNativeGamepad());
    }
    const listeners = Array.from(this.frameListeners);
    for (const cb of listeners) {
      if (this.frameListeners.has(cb)) {
        try {
          cb(snap);
        } catch (err) {
          console.error('[gamepadEngine] frame subscriber error:', err);
        }
      }
    }

    const stillVisible = this.isDocumentVisible();
    const stillActive = this.isDocumentFocused() || hasActiveVirtualGamepad();
    if (
      this.rafId === null &&
      this.frameListeners.size > 0 &&
      stillVisible &&
      stillActive &&
      (this.lastConnected || hasActiveVirtualGamepad()) &&
      typeof window !== 'undefined'
    ) {
      this.rafId = window.requestAnimationFrame(this.tick);
    } else if (this.rafId === null) {
      this.syncWatchers();
    }
  };

  private handleNativeConnected = (ev: Event) => {
    const gpEv = ev as GamepadEvent;
    const info = this.resolveCurrentConnection();
    if (info.connected) {
      this.checkConnectionTransition(true, info.padName, info.padIndex);
    } else if (gpEv.gamepad) {
      this.checkConnectionTransition(
        true,
        gpEv.gamepad.id?.trim() || 'Standard Gamepad',
        gpEv.gamepad.index,
      );
    }
    if (this.synthStarted) {
      this.startSynthLoopIfNeeded();
    }
  };

  private handleNativeDisconnected = (ev: Event) => {
    const gpEv = ev as GamepadEvent;
    if (!readNativeGamepad()) {
      this.stopSynthLoop();
      this.releaseAllSynthKeys();
      this.suppressedUntilRelease.clear();
      this.suppressSynthEdgesOnNextResume = false;
    }
    const info = this.resolveCurrentConnection();
    if (info.connected) {
      this.checkConnectionTransition(true, info.padName, info.padIndex);
    } else {
      const departedName =
        gpEv.gamepad?.id?.trim() || this.lastConnectedPadName || 'Standard Gamepad';
      this.emitDisconnectedIdleSnapshot();
      this.checkConnectionTransition(false, departedName, null);
    }
  };

  private syncWatchers(): void {
    if (typeof window === 'undefined') return;

    const hasFrame = this.frameListeners.size > 0;
    const hasConn = this.connectionListeners.size > 0;
    const isVisible = this.isDocumentVisible();
    const isFocused = this.isDocumentFocused();
    const hasVirtual = hasActiveVirtualGamepad();
    const shouldRunRaf =
      hasFrame && isVisible && (isFocused || hasVirtual) && (this.lastConnected || hasVirtual);
    const needsNativeEvents = hasFrame || hasConn || this.synthStarted;
    const needsWindowSafety = hasFrame || hasConn || this.synthStarted;

    // Manage shared RAF loop (0 gamepads or 0 listeners -> stopped, zero idle CPU cost)
    if (shouldRunRaf && this.rafId === null) {
      this.rafId = window.requestAnimationFrame(this.tick);
    } else if (!shouldRunRaf && this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    // Manage blur / focus / visibilitychange safety listeners
    if (needsWindowSafety && !this.windowSafetyBound) {
      window.addEventListener('blur', this.handleWindowBlur);
      window.addEventListener('focus', this.handleWindowFocus);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
      }
      this.windowSafetyBound = true;
    } else if (!needsWindowSafety && this.windowSafetyBound) {
      window.removeEventListener('blur', this.handleWindowBlur);
      window.removeEventListener('focus', this.handleWindowFocus);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      }
      this.windowSafetyBound = false;
    }

    // Manage native connection event listeners
    if (needsNativeEvents && !this.nativeEventsBound) {
      window.addEventListener('gamepadconnected', this.handleNativeConnected);
      window.addEventListener('gamepaddisconnected', this.handleNativeDisconnected);
      this.nativeEventsBound = true;
    } else if (!needsNativeEvents && this.nativeEventsBound) {
      window.removeEventListener('gamepadconnected', this.handleNativeConnected);
      window.removeEventListener('gamepaddisconnected', this.handleNativeDisconnected);
      this.nativeEventsBound = false;
    }

    // Lightweight virtual/native connection monitor whenever listeners wait without active RAF
    const needsConnWatch =
      (hasConn || hasFrame) && !shouldRunRaf && isVisible && (isFocused || hasVirtual);
    if (needsConnWatch && this.connWatchTimer === null) {
      this.connWatchTimer = window.setInterval(() => {
        const info = this.resolveCurrentConnection();
        this.checkConnectionTransition(info.connected, info.padName, info.padIndex);
      }, CONNECTION_WATCH_INTERVAL_MS);
    } else if (!needsConnWatch && this.connWatchTimer !== null) {
      window.clearInterval(this.connWatchTimer);
      this.connWatchTimer = null;
    }
  }

  public subscribeGamepadFrame(
    cb: (snap: GamepadSnapshot) => void,
    opts?: GamepadFrameSubscribeOptions,
  ): () => void {
    const claimsDirect = Boolean(opts?.claimDirectInput);
    if (claimsDirect) {
      this.directInputConsumerCount += 1;
      this.releaseAllSynthKeys();
      this.stopSynthLoop();
    }
    this.frameListeners.add(cb);
    if (!this.lastConnected) {
      const info = this.resolveCurrentConnection();
      if (info.connected) {
        this.checkConnectionTransition(true, info.padName, info.padIndex);
      }
    }
    this.syncWatchers();
    let unsubscribed = false;
    return () => {
      if (unsubscribed) return;
      unsubscribed = true;
      this.frameListeners.delete(cb);
      if (claimsDirect) {
        const prevDirectCount = this.directInputConsumerCount;
        this.directInputConsumerCount = Math.max(0, prevDirectCount - 1);
        if (prevDirectCount === 1 && this.directInputConsumerCount === 0) {
          const pad = readNativeGamepad();
          if (pad) {
            this.suppressCurrentlyPressedRawButtons(pad);
          }
          if (this.synthStarted) {
            this.startSynthLoopIfNeeded();
          }
        }
      }
      this.syncWatchers();
    };
  }

  public subscribeGamepadConnection(
    cb: (info: GamepadConnectionInfo) => void,
  ): () => void {
    this.connectionListeners.add(cb);
    this.syncWatchers();
    return () => {
      this.connectionListeners.delete(cb);
      this.syncWatchers();
    };
  }
}

export const gamepadEngine = new GamepadEngine();

export function pollGamepad(nowMs?: number): GamepadSnapshot {
  return gamepadEngine.pollGamepad(nowMs);
}

export function subscribeGamepadFrame(
  cb: (snap: GamepadSnapshot) => void,
  opts?: GamepadFrameSubscribeOptions,
): () => void {
  return gamepadEngine.subscribeGamepadFrame(cb, opts);
}

export function subscribeGamepadConnection(
  cb: (info: GamepadConnectionInfo) => void,
): () => void {
  return gamepadEngine.subscribeGamepadConnection(cb);
}

export function getConnectedGamepadName(): string | null {
  return gamepadEngine.getConnectedGamepadName();
}

export function getConnectedGamepadInfo(): ConnectedGamepadInfo {
  return gamepadEngine.getConnectedGamepadInfo();
}

export function startGamepadEngine(): void {
  gamepadEngine.startGamepadEngine();
}

export function stopGamepadEngine(): void {
  gamepadEngine.stopGamepadEngine();
}

export function resetGamepadNavRepeats(): void {
  gamepadEngine.resetNavRepeats();
}

export function suppressHeldGamepadNavUntilRelease(): void {
  gamepadEngine.suppressHeldGamepadNavUntilRelease();
}
