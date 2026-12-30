/**
 * Shared O(1) visible-dialog tracker backed by a single rAF-coalesced MutationObserver.
 *
 * Eliminates 60Hz `document.querySelectorAll` + `window.getComputedStyle` + `getClientRects`
 * forced synchronous layouts inside game/scene `requestAnimationFrame` loops and gamepad ticks.
 */

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';
const MODAL_OR_DIALOG_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .px-modal:not([aria-modal="false"])';

export function isDialogElementVisible(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (!el.isConnected || el.hidden) return false;
  if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.visibility === 'collapse' ||
    Number.parseFloat(style.opacity || '1') <= 0.01
  ) {
    return false;
  }
  if (el.getClientRects().length === 0) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  let parent: HTMLElement | null = el.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const pStyle = window.getComputedStyle(parent);
    if (
      pStyle.display === 'none' ||
      pStyle.visibility === 'hidden' ||
      pStyle.visibility === 'collapse' ||
      Number.parseFloat(pStyle.opacity || '1') <= 0.01
    ) {
      return false;
    }
    parent = parent.parentElement;
  }
  return true;
}

interface StackingLayer {
  el: HTMLElement;
  z: number;
}

function createsNonZIndexStackingContext(style: CSSStyleDeclaration): boolean {
  const opacity = Number.parseFloat(style.opacity || '1');
  const extStyle = style as CSSStyleDeclaration & {
    translate?: string;
    scale?: string;
    rotate?: string;
    maskImage?: string;
    webkitMaskImage?: string;
    containerType?: string;
  };
  const willChange = style.willChange || '';
  const containerType =
    extStyle.containerType || style.getPropertyValue?.('container-type') || '';
  return (
    style.position === 'fixed' ||
    style.position === 'sticky' ||
    (Boolean(style.transform) && style.transform !== 'none') ||
    (Boolean(extStyle.translate) && extStyle.translate !== 'none') ||
    (Boolean(extStyle.scale) && extStyle.scale !== 'none') ||
    (Boolean(extStyle.rotate) && extStyle.rotate !== 'none') ||
    (Boolean(style.filter) && style.filter !== 'none') ||
    (Boolean(style.backdropFilter) && style.backdropFilter !== 'none') ||
    (Boolean(style.perspective) && style.perspective !== 'none') ||
    (Boolean(style.mixBlendMode) && style.mixBlendMode !== 'normal') ||
    (Boolean(style.clipPath) && style.clipPath !== 'none') ||
    (Boolean(extStyle.maskImage) && extStyle.maskImage !== 'none') ||
    (Boolean(extStyle.webkitMaskImage) && extStyle.webkitMaskImage !== 'none') ||
    style.isolation === 'isolate' ||
    (Number.isFinite(opacity) && opacity < 1) ||
    /\b(layout|paint|strict|content)\b/.test(style.contain || '') ||
    /\b(transform|opacity|filter|backdrop-filter|perspective|clip-path|mask)\b/i.test(willChange) ||
    /\b(size|inline-size)\b/i.test(containerType)
  );
}

function canUseZIndex(el: HTMLElement, style: CSSStyleDeclaration): boolean {
  if (Boolean(style.position) && style.position !== 'static') {
    return true;
  }
  const parent = el.parentElement;
  if (!parent) return false;
  const parentDisplay = window.getComputedStyle(parent).display;
  return (
    parentDisplay === 'flex' ||
    parentDisplay === 'inline-flex' ||
    parentDisplay === 'grid' ||
    parentDisplay === 'inline-grid'
  );
}

function getDialogStackingChain(el: HTMLElement): StackingLayer[] {
  const chain: StackingLayer[] = [];
  let positionedLeaf: HTMLElement | null = null;
  let cur: HTMLElement | null = el;
  while (
    cur &&
    cur !== document.body &&
    cur !== document.documentElement &&
    cur.id !== 'root'
  ) {
    const style = window.getComputedStyle(cur);
    const hasEffectiveZIndex =
      Boolean(style.zIndex) && style.zIndex !== 'auto' && canUseZIndex(cur, style);
    if (hasEffectiveZIndex) {
      const parsed = Number.parseInt(style.zIndex, 10);
      if (Number.isFinite(parsed)) {
        chain.push({ el: cur, z: parsed });
      }
    } else if (createsNonZIndexStackingContext(style)) {
      chain.push({ el: cur, z: 0 });
    } else if (
      chain.length === 0 &&
      !positionedLeaf &&
      Boolean(style.position) &&
      style.position !== 'static'
    ) {
      positionedLeaf = cur;
    }
    cur = cur.parentElement;
  }
  chain.reverse();
  if (positionedLeaf) {
    chain.push({ el: positionedLeaf, z: 0 });
  }
  if (chain.length === 0 && el.matches('.px-modal[data-px-fullscreen="true"]')) {
    chain.push({ el, z: 72 });
  }
  return chain;
}

