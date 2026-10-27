import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TagGroupProposal } from '../model/tag-groups';
import TagGroupsSection from './TagGroupsSection';

const PROPOSAL: TagGroupProposal = {
  name: '读书',
  tags: ['技术', '方法'],
  why: '都在讲同一类东西',
};

const renderSection = (props: Partial<Parameters<typeof TagGroupsSection>[0]> = {}) => {
  const onAsk = vi.fn();
  const onApply = vi.fn();
  render(
    <TagGroupsSection
      proposals={null}
      isAsking={false}
      canAsk
      agent={null}
      error={null}
      onAsk={onAsk}
      onApply={onApply}
      {...props}
    />,
  );
  return { onAsk, onApply };
};

describe('the tag hierarchy section', () => {
  it('offers the question without answering it', async () => {
    const user = userEvent.setup();
    const { onAsk } = renderSection();

    // Nothing is proposed until somebody asks, and the section says so.
    expect(screen.getByText(/什么都没有写入/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /提一提层级/ }));

    expect(onAsk).toHaveBeenCalled();
  });

  it('stays out of the way when there is nothing to group', () => {
    renderSection({ canAsk: false });

    expect(screen.queryByRole('button', { name: /提一提层级/ })).not.toBeInTheDocument();
  });

  it('shows a group as a continuous row, and writes nothing until it is accepted', async () => {
    const user = userEvent.setup();
    const { onApply } = renderSection({ proposals: [PROPOSAL], agent: 'codex' });

    const name = screen.getByText('#读书');
    const row = name.closest('li');
    expect(row).toHaveClass('border-b', 'border-border-subtle');
    expect(row).not.toHaveClass('shadow-card');
    expect(row).not.toHaveClass('bg-quiet-surface');
    expect(screen.getByText(/＃?技术、＃?方法|#技术、#方法/)).toBeInTheDocument();
    expect(screen.getByText('都在讲同一类东西')).toBeInTheDocument();
    expect(screen.getByText('由 codex 提的。')).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '就这样' }));

    expect(onApply).toHaveBeenCalledWith(PROPOSAL);
  });

  it('says when the answer named nothing', () => {
    renderSection({ proposals: [] });

    expect(screen.getByText(/没看出哪几个是一类/)).toBeInTheDocument();
  });

  it('says why the ask failed', () => {
    renderSection({ error: '桥没有在跑。' });

    expect(screen.getByText('桥没有在跑。')).toBeInTheDocument();
  });
});
