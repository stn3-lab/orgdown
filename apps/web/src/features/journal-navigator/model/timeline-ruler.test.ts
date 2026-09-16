import { describe, expect, it } from 'vitest';
import {
  MAX_TICKS,
  activeTickAt,
  buildRuler,
  isMonthStart,
  isYearStart,
  rankOf,
  type RulerEntry,
} from './timeline-ruler';

/** One entry, as the ruler reads it. */
const entry = (id: string, day: string): RulerEntry => ({
  id,
  day,
  time: '09:15',
  headline: `headline ${id}`,
  snippet: `snippet ${id}`,
});

describe('rankOf', () => {
  it('draws a month and a year longer than a day', () => {
    expect(rankOf('2026-09-14')).toBe('minor');
    expect(rankOf('2026-09-01')).toBe('month');
    expect(rankOf('2027-01-01')).toBe('year');
    expect(isMonthStart('2026-09-01')).toBe(true);
    expect(isYearStart('2026-01-01')).toBe(true);
  });
});

describe('buildRuler', () => {
  it('draws every day between the first and the last, empty ones included', () => {
    // The whole point of a ruler: three weeks away from the journal are three
    // weeks of empty ticks, which a list of entries cannot show.
    const ticks = buildRuler([entry('b', '2026-09-04'), entry('a', '2026-09-01')], {
      lanes: 40,
    });

    expect(ticks).toHaveLength(4);
    expect(ticks.map((tick) => tick.day)).toEqual([
      '2026-09-04',
      '2026-09-03',
      '2026-09-02',
      '2026-09-01',
    ]);
    expect(ticks.map((tick) => tick.count)).toEqual([1, 0, 0, 1]);
  });

  it('reads in page order: newest at the top, the way the stream reads', () => {
    const ticks = buildRuler([entry('a', '2026-08-31'), entry('b', '2026-09-02')], { lanes: 40 });

    expect(ticks[0]?.day).toBe('2026-09-02');
    expect(ticks[ticks.length - 1]?.day).toBe('2026-08-31');
  });

  it('keeps a month and a year whatever else it has to drop', () => {
    // Sampling is what lets any span fit a window, but the graduations a reader
    // orientates by are structure: a scale that loses its January is not a scale.
    const ticks = buildRuler(
      [entry('a', '2026-01-01'), entry('b', '2026-09-14')],
      { lanes: 10 },
    );
    const days = ticks.map((tick) => tick.day);

    expect(days).toContain('2026-09-01');
    expect(days).toContain('2026-01-01');
    expect(ticks.every((tick) => tick.day <= tick.endDay)).toBe(true);
  });

  it('never draws more ticks than the rail has room for', () => {
    const ticks = buildRuler([entry('a', '2016-01-01'), entry('b', '2026-09-14')], {
      lanes: 60,
    });

    expect(ticks.length).toBeLessThanOrEqual(Math.min(60, MAX_TICKS));
  });

  it('gives a tick the entries of its days, newest first, and somewhere to go', () => {
    const ticks = buildRuler([entry('old', '2026-09-14'), entry('new', '2026-09-14')], {
      lanes: 40,
    });

    expect(ticks[0]?.count).toBe(2);
    expect(ticks[0]?.anchorId).toBe('old');
    expect(ticks[0]?.entries.map((one) => one.id)).toEqual(['old', 'new']);
  });

  it('has nothing to open on a day nothing was written', () => {
    const ticks = buildRuler([entry('a', '2026-09-01'), entry('b', '2026-09-03')], {
      lanes: 40,
    });
    const empty = ticks.find((tick) => tick.count === 0);

    expect(empty?.anchorId).toBeNull();
    expect(empty?.entries).toEqual([]);
  });

  it('is nothing at all when nothing has been written', () => {
    expect(buildRuler([], { lanes: 40 })).toEqual([]);
  });
});

describe('activeTickAt', () => {
  it('is the last graduation whose records the reader has scrolled past', () => {
    const positions = [
      { key: '2026-09-03', top: -400 },
      { key: '2026-09-02', top: -20 },
      { key: '2026-09-01', top: 300 },
    ];

    expect(activeTickAt(positions, 120)).toBe('2026-09-02');
  });

  it('is the top of the stream before anything has passed the line', () => {
    expect(activeTickAt([{ key: '2026-09-03', top: 400 }], 120)).toBe('2026-09-03');
  });

  it('is nothing when there is nothing to stand on', () => {
    expect(activeTickAt([], 120)).toBeNull();
  });
});
