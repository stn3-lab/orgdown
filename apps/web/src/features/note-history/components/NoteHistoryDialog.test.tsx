import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NoteSnapshot } from '../hooks/use-note-snapshots';
import NoteHistoryDialog from './NoteHistoryDialog';

/*
 * A **local** moment: the dialog names a version by the clock the reader is
 * living by, so a fixture pinned to a UTC instant reads 09:15 only on machines
 * whose offset happens to be +8 — in Kiritimati the same number is 15:15.
 */
const at = new Date(2026, 8, 14, 9, 15, 0).getTime();

const renderDialog = (snapshots: readonly NoteSnapshot[], onCreate = vi.fn(async () => true)) => {
  const onRestore = vi.fn();
  render(
    <NoteHistoryDialog
      open
      snapshots={snapshots}
      current="现在的正文"
      onRestore={onRestore}
      onCreate={onCreate}
      onClose={vi.fn()}
    />,
  );
  return { onCreate, onRestore };
};

describe('the history dialog', () => {
  it('lists a named version by its name, and says why it was kept', () => {
    renderDialog([
      { at, body: '以前的正文', mark: { name: '初稿完成', description: '三节都写完了。' } },
    ]);

    const rows = screen.getByLabelText('版本');
    expect(rows).toHaveTextContent('初稿完成');
    expect(screen.getByText('三节都写完了。')).toBeInTheDocument();
  });

  it('names an automatic version by its time', () => {
    /*
     * The clock is frozen to the version's own moment so the label is the one
     * the formatter gives it, rather than whatever "yesterday" means today.
     */
    vi.useFakeTimers();
    vi.setSystemTime(new Date(at + 60 * 60 * 1000));
    try {
      renderDialog([{ at, body: '以前的正文', mark: null }]);

      // A version nobody named is found by when it was taken — the clock is the
      // only thing about it there is to say.
      expect(screen.getByLabelText('版本')).toHaveTextContent('今天 09:15');
      expect(screen.getByLabelText('版本')).not.toHaveTextContent('初稿');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a version under the name the author typed', async () => {
    const user = userEvent.setup();
    const { onCreate } = renderDialog([]);

    await user.type(screen.getByLabelText('版本名称'), '初稿完成');
    await user.type(screen.getByLabelText('版本说明'), '三节都写完了。');
    await user.click(screen.getByRole('button', { name: '保存为版本' }));

    expect(onCreate).toHaveBeenCalledWith({ name: '初稿完成', description: '三节都写完了。' });
    expect(await screen.findByRole('status')).toHaveTextContent('已保存版本：初稿完成');
  });

  it('will not keep a version with no name', async () => {
    const user = userEvent.setup();
    const { onCreate } = renderDialog([]);

    // An unnamed version is an automatic one: the button stays out of reach
    // until there is something to call it.
    expect(screen.getByRole('button', { name: '保存为版本' })).toBeDisabled();

    await user.type(screen.getByLabelText('版本名称'), '   ');
    expect(screen.getByRole('button', { name: '保存为版本' })).toBeDisabled();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('says so when the version could not be kept', async () => {
    const user = userEvent.setup();
    renderDialog([], vi.fn(async () => false));

    await user.type(screen.getByLabelText('版本名称'), '初稿完成');
    await user.click(screen.getByRole('button', { name: '保存为版本' }));

    expect(await screen.findByRole('status')).toHaveTextContent('没能保存这一版');
  });

  it('compares two kept versions, not only a version with the note as it is', async () => {
    /*
     * `F-OE-012`: a history view that can only answer "what changed since then"
     * cannot answer "what changed between these two moments" — which is how
     * somebody retraces a decision they made twice.
     */
    const user = userEvent.setup();
    renderDialog([
      { at, body: '第一版正文', mark: { name: '初稿', description: '' } },
      { at: at + 60_000, body: '第二版正文', mark: { name: '改稿', description: '' } },
    ]);

    // By default a version is compared with the note as it stands now.
    expect(screen.getByText('和「现在」比')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: '与这一版比较' })[1] as HTMLElement);

    expect(screen.getByText('和「改稿」比')).toBeInTheDocument();
    // The diff is between the two versions, so the first version's line is the
    // one being replaced.
    const panel = screen.getByText('和「改稿」比').parentElement;
    expect(panel).toHaveTextContent('第一版正文');
    expect(panel).toHaveTextContent('第二版正文');
    expect(panel).not.toHaveTextContent('现在的正文');
  });

  it('stops comparing when the other side is the version already selected', async () => {
    const user = userEvent.setup();
    renderDialog([{ at, body: '第一版正文', mark: { name: '初稿', description: '' } }]);

    // Comparing a version with itself is not a comparison.
    await user.click(screen.getByRole('button', { name: '与这一版比较' }));

    expect(screen.getByText('和「现在」比')).toBeInTheDocument();
  });
});
