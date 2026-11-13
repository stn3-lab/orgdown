import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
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

/**
 * Builds a bucket file holding one entry.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param content - Entry content.
 * @param id - Entry identifier.
 * @returns The path and the file contents.
 */
const bucketWith = (day: string, content: string, id: string) => {
  const [year, month, date] = day.split('-').map(Number);
  const at = new Date(year, month - 1, date, 9, 0);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry(content, { id, now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return { path: bucket.path, text: appendJournalEntry('', draft, bucket) };
};

/**
 * Seeds a workspace whose newest entry points into an older one.
 * @param content - Content of the newest entry.
 * @returns Nothing; the workspace is installed for the page to read.
 */
const seed = (content: string): void => {
  const oldest = bucketWith('2026-01-05', 'the original thought', 'older-entry');
  const files: Record<string, string> = { [oldest.path]: oldest.text };

  // Enough buckets that the target falls outside the first page of the
  // waterfall, which is the case a link has to cope with.
  for (const day of ['2026-01-12', '2026-01-19', '2026-01-26', '2026-02-02']) {
    const filler = bucketWith(day, `filler for ${day}`, `filler-${day}`);
    files[filler.path] = filler.text;
  }
  const newest = bucketWith('2026-02-09', content, 'newest-entry');
  files[newest.path] = newest.text;
  files['notes/reading.org'] = '#+TITLE: Reading notes\n\nwhat I kept\n';

  workspaceRef.current = {
    storage: createMemoryStorage(files),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

const renderApp = () =>
  render(
    <CommandProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<JournalPage />} />
            <Route path="/timeline" element={<JournalPage />} />
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
    </CommandProvider>,
  );

/**
 * Puts a meaningful position under the pointer for jsdom.
 *
 * The editor's modifier-click handler asks CodeMirror for the document offset
 * under the pointer. jsdom has no layout, so the test supplies the answer and
 * exercises the application's own navigation decision.
 */
const modifierClick = (view: EditorView, position: number): void => {
  (view as unknown as { posAtCoords: () => number }).posAtCoords = () => position;
  act(() => {
    view.contentDOM.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        button: 0,
        ctrlKey: true,
      }),
    );
  });
};

/** The one journal editor and its CodeMirror view. */
const streamView = async (): Promise<EditorView> => {
  const editor = await screen.findByLabelText('随记');
  const view = EditorView.findFromDOM(editor as HTMLElement);
  if (view === null) {
    throw new Error('The journal editor did not mount.');
  }
  return view;
};

describe('references written in an entry', () => {
  it('opens a note the entry points at', async () => {
    seed('as noted in [[orgdown://note/reading][Reading notes]]');
    renderApp();

    await screen.findByText('Reading notes');
    const view = await streamView();
    const position = view.state.doc.toString().indexOf('[[orgdown://note/reading');
    modifierClick(view, position + 2);

    expect(await screen.findByRole('heading', { name: 'Reading notes' })).toBeInTheDocument();
  });

  it('brings an entry back into view, however far down it lives', async () => {
    seed('see [[orgdown://journal/older-entry][the original]]');
    renderApp();

    await screen.findByText('the original');
    const view = await streamView();
    const position = view.state.doc.toString().indexOf('[[orgdown://journal/older-entry');
    modifierClick(view, position + 2);

    // The target is in the oldest bucket, outside the first page; the page grows
    // to include it and marks it.
    await waitFor(() => {
      expect(document.querySelector('[data-entry-id="older-entry"]')).toHaveAttribute(
        'data-highlighted',
        'true',
      );
    });
    expect(await screen.findByText('the original thought')).toBeInTheDocument();
  });

  it('says so when the target is gone', async () => {
    seed('see [[orgdown://journal/deleted-entry][a deleted thought]]');
    renderApp();

    await screen.findByText('a deleted thought');
    const view = await streamView();
    const position = view.state.doc.toString().indexOf('[[orgdown://journal/deleted-entry');
    modifierClick(view, position + 2);

    expect(await screen.findByRole('status')).toHaveTextContent('这条记录已经不在了');
  });

  it('sends a web link to a new tab rather than into the app', async () => {
    seed('source [[https://example.com][example]]');
    renderApp();

    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    await screen.findByText('example');
    const view = await streamView();
    const position = view.state.doc.toString().indexOf('[[https://example.com');
    modifierClick(view, position + 2);

    expect(opened).toHaveBeenCalledWith(
      'https://example.com',
      '_blank',
      'noopener,noreferrer',
    );
  });
});
