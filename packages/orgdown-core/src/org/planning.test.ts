import { describe, expect, it } from 'vitest';
import {
  formatPlanningStamp,
  planningDatesOf,
  planningOwner,
  planningOwnership,
  setPlanningDate,
} from './planning.ts';

describe('formatPlanningStamp', () => {
  it('writes the weekday the way Emacs writes it', () => {
    // 2026-09-21 is a Monday.
    expect(formatPlanningStamp('2026-09-21')).toBe('<2026-09-21 Mon>');
    expect(formatPlanningStamp('2026-09-20')).toBe('<2026-09-20 Sun>');
  });

  it('keeps a repeater inside the timestamp', () => {
    expect(formatPlanningStamp('2026-09-21', '+1w')).toBe('<2026-09-21 Mon +1w>');
  });
});

describe('planningOwner', () => {
  const content = [
    '* TODO Write the report',
    '  SCHEDULED: <2026-09-18 Fri>',
    '  - [ ] collect the numbers',
    '* Notes',
    '- [ ] something else',
  ].join('\n');

  it('answers with the heading a date would be written on', () => {
    // A headline owns its own line; a checkbox is dated by its block.
    expect(planningOwner(content, 0)).toBe(0);
    expect(planningOwner(content, 2)).toBe(0);
    expect(planningOwner(content, 4)).toBe(3);
    expect(planningOwnership(content, 0)).toBe('own');
    expect(planningOwnership(content, 2)).toBe('block');
  });

  it('says nothing when the line is above every heading', () => {
    expect(planningOwner('#+TITLE: Notes\nprose', 1)).toBeNull();
  });
});

describe('setPlanningDate', () => {
  it('writes a planning line where Org writes it, before the drawer', () => {
    const content = [
      '* TODO Write the report',
      '  :PROPERTIES:',
      '  :ID: report',
      '  :END:',
    ].join('\n');
    const next = setPlanningDate(content, 0, 'deadline', '2026-09-21');

    expect(next.split('\n')).toEqual([
      '* TODO Write the report',
      '  DEADLINE: <2026-09-21 Mon>',
      '  :PROPERTIES:',
      '  :ID: report',
      '  :END:',
    ]);
  });

  it('replaces one entry and leaves the other one alone', () => {
    const content = [
      '* TODO Write the report',
      '  SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>',
    ].join('\n');
    const next = setPlanningDate(content, 0, 'scheduled', '2026-09-17');

    expect(next.split('\n')[1]).toBe(
      '  SCHEDULED: <2026-09-17 Thu> DEADLINE: <2026-09-21 Mon>',
    );
  });

  it('adds an entry to a line that only carried the other one', () => {
    const content = ['* TODO Write the report', '  DEADLINE: <2026-09-21 Mon>'].join('\n');
    const next = setPlanningDate(content, 0, 'scheduled', '2026-09-18');

    expect(next.split('\n')[1]).toBe(
      '  DEADLINE: <2026-09-21 Mon> SCHEDULED: <2026-09-18 Fri>',
    );
  });

  it('keeps a repeater when the day moves', () => {
    // "Every Friday" is a fact about the commitment, not about one date.
    const content = ['* TODO Water the plants', '  DEADLINE: <2026-09-18 Fri +1w>'].join('\n');
    const next = setPlanningDate(content, 0, 'deadline', '2026-09-25');

    expect(next.split('\n')[1]).toBe('  DEADLINE: <2026-09-25 Fri +1w>');
  });

  it('clears one date, and deletes a line left with nothing', () => {
    const both = [
      '* TODO Write the report',
      '  SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>',
    ].join('\n');
    expect(setPlanningDate(both, 0, 'scheduled', null).split('\n')[1]).toBe(
      '  DEADLINE: <2026-09-21 Mon>',
    );

    const only = ['* TODO Write the report', '  SCHEDULED: <2026-09-18 Fri>'].join('\n');
    expect(setPlanningDate(only, 0, 'scheduled', null).split('\n')).toEqual([
      '* TODO Write the report',
    ]);
  });

  it('changes nothing when there is no date to clear', () => {
    const content = '* TODO Write the report';
    expect(setPlanningDate(content, 0, 'deadline', null)).toBe(content);
  });

  it('keeps a CLOSED stamp on the line it shares with the dates', () => {
    const content = [
      '* DONE Write the report',
      '  CLOSED: [2026-09-15 Tue 18:00] DEADLINE: <2026-09-21 Mon>',
    ].join('\n');
    const next = setPlanningDate(content, 0, 'deadline', '2026-09-22');

    expect(next.split('\n')[1]).toBe(
      '  CLOSED: [2026-09-15 Tue 18:00] DEADLINE: <2026-09-22 Tue>',
    );
  });

  it('dates the block a checkbox was written in', () => {
    const content = [
      '* 2026-09-14 Monday',
      '** 09:15 交报告',
      '  :PROPERTIES:',
      '  :ID: abc',
      '  :END:',
      '  - [ ] 收齐数字',
    ].join('\n');
    const next = setPlanningDate(content, 5, 'deadline', '2026-09-18');

    // Under the entry's heading, above its properties drawer — where Org keeps
    // a planning line.
    expect(next.split('\n').slice(1, 3)).toEqual([
      '** 09:15 交报告',
      '  DEADLINE: <2026-09-18 Fri>',
    ]);
    // And the checkbox reads back as dated, because it inherits the block's.
    expect(planningDatesOf(next, 6)).toEqual({ scheduled: null, deadline: '2026-09-18' });
  });
});

describe('planningDatesOf', () => {
  it('reads the two dates as the file states them', () => {
    const content = [
      '* TODO Write the report',
      '  SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon +1w>',
    ].join('\n');

    expect(planningDatesOf(content, 0)).toEqual({
      scheduled: '2026-09-18',
      deadline: '2026-09-21',
    });
    expect(planningDatesOf('* TODO Nothing here', 0)).toEqual({
      scheduled: null,
      deadline: null,
    });
  });
});
