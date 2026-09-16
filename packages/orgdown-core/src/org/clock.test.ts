import { describe, expect, it } from 'vitest';
import {
  clockIn,
  clockOut,
  closeClockAt,
  discardClock,
  formatClockDuration,
  formatClockStamp,
  parseClockStamp,
  readClockIntervals,
  readWrittenDuration,
  runningClockOf,
  splitClockInterval,
  subtreeClockMinutes,
  taskClockIntervals,
  taskClockMinutes,
  taskClockRange,
  writeClockInterval,
} from './clock.ts';

/** A local moment, so the file and the test agree about the wall clock. */
const at = (year: number, month: number, day: number, hour: number, minute = 0): Date =>
  new Date(year, month - 1, day, hour, minute);

describe('formatClockStamp', () => {
  it('writes the timestamp the way Emacs writes a clock', () => {
    // 2026-09-14 is a Monday.
    expect(formatClockStamp(at(2026, 9, 14, 9, 30))).toBe('[2026-09-14 Mon 09:30]');
    expect(formatClockStamp(at(2026, 9, 20, 0, 5))).toBe('[2026-09-20 Sun 00:05]');
  });
});

describe('parseClockStamp', () => {
  it('reads both bracket styles and an absent weekday', () => {
    expect(parseClockStamp('[2026-09-14 Mon 09:30]')?.getTime()).toBe(
      at(2026, 9, 14, 9, 30).getTime(),
    );
    expect(parseClockStamp('<2026-09-14 Mon 09:30>')?.getTime()).toBe(
      at(2026, 9, 14, 9, 30).getTime(),
    );
    expect(parseClockStamp('[2026-09-14 09:30]')?.getTime()).toBe(
      at(2026, 9, 14, 9, 30).getTime(),
    );
  });

  it('refuses a date with no time of day', () => {
    /*
     * There is no interval to measure in `[2026-09-14 Mon]`, and reading it as
     * midnight would put a number in a report that nobody wrote.
     */
    expect(parseClockStamp('[2026-09-14 Mon]')).toBeNull();
    expect(parseClockStamp('2026-09-14')).toBeNull();
  });
});

describe('formatClockDuration', () => {
  it('writes H:MM and does not wrap at 24 hours', () => {
    expect(formatClockDuration(75)).toBe('1:15');
    expect(formatClockDuration(0)).toBe('0:00');
    expect(formatClockDuration(1560)).toBe('26:00');
    expect(formatClockDuration(-5)).toBe('0:00');
  });
});

describe('readWrittenDuration', () => {
  it('reads the duration Org writes and refuses anything else', () => {
    expect(readWrittenDuration('1:15')).toBe(75);
    expect(readWrittenDuration('0:07')).toBe(7);
    expect(readWrittenDuration('1:75')).toBeNull();
    expect(readWrittenDuration('1h15')).toBeNull();
  });
});

describe('readClockIntervals', () => {
  it('reads a closed interval, and derives its duration from the timestamps', () => {
    const content = [
      '* TODO Write the report',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45] => 1:15',
      '  :END:',
    ].join('\n');

    expect(readClockIntervals(content)).toEqual([
      {
        lineIndex: 2,
        start: '2026-09-14 Mon 09:30',
        end: '2026-09-14 Mon 10:45',
        startedAt: at(2026, 9, 14, 9, 30),
        endedAt: at(2026, 9, 14, 10, 45),
        minutes: 75,
        running: false,
        writtenDuration: '1:15',
      },
    ]);
  });

  it('reads the timestamps rather than the duration written after =>', () => {
    /*
     * A file edited by hand can disagree with itself. `ADR-0028` says the two
     * timestamps are the interval, so the number in the middle of a report is
     * never one that only exists in the `=>` tail.
     */
    const content = 'CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:00] => 9:99';
    const [interval] = readClockIntervals(content);

    expect(interval?.minutes).toBe(30);
    expect(interval?.writtenDuration).toBe('9:99');
  });

  it('reads an interval with no duration written after it', () => {
    const content = 'CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:00]';
    expect(readClockIntervals(content)[0]?.minutes).toBe(30);
  });

  it('measures a running clock against now', () => {
    const content = 'CLOCK: [2026-09-14 Mon 09:30]';
    const [interval] = readClockIntervals(content, undefined, { now: at(2026, 9, 14, 10, 0) });

    expect(interval?.running).toBe(true);
    expect(interval?.end).toBeNull();
    expect(interval?.minutes).toBe(30);
  });

  it('leaves a line it cannot measure alone', () => {
    // No time of day, so no interval: the line stays in the file untouched and
    // contributes nothing to a total.
    const content = 'CLOCK: [2026-09-14 Mon]';
    expect(readClockIntervals(content)).toEqual([]);
    expect(clockOut(content, 0, at(2026, 9, 14, 10, 0))).toBe(content);
  });

  it('reads clocks wherever they are, including a drawer nobody named', () => {
    const content = [
      '- [ ] collect the numbers',
      '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 09:45] => 0:15',
    ].join('\n');
    expect(readClockIntervals(content)[0]?.minutes).toBe(15);
  });
});