export function compareDialogStackingOrder(a: HTMLElement, b: HTMLElement): number {
  if (a === b) return 0;
  const chainA = getDialogStackingChain(a);
  const chainB = getDialogStackingChain(b);
  const len = Math.max(chainA.length, chainB.length);
  for (let i = 0; i < len; i++) {
    const layerA = chainA[i];
    const layerB = chainB[i];
    if (layerA && layerB && layerA.el === layerB.el) continue;
    if (layerA && layerB) {
      if (layerA.z !== layerB.z) return layerA.z - layerB.z;
      break;
    }
    if (layerA) {
      return layerA.z < 0 ? -1 : 1;
    }
    if (layerB) {
      return layerB.z < 0 ? 1 : -1;
    }
  }
  const pos = a.compareDocumentPosition(b);
  if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
  if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
  return 0;
}

/**
 * Root-to-leaf CSS stacking-context comparator determining whether `el` (or a dialog nested inside `el`)
 * is the topmost visible modal/dialog overlay. Never uses flat `Math.max(zIndex)`, which breaks when
 * a lower-z stacking context contains a high-z child.
 */
export function isElementTopmostDialog(el: HTMLElement | null): boolean {
  if (!el || typeof document === 'undefined' || typeof window === 'undefined') {
    return true;
  }
  if (!el.isConnected || !isDialogElementVisible(el)) {
    return false;
  }
  const raw = Array.from(document.querySelectorAll(MODAL_OR_DIALOG_SELECTOR)).filter(
    isDialogElementVisible
  );
  if (raw.length === 0) return true;

  // Deduplicate outer [role="dialog"] wrappers that contain an inner .px-modal / [role="dialog"]
  const active = raw.filter(
    (node) => !raw.some((other) => other !== node && node.contains(other))
  );
  if (active.length === 0) return true;

  const sorted = [...active].sort(compareDialogStackingOrder);
  const topmost = sorted[sorted.length - 1];
  if (!topmost) return true;
  if (topmost === el || topmost.contains(el)) return true;
  if (
    el.contains(topmost) &&
    !el.classList.contains('px-modal') &&
    topmost.classList.contains('px-modal') &&
    topmost.parentElement?.closest(MODAL_OR_DIALOG_SELECTOR) === el &&
    active.filter((n) => el.contains(n)).length === 1
  ) {
    return true;
  }
  return false;
}

type Listener = () => void;

let observer: MutationObserver | null = null;
let initialized = false;
let dirty = true;
let scheduledRaf: number | null = null;
let cachedDialogs: HTMLElement[] = [];
let cachedModalOrDialogs: HTMLElement[] = [];
let cachedAllMounted: HTMLElement[] = [];
let cachedStackingOrder: HTMLElement[] = [];
let cachedAttrSignature = '';
const listeners = new Set<Listener>();

function computeModalAttrSignature(els: readonly HTMLElement[]): string {
  if (els.length === 0) return '';
  let sig = '';
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    if (i > 0) sig += '|';
    sig += `${el.getAttribute('aria-modal') ?? ''},${el.getAttribute('data-no-scrim') ?? ''},${el.getAttribute('data-cameo-dialog') ?? ''}`;
  }
  return sig;
}

