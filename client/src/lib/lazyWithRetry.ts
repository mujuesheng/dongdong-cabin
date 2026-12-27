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
  let resetScheduled = false;

  const createLazy = (): LazyExoticComponent<T> => {
    let current: LazyExoticComponent<T> | null = null;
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
        queueMicrotask(() => {
          resetScheduled = false;
          if (LazyComp === stale) {
            LazyComp = null;
            failedLazy = null;
          }
        });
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