describe('taskClockRange', () => {
  it('ends a heading task at the next heading, whatever its level', () => {
    const content = [
      '* TODO Parent',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:00] => 0:30',
      '  :END:',
      '** TODO Child',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-14 Mon 10:00]--[2026-09-14 Mon 11:00] => 1:00',
      '  :END:',
    ].join('\n');

    expect(taskClockRange(content, 0)).toEqual({ from: 1, to: 4 });
    expect(taskClockMinutes(content, 0)).toBe(30);
    // The child's hour is the child's, not the parent's.
    expect(taskClockMinutes(content, 4)).toBe(60);
  });

  it('ends a list item at its next sibling and keeps its steps inside', () => {
    const content = [
      '- [ ] ship the thing',
      '  - [ ] write the tests',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 09:45] => 0:15',
      '  :END:',
      '- [ ] and then rest',
    ].join('\n');

    expect(taskClockRange(content, 0)).toEqual({ from: 1, to: 5 });
    expect(taskClockMinutes(content, 0)).toBe(15);
    expect(taskClockRange(content, 5)).toEqual({ from: 6, to: 6 });
  });
});

describe('clockIn', () => {
  it('writes a logbook under a heading, after the planning line', () => {
    const content = ['* TODO Write the report', '  DEADLINE: <2026-09-20 Sun>'].join('\n');
    const next = clockIn(content, 0, at(2026, 9, 14, 9, 30));

    expect(next).toBe(
      [
        '* TODO Write the report',
        '  DEADLINE: <2026-09-20 Sun>',
        ':LOGBOOK:',
        'CLOCK: [2026-09-14 Mon 09:30]',
        ':END:',
      ].join('\n'),
    );
  });

  it('writes the logbook after a properties drawer', () => {
    const content = [
      '* TODO Write the report',
      '  :PROPERTIES:',
      '  :ID: report',
      '  :END:',
      '  Some prose.',
    ].join('\n');
    const next = clockIn(content, 0, at(2026, 9, 14, 9, 30));

    expect(next.split('\n').slice(0, 6)).toEqual([
      '* TODO Write the report',
      '  :PROPERTIES:',
      '  :ID: report',
      '  :END:',
      ':LOGBOOK:',
      'CLOCK: [2026-09-14 Mon 09:30]',
    ]);
  });

  it('indents the logbook under a checkbox, the way Emacs does', () => {
    const content = '- [ ] collect the numbers';
    expect(clockIn(content, 0, at(2026, 9, 14, 9, 30))).toBe(
      [
        '- [ ] collect the numbers',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-14 Mon 09:30]',
        '  :END:',
      ].join('\n'),
    );
  });

  it('appends to the logbook that is already there', () => {
    const content = [
      '* TODO Write the report',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-13 Sun 09:00]--[2026-09-13 Sun 10:00] => 1:00',
      '  :END:',
    ].join('\n');
    const next = clockIn(content, 0, at(2026, 9, 14, 9, 30));

    expect(next).toBe(
      [
        '* TODO Write the report',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-13 Sun 09:00]--[2026-09-13 Sun 10:00] => 1:00',
        '  CLOCK: [2026-09-14 Mon 09:30]',
        '  :END:',
      ].join('\n'),
    );
  });

  it('does not start a second clock on a task that is already running', () => {
    const once = clockIn('* TODO Write the report', 0, at(2026, 9, 14, 9, 30));
    const twice = clockIn(once, 0, at(2026, 9, 14, 9, 45));

    expect(twice).toBe(once);
  });

  it('puts the clock inside a logbook Emacs left unclosed', () => {
    const content = [
      '* TODO Write the report',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-13 Sun 09:00]--[2026-09-13 Sun 10:00] => 1:00',
    ].join('\n');
    const next = clockIn(content, 0, at(2026, 9, 14, 9, 30));

    expect(next.split('\n')).toEqual([
      '* TODO Write the report',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-13 Sun 09:00]--[2026-09-13 Sun 10:00] => 1:00',
      '  CLOCK: [2026-09-14 Mon 09:30]',
    ]);
  });
});

