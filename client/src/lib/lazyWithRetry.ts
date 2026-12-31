import {
  createElement,
  forwardRef,
  lazy,
  type ComponentPropsWithoutRef,
  type ComponentRef,
  type ComponentType,
  type LazyExoticComponent,
} from 'react';

const RETRY_BACKOFF_MS = 350;
const ATTEMPT_TIMEOUT_MS = 20_000;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function withTimeout<R>(promise: Promise<R>, timeoutMs: number): Promise<R> {
  return new Promise<R>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Lazy chunk load timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

const failedLazyResetters = new Set<() => void>();

/**
 * Clears all terminally rejected React.lazy caches registered by lazyWithRetry.
 * Invoked synchronously by ErrorBoundary right before resetting hasError so the
 * very first Retry / Return click triggers a fresh dynamic import without racing
 * React 19's MessageChannel Suspense RetryLane.
 */
export function resetFailedLazyComponents(): void {
  const snapshot = Array.from(failedLazyResetters);
  failedLazyResetters.clear();
  for (const reset of snapshot) {
    try {
      reset();
    } catch {
      // Ignore individual reset errors
    }
  }
}

/**
 * Wraps React.lazy with automatic retries and brief backoff to recover
 * from transient dynamic-import / chunk load interruptions.
 * Resets the internal React.lazy cache once a terminal failure surfaces so
 * ErrorBoundary recovery triggers a fresh dynamic import instead of re-throwing
 * React's permanently rejected lazy payload.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2,
): LazyExoticComponent<T> {
  let LazyComp: LazyExoticComponent<T> | null = null;
  let failedLazy: LazyExoticComponent<T> | null = null;
  let activeResetter: (() => void) | null = null;
  let resetScheduled = false;
  let resetTimer: ReturnType<typeof setTimeout> | null = null;

  const createLazy = (): LazyExoticComponent<T> => {
    let current: LazyExoticComponent<T> | null = null;
    const clearIfCurrent = () => {
      failedLazyResetters.delete(clearIfCurrent);
      if (activeResetter === clearIfCurrent) {
        activeResetter = null;
      }
      if (resetTimer !== null) {
        clearTimeout(resetTimer);
        resetTimer = null;
      }
      resetScheduled = false;
      if (LazyComp === current) {
        LazyComp = null;
        failedLazy = null;
      }
    };
    current = lazy(async () => {
      let lastError: unknown;
      const totalAttempts = Math.max(0, Math.floor(retries)) + 1;
      for (let attempt = 0; attempt < totalAttempts; attempt += 1) {
        try {
          return await withTimeout(factory(), ATTEMPT_TIMEOUT_MS);
        } catch (err) {
          lastError = err;
          if (attempt + 1 < totalAttempts) {
            await wait(RETRY_BACKOFF_MS * (attempt + 1));
          }
        }
      }
      failedLazy = current;
      activeResetter = clearIfCurrent;
      failedLazyResetters.add(clearIfCurrent);
      throw lastError;
    });
    return current;
  };

  const RetryableLazy = forwardRef<ComponentRef<T>, ComponentPropsWithoutRef<T>>(
    function RetryableLazy(props, ref) {
      if (!LazyComp) {
        LazyComp = createLazy();
      }
      const target = LazyComp;
      if (failedLazy && target === failedLazy && !resetScheduled) {
        resetScheduled = true;
        const stale = failedLazy;
        resetTimer = setTimeout(() => {
          resetTimer = null;
          resetScheduled = false;
          if (LazyComp === stale) {
            activeResetter?.();
            LazyComp = null;
            failedLazy = null;
          }
        }, 0);
      }
      const mergedProps = ref
        ? { ...(props as Record<string, unknown>), ref }
        : (props as Record<string, unknown>);
      return createElement(
        target as unknown as ComponentType<Record<string, unknown>>,
        mergedProps,
      );
    },
  );

  return RetryableLazy as unknown as LazyExoticComponent<T>;
}
