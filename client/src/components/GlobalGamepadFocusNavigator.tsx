import { useEffect, useRef, useState } from 'react';
import {
  getConnectedGamepadInfo,
  subscribeGamepadConnection,
  subscribeGamepadFrame,
  suppressHeldGamepadNavUntilRelease,
  type ConnectedGamepadInfo,
  type GamepadSnapshot,
} from '../lib/gamepadEngine';
import {
  GAME_SETTINGS_CHANGED_EVENT,
  loadGameSettings,
  resolveEffectiveInputPromptStyle,
  type EffectiveInputPromptStyle,
  type GameSettings,
} from '../lib/gameSettings';
import {
  compareDialogStackingOrder,
  hasCachedVisibleDialog,
  subscribeVisibleDialogs,
} from '../lib/externalDialogTracker';
import { soundEngine } from '../lib/sound';

type FocusableEl = HTMLElement | SVGElement;

function isFocusableDomEl(el: unknown): el is FocusableEl {
  return el instanceof HTMLElement || el instanceof SVGElement;
}

function activateFocusTarget(el: FocusableEl): void {
  if (el instanceof HTMLElement) {
    el.click();
    return;
  }
  el.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      view: window,
    })
  );
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]):not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert]), .px-fullscreen-btn:not([disabled]):not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert]), [role="button"]:not([disabled]):not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert]), a[href]:not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert]), summary:not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert]), select:not([disabled]):not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert]), textarea:not([disabled]):not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert]), input:not([type="hidden"]):not([disabled]):not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert])';

const MODAL_SCOPE_SELECTOR =
  '.px-modal, [role="dialog"], [role="alertdialog"], [aria-modal="true"], [data-gamepad-scope="modal"]';

const NON_BLOCKING_OVERLAY_SELECTOR =
  '[aria-modal="false"], [data-no-scrim="true"], [data-cameo-dialog="true"]';

function isNonBlockingOverlay(el: HTMLElement): boolean {
  if (el.getAttribute('aria-modal') === 'true') return false;
  return (
    el.matches(NON_BLOCKING_OVERLAY_SELECTOR) ||
    Boolean(el.closest(NON_BLOCKING_OVERLAY_SELECTOR))
  );
}

function isEditableElement(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    return (
      type !== 'range' &&
      type !== 'checkbox' &&
      type !== 'radio' &&
      type !== 'button' &&
      type !== 'submit' &&
      type !== 'reset' &&
      type !== 'file' &&
      type !== 'color' &&
      type !== 'image'
    );
  }
  return false;
}

function stepSelectElement(
  select: HTMLSelectElement,
  delta: -1 | 1,
  wrap = false
): boolean {
  const len = select.options.length;
  if (len === 0) return false;
  const prevIdx = select.selectedIndex;
  const prevValue = select.value;
  const start = prevIdx >= 0 ? prevIdx : delta > 0 ? -1 : len;
  let nextIdx = -1;
  for (let step = 1; step <= len; step++) {
    const raw = start + delta * step;
    if (!wrap && (raw < 0 || raw >= len)) break;
    const candidate = ((raw % len) + len) % len;
    if (candidate === prevIdx) break;
    const opt = select.options[candidate];
    if (!opt || opt.disabled) continue;
    const parentGroup = opt.parentElement;
    if (parentGroup instanceof HTMLOptGroupElement && parentGroup.disabled) continue;
    nextIdx = candidate;
    break;
  }
  if (nextIdx < 0 || nextIdx === prevIdx) return false;
  const nativeIndexSetter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'selectedIndex'
  )?.set;
  if (nativeIndexSetter) {
    nativeIndexSetter.call(select, nextIdx);
  } else {
    select.selectedIndex = nextIdx;
  }
  if (select.selectedIndex === prevIdx && select.value === prevValue) return false;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function stepRangeInput(input: HTMLInputElement, dir: 'left' | 'right'): boolean {
  const prev = input.value;
  const min = input.min !== '' ? Number(input.min) : 0;
  const max = input.max !== '' ? Number(input.max) : 100;
  const stepAttr = input.step && input.step !== 'any' ? Number(input.step) : 1;
  const baseStep = Number.isFinite(stepAttr) && stepAttr > 0 ? stepAttr : 1;
  const rangeSpan = Number.isFinite(max - min) && max > min ? max - min : 100;
  const stepCount =
    baseStep < rangeSpan / 20 ? Math.max(1, Math.round(rangeSpan / 20 / baseStep)) : 1;
  try {
    if (dir === 'right') {
      input.stepUp(stepCount);
    } else {
      input.stepDown(stepCount);
    }
  } catch {
    const curVal = Number(prev) || min;
    const nextVal = Math.max(
      min,
      Math.min(max, curVal + (dir === 'right' ? 1 : -1) * baseStep * stepCount)
    );
    input.value = String(nextVal);
  }
  const next = input.value;
  if (next === prev) return false;
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  )?.set;
  if (nativeSetter) {
    nativeSetter.call(input, next);
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function isElementDisabledOrInert(el: FocusableEl): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
    return true;
  }
  if ((el as FocusableEl & { inert?: boolean }).inert === true) {
    return true;
  }
  try {
    if (el.matches(':disabled')) return true;
  } catch {
    // ignore unsupported selector
  }
  return Boolean(el.closest('[aria-hidden="true"], [inert], [hidden]'));
}