function arraysEqual(a: readonly HTMLElement[], b: readonly HTMLElement[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function recomputeNow(): boolean {
  dirty = false;
  if (scheduledRaf !== null) {
    if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(scheduledRaf);
    }
    scheduledRaf = null;
  }
  if (typeof document === 'undefined') {
    const changed =
      cachedDialogs.length > 0 ||
      cachedModalOrDialogs.length > 0 ||
      cachedStackingOrder.length > 0 ||
      cachedAttrSignature !== '';
    cachedDialogs = [];
    cachedModalOrDialogs = [];
    cachedAllMounted = [];
    cachedStackingOrder = [];
    cachedAttrSignature = '';
    return changed;
  }
  const rawAll = Array.from(document.querySelectorAll(MODAL_OR_DIALOG_SELECTOR)).filter(
    (el): el is HTMLElement => el instanceof HTMLElement
  );
  cachedAllMounted = rawAll;
  const nextAll = rawAll.filter(isDialogElementVisible);
  const nextDialogs = nextAll.filter((el) => el.matches(DIALOG_SELECTOR));
  const nextStackingOrder =
    nextAll.length > 1 ? [...nextAll].sort(compareDialogStackingOrder) : nextAll;
  const nextAttrSignature = computeModalAttrSignature(nextAll);
  const changed =
    !arraysEqual(cachedDialogs, nextDialogs) ||
    !arraysEqual(cachedModalOrDialogs, nextAll) ||
    !arraysEqual(cachedStackingOrder, nextStackingOrder) ||
    cachedAttrSignature !== nextAttrSignature;
  cachedDialogs = nextDialogs;
  cachedModalOrDialogs = nextAll;
  cachedStackingOrder = nextStackingOrder;
  cachedAttrSignature = nextAttrSignature;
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
  if (scheduledRaf !== null) return;
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    if (recomputeNow()) notifyListeners();
    return;
  }
  scheduledRaf = window.requestAnimationFrame(() => {
    scheduledRaf = null;
    if (recomputeNow()) {
      notifyListeners();
    }
  });
}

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
          const isDirectDialog =
            t.matches(MODAL_OR_DIALOG_SELECTOR) || cachedAllMounted.includes(t);
          if (
            m.attributeName === 'role' ||
            m.attributeName === 'aria-modal' ||
            m.attributeName === 'data-no-scrim' ||
            m.attributeName === 'data-cameo-dialog' ||
            m.attributeName === 'data-px-fullscreen' ||
            m.attributeName === 'data-px-fullscreen-backdrop' ||
            isDirectDialog
          ) {
            relevant = true;
          } else if (cachedAllMounted.some((d) => t.contains(d))) {
            if (
              m.attributeName !== 'style' ||
              !isPureTransformStyleMutation(t, m.oldValue)
            ) {
              relevant = true;
            }
          } else if (
            t.childElementCount > 0 &&
            (m.attributeName === 'hidden' ||
              m.attributeName === 'aria-hidden' ||
              m.attributeName === 'inert') &&
            t.querySelector(MODAL_OR_DIALOG_SELECTOR) !== null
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
    attributeOldValue: true,
    attributeFilter: [
      'role',
      'aria-modal',
      'data-no-scrim',
      'data-cameo-dialog',
      'data-px-fullscreen',
      'data-px-fullscreen-backdrop',
      'hidden',
      'aria-hidden',
      'inert',
      'class',
      'style',
    ],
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
    if (excludeSelector && (el.matches(excludeSelector) || Boolean(el.closest(excludeSelector)))) continue;
    return true;
  }
  return false;
}

/**
 * Fresh synchronous query for rare event handlers (Escape / click) that may run before next rAF.
 */
export function getFreshVisibleDialogs(includePxModal = false): readonly HTMLElement[] {
  ensureInitialized();
  const pendingRecords = observer ? observer.takeRecords() : [];
  if (dirty || pendingRecords.length > 0) {
    if (recomputeNow()) {
      notifyListeners();
    }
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

const NON_BLOCKING_DIALOG_SELECTOR =
  '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]';

/**
 * Returns true when `el` is occluded beneath another visible blocking dialog overlay.
 * Non-blocking overlays (`aria-modal="false"`, `data-no-scrim="true"`, `data-cameo-dialog="true"`)
 * are ignored so cozy HUD cameos do not freeze underlying modal rAF loops.
 */
export function isElementOccludedByBlockingDialog(
  el: HTMLElement | null,
  options?: { fresh?: boolean }
): boolean {
  if (!el || typeof document === 'undefined') return false;
  const dialogs = options?.fresh ? getFreshVisibleDialogs(true) : getCachedVisibleDialogs(true);
  for (let i = 0; i < dialogs.length; i++) {
    const dlg = dialogs[i];
    if (dlg === el || el.contains(dlg) || dlg.contains(el)) continue;
    if (
      dlg.matches(NON_BLOCKING_DIALOG_SELECTOR) ||
      Boolean(dlg.closest(NON_BLOCKING_DIALOG_SELECTOR))
    ) {
      continue;
    }
    if (compareDialogStackingOrder(el, dlg) < 0) {
      return true;
    }
  }
  return false;
}
