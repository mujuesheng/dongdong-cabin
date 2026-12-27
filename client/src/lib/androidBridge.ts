import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { EDITION } from './editionConfig';

const EXIT_DOUBLE_PRESS_WINDOW_MS = 2000;
const TOAST_ELEMENT_ID = 'dd-android-back-toast';

let bridgeInitialized = false;
let lastBackPressAt = 0;
let toastTimerId: number | null = null;

async function applyImmersiveStatusBar(): Promise<void> {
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
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    Number.parseFloat(style.opacity || '1') === 0
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function countVisibleModalsOrOverlays(): number {
  let count = 0;

  // 1. Explicit ARIA modal / dialog roles
  const dialogs = document.querySelectorAll<HTMLElement>(
    '[role="dialog"], [aria-modal="true"], [data-modal="true"]',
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

function hasOpenModalOrOverlay(): boolean {
  return countVisibleModalsOrOverlays() > 0;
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
  const target =
    (document.activeElement instanceof HTMLElement && document.activeElement.isConnected
      ? document.activeElement
      : null) ||
    document.body ||
    document;

  const ev = new KeyboardEvent('keydown', {
    key: 'Escape',
    code: 'Escape',
    keyCode: 27,
    which: 27,
    bubbles: true,
    cancelable: true,
  });

  target.dispatchEvent(ev);
  return ev.defaultPrevented;
}

function hideExitToast(): void {
  if (toastTimerId !== null) {
    window.clearTimeout(toastTimerId);
    toastTimerId = null;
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
    window.setTimeout(() => {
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

/**
 * Initialize native Android Capacitor enhancements (fullscreen StatusBar + smart hardware Back button).
 * Zero-overhead no-op in regular desktop/mobile web browsers.
 */
export function initAndroidBridge(): void {
  if (bridgeInitialized || !Capacitor.isNativePlatform()) {
    return;
  }
  bridgeInitialized = true;

  void applyImmersiveStatusBar();

  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      void applyImmersiveStatusBar();
    }
  }).catch(() => {});

  const proceedBackOrExit = (canGoBack: boolean): void => {
    // 2. Navigate back if not on home route (#/)
    if (!isAtHomeRoute()) {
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
      hideExitToast();
      void CapApp.exitApp().catch(() => {});
      return;
    }

    lastBackPressAt = now;
    showExitToast(`再按一次返回键退出《${EDITION.appTitle}》`);
  };

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    // 1. Close open modal/overlay or notify active fullscreen minigame via synthetic Escape keydown
    const modalOpen = hasOpenModalOrOverlay();
    const modalCountBefore = modalOpen ? countVisibleModalsOrOverlays() : 0;
    const minigameOpen = hasActiveFullscreenMinigame();
    if (modalOpen || minigameOpen) {
      const routeBefore = `${window.location.pathname}${window.location.hash}`;
      const handled = dispatchEscapeToCloseModal();
      const dialogClosed =
        (modalOpen && (!hasOpenModalOrOverlay() || countVisibleModalsOrOverlays() < modalCountBefore)) ||
        (minigameOpen && !hasActiveFullscreenMinigame());
      if (handled || dialogClosed) {
        return;
      }
      // Wait one animation frame for React 19 to commit Escape-driven state unmounts before falling back
      window.requestAnimationFrame(() => {
        const routeAfter = `${window.location.pathname}${window.location.hash}`;
        const dialogClosedAfterCommit =
          routeAfter !== routeBefore ||
          (modalOpen && (!hasOpenModalOrOverlay() || countVisibleModalsOrOverlays() < modalCountBefore)) ||
          (minigameOpen && !hasActiveFullscreenMinigame());
        if (dialogClosedAfterCommit) {
          return;
        }
        proceedBackOrExit(canGoBack);
      });
      return;
    }

    proceedBackOrExit(canGoBack);
  }).catch(() => {});
}
