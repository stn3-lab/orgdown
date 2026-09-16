import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TaskDateDialog from './TaskDateDialog';

/** A Wednesday, so "tomorrow" and "next Monday" are different days. */
const TODAY = '2026-09-16';

const renderDialog = (
  props: Partial<React.ComponentProps<typeof TaskDateDialog>> = {},
) => {
  const onChange = vi.fn();
  render(
    <TaskDateDialog
      open
      taskText="write the report"
      dates={{ scheduled: null, deadline: null }}
      ownership="own"
      today={TODAY}
      onClose={vi.fn()}
      onChange={onChange}
      {...props}
    />,
  );
  return onChange;
};

describe('TaskDateDialog', () => {
  it('sets the plan and the deadline separately', async () => {
    const user = userEvent.setup();
    const onChange = renderDialog();

    await user.click(screen.getByRole('button', { name: '计划：今天' }));
    expect(onChange).toHaveBeenCalledWith('scheduled', '2026-09-16');

    await user.click(screen.getByRole('button', { name: '截止：明天' }));
    expect(onChange).toHaveBeenCalledWith('deadline', '2026-09-17');

    // "Next Monday" is the Monday of the coming week, not today's.
    await user.click(screen.getByRole('button', { name: '计划：下周一' }));
    expect(onChange).toHaveBeenCalledWith('scheduled', '2026-09-21');
  });

  it('clears a date that is set, and offers nothing to clear when it is not', async () => {
    const user = userEvent.setup();
    const onChange = renderDialog({
      dates: { scheduled: '2026-09-16', deadline: null },
    });

    await user.click(screen.getByRole('button', { name: '清除计划' }));
    expect(onChange).toHaveBeenCalledWith('scheduled', null);

    // One date is set, so one clear control exists — for that date.
    expect(screen.queryByRole('button', { name: '清除截止' })).not.toBeInTheDocument();
  });

  it('writes a day typed into the picker', async () => {
    const user = userEvent.setup();
    const onChange = renderDialog();

    await user.type(screen.getByLabelText('截止', { selector: 'input' }), '2026-10-02');

    expect(onChange).toHaveBeenCalledWith('deadline', '2026-10-02');
  });

  it('says whose date a checkbox is about to change', () => {
    /*
     * A checkbox has no planning line of its own: it shows the block's dates.
     * Changing one from that row changes what every sibling inherits, and the
     * dialog says so before anything is written (`ADR-0029`).
     */
    renderDialog({
      dates: { scheduled: null, deadline: '2026-09-20' },
      ownership: 'block',
    });

    expect(screen.getByText(/日期写在它所在的那一块/)).toBeInTheDocument();
  });

  it('does not warn about a headline, which owns its own dates', () => {
    renderDialog({ ownership: 'own' });

    expect(screen.queryByText(/日期写在它所在的那一块/)).not.toBeInTheDocument();
  });
});
