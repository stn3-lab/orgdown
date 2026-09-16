import { describe, expect, it } from 'vitest';
import { describeDue, dueBucketOf, dueDayOf, matchesFilter, type DatedTask } from './task-due';

const TODAY = '2026-09-14';

/** A task with a deadline on the given day. */
const due = (day: string, repeater: string | null = null): DatedTask => ({
  deadline: { day, repeater },
  scheduled: null,
  priority: null,
});

describe('dueDayOf', () => {
  it('prefers the deadline, which is the promise', () => {
    expect(
      dueDayOf({
        deadline: { day: '2026-09-20', repeater: null },
        scheduled: { day: '2026-09-16', repeater: null },
        priority: null,
      }),
    ).toBe('2026-09-20');
  });

  it('falls back to the scheduled date, and to nothing', () => {
    expect(
      dueDayOf({ deadline: null, scheduled: { day: '2026-09-16', repeater: null }, priority: null }),
    ).toBe('2026-09-16');
    expect(dueDayOf({ deadline: null, scheduled: null, priority: null })).toBeNull();
  });
});

describe('matchesFilter', () => {
  it('separates late, today, soon and undated', () => {
    expect(matchesFilter(due('2026-09-13'), 'overdue', TODAY)).toBe(true);
    expect(matchesFilter(due('2026-09-14'), 'today', TODAY)).toBe(true);
    expect(matchesFilter(due('2026-09-20'), 'week', TODAY)).toBe(true);
    expect(matchesFilter({ deadline: null, scheduled: null, priority: null }, 'undated', TODAY)).toBe(
      true,
    );
  });

  it('does not call a week away "this week" unless it is', () => {
    // Eight days out is next week; the boundary is where people expect it.
    expect(matchesFilter(due('2026-09-21'), 'week', TODAY)).toBe(true);
    expect(matchesFilter(due('2026-09-22'), 'week', TODAY)).toBe(false);
  });

  it('never counts an undated task as late or due today', () => {
    const undated: DatedTask = { deadline: null, scheduled: null, priority: null };

    expect(matchesFilter(undated, 'overdue', TODAY)).toBe(false);
    expect(matchesFilter(undated, 'today', TODAY)).toBe(false);
    expect(matchesFilter(undated, 'week', TODAY)).toBe(false);
  });
});

describe('dueBucketOf', () => {
  it('puts every date somewhere, in the order a plan reads', () => {
    expect(dueBucketOf(due('2026-09-01'), TODAY)).toBe('overdue');
    expect(dueBucketOf(due('2026-09-14'), TODAY)).toBe('today');
    expect(dueBucketOf(due('2026-09-15'), TODAY)).toBe('tomorrow');
    expect(dueBucketOf(due('2026-09-20'), TODAY)).toBe('week');
    expect(dueBucketOf(due('2026-09-30'), TODAY)).toBe('later');
    expect(dueBucketOf({ deadline: null, scheduled: null, priority: null }, TODAY)).toBe('none');
  });

  it('does not call a plan that has come round late', () => {
    /*
     * `SCHEDULED:` is *when*, not *by when*: "I meant to start this on Friday"
     * is a task on the plate, not a failure. Only a deadline can be missed.
     */
    const scheduled = (day: string): DatedTask => ({
      deadline: null,
      scheduled: { day, repeater: null },
      priority: null,
    });

    expect(dueBucketOf(scheduled('2026-09-11'), TODAY)).toBe('today');
    // Three days past is named, and named without a tone of failure.
    expect(describeDue(scheduled('2026-09-11'), TODAY)).toEqual({
      label: '计划 9月11日',
      tone: 'today',
      note: null,
    });
    expect(describeDue(scheduled('2026-09-13'), TODAY)).toEqual({
      label: '计划 昨天',
      tone: 'today',
      note: null,
    });
  });

  it('surfaces a task on whichever of its two dates comes first', () => {
    // Planned for Friday, due Monday: it appears on Friday, late only after
    // Monday.
    expect(
      dueBucketOf(
        {
          deadline: { day: '2026-09-21', repeater: null },
          scheduled: { day: '2026-09-18', repeater: null },
          priority: null,
        },
        TODAY,
      ),
    ).toBe('week');

    // A deadline that lands before the plan is the one to act on.
    expect(
      dueBucketOf(
        {
          deadline: { day: '2026-09-15', repeater: null },
          scheduled: { day: '2026-09-18', repeater: null },
          priority: null,
        },
        TODAY,
      ),
    ).toBe('tomorrow');
  });
});

