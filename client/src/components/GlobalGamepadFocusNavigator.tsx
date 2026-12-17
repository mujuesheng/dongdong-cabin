import { useEffect, useRef, useState } from 'react';
import {
  getConnectedGamepadName,
  subscribeGamepadConnection,
  subscribeGamepadFrame,
  type GamepadSnapshot,
} from '../lib/gamepadEngine';
import { soundEngine } from '../lib/sound';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]):not([aria-hidden="true"]), [role="button"]:not([aria-disabled="true"]), a[href]';

const MODAL_SCOPE_SELECTOR = '.px-modal, [role="dialog"], [data-gamepad-scope="modal"]';

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width >= 10 && rect.height >= 10;
}

function findTopmostGamepadScope(): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(MODAL_SCOPE_SELECTOR)
  ).filter((el) => {
    if (el.closest('[data-gamepad-owned="true"]')) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 120 || rect.height < 60) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });

  if (candidates.length === 0) return null;
  // Last rendered visible modal in DOM order sits topmost in stacking context.
  return candidates[candidates.length - 1] ?? null;
}

function getFocusableElements(scope: HTMLElement): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => isElementVisible(el) && !el.closest('[aria-hidden="true"]')
  );
}

function pickSpatialNext(
  current: HTMLElement,
  candidates: HTMLElement[],
  dir: 'up' | 'down' | 'left' | 'right'
): HTMLElement {
  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let best: HTMLElement | null = null;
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

function cycleModalTab(scope: HTMLElement, delta: -1 | 1): boolean {
  const activeTab = scope.querySelector<HTMLElement>('button[data-active="true"], [role="tab"][aria-selected="true"]');
  if (!activeTab || !activeTab.parentElement) return false;
  const siblings = Array.from(
    activeTab.parentElement.querySelectorAll<HTMLElement>('button:not([disabled]), [role="tab"]')
  ).filter(isElementVisible);
  if (siblings.length < 2) return false;
  const curIdx = siblings.indexOf(activeTab);
  if (curIdx < 0) return false;
  const next = siblings[(curIdx + delta + siblings.length) % siblings.length];
  if (!next) return false;
  soundEngine.playClick();
  next.click();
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

/**
 * Global Steam Deck / Xbox / PS Gamepad Spatial Focus Navigator.
 * Zero idle overhead when no controller is connected; automatically provides 2D
 * nearest-neighbor D-Pad/Stick focus across any open modal, A-confirm, B-close,
 * LB/RB tab cycling, and a crisp 16-bit controller prompt bar.
 */
export function GlobalGamepadFocusNavigator() {
  const [connected, setConnected] = useState<boolean>(() => Boolean(getConnectedGamepadName()));
  const [hasModalScope, setHasModalScope] = useState(false);
  const focusedRef = useRef<HTMLElement | null>(null);
  const lastScopeRef = useRef<HTMLElement | null>(null);

  const clearFocusRing = () => {
    if (focusedRef.current) {
      focusedRef.current.removeAttribute('data-gp-focus');
      focusedRef.current = null;
    }
  };

  useEffect(() => {
    return subscribeGamepadConnection((info) => {
      setConnected(info.connected);
      if (!info.connected) {
        clearFocusRing();
        setHasModalScope(false);
      }
    });
  }, []);

  useEffect(() => {
    if (!connected) return;

    const applyFocus = (el: HTMLElement | null) => {
      if (focusedRef.current && focusedRef.current !== el) {
        focusedRef.current.removeAttribute('data-gp-focus');
      }
      focusedRef.current = el;
      if (el) {
        el.setAttribute('data-gp-focus', 'true');
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    };

    const handleFrame = (snap: GamepadSnapshot) => {
      if (!snap.connected) return;

      const scope = findTopmostGamepadScope();
      if (!scope) {
        if (lastScopeRef.current !== null) {
          lastScopeRef.current = null;
          clearFocusRing();
          setHasModalScope(false);
        }
        return;
      }

      if (lastScopeRef.current !== scope) {
        lastScopeRef.current = scope;
        setHasModalScope(true);
        const focusables = getFocusableElements(scope);
        const preferred =
          focusables.find((el) => !el.classList.contains('px-close')) ?? focusables[0] ?? null;
        applyFocus(preferred);
        return;
      }

      const focusables = getFocusableElements(scope);
      if (focusables.length === 0) return;

      let current = focusedRef.current;
      if (!current || !scope.contains(current) || !isElementVisible(current)) {
        current = focusables.find((el) => !el.classList.contains('px-close')) ?? focusables[0] ?? null;
        applyFocus(current);
      }

      if (snap.justPressed.lb) {
        if (cycleModalTab(scope, -1)) return;
      }
      if (snap.justPressed.rb) {
        if (cycleModalTab(scope, 1)) return;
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

      if (dir && current) {
        const next = pickSpatialNext(current, focusables, dir);
        if (next !== current) {
          soundEngine.playClick();
          applyFocus(next);
        }
        return;
      }

      if (snap.justPressed.confirm && current) {
        soundEngine.playClick();
        current.click();
        return;
      }

      if (snap.justPressed.cancel) {
        soundEngine.playClick();
        const closeBtn = scope.querySelector<HTMLElement>('.px-close, [aria-label*="关闭"]');
        if (closeBtn && isElementVisible(closeBtn)) {
          closeBtn.click();
        } else {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        }
      }
    };

    const unsub = subscribeGamepadFrame(handleFrame);
    return () => {
      unsub();
      clearFocusRing();
      lastScopeRef.current = null;
      setHasModalScope(false);
    };
  }, [connected]);

  if (!connected || !hasModalScope) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed bottom-2.5 left-1/2 z-[115] -translate-x-1/2"
    >
      <div className="flex items-center gap-3 border-2 border-[#facc15]/85 bg-[#120d1d]/94 px-3 py-1.5 text-[11px] font-black text-[#fef3c7] shadow-[3px_3px_0_#080510]">
        <span className="inline-flex items-center gap-1">
          <PixelGamepadButtonGlyph label="十" tone="amber" />
          <span>移动</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <PixelGamepadButtonGlyph label="A" tone="green" />
          <span>确认</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <PixelGamepadButtonGlyph label="B" tone="rose" />
          <span>返回</span>
        </span>
        <span className="hidden items-center gap-1 sm:inline-flex">
          <PixelGamepadButtonGlyph label="LB/RB" tone="sky" />
          <span>切页</span>
        </span>
      </div>
    </div>
  );
}

export default GlobalGamepadFocusNavigator;