function hasBlockedAncestor(
  el: FocusableEl,
  rect?: DOMRect,
  boundary?: HTMLElement | null
): boolean {
  const stopAt = boundary ?? document.body;
  let parent: Element | null = el.parentElement;
  let scrolledX = false;
  let scrolledY = false;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const pStyle = window.getComputedStyle(parent);
    if (
      pStyle.display === 'none' ||
      pStyle.visibility === 'hidden' ||
      pStyle.visibility === 'collapse' ||
      Number.parseFloat(pStyle.opacity || '1') <= 0.01
    ) {
      return true;
    }
    const pClipPath = (pStyle.clipPath || '').replace(/\s+/g, '');
    if (pClipPath === 'inset(50%)' || pClipPath === 'inset(100%)') {
      return true;
    }
    if (rect) {
      if (pStyle.overflowX === 'auto' || pStyle.overflowX === 'scroll') {
        scrolledX = true;
      }
      if (pStyle.overflowY === 'auto' || pStyle.overflowY === 'scroll') {
        scrolledY = true;
      }
      const clipsX = pStyle.overflowX === 'hidden' || pStyle.overflowX === 'clip';
      const clipsY = pStyle.overflowY === 'hidden' || pStyle.overflowY === 'clip';
      if (clipsX || clipsY) {
        const pRect = parent.getBoundingClientRect();
        if (
          clipsX &&
          (pRect.width < 1 ||
            (!scrolledX && (rect.right <= pRect.left + 1 || rect.left >= pRect.right - 1)))
        ) {
          return true;
        }
        if (
          clipsY &&
          (pRect.height < 1 ||
            (!scrolledY && (rect.bottom <= pRect.top + 1 || rect.top >= pRect.bottom - 1)))
        ) {
          return true;
        }
      }
    }
    if (parent === stopAt) break;
    parent = parent.parentElement;
  }
  return false;
}

function isElementVisible(
  el: FocusableEl,
  boundary?: HTMLElement | null,
  opts?: { allowNegativeTabIndex?: boolean }
): boolean {
  if (!el.isConnected) return false;
  if (isElementDisabledOrInert(el)) return false;
  if (!opts?.allowNegativeTabIndex) {
    const rawTabIndex = el.getAttribute('tabindex');
    const parsedTabIndex = rawTabIndex !== null ? Number.parseInt(rawTabIndex, 10) : el.tabIndex;
    const effectiveTabIndex = Number.isFinite(parsedTabIndex) ? parsedTabIndex : el.tabIndex;
    if (effectiveTabIndex < 0) return false;
  }
  if (!(el instanceof SVGElement) && el.getClientRects().length === 0) return false;
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.visibility === 'collapse' ||
    style.pointerEvents === 'none' ||
    Number.parseFloat(style.opacity || '1') <= 0.01
  ) {
    return false;
  }
  const clipPath = (style.clipPath || '').replace(/\s+/g, '');
  if (clipPath === 'inset(50%)' || clipPath === 'inset(100%)') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  const minH = el instanceof HTMLInputElement && el.type === 'range' ? 4 : 10;
  if (rect.width < 10 || rect.height < minH) {
    return false;
  }
  return !hasBlockedAncestor(el, rect, boundary);
}

function isValidModalCandidate(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (
    el.getAttribute('aria-modal') === 'false' &&
    el.getAttribute('data-gamepad-scope') !== 'modal'
  ) {
    return false;
  }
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
  if (hasBlockedAncestor(el)) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 120 || rect.height < 60) return false;
  if (
    rect.right <= 0 ||
    rect.left >= window.innerWidth ||
    rect.bottom <= 0 ||
    rect.top >= window.innerHeight
  ) {
    return false;
  }
  if (style.pointerEvents === 'none') {
    const descendants = el.querySelectorAll<Element>(FOCUSABLE_SELECTOR);
    let hasInteractiveFocusable = false;
    for (const desc of descendants) {
      if (isFocusableDomEl(desc) && isElementVisible(desc, el)) {
        hasInteractiveFocusable = true;
        break;
      }
    }
    if (!hasInteractiveFocusable) return false;
  }
  return true;
}

