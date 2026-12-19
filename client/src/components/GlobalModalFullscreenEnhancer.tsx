import { useEffect } from 'react';
import { soundEngine } from '../lib/sound';

const MAXIMIZE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';

const MINIMIZE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';

function syncButtonState(btn: HTMLButtonElement, isFs: boolean) {
  btn.innerHTML = isFs ? MINIMIZE_SVG : MAXIMIZE_SVG;
  btn.title = isFs ? '退出全屏 · 恢复窗口 (Alt+Enter)' : '全屏游玩 / 放大窗口 (Alt+Enter)';
  btn.setAttribute('aria-label', isFs ? '退出全屏' : '全屏模式');
  btn.setAttribute('aria-pressed', isFs ? 'true' : 'false');
}

function toggleModalFullscreen(modal: HTMLElement, btn?: HTMLButtonElement | null) {
  const next = modal.getAttribute('data-px-fullscreen') !== 'true';
  if (next) {
    modal.setAttribute('data-px-fullscreen', 'true');
  } else {
    modal.removeAttribute('data-px-fullscreen');
  }
  const targetBtn = btn ?? modal.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
  if (targetBtn) syncButtonState(targetBtn, next);
  try {
    soundEngine.playClick();
  } catch {
    // ignore audio init errors
  }
  // Notify canvas/WebGL/ResizeObserver layouts on the next animation frame
  window.requestAnimationFrame(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

function enhanceModalsInDom() {
  const modals = document.querySelectorAll<HTMLElement>('.px-modal');
  modals.forEach((modal) => {
    if (modal.getAttribute('data-no-fullscreen') === 'true') return;
    // Skip tiny confirmation/alert popups (< 360px wide) that shouldn't go fullscreen
    const rect = modal.getBoundingClientRect();
    if (rect.width > 0 && rect.width < 340 && rect.height > 0 && rect.height < 260) return;

    const head = modal.querySelector<HTMLElement>('.px-modal-head');
    if (!head || head.closest('.px-modal') !== modal) return;
    if (head.querySelector('.px-fullscreen-btn')) return;

    const closeBtn = head.querySelector<HTMLElement>('.px-close');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      closeBtn && closeBtn.parentElement === head
        ? 'px-fullscreen-btn px-fs-auto-left'
        : 'px-fullscreen-btn';
    syncButtonState(btn, modal.getAttribute('data-px-fullscreen') === 'true');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleModalFullscreen(modal, btn);
    });

    // Never reparent React-managed DOM nodes (avoids removeChild mismatch on unmount)
    if (closeBtn && closeBtn.parentElement) {
      closeBtn.parentElement.insertBefore(btn, closeBtn);
    } else {
      head.appendChild(btn);
    }
  });
}

/**
 * Global zero-boilerplate Windowed / Fullscreen enhancer for all `.px-modal` windows
 * (arcade mini-games, trophy hall, journal, kitchen, garden, maps, etc.).
 * Supports both the injected pixel Fullscreen button and `Alt+Enter` hotkey.
 */
export function GlobalModalFullscreenEnhancer() {
  useEffect(() => {
    let rafId: number | null = null;
    const scheduleEnhance = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        enhanceModalsInDom();
      });
    };

    enhanceModalsInDom();

    const observer = new MutationObserver(() => {
      scheduleEnhance();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const onKeyDown = (e: KeyboardEvent) => {
      const modals = Array.from(document.querySelectorAll<HTMLElement>('.px-modal')).filter(
        (m) => m.getAttribute('data-no-fullscreen') !== 'true' && m.getClientRects().length > 0
      );
      const topModal = modals[modals.length - 1];
      if (!topModal) return;

      if (e.altKey && e.key === 'Enter') {
        e.preventDefault();
        toggleModalFullscreen(topModal);
        return;
      }

      // Pressing Escape while in fullscreen restores windowed mode first instead of closing the modal
      if (e.key === 'Escape' && topModal.getAttribute('data-px-fullscreen') === 'true') {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleModalFullscreen(topModal);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      observer.disconnect();
      window.removeEventListener('keydown', onKeyDown, true);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return null;
}
