import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { EditorView } from '@codemirror/view';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { markWorkspaceChanged } from '@/app/providers/use-workspace-repositories';
import { announceExternalChange } from '@/shared/lib/workspace/external-change';
import { CommandProvider, useCommandHost } from '@/features/commands';
import {
  OpenDocumentsContext,
  type OpenDocumentsHost,
} from '@/features/open-documents';
import { ChatPanelProvider } from '@/features/universal-chat/store/ChatPanelProvider';
import { useChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import ChatPanel from '@/features/universal-chat/components/ChatPanel';
import NoteOutline from '@/features/note-outline/components/NoteOutline';
import {
  useRegisteredNoteOutline,
} from '@/features/note-outline/model/note-outline-context';
import NoteOutlineProvider from '@/features/note-outline/model/NoteOutlineProvider';
import { useEffect } from 'react';
import JournalPage from './JournalPage';
import NotePage from './NotePage';
import NotesPage from './NotesPage';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));
/** Captures what an export hands to the download helper. */
const downloadText = vi.hoisted(() => vi.fn());
/** Captures what a binary export hands over, e.g. Word. */
const downloadBytes = vi.hoisted(() => vi.fn());

vi.mock('@/shared/lib/dom/download-text', () => ({ downloadText }));
vi.mock('@/shared/lib/dom/download-bytes', () => ({ downloadBytes }));

/** Reads the one projection CodeMirror currently has in the document. */
const visibleText = (node: Node): string => node.textContent ?? '';

/** Opens the native file preamble and returns the editor that owns its source. */
const openDocumentInformation = async (
  user: ReturnType<typeof userEvent.setup>,
): Promise<{ readonly editor: HTMLElement; readonly view: EditorView }> => {
  await user.click(await screen.findByRole('button', { name: /^展开文档信息/ }));
  const editor = await screen.findByLabelText('文稿正文');
  const view = EditorView.findFromDOM(editor as HTMLElement);
  if (view === null) {
    throw new Error('The note editor did not mount.');
  }
  await waitFor(() =>
    expect(
      view.dom.querySelector('[data-inline-information-shape="preamble"]'),
    ).toHaveAttribute('data-inline-information-expanded', 'true'),
  );
  return { editor, view };
};

/** Replaces the editor document and lets the page own the resulting draft. */
const replaceEditorDocument = (view: EditorView, source: string): void => {
  act(() => {
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: source },
    });
  });
};

/** Blurs the native editor so its existing save-on-leave path writes the draft. */
const saveEditorOnBlur = (editor: HTMLElement): void => {
  fireEvent.blur(editor);
};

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

/** Identifier of the entry that quotes the note. */
const ENTRY_ID = 'quoting-entry';

/**
 * Seeds a note and an entry that references it.
 * @param noteBody - Body for the note; a plain thought unless a test needs
 *   sections to choose between.
 * @returns The storage, for assertions.
 */
const seed = (noteBody = 'what I kept'): StoragePort => {
  const bucket = resolveJournalBucket(new Date(2026, 0, 5), 'weekly');
  const draft = createJournalEntry(`as noted in orgdown://note/reading`, {
    id: ENTRY_ID,
    now: new Date(2026, 0, 5, 9, 15).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }

  const storage = createMemoryStorage({
    [bucket.path]: appendJournalEntry('', draft, bucket),
    'notes/reading.org': `#+TITLE: Reading notes\n\n${noteBody}\n`,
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

const renderApp = (path = '/notes/reading') =>
  render(
    <CommandProvider>
        <ChatPanelProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/" element={<JournalPage />} />
              <Route path="/timeline" element={<JournalPage />} />
              <Route path="/notes" element={<NotesPage />} />
              <Route path="/notes/:slug" element={<NotePage />} />
            </Routes>
          </MemoryRouter>
        </ChatPanelProvider>
    </CommandProvider>,
  );

/** Draws what a mounted document publishes to the window rail. */
const PublishedOutline = () => {
  const outline = useRegisteredNoteOutline();
  if (outline === null) {
    return null;
  }
  return (
    <section aria-label="测试文稿大纲">
      {outline.entries.length === 0 ? (
        <p>还没有分节</p>
      ) : (
        <NoteOutline
          entries={outline.entries}
          current={outline.current}
          onOpen={outline.onOpen}
        />
      )}
    </section>
  );
};

/** Renders a note together with the rail consumer of its published outline. */
const renderAppWithOutline = (path = '/notes/reading') =>
  render(
    <CommandProvider>
      <ChatPanelProvider>
        <NoteOutlineProvider>
          <MemoryRouter initialEntries={[path]}>
            <PublishedOutline />
            <Routes>
              <Route path="/notes/:slug" element={<NotePage />} />
            </Routes>
          </MemoryRouter>
        </NoteOutlineProvider>
      </ChatPanelProvider>
    </CommandProvider>,
  );

/** Renders a note inside the scrollport a real page supplies. */
const renderOutlineInScrollport = (path = '/notes/reading') =>
  render(
    <CommandProvider>
      <ChatPanelProvider>
        <NoteOutlineProvider>
          <MemoryRouter initialEntries={[path]}>
            <PublishedOutline />
            <div data-testid="outline-scrollport" data-main-scroll>
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
              </Routes>
            </div>
          </MemoryRouter>
        </NoteOutlineProvider>
      </ChatPanelProvider>
    </CommandProvider>,
  );

/**
 * Opens the note's overflow, where everything that is not reading or export
 * lives (`ADR-0285`).
 * @param user - The test's user.
 */
const openNoteActions = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: '更多文稿操作' }));
};

/** Runs a registered command by id, the way the palette does. */
const RunCommand = ({ id }: { readonly id: string }) => {
  const host = useCommandHost();
  return (
    <button
      type="button"
      onClick={() => {
        void host.run(id);
      }}
    >
      运行命令
    </button>
  );
};

/** Opens the dock, the way the rail's row does. */
const OpenTheDock = () => {
  const chat = useChatPanel();
  useEffect(() => {
    chat.open();
  }, [chat]);
  return null;
};

/** The note page, with the chat docked beside it. */
const renderWithChat = (path = '/notes/reading') =>
  render(
    <CommandProvider>
        <ChatPanelProvider>
          <MemoryRouter initialEntries={[path]}>
            <OpenTheDock />
            <Routes>
              <Route path="/notes/:slug" element={<NotePage />} />
            </Routes>
            <ChatPanel />
          </MemoryRouter>
        </ChatPanelProvider>
    </CommandProvider>,
  );

/*
 * jsdom implements neither half of a blob URL, and any attachment the page draws
 * makes one — including the viewer a paper gets (`ADR-0088`). Stubbing them for
 * the whole file rather than per block keeps a component's unmount cleanup from
 * running after the stub it needs has been taken away.
 */
beforeEach(() => {
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:orgdown-test'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete (document as Partial<Document>).elementFromPoint;
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: 'visible',
  });
});

describe('a note that is still being written', () => {
  it('writes the editor when the page is left without a blur', async () => {
    const storage = seed();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }
    replaceEditorDocument(
      view,
      '#+TITLE: Reading notes\n\nwritten before the page went away\n',
    );

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBe(
        '#+TITLE: Reading notes\n\nwritten before the page went away\n',
      );
    });
  });

  it('writes the editor when the tab becomes hidden', async () => {
    const storage = seed();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }
    replaceEditorDocument(
      view,
      '#+TITLE: Reading notes\n\nwritten before the tab hid\n',
    );
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBe(
        '#+TITLE: Reading notes\n\nwritten before the tab hid\n',
      );
    });
  });

  it('says a write failed, keeps the text, and tries again', async () => {
    const storage = seed();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }
    vi.spyOn(storage, 'writeText').mockRejectedValueOnce(new Error('disk full'));
    replaceEditorDocument(
      view,
      '#+TITLE: Reading notes\n\nwords that did not reach the disk\n',
    );
    saveEditorOnBlur(editor);

    expect(await screen.findByRole('alert')).toHaveTextContent('没存上');
    // A failed write keeps the words where they were typed.
    expect(editor).toHaveTextContent('words that did not reach the disk');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '重试' }));
    });
    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBe(
        '#+TITLE: Reading notes\n\nwords that did not reach the disk\n',
      );
    });
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
  });
});

