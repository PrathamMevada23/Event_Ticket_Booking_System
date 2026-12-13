import { useCallback, useEffect, useRef } from 'react';
import { ApiError } from './api';

export const revalidationInterval = 10_000;
const maximumBackoff = 60_000;
type Options = { enabled?: boolean; initialDelay?: number };

export function useRevalidation<T>(
  read: (signal: AbortSignal) => Promise<T>,
  { enabled = true, initialDelay = 0 }: Options = {},
) {
  const current = useRef<(() => Promise<T>) | null>(null);

  useEffect(() => {
    let disposed = false;
    let failures = 0;
    let nextAttempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active: { controller: AbortController; result: Promise<T> } | undefined;
    let queued: Promise<T> | undefined;
    const visible = () => !document.hidden && navigator.onLine;
    const stopTimer = () => clearTimeout(timer);

    function arm(delay: number) {
      stopTimer();
      if (!disposed && enabled && visible()) timer = setTimeout(wake, delay);
    }

    function start() {
      stopTimer();
      if (disposed)
        return Promise.reject<T>(
          new DOMException('Read aborted', 'AbortError'),
        );
      const controller = new AbortController();
      const { signal } = controller;
      const result = read(signal)
        .then((data) => {
          signal.throwIfAborted();
          failures = 0;
          nextAttempt = 0;
          return data;
        })
        .catch((reason: unknown) => {
          if (!signal.aborted) {
            const backoff = Math.min(
              maximumBackoff,
              revalidationInterval * 2 ** ++failures,
            );
            const retryAfter =
              reason instanceof ApiError ? (reason.retryAfter ?? 0) * 1000 : 0;
            nextAttempt = Date.now() + Math.max(backoff, retryAfter);
          }
          throw reason;
        })
        .finally(() => {
          active = undefined;
          if (!queued)
            arm(Math.max(revalidationInterval, nextAttempt - Date.now()));
        });
      active = { controller, result };
      return result;
    }

    function wake() {
      if (disposed || !enabled || !visible() || active || queued) return;
      const wait = nextAttempt - Date.now();
      if (wait > 0) arm(wait);
      else void start().catch(() => {});
    }

    function visibility() {
      if (visible()) wake();
      else stopTimer();
    }

    // An explicit refresh must see changes that happened after an older read began.
    // Abort that snapshot and wait for its promise to settle before requesting again.
    current.current = () => {
      if (queued) return queued;
      if (!active) return start();
      active.controller.abort();
      queued = active.result
        .catch(() => {})
        .then(() => {
          queued = undefined;
          return start();
        });
      return queued;
    };

    if (initialDelay) arm(initialDelay);
    else wake();
    if (enabled) {
      window.addEventListener('focus', wake);
      window.addEventListener('online', wake);
      window.addEventListener('offline', stopTimer);
      document.addEventListener('visibilitychange', visibility);
    }

    return () => {
      disposed = true;
      stopTimer();
      active?.controller.abort();
      current.current = null;
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('offline', stopTimer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [read, enabled, initialDelay]);

  return useCallback(
    () =>
      current.current?.() ??
      Promise.reject<T>(new DOMException('Read aborted', 'AbortError')),
    [],
  );
}
