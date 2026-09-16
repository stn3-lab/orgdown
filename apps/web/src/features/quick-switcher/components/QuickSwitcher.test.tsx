import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { QuickTarget } from '../model/quick-switcher';
import QuickSwitcher from './QuickSwitcher';

const NOTES: readonly QuickTarget[] = [
  { slug: '间隔重复', title: '间隔重复', modified: 3_000 },
  { slug: '周回顾', title: '周回顾', modified: 2_000 },
  { slug: '开始之前', title: '开始之前', modified: 1_000 },
];

const renderSwitcher = (props: Partial<Parameters<typeof QuickSwitcher>[0]> = {}) => {
  const onOpen = vi.fn();
  const onClose = vi.fn();
  render(
    <QuickSwitcher
      open
      targets={NOTES}
      loading={false}
      onOpen={onOpen}
      onClose={onClose}
      {...props}
    />,
  );
  return { onOpen, onClose };
};

describe('the quick switcher', () => {
  it('offers the notes it was given', () => {
    renderSwitcher();

    const rows = screen.getByLabelText('笔记列表');
    expect(rows).toHaveTextContent('间隔重复');
    expect(rows).toHaveTextContent('开始之前');
  });

  it('says which notes are pinned and which were just closed', () => {
    renderSwitcher({
      targets: [
        { slug: '甲', title: '甲', modified: 1_000, pinned: true },
        { slug: '乙', title: '乙', modified: 2_000, recentlyClosed: true },
        { slug: '丙', title: '丙', modified: 3_000 },
      ],
    });

    /*
     * Two marks on the rows themselves (`US-OE-005.8`, `AC-OE-005.5`): a row is
     * where the reader is about to click, so why it is here belongs on the row.
     */
    const marks = (title: string): number =>
      screen.getByRole('button', { name: title }).querySelectorAll('svg').length;
    expect(marks('甲')).toBe(1);
    expect(marks('乙')).toBe(1);
    expect(marks('丙')).toBe(0);
  });

  it('narrows the list as the user types', async () => {
    const user = userEvent.setup();
    renderSwitcher();

    await user.type(screen.getByLabelText('跳转到笔记'), '周');

    const rows = screen.getByLabelText('笔记列表');
    expect(rows).toHaveTextContent('周回顾');
    expect(rows).not.toHaveTextContent('间隔重复');
  });

  it('opens the note that is chosen with the keyboard', async () => {
    const user = userEvent.setup();
    const { onOpen, onClose } = renderSwitcher();

    const field = screen.getByLabelText('跳转到笔记');
    await user.type(field, '周');
    await user.keyboard('{Enter}');

    // Choosing closes the switcher and opens the note: one act (`F-OE-005`).
    expect(onOpen).toHaveBeenCalledWith(NOTES[1]);
    expect(onClose).toHaveBeenCalled();
  });

  it('walks the rows with the arrow keys', async () => {
    const user = userEvent.setup();
    const { onOpen } = renderSwitcher();

    await user.click(screen.getByLabelText('跳转到笔记'));
    await user.keyboard('{ArrowDown}{Enter}');

    expect(onOpen).toHaveBeenCalledWith(NOTES[1]);
  });

  it('opens the note that is clicked', async () => {
    const user = userEvent.setup();
    const { onOpen } = renderSwitcher();

    await user.click(screen.getByRole('button', { name: '开始之前' }));

    expect(onOpen).toHaveBeenCalledWith(NOTES[2]);
  });

  it('says there is nothing rather than showing an empty box', async () => {
    const user = userEvent.setup();
    renderSwitcher();

    await user.type(screen.getByLabelText('跳转到笔记'), '游泳');

    expect(screen.getByText('没有匹配的笔记。')).toBeInTheDocument();
  });

  it('says it is still reading when the notes have not arrived', () => {
    renderSwitcher({ targets: [], loading: true });

    expect(screen.getByText('正在读取笔记…')).toBeInTheDocument();
  });
});
