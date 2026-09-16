import { describe, expect, it } from 'vitest';
import { createChangeSignal } from './change-signal';

describe('createChangeSignal', () => {
  it('starts at zero and counts every write', () => {
    const signal = createChangeSignal();

    expect(signal.revision).toBe(0);
    signal.touched();
    signal.touched();

    expect(signal.revision).toBe(2);
  });

  it('never goes backwards, so a cache cannot mistake old for current', () => {
    const signal = createChangeSignal();
    const before = signal.revision;

    signal.touched();

    expect(signal.revision).toBeGreaterThan(before);
  });

  it('tells watchers after every write', () => {
    const signal = createChangeSignal();
    const seen: number[] = [];
    const stop = signal.subscribe(() => seen.push(signal.revision));

    signal.touched();
    signal.touched();
    stop();
    signal.touched();

    // An unsubscribed watcher is silent, which is how a view that unmounted
    // stops costing anything.
    expect(seen).toEqual([1, 2]);
  });
});