describe('clockOut', () => {
  it('completes the running clock and writes the derived duration', () => {
    const running = clockIn('* TODO Write the report', 0, at(2026, 9, 14, 9, 30));
    const stopped = clockOut(running, 0, at(2026, 9, 14, 10, 45));

    expect(stopped).toBe(
      [
        '* TODO Write the report',
        ':LOGBOOK:',
        'CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45] => 1:15',
        ':END:',
      ].join('\n'),
    );
  });

  it('changes nothing when no clock is running', () => {
    const content = [
      '* TODO Write the report',
      ':LOGBOOK:',
      'CLOCK: [2026-09-13 Sun 09:00]--[2026-09-13 Sun 10:00] => 1:00',
      ':END:',
    ].join('\n');

    expect(clockOut(content, 0, at(2026, 9, 14, 10, 0))).toBe(content);
  });

  it('writes a zero-length interval rather than inventing minutes', () => {
    const running = clockIn('* TODO Write the report', 0, at(2026, 9, 14, 9, 30));
    expect(clockOut(running, 0, at(2026, 9, 14, 9, 30))).toContain('=> 0:00');
  });

  it('counts whole minutes that have passed', () => {
    /*
     * Twenty seconds is `0:00`, not the minute a rounding would claim: a record
     * of time spent should never say the user worked longer than they did, and a
     * timer that reads `0:01` on its first second is a timer nobody trusts.
     */
    const running = clockIn('* TODO Write the report', 0, at(2026, 9, 14, 9, 30));
    const stopped = clockOut(running, 0, new Date(2026, 8, 14, 9, 30, 20));

    expect(stopped).toContain('=> 0:00');
    expect(taskClockMinutes(stopped, 0)).toBe(0);
  });
});

describe('closeClockAt', () => {
  it('closes an interrupted clock at the moment the user chose', () => {
    /*
     * What "Resolving idle time" means in practice: the clock ran across a gap,
     * and the user says when it really ended.
     */
    const content = ['* TODO Write the report', '  CLOCK: [2026-09-13 Sun 18:00]'].join('\n');
    const next = closeClockAt(content, 1, at(2026, 9, 13, 18, 30));

    expect(next.split('\n')[1]).toBe(
      '  CLOCK: [2026-09-13 Sun 18:00]--[2026-09-13 Sun 18:30] => 0:30',
    );
  });

  it('refuses a line that is already closed', () => {
    const content = 'CLOCK: [2026-09-13 Sun 18:00]--[2026-09-13 Sun 18:30] => 0:30';
    expect(closeClockAt(content, 0, at(2026, 9, 13, 19, 0))).toBe(content);
  });
});

describe('discardClock', () => {
  it('removes the line and a logbook it leaves empty', () => {
    const content = [
      '* TODO Write the report',
      ':LOGBOOK:',
      'CLOCK: [2026-09-13 Sun 18:00]',
      ':END:',
    ].join('\n');

    expect(discardClock(content, 2)).toBe('* TODO Write the report');
  });

  it('keeps a logbook that holds anything else', () => {
    const content = [
      '* TODO Write the report',
      ':LOGBOOK:',
      '- State "DONE" from "TODO" [2026-09-13 Sun 18:00]',
      'CLOCK: [2026-09-13 Sun 18:00]',
      ':END:',
    ].join('\n');
    const next = discardClock(content, 3);

    expect(next.split('\n')).toEqual([
      '* TODO Write the report',
      ':LOGBOOK:',
      '- State "DONE" from "TODO" [2026-09-13 Sun 18:00]',
      ':END:',
    ]);
  });

  it('removes a clock line that sits outside any drawer', () => {
    const content = ['* TODO Write the report', '  CLOCK: [2026-09-13 Sun 18:00]'].join('\n');
    expect(discardClock(content, 1)).toBe('* TODO Write the report');
  });

  it('changes nothing when the line is not a clock', () => {
    const content = '* TODO Write the report';
    expect(discardClock(content, 0)).toBe(content);
  });
});

