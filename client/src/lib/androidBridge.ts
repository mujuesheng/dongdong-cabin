import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { EDITION } from './editionConfig';
import { isDialogElementVisible } from './externalDialogTracker';
import { saveActiveSlotSnapshot } from './saveSlotManager';
import { worldBgmEngine } from './worldBgm';

const EXIT_DOUBLE_PRESS_WINDOW_MS = 2000;
const TOAST_ELEMENT_ID = 'dd-android-back-toast';
const ANDROID_SYNTHETIC_BACK_PROP = '__furryAndroidBack' as const;
const APP_BACKGROUND_EVENT = 'furrytown:app-background';

type AndroidBackKeyboardEvent = KeyboardEvent & {
  [ANDROID_SYNTHETIC_BACK_PROP]?: boolean;
};

export function isAndroidSyntheticBackEscape(event: KeyboardEvent): boolean {
  return Boolean((event as AndroidBackKeyboardEvent)[ANDROID_SYNTHETIC_BACK_PROP]);
}
const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'button',
  'submit',
  'reset',
  'image',
  'file',
  'color',
  'hidden',
]);

let bridgeInitialized = false;
let bridgeGeneration = 0;
let appSuspended = false;
let lastBackPressAt = 0;
let toastTimerId: number | null = null;
let toastFadeTimerId: number | null = null;
let pendingBackRafId: number | null = null;
let orientationCleanup: (() => void) | null = null;
const listenerHandlePromises: Array<Promise<PluginListenerHandle | null>> = [];

async function applyImmersiveStatusBar(): Promise<void> {
  if (!Capacitor.isPluginAvailable('StatusBar')) {
    return;
  }
  try {
    await StatusBar.setOverlaysWebView({ overlay: true });
  } catch {
    // Ignore on platforms/devices that disallow overlay changes
  }
  try {
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    // Ignore
  }
  try {
    await StatusBar.hide();
  } catch {
    // Ignore
  }
}

function isElementVisible(el: HTMLElement): boolean {
  return isDialogElementVisible(el);
}

function isOnTitleScreen(): boolean {
  const candidates = document.querySelectorAll<HTMLElement>('[data-title-screen]');
  for (const el of candidates) {
    if (isElementVisible(el)) {
      return true;
    }
  }
  return false;
}

function countVisibleModalsOrOverlays(): number {
  let count = 0;

  // 1. Explicit ARIA modal / dialog roles
  const dialogs = document.querySelectorAll<HTMLElement>(
    '[role="dialog"], [role="alertdialog"], [aria-modal="true"], [data-modal="true"]',
  );
  const counted = new Set<HTMLElement>();
  for (const el of dialogs) {
    if (el.id !== TOAST_ELEMENT_ID && isElementVisible(el)) {
      counted.add(el);
      count += 1;
    }
  }

  // 2. Fullscreen fixed modal backdrops (common Tailwind pattern: `fixed inset-0 ...`)
  const fixedOverlays = document.querySelectorAll<HTMLElement>('.fixed.inset-0');
  for (const el of fixedOverlays) {
    if (counted.has(el)) continue;
    if (el.id === TOAST_ELEMENT_ID) continue;
    if (el.hasAttribute('data-title-screen') || el.closest('[data-title-screen]')) continue;
    if (el.classList.contains('pointer-events-none')) continue;
    const style = window.getComputedStyle(el);
    if (style.pointerEvents === 'none') continue;
    if (isElementVisible(el)) {
      count += 1;
    }
  }

  return count;
}

function hasActiveFullscreenMinigame(): boolean {
  const candidates = document.querySelectorAll<HTMLElement>(
    '[data-fullscreen-minigame="true"], [data-handles-escape="true"]',
  );
  for (const el of candidates) {
    if (el.id !== TOAST_ELEMENT_ID && isElementVisible(el)) {
      return true;
    }
  }
  return false;
}

function dispatchEscapeToCloseModal(): boolean {
  const target: EventTarget =
    (document.activeElement instanceof HTMLElement && document.activeElement.isConnected
      ? document.activeElement
      : null) ||
    document.body ||
    window;

  const ev = new KeyboardEvent('keydown', {
    key: 'Escape',
    code: 'Escape',
    keyCode: 27,
    which: 27,
    bubbles: true,
    cancelable: true,
  }) as AndroidBackKeyboardEvent;
  ev[ANDROID_SYNTHETIC_BACK_PROP] = true;

  const notCanceled = target.dispatchEvent(ev);
  return !notCanceled || ev.defaultPrevented;
}

function hideExitToast(): void {
  if (toastTimerId !== null) {
    window.clearTimeout(toastTimerId);
    toastTimerId = null;
  }
  if (toastFadeTimerId !== null) {
    window.clearTimeout(toastFadeTimerId);
    toastFadeTimerId = null;
  }
  const existing = document.getElementById(TOAST_ELEMENT_ID);
  if (existing) {
    existing.remove();
  }
}

