import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  appendJournalEntry,
  createJournalEntry,
  readJournalEntries,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import CaptureNextStep from './CaptureNextStep';

const entryRef = (): JournalEntryRef => {
  const bucket = resolveJournalBucket(new Date(2026, 0, 5), 'weekly');
  const entry = createJournalEntry('买燕麦奶', {
    id: 'capture-next-step',
    now: new Date(2026, 0, 5, 9, 15).toISOString(),
  });
  if (entry === null) {
    throw new Error('Fixture entry must not be empty.');
  }
  const [written] = readJournalEntries(appendJournalEntry('', entry, bucket));
  if (written === undefined) {
    throw new Error('Fixture entry must round-trip through the journal file.');
  }
  return { bucket, entry: written };
};

describe('CaptureNextStep', () => {
  it('offers the three destinations and a reversible way to wait', async () => {
    const user = userEvent.setup();
    const onPromote = vi.fn();
    const onDismiss = vi.fn();
    render(
      <CaptureNextStep
        entry={entryRef()}
        onPromote={onPromote}
        onDismiss={onDismiss}
      />,
    );

    const handoff = screen.getByRole('region', { name: /刚记下的记录/ });
    await user.click(within(handoff).getByRole('button', { name: '成文稿' }));
    await user.click(within(handoff).getByRole('button', { name: '成待办' }));
    await user.click(within(handoff).getByRole('button', { name: '加进今天' }));
    await user.click(within(handoff).getByRole('button', { name: '这次先留着' }));

    expect(onPromote.mock.calls).toEqual([['note'], ['task'], ['today']]);
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(handoff).toHaveTextContent('已记进随记');
    expect(within(handoff).queryByText('买燕麦奶')).not.toBeInTheDocument();
  });
});

