import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorView } from '@codemirror/view';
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
 * An entry is written in the same editor a note is, so it should be able to
 * point at a note the same way (`F-OE-009`). This file seeds one entry and one
 * note and does the whole gesture: edit, type `[[`, choose, save.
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

/** Seeds an entry to edit and a note to link to. */
const seed = (): ReturnType<typeof createMemoryStorage> => {
  const at = new Date(2026, 0, 5, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry('读完了那本书', { id: 'entry-1', now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture entry must not be empty.');
  }

  const storage = createMemoryStorage({
    [bucket.path]: appendJournalEntry('', draft, bucket),
    'notes/reading.org': '#+TITLE: Reading notes\n\nwhat I kept\n',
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

describe('linking to a note from an entry', () => {
  it('offers the notes, writes the reference, and saves it with the entry', async () => {
    const storage = seed();
    const user = userEvent.setup();
    renderPage();

    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The journal editor did not mount.');
    }
    await waitFor(() =>
      expect(view.state.doc.toString()).toContain('读完了那本书'),
    );
    const from = view.state.doc.toString().indexOf('读完了那本书');
    act(() => {
      view.dispatch({
        changes: {
          from,
          to: from + '读完了那本书'.length,
          insert: '读完了 [[Reading n',
        },
        selection: { anchor: from + '读完了 [[Reading n'.length },
      });
    });
    view.focus();

    const menu = await screen.findByRole('list', { name: '链接到文稿' });
    expect(
      await within(menu).findByRole('button', { name: /Reading notes/ }),
    ).toBeInTheDocument();
    await user.keyboard('{Enter}');

    // Enter chose a note; it did not split the line.
    await waitFor(() => {
      expect(
        EditorView.findFromDOM(editor as HTMLElement)?.state.doc.toString(),
      ).toBe('** 读完了 [[orgdown://note/reading][Reading notes]]');
    });

    await waitFor(async () => {
      await expect(storage.readText('journal/2026/2026-01-05.org')).resolves.toContain(
        '[[orgdown://note/reading][Reading notes]]',
      );
    });
  });
});
