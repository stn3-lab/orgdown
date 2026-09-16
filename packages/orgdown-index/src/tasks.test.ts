import { describe, expect, it } from 'vitest';
import { buildTaskList, type IndexedTask, type TaskSource } from './tasks.ts';

const task = (
  text: string,
  done = false,
  partial = false,
  lineIndex = 0,
): IndexedTask => ({
  text,
  done,
  partial,
  state: done ? 'done' : partial ? 'doing' : 'open',
  keyword: null,
  lineIndex,
  kind: 'checkbox' as const,
  priority: null,
  scheduled: null,
  deadline: null,
  parked: false,
        closed: null,
  parentLineIndex: null,
});

/** A step of the task on the given line. */
const step = (text: string, parentLineIndex: number, done = false, lineIndex = 1) => ({
  ...task(text, done, false, lineIndex),
  parentLineIndex,
});

describe('buildTaskList', () => {
  it('splits tasks into open and done', () => {
    const list = buildTaskList([
      { entryId: 'a', day: '2026-09-07', tasks: [task('buy milk'), task('ship it', true)] },
    ]);

    expect(list.open.map((entry) => entry.task.text)).toEqual(['buy milk']);
    expect(list.done.map((entry) => entry.task.text)).toEqual(['ship it']);
    expect(list.total).toBe(2);
  });

  it('counts a partial box as open', () => {
    const list = buildTaskList([
      { entryId: 'a', day: '2026-09-07', tasks: [task('in progress', false, true)] },
    ]);

    // `[-]` means started; it must not disappear into the finished list.
    expect(list.open).toHaveLength(1);
    expect(list.done).toHaveLength(0);
  });

  it('keeps the order it was given', () => {
    const list = buildTaskList([
      { entryId: 'newer', day: '2026-09-08', tasks: [task('second')] },
      { entryId: 'older', day: '2026-09-07', tasks: [task('first')] },
    ]);

    expect(list.open.map((entry) => entry.task.text)).toEqual(['second', 'first']);
  });

  it('carries the source entry and day with each task', () => {
    const list = buildTaskList([
      { entryId: 'a', day: '2026-09-07', tasks: [task('buy milk', false, false, 3)] },
    ]);

    // The caller needs both to write the toggle back to the right line.
    expect(list.open[0]).toEqual({
      entryId: 'a',
      day: '2026-09-07',
      task: {
        text: 'buy milk',
        done: false,
        partial: false,
        state: 'open',
        keyword: null,
        lineIndex: 3,
        kind: 'checkbox',
        priority: null,
        scheduled: null,
        deadline: null,
        parked: false,
        closed: null,
        parentLineIndex: null,
      },
      steps: [],
    });
  });

  describe('steps', () => {
    it('keeps a step with its task instead of listing it twice', () => {
      const list = buildTaskList([
        {
          entryId: 'a',
          day: '2026-09-07',
          tasks: [task('write the report'), step('collect the numbers', 0, false, 1)],
        },
      ]);

      expect(list.open).toHaveLength(1);
      expect(list.open[0]?.task.text).toBe('write the report');
      expect(list.open[0]?.steps.map((entry) => entry.text)).toEqual(['collect the numbers']);
      // The count is tasks, not tasks plus their parts.
      expect(list.total).toBe(1);
    });

    it('keeps the steps of a finished task with it', () => {
      const list = buildTaskList([
        {
          entryId: 'a',
          day: '2026-09-07',
          tasks: [step('one', 0, true, 1), task('done already', true)],
        },
      ]);

      expect(list.done).toHaveLength(1);
      expect(list.done[0]?.steps).toHaveLength(1);
    });

    it('does not lose a step whose task is not there', () => {
      // A file can be edited by hand between two reads; an orphan is shown as
      // the task it looks like rather than disappearing.
      const orphan = { ...step('left behind', 99, false, 3), parentLineIndex: null };
      const list = buildTaskList([{ entryId: 'a', day: '2026-09-07', tasks: [orphan] }]);

      expect(list.open.map((entry) => entry.task.text)).toEqual(['left behind']);
    });
  });

  it('ignores blocks without tasks', () => {
    const sources: readonly TaskSource[] = [{ entryId: 'a', day: '2026-09-07', tasks: [] }];
    const list = buildTaskList(sources);

    expect(list.total).toBe(0);
    expect(list.open).toEqual([]);
  });

  it('handles an empty journal', () => {
    expect(buildTaskList([])).toEqual({ open: [], done: [], total: 0 });
  });
});