describe('mentions that nobody linked yet', () => {
  it('draws a table of contents for a note long enough to need one', async () => {
    seed(['* Summary', 'about it', '* Detail', 'more', '* Sources', 'links'].join('\n'));
    const user = userEvent.setup();
    renderAppWithOutline();

    const rail = await screen.findByRole('region', { name: '测试文稿大纲' });
    const readingColumn = document.querySelector('[data-page-reading-column]');
    expect(readingColumn).toContainElement(await screen.findByLabelText('文稿正文'));
    const outline = await within(rail).findByRole('navigation', { name: '目录' });
    await user.click(within(outline).getByRole('button', { name: /^Detail/ }));

    /*
     * Following the outline is following a section reference: the line it
     * names is marked, and the editor is still the surface — the same one the
     * writer was already in (`ADR-0289`). The caret goes there, so the
     * heading's stars are revealed: that is the line about to be written.
     */
    await waitFor(() => {
      expect(document.querySelector('[data-highlighted="true"]')).toHaveTextContent('* Detail');
    });
    expect(screen.getByLabelText('文稿正文')).toBeInTheDocument();
  });

  it('opens a short note on the outline and says it has no sections', async () => {
    seed('what I kept');
    renderAppWithOutline();

    // The document is up, which is where an outline would be.
    await screen.findByLabelText('文稿正文');

    const rail = await screen.findByRole('region', { name: '测试文稿大纲' });
    expect(within(rail).getByText('还没有分节')).toBeInTheDocument();
    expect(within(rail).queryByRole('navigation', { name: '目录' })).not.toBeInTheDocument();
  });

  it('edits document information in place without moving the header', async () => {
    const storage = createMemoryStorage({
      'notes/reading.org': [
        '#+TITLE: Reading notes',
        '#+AUTHOR: San',
        '',
        '* Notes',
        'body',
      ].join('\n'),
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
    const user = userEvent.setup();
    renderApp();

    const { editor, view } = await openDocumentInformation(user);
    expect(screen.queryByRole('textbox', { name: '文件头原文' })).not.toBeInTheDocument();
    replaceEditorDocument(
      view,
      ['#+TITLE: Reading notes', '#+AUTHOR: Ada', '', '* Notes', 'body'].join(
        '\n',
      ),
    );
    saveEditorOnBlur(editor);

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBe(
        ['#+TITLE: Reading notes', '#+AUTHOR: Ada', '', '* Notes', 'body'].join('\n'),
      );
    });
    expect(view.state.doc.toString()).toBe(
      ['#+TITLE: Reading notes', '#+AUTHOR: Ada', '', '* Notes', 'body'].join(
        '\n',
      ),
    );
  });

  it('adds document information at the end of the file header', async () => {
    const storage = createMemoryStorage({
      'notes/reading.org': [
        '#+TITLE: Reading notes',
        '#+AUTHOR: San',
        '',
        '* Notes',
        'body',
      ].join('\n'),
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
    const user = userEvent.setup();
    renderApp();

    const { editor, view } = await openDocumentInformation(user);
    replaceEditorDocument(
      view,
      [
        '#+TITLE: Reading notes',
        '#+AUTHOR: San',
        '#+LANGUAGE: en',
        '',
        '* Notes',
        'body',
      ].join('\n'),
    );
    saveEditorOnBlur(editor);

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBe(
        [
          '#+TITLE: Reading notes',
          '#+AUTHOR: San',
          '#+LANGUAGE: en',
          '',
          '* Notes',
          'body',
        ].join('\n'),
      );
    });
    expect(view.state.doc.toString()).toBe(
      [
        '#+TITLE: Reading notes',
        '#+AUTHOR: San',
        '#+LANGUAGE: en',
        '',
        '* Notes',
        'body',
      ].join('\n'),
    );
  });

  it('opens information from a locator in the writing surface', async () => {
    const storage = createMemoryStorage({
      'notes/reading.org': [
        '#+TITLE: Reading notes',
        '',
        '* Notes',
        '#+AUTHOR: San',
        'body',
      ].join('\n'),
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
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }
    expect(screen.queryByRole('textbox', { name: '编辑 信息 · AUTHOR' })).not.toBeInTheDocument();
    expect(view.dom.querySelector('.cm-org-information-keyword')).toHaveTextContent(
      '#+AUTHOR: San',
    );

    const from = view.state.doc.toString().indexOf('San');
    act(() => {
      view.dispatch({ changes: { from, to: from + 3, insert: 'Ada' } });
    });
    saveEditorOnBlur(editor);

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toContain(
        '#+AUTHOR: Ada',
      );
    });
    await expect(storage.readText('notes/reading.org')).resolves.not.toContain(
      '#+AUTHOR: San',
    );
    expect(view.dom.querySelector('.cm-org-information-keyword')).toHaveTextContent(
      '#+AUTHOR: Ada',
    );
  });

  it('folds the whole file preamble into one document-information locator', async () => {
    const storage = createMemoryStorage({
      'notes/reading.org': [
        '# export setup',
        '#+TITLE: Reading notes',
        '#+AUTHOR: San',
        '#+LATEX_HEADER: \\usepackage{bookmark}',
        '#+LATEX_HEADER: \\usepackage{xeCJK}',
        '',
        '* Notes',
        'body',
      ].join('\n'),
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
    const user = userEvent.setup();
    renderApp();

    const locator = await screen.findByRole('button', { name: /^展开文档信息/ });
    expect(locator).toHaveTextContent('文档信息 · 3 项 · 5 行');
    expect(
      screen.queryByRole('textbox', { name: /编辑 信息 · AUTHOR/ }),
    ).not.toBeInTheDocument();

    const { editor, view } = await openDocumentInformation(user);

    expect(screen.queryByRole('textbox', { name: '文件头原文' })).not.toBeInTheDocument();
    expect(view.state.doc.toString().split('\n').slice(0, 5)).toEqual([
      '# export setup',
      '#+TITLE: Reading notes',
      '#+AUTHOR: San',
      '#+LATEX_HEADER: \\usepackage{bookmark}',
      '#+LATEX_HEADER: \\usepackage{xeCJK}',
    ]);
    expect(view.dom.querySelectorAll('.cm-line').length).toBeGreaterThan(0);
    expect(editor).toBe(view.contentDOM);
    expect(screen.queryByRole('complementary', { name: '文稿侧栏' })).not.toBeInTheDocument();
  });

  it('keeps comments inside the editable file header source', async () => {
    const storage = createMemoryStorage({
      'notes/reading.org': [
        '# context before the title',
        '#+TITLE: Reading notes',
        '#+AUTHOR: San',
        '',
        '* Notes',
        'body',
      ].join('\n'),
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
    const user = userEvent.setup();
    renderApp();

    const locator = await screen.findByRole('button', { name: /^展开文档信息/ });
    expect(locator).toHaveTextContent('文档信息 · 1 项 · 3 行');
    const { view } = await openDocumentInformation(user);
    expect(screen.queryByRole('textbox', { name: '文件头原文' })).not.toBeInTheDocument();
    expect(view.state.doc.toString().split('\n').slice(0, 3)).toEqual([
      '# context before the title',
      '#+TITLE: Reading notes',
      '#+AUTHOR: San',
    ]);
  });

  it('keeps the writing above a title that is not the first line', async () => {
    const storage = createMemoryStorage({
      'notes/mid-title.org': 'Opening paragraph.\n\n#+TITLE: Later title\n\nLater paragraph.\n',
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
    renderApp('/notes/mid-title');

    const editor = await screen.findByLabelText('文稿正文');
    expect(editor).toHaveTextContent('Opening paragraph.');
    expect(editor).toHaveTextContent('Later paragraph.');
    expect(editor.querySelector('.cm-org-information-keyword')).toHaveTextContent(
      '#+TITLE: Later title',
    );
    expect(screen.getByRole('heading', { name: 'Later title' })).toBeInTheDocument();
  });

  it('keeps one frontmatter source when the caret moves through the note', async () => {
    const source = [
      '#+TITLE: Reading notes',
      '#+AUTHOR: San',
      '',
      '* Notes',
      'body',
    ].join('\n');
    const storage = createMemoryStorage({ 'notes/reading.org': source });
    workspaceRef.current = {
      storage,
      status: 'memory',
      isSovereign: false,
      canConnectDirectory: false,
      settings: { journalGranularity: 'weekly' },
      connectDirectory: async () => false,
      updateSettings: async () => undefined,
    };
    const user = userEvent.setup();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }

    await user.click(editor);
    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.length } });
    });
    await user.keyboard('{ArrowUp}{ArrowDown}');
    saveEditorOnBlur(editor);

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBe(source);
    });
    expect(view.state.doc.toString().match(/^#\+TITLE:/gm)).toHaveLength(1);
    expect(
      view.dom.querySelectorAll('[data-inline-information-shape="preamble"]'),
    ).toHaveLength(1);
  });

  it('writes a keyword once through the editor’s native source', async () => {
    const source = [
      '#+TITLE: Reading notes',
      '#+AUTHOR: San',
      '',
      '* Notes',
      '#+CUSTOM: before',
      'body',
    ].join('\n');
    const storage = createMemoryStorage({ 'notes/reading.org': source });
    workspaceRef.current = {
      storage,
      status: 'memory',
      isSovereign: false,
      canConnectDirectory: false,
      settings: { journalGranularity: 'weekly' },
      connectDirectory: async () => false,
      updateSettings: async () => undefined,
    };
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }
    const from = view.state.doc.toString().indexOf('#+CUSTOM: before');
    act(() => {
      view.dispatch({
        changes: {
          from,
          to: from + '#+CUSTOM: before'.length,
          insert: '#+CUSTOM: after',
        },
      });
    });
    saveEditorOnBlur(editor);

    const expected = [
      '#+TITLE: Reading notes',
      '#+AUTHOR: San',
      '',
      '* Notes',
      '#+CUSTOM: after',
      'body',
    ].join('\n');
    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBe(expected);
    });
    const written = (await storage.readText('notes/reading.org')) ?? '';
    expect(written.match(/^#\+TITLE:/gm)).toHaveLength(1);
    expect(written.match(/^#\+CUSTOM:/gm)).toHaveLength(1);
  });

  it('replaces the published outline when another note opens', async () => {
    const storage = createMemoryStorage({
      'notes/first.org': '#+TITLE: First\n\n* One\n\n** One detail\n\nFIRST\n',
      'notes/second.org': '#+TITLE: Second\n\n* Two\n\n** Two detail\n\nSECOND\n',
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
    const user = userEvent.setup();
    render(
      <CommandProvider>
        <ChatPanelProvider>
          <NoteOutlineProvider>
            <MemoryRouter initialEntries={['/notes/first']}>
              <PublishedOutline />
              <Link to="/notes/second">去第二篇</Link>
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
              </Routes>
            </MemoryRouter>
          </NoteOutlineProvider>
        </ChatPanelProvider>
      </CommandProvider>,
    );

    const rail = await screen.findByRole('region', { name: '测试文稿大纲' });
    expect(await within(rail).findByRole('button', { name: 'One' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: '去第二篇' }));

    await screen.findByRole('heading', { level: 1, name: 'Second' });
    expect(await within(rail).findByRole('button', { name: 'Two' })).toBeInTheDocument();
    expect(within(rail).queryByRole('button', { name: 'One' })).not.toBeInTheDocument();
  });

  /*
   * The other half of the graph (`F-OE-009`): an entry that says the note's
   * title without pointing at the note. This is where a second brain earns its
   * keep — the connection is real, and the user simply has not made it.
   */
  const seedMention = (): StoragePort => {
    const bucket = resolveJournalBucket(new Date(2026, 0, 5), 'weekly');
    const draft = createJournalEntry('昨天又翻了 Reading notes 那篇', {
      id: 'mention-entry',
      now: new Date(2026, 0, 5, 9, 15).toISOString(),
    });
    if (draft === null) {
      throw new Error('Fixture content must not be empty.');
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

  it('lists the place that talks about the note, and opens it', async () => {
    seedMention();
    const user = userEvent.setup();
    renderApp();

    const section = await screen.findByRole('region', { name: '未链接的提及' });
    expect(section).toHaveTextContent('未链接的提及 1 处');
    expect(section).toHaveTextContent('昨天又翻了 Reading notes 那篇');

    await user.click(
      within(section).getByRole('button', { name: '打开提及：昨天又翻了 Reading notes 那篇' }),
    );

    // Opening a mention lands on the entry itself, the same as any reference.
    await waitFor(() => {
      expect(document.querySelector('[data-entry-id="mention-entry"]')).toHaveAttribute(
        'data-highlighted',
        'true',
      );
    });
  });

  it('turns the mention into a link where it stands', async () => {
    const storage = seedMention();
    const user = userEvent.setup();
    renderApp();

    const section = await screen.findByRole('region', { name: '未链接的提及' });
    await user.click(
      within(section).getByRole('button', { name: '链接它：昨天又翻了 Reading notes 那篇' }),
    );

    // The sentence keeps its words; only the markup around the phrase changed.
    await waitFor(async () => {
      await expect(storage.readText('journal/2026/2026-01-05.org')).resolves.toContain(
        '昨天又翻了 [[orgdown://note/reading][Reading notes]] 那篇',
      );
    });
    // And it is a link now, so it belongs to the backlinks rather than here.
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: '未链接的提及' })).not.toBeInTheDocument();
    });
  });
});