function showExitToast(message: string): void {
  hideExitToast();

  const toast = document.createElement('div');
  toast.id = TOAST_ELEMENT_ID;
  toast.textContent = message;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  Object.assign(toast.style, {
    position: 'fixed',
    left: '50%',
    bottom: 'max(28px, env(safe-area-inset-bottom, 28px))',
    transform: 'translateX(-50%)',
    zIndex: '2147483647',
    padding: '10px 18px',
    borderRadius: '9999px',
    backgroundColor: 'rgba(11, 14, 24, 0.92)',
    color: '#fef3c7',
    border: '1px solid rgba(245, 158, 11, 0.45)',
    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.5)',
    fontSize: '13px',
    fontWeight: '600',
    letterSpacing: '0.02em',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    opacity: '0',
    transition: 'opacity 160ms ease',
    backdropFilter: 'blur(8px)',
  } satisfies Partial<CSSStyleDeclaration>);

  document.body.appendChild(toast);
  window.requestAnimationFrame(() => {
    toast.style.opacity = '1';
  });

  toastTimerId = window.setTimeout(() => {
    toast.style.opacity = '0';
    toastFadeTimerId = window.setTimeout(() => {
      toastFadeTimerId = null;
      if (toast.parentNode) toast.remove();
    }, 180);
    toastTimerId = null;
  }, EXIT_DOUBLE_PRESS_WINDOW_MS);
}

function isAtHomeRoute(): boolean {
  const hash = window.location.hash.split('?')[0] ?? '';
  if (hash && hash !== '#' && hash !== '#/') {
    return false;
  }
  const path = window.location.pathname;
  return path === '/' || path === '/index.html' || path === '';
}

function isEditableElement(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT') {
    return !NON_TEXT_INPUT_TYPES.has((el as HTMLInputElement).type.toLowerCase());
  }
  return (
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable
  );
}

function resetBackExitConfirmation(): void {
  if (pendingBackRafId !== null) {
    window.cancelAnimationFrame(pendingBackRafId);
    pendingBackRafId = null;
  }
  lastBackPressAt = 0;
  hideExitToast();
}

function flushSaveBeforeSuspend(): void {
  try {
    saveActiveSlotSnapshot({
      allowCreateIfEmpty: !isOnTitleScreen(),
    });
  } catch {
    // Never block lifecycle transitions on storage errors
  }
}

function dispatchAppBackgroundEvent(suspended: boolean): void {
  try {
    window.dispatchEvent(
      new CustomEvent<{ suspended: boolean }>(APP_BACKGROUND_EVENT, {
        detail: { suspended },
      }),
    );
  } catch {
    // Ignore in environments without CustomEvent/dispatchEvent
  }
}

function suspendAppForBackground(): void {
  if (appSuspended) return;
  appSuspended = true;
  resetBackExitConfirmation();
  flushSaveBeforeSuspend();
  worldBgmEngine.setExternalMute(true, 'android_background');
  dispatchAppBackgroundEvent(true);
}

function resumeAppFromBackground(): void {
  if (!appSuspended) return;
  appSuspended = false;
  worldBgmEngine.setExternalMute(false, 'android_background');
  dispatchAppBackgroundEvent(false);
}

function registerAppListener(
  register: () => Promise<PluginListenerHandle>,
  generation: number,
): void {
  try {
    const handlePromise = Promise.resolve(register())
      .then((handle) => {
        if (generation !== bridgeGeneration) {
          void handle.remove().catch(() => {});
          return null;
        }
        return handle;
      })
      .catch(() => null);
    listenerHandlePromises.push(handlePromise);
  } catch {
    // Ignore synchronous plugin listener registration errors
  }
}

/**
 * Clean up all Android bridge listeners, pending rAF/toast timers, and background audio state.
 */
export function disposeAndroidBridge(): void {
  bridgeInitialized = false;
  bridgeGeneration += 1;
  resetBackExitConfirmation();

  if (orientationCleanup) {
    try {
      orientationCleanup();
    } catch {
      // Ignore cleanup errors
    }
    orientationCleanup = null;
  }

  const pendingHandles = listenerHandlePromises.splice(0);
  for (const handlePromise of pendingHandles) {
    void handlePromise
      .then((handle) => handle?.remove())
      .catch(() => {});
  }

  if (appSuspended) {
    resumeAppFromBackground();
  }
}

/**
 * Initialize native Android Capacitor enhancements (fullscreen StatusBar + smart hardware Back button).
 * Zero-overhead no-op in regular desktop/mobile web browsers.
 */