describe('writeClockInterval', () => {
  it('adds an interval the user remembered afterwards', () => {
    const next = writeClockInterval(
      '* TODO Write the report',
      0,
      null,
      at(2026, 9, 14, 9, 30),
      at(2026, 9, 14, 11, 0),
    );

    expect(next).toBe(
      [
        '* TODO Write the report',
        ':LOGBOOK:',
        'CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 11:00] => 1:30',
        ':END:',
      ].join('\n'),
    );
  });

  it('corrects an interval in place, keeping its place in the logbook', () => {
    const content = [
      '* TODO Write the report',
      ':LOGBOOK:',
      'CLOCK: [2026-09-13 Sun 09:00]--[2026-09-13 Sun 10:00] => 1:00',
      'CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:00] => 0:30',
      ':END:',
    ].join('\n');
    // Line 3 is the second interval: the correction must leave line 2 alone,
    // because the order of a logbook is the order the work happened.
    const next = writeClockInterval(content, 0, 3, at(2026, 9, 14, 9, 30), at(2026, 9, 14, 10, 20));

    expect(next.split('\n')[2]).toBe(
      'CLOCK: [2026-09-13 Sun 09:00]--[2026-09-13 Sun 10:00] => 1:00',
    );
    expect(next.split('\n')[3]).toBe(
      'CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:20] => 0:50',
    );
  });

  it('changes nothing when the line named is not a clock line', () => {
    const content = ['* TODO Write the report', ':LOGBOOK:', ':END:'].join('\n');
    expect(writeClockInterval(content, 0, 1, at(2026, 9, 14, 9, 0), at(2026, 9, 14, 10, 0))).toBe(
      content,
    );
  });
});

describe('splitting one recorded interval into two', () => {
  /** One sitting that covered two pieces of work. */
  const sitting = [
    '* TODO Write the report',
    '  :LOGBOOK:',
    '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 10:00] => 1:00',
    '  :END:',
  ].join('\n');

  it('replaces the line with two, where the work broke', () => {
    /*
     * `ADR-0183`: a timer started before a conversation and stopped after it
     * covers two pieces of work, and the honest record is two intervals —
     * otherwise the hour is attributed to whichever task was on top.
     */
    const split = splitClockInterval(sitting, 2, at(2026, 9, 14, 9, 25));

    expect(split.split('\n')[2]).toBe(
      '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 09:25] => 0:25',
    );
    expect(split.split('\n')[3]).toBe(
      '  CLOCK: [2026-09-14 Mon 09:25]--[2026-09-14 Mon 10:00] => 0:35',
    );
    // In place, in order: the logbook reads as the order the work happened.
    expect(split.split('\n').slice(4).join('\n')).toBe('  :END:');
    expect(taskClockIntervals(split, 0).map((each) => each.minutes)).toEqual([25, 35]);
  });

  it('refuses a moment that is not inside the interval', () => {
    // A half of zero minutes is not a split, it is the same record twice.
    for (const moment of [at(2026, 9, 14, 9, 0), at(2026, 9, 14, 10, 0), at(2026, 9, 14, 8, 0)]) {
      expect(splitClockInterval(sitting, 2, moment)).toBe(sitting);
    }
  });

  it('keeps the halves where the line was, before the later ones', () => {
    /*
     * A logbook reads in the order the work happened. Appending the two halves
     * to the drawer would be the same content in the wrong order — and the wrong
     * order is the one thing a logbook is for.
     */
    const two = [
      '* TODO 写周报',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 10:00] => 1:00',
      '  CLOCK: [2026-09-14 Mon 14:00]--[2026-09-14 Mon 14:30] => 0:30',
      '  :END:',
    ].join('\n');

    const split = splitClockInterval(two, 2, at(2026, 9, 14, 9, 25)).split('\n');

    expect(split.slice(2, 5)).toEqual([
      '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 09:25] => 0:25',
      '  CLOCK: [2026-09-14 Mon 09:25]--[2026-09-14 Mon 10:00] => 0:35',
      '  CLOCK: [2026-09-14 Mon 14:00]--[2026-09-14 Mon 14:30] => 0:30',
    ]);
  });

  it('refuses a line that is not a finished interval', () => {
    const running = [
      '* TODO Write the report',
      ':LOGBOOK:',
      'CLOCK: [2026-09-14 Mon 09:00]',
      ':END:',
    ].join('\n');

    // A clock still running has no end to split at.
    expect(splitClockInterval(running, 2, at(2026, 9, 14, 9, 30))).toBe(running);
    expect(splitClockInterval(sitting, 1, at(2026, 9, 14, 9, 30))).toBe(sitting);
    expect(splitClockInterval(sitting, 9, at(2026, 9, 14, 9, 30))).toBe(sitting);
  });
});

