import { describe, expect, it } from 'vitest';
import type { TaskState } from '@orgdown/orgdown-core';
import type { WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import {
  countsFor,
  DEFAULT_TASK_VIEW,
  groupByDue,
  groupBySource,
  isImportant,
  isPlanned,
  itemKey,
  parseTaskListView,
  sectionsFor,
  sortByDue,
  taskViewHref,
} from './task-lists';

const TODAY = '2026-09-14';

/**
 * Builds a task.
 * @param text - Task text.
 * @param options - Deadline, priority and where it lives.
 * @returns The task.
 */
const task = (
  text: string,
  options: {
    readonly deadline?: string;
    readonly priority?: 'A' | 'B' | null;
    readonly kind?: 'journal' | 'note';
    readonly id?: string;
    readonly label?: string;
    readonly day?: string;
    readonly lineIndex?: number;
    readonly state?: TaskState;
    /** The document declared this state as one that is not a next action. */
    readonly parked?: boolean;
    /** `SCHEDULED:`, which says when rather than by when. */
    readonly scheduled?: string;
  } = {},
): WorkspaceTask => {
  const state: TaskState = options.state ?? 'open';

  return {
    kind: options.kind ?? 'note',
    id: options.id ?? 'plan',
    label: options.label ?? 'Plan',
    day: options.day ?? '',
    steps: [],
    task: {
      text,
      done: state === 'done',
      partial: state === 'doing',
      state,
      keyword:
        options.parked === true
          ? 'WAITING'
          : state === 'done'
            ? 'DONE'
            : state === 'doing'
              ? 'DOING'
              : 'TODO',
      lineIndex: options.lineIndex ?? 0,
      kind: 'headline',
      priority: options.priority ?? null,
      scheduled: options.scheduled === undefined ? null : { day: options.scheduled, repeater: null },
      parked: options.parked ?? false,
      deadline: options.deadline === undefined ? null : { day: options.deadline, repeater: null },
      parentLineIndex: null,
        closed: null,
    },
  };
};

describe('what counts as planned and important', () => {
  it('is planned when it carries any date', () => {
    expect(isPlanned(task('a', { deadline: '2026-09-20' }))).toBe(true);
    expect(isPlanned(task('a'))).toBe(false);
  });

  it('is important at priority A, following To Do\'s one star', () => {
    expect(isImportant(task('a', { priority: 'A' }))).toBe(true);
    expect(isImportant(task('a', { priority: 'B' }))).toBe(false);
    expect(isImportant(task('a'))).toBe(false);
  });
});

describe('sortByDue', () => {
  it('puts what is late first and what has no date last', () => {
    const sorted = sortByDue([
      task('none'),
      task('later', { deadline: '2026-12-01' }),
      task('late', { deadline: '2026-09-01' }),
    ]);

    expect(sorted.map((item) => item.task.text)).toEqual(['late', 'later', 'none']);
  });

  it('leaves the input alone', () => {
    const items = [task('b', { deadline: '2026-12-01' }), task('a', { deadline: '2026-09-01' })];

    sortByDue(items);

    expect(items.map((item) => item.task.text)).toEqual(['b', 'a']);
  });
});

describe('groupBySource', () => {
  it('groups journal tasks by day and note tasks by their note', () => {
    const sections = groupBySource([
      task('one', { kind: 'journal', id: 'e1', day: '2026-09-14' }),
      task('two', { kind: 'journal', id: 'e2', day: '2026-09-14' }),
      task('three', { kind: 'note', label: 'Reading notes' }),
    ]);

    expect(sections.map((section) => section.title)).toEqual(['2026-09-14', 'Reading notes']);
    // The page formats a day and shows a note title as written.
    expect(sections.map((section) => section.format)).toEqual(['day', 'text']);
    expect(sections[0]?.items).toHaveLength(2);
  });
});

describe('groupByDue', () => {
  it('shows only the buckets that have something, in reading order', () => {
    const sections = groupByDue(
      [
        task('late', { deadline: '2026-09-01' }),
        task('today', { deadline: '2026-09-14' }),
        task('someday'),
      ],
      TODAY,
    );

    expect(sections.map((section) => section.title)).toEqual(['逾期', '今天', '没有日期']);
    expect(sections[0]?.tone).toBe('overdue');
    expect(sections[1]?.tone).toBe('today');
  });
});

describe('sectionsFor', () => {
  const items = [
    task('late', { deadline: '2026-09-01', id: 'a' }),
    task('today', { deadline: '2026-09-14', id: 'b', lineIndex: 2 }),
    task('important', { priority: 'A', id: 'c' }),
    task('someday', { id: 'd' }),
  ];

  it('splits My Day into what was chosen and what the day suggests', () => {
    const sections = sectionsFor('my-day', items, {
      today: TODAY,
      myDayKeys: [itemKey(items[3] as WorkspaceTask)],
    });

    expect(sections.map((section) => section.title)).toEqual(['今天的清单', '建议']);
    expect(sections[0]?.items.map((item) => item.task.text)).toEqual(['someday']);
    // Suggestions are what is late or due today, and not already chosen.
    expect(sections[1]?.items.map((item) => item.task.text)).toEqual(['late', 'today']);
  });

  it('shows only priority-A tasks in Important', () => {
    const sections = sectionsFor('important', items, { today: TODAY, myDayKeys: [] });

    expect(sections).toHaveLength(1);
    expect(sections[0]?.items.map((item) => item.task.text)).toEqual(['important']);
  });

  it('groups everything by source in Tasks', () => {
    const sections = sectionsFor('all', items, { today: TODAY, myDayKeys: [] });

    expect(sections).toHaveLength(1);
    expect(sections[0]?.items).toHaveLength(4);
  });

  it('keeps a task the document parked out of the plan, and holds it below', () => {
    /*
     * `WAITING` is the document saying "not a next action": it is not late, not
     * suggested for today, and not filed under a date — but it is kept, because
     * "waiting on Sam" is the answer to why the work is not moving
     * (`F-TPM-001`, the agenda's waiting corner).
     */
    const parked = task('reply from Sam', {
      parked: true,
      deadline: '2026-09-01',
      id: 'waiting',
      lineIndex: 9,
    });

    const planned = sectionsFor('planned', [...items, parked], {
      today: TODAY,
      myDayKeys: [],
    });

    expect(planned.map((section) => section.title)).toEqual([
      '逾期',
      '今天',
      '没有日期',
      '等待 / 搁置',
    ]);
    // Not in the overdue bucket, even though its deadline has passed: the
    // document parked it, and the row says so with the document's own word.
    expect(planned[0]?.items.map((item) => item.task.text)).toEqual(['late']);
    expect(planned.at(-1)?.items.map((item) => item.task.text)).toEqual(['reply from Sam']);

    // And it is never a suggestion for the day.
    const myDay = sectionsFor('my-day', [parked], { today: TODAY, myDayKeys: [] });
    expect(myDay).toEqual([]);
  });

  it('answers "what am I waiting on" as a list of its own', () => {
    /*
     * The third question a day asks (`ADR-0146`). The plan ends with the parked
     * corner, and this list is that corner by itself — one place to see what is
     * not moving, without reading past a week of dated work to find it.
     */
    const items = [
      task('late', { deadline: '2026-09-01' }),
      task('reply from Sam', { parked: true, deadline: '2026-10-01', lineIndex: 1 }),
      task('a sketch', { parked: true, lineIndex: 2 }),
    ];

    const waiting = sectionsFor('waiting', items, { today: TODAY, myDayKeys: [] });

    // No heading: the list *is* the waiting corner, and the page's own heading
    // already says those two words (`ADR-0146`).
    expect(waiting.map((section) => section.title)).toEqual(['']);
    // Ordered by date, undated last — the same order the plan's corner uses, so
    // meeting a waiting task in either place reads the same way.
    expect(waiting[0]?.items.map((item) => item.task.text)).toEqual(['reply from Sam', 'a sketch']);
    // Nothing dated is in it: this list is about what is not moving.
    expect(waiting[0]?.items.map((item) => item.task.text)).not.toContain('late');
    // And a list with nothing parked says nothing, rather than drawing an empty
    // section: the page has one sentence for that.
    expect(sectionsFor('waiting', [items[0] as WorkspaceTask], { today: TODAY, myDayKeys: [] })).toEqual(
      [],
    );
  });
});

describe('countsFor', () => {
  it('counts what each list would show', () => {
    const items = [
      task('late', { deadline: '2026-09-01' }),
      task('today', { deadline: '2026-09-14', lineIndex: 1 }),
      task('important', { priority: 'A', lineIndex: 2 }),
      task('someday', { lineIndex: 3 }),
    ];

    expect(countsFor(items, { today: TODAY, myDayKeys: [] })).toEqual({
      'my-day': 2,
      planned: 2,
      waiting: 0,
      important: 1,
      all: 4,
    });
  });

  it('does not count a chosen task twice', () => {
    const items = [task('today', { deadline: '2026-09-14' })];

    expect(
      countsFor(items, { today: TODAY, myDayKeys: [itemKey(items[0] as WorkspaceTask)] })['my-day'],
    ).toBe(1);
  });

  it('does not suggest a parked task, but still counts it as planned', () => {
    // Undated as well as parked: the plan list still holds it, in its own
    // section, so the rail's number has to agree with what the page shows.
    const items = [task('reply from Sam', { parked: true })];

    expect(countsFor(items, { today: TODAY, myDayKeys: [] })).toEqual({
      'my-day': 0,
      planned: 1,
      waiting: 1,
      important: 0,
      all: 1,
    });
  });
});

describe('list addresses', () => {
  it('reads a list out of a query string, and defaults rather than throwing', () => {
    expect(parseTaskListView('planned')).toBe('planned');
    expect(parseTaskListView('all')).toBe('all');

    /*
     * An address is something a user can type, and the rail is reachable from
     * anywhere, so anything unrecognised has to land somewhere sane.
     */
    expect(parseTaskListView(null)).toBe(DEFAULT_TASK_VIEW);
    expect(parseTaskListView('everythng')).toBe(DEFAULT_TASK_VIEW);
  });

  it('gives the default list the shortest address, and round-trips the rest', () => {
    expect(taskViewHref(DEFAULT_TASK_VIEW)).toBe('/tasks');

    for (const view of ['planned', 'important', 'all'] as const) {
      expect(parseTaskListView(new URLSearchParams(taskViewHref(view).split('?')[1]).get('list'))).toBe(
        view,
      );
    }
  });
});
