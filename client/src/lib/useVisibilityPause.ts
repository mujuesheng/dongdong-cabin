import { useEffect, useRef } from 'react';

/**
 * Automatically invokes `onHide()` whenever the browser tab / Steam Overlay
 * becomes hidden (`document.visibilityState === 'hidden'`) or window loses
 * focus (`blur`), preventing Alt-Tab timer spikes and audio starvation.
 */
export function useVisibilityPause(
  onHide: () => void,
  enabled = true,
  options?: { includeBlur?: boolean },
): void {
  const cbRef = useRef(onHide);
  cbRef.current = onHide;
  const includeBlur = options?.includeBlur ?? false;

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    let pausedForHide = false;
    const triggerHideOnce = () => {
      if (pausedForHide) return;
      pausedForHide = true;
      cbRef.current();
    };
    const handleVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        triggerHideOnce();
      } else {
        pausedForHide = false;
      }
    };
    const handleBlur = () => {
      triggerHideOnce();
    };
    const handleFocus = () => {
      pausedForHide = false;
    };
    document.addEventListener('visibilitychange', handleVisibility);
    if (includeBlur && typeof window !== 'undefined') {
      window.addEventListener('blur', handleBlur);
      window.addEventListener('focus', handleFocus);
    }
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (includeBlur && typeof window !== 'undefined') {
        window.removeEventListener('blur', handleBlur);
        window.removeEventListener('focus', handleFocus);
      }
    };
  }, [enabled, includeBlur]);
}
