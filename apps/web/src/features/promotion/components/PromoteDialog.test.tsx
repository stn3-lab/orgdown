import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PromoteDialog from './PromoteDialog';

const renderDialog = (props: Partial<React.ComponentProps<typeof PromoteDialog>> = {}) => {
  const onPromote = vi.fn();
  render(
    <PromoteDialog
      open
      title="Buy oat milk"
      fromSelection={false}
      onClose={vi.fn()}
      onPromote={onPromote}
      {...props}
    />,
  );
  return onPromote;
};

describe('PromoteDialog', () => {
  it('offers the three places a record can go, under one name', async () => {
    const user = userEvent.setup();
    const onPromote = renderDialog();

    // One word for one act: the destination names the result, and the dialog
    // does not need a second line explaining it.
    await user.click(screen.getByRole('button', { name: '加一条待办' }));
    expect(onPromote).toHaveBeenCalledWith('task');

    await user.click(screen.getByRole('button', { name: '加进今天' }));
    expect(onPromote).toHaveBeenCalledWith('today');

    await user.click(screen.getByRole('button', { name: '另存为文稿' }));
    expect(onPromote).toHaveBeenCalledWith('note');
  });

  it('says which text it is about', () => {
    renderDialog({ fromSelection: true });

    expect(screen.getByText('用选中的这段')).toBeInTheDocument();
    expect(screen.getByText('Buy oat milk')).toBeInTheDocument();
  });

  it('offers nothing when there is nothing to promote', () => {
    renderDialog({ title: '' });

    expect(screen.getByText('（这条记录是空的）')).toBeInTheDocument();
    for (const button of screen.getAllByRole('button')) {
      if (button.textContent?.includes('加一条待办')) {
        expect(button).toBeDisabled();
      }
    }
  });
});
