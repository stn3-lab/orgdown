import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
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

/** Seeds one note that the page opens. */
const seed = (): StoragePort => {
  const storage = createMemoryStorage({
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

const renderApp = () =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/notes/reading']}>
        <Routes>
          <Route path="/notes/:slug" element={<NotePage />} />
        </Routes>
      </MemoryRouter>
    </CommandProvider>,
  );

/**
 * Reads the editor's document as text.
 *
 * CodeMirror draws one element per line, so `textContent` alone would run the
 * lines together and hide a broken insertion.
 *
 * @param editor - The editor element.
 * @returns The document, lines joined by newlines.
 */
const readDocument = (editor: HTMLElement): string =>
  Array.from(editor.querySelectorAll('.cm-line'))
    .map((line) => line.textContent ?? '')
    .join('\n');

/** Opens the note editor and replaces its text with a slash fragment. */
const openWith = async (
  fragment: string,
): Promise<{ readonly editor: HTMLElement; readonly user: ReturnType<typeof userEvent.setup> }> => {
  const user = userEvent.setup();
  seed();
  renderApp();

  const editor = await screen.findByLabelText('笔记正文');
  await user.click(editor);
  await user.keyboard('{Control>}a{/Control}');
  await user.paste(fragment);
  return { editor, user };
};

describe('slash commands in a note', () => {
  it('offers the elements a document can hold, headings included', async () => {
    await openWith('/');

    /*
     * A note is a document: its `*` lines are real structure, so the menu that
     * serves it offers headings — unlike the entry composer, where a `*` line
     * inside an entry is text (`F-OE-015`).
     */
    const menu = await screen.findByRole('list', { name: '插入元素' });
    expect(screen.getByRole('button', { name: /\/h2/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\/todo/ })).toBeInTheDocument();
    expect(menu).toBeInTheDocument();
  });

  it('narrows to what was typed', async () => {
    await openWith('/h2');

    await screen.findByRole('list', { name: '插入元素' });
    expect(screen.getByRole('button', { name: /\/h2/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /\/h1/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /\/todo/ })).not.toBeInTheDocument();
  });

  it('writes the heading instead of the line when Enter is pressed', async () => {
    const { editor, user } = await openWith('/h2');

    await screen.findByRole('list', { name: '插入元素' });
    await user.keyboard('{Enter}');

    // Enter belongs to the menu while it is open, so `/h2` becomes the heading
    // marker rather than a line of text.
    await waitFor(() => {
      expect(readDocument(editor)).toBe('** ');
    });
    expect(screen.queryByRole('list', { name: '插入元素' })).not.toBeInTheDocument();
  });

  it('puts the caret inside a block it just inserted', async () => {
    const { editor, user } = await openWith('/quote');

    await screen.findByRole('list', { name: '插入元素' });
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(readDocument(editor)).toBe('#+BEGIN_QUOTE\n\n#+END_QUOTE');
    });

    /*
     * Where the caret landed is only visible in what happens next: the markers
     * are written, and the words go between them rather than after the block.
     */
    await user.paste('正如我所说');

    await waitFor(() => {
      expect(readDocument(editor)).toBe('#+BEGIN_QUOTE\n正如我所说\n#+END_QUOTE');
    });
  });

  it('puts the menu away on Escape without touching the text', async () => {
    const { editor, user } = await openWith('/');

    await screen.findByRole('list', { name: '插入元素' });
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('list', { name: '插入元素' })).not.toBeInTheDocument();
    });
    // Escape closes the menu; it does not throw the draft away.
    expect(readDocument(editor)).toBe('/');
  });

  it('draws the menu in sections', async () => {
    /*
     * Eleven rows in one list asks the reader to read eleven (`ADR-0116`); the
     * sections are the same commands, grouped by what they make.
     */
    await openWith('/');

    const menu = await screen.findByLabelText('插入元素');
    expect(menu).toHaveTextContent('任务');
    expect(menu).toHaveTextContent('列表');
    expect(menu).toHaveTextContent('块');
    expect(menu).toHaveTextContent('文档');
  });

  it('says so when nothing matches, and closes on Escape without the draft', async () => {
    const { editor, user } = await openWith('/zzz');

    // The menu does not vanish silently: the reader typed the slash themselves.
    const menu = await screen.findByLabelText('插入元素');
    expect(menu).toHaveTextContent('没有这个命令');

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByLabelText('插入元素')).not.toBeInTheDocument();
    });
    expect(readDocument(editor)).toBe('/zzz');
  });

  it('puts the menu away when the pointer goes down outside the editor', async () => {
    await openWith('/');

    await screen.findByLabelText('插入元素');
    fireEvent.pointerDown(document.body);

    await waitFor(() => {
      expect(screen.queryByLabelText('插入元素')).not.toBeInTheDocument();
    });
  });
});
