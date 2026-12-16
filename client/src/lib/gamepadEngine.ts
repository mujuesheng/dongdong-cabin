/**
 * Native W3C Gamepad API Engine for 《福瑞小镇》 (Furry Town)
 * Supports Xbox / PlayStation / Nintendo Switch / Steam Deck standard controllers
 * plus a deterministic `window.__FURRY_VIRTUAL_GAMEPAD__` test override hook.
 */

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

export interface GamepadConnectionInfo {
  connected: boolean;
  padName: string;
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
export const TRIGGER_THRESHOLD = 0.35;
const NAV_AXIS_THRESHOLD = 0.5;
const NAV_INITIAL_DELAY_MS = 320;
const NAV_REPEAT_INTERVAL_MS = 120;
const CONNECTION_WATCH_INTERVAL_MS = 250;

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

function clampAxis(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (Math.abs(v) < STICK_DEADZONE) return 0;
  return Math.max(-1, Math.min(1, v));
}

function readNativeGamepad(): Gamepad | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return null;
  }
  let pads: (Gamepad | null)[];
  try {
    pads = Array.from(navigator.getGamepads() ?? []);
  } catch {
    return null;
  }
  let fallback: Gamepad | null = null;
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    if (pad.mapping === 'standard') return pad;
    if (!fallback) fallback = pad;
  }
  return fallback;
}

