import { useEffect, useRef } from 'react';

export interface UseVisibilityPollingOptions {
  /** Whether polling is currently active. Defaults to true. */
  enabled?: boolean;
}

/**
 * Runs a polling callback on a fixed interval only when the browser tab is visible,
 * preventing overlapping in-flight requests and cleaning up on unmount.
 */
export function useVisibilityPolling(
  callback: () => Promise<unknown> | void,
  intervalMs: number,
  options: UseVisibilityPollingOptions = {}
): void {
  const { enabled = true } = options;
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  const inFlightRef = useRef(false);
  const lastRunAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    const executePoll = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (inFlightRef.current) {
        return;
      }

      inFlightRef.current = true;
      lastRunAtRef.current = Date.now();
      try {
        await callbackRef.current();
      } catch {
        // Callers handle their own error reporting
      } finally {
        inFlightRef.current = false;
      }
    };

    const intervalId = setInterval(() => {
      void executePoll();
    }, intervalMs);

    const handleVisibilityChange = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        Date.now() - lastRunAtRef.current >= intervalMs
      ) {
        void executePoll();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [enabled, intervalMs]);
}
