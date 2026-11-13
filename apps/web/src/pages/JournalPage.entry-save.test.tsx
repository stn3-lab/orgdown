import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EditorView } from '@codemirror/view';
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

/** Replaces the first occurrence of one string inside the one stream editor. */
const replaceInStream = async (before: string, after: string): Promise<EditorView> => {
  const editor = await screen.findByLabelText('随记');
  const view = EditorView.findFromDOM(editor as HTMLElement);
  if (view === null) {
    throw new Error('The journal editor did not mount.');
  }
  const from = view.state.doc.toString().indexOf(before);
  if (from === -1) {
    throw new Error(`Could not find ${before} in the journal editor.`);
  }
  act(() => {
    view.dispatch({
      changes: { from, to: from + before.length, insert: after },
      selection: { anchor: from + after.length },
    });
  });
  return view;
};

describe('writing an entry', () => {
  it('writes the text as it rests, with no save command', async () => {
    const storage = seed();
    renderPage();

    await screen.findByText('原来的内容');
    await replaceInStream('原来的内容', '随手改的内容');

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
    renderPage();

    await screen.findByText('原来的内容');
    const view = await replaceInStream('原来的内容', '离开前写下的');
    view.contentDOM.dispatchEvent(new FocusEvent('blur'));

    await waitFor(async () => {
      await expect(storage.readText('journal/2026/2026-01-05.org')).resolves.toContain(
        '离开前写下的',
      );
    });
  });

  it('keeps the entry on the page without re-reading the whole journal', async () => {
    seed();
    renderPage();

    await screen.findByText('原来的内容');
    const view = await replaceInStream('原来的内容', '就地更新的内容');

    /*
     * The page's copy follows the entry, so the text stays where it was typed.
     * A full reload would replace every card under the reader (`ADR-0288`).
     */
    await waitFor(() => expect(view.state.doc.toString()).toContain('就地更新的内容'));
    expect(document.querySelectorAll('[data-journal-entry]')).toHaveLength(1);
    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);
  });
});
