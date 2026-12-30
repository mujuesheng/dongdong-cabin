import { useEffect } from 'react';
import { compareDialogStackingOrder } from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';

const MAXIMIZE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';

const MINIMIZE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';

const MODAL_OVERLAY_SELECTOR =
  '.px-modal, [role="dialog"][aria-modal="true"], [role="alertdialog"]';
const TOPMOST_OVERLAY_SELECTOR = '.px-modal, [role="dialog"], [role="alertdialog"]';
const RELEVANT_CHILD_SELECTOR =
  '.px-modal, [role="dialog"], [role="alertdialog"], .px-modal-head, .px-close, [data-px-fullscreen-backdrop="true"]';

function stripTransformDecls(cssText: string | null): string {
  if (!cssText) return '';
  return cssText
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false;
      const colon = part.indexOf(':');
      if (colon === -1) return true;
      const prop = part.slice(0, colon).trim().toLowerCase();
      return (
        prop !== 'transform' &&
        prop !== '-webkit-transform' &&
        prop !== 'translate' &&
        prop !== 'scale' &&
        prop !== 'rotate'
      );
    })
    .join(';');
}

function isPureTransformStyleMutation(el: HTMLElement, oldValue: string | null): boolean {
  const nextValue = el.getAttribute('style');
  if (nextValue === oldValue) return true;
  return stripTransformDecls(oldValue) === stripTransformDecls(nextValue);
}

function nodeMayAffectModals(node: Node): boolean {
  if (!(node instanceof HTMLElement)) return false;
  if (node.dataset.pxEnhancerInjected === 'true') return false;
  if (node.matches(RELEVANT_CHILD_SELECTOR)) return true;
  if (node.childElementCount > 0 && node.querySelector(RELEVANT_CHILD_SELECTOR) !== null) {
    return true;
  }
  return false;
}
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'object',
  'embed',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([tabindex="-1"])',
  'audio[controls]',
  'video[controls]',
  'summary',
].join(', ');

type FocusableDomElement = HTMLElement | SVGElement;

function isFocusableDomElement(el: unknown): el is FocusableDomElement {
  return el instanceof HTMLElement || el instanceof SVGElement;
}

function hasHiddenAncestor(el: Element, ignoreOpacity = false): boolean {
  let parent: Element | null = el.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const pStyle = window.getComputedStyle(parent);
    if (
      pStyle.display === 'none' ||
      pStyle.visibility === 'hidden' ||
      pStyle.visibility === 'collapse' ||
      (!ignoreOpacity && Number.parseFloat(pStyle.opacity || '1') <= 0.01)
    ) {
      return true;
    }
    parent = parent.parentElement;
  }
  return false;
}

function getFocusableElements(container: HTMLElement): FocusableDomElement[] {
  const candidates = Array.from(container.querySelectorAll<Element>(FOCUSABLE_SELECTOR)).filter(
    isFocusableDomElement
  );
  const eligible = candidates.filter((el) => {
    if (!el.isConnected) return false;
    const rawTabIndex = el.getAttribute('tabindex');
    const parsedTabIndex = rawTabIndex !== null ? Number.parseInt(rawTabIndex, 10) : el.tabIndex;
    const effectiveTabIndex = Number.isFinite(parsedTabIndex) ? parsedTabIndex : el.tabIndex;
    if (effectiveTabIndex < 0) return false;
    if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return false;
    try {
      if (el.matches(':disabled')) return false;
    } catch {
      // ignore unsupported selector
    }
    if (el.closest('[aria-hidden="true"], [inert], [hidden]')) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.visibility === 'collapse'
    ) {
      return false;
    }
    if (style.display === 'contents') {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) return false;
    } else if (el.getClientRects().length === 0) {
      if (el instanceof SVGElement) {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 && rect.height <= 0) return false;
      } else {
        return false;
      }
    }
    if (hasHiddenAncestor(el, true)) return false;
    return true;
  });

  const checkedRadioNames = new Map<HTMLFormElement | null, Set<string>>();
  for (const el of eligible) {
    if (el instanceof HTMLInputElement && el.type === 'radio' && el.name && el.checked) {
      const formKey = el.form ?? null;
      let names = checkedRadioNames.get(formKey);
      if (!names) {
        names = new Set<string>();
        checkedRadioNames.set(formKey, names);
      }
      names.add(el.name);
    }
  }

  return eligible.filter((el) => {
    if (el instanceof HTMLInputElement && el.type === 'radio' && el.name && !el.checked) {
      const names = checkedRadioNames.get(el.form ?? null);
      if (names?.has(el.name)) {
        return false;
      }
    }
    return true;
  });
}

