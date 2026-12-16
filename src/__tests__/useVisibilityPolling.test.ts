import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVisibilityPolling } from '@/hooks/useVisibilityPolling';

describe('useVisibilityPolling (RCA-2)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('polls on interval when tab is visible and skips when hidden', async () => {
    const callback = vi.fn().mockResolvedValue(undefined);
    let visibility: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    });

    renderHook(() => useVisibilityPolling(callback, 8000));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(callback).toHaveBeenCalledTimes(1);

    visibility = 'hidden';
    await act(async () => {
      await vi.advanceTimersByTimeAsync(16000);
    });
    expect(callback).toHaveBeenCalledTimes(1);

    visibility = 'visible';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('skips overlapping ticks while a previous poll is still in flight', async () => {
    let resolvePending!: () => void;
    const callback = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolvePending = resolve;
        })
    );

    renderHook(() => useVisibilityPolling(callback, 5000));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(callback).toHaveBeenCalledTimes(1);

    // Next tick fires while first promise is still unresolved
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(callback).toHaveBeenCalledTimes(1);

    // Resolve first request; next tick can run again
    await act(async () => {
      resolvePending();
      await Promise.resolve();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(callback).toHaveBeenCalledTimes(2);
  });
});
