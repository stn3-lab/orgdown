import { useEffect, useState } from 'react';

/**
 * Reports whether a pending condition has lasted long enough to show feedback.
 *
 * The delay never postpones the work itself: a fast operation finishes before
 * the timer fires and the flag stays `false`, so the interface does not flash a
 * placeholder for something that was already ready.
 *
 * @param active - Whether the condition is still pending.
 * @param delayMs - How long the condition may stay pending before the flag turns on.
 * @returns `true` once {@link active} has remained true for {@link delayMs}.
 */
export const useDelayedFlag = (active: boolean, delayMs: number): boolean => {
  const [elapsed, setElapsed] = useState(false);

  useEffect(() => {
    setElapsed(false);
    if (!active) {
      return;
    }
    if (delayMs <= 0) {
      return;
    }
    const timer = window.setTimeout(() => setElapsed(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);

  return active && (delayMs <= 0 || elapsed);
};
