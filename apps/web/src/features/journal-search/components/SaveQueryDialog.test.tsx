import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SaveQueryDialog from './SaveQueryDialog';

describe('naming a view', () => {
  it('keeps the name, the order and the section size of the view it replaces', () => {
    render(
      <SaveQueryDialog
        open
        query="in:journal"
        existing={{ name: '还没处理', query: 'in:journal', sort: 'oldest', group: 'month' }}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Re-opening the dialog is how a view is edited, so it opens with what the
    // view already says (`ADR-0117`).
    expect(screen.getByLabelText('视图名称')).toHaveValue('还没处理');
    expect(screen.getByRole('button', { name: '较早在前' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '按月' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '替换视图' })).toBeInTheDocument();
  });

  it('hands back what was chosen', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <SaveQueryDialog open query="in:journal" existing={null} onSave={onSave} onClose={vi.fn()} />,
    );

    await user.type(screen.getByLabelText('视图名称'), '还没处理');
    await user.click(screen.getByRole('button', { name: '按标题' }));
    await user.click(screen.getByRole('button', { name: '按月' }));
    await user.click(screen.getByRole('button', { name: '保存视图' }));

    expect(onSave).toHaveBeenCalledWith('还没处理', 'title', 'month');
  });

  it('saves the default order when nobody chose one', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <SaveQueryDialog open query="in:journal" existing={null} onSave={onSave} onClose={vi.fn()} />,
    );

    await user.type(screen.getByLabelText('视图名称'), '全部记录');
    await user.click(screen.getByRole('button', { name: '保存视图' }));

    // The order the files came in, and the day as the section: what a search
    // that is not a view means, so a view saved without thinking behaves the same
    // way it did before this field existed.
    expect(onSave).toHaveBeenCalledWith('全部记录', 'document', 'day');
  });
});
