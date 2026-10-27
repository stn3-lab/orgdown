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

    // One word for one act: 变成待办 / 加进今天 / 整理成文稿 all live here rather
    // than being three verbs in three corners of the interface.
    await user.click(screen.getByRole('button', { name: /变成待办/ }));
    expect(onPromote).toHaveBeenCalledWith('task');

    await user.click(screen.getByRole('button', { name: /加进今天/ }));
    expect(onPromote).toHaveBeenCalledWith('today');

    await user.click(screen.getByRole('button', { name: /整理成文稿/ }));
    expect(onPromote).toHaveBeenCalledWith('note');
  });

  it('says that the record is not consumed', () => {
    renderDialog();

    // The reason promotion is safe to try while thinking (`F-CI-001` US4).
    expect(screen.getByText(/提升不改动你写下的字/)).toBeInTheDocument();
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
      if (button.textContent?.includes('变成待办')) {
        expect(button).toBeDisabled();
      }
    }
  });
});
