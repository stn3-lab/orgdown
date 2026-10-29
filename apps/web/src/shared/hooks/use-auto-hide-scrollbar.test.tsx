import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { SCROLLBAR_FADE_MS, useAutoHideScrollbar } from './use-auto-hide-scrollbar';

/**
 * The scroll indicator only exists while the surface moves (`ADR-0271`), so
 * the two things worth pinning are that it appears and that it leaves on its
 * own — a thumb that stays is the permanent control surface Mist removed.
 */
describe('useAutoHideScrollbar', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('paints the thumb while the column moves, then lets it go', () => {
    vi.useFakeTimers();
    const element = document.createElement('div');
    const ref = { current: element };
    renderHook(() => useAutoHideScrollbar(ref));

    // At rest there is nothing to see: the attribute is what the stylesheet
    // paints under.
    expect(element.dataset.scrolling).toBeUndefined();

    act(() => {
      element.dispatchEvent(new Event('scroll'));
    });
    expect(element.dataset.scrolling).toBe('true');

    act(() => {
      vi.advanceTimersByTime(SCROLLBAR_FADE_MS - 1);
    });
    expect(element.dataset.scrolling).toBe('true');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(element.dataset.scrolling).toBeUndefined();
  });

  it('starts the countdown again while the column keeps moving', () => {
    vi.useFakeTimers();
    const element = document.createElement('div');
    const ref = { current: element };
    renderHook(() => useAutoHideScrollbar(ref));

    act(() => {
      element.dispatchEvent(new Event('scroll'));
    });
    act(() => {
      vi.advanceTimersByTime(SCROLLBAR_FADE_MS - 100);
    });

    // A second movement means the reader is still scrolling, so the thumb has
    // to stay for another full countdown rather than vanish mid-gesture.
    act(() => {
      element.dispatchEvent(new Event('scroll'));
    });
    act(() => {
      vi.advanceTimersByTime(SCROLLBAR_FADE_MS - 100);
    });
    expect(element.dataset.scrolling).toBe('true');

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(element.dataset.scrolling).toBeUndefined();
  });
});