describe('runningClockOf', () => {
  it('finds the open interval and ignores the closed ones', () => {
    const content = [
      '* TODO Write the report',
      ':LOGBOOK:',
      'CLOCK: [2026-09-13 Sun 09:00]--[2026-09-13 Sun 10:00] => 1:00',
      'CLOCK: [2026-09-14 Mon 09:30]',
      ':END:',
    ].join('\n');

    expect(runningClockOf(content, 0)?.lineIndex).toBe(3);
    expect(taskClockIntervals(content, 0)).toHaveLength(2);
    expect(taskClockMinutes(content, 0, { now: at(2026, 9, 14, 10, 0) })).toBe(90);
  });
});

describe('subtreeClockMinutes', () => {
  /** A project with one sub-task of its own, each with a logbook. */
  const project = [
    '* 调研',
    '  :LOGBOOK:',
    '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 09:30] => 0:30',
    '  :END:',
    '  - [ ] 收集资料',
    '** 读三篇论文',
    '   :LOGBOOK:',
    '   CLOCK: [2026-09-14 Mon 10:00]--[2026-09-14 Mon 11:00] => 1:00',
    '   :END:',
    '** 写提纲',
    '   :LOGBOOK:',
    '   CLOCK: [2026-09-14 Mon 11:00]--[2026-09-14 Mon 11:15] => 0:15',
    '   :END:',
    '* 别的项目',
    '  :LOGBOOK:',
    '  CLOCK: [2026-09-14 Mon 14:00]--[2026-09-14 Mon 15:00] => 1:00',
    '  :END:',
  ].join('\n');

  it('adds a headline\'s descendants to its own time', () => {
    const sums = subtreeClockMinutes(project);

    // 0:30 of its own (the step has no logbook of its own, and is inside that
    // range anyway) plus 1:00 and 0:15 from the two children.
    expect(sums.get(0)).toBe(105);
    expect(sums.get(5)).toBe(60);
    expect(sums.get(9)).toBe(15);
    // A headline at the same level ends the subtree: the second project is not
    // part of the first one.
    expect(sums.get(13)).toBe(60);
  });

  it('answers for every headline, including one with nothing recorded', () => {
    const content = [
      '* 父',
      '** 什么都没记',
      '** 记了一小时',
      '   :LOGBOOK:',
      '   CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 10:00] => 1:00',
      '   :END:',
    ].join('\n');
    const sums = subtreeClockMinutes(content);

    expect([...sums.entries()]).toEqual([
      [1, 0],
      [2, 60],
      [0, 60],
    ]);
  });

  it('counts a depth-3 subtree all the way up', () => {
    const content = [
      '* 一',
      '   :LOGBOOK:',
      '   CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 09:10] => 0:10',
      '   :END:',
      '** 二',
      '   :LOGBOOK:',
      '   CLOCK: [2026-09-14 Mon 09:10]--[2026-09-14 Mon 09:20] => 0:10',
      '   :END:',
      '*** 三',
      '    :LOGBOOK:',
      '    CLOCK: [2026-09-14 Mon 09:20]--[2026-09-14 Mon 09:30] => 0:10',
      '    :END:',
    ].join('\n');
    const sums = subtreeClockMinutes(content);

    expect(sums.get(0)).toBe(30);
    expect(sums.get(4)).toBe(20);
    expect(sums.get(8)).toBe(10);
  });

  it('counts a run that has not ended up to now', () => {
    const content = [
      '* TODO Write the report',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 09:20] => 0:20',
      '  CLOCK: [2026-09-14 Mon 09:30]',
      '  :END:',
    ].join('\n');

    expect(subtreeClockMinutes(content, { now: at(2026, 9, 14, 10, 0) }).get(0)).toBe(50);
    // Without a `now` the reader's own clock answers, so the number is at least
    // the finished interval.
    expect(subtreeClockMinutes(content).get(0)).toBeGreaterThanOrEqual(20);
  });

  it('agrees with the task range about what a headline owns', () => {
    /*
     * The subtree sum is built from the same range `taskClockRange` gives a
     * headline, computed from the parse it already has. If the two ever drifted,
     * a parent's number would stop being the sum of the numbers below it.
     */
    const sums = subtreeClockMinutes(project);

    for (const line of [0, 5, 9, 13]) {
      expect(sums.get(line)).toBeGreaterThanOrEqual(taskClockMinutes(project, line));
    }
    expect(taskClockMinutes(project, 0)).toBe(30);
  });
});