function findTopmostGamepadScope(): HTMLElement | null {
  // Rank ALL visible modal overlays (including [data-gamepad-owned="true"] and fullscreen modals)
  // together by effective stacking-context z-index + DOM order FIRST.
  const rawCandidates = Array.from(
    document.querySelectorAll<HTMLElement>(MODAL_SCOPE_SELECTOR)
  ).filter(isValidModalCandidate);

  if (rawCandidates.length === 0) return null;

  const leafCandidates = rawCandidates.filter(
    (candidate) => !rawCandidates.some((other) => other !== candidate && candidate.contains(other))
  );
  if (leafCandidates.length === 0) return null;

  const blockingLeafCandidates = leafCandidates.filter(
    (candidate) => !isNonBlockingOverlay(candidate)
  );
  const rankedCandidates =
    blockingLeafCandidates.length > 0 ? blockingLeafCandidates : leafCandidates;

  rankedCandidates.sort(compareDialogStackingOrder);
  const topmost = rankedCandidates[rankedCandidates.length - 1] ?? null;
  if (!topmost) return null;

  // Yield cleanly when the true topmost overlay owns its own gamepad handling
  if (topmost.closest('[data-gamepad-owned="true"]')) {
    return null;
  }
  return topmost;
}

function getHigherModalOverlays(scope: HTMLElement): Array<{ el: HTMLElement; rect: DOMRect }> {
  const higher: Array<{ el: HTMLElement; rect: DOMRect }> = [];
  const overlays = document.querySelectorAll<HTMLElement>(MODAL_SCOPE_SELECTOR);
  for (const overlay of overlays) {
    if (overlay === scope || overlay.contains(scope)) continue;
    if (!isValidModalCandidate(overlay)) continue;
    if (isNonBlockingOverlay(overlay)) continue;
    if (compareDialogStackingOrder(scope, overlay) < 0) {
      higher.push({ el: overlay, rect: overlay.getBoundingClientRect() });
    }
  }
  return higher;
}

function isOccludedByHigherModal(
  el: FocusableEl,
  higherOverlays: Array<{ el: HTMLElement; rect: DOMRect }>
): boolean {
  if (higherOverlays.length === 0) return false;
  const rect = el.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  for (const { el: overlay, rect: oRect } of higherOverlays) {
    if (overlay.contains(el) || el.contains(overlay)) continue;
    if (cx >= oRect.left && cx <= oRect.right && cy >= oRect.top && cy <= oRect.bottom) {
      return true;
    }
  }
  return false;
}

function getFocusableElements(
  scope: HTMLElement,
  knownTopScope?: HTMLElement | null
): FocusableEl[] {
  const activeTop =
    knownTopScope !== undefined ? knownTopScope : findTopmostGamepadScope();
  if (activeTop && activeTop !== scope && !activeTop.contains(scope)) {
    return [];
  }
  const higherOverlays = getHigherModalOverlays(scope);
  return Array.from(scope.querySelectorAll<Element>(FOCUSABLE_SELECTOR)).filter(
    (el): el is FocusableEl => {
      if (!isFocusableDomEl(el)) return false;
      if (!scope.contains(el) || !isElementVisible(el, scope)) return false;
      const nearestScope = el.closest<HTMLElement>(MODAL_SCOPE_SELECTOR);
      if (nearestScope && nearestScope !== scope && isValidModalCandidate(nearestScope)) return false;
      if (activeTop && !activeTop.contains(el)) return false;
      return !isOccludedByHigherModal(el, higherOverlays);
    }
  );
}

function pickPreferredInitialFocus(focusables: FocusableEl[]): FocusableEl | null {
  return (
    focusables.find(
      (el) =>
        !el.classList.contains('px-close') &&
        !el.classList.contains('px-fullscreen-btn')
    ) ??
    focusables[0] ??
    null
  );
}

function pickSpatialNext(
  current: FocusableEl,
  candidates: FocusableEl[],
  dir: 'up' | 'down' | 'left' | 'right'
): FocusableEl {
  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let best: FocusableEl | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const ex = r.left + r.width / 2;
    const ey = r.top + r.height / 2;
    const dx = ex - cx;
    const dy = ey - cy;

    let primary = 0;
    let ortho = 0;
    if (dir === 'up') {
      if (dy >= -6) continue;
      primary = -dy;
      ortho = Math.abs(dx);
    } else if (dir === 'down') {
      if (dy <= 6) continue;
      primary = dy;
      ortho = Math.abs(dx);
    } else if (dir === 'left') {
      if (dx >= -6) continue;
      primary = -dx;
      ortho = Math.abs(dy);
    } else {
      if (dx <= 6) continue;
      primary = dx;
      ortho = Math.abs(dy);
    }

    const score = primary + ortho * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) return best;

  // Linear wrap fallback when reaching edge of modal grid
  const idx = candidates.indexOf(current);
  if (idx < 0) return candidates[0] ?? current;
  const step = dir === 'up' || dir === 'left' ? -1 : 1;
  return candidates[(idx + step + candidates.length) % candidates.length] ?? current;
}

