import { describe, expect, it } from 'vitest';
import type {
  WorkspaceStampRecord,
  WorkspaceTask,
} from '@/entities/journal-entry/api/journal-repository';
import { dueReminders, nextReminder } from './reminders';

/** A task, with the parts these rules read. */
const task = (
  text: string,
  options: {
    readonly deadline?: string | null;
    readonly scheduled?: string | null;
    readonly done?: boolean;
  } = {},
): WorkspaceTask => ({
  kind: 'journal',
  id: `entry-${text}`,
  label: text,
  day: '2026-09-14',
  steps: [],
  task: {
    text,
    done: options.done ?? false,
    partial: false,
    state: options.done === true ? 'done' : 'open',
    keyword: 'TODO',
    lineIndex: 0,
    kind: 'headline',
    priority: null,
    scheduled:
      options.scheduled === undefined || options.scheduled === null
        ? null
        : { day: options.scheduled, repeater: null },
    deadline:
      options.deadline === undefined || options.deadline === null
        ? null
        : { day: options.deadline, repeater: null },
    closed: null,
    parked: false,
    parentLineIndex: null,
  },
});

/** An appointment, with the parts these rules read. */
const appointment = (title: string, day: string, startMinutes: number): WorkspaceStampRecord => ({
  kind: 'journal',
  id: `entry-${title}`,
  label: '2026-09-14 Monday',
  title,
  day,
  startMinutes,
  endMinutes: startMinutes + 60,
  lineIndex: 3,
  column: 0,
  calendarUid: null,
});

/** The moment every case here is about: 2026-09-14, 14:00 local. */
const NOW = new Date(2026, 8, 14, 14, 0);

const remindersAt = (tasks: readonly WorkspaceTask[], stamps: readonly WorkspaceStampRecord[]) =>
  dueReminders({ tasks, stamps, now: NOW });

describe('what the agenda says now', () => {
  it('says nothing about a promise that is not due yet', () => {
    // Today only. A list that interrupted somebody about next week would teach
    // them to ignore it.
    expect(remindersAt([task('写报告', { deadline: '2026-09-15' })], [])).toEqual([]);
    expect(remindersAt([task('写报告')], [])).toEqual([]);
  });

  it('speaks up for a promise due today or already late', () => {
    const said = remindersAt(
      [task('写报告', { deadline: '2026-09-14' }), task('交税', { deadline: '2026-09-11' })],
      [],
    );

    expect(said.map((reminder) => [reminder.title, reminder.detail])).toEqual([
      ['写报告', '今天到期'],
      ['交税', '逾期 3 天'],
    ]);
    // Where to read it is the application's answer, not the model's guess — and
    // the one helper that builds addresses encodes what needs encoding.
    expect(said[0]?.href).toBe(`/timeline?entry=${encodeURIComponent('entry-写报告')}`);
  });

  it('leaves a finished promise alone, and one that was only meant to start', () => {
    expect(remindersAt([task('写报告', { deadline: '2026-09-11', done: true })], [])).toEqual([]);
    // `SCHEDULED:` is when somebody meant to start; announcing it would make the
    // agenda the meeting planner Org's manual says it is not (`ADR-0029`).
    expect(remindersAt([task('写报告', { scheduled: '2026-09-11' })], [])).toEqual([]);
  });

  it('speaks up when an appointment is about to start, and just after', () => {
    const soon = remindersAt([], [appointment('周会', '2026-09-14', 14 * 60 + 10)]);
    const now = remindersAt([], [appointment('周会', '2026-09-14', 14 * 60)]);
    const justStarted = remindersAt([], [appointment('周会', '2026-09-14', 13 * 60 + 56)]);
    const later = remindersAt([], [appointment('周会', '2026-09-14', 15 * 60)]);
    const longOver = remindersAt([], [appointment('周会', '2026-09-14', 13 * 60)]);

    expect(soon[0]?.detail).toBe('10 分钟后');
    expect(now[0]?.detail).toBe('现在开始');
    expect(justStarted[0]?.detail).toBe('刚刚开始');
    // Outside the window: not yet, and not any more.
    expect(later).toEqual([]);
    expect(longOver).toEqual([]);
  });

  it('ignores an appointment written for another day', () => {
    expect(remindersAt([], [appointment('周会', '2026-09-15', 14 * 60)])).toEqual([]);
  });

  it('puts overdue promises first, then what is about to start', () => {
    const said = remindersAt(
      [task('写报告', { deadline: '2026-09-14' })],
      [appointment('周会', '2026-09-14', 14 * 60 + 5)],
    );

    expect(said.map((reminder) => reminder.kind)).toEqual(['deadline', 'appointment']);
  });
});

describe('one at a time', () => {
  const said = [
    { id: 'a', kind: 'deadline' as const, title: '写报告', href: '/x', detail: '今天到期' },
    { id: 'b', kind: 'appointment' as const, title: '周会', href: '/y', detail: '5 分钟后' },
  ];

  it('shows the first thing that has not been said yet', () => {
    expect(nextReminder(said, new Set())?.id).toBe('a');
    expect(nextReminder(said, new Set(['a']))?.id).toBe('b');
    expect(nextReminder(said, new Set(['a', 'b']))).toBeNull();
  });

  it('says nothing when there is nothing', () => {
    expect(nextReminder([], new Set())).toBeNull();
  });
});