describe('a note and the graph around it', () => {
  it('exports the whole note under its own name', async () => {
    seed();
    downloadText.mockClear();
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole('heading', { name: 'Reading notes' });

    await user.click(screen.getByRole('button', { name: '导出文稿' }));
    await user.click(screen.getByRole('menuitem', { name: '整篇（Markdown）' }));

    /*
     * Named after the note rather than after the action: someone who exports
     * three things should not get "orgdown-export.md" three times.
     */
    expect(downloadText).toHaveBeenCalledWith(
      'reading-notes.md',
      '# Reading notes\n\nwhat I kept\n',
      'text/markdown;charset=utf-8',
    );
  });

  it('shows the export before writing it', async () => {
    /*
     * `F-OI-001` (`ADR-0156`): choosing a format or a theme used to mean writing
     * a file to find out what came out. The preview is the export's own output —
     * the same renderer, the same document, the same layout — so what the user
     * looks at is what they would download.
     */
    seed(['* Summary', '  it works', ''].join('\n'));
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole('heading', { name: 'Reading notes' });

    await user.click(screen.getByRole('button', { name: '导出文稿' }));
    await user.click(screen.getByRole('menuitem', { name: '预览…' }));

    const frame = await screen.findByTitle('导出预览');
    const html = frame.getAttribute('srcdoc') ?? '';
    expect(html).toContain('<h1>Reading notes</h1>');
    expect(html).toContain('it works');
    // The workspace's layout is the one previewed, not the default.
    expect(html).toContain('@page');

    // The other text shape is the file's own source, shown as it would be written.
    await user.click(screen.getByRole('button', { name: 'Markdown' }));
    expect(screen.getByText(/# Reading notes/u)).toBeInTheDocument();
  });

  it('exports the note as a Word file, package and all', async () => {
    seed(['* Summary', '  it works', '', '- 一', ''].join('\n'));
    downloadBytes.mockClear();
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole('heading', { name: 'Reading notes' });

    await user.click(screen.getByRole('button', { name: '导出文稿' }));
    await user.click(screen.getByRole('menuitem', { name: '整篇（Word）' }));

    /*
     * Word is a package rather than text (`F-DP-006` US-DP-006.3): the bytes go
     * to the binary download, and the file it makes is a zip — `PK` is the
     * signature every reader looks for first.
     */
    await waitFor(() => expect(downloadBytes).toHaveBeenCalled());
    const [fileName, bytes, mimeType] = downloadBytes.mock.calls[0] as [
      string,
      Uint8Array,
      string,
    ];
    expect(fileName).toBe('reading-notes.docx');
    expect(mimeType).toContain('wordprocessingml.document');
    expect(String.fromCharCode(...bytes.slice(0, 2))).toBe('PK');
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it('exports the note as a book, with the mimetype where a reader looks', async () => {
    seed(['* Summary', '  it works', '', '- 一', ''].join('\n'));
    downloadBytes.mockClear();
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole('heading', { name: 'Reading notes' });

    await user.click(screen.getByRole('button', { name: '导出文稿' }));
    await user.click(screen.getByRole('menuitem', { name: '整篇（EPUB）' }));

    /*
     * An EPUB is told apart from any other zip by its first entry, which the
     * official validator checks and so does this (`ADR-0086`).
     */
    await waitFor(() => expect(downloadBytes).toHaveBeenCalled());
    const [fileName, bytes, mimeType] = downloadBytes.mock.calls[0] as [
      string,
      Uint8Array,
      string,
    ];
    expect(fileName).toBe('reading-notes.epub');
    expect(mimeType).toBe('application/epub+zip');
    expect(new TextDecoder().decode(bytes.slice(38, 58))).toBe('application/epub+zip');
  });

  it('exports one section on its own, leaving the rest of the note out', async () => {
    seed(['* Summary', '  it works', '* Follow ups', '  ask about the numbers'].join('\n'));
    downloadText.mockClear();
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole('heading', { name: 'Reading notes' });

    await user.click(screen.getByRole('button', { name: '导出文稿' }));
    await user.click(screen.getByRole('menuitem', { name: '只导出某一节…' }));

    // The dialog asks "which one?" with the note's own headings.
    const dialog = await screen.findByRole('dialog', { name: '导出某一节' });
    await user.click(within(dialog).getByRole('button', { name: 'Summary' }));

    const [fileName, text] = downloadText.mock.calls[0] as [string, string];
    expect(fileName).toBe('summary.md');
    // The section's own headline became the document's title, once.
    expect(text).toBe('# Summary\n\n  it works\n');
    expect(text).not.toContain('Follow ups');
  });

  it('shows what in the workspace points at it', async () => {
    seed();
    renderApp();

    expect(await screen.findByRole('heading', { name: 'Reading notes' })).toBeInTheDocument();

    const backlinks = await screen.findByRole('region', { name: '被引用' });
    expect(backlinks).toHaveTextContent('被引用 1 处');
    expect(backlinks).toHaveTextContent('as noted in orgdown://note/reading');
  });

  it('opens the entry that mentions it', async () => {
    seed();
    const user = userEvent.setup();
    renderApp();

    const link = await screen.findByRole('link', {
      name: /as noted in orgdown:\/\/note\/reading/,
    });
    await user.click(link);

    // The entry is brought into view and marked, rather than left somewhere in
    // the waterfall for the user to find.
    await waitFor(() => {
      expect(document.querySelector(`[data-entry-id="${ENTRY_ID}"]`)).toHaveAttribute(
        'data-highlighted',
        'true',
      );
    });
    expect(await screen.findByText(/as noted in/)).toBeInTheDocument();
  });

  it('says nothing about backlinks when there are none', async () => {
    const storage = seed();
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\nwhat I kept\n');
    await storage.remove('journal/2026/2026-01-05.org');
    renderApp();

    expect(await screen.findByRole('heading', { name: 'Reading notes' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '被引用' })).not.toBeInTheDocument();
  });

  it('shows the sentence a backlink comes from', async () => {
    const storage = createMemoryStorage({
      'notes/reading.org': '#+TITLE: Reading notes\n\nnothing yet\n',
      'journal/2026/2026-09-14.org':
        '* 09:12 复盘\n:PROPERTIES:\n:ID: 2026-09-14-0912\n:CREATED: 2026-09-14T09:12:00.000Z\n:UPDATED: 2026-09-14T09:12:00.000Z\n:END:\n昨天想到 [[orgdown://note/reading][阅读文稿]] 里的那件事\n',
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
    renderApp('/notes/reading');

    /*
     * A row says which document points here *and* what it says (`ADR-0061`) —
     * Obsidian's "Show more context". Without the sentence the reader has to
     * open the note to find out whether it is worth opening.
     */
    const list = await screen.findByRole('region', { name: '被引用' });
    expect(within(list).getByText(/昨天想到/)).toBeInTheDocument();
  });

  it('lists what the note itself points at, and opens it', async () => {
    const storage = seed();
    await storage.writeText(
      'notes/reading.org',
      `#+TITLE: Reading notes\n\nfrom [[orgdown://journal/${ENTRY_ID}][that entry]]\n`,
    );
    const user = userEvent.setup();
    renderApp();

    /*
     * The note's own references stand beside the writing rather than in a list
     * at its foot (`ADR-0290`), and each one still opens the document it names.
     * The desktop connector owns the paragraph relation, so the rail does not
     * repeat it as a heading or material count (`ADR-0307`).
     */
    const margin = await screen.findByRole('complementary', { name: '文稿侧栏' });
    const rail = await within(margin).findByRole('complementary', { name: '段落旁' });
    expect(within(rail).queryByRole('heading', { name: '第 1 段' })).not.toBeInTheDocument();
    expect(within(rail).queryByText('1 份材料')).not.toBeInTheDocument();

    // The card names the target itself, not the description the link happened
    // to use, so the rail reads the same wherever it is shown.
    await user.click(
      within(rail).getByRole('link', { name: /as noted in orgdown/ }),
    );

    await waitFor(() => {
      expect(document.querySelector(`[data-entry-id="${ENTRY_ID}"]`)).toHaveAttribute(
        'data-highlighted',
        'true',
      );
    });
  });

  it('deletes the note and returns to the list', async () => {
    const storage = seed();
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole('heading', { name: 'Reading notes' });
    await openNoteActions(user);
    await user.click(screen.getByRole('menuitem', { name: '删除文稿' }));

    // Deleting a file is not undoable, so it says what will happen first.
    expect(await screen.findByRole('status')).toHaveTextContent('引用它的地方会变成失效链接');

    await user.click(screen.getByRole('button', { name: '确认删除' }));

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBeNull();
    });
    // And the user lands on the list, which no longer holds it.
    expect(await screen.findByRole('heading', { name: '文稿' })).toBeInTheDocument();
  });

  it('renames the note, and leaves the references to it where they were', async () => {
    const storage = seed();
    const user = userEvent.setup();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }
    await user.click(await screen.findByRole('button', { name: 'Reading notes' }));
    const title = await screen.findByLabelText('文稿标题');
    await user.clear(title);
    await user.type(title, 'Better notes{Enter}');

    // The display title lives in the file; its stable path does not move.
    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toContain(
        '#+TITLE: Better notes',
      );
    });
    await expect(storage.readText('notes/better-notes.org')).resolves.toBeNull();

    /*
     * The entry that pointed at the old slug was not touched. A dangling
     * reference is the price of not rewriting files nobody asked us to open,
     * and the graph already reports it as 找不到.
     */
    const journal = await storage.readText('journal/2026/2026-01-05.org');
    expect(journal).toContain('orgdown://note/reading');

    expect(await screen.findByRole('heading', { name: 'Better notes' })).toBeInTheDocument();
    await waitFor(() => {
      expect(view.state.doc.toString()).toContain('#+TITLE: Better notes');
    });
  });

  it('commits title and subtitle together when focus leaves the title block', async () => {
    const storage = createMemoryStorage({
      'notes/reading.org': [
        '#+TITLE: Reading notes',
        '#+SUBTITLE: First subtitle',
        '',
        '* Notes',
        'body',
      ].join('\n'),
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
    const user = userEvent.setup();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }

    await user.click(await screen.findByRole('button', { name: 'Reading notes' }));
    const title = await screen.findByLabelText('文稿标题');
    const subtitle = await screen.findByLabelText('文稿副标题');
    await user.clear(title);
    await user.type(title, 'Better notes');
    await user.clear(subtitle);
    await user.type(subtitle, 'A clearer subtitle');

    // Clicking away is the ordinary way to finish an inline field. It must
    // commit the same source the editor is showing, not leave the tab and the
    // document on the previous title.
    await user.click(editor);

    const expected = [
      '#+TITLE: Better notes',
      '#+SUBTITLE: A clearer subtitle',
      '',
      '* Notes',
      'body',
    ].join('\n');
    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBe(expected);
    });
    expect(view.state.doc.toString()).toBe(expected);
    expect(await screen.findByRole('heading', { name: 'Better notes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'A clearer subtitle' })).toBeInTheDocument();
  });

  it('adds a subtitle to a note that did not have one', async () => {
    const storage = seed();
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: 'Reading notes' }));
    expect(screen.queryByLabelText('文稿副标题')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '添加副标题' }));
    const subtitle = await screen.findByLabelText('文稿副标题');
    await waitFor(() => expect(subtitle).toHaveFocus());
    await user.type(subtitle, 'A new subtitle{Enter}');

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toBe(
        '#+TITLE: Reading notes\n#+SUBTITLE: A new subtitle\n\nwhat I kept\n',
      );
    });
    expect(screen.getByRole('button', { name: 'A new subtitle' })).toBeInTheDocument();
  });
});