function cycleModalTab(
  scope: HTMLElement,
  delta: -1 | 1,
  opts?: {
    currentFocus?: FocusableEl | null;
    onTransferFocus?: (next: FocusableEl) => void;
  }
): boolean {
  const activeTab =
    scope.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
    scope.querySelector<HTMLElement>('button[data-active="true"]');
  const tabContainer =
    activeTab?.closest<HTMLElement>('[role="tablist"]') ?? activeTab?.parentElement;
  if (!activeTab || !tabContainer) return false;
  const higherOverlays = getHigherModalOverlays(scope);
  const isAriaTab = activeTab.getAttribute('role') === 'tab';
  const tabSelector = isAriaTab
    ? '[role="tab"]:not([disabled]):not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert])'
    : 'button:not([disabled]):not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert]), [role="tab"]:not([disabled]):not([aria-disabled="true"]):not([aria-hidden="true"]):not([inert])';
  const siblings = Array.from(tabContainer.querySelectorAll<Element>(tabSelector)).filter(
    (el): el is FocusableEl =>
      isFocusableDomEl(el) &&
      isElementVisible(el, scope, { allowNegativeTabIndex: true }) &&
      !isOccludedByHigherModal(el, higherOverlays)
  );
  if (siblings.length < 2) return false;
  const curIdx = siblings.indexOf(activeTab);
  if (curIdx < 0) return false;
  const next = siblings[(curIdx + delta + siblings.length) % siblings.length];
  if (!next) return false;
  const wasFocusedOnActiveTab =
    opts?.currentFocus === activeTab || document.activeElement === activeTab;
  soundEngine.playClick();
  activateFocusTarget(next);
  if (wasFocusedOnActiveTab) {
    activeTab.removeAttribute('data-gp-focus');
    if (opts?.onTransferFocus) {
      opts.onTransferFocus(next);
    } else {
      next.setAttribute('data-gp-focus', 'true');
      next.focus({ preventScroll: true });
    }
  }
  return true;
}

function PixelGamepadButtonGlyph({
  label,
  tone = 'amber',
}: {
  label: string;
  tone?: 'green' | 'rose' | 'amber' | 'sky';
}) {
  const colors =
    tone === 'green'
      ? 'border-[#14532d] bg-[#22c55e] text-[#052e16]'
      : tone === 'rose'
        ? 'border-[#881337] bg-[#fb7185] text-[#4c0519]'
        : tone === 'sky'
          ? 'border-[#0c4a6e] bg-[#38bdf8] text-[#082f49]'
          : 'border-[#78350f] bg-[#facc15] text-[#451a03]';
  return (
    <span
      className={`inline-flex h-[18px] min-w-[18px] items-center justify-center border-2 px-1 text-[10px] leading-none font-black shadow-[1px_1px_0_#090612] ${colors}`}
    >
      {label}
    </span>
  );
}

const PROMPT_BAR_GLYPHS: Record<
  EffectiveInputPromptStyle,
  { nav: string; confirm: string; cancel: string; tab: string }
> = {
  xbox: { nav: '十', confirm: 'A', cancel: 'B', tab: 'LB·RB' },
  playstation: { nav: '方向', confirm: '×', cancel: '○', tab: 'L1·R1' },
  switch: { nav: '十', confirm: 'B', cancel: 'A', tab: 'L·R' },
  keyboard: { nav: '方向', confirm: 'Enter', cancel: 'Esc', tab: 'Tab' },
};

/**
 * Global Steam Deck / Xbox / PS / Switch Gamepad Spatial Focus Navigator.
 * Zero idle overhead when no controller is connected; automatically provides 2D
 * nearest-neighbor D-Pad/Stick focus across any open modal, confirm/cancel,
 * shoulder tab cycling, and a crisp 16-bit controller prompt bar.
 */
