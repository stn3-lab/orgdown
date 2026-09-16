import { describe, expect, it } from 'vitest';
import type { TaskState } from '@orgdown/orgdown-core';
import type { WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import { BOARD_COLUMN_LIMIT, boardColumns, boardItemsFor, taskSourceHref } from './board';

const TODAY = '2026-09-14';

/**
 * Builds a task.
 * @param text - Task text.
 * @param options - State, dates and where it lives.
 * @returns The task as the page holds it.
 */
const task = (
  text: string,
  options: {
    readonly state?: TaskState;
    readonly deadline?: string;
    readonly priority?: 'A' | 'B' | null;
    readonly kind?: 'journal' | 'note';
    readonly id?: string;
    readonly label?: string;
    readonly day?: string;
    readonly lineIndex?: number;
  } = {},
): WorkspaceTask => {
  const state = options.state ?? 'open';

  return {
    kind: options.kind ?? 'journal',
    id: options.id ?? 'entry',
    label: options.label ?? 'First line',
    day: options.day ?? '2026-09-07',
    steps: [],
    task: {
      text,
      done: state === 'done',
      partial: state === 'doing',
      state,
      keyword: state === 'done' ? 'DONE' : state === 'doing' ? 'DOING' : 'TODO',
      lineIndex: options.lineIndex ?? 0,
      kind: 'headline',
      priority: options.priority ?? null,
      scheduled: null,
      parked: false,
      deadline: options.deadline === undefined ? null : { day: options.deadline, repeater: null },
      parentLineIndex: null,
        closed: null,
    },
  };
};

describe('boardColumns', () => {
  it('always has the three columns, even when they are empty', () => {
    // The empty column is where the work goes next: that is what a board has
    // that a list does not, so it cannot disappear when it is empty.
    const columns = boardColumns([]);

    expect(columns.map((column) => [column.state, column.title])).toEqual([
      ['open', '待办'],
      ['doing', '进行中'],
      ['done', '已完成'],
    ]);
    expect(columns.every((column) => column.items.length === 0)).toBe(true);
  });

  it('puts each task in the column its state names', () => {
    const columns = boardColumns([
      task('待办的一件'),
      task('进行中的一件', { state: 'doing' }),
      task('做完的一件', { state: 'done' }),
    ]);

    expect(columns.map((column) => column.items.map((item) => item.task.text))).toEqual([
      ['待办的一件'],
      ['进行中的一件'],
      ['做完的一件'],
    ]);
  });

  it('orders a column by when it is due, undated last', () => {
    const columns = boardColumns([
      task('没有日期'),
      task('后天', { deadline: '2026-09-16' }),
      task('明天', { deadline: '2026-09-15' }),
    ]);

    expect(columns[0]?.items.map((item) => item.task.text)).toEqual([
      '明天',
      '后天',
      '没有日期',
    ]);
  });

  it('shows the first cards and counts the rest', () => {
    const many = Array.from({ length: BOARD_COLUMN_LIMIT + 7 }, (_unused, index) =>
      task(`第 ${index} 件`),
    );
    const [open] = boardColumns(many);

    expect(open?.items).toHaveLength(BOARD_COLUMN_LIMIT);
    expect(open?.hidden).toBe(7);
  });
});

describe('boardItemsFor', () => {
  const tasks = {
    open: [
      task('今天到期', { deadline: TODAY, lineIndex: 0 }),
      task('以后再说', { deadline: '2026-12-01', lineIndex: 1 }),
      task('重要的事', { priority: 'A', lineIndex: 2 }),
      task('普通的事', { lineIndex: 3 }),
    ],
    done: [task('今天做完的', { state: 'done', deadline: TODAY, lineIndex: 4 })],
  };
  const options = { today: TODAY, myDayKeys: [] as readonly string[] };

  it('shows everything in 全部, finished work included', () => {
    expect(boardItemsFor('all', tasks, options)).toHaveLength(5);
  });

  it('shows only dated work in 计划', () => {
    expect(boardItemsFor('planned', tasks, options).map((item) => item.task.text)).toEqual([
      '今天到期',
      '以后再说',
      '今天做完的',
    ]);
  });

  it('shows only what was marked important in 重要', () => {
    expect(boardItemsFor('important', tasks, options).map((item) => item.task.text)).toEqual([
      '重要的事',
    ]);
  });

  it('shows what the day holds in 我的一天', () => {
    /*
     * The same rule as the list: what the user chose, plus what the day
     * suggests. A finished task is not a suggestion — the point of the
     * suggestion is that it is still to do.
     */
    expect(boardItemsFor('my-day', tasks, options).map((item) => item.task.text)).toEqual([
      '今天到期',
    ]);
    // A task the user put on the day is there whatever its date says.
    expect(
      boardItemsFor('my-day', tasks, { ...options, myDayKeys: ['journal:entry:3'] }).map(
        (item) => item.task.text,
      ),
    ).toEqual(['今天到期', '普通的事']);
  });

  it('keeps a chosen task on the day even after it is finished', () => {
    expect(
      boardItemsFor('my-day', tasks, { ...options, myDayKeys: ['journal:entry:4'] }).map(
        (item) => item.task.text,
      ),
    ).toEqual(['今天到期', '今天做完的']);
  });
});

describe('taskSourceHref', () => {
  it('points a journal card back at its entry and a note card at its note', () => {
    expect(taskSourceHref(task('a', { kind: 'journal', id: 'abc' }))).toBe('/timeline?entry=abc');
    expect(taskSourceHref(task('a', { kind: 'note', id: 'chores' }))).toBe('/notes/chores');
  });
});