describe('linking to another note while writing', () => {
  it('offers to export the selection, but only once something is selected', async () => {
    seed('一段要导出的文字');
    downloadText.mockClear();
    const user = userEvent.setup();
    renderApp();

    // Nothing selected: the rows are there, and inert.
    await user.click(await screen.findByRole('button', { name: '导出文稿' }));
    expect(screen.getByRole('menuitem', { name: '选中的内容（Markdown）' })).toBeDisabled();
    await user.keyboard('{Escape}');

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');

    await user.click(screen.getByRole('button', { name: '导出文稿' }));
    const row = screen.getByRole('menuitem', { name: '选中的内容（Markdown）' });
    expect(row).toBeEnabled();
    await user.click(row);

    /*
     * What leaves is the selection, named after its own first line — the third
     * scope the specification names, next to the whole note and one section.
     */
    const [fileName, text] = downloadText.mock.calls[0] as [string, string];
    expect(fileName).toBe('一段要导出的文字.md');
    expect(text).toContain('一段要导出的文字');
  });

  /*
   * The same picker the composer has (`F-OE-009`), on the surface where notes
   * are actually written: a note that can point at its neighbours is a note in a
   * second brain rather than a file in a folder.
   */
  const seedForLinks = (): StoragePort => {
    const storage = createMemoryStorage({
      // A heading to link to, and one to arrive at (`F-OE-009`).
      'notes/reading.org': '#+TITLE: Reading notes\n\nwhat I kept\n\n* Summary\nabout it\n',
      'notes/interval-repetition.org': '#+TITLE: 间隔重复\n\n关于间隔重复\n',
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

  it('offers the other notes, and writes the reference on Enter', async () => {
    seedForLinks();
    const user = userEvent.setup();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('see [[重复');

    const menu = await screen.findByRole('list', { name: '链接到文稿' });
    await within(menu).findByRole('button', { name: /间隔重复/ });
    await user.keyboard('{Enter}');

    /*
     * Enter belongs to the picker while it is open, so it writes the link
     * rather than splitting the line — which is why the picker gets the keys
     * before the editor does.
     */
    await waitFor(() => {
      expect(visibleText(editor)).toBe('see [[orgdown://note/interval-repetition][间隔重复]]');
    });
  });

  /** A note with enough headings for the outline to be worth showing. */
  const seedForOutline = (): StoragePort => {
    const storage = createMemoryStorage({
      'notes/reading.org':
        '#+TITLE: Reading notes\n\n* Summary\nabout it\n** Detail\nmore\n* Sources\nlinks\n',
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

  it('shows the outline beside the editor, and follows the caret', async () => {
    const user = userEvent.setup();
    seedForOutline();
    renderAppWithOutline('/notes/reading');

    const editor = await screen.findByLabelText('文稿正文');
    const rail = await screen.findByRole('region', { name: '测试文稿大纲' });
    const outline = await within(rail).findByRole('navigation', { name: '目录' });

    /*
     * The same tree the reading surface shows, beside the writing instead of
     * above it (`ADR-0060`), and it knows which section the caret is in.
     */
    expect(within(outline).getByRole('button', { name: /^Summary/ })).toBeInTheDocument();
    expect(within(outline).getByRole('button', { name: /^Detail/ })).toBeInTheDocument();

    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    const detailLine = view.state.doc.toString().indexOf('** Detail');
    act(() => {
      view.dispatch({ selection: { anchor: detailLine + 3 } });
    });

    await waitFor(() =>
      expect(within(outline).getByRole('button', { name: /^Detail/ })).toHaveAttribute(
        'aria-current',
        /*
         * The row says the reader is *here* in this document, which is what the
         * `location` value of `aria-current` means (R53) — not `page`, which
         * would say the row is the whole document.
         */
        'location',
      ),
    );

    // Choosing a section moves the caret to it and leaves the text alone.
    const before = view.state.doc.toString();
    await user.click(within(outline).getByRole('button', { name: /^Summary/ }));
    await waitFor(() =>
      expect(view.state.selection.main.head).toBe(
        view.state.doc.toString().indexOf('* Summary'),
      ),
    );
    expect(view.state.doc.toString()).toBe(before);
  });

  it('moves the outline highlight with the document in the viewport', async () => {
    seedForOutline();
    renderOutlineInScrollport('/notes/reading');

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }
    const scrollport = screen.getByTestId('outline-scrollport');
    const rail = await screen.findByRole('region', { name: '测试文稿大纲' });
    const outline = await within(rail).findByRole('navigation', { name: '目录' });
    let scrollTop = 0;

    /*
     * Park the caret in the first section first. The caret owns the highlight
     * while it moves; this test is about the separate viewport signal, so it
     * must start from a settled caret and then let scrolling win.
     */
    const summaryStart = view.state.doc.toString().indexOf('* Summary');
    act(() => {
      view.dispatch({ selection: { anchor: summaryStart } });
    });
    await waitFor(() =>
      expect(within(outline).getByRole('button', { name: /^Summary/ })).toHaveAttribute(
        'aria-current',
        'location',
      ),
    );

    /*
     * jsdom has no layout. The section tops stand in for what CodeMirror
     * measures, while the editor's screen top moves as the page is scrolled.
     */
    const lineTop = vi
      .spyOn(EditorView.prototype, 'lineBlockAt')
      .mockImplementation(function (this: EditorView, position: number) {
        const line = this.state.doc.lineAt(position);
        const top = line.text.startsWith('* Summary')
          ? 10
          : line.text.startsWith('** Detail')
            ? 120
            : 340;
        return {
          from: line.from,
          to: line.to,
          top,
          bottom: top + 24,
          height: 24,
          type: 0,
          widget: null,
        } as ReturnType<EditorView['lineBlockAt']>;
      });
    /*
     * The centre lookup reads the blocks CodeMirror has already placed in the
     * viewport. It deliberately does not call `lineBlockAtHeight`, whose
     * `readMeasured()` can force a full measurement and correct the page's
     * scroll while a gesture is still active.
     */
    const viewportBlocks = vi
      .spyOn(EditorView.prototype, 'viewportLineBlocks', 'get')
      .mockImplementation(function (this: EditorView) {
        return ['* Summary', '** Detail', '* Sources'].map((marker, index) => {
          const line = this.state.doc.lineAt(this.state.doc.toString().indexOf(marker));
          const top = [10, 120, 340][index] ?? 0;
          return {
            from: line.from,
            to: line.to,
            top,
            bottom: top + 24,
            height: 24,
            type: 0,
            length: line.length,
            widgetLineBreaks: 0,
            widget: null,
          };
        });
      });
    /*
     * `lineAtScreenY` reads both the content box and CodeMirror's document
     * top. jsdom has neither, so supply them explicitly and let them follow the
     * scrollport. This makes the test exercise the same path as the browser
     * instead of falling back to an unrelated layout branch.
     */
    const documentTop = vi
      .spyOn(EditorView.prototype, 'documentTop', 'get')
      .mockImplementation(() => -scrollTop);
    const contentHeight = vi
      .spyOn(EditorView.prototype, 'contentHeight', 'get')
      .mockReturnValue(1600);
    vi.spyOn(scrollport, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 720,
      bottom: 400,
      width: 720,
      height: 400,
      toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(editor, 'getBoundingClientRect').mockImplementation(
      () =>
        ({
          x: 0,
          y: -scrollTop,
          top: -scrollTop,
          left: 0,
          right: 640,
          bottom: 1600 - scrollTop,
          width: 640,
          height: 1600,
          toJSON: () => ({}),
        }) as DOMRect,
    );

    try {
      fireEvent.scroll(scrollport);
      await waitFor(() =>
        expect(within(outline).getByRole('button', { name: /^Detail/ })).toHaveAttribute(
          'aria-current',
          'location',
        ),
      );

      scrollTop = 220;
      expect(view.documentTop).toBe(-220);
      fireEvent.scroll(scrollport);
      await waitFor(() =>
        expect(within(outline).getByRole('button', { name: /^Sources/ })).toHaveAttribute(
          'aria-current',
          'location',
        ),
      );
    } finally {
      lineTop.mockRestore();
      viewportBlocks.mockRestore();
      documentTop.mockRestore();
      contentHeight.mockRestore();
    }
  });

  it('says the file changed under a draft, and lets the writer choose', async () => {
    const user = userEvent.setup();
    const storage = seedForOutline();
    renderApp('/notes/reading');

    const editor = await screen.findByLabelText('文稿正文');
    /*
     * A draft: the editor owns the text while it is open, and the page holds it
     * in `body`, which is what makes a conflict worth telling somebody about.
     */
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('* Summary\nmy own words\n');

    // Somebody else writes the file (Emacs, a syncing folder): the carrier
    // changes and the watch announces it.
    await storage.writeText(
      'notes/reading.org',
      '#+TITLE: Reading notes\n\n* Summary\nwritten elsewhere\n',
    );
    act(() => {
      markWorkspaceChanged(storage);
      announceExternalChange(1_000);
    });

    /*
     * The draft is not thrown away, so what was missing is the sentence and the
     * two answers (`ADR-0004` §3).
     */
    const banner = await screen.findByRole('region', { name: '外部改动' });
    expect(banner).toHaveTextContent('你的草稿没有被覆盖');

    // Keeping the draft closes the banner and leaves the text alone.
    await user.click(within(banner).getByRole('button', { name: '保留我的草稿' }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: '外部改动' })).not.toBeInTheDocument(),
    );
    expect(editor.textContent).toContain('my own words');
  });

  it('can take the file instead, and the draft goes with it', async () => {
    const user = userEvent.setup();
    const storage = seedForOutline();
    renderApp('/notes/reading');

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('my own words\n');

    await storage.writeText(
      'notes/reading.org',
      '#+TITLE: Reading notes\n\nwritten elsewhere\n',
    );
    act(() => {
      markWorkspaceChanged(storage);
      announceExternalChange(1_000);
    });

    const banner = await screen.findByRole('region', { name: '外部改动' });
    /*
     * The other answer, and the one that leaves something behind: the draft was
     * never saved, so taking the file means letting it go — which is exactly why
     * the choice is the person's and not the application's.
     */
    await user.click(within(banner).getByRole('button', { name: '改用磁盘上的版本' }));

    await waitFor(() => expect(editor.textContent).toContain('written elsewhere'));
    expect(editor.textContent).not.toContain('my own words');
    /*
     * And the file is still the file: taking the disk's version must not save the
     * draft on the way — blur would, which is why the button refuses the blur.
     */
    await expect(storage.readText('notes/reading.org')).resolves.toBe(
      '#+TITLE: Reading notes\n\nwritten elsewhere\n',
    );
  });

  it('never offers the note being written', async () => {
    seedForLinks();
    const user = userEvent.setup();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('see [[');

    const menu = await screen.findByRole('list', { name: '链接到文稿' });
    // A note that links to itself would never show up in anyone's backlinks.
    expect(
      await within(menu).findByRole('button', { name: /间隔重复/ }),
    ).toBeInTheDocument();
    expect(within(menu).queryByRole('button', { name: /Reading notes/ })).not.toBeInTheDocument();
  });

  it('saves the link with the rest of the note', async () => {
    const storage = seedForLinks();
    const user = userEvent.setup();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('see [[间隔');
    const menu = await screen.findByRole('list', { name: '链接到文稿' });
    await within(menu).findByRole('button', { name: /间隔重复/ });
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(editor.textContent).toContain('[[orgdown://note/interval-repetition][间隔重复]]');
    });
    // `Mod` is Ctrl off macOS, which is what jsdom reports.
    await user.keyboard('{Control>}{Enter}{/Control}');

    // The link is a normal edit: it lands in the file like anything else typed.
    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toContain(
        '[[orgdown://note/interval-repetition][间隔重复]]',
      );
    });
  });

  it('shows the section a reference names, and marks it', async () => {
    seedForLinks();
    // This is the route an anchored reference takes (`F-OE-009`).
    renderApp('/notes/reading?section=summary');

    /*
     * Landing at the top of a long note is not landing on the section: the
     * editor is asked to reveal the line the anchor names, and marks it
     * (`ADR-0289`). The caret does not go there — a link into somebody else's
     * document should not start writing at the landing place.
     */
    await waitFor(() => {
      const highlighted = document.querySelector('[data-highlighted="true"]');
      expect(highlighted).not.toBeNull();
      expect(visibleText(highlighted as Element)).toBe('Summary');
    });
    expect(screen.getByLabelText('文稿正文')).toBeInTheDocument();
  });

  /*
   * A section name is the author's words, so it is often not ASCII. The canvas
   * hands its materials back through exactly this address (`ADR-0290`), which
   * makes a Chinese heading the one every real note has.
   */
  it('lands on a section named in Chinese', async () => {
    seed(['* 手上的材料', '  - 间隔重复'].join('\n'));
    renderApp(`/notes/reading?section=${encodeURIComponent('手上的材料')}`);

    await waitFor(() => {
      expect(document.querySelector('[data-highlighted="true"]')).toHaveTextContent('手上的材料');
    });
  });

  it('lands on a named block, which shares the section namespace', async () => {
    /*
     * A `#+NAME:` is a place inside this note, so it resolves through the same
     * fragment as a heading (`ADR-0018`).
     */
    seed(
      [
        '#+NAME: 间隔的那句话',
        '每次"想起来"都在加固那条路径。',
        '',
        '见 ((间隔的那句话))。',
      ].join('\n'),
    );
    renderApp(`/notes/reading?section=${encodeURIComponent('间隔的那句话')}`);

    await waitFor(() => {
      expect(document.querySelector('[data-highlighted="true"]')).toHaveTextContent(
        '每次"想起来"都在加固那条路径。',
      );
    });
  });

  it('goes to the block when the reference in the text is activated', async () => {
    seed(
      ['#+NAME: 间隔的那句话', '每次"想起来"都在加固那条路径。', '', '见 ((间隔的那句话))。'].join(
        '\n',
      ),
    );
    const user = userEvent.setup();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    /*
     * A click in an editor places the caret rather than following what it
     * landed on, so the move from a reference is the chip beside the caret
     * (`ADR-0289`). The reference is the last thing in the document, so the
     * caret is put on it from the end.
     */
    await user.keyboard('{Control>}a{/Control}{ArrowRight}{ArrowLeft}{ArrowLeft}');
    await user.click(await screen.findByRole('button', { name: '跳到这里' }));

    await waitFor(() => {
      expect(document.querySelector('[data-highlighted="true"]')).toHaveTextContent(
        '每次"想起来"都在加固那条路径。',
      );
    });
  });
});

