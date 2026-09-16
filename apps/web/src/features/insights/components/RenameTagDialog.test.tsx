import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RenameTagDialog from './RenameTagDialog';

describe('RenameTagDialog', () => {
  it('says what renaming a tag actually does', async () => {
    render(<RenameTagDialog tag="读书" onClose={vi.fn()} onRename={vi.fn()} />);

    // The dialog is a warning as much as a form: a tag is a word in the files.
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('所有');
    expect(dialog).toHaveTextContent('#读书');
  });

  it('hands back the new name, and refuses an unchanged one', async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    render(<RenameTagDialog tag="读书" onClose={vi.fn()} onRename={onRename} />);

    // Renaming a tag to itself is not an action.
    expect(screen.getByRole('button', { name: '改写' })).toBeDisabled();

    const input = screen.getByLabelText('新的标签名');
    await user.clear(input);
    await user.type(input, '阅读/技术');
    await user.click(screen.getByRole('button', { name: '改写' }));

    expect(onRename).toHaveBeenCalledWith('读书', '阅读/技术');
  });

  it('renders nothing when no tag is being renamed', () => {
    render(<RenameTagDialog tag={null} onClose={vi.fn()} onRename={vi.fn()} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
