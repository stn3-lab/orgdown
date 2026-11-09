import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDelayedFlag } from './use-delayed-flag';

describe('useDelayedFlag', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays off when the condition clears before the delay', () => {
    const { result, rerender } = renderHook(
      ({ active }) => useDelayedFlag(active, 120),
      { initialProps: { active: true } },
    );

    expect(result.current).toBe(false);
    rerender({ active: false });
    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(result.current).toBe(false);
  });

  it('turns on after the condition has lasted the delay', () => {
    const { result } = renderHook(() => useDelayedFlag(true, 120));

    act(() => {
      vi.advanceTimersByTime(119);
    });
    expect(result.current).toBe(false);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe(true);
  });

  it('turns off as soon as the condition is no longer pending', () => {
    const { result, rerender } = renderHook(
      ({ active }) => useDelayedFlag(active, 120),
      { initialProps: { active: true } },
    );
    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(result.current).toBe(true);

    rerender({ active: false });

    expect(result.current).toBe(false);
  });

  it('shows immediately when the delay is not positive', () => {
    const { result } = renderHook(() => useDelayedFlag(true, 0));

    expect(result.current).toBe(true);
  });
});