function readVirtualGamepad(): VirtualGamepadState | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.__FURRY_VIRTUAL_GAMEPAD__;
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

  private lastConnected = false;
  private lastConnectedPadName = '';

  private getNow(nowMs?: number): number {
    if (typeof nowMs === 'number' && Number.isFinite(nowMs)) return nowMs;
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  private resolveCurrentConnection(): GamepadConnectionInfo {
    const virtual = readVirtualGamepad();
    if (virtual !== undefined) {
      if (virtual.connected === false) {
        return { connected: false, padName: '' };
      }
      const name = typeof virtual.name === 'string' && virtual.name.trim()
        ? virtual.name.trim()
        : 'Virtual Gamepad';
      return { connected: true, padName: name };
    }
    const nativePad = readNativeGamepad();
    if (nativePad) {
      return {
        connected: true,
        padName: nativePad.id?.trim() || 'Standard Gamepad',
      };
    }
    return { connected: false, padName: '' };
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
  }

  private checkConnectionTransition(connected: boolean, padName: string): void {
    if (connected !== this.lastConnected) {
      const prevName = this.lastConnectedPadName;
      this.lastConnected = connected;
      if (connected) {
        this.lastConnectedPadName = padName;
        this.emitConnectionChange({ connected: true, padName });
      } else {
        const departedName = prevName || padName || 'Standard Gamepad';
        this.lastConnectedPadName = '';
        this.emitConnectionChange({ connected: false, padName: departedName });
      }
      return;
    }
    if (connected && padName && padName !== this.lastConnectedPadName) {
      this.lastConnectedPadName = padName;
      this.emitConnectionChange({ connected: true, padName });
    }
  }

  private stepNavRepeat(dir: NavDir, active: boolean, now: number): boolean {
    const st = this.navState[dir];
    if (!active) {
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

  private resetNavRepeats(): void {
    this.navState.up.held = false;
    this.navState.up.nextRepeatAt = 0;
    this.navState.down.held = false;
    this.navState.down.nextRepeatAt = 0;
    this.navState.left.held = false;
    this.navState.left.nextRepeatAt = 0;
    this.navState.right.held = false;
    this.navState.right.nextRepeatAt = 0;
  }

  public getConnectedGamepadName(): string | null {
    const info = this.resolveCurrentConnection();
    return info.connected ? info.padName : null;
  }

  public getLatestSnapshot(): GamepadSnapshot {
    return this.latestSnapshot;
  }

  public pollGamepad(nowMs?: number): GamepadSnapshot {
    const now = this.getNow(nowMs);
    const virtual = readVirtualGamepad();

    let connected = false;
    let padName = '';
    let moveX = 0;
    let moveY = 0;
    let aimX = 0;
    let aimY = 0;
    const held = createButtonRecord(false);

    if (virtual !== undefined) {
      if (virtual.connected !== false) {
        connected = true;
        padName =
          typeof virtual.name === 'string' && virtual.name.trim()
            ? virtual.name.trim()
            : 'Virtual Gamepad';
        moveX = clampAxis(virtual.moveX ?? 0);
        moveY = clampAxis(virtual.moveY ?? 0);
        aimX = clampAxis(virtual.aimX ?? 0);
        aimY = clampAxis(virtual.aimY ?? 0);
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
        padName = pad.id?.trim() || 'Standard Gamepad';
        moveX = clampAxis(pad.axes?.[0] ?? 0);
        moveY = clampAxis(pad.axes?.[1] ?? 0);
        aimX = clampAxis(pad.axes?.[2] ?? 0);
        aimY = clampAxis(pad.axes?.[3] ?? 0);
        for (const action of ALL_BUTTON_ACTIONS) {
          held[action] = isButtonPressed(pad, action);
        }
      }
    }

    // Fold D-pad cleanly into moveX / moveY when pressed
    if (connected) {
      if (held.dpadLeft && !held.dpadRight) moveX = -1;
      else if (held.dpadRight && !held.dpadLeft) moveX = 1;

      if (held.dpadUp && !held.dpadDown) moveY = -1;
      else if (held.dpadDown && !held.dpadUp) moveY = 1;
    }

    this.checkConnectionTransition(connected, padName);

    const justPressed = createButtonRecord(false);
    let navUp = false;
    let navDown = false;
    let navLeft = false;
    let navRight = false;

    if (connected) {
      for (const action of ALL_BUTTON_ACTIONS) {
        justPressed[action] = held[action] && !this.prevHeld[action];
        this.prevHeld[action] = held[action];
      }

      const activeUp = held.dpadUp || moveY <= -NAV_AXIS_THRESHOLD;
      const activeDown = held.dpadDown || moveY >= NAV_AXIS_THRESHOLD;
      const activeLeft = held.dpadLeft || moveX <= -NAV_AXIS_THRESHOLD;
      const activeRight = held.dpadRight || moveX >= NAV_AXIS_THRESHOLD;

      navUp = this.stepNavRepeat('up', activeUp && !activeDown, now);
      navDown = this.stepNavRepeat('down', activeDown && !activeUp, now);
      navLeft = this.stepNavRepeat('left', activeLeft && !activeRight, now);
      navRight = this.stepNavRepeat('right', activeRight && !activeLeft, now);
    } else {
      for (const action of ALL_BUTTON_ACTIONS) {
        this.prevHeld[action] = false;
      }
      this.resetNavRepeats();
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
    if (this.frameListeners.size === 0) {
      this.rafId = null;
      return;
    }

    const snap = this.pollGamepad(now);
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

    if (this.frameListeners.size > 0 && typeof window !== 'undefined') {
      this.rafId = window.requestAnimationFrame(this.tick);
    } else {
      this.rafId = null;
    }
  };

  private handleNativeConnected = (ev: Event) => {
    const gpEv = ev as GamepadEvent;
    const info = this.resolveCurrentConnection();
    if (info.connected) {
      this.checkConnectionTransition(true, info.padName);
    } else if (gpEv.gamepad) {
      this.checkConnectionTransition(
        true,
        gpEv.gamepad.id?.trim() || 'Standard Gamepad',
      );
    }
  };

  private handleNativeDisconnected = (ev: Event) => {
    const gpEv = ev as GamepadEvent;
    const info = this.resolveCurrentConnection();
    if (info.connected) {
      this.checkConnectionTransition(true, info.padName);
    } else {
      const departedName =
        gpEv.gamepad?.id?.trim() || this.lastConnectedPadName || 'Standard Gamepad';
      this.checkConnectionTransition(false, departedName);
    }
  };

  private syncWatchers(): void {
    if (typeof window === 'undefined') return;

    const hasFrame = this.frameListeners.size > 0;
    const hasConn = this.connectionListeners.size > 0;

    // Manage shared RAF loop (0 listeners -> stopped, zero idle CPU cost)
    if (hasFrame && this.rafId === null) {
      this.rafId = window.requestAnimationFrame(this.tick);
    } else if (!hasFrame && this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    // Manage native connection event listeners
    if (hasConn && !this.nativeEventsBound) {
      window.addEventListener('gamepadconnected', this.handleNativeConnected);
      window.addEventListener('gamepaddisconnected', this.handleNativeDisconnected);
      this.nativeEventsBound = true;
    } else if (!hasConn && this.nativeEventsBound) {
      window.removeEventListener('gamepadconnected', this.handleNativeConnected);
      window.removeEventListener('gamepaddisconnected', this.handleNativeDisconnected);
      this.nativeEventsBound = false;
    }

    // Lightweight virtual/native connection monitor only when conn listeners exist without RAF
    if (hasConn && !hasFrame && this.connWatchTimer === null) {
      this.connWatchTimer = window.setInterval(() => {
        const info = this.resolveCurrentConnection();
        this.checkConnectionTransition(info.connected, info.padName);
      }, CONNECTION_WATCH_INTERVAL_MS);
    } else if ((!hasConn || hasFrame) && this.connWatchTimer !== null) {
      window.clearInterval(this.connWatchTimer);
      this.connWatchTimer = null;
    }
  }

  public subscribeGamepadFrame(cb: (snap: GamepadSnapshot) => void): () => void {
    this.frameListeners.add(cb);
    this.syncWatchers();
    return () => {
      this.frameListeners.delete(cb);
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
): () => void {
  return gamepadEngine.subscribeGamepadFrame(cb);
}

export function subscribeGamepadConnection(
  cb: (info: GamepadConnectionInfo) => void,
): () => void {
  return gamepadEngine.subscribeGamepadConnection(cb);
}

export function getConnectedGamepadName(): string | null {
  return gamepadEngine.getConnectedGamepadName();
}
