import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { appendJournalEntry, createJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import JournalPage from './JournalPage';

/**
 * Opens an entry's overflow menu.
 *
 * Commands live one deliberate step away, the way the card's footer is meant to
 * read; the test walks the same path a person does.
 *
 * @param user - User event handle.
 * @param index - Which entry, when the page holds several.
 */
const openEntryActions = async (user: UserEvent, index = 0): Promise<void> => {
  const triggers = await screen.findAllByRole('button', { name: '更多操作' });
  await user.click(triggers[index]);
};
import NotePage from './NotePage';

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

/** Identifier of the seeded entry, so the reference can be asserted exactly. */
const ENTRY_ID = 'entry-to-promote';

/**
 * Seeds a workspace with one journal entry.
 * @param content - Entry content.
 * @returns The storage, for assertions.
 */
const useWorkspaceWithEntry = (content: string): StoragePort => {
  const bucket = resolveJournalBucket(new Date(2026, 0, 5), 'weekly');
  const draft = createJournalEntry(content, {
    id: ENTRY_ID,
    now: new Date(2026, 0, 5, 9, 15).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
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

const renderJournal = () =>
  render(
    <CommandProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<JournalPage />} />
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
    </CommandProvider>,
  );

/** Reads the documents written as stable note bundles. */
const createdNoteTexts = async (storage: StoragePort): Promise<readonly string[]> => {
  const paths = (await storage.list('notes')).filter((path) =>
    /^notes\/\d{4}-\d{2}-\d{2}\/[^/]+\/[^/]+\.org$/u.test(path),
  );
  return Promise.all(paths.map(async (path) => (await storage.readText(path)) ?? ''));
};

describe('promoting a journal entry', () => {
  it('turns a fresh capture into a note from its next-step hand-off', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWithEntry('Existing entry');
    renderJournal();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, 'Fresh capture worth keeping{Enter}');

    const handoff = await screen.findByRole('region', { name: /刚记下的记录/ });
    await user.click(within(handoff).getByRole('button', { name: '成文稿' }));

    await waitFor(async () => {
      const notes = await createdNoteTexts(storage);
      expect(notes).toHaveLength(1);
      expect(notes[0]).toContain('#+TITLE: Fresh capture worth keeping');
      expect(notes[0]).toContain('orgdown://journal/');
    });
    expect(
      await screen.findByRole('heading', { name: 'Fresh capture worth keeping' }),
    ).toBeInTheDocument();
  });

  it('creates a note and leaves the original entry alone', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWithEntry('Interval repetition\nworth revisiting');
    renderJournal();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '提升…' }));
    await user.click(await screen.findByRole('button', { name: /另存为文稿/ }));

    // The note exists with the entry's first line as its display title.
    await waitFor(async () => {
      const notes = await createdNoteTexts(storage);
      expect(notes).toHaveLength(1);
      expect(notes[0]).toContain('#+TITLE: Interval repetition');
      expect(notes[0]).toContain('worth revisiting');
      // The reference is what makes the entry show a backlink afterwards.
      expect(notes[0]).toContain(`orgdown://journal/${ENTRY_ID}`);
    });

    // And the user lands on it, ready to keep writing.
    expect(await screen.findByRole('heading', { name: 'Interval repetition' })).toBeInTheDocument();
  });

  it('keeps the entry itself untouched', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWithEntry('Original entry');
    renderJournal();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '提升…' }));
    await user.click(await screen.findByRole('button', { name: /另存为文稿/ }));

    await waitFor(async () => {
      const journal = await storage.readText('journal/2026/2026-01-05.org');
      // Promotion copies; it never consumes (F-CI-001 AC2b).
      expect(journal).toContain('Original entry');
    });
  });

  it('makes a task out of a record, inside the record it came from', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWithEntry('Buy oat milk\nand the good bread');
    renderJournal();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '提升…' }));
    await user.click(await screen.findByRole('button', { name: /加一条待办/ }));

    /*
     * The task joins the record rather than being copied somewhere else
     * (`ADR-0030`): it inherits the entry's dates, the task list's link back
     * leads to the thought itself, and the words already written stay put.
     */
    await waitFor(async () => {
      const journal = await storage.readText('journal/2026/2026-01-05.org');
      expect(journal).toContain('- [ ] Buy oat milk');
      expect(journal).toContain('and the good bread');
    });
  });

  it('puts the promoted task on today when asked', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWithEntry('Buy oat milk');
    renderJournal();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '提升…' }));
    await user.click(await screen.findByRole('button', { name: /加进今天/ }));

    await waitFor(async () => {
      const myDay = await storage.readText('.orgdown/my-day.json');
      // The key names the task by its source and its line, exactly as the task
      // page's ☀ button does — one list, two ways in.
      expect(myDay).toContain(`journal:${ENTRY_ID}:1`);
    });
  });

  it('does not make the same task twice', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWithEntry('Buy oat milk\n- [ ] Buy oat milk');
    renderJournal();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '提升…' }));
    await user.click(await screen.findByRole('button', { name: /加一条待办/ }));

    // Said rather than done: the record already carries this piece of work.
    expect(await screen.findByText(/已经在这条记录的待办里/)).toBeInTheDocument();
    const journal = await storage.readText('journal/2026/2026-01-05.org');
    expect(journal?.match(/- \[ \] Buy oat milk/g)).toHaveLength(1);
  });

  it('promotes the selected words rather than the whole record', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWithEntry('One thought\nAnother thought');
    renderJournal();

    /*
     * A selection inside the card is what the promotion is about (`F-CI-001`
     * AC3). jsdom has no real selection, so the browser's own answer is stubbed
     * — what is under test here is that the card asks for it, only honours it
     * when it is inside this record, and writes those words.
     */
    const paragraph = await screen.findByText(/Another thought/);
    vi.spyOn(window, 'getSelection').mockReturnValue({
      toString: () => 'Another thought',
      anchorNode: paragraph,
    } as unknown as Selection);

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '提升…' }));
    expect(await screen.findByText('用选中的这段')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /加一条待办/ }));

    await waitFor(async () => {
      const journal = await storage.readText('journal/2026/2026-01-05.org');
      expect(journal).toContain('- [ ] Another thought');
    });
  });
});
