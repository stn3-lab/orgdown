import { describe, expect, it } from 'vitest';
import {
  fromDateTimeInput,
  isOrderedInterval,
  middleOfInterval,
  newIntervalDraft,
  toDateTimeInput,
} from './clock-input';

describe('toDateTimeInput', () => {
  it('writes a moment the way the input reads it, in local time', () => {
    expect(toDateTimeInput(new Date(2026, 8, 14, 9, 5))).toBe('2026-09-14T09:05');
  });

  it('pads every part, because the input refuses anything else', () => {
    expect(toDateTimeInput(new Date(2026, 0, 3, 4, 7))).toBe('2026-01-03T04:07');
  });
});

describe('fromDateTimeInput', () => {
  it('reads a local moment back', () => {
    const at = fromDateTimeInput('2026-09-14T10:45');

    expect(at?.getFullYear()).toBe(2026);
    expect(at?.getMonth()).toBe(8);
    expect(at?.getDate()).toBe(14);
    expect(at?.getHours()).toBe(10);
    expect(at?.getMinutes()).toBe(45);
  });

  it('round-trips what it wrote', () => {
    const at = new Date(2026, 8, 14, 9, 5);

    expect(fromDateTimeInput(toDateTimeInput(at))?.getTime()).toBe(
      new Date(2026, 8, 14, 9, 5).getTime(),
    );
  });

  it('is nothing when the value is half typed', () => {
    /*
     * A clock corrected to the epoch would be worse than a clock left alone:
     * the caller is told the value is not a moment and says so.
     */
    expect(fromDateTimeInput('')).toBeNull();
    expect(fromDateTimeInput('2026-09-14')).toBeNull();
    expect(fromDateTimeInput('2026-09-14T10')).toBeNull();
    expect(fromDateTimeInput('not a time')).toBeNull();
  });
});

describe('isOrderedInterval', () => {
  it('accepts an interval of any length, including none at all', () => {
    const start = new Date(2026, 8, 14, 9, 0);

    expect(isOrderedInterval(start, new Date(2026, 8, 14, 9, 0))).toBe(true);
    expect(isOrderedInterval(start, new Date(2026, 8, 14, 10, 0))).toBe(true);
  });

  it('refuses an end before the start', () => {
    // A negative interval is a line no reader can add up.
    expect(isOrderedInterval(new Date(2026, 8, 14, 9, 0), new Date(2026, 8, 14, 8, 0))).toBe(false);
  });
});

describe('middleOfInterval', () => {
  it('names the middle of the sitting, to the minute', () => {
    /*
     * `ADR-0183`: a split opens on a guess, and the least wrong one is the middle
     * of the hour — the app knows one sitting covered two things only because the
     * user said so, and not where the break was.
     */
    expect(
      toDateTimeInput(
        middleOfInterval(new Date(2026, 8, 14, 9, 0), new Date(2026, 8, 14, 10, 0)),
      ),
    ).toBe('2026-09-14T09:30');
    // A `datetime-local` cannot say half a minute.
    expect(
      toDateTimeInput(
        middleOfInterval(new Date(2026, 8, 14, 9, 0), new Date(2026, 8, 14, 9, 25)),
      ),
    ).toBe('2026-09-14T09:13');
  });
});

describe('newIntervalDraft', () => {
  const now = new Date(2026, 8, 14, 15, 30);

  it('guesses from where the last recorded interval stopped', () => {
    /*
     * `ADR-0147`: the form exists for the stretch somebody forgot to record, and
     * work on a task continues where it stopped — so the guess is "from there
     * until now", which the user can type over in either field.
     */
    const draft = newIntervalDraft({
      intervals: [{ endedAt: new Date(2026, 8, 14, 11, 0) }],
      runningSince: null,
      now,
    });

    expect(draft).toEqual({ start: '2026-09-14T11:00', end: '2026-09-14T15:30' });
  });

  it('guesses an hour when there is nothing to measure from', () => {
    const draft = newIntervalDraft({ intervals: [], runningSince: null, now });

    expect(draft).toEqual({ start: '2026-09-14T14:30', end: '2026-09-14T15:30' });
  });

  it('stops at the clock that is still running on this task', () => {
    /*
     * A running clock already covers the time from its start onwards, and an
     * interval that reached over it would be counted twice in every total below
     * it (`ADR-0028`'s "one clock at a time", read from the other end).
     */
    const draft = newIntervalDraft({
      intervals: [{ endedAt: new Date(2026, 8, 14, 11, 0) }],
      runningSince: new Date(2026, 8, 14, 14, 15),
      now,
    });

    expect(draft).toEqual({ start: '2026-09-14T11:00', end: '2026-09-14T14:15' });
  });

  it('never guesses an interval with its end before its start', () => {
    // Data written by somebody else can end after the running clock started; the
    // guess falls back to an hour rather than opening a form that cannot save.
    const draft = newIntervalDraft({
      intervals: [{ endedAt: new Date(2026, 8, 14, 14, 45) }],
      runningSince: new Date(2026, 8, 14, 14, 15),
      now,
    });

    expect(draft).toEqual({ start: '2026-09-14T13:15', end: '2026-09-14T14:15' });
  });

  it('rounds both ends to the minute the input reads', () => {
    // A value with seconds would come back as a different string, and the field
    // would look edited when nobody touched it.
    const draft = newIntervalDraft({
      intervals: [{ endedAt: new Date(2026, 8, 14, 10, 0, 42) }],
      runningSince: null,
      now: new Date(2026, 8, 14, 15, 30, 59),
    });

    expect(draft).toEqual({ start: '2026-09-14T10:00', end: '2026-09-14T15:30' });
  });
});