const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'image',
  'file',
  'color',
  'hidden',
]);

function isTextEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'INPUT') {
    const inputType = ((target as HTMLInputElement).type || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  return tag === 'TEXTAREA';
}

function isEditableElement(target: EventTarget | null): boolean {
  if (isTextEditableElement(target)) return true;
  return target instanceof HTMLElement && target.tagName === 'SELECT';
}

function getTopmostActiveOverlay(requireModal = false): HTMLElement | null {
  const raw = Array.from(
    document.querySelectorAll<HTMLElement>(TOPMOST_OVERLAY_SELECTOR)
  ).filter(
    (el) =>
      isModalOverlayVisible(el) &&
      el.getClientRects().length > 0 &&
      (!requireModal || el.getAttribute('aria-modal') !== 'false')
  );
  if (raw.length === 0) return null;

  // Deduplicate outer [role="dialog"] backdrops that simply wrap an inner .px-modal
  const active = raw.filter((el) => {
    if (el.classList.contains('px-modal')) return true;
    return !raw.some(
      (other) => other !== el && other.classList.contains('px-modal') && el.contains(other)
    );
  });
  if (active.length === 0) return null;

  const sorted = [...active].sort(compareDialogStackingOrder);
  return sorted[sorted.length - 1];
}

function isModalChromeUtilityButton(el: FocusableDomElement): boolean {
  if (el.classList.contains('px-close') || el.classList.contains('px-fullscreen-btn')) {
    return true;
  }
  const ariaLabel = (el.getAttribute('aria-label') ?? '').trim();
  return /^(关闭|close\b)/i.test(ariaLabel);
}

interface FocusStackEntry {
  modal: HTMLElement;
  returnFocusTo: FocusableDomElement | null;
}

function syncButtonState(btn: HTMLButtonElement, isFs: boolean) {
  const nextPressed = isFs ? 'true' : 'false';
  const nextIcon = isFs ? 'min' : 'max';
  const nextLabel = isFs ? '退出全屏模式' : '切换全屏模式';
  const nextTitle = isFs ? '退出全屏 · 恢复窗口 (Alt+Enter)' : '全屏游玩 / 放大窗口 (Alt+Enter)';
  if (btn.dataset.pxFsIcon !== nextIcon || !btn.firstElementChild) {
    btn.innerHTML = isFs ? MINIMIZE_SVG : MAXIMIZE_SVG;
    btn.dataset.pxFsIcon = nextIcon;
  }
  if (btn.title !== nextTitle) {
    btn.title = nextTitle;
  }
  if (btn.getAttribute('aria-label') !== nextLabel) {
    btn.setAttribute('aria-label', nextLabel);
  }
  if (btn.getAttribute('aria-pressed') !== nextPressed) {
    btn.setAttribute('aria-pressed', nextPressed);
  }
}

function isModalOverlayVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.closest('[aria-hidden="true"], [inert], [hidden]')) return false;
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.visibility === 'collapse' ||
    Number.parseFloat(style.opacity || '1') <= 0.01
  ) {
    return false;
  }
  return !hasHiddenAncestor(el);
}

function getActiveModalOverlays(): HTMLElement[] {
  const all = Array.from(
    document.querySelectorAll<HTMLElement>(MODAL_OVERLAY_SELECTOR)
  ).filter((el) => isModalOverlayVisible(el) && el.getAttribute('aria-modal') !== 'false');
  if (all.length <= 1) return all;
  // Deduplicate outer [role="dialog"] backdrops that simply wrap an inner .px-modal
  return all.filter((el) => {
    if (el.classList.contains('px-modal')) return true;
    return !all.some(
      (other) => other !== el && other.classList.contains('px-modal') && el.contains(other)
    );
  });
}

function isRestorableFocusTarget(el: Element | null): el is FocusableDomElement {
  if (!isFocusableDomElement(el)) return false;
  if (!el.isConnected) return false;
  if (el === document.body || el === document.documentElement) return false;
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return false;
  try {
    if (el.matches(':disabled')) return false;
  } catch {
    // ignore unsupported selector
  }
  if (el.closest('[aria-hidden="true"], [inert], [hidden]')) return false;
  if (el.getClientRects().length === 0) {
    if (el instanceof SVGElement) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) return false;
    } else {
      return false;
    }
  }
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.pointerEvents === 'none'
  ) {
    return false;
  }
  return true;
}