export function initAndroidBridge(): void {
  if (bridgeInitialized || !Capacitor.isNativePlatform()) {
    return;
  }
  bridgeInitialized = true;
  const generation = ++bridgeGeneration;

  void applyImmersiveStatusBar();

  const onOrientationChange = (): void => {
    void applyImmersiveStatusBar();
  };
  window.addEventListener('orientationchange', onOrientationChange);
  let hasScreenOrientationListener = false;
  try {
    if (typeof window.screen?.orientation?.addEventListener === 'function') {
      window.screen.orientation.addEventListener('change', onOrientationChange);
      hasScreenOrientationListener = true;
    }
  } catch {
    // Ignore on WebViews without ScreenOrientation EventTarget support
  }
  orientationCleanup = () => {
    window.removeEventListener('orientationchange', onOrientationChange);
    if (hasScreenOrientationListener) {
      try {
        window.screen?.orientation?.removeEventListener?.('change', onOrientationChange);
      } catch {
        // Ignore on WebViews without ScreenOrientation EventTarget support
      }
    }
  };

  if (!Capacitor.isPluginAvailable('App')) {
    return;
  }

  registerAppListener(
    () =>
      CapApp.addListener('pause', () => {
        suspendAppForBackground();
      }),
    generation,
  );

  registerAppListener(
    () =>
      CapApp.addListener('resume', () => {
        resumeAppFromBackground();
        void applyImmersiveStatusBar();
      }),
    generation,
  );

  registerAppListener(
    () =>
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          resumeAppFromBackground();
          void applyImmersiveStatusBar();
        } else {
          suspendAppForBackground();
        }
      }),
    generation,
  );

  const proceedBackOrExit = (canGoBack: boolean): void => {
    // 2. Navigate back if not on home route (#/)
    if (!isAtHomeRoute()) {
      resetBackExitConfirmation();
      if (canGoBack || window.history.length > 1) {
        window.history.back();
      } else {
        window.location.hash = '#/';
      }
      return;
    }

    // 3. Double-press within 2s on home screen to exit app
    const now = Date.now();
    if (now - lastBackPressAt < EXIT_DOUBLE_PRESS_WINDOW_MS) {
      resetBackExitConfirmation();
      flushSaveBeforeSuspend();
      worldBgmEngine.setExternalMute(true, 'android_background');
      try {
        void CapApp.exitApp().catch(() => {
          if (!appSuspended) {
            worldBgmEngine.setExternalMute(false, 'android_background');
          }
        });
      } catch {
        if (!appSuspended) {
          worldBgmEngine.setExternalMute(false, 'android_background');
        }
      }
      return;
    }

    lastBackPressAt = now;
    showExitToast(`再按一次返回键退出《${EDITION.appTitle}》`);
  };

  registerAppListener(
    () =>
      CapApp.addListener('backButton', ({ canGoBack }) => {
        if (pendingBackRafId !== null) {
          return;
        }

        // a) Dismiss active text input / soft keyboard first, unless inside a 1-press-dismiss modal
        if (
          isEditableElement(document.activeElement) &&
          !document.activeElement.closest('[data-back-dismiss-modal="true"]')
        ) {
          document.activeElement.blur();
          resetBackExitConfirmation();
          return;
        }

        // b) Exit native DOM fullscreen element before closing modals or exiting app
        if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
          void document.exitFullscreen().catch(() => {});
          resetBackExitConfirmation();
          return;
        }

        const onTitleScreen = isOnTitleScreen();

        // c) Active fullscreen minigame (when not on title screen) always consumes Back via synthetic Escape
        if (!onTitleScreen && hasActiveFullscreenMinigame()) {
          dispatchEscapeToCloseModal();
          resetBackExitConfirmation();
          return;
        }

        const beforeCount = countVisibleModalsOrOverlays();

        // 1. Whenever NOT on title screen (or when an overlay/modal is open above the title screen),
        //    always dispatch synthetic Escape first so interiors, inline dialogs, and modals can consume it cleanly.
        if (!onTitleScreen || beforeCount > 0) {
          const routeBefore = `${window.location.pathname}${window.location.hash}`;
          const prevented = dispatchEscapeToCloseModal();
          const afterCountSync = countVisibleModalsOrOverlays();
          const consumedSync =
            prevented ||
            (onTitleScreen ? afterCountSync < beforeCount : afterCountSync !== beforeCount);
          if (consumedSync) {
            resetBackExitConfirmation();
            return;
          }
          // Wait one animation frame for React 19 to commit Escape-driven state updates before falling back
          pendingBackRafId = window.requestAnimationFrame(() => {
            pendingBackRafId = null;
            const routeAfter = `${window.location.pathname}${window.location.hash}`;
            const afterCount = countVisibleModalsOrOverlays();
            const consumedAfterCommit =
              routeAfter !== routeBefore ||
              (onTitleScreen ? afterCount < beforeCount : afterCount !== beforeCount);
            if (consumedAfterCommit) {
              resetBackExitConfirmation();
              return;
            }
            proceedBackOrExit(canGoBack);
          });
          return;
        }

        proceedBackOrExit(canGoBack);
      }),
    generation,
  );
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposeAndroidBridge();
  });
}
