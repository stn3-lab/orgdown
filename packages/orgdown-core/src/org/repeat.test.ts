import { describe, expect, it } from 'vitest';
import { advanceDay, nextOccurrence, rescheduleTask } from './repeat.ts';

describe('advanceDay', () => {
  it('moves by days, weeks and years', () => {
    expect(advanceDay('2026-09-14', 1, 'd')).toBe('2026-09-15');
    expect(advanceDay('2026-09-14', 1, 'w')).toBe('2026-09-21');
    expect(advanceDay('2026-09-14', 2, 'y')).toBe('2028-09-14');
  });

  it('clamps to the last day of a month that has no such date', () => {
    // "The same day next month" is the end of February, not the 3rd of March.
    expect(advanceDay('2026-01-31', 1, 'm')).toBe('2026-02-28');
    expect(advanceDay('2026-03-31', 1, 'm')).toBe('2026-04-30');
    // A leap year has the day the other three do not.
    expect(advanceDay('2028-01-31', 1, 'm')).toBe('2028-02-29');
  });

  it('refuses what it cannot compute instead of guessing', () => {
    expect(advanceDay('next friday', 1, 'w')).toBeNull();
    expect(advanceDay('2026-9-4', 1, 'd')).toBeNull();
    expect(advanceDay('2026-09-14', 1, 'x')).toBeNull();
  });
});

describe('nextOccurrence', () => {
  it('keeps a `+` repeater on the rhythm it was written with', () => {
    /*
     * Three weeks late and still weekly. Counting from today would drift the
     * task a week later every time the user was slow, which is what `++` is
     * for; a promise made on a Friday stays a Friday promise.
     */
    expect(nextOccurrence('2026-08-24', '+1w', '2026-09-14')).toBe('2026-09-21');
  });

  it('takes the next turn after the written date when it is still ahead', () => {
    expect(nextOccurrence('2026-09-20', '+1w', '2026-09-14')).toBe('2026-09-27');
  });

  it('counts `++` and `.+` from today', () => {
    expect(nextOccurrence('2026-08-24', '++1w', '2026-09-14')).toBe('2026-09-21');
    expect(nextOccurrence('2026-08-24', '.+1w', '2026-09-14')).toBe('2026-09-21');
  });

  it('refuses a repeater that means nothing', () => {
    expect(nextOccurrence('2026-09-14', '+1x', '2026-09-14')).toBeNull();
    expect(nextOccurrence('2026-09-14', '1w', '2026-09-14')).toBeNull();
    // A zero step would come back with the same date forever.
    expect(nextOccurrence('2026-09-14', '+0w', '2026-09-14')).toBeNull();
  });
});

describe('rescheduleTask', () => {
  it('moves the day and leaves the time, weekday and repeater alone', () => {
    const content = [
      '* TODO Water the plants',
      '  DEADLINE: <2026-08-24 Mon 18:30 +1w>',
      '',
    ].join('\n');

    expect(rescheduleTask(content, 0, '2026-09-14')).toBe(
      ['* TODO Water the plants', '  DEADLINE: <2026-09-21 Mon 18:30 +1w>', ''].join('\n'),
    );
  });

  it('moves only the timestamp that repeats', () => {
    // A range where only the deadline repeats: the scheduled day is the user's
    // statement about when the work starts, and starting work is not a repeat.
    const content = ['* TODO Clean the flat', '  SCHEDULED: <2026-09-01 Tue> DEADLINE: <2026-08-24 Mon +1w>'].join('\n');

    expect(rescheduleTask(content, 0, '2026-09-14')).toBe(
      ['* TODO Clean the flat', '  SCHEDULED: <2026-09-01 Tue> DEADLINE: <2026-09-21 Mon +1w>'].join('\n'),
    );
  });

  it('leaves a task without a repeater exactly as it was', () => {
    const content = ['* TODO Ship it', '  DEADLINE: <2026-09-20 Sun>', ''].join('\n');

    // The same string, not merely an equal one: nothing was rewritten.
    expect(rescheduleTask(content, 0, '2026-09-14')).toBe(content);
  });

  it('moves a date written inside brackets, which Org treats as inactive', () => {
    // Rare in a planning line, but the repeater is the user's word either way.
    const content = ['* TODO Review', '  DEADLINE: [2026-08-24 Mon +1m]'].join('\n');

    // The day name is not recomputed: it is part of what the user wrote, and
    // this function is only allowed to move the day.
    expect(rescheduleTask(content, 0, '2026-09-14')).toBe(
      ['* TODO Review', '  DEADLINE: [2026-09-24 Mon +1m]'].join('\n'),
    );
  });

  it('does not touch a line that is not a planning line', () => {
    const content = ['some prose <2026-08-24 Mon +1w>', '* TODO Later'].join('\n');

    expect(rescheduleTask(content, 0, '2026-09-14')).toBe(content);
    expect(rescheduleTask(content, 9, '2026-09-14')).toBe(content);
  });

  it('only reads the line under the headline, where Org keeps planning lines', () => {
    // A date further down belongs to whoever wrote it there, not to the task.
    const content = [
      '* TODO Water the plants',
      'a note about the plants',
      'DEADLINE: <2026-08-24 Mon +1w>',
    ].join('\n');

    expect(rescheduleTask(content, 0, '2026-09-14')).toBe(content);
  });
});
