import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { TaskState } from '@orgdown/orgdown-core';
import type { WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import { boardColumns } from '../model/board';
import TaskBoard from './TaskBoard';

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
    readonly keyword?: string | null;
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
      keyword: options.keyword === undefined ? null : options.keyword,
      lineIndex: options.lineIndex ?? 0,
      kind: 'checkbox',
      priority: options.priority ?? null,
      scheduled: null,
      parked: false,
      deadline: options.deadline === undefined ? null : { day: options.deadline, repeater: null },
      parentLineIndex: null,
        closed: null,
    },
  };
};

/** The data transfer a drag carries; jsdom has no `DataTransfer`. */
const dataTransfer = () => ({
  setData: vi.fn(),
  effectAllowed: '',
  dropEffect: '',
});

/**
 * Time records for a card: nothing recorded, nothing running.
 *
 * @returns The clock shape a board expects.
 */
const noClock = {
  minutesFor: () => 0,
  subtreeFor: () => null,
  isTiming: () => false,
  isBusy: false,
  toggle: () => undefined,
};

const renderBoard = (items: readonly WorkspaceTask[], onMove = vi.fn()) => {
  render(
    <MemoryRouter>
      <TaskBoard
        columns={boardColumns(items)}
        today={TODAY}
        warningDays={14}
        onMove={onMove}
        clock={noClock}
      />
    </MemoryRouter>,
  );

  return onMove;
};

describe('TaskBoard', () => {
  it('draws a column per state, with what it holds in the file', () => {
    renderBoard([task('oat milk'), task('ship it', { state: 'done' })]);

    expect(screen.getByRole('region', { name: /待办/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /进行中/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /已完成/ })).toBeInTheDocument();

    // The middle column can be empty and still be there: it is where work goes.
    const doing = screen.getByRole('region', { name: /进行中/ });
    expect(within(doing).getByText('把事项拖到这里')).toBeInTheDocument();
  });

  it('moves a card to the column it is dropped on', () => {
    const items = [task('oat milk')];
    const onMove = renderBoard(items);

    const card = screen.getByText('oat milk').closest('li');
    expect(card).not.toBeNull();

    const data = dataTransfer();
    fireEvent.dragStart(card as HTMLElement, { dataTransfer: data });
    fireEvent.dragOver(screen.getByRole('region', { name: /进行中/ }), { dataTransfer: data });
    fireEvent.drop(screen.getByRole('region', { name: /进行中/ }), { dataTransfer: data });

    expect(onMove).toHaveBeenCalledWith(items[0], 'doing');
  });

  it('does nothing when a card is dropped with no drag behind it', () => {
    const onMove = renderBoard([task('oat milk')]);

    fireEvent.drop(screen.getByRole('region', { name: /已完成/ }), { dataTransfer: dataTransfer() });

    expect(onMove).not.toHaveBeenCalled();
  });

  it('moves a card from the keyboard, through the menu', async () => {
    // Dragging is the mouse's way; a state has to be reachable without one.
    const user = userEvent.setup();
    const items = [task('oat milk')];
    const onMove = renderBoard(items);

    await user.click(screen.getByRole('button', { name: '移动：oat milk' }));
    await user.click(screen.getByRole('menuitem', { name: '已完成' }));

    expect(onMove).toHaveBeenCalledWith(items[0], 'done');
  });

  it('shows what a card is: priority, date, repeat and where it was written', () => {
    renderBoard([
      task('写周报', {
        priority: 'A',
        deadline: '2026-09-20',
        kind: 'note',
        id: 'chores',
        label: 'Chores',
      }),
    ]);

    const card = screen.getByText('写周报').closest('li');
    const scope = within(card as HTMLElement);

    expect(scope.getByText('#A')).toBeInTheDocument();
    expect(scope.getByRole('link', { name: 'Chores' })).toHaveAttribute('href', '/notes/chores');
  });

  it('draws an internal link as its label without losing the raw title for actions', () => {
    /*
     * The task text is Org source, but a board card is a reading surface. The
     * raw line still identifies the task to its writers and menus; only what a
     * reader sees is flattened.
     */
    renderBoard([task('写回 [[orgdown://note/spaced][间隔重复]] 的结论')]);

    expect(screen.getByText('写回 间隔重复 的结论')).toBeInTheDocument();
    expect(screen.queryByText(/\[\[orgdown:/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '移动：写回 间隔重复 的结论' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '开始计时：写回 间隔重复 的结论' }),
    ).toBeInTheDocument();
  });

  it('says how many cards a column is not showing', () => {
    const many = Array.from({ length: 53 }, (_unused, index) =>
      task(`第 ${index} 件`, { lineIndex: index }),
    );
    renderBoard(many);

    expect(screen.getByText('还有 3 项未显示')).toBeInTheDocument();
  });
});
