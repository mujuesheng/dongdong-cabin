import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RETRY_BACKOFF_MS = 350;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Wraps React.lazy with automatic retries and brief backoff to recover
 * from transient dynamic-import / chunk load interruptions.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2,
): LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    const totalAttempts = Math.max(0, Math.floor(retries)) + 1;
    for (let attempt = 0; attempt < totalAttempts; attempt += 1) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt + 1 < totalAttempts) {
          await wait(RETRY_BACKOFF_MS * (attempt + 1));
        }
      }
    }
    throw lastError;
  });
}