describe('a document is an output', () => {
  it('shows where it came from, and walks back to it', async () => {
    /*
     * The section is written by the application when it assembles a document
     * (`ADR-0021`, `ADR-0027`), so the panel is the reader's proof of what the
     * document was built from — and every source is still where it was written.
     */
    seed(
      ['正文在这里。', '', '来源：', `- [[orgdown://journal/${ENTRY_ID}][09:15 关于间隔重复]]`].join(
        '\n',
      ),
    );
    renderApp();

    const panel = await screen.findByRole('region', { name: '来源' });
    expect(panel).toHaveClass('border-t', 'border-border-toolbar');
    expect(panel).not.toHaveClass('shadow-card');
    expect(panel).not.toHaveClass('bg-quiet-surface');
    expect(within(panel).getByRole('button', { name: '09:15 关于间隔重复' })).toBeInTheDocument();
    const editor = await screen.findByLabelText('文稿正文');
    expect(editor.closest('[data-note-sheet]')).toHaveClass(
      'border-y',
      'border-border-toolbar',
    );
    expect(editor.closest('[data-note-sheet]')).not.toHaveClass('shadow-card');
  });

  it('claims no sources when there are none', async () => {
    seed('只有正文。');
    renderApp();

    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('region', { name: '来源' })).not.toBeInTheDocument();
  });

  it('adds who the document is for in the editable file header source', async () => {
    const storage = seed('#+AUTHOR: San\n\n正文。');
    const user = userEvent.setup();
    renderApp();

    const { editor, view } = await openDocumentInformation(user);
    replaceEditorDocument(
      view,
      ['#+TITLE: Reading notes', '', '#+AUTHOR: San', '#+AUDIENCE: 团队', '正文。'].join(
        '\n',
      ),
    );
    saveEditorOnBlur(editor);

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toContain('#+AUDIENCE: 团队');
    });
    expect(view.state.doc.toString()).toContain('#+AUDIENCE: 团队');
  });

  it('adds the other names the note answers to in the editable file header source', async () => {
    /*
     * `F-OE-009` US4 / `AC-OE-009.5`: an alias is a line in the note's own
     * preamble, so it travels with the file and Emacs ignores it (`ADR-0196`).
     * Both commas are accepted, because a Chinese keyboard produces `，`.
     */
    const storage = seed('#+AUTHOR: San\n\n正文。');
    const user = userEvent.setup();
    renderApp();

    const { editor, view } = await openDocumentInformation(user);
    replaceEditorDocument(
      view,
      [
        '#+TITLE: Reading notes',
        '',
        '#+AUTHOR: San',
        '#+ALIASES: SR, spaced repetition',
        '正文。',
      ].join('\n'),
    );
    saveEditorOnBlur(editor);

    await waitFor(async () => {
      await expect(storage.readText('notes/reading.org')).resolves.toContain(
        '#+ALIASES: SR, spaced repetition',
      );
    });
    expect(view.state.doc.toString()).toContain('#+ALIASES: SR, spaced repetition');
  });

  it('offers the selected text to the chat, and takes it back when the selection goes', async () => {
    seed('第一段要问的话\n\n第二段\n');
    const user = userEvent.setup();
    renderWithChat();

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');

    /*
     * The selection is material the chat may read (`ADR-0026`), and it is shown
     * as a chip before anything is sent — the editor is the only thing that
     * knows where it starts and ends.
     */
    const chips = await screen.findByRole('group', { name: '对话可以读到的东西' });
    expect(
      await within(chips).findByRole('button', { name: /移除上下文：选中的 \d+ 行/ }),
    ).toBeInTheDocument();

    // Collapsing the selection takes the material away again.
    await user.keyboard('{ArrowRight}');

    await waitFor(() => {
      expect(within(chips).queryByRole('button', { name: /选中的 \d+ 行/ })).not.toBeInTheDocument();
    });
  });
});

