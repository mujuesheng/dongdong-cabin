/**
 * Shared O(1) visible-dialog tracker backed by a single rAF-coalesced MutationObserver.
 *
 * Eliminates 60Hz `document.querySelectorAll` + `window.getComputedStyle` + `getClientRects`
 * forced synchronous layouts inside game/scene `requestAnimationFrame` loops and gamepad ticks.
 */

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';
const MODAL_OR_DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .px-modal';

export function isDialogElementVisible(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (!el.isConnected || el.hidden) return false;
  if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

type Listener = () => void;

let observer: MutationObserver | null = null;
let initialized = false;
let dirty = true;
let scheduledRaf = 0;
let cachedDialogs: HTMLElement[] = [];
let cachedModalOrDialogs: HTMLElement[] = [];
let cachedAllMounted: HTMLElement[] = [];
const listeners = new Set<Listener>();

function arraysEqual(a: readonly HTMLElement[], b: readonly HTMLElement[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function recomputeNow(): boolean {
  dirty = false;
  if (typeof document === 'undefined') {
    const changed = cachedDialogs.length > 0 || cachedModalOrDialogs.length > 0;
    cachedDialogs = [];
    cachedModalOrDialogs = [];
    cachedAllMounted = [];
    return changed;
  }
  const rawAll = Array.from(document.querySelectorAll(MODAL_OR_DIALOG_SELECTOR)).filter(
    (el): el is HTMLElement => el instanceof HTMLElement
  );
  cachedAllMounted = rawAll;
  const nextDialogs = Array.from(document.querySelectorAll(DIALOG_SELECTOR)).filter(isDialogElementVisible);
  const nextAll = rawAll.filter(isDialogElementVisible);
  const changed = !arraysEqual(cachedDialogs, nextDialogs) || !arraysEqual(cachedModalOrDialogs, nextAll);
  cachedDialogs = nextDialogs;
  cachedModalOrDialogs = nextAll;
  return changed;
}

function notifyListeners(): void {
  if (listeners.size === 0) return;
  for (const fn of Array.from(listeners)) {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  }
}

function scheduleRefresh(): void {
  dirty = true;
  if (scheduledRaf) return;
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    if (recomputeNow()) notifyListeners();
    return;
  }
  scheduledRaf = window.requestAnimationFrame(() => {
    scheduledRaf = 0;
    if (recomputeNow()) {
      notifyListeners();
    }
  });
}

function nodeMayAffectDialogs(node: Node): boolean {
  if (!(node instanceof HTMLElement)) return false;
  if (node.matches(MODAL_OR_DIALOG_SELECTOR)) return true;
  if (node.childElementCount > 0 && node.querySelector(MODAL_OR_DIALOG_SELECTOR) !== null) return true;
  return false;
}

function ensureInitialized(): void {
  if (initialized || typeof document === 'undefined' || !document.body) return;
  initialized = true;
  recomputeNow();
  if (typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver((records) => {
    let relevant = false;
    for (let i = 0; i < records.length; i++) {
      const m = records[i];
      if (m.type === 'childList') {
        for (let j = 0; j < m.addedNodes.length; j++) {
          if (nodeMayAffectDialogs(m.addedNodes[j])) {
            relevant = true;
            break;
          }
        }
        if (!relevant) {
          for (let j = 0; j < m.removedNodes.length; j++) {
            const removed = m.removedNodes[j];
            if (
              nodeMayAffectDialogs(removed) ||
              (removed instanceof HTMLElement &&
                cachedModalOrDialogs.some((d) => !d.isConnected || removed === d || removed.contains(d)))
            ) {
              relevant = true;
              break;
            }
          }
        }
      } else if (m.type === 'attributes') {
        const t = m.target;
        if (t instanceof HTMLElement) {
          if (
            m.attributeName === 'role' ||
            m.attributeName === 'aria-modal' ||
            t.matches(MODAL_OR_DIALOG_SELECTOR) ||
            cachedAllMounted.some((d) => t === d || t.contains(d)) ||
            (t.childElementCount > 0 &&
              (m.attributeName === 'hidden' ||
                m.attributeName === 'aria-hidden' ||
                m.attributeName === 'inert') &&
              t.querySelector(MODAL_OR_DIALOG_SELECTOR) !== null)
          ) {
            relevant = true;
          }
        }
      }
      if (relevant) break;
    }
    if (relevant) {
      scheduleRefresh();
    }
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['role', 'aria-modal', 'hidden', 'aria-hidden', 'inert', 'class', 'style'],
  });
}

/**
 * O(1) read for 60Hz rAF and gamepad loops. Never triggers DOM queries or forced reflows.
 */
export function getCachedVisibleDialogs(includePxModal = false): readonly HTMLElement[] {
  ensureInitialized();
  const list = includePxModal ? cachedModalOrDialogs : cachedDialogs;
  if (list.length === 0) return list;
  // Fast O(k) connectedness filter (k is typically 0..2) so unmounted dialogs drop immediately
  for (let i = 0; i < list.length; i++) {
    if (!list[i].isConnected) {
      return list.filter((el) => el.isConnected);
    }
  }
  return list;
}

/**
 * O(1) boolean check for 60Hz rAF and gamepad loops.
 */
export function hasCachedVisibleDialog(options?: {
  includePxModal?: boolean;
  excludeAttr?: string;
  excludeSelector?: string;
}): boolean {
  const list = getCachedVisibleDialogs(Boolean(options?.includePxModal));
  if (list.length === 0) return false;
  const excludeAttr = options?.excludeAttr;
  const excludeSelector = options?.excludeSelector;
  if (!excludeAttr && !excludeSelector) return true;
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (excludeAttr && el.hasAttribute(excludeAttr)) continue;
    if (excludeSelector && el.matches(excludeSelector)) continue;
    return true;
  }
  return false;
}

/**
 * Fresh synchronous query for rare event handlers (Escape / click) that may run before next rAF.
 */
export function getFreshVisibleDialogs(includePxModal = false): readonly HTMLElement[] {
  ensureInitialized();
  if (dirty) {
    recomputeNow();
  }
  return getCachedVisibleDialogs(includePxModal);
}

/**
 * Subscribe to rAF-coalesced visible-dialog list changes (replaces per-component body MutationObservers).
 */
export function subscribeVisibleDialogs(listener: Listener): () => void {
  ensureInitialized();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
