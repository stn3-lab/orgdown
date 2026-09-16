import { describe, expect, it } from 'vitest';
import { dueReviewOccurrence, reviewNudge } from './review-reminder';

/** Friday, 18:30 local. */
const fridayEvening = new Date(2026, 8, 18, 18, 30);

describe('dueReviewOccurrence', () => {
  it('is quiet until the workspace asks for it', () => {
    expect(dueReviewOccurrence(null, fridayEvening)).toBeNull();
    expect(dueReviewOccurrence(undefined, fridayEvening)).toBeNull();
  });

  it('fires on the named day, from the named hour onward', () => {
    const friday = { weekday: 5, hour: 18 };

    // Before the hour, on the day itself: last week's moment is the most recent
    // one, and nothing has ever been said — so there is nothing to have missed.
    expect(dueReviewOccurrence(friday, new Date(2026, 8, 18, 17, 59))).toBeNull();
    expect(dueReviewOccurrence(friday, fridayEvening)).toEqual({
      id: '2026-09-18',
      missed: false,
    });
    // Opening the window at nine in the evening still offers the review that
    // was set for six: the subject is the week, not the second.
    expect(dueReviewOccurrence(friday, new Date(2026, 8, 18, 21, 0))?.id).toBe('2026-09-18');
  });

  it('is quiet on every other day', () => {
    const friday = { weekday: 5, hour: 18 };

    expect(dueReviewOccurrence(friday, new Date(2026, 8, 17, 18, 30))).toBeNull();
    expect(dueReviewOccurrence(friday, new Date(2026, 8, 19, 18, 30))).toBeNull();
  });

  it('counts a day as one occurrence, whatever hour it is checked at', () => {
    const friday = { weekday: 5, hour: 18 };

    expect(dueReviewOccurrence(friday, new Date(2026, 8, 18, 18, 1))?.id).toBe(
      dueReviewOccurrence(friday, new Date(2026, 8, 18, 23, 59))?.id,
    );
  });
});

describe('what has already been said', () => {
  const friday = { weekday: 5, hour: 18 };

  it('says an occurrence once', () => {
    /*
     * `ADR-0165`: the record lives beside the workspace, so a window closed and
     * opened again on the same evening asks once — the fix for a nudge that
     * repeated every time somebody came back to their notes.
     */
    expect(dueReviewOccurrence(friday, fridayEvening, '2026-09-18')).toBeNull();
    // And the next one is a new occurrence.
    expect(dueReviewOccurrence(friday, new Date(2026, 8, 25, 18, 30), '2026-09-18')).toEqual({
      id: '2026-09-25',
      missed: false,
    });
  });

  it('never dredges up a moment older than the one already dealt with', () => {
    // A record from a *later* occurrence (the schedule was edited, or the clock
    // moved back) has nothing to add: the older moment was already answered by
    // the newer one.
    expect(dueReviewOccurrence(friday, fridayEvening, '2026-09-25')).toBeNull();
  });
});

describe('an evening nobody was there for', () => {
  const friday = { weekday: 5, hour: 18 };

  it('is offered once, on the next look', () => {
    /*
     * The half `ADR-0165` adds: a due evening that nobody was at the computer
     * for used to go unmentioned forever. It is said **once**, and what it is
     * about is at most a week gone — the most recent moment is last Friday, not
     * some evening from a month ago.
     */
    const sunday = new Date(2026, 8, 20, 10, 0);

    expect(dueReviewOccurrence(friday, sunday, '2026-09-11')).toEqual({
      id: '2026-09-18',
      missed: true,
    });
    // Once said, it is said.
    expect(dueReviewOccurrence(friday, sunday, '2026-09-18')).toBeNull();
    // And the week after, the new occurrence is offered as usual.
    expect(dueReviewOccurrence(friday, new Date(2026, 8, 25, 18, 30), '2026-09-18')).toEqual({
      id: '2026-09-25',
      missed: false,
    });
  });

  it('is not mentioned before anything has ever been said', () => {
    /*
     * A workspace that has never been reminded has nothing to have missed.
     * Turning the setting on must not produce a complaint about last Friday.
     */
    expect(dueReviewOccurrence(friday, new Date(2026, 8, 20, 10, 0), null)).toBeNull();
    // The moment its own hour comes round, it speaks.
    expect(dueReviewOccurrence(friday, fridayEvening, null)?.missed).toBe(false);
  });
});

describe('reviewNudge', () => {
  const friday = { weekday: 5, hour: 18 };

  it('says what to do, and where it leads', () => {
    const nudge = reviewNudge(friday, fridayEvening);

    expect(nudge).toMatchObject({ id: '2026-09-18', href: '/timeline?review=week' });
    expect(nudge?.title).toContain('回顾');
  });

  it('says it once', () => {
    expect(reviewNudge(friday, fridayEvening, '2026-09-18')).toBeNull();
    expect(reviewNudge(friday, fridayEvening, '2026-09-11')).not.toBeNull();
  });

  it('names the day when the moment is behind us', () => {
    // The sentence has to say *which* evening, or "a review is missing" is a
    // puzzle rather than a reminder.
    const missed = reviewNudge(friday, new Date(2026, 8, 20, 10, 0), '2026-09-11');

    expect(missed?.title).toContain('2026年9月18日 周五');
    expect(missed?.detail).toContain('现在做也来得及');
  });

  it('says nothing when nothing is due', () => {
    expect(reviewNudge(null, fridayEvening)).toBeNull();
    expect(reviewNudge(friday, new Date(2026, 8, 18, 9, 0))).toBeNull();
  });
});