describe('attachments in a note', () => {
  /** A drop payload shaped the way a browser sends one. */
  const droppedFiles = (...files: readonly File[]) => ({
    files: { length: files.length, item: (index: number) => files[index] ?? null },
    types: ['Files'],
  });

  it('takes a file dropped on the note, and links it where the caret is', async () => {
    /*
     * `F-CI-003` / `ADR-0090`: the browser's own answer to a dropped file is to
     * open it in the tab, which throws away everything unsaved — so the note
     * takes the drop, and the file goes in the way a pasted one does.
     */
    seed('第一段\n');
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.length } });
    });
    await waitFor(() => expect(view.state.selection.main.head).toBe(view.state.doc.length));

    const page = editor.closest('div[class*="min-h-full"]') as HTMLElement;
    const paper = new File(['pages'], 'handout.pdf', { type: 'application/pdf' });

    fireEvent.dragEnter(page, { dataTransfer: droppedFiles() });
    expect(await screen.findByText('松手，就把它们放进这篇文稿')).toBeInTheDocument();

    fireEvent.drop(page, { dataTransfer: droppedFiles(paper) });

    await waitFor(() => {
      expect(view.state.doc.toString()).toMatch(
        /\[\[file:notes\/reading\/assets\/.+\.pdf\]\[handout\.pdf\]\]/,
      );
    });
    expect(screen.queryByText('松手，就把它们放进这篇文稿')).not.toBeInTheDocument();
  });

  it('leaves a drag that carries no files to the editor', async () => {
    seed('第一段\n');
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const page = editor.closest('div[class*="min-h-full"]') as HTMLElement;

    /*
     * Text dragged inside the editor is the editor's own business: `fireEvent`
     * answers `false` when a handler called `preventDefault`, and this one must
     * not have.
     */
    expect(fireEvent.drop(page, { dataTransfer: { files: [], types: ['text/plain'] } })).toBe(true);
  });

  it('says when a dropped file is one the note will not take', async () => {
    /*
     * The same sentence the inbox uses (`F-CI-003`): a gesture that silently
     * does nothing leaves the reader wondering whether it worked at all — and
     * since `ADR-0145` the sentence names the file and the reason rather than
     * restating the rule.
     */
    seed('第一段\n');
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const page = editor.closest('div[class*="min-h-full"]') as HTMLElement;
    const huge = new File([new Uint8Array(1)], 'movie.mov', { type: 'video/quicktime' });
    Object.defineProperty(huge, 'size', { value: 40 * 1024 * 1024 });

    fireEvent.drop(page, { dataTransfer: droppedFiles(huge) });

    expect(await screen.findByRole('status')).toHaveTextContent(
      '没有收下「movie.mov」：太大了（40 MB，上限 25 MB）。',
    );
  });

  it('takes a dropped file while the note is being written, where the caret is', async () => {
    /*
     * A paper dragged onto the page lands in the note, at the caret: there is
     * one surface now, so there is no mode to come back from (`ADR-0289`).
     */
    seed('第一段\n');
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const page = editor.closest('div[class*="min-h-full"]') as HTMLElement;
    fireEvent.drop(page, {
      dataTransfer: droppedFiles(
        new File(['pages'], 'handout.pdf', { type: 'application/pdf' }),
      ),
    });

    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    await waitFor(() => {
      expect(view.state.doc.toString()).toContain('handout.pdf');
    });
  });

  it('opens a paper the note quotes, where it is quoted', async () => {
    /*
     * `F-OE-006` US1 (`ADR-0088`): the file is in the workspace, so the note can
     * show it — the viewer is the browser's own and nothing is fetched.
     */
    const storage = seed('见 [[file:journal/attachments/handout.pdf][讲义]]\n');
    // Attachments are bytes, not text: the repository reads them as files.
    await storage.writeBytes(
      'journal/attachments/handout.pdf',
      new Blob(['pages'], { type: 'application/pdf' }),
    );
    renderApp();

    // The accessible name is the words the note used; the caption keeps the
    // file's own name, which a viewer cannot show. The editor draws the file
    // inline, so a paper is shown while it is being written around.
    const viewer = await screen.findByTitle('讲义');
    expect(viewer.tagName).toBe('IFRAME');
    expect(screen.getByText('讲义 · handout.pdf')).toBeInTheDocument();
  });

  it('does not carry the draft into the note that replaces it', async () => {
    /*
     * The bug the quick switcher exposed (`ADR-0083`): leaving a note saves the
     * draft, and the editor keeps whatever the page hands it. A draft that did
     * not remember which note it was *of* therefore stayed on screen after the
     * address changed — and the next save wrote the old note's text into the new
     * note's file.
     */
    const storage = createMemoryStorage({
      'notes/first.org': '#+TITLE: First\n\nONE\n',
      'notes/second.org': '#+TITLE: Second\n\nTWO\n',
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
    const user = userEvent.setup();
    render(
      <CommandProvider>
          <ChatPanelProvider>
            <MemoryRouter initialEntries={['/notes/first']}>
              <Link to="/notes/second">去第二篇</Link>
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
              </Routes>
            </MemoryRouter>
          </ChatPanelProvider>
      </CommandProvider>,
    );

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    // Type, so there is a draft to be carried.
    act(() => {
      view.dispatch({
        changes: { from: view.state.doc.length, insert: 'DRAFT' },
        selection: { anchor: view.state.doc.length + 5 },
      });
    });

    await user.click(screen.getByRole('link', { name: '去第二篇' }));

    await waitFor(() => expect(view.state.doc.toString()).toContain('TWO'));
    expect(view.state.doc.toString()).not.toContain('DRAFT');
    // The note that was opened is not written over with the note that was left.
    await expect(storage.readText('notes/second.org')).resolves.toBe(
      '#+TITLE: Second\n\nTWO\n',
    );
  });

  it('writes a table from the slash menu, with the caret in its first cell', async () => {
    seed('第一段\n');
    const user = userEvent.setup();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;

    /*
     * The fragment is dispatched rather than typed: what is under test is the
     * menu, and a simulated keystroke into CodeMirror in jsdom drops some of
     * them. Commands are named in ASCII and labelled in Chinese (`/table` /
     * 表格): the name is what a keyboard-only user types, and it survives an IME.
     */
    const at = view.state.doc.length;
    act(() => {
      view.dispatch({
        changes: { from: at, insert: '\n/table' },
        selection: { anchor: at + 7 },
      });
    });

    expect(await screen.findByLabelText('插入元素')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /\/table/ }));

    await waitFor(() => {
      expect(view.state.doc.toString()).toContain('|  |  |\n|---+---|\n|  |  |');
    });
    // The caret is inside the first cell, so the header is what gets typed next.
    expect(view.state.doc.toString().slice(0, view.state.selection.main.head)).toMatch(/\| $/);
  });

  it('asks for a picture, and links the one that is chosen', async () => {
    seed('第一段\n');
    const user = userEvent.setup();
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;

    const at = view.state.doc.length;
    act(() => {
      view.dispatch({
        changes: { from: at, insert: '\n/image' },
        selection: { anchor: at + 7 },
      });
    });

    await user.click(await screen.findByRole('button', { name: /\/image/ }));

    /*
     * The command writes nothing: it takes the fragment away and leaves the
     * caret where the slash was (`ADR-0081`).
     */
    await waitFor(() => {
      expect(view.state.doc.toString()).not.toContain('/image');
    });

    await user.upload(
      screen.getByLabelText('选择要插入的附件'),
      new File(['png'], 'shot.png', { type: 'image/png' }),
    );

    await waitFor(() => {
      expect(view.state.doc.toString()).toMatch(
        /\[\[file:notes\/reading\/assets\/.+\.png\]\[shot\.png\]\]/,
      );
    });
  });

  it('stores a pasted picture and links it where the caret is', async () => {
    seed('第一段\n');
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.length } });
    });

    /*
     * A picture pasted into a note is the same act as one pasted into an entry
     * (`F-CI-002` AC4, `ADR-0080`): the file is written first, and the document
     * gets a link to the copy rather than to whatever was on the clipboard.
     */
    const picture = new File(['png'], 'shot.png', { type: 'image/png' });
    fireEvent.paste(editor, { clipboardData: { files: [picture] } });

    await waitFor(() => {
      expect(view.state.doc.toString()).toMatch(
        /\[\[file:notes\/reading\/assets\/.+\.png\]\[shot\.png\]\]/,
      );
    });
  });

  it('leaves a paste with no files in it to the editor', async () => {
    seed('第一段\n');
    renderApp();

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.length } });
    });

    // Text is the editor's business: the attachment path only answers files.
    fireEvent.paste(editor, {
      clipboardData: { files: [], getData: () => '粘进来的字' },
    });

    await waitFor(() => {
      expect(view.state.doc.toString()).toContain('粘进来的字');
    });
  });

  it('moves the block the caret is in into another note, as one undoable step', async () => {
    /*
     * `F-CI-003` US3.4's manual half: the block leaves the note it was written
     * in and lands at the foot of another. Two files change, so it is two writes
     * and **one** step in the history — an edit a user cannot take back in one
     * press is not an edit they asked for.
     */
    const storage = createMemoryStorage({
      'notes/first.org': '#+TITLE: First\n\n甲。\n\n要走的一段。\n\n丙。\n',
      'notes/second.org': '#+TITLE: Second\n\n乙。\n',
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
    const user = userEvent.setup();
    render(
      <CommandProvider>
          <ChatPanelProvider>
            <MemoryRouter initialEntries={['/notes/first']}>
              <RunCommand id="note.moveBlock" />
              <RunCommand id="note.undo" />
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
              </Routes>
            </MemoryRouter>
          </ChatPanelProvider>
      </CommandProvider>,
    );

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    // The caret goes into the paragraph that is about to travel.
    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.toString().indexOf('要走的一段') } });
    });

    await user.click(screen.getAllByRole('button', { name: '运行命令' })[0] as HTMLElement);
    await user.click(await screen.findByRole('button', { name: /Second/ }));

    await waitFor(async () => {
      await expect(storage.readText('notes/first.org')).resolves.not.toContain('要走的一段');
      await expect(storage.readText('notes/second.org')).resolves.toContain('要走的一段');
    });
    // The gap the block left is not a double blank line nobody asked for.
    await expect(storage.readText('notes/first.org')).resolves.toBe(
      '#+TITLE: First\n\n甲。\n\n丙。\n',
    );

    // One undo puts both files back, because it was one action.
    await user.click(screen.getAllByRole('button', { name: '运行命令' })[1] as HTMLElement);
    await waitFor(async () => {
      await expect(storage.readText('notes/first.org')).resolves.toBe(
        '#+TITLE: First\n\n甲。\n\n要走的一段。\n\n丙。\n',
      );
      await expect(storage.readText('notes/second.org')).resolves.toBe(
        '#+TITLE: Second\n\n乙。\n',
      );
    });
  });

  it('moves every block the selection touches, not only the one under the caret', async () => {
    /*
     * `US-OE-001.5` through the other door (`ADR-0114`): the palette command and
     * the handle ask the same question — "what does this selection mean?" — so
     * picking out three paragraphs and running the command moves three, exactly
     * as dragging one of their handles would.
     */
    const storage = createMemoryStorage({
      'notes/first.org': '#+TITLE: First\n\n甲。\n\n要走的一段。\n\n丙。\n\n丁。\n',
      'notes/second.org': '#+TITLE: Second\n\n乙。\n',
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
    const user = userEvent.setup();
    render(
      <CommandProvider>
          <ChatPanelProvider>
            <MemoryRouter initialEntries={['/notes/first']}>
              <RunCommand id="note.moveBlock" />
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
              </Routes>
            </MemoryRouter>
          </ChatPanelProvider>
      </CommandProvider>,
    );

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    const body = view.state.doc.toString();
    act(() => {
      view.dispatch({
        selection: { anchor: body.indexOf('甲'), head: body.indexOf('丙') + 1 },
      });
    });

    await user.click(screen.getByRole('button', { name: '运行命令' }));
    await user.click(await screen.findByRole('button', { name: /Second/ }));

    await waitFor(async () => {
      // All three paragraphs travelled; only 丁 is left behind.
      await expect(storage.readText('notes/first.org')).resolves.toBe('#+TITLE: First\n\n丁。\n');
      await expect(storage.readText('notes/second.org')).resolves.toBe(
        '#+TITLE: Second\n\n乙。\n\n甲。\n\n要走的一段。\n\n丙。\n',
      );
    });
  });

  it('carries a block to another note when the hand drops it on that note’s tab', async () => {
    /*
     * `F-CI-003` US3.4's drag half (`ADR-0111`): the same move as the command
     * above, said with the hand — pick a block up by its handle and let go over
     * another note's tab. The page is what carries it, so what this test proves
     * is the wiring: the gesture's range (not the caret) reaches
     * `moveBlock`, two files change, and the address stays where the writer was.
     */
    const storage = createMemoryStorage({
      'notes/first.org': '#+TITLE: First\n\n甲。\n\n要走的一段。\n\n丙。\n',
      'notes/second.org': '#+TITLE: Second\n\n乙。\n',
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
    render(
      <CommandProvider>
          <ChatPanelProvider>
            <MemoryRouter initialEntries={['/notes/first']}>
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
              </Routes>
            </MemoryRouter>
          </ChatPanelProvider>
      </CommandProvider>,
    );

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    const shell = view.dom;
    await waitFor(() => expect(shell.querySelectorAll('.cm-org-grip').length).toBe(3));

    // The tab the block is dropped on, drawn the way the strip draws one.
    const tab = document.createElement('li');
    tab.setAttribute('data-org-note-drop', 'second');
    document.body.append(tab);
    document.elementFromPoint = vi.fn(() => tab) as unknown as typeof document.elementFromPoint;
    view.posAtCoords = () => view.state.doc.line(5).from;

    const pointerEvent = (type: string): Event => {
      const event = new MouseEvent(type, { bubbles: true, clientX: 300, clientY: 30 });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      return event;
    };
    const grips = [...shell.querySelectorAll('.cm-org-grip')];
    const pressed = grips[1] as HTMLElement;
    /* Wrapped because the drop writes two files and reports it on the page. */
    await act(async () => {
      pressed.dispatchEvent(pointerEvent('pointerdown'));
      pressed.dispatchEvent(pointerEvent('pointermove'));
      pressed.dispatchEvent(pointerEvent('pointerup'));
    });

    await waitFor(async () => {
      await expect(storage.readText('notes/first.org')).resolves.toBe(
        '#+TITLE: First\n\n甲。\n\n丙。\n',
      );
      await expect(storage.readText('notes/second.org')).resolves.toBe(
        '#+TITLE: Second\n\n乙。\n\n要走的一段。\n',
      );
    });
    // The writer stays where they were: the block left, they did not.
    expect(screen.getByRole('heading', { name: 'First' })).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent('已移到《second》');
  });

  it('copies a block to another note while Option is held', async () => {
    /*
     * `ADR-0112`: holding Option is what makes a drop a copy — Apple's rule, and
     * the reason the source keeps its block. One file is written, so the history
     * has one thing to undo, and the note being written does not change at all.
     */
    const storage = createMemoryStorage({
      'notes/first.org': '#+TITLE: First\n\n甲。\n\n要走的一段。\n\n丙。\n',
      'notes/second.org': '#+TITLE: Second\n\n乙。\n',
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
    render(
      <CommandProvider>
          <ChatPanelProvider>
            <MemoryRouter initialEntries={['/notes/first']}>
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
              </Routes>
            </MemoryRouter>
          </ChatPanelProvider>
      </CommandProvider>,
    );

    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    const shell = view.dom;
    await waitFor(() => expect(shell.querySelectorAll('.cm-org-grip').length).toBe(3));

    const tab = document.createElement('li');
    tab.setAttribute('data-org-note-drop', 'second');
    document.body.append(tab);
    document.elementFromPoint = vi.fn(() => tab) as unknown as typeof document.elementFromPoint;
    view.posAtCoords = () => view.state.doc.line(5).from;

    const pointerEvent = (type: string, alt: boolean): Event => {
      const event = new MouseEvent(type, {
        bubbles: true,
        clientX: 300,
        clientY: 30,
        altKey: alt,
      });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      return event;
    };
    const pressed = [...shell.querySelectorAll('.cm-org-grip')][1] as HTMLElement;
    await act(async () => {
      pressed.dispatchEvent(pointerEvent('pointerdown', true));
      pressed.dispatchEvent(pointerEvent('pointermove', true));
      // The tab says what will happen, which is the one place it can be said.
      expect(tab).toHaveAttribute('data-org-note-drop-over', 'copy');
      pressed.dispatchEvent(pointerEvent('pointerup', true));
    });

    await waitFor(async () => {
      // The source keeps its paragraph; the target gains a copy.
      await expect(storage.readText('notes/first.org')).resolves.toBe(
        '#+TITLE: First\n\n甲。\n\n要走的一段。\n\n丙。\n',
      );
      await expect(storage.readText('notes/second.org')).resolves.toBe(
        '#+TITLE: Second\n\n乙。\n\n要走的一段。\n',
      );
    });
    expect(await screen.findByRole('status')).toHaveTextContent('已复制到《second》');

    delete (document as Partial<Document>).elementFromPoint;
    tab.remove();
  });

  it('opens another note beside the writing, read-only and closable', async () => {
    /*
     * `F-OE-005` US2's first slice: a writer wants to *look at* another note —
     * a reference, an earlier draft, the note this one answers — while writing.
     * It is a reading surface on purpose: two editable documents on one page
     * would be two autosaves and two undo histories competing for the keyboard.
     */
    const storage = createMemoryStorage({
      'notes/first.org': '#+TITLE: First\n\n甲。\n',
      'notes/second.org': '#+TITLE: Second\n\n乙的正文。\n',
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
    const user = userEvent.setup();
    render(
      <CommandProvider>
          <ChatPanelProvider>
            <MemoryRouter initialEntries={['/notes/first']}>
              <RunCommand id="note.openBeside" />
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
              </Routes>
            </MemoryRouter>
          </ChatPanelProvider>
      </CommandProvider>,
    );

    await screen.findByLabelText('文稿正文');
    await user.click(screen.getByRole('button', { name: '运行命令' }));
    await user.click(await screen.findByRole('button', { name: /Second/ }));

    const side = await screen.findByRole('complementary', { name: '右栏' });
    expect(side).toHaveTextContent('Second');
    expect(side).toHaveTextContent('乙的正文。');
    // The note being written is untouched, and the pane is not an editor.
    expect(within(side).queryByLabelText('文稿正文')).not.toBeInTheDocument();

    await user.click(within(side).getByRole('button', { name: '关掉右栏' }));
    expect(screen.queryByRole('complementary', { name: '右栏' })).not.toBeInTheDocument();
  });

  it('writes the second column into the address, so it survives a reload', async () => {
    /*
     * `ADR-0172`: a second column that disappears when the page reloads is a
     * column nobody trusts. The pane's note lives in the address the way a
     * search's question does — so reloading keeps it, and `?side=间隔重复` is a
     * link that opens two notes side by side.
     */
    const storage = createMemoryStorage({
      'notes/first.org': '#+TITLE: First\n\n甲。\n',
      'notes/second.org': '#+TITLE: Second\n\n乙的正文。\n',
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
    const user = userEvent.setup();
    /*
     * `MemoryRouter` keeps the address to itself, so where it went is read from
     * the router rather than from `window.location` — the same path a reload
     * would take, since a reload is a mount at the address.
     */
    const where = { search: '' };
    const LocationProbe = () => {
      where.search = useLocation().search;
      return null;
    };
    render(
      <CommandProvider>
          <ChatPanelProvider>
            <MemoryRouter initialEntries={['/notes/first']}>
              <RunCommand id="note.openBeside" />
              <LocationProbe />
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
              </Routes>
            </MemoryRouter>
          </ChatPanelProvider>
      </CommandProvider>,
    );

    await screen.findByLabelText('文稿正文');
    await user.click(screen.getByRole('button', { name: '运行命令' }));
    await user.click(await screen.findByRole('button', { name: /Second/ }));

    await screen.findByRole('complementary', { name: '右栏' });
    // The address says which note is beside this one.
    expect(where.search).toContain('side=second');
  });

  it('draws the pane a link asked for, and says when the note is not there', async () => {
    const storage = createMemoryStorage({ 'notes/first.org': '#+TITLE: First\n\n甲。\n' });
    workspaceRef.current = {
      storage,
      status: 'memory',
      isSovereign: false,
      canConnectDirectory: false,
      settings: { journalGranularity: 'weekly' },
      connectDirectory: async () => false,
      updateSettings: async () => undefined,
    };
    renderApp('/notes/first?side=没有这一篇');

    const side = await screen.findByRole('complementary', { name: '右栏' });
    expect(side).toHaveTextContent('工作区里没有这一篇');
    // And there is a way out of it.
    expect(within(side).getByRole('button', { name: '关掉右栏' })).toBeInTheDocument();
  });
});

/**
 * The note page with a window the test can watch (`F-OE-005` US-OE-005.8).
 *
 * The tab strip is a provider above the routes, so a page that is only about
 * one document is still a page that opens one — pinning, renaming and deleting
 * all happen here and all of them are facts about the strip.
 *
 * @param host - What the window already holds.
 * @returns The host the page was given.
 */
const renderWithDocuments = (host: Partial<OpenDocumentsHost> = {}): OpenDocumentsHost => {
  const value: OpenDocumentsHost = {
    tabs: ['reading'],
    active: 'reading',
    pinned: [],
    recentlyClosed: [],
    remember: vi.fn(),
    close: vi.fn(() => null),
    togglePin: vi.fn(),
    move: vi.fn(),
    closeOthers: vi.fn(() => null),
    closeAll: vi.fn(() => null),
    reopenClosed: vi.fn(() => null),
    rename: vi.fn(),
    forget: vi.fn(),
    ...host,
  };
  render(
    <CommandProvider>
        <ChatPanelProvider>
          <OpenDocumentsContext.Provider value={value}>
            <MemoryRouter initialEntries={['/notes/reading']}>
              <Routes>
                <Route path="/notes/:slug" element={<NotePage />} />
                <Route path="/notes" element={<NotesPage />} />
              </Routes>
            </MemoryRouter>
          </OpenDocumentsContext.Provider>
        </ChatPanelProvider>
    </CommandProvider>,
  );
  return value;
};

describe('keeping a note at hand', () => {
  it('keeps the tab and pin on the stable note when its display title changes', async () => {
    const storage = seed();
    const user = userEvent.setup();
    const documents = renderWithDocuments({ pinned: ['reading'] });

    await user.click(await screen.findByRole('button', { name: 'Reading notes' }));
    const title = await screen.findByLabelText('文稿标题');
    await user.clear(title);
    await user.type(title, 'Better notes{Enter}');

    // A tab and a pin address the stable note, not its display title.
    await waitFor(() => {
      expect(documents.rename).not.toHaveBeenCalled();
    });
    await expect(storage.readText('notes/reading.org')).resolves.toContain(
      '#+TITLE: Better notes',
    );
  });

  it('forgets the tab and the pin when the note is deleted', async () => {
    seed();
    const user = userEvent.setup();
    const documents = renderWithDocuments({ pinned: ['reading'] });

    await screen.findByRole('heading', { name: 'Reading notes' });
    await openNoteActions(user);
    await user.click(screen.getByRole('menuitem', { name: '删除文稿' }));
    await user.click(await screen.findByRole('button', { name: '确认删除' }));

    // A favourite that opens nothing is the one thing a favourite list must not
    // hold, so the pin goes with the file.
    await waitFor(() => {
      expect(documents.forget).toHaveBeenCalledWith('reading');
    });
  });
});

describe('one note, one reading', () => {
  it('does not offer a canvas switch on the document surface', async () => {
    seed(['* Detail', 'the part being read'].join('\n'));
    renderApp('/notes/reading?section=Detail');

    expect(await screen.findByLabelText('文稿正文')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: '文稿视图' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '画布' })).not.toBeInTheDocument();
  });
});

describe('a note that is still opening', () => {
  /**
   * Seeds a note whose file does not answer until the test releases it.
   *
   * @param noteBody - Body for the note once the read is allowed to finish.
   * @returns The release callback for the pending read.
   */
  const seedDeferredNote = (noteBody = 'what I kept'): (() => void) => {
    const base = seed(noteBody);
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pending: StoragePort = {
      ...base,
      readText: async (path) => {
        if (path === 'notes/reading.org') {
          await gate;
        }
        return base.readText(path);
      },
    };
    if (workspaceRef.current === null) {
      throw new Error('The seed must establish a workspace.');
    }
    workspaceRef.current = { ...workspaceRef.current, storage: pending };
    return () => release?.();
  };

  it('does not flash a placeholder when the note is already available', async () => {
    seed();
    renderApp();

    // The first paint keeps the direct path: no placeholder before 120 ms.
    expect(document.querySelector('[data-note-opening-skeleton]')).toBeNull();
    await screen.findByLabelText('文稿正文');
    expect(document.querySelector('[data-note-opening-skeleton]')).toBeNull();
  });

  it('shows the document shape while a slow read is still running', async () => {
    const release = seedDeferredNote();
    renderApp();

    expect(document.querySelector('[data-note-opening-skeleton]')).toBeNull();
    await waitFor(
      () => {
        expect(document.querySelector('[data-note-opening-skeleton]')).not.toBeNull();
      },
      { timeout: 1000 },
    );

    const skeleton = document.querySelector('[data-note-opening-skeleton]');
    expect(skeleton).toHaveAttribute('aria-busy', 'true');
    expect(skeleton?.querySelectorAll('[data-note-opening-line]')).toHaveLength(10);
    expect(screen.getByText('正在打开文稿')).toHaveClass('sr-only');

    // The wait is real, so it is named rather than turned into a percentage.
    expect(
      await screen.findByText('正在打开文稿…', undefined, { timeout: 2000 }),
    ).toBeInTheDocument();

    await act(async () => {
      release();
    });

    await screen.findByLabelText('文稿正文');
    expect(document.querySelector('[data-note-opening-skeleton]')).toBeNull();
  });

  it('does not call a provisionally empty workspace a missing note', async () => {
    /*
     * The workspace starts on an empty provisional carrier while the real one
     * is being opened. Its `null` is not an answer about the note: saying the
     * note is missing there would turn startup into a false report.
     */
    const provisional = createMemoryStorage();
    workspaceRef.current = {
      storage: provisional,
      status: 'resolving',
      isSovereign: false,
      canConnectDirectory: false,
      settings: { journalGranularity: 'weekly' },
      connectDirectory: async () => false,
      updateSettings: async () => undefined,
    };
    renderApp();

    await waitFor(
      () => {
        expect(document.querySelector('[data-note-opening-skeleton]')).not.toBeNull();
      },
      { timeout: 1000 },
    );
    expect(screen.queryByText(/还没有这篇文稿/u)).not.toBeInTheDocument();
  });
});
