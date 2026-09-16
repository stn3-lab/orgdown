import { describe, expect, it } from 'vitest';
import { clockedTasks } from './clock-report.ts';

/**
 * A note with a heading task, a checkbox task that has a step, a child heading,
 * and a task nobody clocked.
 */
const NOTE = [
  '* TODO 写周报', // 0
  '  :LOGBOOK:', // 1
  '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45] => 1:15', // 2
  '- [ ] 发周报', // 3
  '  CLOCK: [2026-09-14 Mon 11:00]--[2026-09-14 Mon 11:30] => 0:30', // 4
  '  - [ ] 贴链接', // 5
  '    CLOCK: [2026-09-14 Mon 11:30]--[2026-09-14 Mon 11:40] => 0:10', // 6
  '* 本周事项', // 7
  '** TODO 回信', // 8
  '   CLOCK: [2026-09-15 Tue 08:00]--[2026-09-15 Tue 08:20] => 0:20', // 9
  '- [ ] 无关的事', // 10
].join('\n');

describe('clockedTasks', () => {
  it('reports what each task was clocked for', () => {
    const report = clockedTasks(NOTE);

    expect(report.map((task) => [task.title, task.minutes])).toEqual([
      ['写周报', 75],
      ['发周报', 40],
      ['回信', 20],
    ]);
  });

  it('counts a step towards the task it is a step of, and not twice', () => {
    /*
     * 贴链接 is a step of 发周报 (`F-TPM-001`), so its ten minutes are in that
     * task's total — and it is *not* a line of its own, which is what would
     * double every minute of every checklist that has steps.
     */
    const report = clockedTasks(NOTE);

    expect(report.map((task) => task.title)).not.toContain('贴链接');
    expect(report.find((task) => task.title === '发周报')?.minutes).toBe(40);
  });

  it('keeps a child heading as a task of its own', () => {
    // Nothing is counted twice: the parent's total does not swallow the child's.
    const report = clockedTasks(NOTE);

    expect(report.find((task) => task.title === '写周报')?.minutes).toBe(75);
    expect(report.find((task) => task.title === '回信')?.minutes).toBe(20);
  });

  it('says where the task is, so a report can point at it', () => {
    expect(clockedTasks(NOTE).map((task) => task.lineIndex)).toEqual([0, 3, 8]);
  });

  it('leaves out the tasks nobody clocked', () => {
    expect(clockedTasks(NOTE).map((task) => task.title)).not.toContain('无关的事');
  });

  it('counts only what started in the range it is given', () => {
    const report = clockedTasks(NOTE, {
      from: new Date(2026, 8, 15, 0, 0),
      to: new Date(2026, 8, 16, 0, 0),
    });

    expect(report.map((task) => [task.title, task.minutes])).toEqual([['回信', 20]]);
  });

  it('counts a clock by the moment it started, not by where it ended', () => {
    /*
     * An interval that began before the range and ran into it is one act;
     * cutting it in half would invent minutes the file does not have.
     */
    const note = ['* TODO 长任务', '  CLOCK: [2026-09-14 Mon 23:30]--[2026-09-15 Tue 00:30] => 1:00'].join('\n');

    const report = clockedTasks(note, {
      from: new Date(2026, 8, 15, 0, 0),
      to: new Date(2026, 8, 16, 0, 0),
    });

    expect(report).toEqual([]);
  });

  it('counts a running clock up to now, so an unfinished task still shows', () => {
    const note = ['* TODO 正在做的事', '  CLOCK: [2026-09-15 Tue 09:00]'].join('\n');
    const now = new Date(2026, 8, 15, 9, 42);

    expect(clockedTasks(note, { now })).toEqual([
      { title: '正在做的事', lineIndex: 0, minutes: 42 },
    ]);
  });

  it('has nothing to say about a document with no clocks in it', () => {
    expect(clockedTasks('- [ ] 甲\n- [x] 乙')).toEqual([]);
    expect(clockedTasks('')).toEqual([]);
  });
});