describe('describeDue', () => {
  it('says how late something is', () => {
    expect(describeDue(due('2026-09-11'), TODAY)).toEqual({
      label: '截止 9月11日 · 逾期 3 天',
      tone: 'overdue',
      note: null,
    });
  });

  it('says today and tomorrow in words', () => {
    expect(describeDue(due('2026-09-14'), TODAY)).toEqual({
      label: '截止 今天',
      tone: 'today',
      note: null,
    });
    expect(describeDue(due('2026-09-15'), TODAY)).toEqual({
      label: '截止 明天',
      tone: 'soon',
      note: null,
    });
  });

  it('counts down a deadline that is inside the warning window', () => {
    /*
     * Org's `org-deadline-warning-days`, which the product model cites (R5): a
     * promise inside the window says how close it is, so the list answers "what
     * is coming" without waiting for the day itself.
     */
    expect(describeDue(due('2026-09-21'), TODAY)).toEqual({
      label: '截止 9月21日 · 还有 7 天',
      tone: 'soon',
      note: null,
    });
    expect(describeDue(due('2026-09-19'), TODAY)).toEqual({
      label: '截止 9月19日 · 还有 5 天',
      tone: 'soon',
      note: null,
    });
  });

  it('names the day for anything beyond the window', () => {
    expect(describeDue(due('2026-10-02'), TODAY)).toEqual({
      label: '截止 10月2日',
      tone: 'later',
      note: null,
    });
  });

  it('counts down only as far as the workspace asked', () => {
    // The window is a setting, and `0` is "do not count down" rather than "count
    // down nothing": a list that cannot be made quiet is one people stop reading.
    // Eleven days out is past 未来七天, so the window is the only thing that can
    // make it read as close.
    expect(describeDue(due('2026-09-25'), TODAY, 14)).toEqual({
      label: '截止 9月25日 · 还有 11 天',
      tone: 'soon',
      note: null,
    });
    expect(describeDue(due('2026-09-25'), TODAY, 3)).toEqual({
      label: '截止 9月25日',
      tone: 'later',
      note: null,
    });
    expect(describeDue(due('2026-09-25'), TODAY, 0).label).toBe('截止 9月25日');
  });

  it('never counts down a plan, because a plan is not a promise', () => {
    const planned = { deadline: null, scheduled: { day: '2026-09-21', repeater: null }, priority: null };

    // A week out is 未来七天 either way; what it never gets is a countdown.
    expect(describeDue(planned, TODAY)).toEqual({
      label: '计划 9月21日',
      tone: 'soon',
      note: null,
    });
  });

  it('says "计划" when the date is a scheduled one, not a deadline', () => {
    expect(
      describeDue(
        { deadline: null, scheduled: { day: '2026-09-16', repeater: null }, priority: null },
        TODAY,
      ),
    ).toEqual({ label: '计划 9月16日', tone: 'soon', note: null });
  });

  it('mentions the plan quietly beside the deadline', () => {
    // The promise leads because it is what somebody else is waiting for; the
    // plan is a note to self and is said after it.
    expect(
      describeDue(
        {
          deadline: { day: '2026-09-21', repeater: null },
          scheduled: { day: '2026-09-18', repeater: null },
          priority: null,
        },
        TODAY,
      ),
    ).toEqual({ label: '截止 9月21日 · 还有 7 天', tone: 'soon', note: '计划 9月18日' });
  });

  it('admits when there is no date at all', () => {
    expect(describeDue({ deadline: null, scheduled: null, priority: null }, TODAY)).toEqual({
      label: '没有日期',
      tone: 'none',
      note: null,
    });
  });
});
