import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import JournalPage from './JournalPage';

/*
 * An entry has no reading mode and no editing mode (`ADR-0288`): clicking its
 * text puts the caret there, and what is typed reaches the file without a save
 * command. These tests seed one entry and check the file, because "saved" is a
 * claim about storage rather than about the page's state.
 */
const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must set a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/** Seeds one entry in today's bucket. */
const seed = (): ReturnType<typeof createMemoryStorage> => {
  const at = new Date(2026, 0, 5, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry('原来的内容', { id: 'entry-1', now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture entry must not be empty.');
  }

  const storage = createMemoryStorage({
    [bucket.path]: appendJournalEntry('', draft, bucket),
  });
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return storage;
};

const renderPage = () =>
  render(
    <CommandProvider>
      <MemoryRouter>
        <JournalPage />
      </MemoryRouter>
    </CommandProvider>,
  );

/** The card for the seeded entry, so a query cannot land elsewhere. */
const cardOf = (id: string): HTMLElement => {
  const card = document.querySelector(`[data-entry-id="${id}"]`);
  if (card === null) {
    throw new Error(`No entry card for ${id}`);
  }
  return card as HTMLElement;
};

describe('writing an entry', () => {
  it('writes the text as it rests, with no save command', async () => {
    const storage = seed();
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('原来的内容');
    await user.click(within(cardOf('entry-1')).getByRole('button', { name: /原来的内容/ }));
    const editor = await screen.findByLabelText('编辑条目');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('随手改的内容');

    await waitFor(
      async () => {
        await expect(storage.readText('journal/2026/2026-01-05.org')).resolves.toContain(
          '随手改的内容',
        );
      },
      { timeout: 3000 },
    );
  });

  it('writes when the writer leaves the entry, without waiting for the rest', async () => {
    const storage = seed();
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('原来的内容');
    await user.click(within(cardOf('entry-1')).getByRole('button', { name: /原来的内容/ }));
    const editor = await screen.findByLabelText('编辑条目');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('离开前写下的');
    await user.click(document.body);

    await waitFor(async () => {
      await expect(storage.readText('journal/2026/2026-01-05.org')).resolves.toContain(
        '离开前写下的',
      );
    });
  });

  it('keeps the entry on the page without re-reading the whole journal', async () => {
    seed();
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('原来的内容');
    await user.click(within(cardOf('entry-1')).getByRole('button', { name: /原来的内容/ }));
    const editor = await screen.findByLabelText('编辑条目');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('就地更新的内容');

    /*
     * The page's copy follows the entry, so the text stays where it was typed.
     * A full reload would replace every card under the reader (`ADR-0288`).
     */
    await waitFor(() => expect(editor).toHaveTextContent('就地更新的内容'));
    expect(document.querySelectorAll('[data-journal-entry]')).toHaveLength(1);
  });
});