/**
 * Global zero-boilerplate Windowed / Fullscreen enhancer for all `.px-modal` windows
 * (arcade mini-games, trophy hall, journal, kitchen, garden, maps, etc.).
 * Supports the injected pixel Fullscreen button, `Alt+Enter` hotkey, Escape-to-exit-fullscreen,
 * and a safe modal focus-restoration stack.
 */
export function GlobalModalFullscreenEnhancer() {
  useEffect(() => {
    let active = true;
    let enhanceRafId: number | null = null;
    let resizeRafId: number | null = null;
    const initialFocusRafIds = new Set<number>();
    const injectedButtons = new Map<HTMLButtonElement, EventListener>();
    const focusStack: FocusStackEntry[] = [];
    const pendingReturnFocus = new WeakMap<HTMLElement, FocusableDomElement>();
    let lastFocusedEl: FocusableDomElement | null = null;
    let suppressEscapeUntilKeyUp = false;

    const scheduleResizeDispatch = () => {
      if (resizeRafId !== null) {
        window.cancelAnimationFrame(resizeRafId);
      }
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = null;
        if (!active) return;
        window.dispatchEvent(new Event('resize'));
      });
    };

    const syncFullscreenBackdrop = (modal: HTMLElement, isFs: boolean) => {
      const parent = modal.parentElement;
      if (
        !parent ||
        parent === document.body ||
        parent === document.documentElement ||
        parent.id === 'root' ||
        parent.classList.contains('game-stage-viewport') ||
        parent.classList.contains('world-stage-fullbleed')
      ) {
        return;
      }
      if (isFs && isModalOverlayVisible(modal)) {
        if (parent.getAttribute('data-px-fullscreen-backdrop') !== 'true') {
          const parentZ = Number.parseInt(window.getComputedStyle(parent).zIndex, 10);
          // Never demote overlays already stacked at or above fullscreen z-72 (e.g. z-[75]/[76]/[80]/[90])
          if (Number.isFinite(parentZ) && parentZ >= 72) {
            return;
          }
          parent.setAttribute('data-px-fullscreen-backdrop', 'true');
        }
      } else {
        const hasOtherFsChild = Array.from(parent.children).some(
          (child) =>
            child !== modal &&
            child instanceof HTMLElement &&
            child.classList.contains('px-modal') &&
            child.getAttribute('data-px-fullscreen') === 'true' &&
            isModalOverlayVisible(child)
        );
        if (!hasOtherFsChild) {
          parent.removeAttribute('data-px-fullscreen-backdrop');
        }
      }
    };

    const pruneStaleFullscreenBackdrops = () => {
      const backdrops = document.querySelectorAll<HTMLElement>(
        '[data-px-fullscreen-backdrop="true"]'
      );
      backdrops.forEach((backdrop) => {
        const hasFsChild = Array.from(backdrop.children).some(
          (child) =>
            child instanceof HTMLElement &&
            child.classList.contains('px-modal') &&
            child.getAttribute('data-px-fullscreen') === 'true' &&
            isModalOverlayVisible(child)
        );
        if (!hasFsChild) {
          backdrop.removeAttribute('data-px-fullscreen-backdrop');
        }
      });
    };

    const toggleModalFullscreen = (modal: HTMLElement, btn?: HTMLButtonElement | null) => {
      const next = modal.getAttribute('data-px-fullscreen') !== 'true';
      if (next) {
        modal.setAttribute('data-px-fullscreen', 'true');
      } else {
        modal.removeAttribute('data-px-fullscreen');
      }
      syncFullscreenBackdrop(modal, next);
      const head = modal.querySelector<HTMLElement>('.px-modal-head');
      const ownHead = head && head.closest('.px-modal') === modal ? head : null;
      const targetBtn =
        btn ?? ownHead?.querySelector<HTMLButtonElement>('.px-fullscreen-btn') ?? null;
      if (targetBtn) {
        syncButtonState(targetBtn, next);
        if (document.activeElement === targetBtn) {
          targetBtn.blur();
          if (!modal.hasAttribute('tabindex')) {
            modal.tabIndex = -1;
          }
          try {
            modal.focus({ preventScroll: true });
          } catch {
            // ignore focus errors on restricted elements
          }
        }
      }
      try {
        soundEngine.playClick();
      } catch {
        // ignore audio init errors
      }
      // Notify canvas/WebGL/ResizeObserver layouts on the next animation frame
      scheduleResizeDispatch();
    };

    const enhanceModalsInDom = () => {
      if (!active) return;
      if (lastFocusedEl && !lastFocusedEl.isConnected) {
        lastFocusedEl = null;
      }
      // Prune detached buttons from tracking map and detach click listeners
      for (const [btn, onClick] of injectedButtons) {
        if (!btn.isConnected) {
          btn.removeEventListener('click', onClick);
          injectedButtons.delete(btn);
        }
      }
      pruneStaleFullscreenBackdrops();

      const modals = document.querySelectorAll<HTMLElement>('.px-modal');
      modals.forEach((modal) => {
        const isFs = modal.getAttribute('data-px-fullscreen') === 'true';
        syncFullscreenBackdrop(modal, isFs);
        if (modal.getAttribute('data-no-fullscreen') === 'true') return;
        // Skip tiny confirmation/alert popups (< 340x260) that shouldn't go fullscreen
        const rect = modal.getBoundingClientRect();
        if (rect.width > 0 && rect.width < 340 && rect.height > 0 && rect.height < 260) return;

        const head = modal.querySelector<HTMLElement>('.px-modal-head');
        if (!head || head.closest('.px-modal') !== modal) return;

        const existingBtn = head.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
        if (existingBtn && existingBtn.closest('.px-modal-head') === head) {
          syncButtonState(existingBtn, isFs);
          return;
        }

        const closeBtn = head.querySelector<HTMLElement>('.px-close');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.pxEnhancerInjected = 'true';
        syncButtonState(btn, isFs);
        const onClick: EventListener = (e) => {
          e.stopPropagation();
          toggleModalFullscreen(modal, btn);
        };
        btn.addEventListener('click', onClick);
        injectedButtons.set(btn, onClick);

        // Never reparent React-managed DOM nodes (avoids removeChild mismatch on unmount)
        // and guarantee clearance so `.px-fullscreen-btn` never overlaps `.px-close`.
        if (closeBtn && closeBtn.parentElement) {
          const closePos = window.getComputedStyle(closeBtn).position;
          const isOutOfFlowClose = closePos === 'absolute' || closePos === 'fixed';
          if (isOutOfFlowClose) {
            const closeWidth = Math.ceil(closeBtn.getBoundingClientRect().width) || 30;
            btn.className = 'px-fullscreen-btn px-fs-auto-left';
            btn.style.marginRight = `${closeWidth + 8}px`;
            head.appendChild(btn);
          } else {
            const parentIsHead = closeBtn.parentElement === head;
            const parentStyle = window.getComputedStyle(closeBtn.parentElement);
            const colGap = Number.parseFloat(parentStyle.columnGap || parentStyle.gap || '0');
            const needsGapRight = !Number.isFinite(colGap) || colGap < 4;
            btn.className = [
              'px-fullscreen-btn',
              parentIsHead ? 'px-fs-auto-left' : '',
              needsGapRight ? 'px-fs-gap-right' : '',
            ]
              .filter(Boolean)
              .join(' ');
            closeBtn.parentElement.insertBefore(btn, closeBtn);
          }
        } else {
          btn.className = 'px-fullscreen-btn px-fs-auto-left';
          head.appendChild(btn);
        }
      });
    };

    const syncFocusStack = () => {
      if (!active) return;
      if (lastFocusedEl && !lastFocusedEl.isConnected) {
        lastFocusedEl = null;
      }
      const currentModals = getActiveModalOverlays();
      const currentSet = new Set(currentModals);

      const removedEntries: Array<{ entry: FocusStackEntry; wasTop: boolean }> = [];
      for (let i = focusStack.length - 1; i >= 0; i--) {
        if (!currentSet.has(focusStack[i].modal)) {
          removedEntries.push({
            entry: focusStack[i],
            wasTop: i === focusStack.length - 1,
          });
          focusStack.splice(i, 1);
        }
      }

      const trackedSet = new Set(focusStack.map((e) => e.modal));
      const addedModals = currentModals.filter((m) => !trackedSet.has(m));
      const replacedReturnTarget =
        removedEntries
          .map((r) => r.entry.returnFocusTo)
          .find((candidate): candidate is FocusableDomElement => Boolean(candidate && isRestorableFocusTarget(candidate))) ??
        null;

      for (const modal of addedModals) {
        let returnFocusTo: FocusableDomElement | null = pendingReturnFocus.get(modal) ?? null;
        pendingReturnFocus.delete(modal);

        if (!returnFocusTo) {
          const activeEl = document.activeElement;
          if (
            isFocusableDomElement(activeEl) &&
            activeEl.isConnected &&
            activeEl !== document.body &&
            activeEl !== document.documentElement &&
            !modal.contains(activeEl)
          ) {
            returnFocusTo = activeEl;
          } else if (
            lastFocusedEl &&
            lastFocusedEl.isConnected &&
            lastFocusedEl !== document.body &&
            lastFocusedEl !== document.documentElement &&
            !modal.contains(lastFocusedEl) &&
            isFocusableDomElement(activeEl) &&
            modal.contains(activeEl)
          ) {
            returnFocusTo = lastFocusedEl;
          } else if (
            replacedReturnTarget &&
            replacedReturnTarget.isConnected &&
            !modal.contains(replacedReturnTarget)
          ) {
            returnFocusTo = replacedReturnTarget;
          }
        }

        focusStack.push({ modal, returnFocusTo });

        if (modal.getAttribute('aria-modal') !== 'false') {
          const rafId = window.requestAnimationFrame(() => {
            initialFocusRafIds.delete(rafId);
            if (!active || !modal.isConnected || !isModalOverlayVisible(modal)) return;
            if (modal.getAttribute('aria-modal') === 'false') return;
            const topModal = getTopmostActiveOverlay(true);
            if (topModal && topModal !== modal && !modal.contains(topModal)) return;
            const activeEl = document.activeElement;
            if (isFocusableDomElement(activeEl) && modal.contains(activeEl)) return;
            if (
              isFocusableDomElement(activeEl) &&
              activeEl !== document.body &&
              activeEl !== document.documentElement
            ) {
              const activeOwner = activeEl.closest<HTMLElement>(TOPMOST_OVERLAY_SELECTOR);
              if (
                activeOwner &&
                activeOwner !== modal &&
                !modal.contains(activeOwner) &&
                compareDialogStackingOrder(activeOwner, modal) >= 0
              ) {
                return;
              }
            }
            const focusables = getFocusableElements(modal);
            const preferred =
              focusables.find((el) => !isModalChromeUtilityButton(el)) ??
              focusables[0] ??
              null;
            if (preferred) {
              try {
                preferred.focus({ preventScroll: true });
              } catch {
                // ignore focus errors on restricted elements
              }
            } else {
              if (!modal.hasAttribute('tabindex')) {
                modal.tabIndex = -1;
              }
              try {
                modal.focus({ preventScroll: true });
              } catch {
                // ignore focus errors on restricted elements
              }
            }
          });
          initialFocusRafIds.add(rafId);
        }
      }

      // Restore focus cleanly if a modal unmounted and no new modal took over
      if (addedModals.length === 0 && removedEntries.length > 0) {
        const remainingTop =
          getTopmostActiveOverlay(true) ?? focusStack[focusStack.length - 1]?.modal ?? null;
        const activeEl = document.activeElement;
        const noOtherElementTookFocus =
          !activeEl ||
          activeEl === document.body ||
          activeEl === document.documentElement ||
          !activeEl.isConnected;
        const shouldRestoreFocus =
          removedEntries.some((r) => r.wasTop) || noOtherElementTookFocus;
        const focusEscapedRemainingTop = Boolean(
          remainingTop && (!activeEl || !remainingTop.contains(activeEl)),
        );

        if (shouldRestoreFocus && (noOtherElementTookFocus || focusEscapedRemainingTop)) {
          // removedEntries is collected in reverse-pop order (topmost child B -> parent A):
          // walk it to find the first restorable opener allowed by the remaining stack.
          let target: FocusableDomElement | null = null;
          for (const removed of removedEntries) {
            if (
              removed.entry.modal.getAttribute('data-no-focus-restore') === 'true' ||
              removed.entry.modal
                .closest('[role="dialog"]')
                ?.getAttribute('data-no-focus-restore') === 'true'
            ) {
              continue;
            }
            const candidate = removed.entry.returnFocusTo;
            if (!candidate || !isRestorableFocusTarget(candidate)) continue;
            const allowedByStack = !remainingTop || remainingTop.contains(candidate);
            if (allowedByStack) {
              target = candidate;
              break;
            }
          }

          if (target) {
            try {
              target.focus({ preventScroll: true });
            } catch {
              // ignore focus errors on restricted elements
            }
          } else if (remainingTop && remainingTop.isConnected && isModalOverlayVisible(remainingTop)) {
            const focusables = getFocusableElements(remainingTop);
            const fallback =
              focusables.find((el) => !isModalChromeUtilityButton(el)) ??
              focusables[0] ??
              null;
            if (fallback) {
              try {
                fallback.focus({ preventScroll: true });
              } catch {
                // ignore focus errors on restricted elements
              }
            } else {
              if (!remainingTop.hasAttribute('tabindex')) {
                remainingTop.tabIndex = -1;
              }
              try {
                remainingTop.focus({ preventScroll: true });
              } catch {
                // ignore focus errors on restricted elements
              }
            }
          }
        }
      }
    };

    let mountedModalsCache: HTMLElement[] = [];
    let pendingChildListSync = false;
    let pendingModalAttrSync = false;

    const refreshMountedModalsCache = () => {
      mountedModalsCache = Array.from(
        document.querySelectorAll<HTMLElement>(TOPMOST_OVERLAY_SELECTOR)
      );
    };

    const scheduleEnhance = () => {
      if (enhanceRafId !== null) return;
      enhanceRafId = window.requestAnimationFrame(() => {
        enhanceRafId = null;
        if (!active) return;
        const needChildListSync = pendingChildListSync;
        const needAttrSync = pendingModalAttrSync;
        pendingChildListSync = false;
        pendingModalAttrSync = false;
        if (needChildListSync) {
          refreshMountedModalsCache();
        }
        if (needChildListSync || needAttrSync) {
          pruneStaleFullscreenBackdrops();
          syncFocusStack();
        }
        enhanceModalsInDom();
      });
    };

    const onFocusIn = (e: FocusEvent) => {
      if (lastFocusedEl && !lastFocusedEl.isConnected) {
        lastFocusedEl = null;
      }
      const target = e.target;
      if (!isFocusableDomElement(target)) return;
      const owningModal = target.closest<HTMLElement>(MODAL_OVERLAY_SELECTOR);
      if (
        owningModal &&
        !focusStack.some(
          (entry) =>
            entry.modal === owningModal ||
            entry.modal.contains(owningModal) ||
            owningModal.contains(entry.modal)
        )
      ) {
        const prev =
          isFocusableDomElement(e.relatedTarget) && !owningModal.contains(e.relatedTarget)
            ? e.relatedTarget
            : lastFocusedEl && !owningModal.contains(lastFocusedEl)
              ? lastFocusedEl
              : null;
        if (
          prev &&
          prev.isConnected &&
          prev !== document.body &&
          prev !== document.documentElement
        ) {
          if (!pendingReturnFocus.has(owningModal)) {
            pendingReturnFocus.set(owningModal, prev);
          }
          const innerPx = owningModal.classList.contains('px-modal')
            ? owningModal
            : owningModal.querySelector<HTMLElement>('.px-modal');
          if (innerPx && !pendingReturnFocus.has(innerPx)) {
            pendingReturnFocus.set(innerPx, prev);
          }
        }
      }
      if (target !== document.body && target !== document.documentElement) {
        lastFocusedEl = target;
      }
    };

    const onFocusOut = (e: FocusEvent) => {
      if (e.relatedTarget === null) {
        queueMicrotask(() => {
          if (!active) return;
          if (!document.activeElement || document.activeElement === document.body) {
            lastFocusedEl = null;
          }
        });
      }
    };

    refreshMountedModalsCache();
    syncFocusStack();
    enhanceModalsInDom();

    const observer = new MutationObserver((mutations) => {
      let hasChildListChange = false;
      let hasModalAttrChange = false;

      for (const m of mutations) {
        if (m.type === 'childList') {
          if (!hasChildListChange) {
            for (let i = 0; i < m.addedNodes.length; i++) {
              if (nodeMayAffectModals(m.addedNodes[i])) {
                hasChildListChange = true;
                break;
              }
            }
            if (!hasChildListChange) {
              for (let i = 0; i < m.removedNodes.length; i++) {
                const removed = m.removedNodes[i];
                if (
                  nodeMayAffectModals(removed) ||
                  (removed instanceof HTMLElement &&
                    (mountedModalsCache.some(
                      (modal) => !modal.isConnected || removed === modal || removed.contains(modal)
                    ) ||
                      focusStack.some(
                        (entry) =>
                          !entry.modal.isConnected ||
                          removed === entry.modal ||
                          removed.contains(entry.modal)
                      )))
                ) {
                  hasChildListChange = true;
                  break;
                }
              }
            }
          }
        } else if (m.type === 'attributes' && m.target instanceof HTMLElement) {
          if (m.attributeName === 'data-px-fullscreen') {
            const isFs = m.target.getAttribute('data-px-fullscreen') === 'true';
            syncFullscreenBackdrop(m.target, isFs);
            const btn = m.target.querySelector<HTMLButtonElement>('.px-fullscreen-btn');
            if (btn && btn.closest('.px-modal') === m.target) {
              syncButtonState(btn, isFs);
            }
          } else if (!hasModalAttrChange && !hasChildListChange) {
            const target = m.target;
            const isDirectModalOrBackdrop =
              target.matches(TOPMOST_OVERLAY_SELECTOR) ||
              target.getAttribute('data-px-fullscreen-backdrop') === 'true' ||
              focusStack.some((entry) => target === entry.modal);
            if (isDirectModalOrBackdrop) {
              if (
                m.attributeName !== 'style' ||
                !isPureTransformStyleMutation(target, m.oldValue)
              ) {
                hasModalAttrChange = true;
              }
            } else if (target.childElementCount > 0) {
              const isStrictAncestorOfModal =
                focusStack.some(
                  (entry) => entry.modal.isConnected && target.contains(entry.modal)
                ) ||
                mountedModalsCache.some(
                  (modal) => modal.isConnected && target.contains(modal)
                );
              if (
                isStrictAncestorOfModal &&
                (m.attributeName !== 'style' || !isPureTransformStyleMutation(target, m.oldValue))
              ) {
                hasModalAttrChange = true;
              }
            }
          }
        }
      }
      if (hasChildListChange) {
        pendingChildListSync = true;
        scheduleEnhance();
      } else if (hasModalAttrChange) {
        pendingModalAttrSync = true;
        scheduleEnhance();
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: [
        'data-px-fullscreen',
        'hidden',
        'aria-hidden',
        'inert',
        'aria-modal',
        'class',
        'style',
      ],
    });

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        suppressEscapeUntilKeyUp = false;
      }
    };

    const onWindowBlur = () => {
      suppressEscapeUntilKeyUp = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;

      if (e.key === 'Escape' && suppressEscapeUntilKeyUp) {
        if (e.repeat) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        suppressEscapeUntilKeyUp = false;
      }

      const topOverlay = getTopmostActiveOverlay();
      if (
        topOverlay &&
        (topOverlay.getAttribute('data-keybind-capturing') === 'true' ||
          Boolean(topOverlay.closest('[data-keybind-capturing="true"]')))
      ) {
        return;
      }

      const modalOverlay =
        topOverlay?.getAttribute('aria-modal') === 'false'
          ? getTopmostActiveOverlay(true)
          : topOverlay;

      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        !e.repeat &&
        e.key === 'Enter'
      ) {
        if (
          !modalOverlay ||
          !modalOverlay.classList.contains('px-modal') ||
          modalOverlay.getAttribute('data-no-fullscreen') === 'true' ||
          modalOverlay.getAttribute('data-keybind-capturing') === 'true' ||
          Boolean(modalOverlay.closest('[data-keybind-capturing="true"]'))
        ) {
          return;
        }
        if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
          return;
        }
        const isCurrentlyFs = modalOverlay.getAttribute('data-px-fullscreen') === 'true';
        if (!isCurrentlyFs) {
          const head = modalOverlay.querySelector<HTMLElement>('.px-modal-head');
          if (!head || head.closest('.px-modal') !== modalOverlay) {
            return;
          }
          const rect = modalOverlay.getBoundingClientRect();
          if (rect.width < 340 && rect.height < 260) {
            return;
          }
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleModalFullscreen(modalOverlay);
        return;
      }

      // Pressing Escape while in fullscreen restores windowed mode first instead of closing the modal,
      // unless focus is inside an editable input (let input-blur handlers run first) or a non-modal popover sits on top.
      if (
        e.key === 'Escape' &&
        !e.repeat &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        topOverlay &&
        topOverlay.classList.contains('px-modal') &&
        topOverlay.getAttribute('data-no-fullscreen') !== 'true' &&
        topOverlay.getAttribute('data-px-fullscreen') === 'true'
      ) {
        if (e.isTrusted && typeof document !== 'undefined' && document.fullscreenElement) {
          return;
        }
        if (topOverlay.getAttribute('data-esc-substate') === 'true') {
          return;
        }
        if (isTextEditableElement(e.target) || isTextEditableElement(document.activeElement)) {
          return;
        }
        suppressEscapeUntilKeyUp = true;
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleModalFullscreen(topOverlay);
      }
    };

    const onTabFocusTrap = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;

      const topOverlay = getTopmostActiveOverlay();
      if (
        topOverlay &&
        (topOverlay.getAttribute('data-keybind-capturing') === 'true' ||
          Boolean(topOverlay.closest('[data-keybind-capturing="true"]')))
      ) {
        return;
      }

      const activeEl = isFocusableDomElement(document.activeElement)
        ? document.activeElement
        : null;
      if (
        topOverlay?.getAttribute('aria-modal') === 'false' &&
        activeEl &&
        topOverlay.contains(activeEl)
      ) {
        return;
      }

      const trapOverlay =
        topOverlay && topOverlay.getAttribute('aria-modal') === 'false'
          ? getTopmostActiveOverlay(true)
          : topOverlay;
      if (
        !trapOverlay ||
        trapOverlay.getAttribute('aria-modal') === 'false' ||
        trapOverlay.getAttribute('data-keybind-capturing') === 'true' ||
        Boolean(trapOverlay.closest('[data-keybind-capturing="true"]'))
      ) {
        return;
      }

      const focusables = getFocusableElements(trapOverlay);
      if (focusables.length === 0) {
        e.preventDefault();
        if (!trapOverlay.hasAttribute('tabindex')) {
          trapOverlay.tabIndex = -1;
        }
        try {
          trapOverlay.focus({ preventScroll: true });
        } catch {
          // ignore focus errors on restricted elements
        }
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const insideOverlay = Boolean(activeEl && trapOverlay.contains(activeEl));

      if (!insideOverlay) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus({ preventScroll: true });
        return;
      }

      if (focusables.length === 1) {
        e.preventDefault();
        first.focus({ preventScroll: true });
        return;
      }

      const activeIdx = activeEl ? focusables.indexOf(activeEl) : -1;
      if (activeIdx === -1 && activeEl) {
        if (e.shiftKey && Boolean(activeEl.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)) {
          e.preventDefault();
          last.focus({ preventScroll: true });
        } else if (
          !e.shiftKey &&
          Boolean(last.compareDocumentPosition(activeEl) & Node.DOCUMENT_POSITION_FOLLOWING)
        ) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
        return;
      }

      if (e.shiftKey && activeEl === first) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && activeEl === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('keydown', onTabFocusTrap);

    return () => {
      active = false;
      suppressEscapeUntilKeyUp = false;
      observer.disconnect();
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('keydown', onTabFocusTrap);
      if (enhanceRafId !== null) window.cancelAnimationFrame(enhanceRafId);
      if (resizeRafId !== null) window.cancelAnimationFrame(resizeRafId);
      initialFocusRafIds.forEach((id) => window.cancelAnimationFrame(id));
      initialFocusRafIds.clear();
      for (const [btn, onClick] of injectedButtons) {
        btn.removeEventListener('click', onClick);
        if (btn.isConnected) btn.remove();
      }
      injectedButtons.clear();
      document
        .querySelectorAll<HTMLElement>('.px-modal[data-px-fullscreen="true"]')
        .forEach((el) => el.removeAttribute('data-px-fullscreen'));
      document
        .querySelectorAll<HTMLElement>('[data-px-fullscreen-backdrop="true"]')
        .forEach((el) => el.removeAttribute('data-px-fullscreen-backdrop'));
      focusStack.length = 0;
      mountedModalsCache.length = 0;
      lastFocusedEl = null;
    };
  }, []);

  return null;
}