export function GlobalGamepadFocusNavigator() {
  const [gamepadInfo, setGamepadInfo] = useState<ConnectedGamepadInfo>(() =>
    getConnectedGamepadInfo(),
  );
  const [gameSettings, setGameSettings] = useState<GameSettings>(() => loadGameSettings());
  const [hasModalScope, setHasModalScope] = useState(false);
  const focusedRef = useRef<FocusableEl | null>(null);
  const lastScopeRef = useRef<HTMLElement | null>(null);
  const connected = gamepadInfo.connected;

  const clearFocusRing = () => {
    if (focusedRef.current) {
      focusedRef.current.removeAttribute('data-gp-focus');
      focusedRef.current = null;
    }
    document.querySelectorAll<Element>('[data-gp-focus="true"]').forEach((el) => {
      el.removeAttribute('data-gp-focus');
    });
  };

  useEffect(() => {
    let mounted = true;
    const unsub = subscribeGamepadConnection((info) => {
      if (!mounted) return;
      setGamepadInfo({
        connected: info.connected,
        name: info.connected ? info.name : '',
        layout: info.connected ? info.layout : 'generic',
      });
      if (!info.connected) {
        clearFocusRing();
        setHasModalScope(false);
      }
    });
    return () => {
      mounted = false;
      unsub();
      clearFocusRing();
    };
  }, []);

  useEffect(() => {
    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<GameSettings> | undefined)?.detail;
      setGameSettings(detail ?? loadGameSettings());
    };
    window.addEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    return () => {
      window.removeEventListener(GAME_SETTINGS_CHANGED_EVENT, onSettingsChange);
    };
  }, []);

  useEffect(() => {
    if (!connected) return;
    let active = true;
    const CUSTOM_GAMEPAD_SCOPE_SELECTOR = '[data-gamepad-scope="modal"]';
    const GAMEPAD_OWNED_SELECTOR = '[data-gamepad-owned="true"]';
    let hasCustomGamepadScope =
      typeof document !== 'undefined' &&
      document.querySelector(CUSTOM_GAMEPAD_SCOPE_SELECTOR) !== null;
    let scopeDirty = true;
    let cancelFallbackRafId: number | null = null;
    let modalPromptShown = false;

    const updateHasModalScope = (next: boolean) => {
      if (modalPromptShown === next) return;
      modalPromptShown = next;
      setHasModalScope(next);
    };

    const refreshCustomGamepadScopeFlag = () => {
      hasCustomGamepadScope =
        typeof document !== 'undefined' &&
        document.querySelector(CUSTOM_GAMEPAD_SCOPE_SELECTOR) !== null;
    };

    const unsubDialogs = subscribeVisibleDialogs(() => {
      scopeDirty = true;
    });

    const nodeTouchesGamepadScope = (node: Node): boolean => {
      if (!(node instanceof HTMLElement)) return false;
      if (
        node.matches(CUSTOM_GAMEPAD_SCOPE_SELECTOR) ||
        node.matches(GAMEPAD_OWNED_SELECTOR)
      ) {
        return true;
      }
      if (
        node.childElementCount > 0 &&
        (node.querySelector(CUSTOM_GAMEPAD_SCOPE_SELECTOR) !== null ||
          node.querySelector(GAMEPAD_OWNED_SELECTOR) !== null)
      ) {
        return true;
      }
      return false;
    };

    let scopeObserver: MutationObserver | null = null;
    if (
      typeof MutationObserver !== 'undefined' &&
      typeof document !== 'undefined' &&
      document.body
    ) {
      scopeObserver = new MutationObserver((records) => {
        let customChanged = false;
        let dirty = false;
        for (let i = 0; i < records.length; i++) {
          const rec = records[i];
          if (rec.type === 'attributes') {
            if (rec.attributeName === 'data-gamepad-scope') {
              customChanged = true;
              dirty = true;
            } else if (
              rec.attributeName === 'data-gamepad-owned' ||
              rec.attributeName === 'data-px-fullscreen' ||
              rec.attributeName === 'aria-modal' ||
              rec.attributeName === 'aria-busy'
            ) {
              dirty = true;
            } else if (
              hasCustomGamepadScope &&
              rec.target instanceof HTMLElement &&
              nodeTouchesGamepadScope(rec.target)
            ) {
              dirty = true;
            }
          } else if (rec.type === 'childList') {
            if (
              lastScopeRef.current &&
              lastScopeRef.current.getAttribute('aria-busy') === 'true' &&
              (rec.target === lastScopeRef.current || lastScopeRef.current.contains(rec.target))
            ) {
              dirty = true;
            }
            for (let j = 0; !customChanged && j < rec.addedNodes.length; j++) {
              if (nodeTouchesGamepadScope(rec.addedNodes[j])) {
                customChanged = true;
                dirty = true;
                break;
              }
            }
            if (!customChanged) {
              for (let j = 0; j < rec.removedNodes.length; j++) {
                const removed = rec.removedNodes[j];
                if (
                  nodeTouchesGamepadScope(removed) ||
                  (lastScopeRef.current &&
                    removed instanceof HTMLElement &&
                    (removed === lastScopeRef.current || removed.contains(lastScopeRef.current)))
                ) {
                  customChanged = true;
                  dirty = true;
                  break;
                }
              }
            }
          }
          if (customChanged && dirty) break;
        }
        if (customChanged) {
          refreshCustomGamepadScopeFlag();
        }
        if (dirty) {
          scopeDirty = true;
        }
      });
      scopeObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          'data-gamepad-scope',
          'data-gamepad-owned',
          'data-px-fullscreen',
          'aria-modal',
          'aria-busy',
          'hidden',
          'aria-hidden',
          'inert',
        ],
      });
    }

    const applyFocus = (el: FocusableEl | null, scope?: HTMLElement | null) => {
      if (!active) return;
      if (el && scope && !scope.contains(el)) return;
      if (focusedRef.current && focusedRef.current !== el) {
        focusedRef.current.removeAttribute('data-gp-focus');
      }
      focusedRef.current = el;
      if (el) {
        el.setAttribute('data-gp-focus', 'true');
        el.focus({ preventScroll: true });
        if (!el.closest('.px-modal-head')) {
          const reduced = prefersReducedMotion();
          el.scrollIntoView({
            behavior: reduced ? 'auto' : 'smooth',
            block: 'nearest',
            inline: 'nearest',
          });
        }
      }
    };

    // Guard against native focus drifting onto hidden background HUD buttons while a modal is open,
    // and keep tracked focus synced when a modal (e.g. CommandPaletteModal) autofocuses an inner control.
    const handleFocusIn = (e: FocusEvent) => {
      if (!active) return;
      if (!hasCachedVisibleDialog({ includePxModal: true }) && !hasCustomGamepadScope) return;
      const scope = findTopmostGamepadScope();
      if (!scope) return;
      const target = e.target;
      if (!isFocusableDomEl(target)) return;
      if (scope.contains(target)) {
        const el: FocusableEl = target;
        if (isElementDisabledOrInert(el)) {
          const fallback = pickPreferredInitialFocus(getFocusableElements(scope, scope));
          if (fallback && fallback !== el) {
            applyFocus(fallback, scope);
          }
          return;
        }
        const allowNegativeTab = el.getAttribute('role') === 'tab';
        if (el === scope || !isElementVisible(el, scope, { allowNegativeTabIndex: allowNegativeTab })) {
          if (focusedRef.current && focusedRef.current !== el) {
            focusedRef.current.removeAttribute('data-gp-focus');
          }
          el.removeAttribute('data-gp-focus');
          focusedRef.current = null;
          return;
        }
        if (focusedRef.current && focusedRef.current !== el) {
          focusedRef.current.removeAttribute('data-gp-focus');
        }
        focusedRef.current = el;
        if (!isEditableElement(el)) {
          el.setAttribute('data-gp-focus', 'true');
        }
        return;
      }
      if (scope.getAttribute('aria-modal') === 'false') {
        return;
      }
      const focusables = getFocusableElements(scope, scope);
      const fallback =
        focusedRef.current &&
        scope.contains(focusedRef.current) &&
        focusables.includes(focusedRef.current)
          ? focusedRef.current
          : pickPreferredInitialFocus(focusables);
      if (fallback) {
        applyFocus(fallback, scope);
      }
    };
    document.addEventListener('focusin', handleFocusIn, true);

    const handleFrame = (snap: GamepadSnapshot) => {
      if (!active || !snap.connected) return;

      const hasAnyDialog =
        hasCachedVisibleDialog({ includePxModal: true }) || hasCustomGamepadScope;
      if (!hasAnyDialog) {
        if (lastScopeRef.current !== null) {
          lastScopeRef.current = null;
          clearFocusRing();
          updateHasModalScope(false);
        }
        scopeDirty = false;
        return;
      }

      const hasGamepadInput = Boolean(
        snap.navUp ||
          snap.navDown ||
          snap.navLeft ||
          snap.navRight ||
          snap.justPressed.confirm ||
          snap.justPressed.cancel ||
          snap.justPressed.lb ||
          snap.justPressed.rb
      );

      const scopeNeedsRefresh =
        scopeDirty ||
        hasGamepadInput ||
        (lastScopeRef.current !== null && !lastScopeRef.current.isConnected);

      const scope = scopeNeedsRefresh ? findTopmostGamepadScope() : lastScopeRef.current;
      if (scopeNeedsRefresh) {
        scopeDirty = false;
      }

      if (!scope) {
        if (lastScopeRef.current !== null) {
          lastScopeRef.current = null;
          clearFocusRing();
          updateHasModalScope(false);
        }
        return;
      }

      const isBusyScope = scope.getAttribute('aria-busy') === 'true';

      if (lastScopeRef.current !== scope) {
        lastScopeRef.current = scope;
        suppressHeldGamepadNavUntilRelease();
        if (
          document.activeElement instanceof HTMLElement &&
          isEditableElement(document.activeElement) &&
          scope.contains(document.activeElement)
        ) {
          clearFocusRing();
          focusedRef.current = document.activeElement;
          updateHasModalScope(true);
          return;
        }
        if (scope.getAttribute('aria-modal') === 'false' && !hasGamepadInput) {
          clearFocusRing();
          updateHasModalScope(!isBusyScope || getFocusableElements(scope, scope).length > 0);
          return;
        }
        const focusables = getFocusableElements(scope, scope);
        const isBusyEmpty = isBusyScope && focusables.length === 0;
        updateHasModalScope(!isBusyEmpty);
        if (isBusyEmpty) {
          clearFocusRing();
          return;
        }
        const preferred = pickPreferredInitialFocus(focusables);
        applyFocus(preferred, scope);
        return;
      }

      const activeEditableInScope =
        document.activeElement instanceof HTMLElement &&
        isEditableElement(document.activeElement) &&
        scope.contains(document.activeElement)
          ? document.activeElement
          : null;

      let current = focusedRef.current;
      const focusDetached = Boolean(
        current && (!current.isConnected || !scope.contains(current))
      );

      if (!hasGamepadInput && !focusDetached && !scopeNeedsRefresh) {
        if (activeEditableInScope) {
          if (current && current !== activeEditableInScope) {
            current.removeAttribute('data-gp-focus');
          }
          focusedRef.current = activeEditableInScope;
        } else if (
          current &&
          scope.getAttribute('aria-modal') !== 'false' &&
          isFocusableDomEl(document.activeElement) &&
          document.activeElement !== document.body &&
          !scope.contains(document.activeElement)
        ) {
          applyFocus(current, scope);
        }
        return;
      }

      const needFocusScan =
        hasGamepadInput ||
        focusDetached ||
        (!activeEditableInScope && !current) ||
        (isBusyScope && scopeNeedsRefresh);
      const focusables = needFocusScan ? getFocusableElements(scope, scope) : null;
      const isBusyEmpty = Boolean(isBusyScope && focusables !== null && focusables.length === 0);
      if (focusables !== null) {
        updateHasModalScope(!isBusyEmpty);
      } else if (!isBusyScope) {
        updateHasModalScope(true);
      }

      if (activeEditableInScope) {
        // Keep focus on active editable inputs/textareas/selects/contentEditable inside the modal
        if (current && current !== activeEditableInScope) {
          current.removeAttribute('data-gp-focus');
        }
        focusedRef.current = activeEditableInScope;
        current = activeEditableInScope;
      } else if (focusables) {
        if (focusables.length === 0) {
          clearFocusRing();
          current = null;
        } else if (!current || !scope.contains(current) || !focusables.includes(current)) {
          if (scope.getAttribute('aria-modal') === 'false' && !hasGamepadInput) {
            clearFocusRing();
            current = null;
          } else {
            current = pickPreferredInitialFocus(focusables);
            applyFocus(current, scope);
          }
        } else if (
          scope.getAttribute('aria-modal') !== 'false' &&
          isFocusableDomEl(document.activeElement) &&
          document.activeElement !== document.body &&
          !scope.contains(document.activeElement)
        ) {
          // Re-assert focus inside topmost modal so it never lingers on hidden background HUD controls
          applyFocus(current, scope);
        }
      }

      if (!hasGamepadInput) return;

      const isCapturingKeybind =
        scope.getAttribute('data-keybind-capturing') === 'true' ||
        Boolean(scope.closest('[data-keybind-capturing="true"]')) ||
        Boolean(scope.querySelector('[data-keybind-capturing="true"]'));

      if (!isCapturingKeybind && focusables && focusables.length > 0) {
        if (!activeEditableInScope) {
          if (snap.justPressed.lb) {
            if (
              cycleModalTab(scope, -1, {
                currentFocus: focusedRef.current,
                onTransferFocus: (next) => applyFocus(next, scope),
              })
            ) {
              return;
            }
          }
          if (snap.justPressed.rb) {
            if (
              cycleModalTab(scope, 1, {
                currentFocus: focusedRef.current,
                onTransferFocus: (next) => applyFocus(next, scope),
              })
            ) {
              return;
            }
          }
        }

        const dir: 'up' | 'down' | 'left' | 'right' | null = snap.navUp
          ? 'up'
          : snap.navDown
            ? 'down'
            : snap.navLeft
              ? 'left'
              : snap.navRight
                ? 'right'
                : null;

        const blockDirWhileEditing =
          activeEditableInScope !== null &&
          (activeEditableInScope.tagName === 'TEXTAREA' ||
            activeEditableInScope.isContentEditable);

        if (dir && current && !blockDirWhileEditing) {
          if (
            (dir === 'left' || dir === 'right') &&
            current instanceof HTMLInputElement &&
            current.type === 'range'
          ) {
            if (stepRangeInput(current, dir)) {
              soundEngine.playClick();
            }
            return;
          }
          if (
            (dir === 'left' || dir === 'right') &&
            current instanceof HTMLSelectElement
          ) {
            if (stepSelectElement(current, dir === 'right' ? 1 : -1)) {
              soundEngine.playClick();
            }
            return;
          }
          const next = pickSpatialNext(current, focusables, dir);
          if (next !== current) {
            soundEngine.playClick();
            applyFocus(next, scope);
          }
          return;
        }

        if (!activeEditableInScope && snap.justPressed.confirm && current) {
          if (current instanceof HTMLSelectElement) {
            if (stepSelectElement(current, 1, true)) {
              soundEngine.playClick();
            }
            return;
          }
          soundEngine.playClick();
          activateFocusTarget(current);
          return;
        }
      }

      if (snap.justPressed.cancel) {
        if (isBusyEmpty) {
          return;
        }
        if (typeof document !== 'undefined' && document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
          return;
        }
        if (activeEditableInScope) {
          activeEditableInScope.blur();
          soundEngine.playClick();
          return;
        }
        const hasEscSubstate = scope.getAttribute('data-esc-substate') === 'true';
        // Match Escape ergonomics: exit fullscreen first before closing the modal,
        // unless keybind capture or an Escape substate is active (let Escape cancel it first).
        if (
          scope.getAttribute('data-px-fullscreen') === 'true' &&
          !hasEscSubstate &&
          !isCapturingKeybind
        ) {
          const fsBtn =
            Array.from(scope.querySelectorAll<HTMLButtonElement>('.px-fullscreen-btn')).find(
              (b) => b.closest('.px-modal') === scope
            ) ?? null;
          if (fsBtn && isElementVisible(fsBtn, scope)) {
            activateFocusTarget(fsBtn);
            return;
          }
        }
        soundEngine.playClick();
        // Dispatch cancelable Escape FIRST so layered modals back out 1 layer cleanly instead of hard-closing
        const ev = new KeyboardEvent('keydown', {
          key: 'Escape',
          code: 'Escape',
          bubbles: true,
          cancelable: true,
        });
        const escapeTarget = document.activeElement?.isConnected ? document.activeElement : window;
        escapeTarget.dispatchEvent(ev);
        if (
          !ev.defaultPrevented &&
          !isCapturingKeybind &&
          !hasEscSubstate &&
          scope.getAttribute('data-esc-substate') !== 'true'
        ) {
          const targetScope = scope;
          if (cancelFallbackRafId !== null) {
            window.cancelAnimationFrame(cancelFallbackRafId);
          }
          // Defer fallback close to next rAF so Escape handlers that close via React state
          // without calling e.preventDefault() never get double-closed by clicking .px-close.
          cancelFallbackRafId = window.requestAnimationFrame(() => {
            cancelFallbackRafId = null;
            if (!active) return;
            if (!targetScope.isConnected || !isValidModalCandidate(targetScope)) return;
            if (targetScope.getAttribute('data-esc-substate') === 'true') return;
            if (findTopmostGamepadScope() !== targetScope) return;
            const findFallbackCloseBtn = (): FocusableEl | null => {
              const primaryCandidates = [
                ...Array.from(targetScope.querySelectorAll<Element>('.px-modal-head .px-close')),
                ...Array.from(targetScope.querySelectorAll<Element>('.px-close')),
              ];
              for (const candidate of primaryCandidates) {
                if (isFocusableDomEl(candidate) && isElementVisible(candidate, targetScope)) {
                  return candidate;
                }
              }
              const ariaCandidates = Array.from(
                targetScope.querySelectorAll<Element>('[aria-label*="关闭"]')
              );
              for (const candidate of ariaCandidates) {
                if (!isFocusableDomEl(candidate) || !isElementVisible(candidate, targetScope)) continue;
                const label = candidate.getAttribute('aria-label') ?? '';
                if (/(音效|音乐|声音|bgm|提示|侧栏|抽屉|详情)/i.test(label)) continue;
                return candidate;
              }
              return null;
            };
            const closeBtn = findFallbackCloseBtn();
            if (closeBtn) {
              activateFocusTarget(closeBtn);
            }
          });
        }
      }
    };

    const unsub = subscribeGamepadFrame(handleFrame);
    return () => {
      active = false;
      unsub();
      unsubDialogs();
      scopeObserver?.disconnect();
      if (cancelFallbackRafId !== null) {
        window.cancelAnimationFrame(cancelFallbackRafId);
        cancelFallbackRafId = null;
      }
      document.removeEventListener('focusin', handleFocusIn, true);
      clearFocusRing();
      lastScopeRef.current = null;
      modalPromptShown = false;
      setHasModalScope(false);
    };
  }, [connected]);

  if (!connected || !hasModalScope) return null;

  const promptStyle = resolveEffectiveInputPromptStyle(
    gameSettings,
    gamepadInfo.connected,
    gamepadInfo.layout,
  );
  const glyphs = PROMPT_BAR_GLYPHS[promptStyle];

  return (
    <div
      aria-hidden="true"
      data-prompt-style={promptStyle}
      className="pointer-events-none fixed bottom-[max(0.625rem,var(--safe-bottom))] left-1/2 z-[115] -translate-x-1/2"
    >
      <div className="flex items-center gap-3 border-2 border-[#facc15]/85 bg-[#120d1d]/94 px-3 py-1.5 text-[11px] font-black text-[#fef3c7] shadow-[3px_3px_0_#080510]">
        <span className="inline-flex items-center gap-1">
          <PixelGamepadButtonGlyph label={glyphs.nav} tone="amber" />
          <span>移动</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <PixelGamepadButtonGlyph label={glyphs.confirm} tone="green" />
          <span>确认</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <PixelGamepadButtonGlyph label={glyphs.cancel} tone="rose" />
          <span>返回</span>
        </span>
        <span className="hidden items-center gap-1 sm:inline-flex">
          <PixelGamepadButtonGlyph label={glyphs.tab} tone="sky" />
          <span>切页</span>
        </span>
      </div>
    </div>
  );
}

export default GlobalGamepadFocusNavigator;
