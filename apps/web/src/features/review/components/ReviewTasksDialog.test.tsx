import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReviewTasksDialog from './ReviewTasksDialog';

const candidates = ['把排期写进模板', '间隔重复的安排还没试一周'];

describe('ReviewTasksDialog', () => {
  it('offers every line, chosen, and writes what is left chosen', async () => {
    const onCreate = vi.fn();
    const user = userEvent.setup();
    render(
      <ReviewTasksDialog
        open
        candidates={candidates}
        onClose={vi.fn()}
        onCreate={onCreate}
      />,
    );

    // The agent's wording is a suggestion, so everything starts chosen and
    // editable — the user opened this because they want tasks.
    await user.click(screen.getByLabelText('把它变成待办：间隔重复的安排还没试一周'));
    await user.click(screen.getByRole('button', { name: /写进今天的记录/u }));

    expect(onCreate).toHaveBeenCalledWith(['把排期写进模板']);
  });

  it('lets the user finish the sentence before it becomes a task', async () => {
    const onCreate = vi.fn();
    const user = userEvent.setup();
    render(
      <ReviewTasksDialog open candidates={[candidates[0] as string]} onClose={vi.fn()} onCreate={onCreate} />,
    );

    const field = screen.getByLabelText('待办内容：1');
    await user.clear(field);
    await user.type(field, '把排期写进模板，周五前');
    await user.click(screen.getByRole('button', { name: /写进今天的记录/u }));

    expect(onCreate).toHaveBeenCalledWith(['把排期写进模板，周五前']);
  });

  it('writes nothing when nothing is chosen', async () => {
    const onCreate = vi.fn();
    const user = userEvent.setup();
    render(
      <ReviewTasksDialog open candidates={candidates} onClose={vi.fn()} onCreate={onCreate} />,
    );

    for (const line of candidates) {
      await user.click(screen.getByLabelText(`把它变成待办：${line}`));
    }

    expect(screen.getByRole('button', { name: '写进今天的记录' })).toBeDisabled();
    expect(onCreate).not.toHaveBeenCalled();
  });
});
