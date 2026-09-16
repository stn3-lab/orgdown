import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MergeTagDialog from './MergeTagDialog';

const CANDIDATES = [
  { name: '方法', count: 4 },
  { name: '读书/技术', count: 2 },
];

describe('MergeTagDialog', () => {
  it('offers the other tags, with how much is behind each', async () => {
    render(
      <MergeTagDialog from="读书" candidates={CANDIDATES} onClose={vi.fn()} onMerge={vi.fn()} />,
    );

    const dialog = screen.getByRole('dialog');
    // Matching the rename dialog's warning: merging is a rename with a target.
    expect(dialog).toHaveTextContent('#读书');
    expect(screen.getByRole('button', { name: /#方法/ })).toHaveTextContent('4 处');
  });

  it('hands back the tag that was chosen', async () => {
    const user = userEvent.setup();
    const onMerge = vi.fn();
    render(
      <MergeTagDialog from="读书" candidates={CANDIDATES} onClose={vi.fn()} onMerge={onMerge} />,
    );

    await user.type(screen.getByLabelText('搜索标签'), '技术');
    await user.click(screen.getByRole('button', { name: /#读书\/技术/ }));

    expect(onMerge).toHaveBeenCalledWith('读书', '读书/技术');
  });

  it('finds a tag when the keyboard put a space in it', async () => {
    /*
     * `ADR-0179`: an input method writes 「读书 / 技术」 for 「读书/技术」, and the
     * picker answered «no such tag» — on a dialog whose only job is picking one.
     */
    const user = userEvent.setup();
    render(
      <MergeTagDialog from="读书" candidates={CANDIDATES} onClose={vi.fn()} onMerge={vi.fn()} />,
    );

    await user.type(screen.getByLabelText('搜索标签'), '读书 / 技术');

    expect(screen.getByRole('button', { name: /#读书\/技术/ })).toBeInTheDocument();
  });

  it('says so when there is nothing to merge into', () => {
    render(<MergeTagDialog from="读书" candidates={[]} onClose={vi.fn()} onMerge={vi.fn()} />);

    expect(screen.getByText(/没有别的标签/)).toBeInTheDocument();
  });

  it('renders nothing when no tag is being merged', () => {
    render(
      <MergeTagDialog from={null} candidates={CANDIDATES} onClose={vi.fn()} onMerge={vi.fn()} />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
