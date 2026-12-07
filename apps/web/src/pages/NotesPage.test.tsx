import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import {
  OpenDocumentsContext,
  type OpenDocumentsHost,
} from '@/features/open-documents';
import NotesPage from './NotesPage';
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
 * Points the pages at a workspace seeded with the given files.
 * @param files - Workspace files by path.
 * @param settings - Workspace settings to start from.
 * @returns The storage, so a test can read what was written.
 */
const useWorkspaceWith = (
  files: Record<string, string | Blob> = {},
  settings: Partial<Workspace['settings']> = {},
): Workspace['storage'] => {
  const storage = createMemoryStorage(files);
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', ...settings },
    connectDirectory: async () => false,
    updateSettings: vi.fn(async () => undefined),
  };
  return storage;
};

/**
 * Points the pages at a workspace backed by a storage that is already set up.
 *
 * The counterpart of {@link useWorkspaceWith} for tests that have to write
 * through the carrier first — a time only exists on something this session
 * wrote (`ADR-0020`).
 *
 * @param storage - Carrier to use.
 * @param settings - Workspace settings to start from.
 */
const useWorkspaceStorage = (
  storage: Workspace['storage'],
  settings: Partial<Workspace['settings']> = {},
): void => {
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', ...settings },
    connectDirectory: async () => false,
    updateSettings: vi.fn(async () => undefined),
  };
};

/**
 * The notes list, with a window around it.
 *
 * The list asks the window which notes the workspace pins (`US-OE-005.8`), so
 * the strip's host is the thing that decides whether the 「固定」 group exists.
 *
 * @param host - What the window already holds.
 * @returns The host the page was given.
 */
const renderNotes = (
  host: Partial<OpenDocumentsHost> = {},
  initialEntry = '/notes',
): OpenDocumentsHost => {
  const value: OpenDocumentsHost = {
    tabs: [],
    active: null,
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
      <OpenDocumentsContext.Provider value={value}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
      </OpenDocumentsContext.Provider>
    </CommandProvider>,
  );
  return value;
};

/**
 * Writes a note file.
 * @param title - Note title.
 * @param body - Note body.
 * @returns The file contents.
 */
const noteFile = (title: string, body: string): string => `#+TITLE: ${title}\n\n${body}\n`;

/** The stable bundle paths this workspace has created. */
const createdNotePaths = async (storage: Workspace['storage']): Promise<readonly string[]> =>
  (await storage.list('notes')).filter((path) =>
    /^notes\/\d{4}-\d{2}-\d{2}\/[^/]+\/[^/]+\.org$/u.test(path),
  );

/** Reads every note created as a stable bundle. */
const readCreatedNotes = async (
  storage: Workspace['storage'],
): Promise<ReadonlyMap<string, string>> => {
  const paths = await createdNotePaths(storage);
  const entries = await Promise.all(
    paths.map(async (path) => [path, (await storage.readText(path)) ?? ''] as const),
  );
  return new Map(entries);
};

/** Opens the one menu that now owns view and file commands. */
const openViewMenu = async (): Promise<void> => {
  fireEvent.click(await screen.findByRole('button', { name: '视图与排序' }));
  await screen.findByRole('menu', { name: '视图与排序' });
};

describe('NotesPage', () => {
  it('puts the caret in the title when the window rail asks for a new document', async () => {
    useWorkspaceWith();
    renderNotes({}, '/notes?new=1');

    const input = await screen.findByLabelText('新文稿标题');
    await waitFor(() => expect(input).toHaveFocus());
  });

  /**
   * A workspace whose notes were written at known times.
   *
   * The times come from the carrier (`ADR-0020`), so they are planted by
   * writing through the storage the page will read: a seeded file is exactly
   * the file a carrier cannot stamp.
   *
   * @returns The storage, with `alpha` written before `zeta`.
   */
  /**
   * A workspace whose notes were written at known times.
   * @param extra - Further files to plant beside them.
   * @returns The carrier.
   */
  const storageWithTimes = async (
    extra: Record<string, string> = {},
  ): Promise<Workspace['storage']> => {
    let clock = 1_700_000_000_000;
    const storage = createMemoryStorage({ ...extra }, () => (clock += 1_000));
    await storage.writeText('notes/alpha.org', noteFile('Alpha', 'written first'));
    await storage.writeText('notes/zeta.org', noteFile('Zeta', 'written later'));
    return storage;
  };

  /** The titles in the order the list is showing them. */
  const shownTitles = (): readonly (string | null)[] =>
    screen
      .getAllByRole('link', { name: /^(Alpha|Zeta)$/ })
      // The row's name is the note's name; the preview under it is what the eye
      // gets, and it is not part of the link's name (`ADR-0144`).
      .map((link) => link.getAttribute('aria-label'));

  it('orders the notes by name by default', async () => {
    useWorkspaceStorage(await storageWithTimes());
    renderNotes();
    await screen.findByRole('link', { name: 'Alpha' });

    expect(shownTitles()).toEqual(['Alpha', 'Zeta']);
    await openViewMenu();
    expect(screen.getByRole('menuitemradio', { name: '按标题排序' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('names a file in notes/ that is not a note', async () => {
    /*
     * A note is `notes/<name>.org`, so a `.md` beside them is invisible to every
     * view — and invisible has to be said, or the application is hiding a file
     * that exists (`ADR-0188`, `ADR-0002`).
     */
    useWorkspaceStorage(
      await storageWithTimes({ 'notes/草稿.md': '# 从别处拷来的一份草稿\n' }),
    );
    renderNotes();
    await screen.findByRole('link', { name: 'Alpha' });

    expect(await screen.findByRole('status')).toHaveTextContent(
      '文稿目录里还有 1 个文件这里读不了：notes/草稿.md',
    );
    expect(screen.getByRole('status')).toHaveTextContent('文稿是 notes/<名字>.org');
  });

  it('orders by what was touched last when the workspace asks for it', async () => {
    useWorkspaceStorage(await storageWithTimes(), { notesSort: 'recent' });
    renderNotes();
    await screen.findByRole('link', { name: 'Zeta' });

    // Zeta was written later, so it leads a list that otherwise starts with A.
    await waitFor(() => expect(shownTitles()).toEqual(['Zeta', 'Alpha']));
    await openViewMenu();
    expect(screen.getByRole('menuitemradio', { name: '按最近更新排序' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('keeps the order the user picks with the workspace', async () => {
    useWorkspaceStorage(await storageWithTimes());
    const user = userEvent.setup();
    renderNotes();
    await screen.findByRole('link', { name: 'Alpha' });

    await openViewMenu();
    await user.click(screen.getByRole('menuitemradio', { name: '按最近更新排序' }));

    // The choice belongs to the folder, like the layout: the same notes on
    // another machine open the way they were left (`F-OE-005`).
    expect(workspaceRef.current?.updateSettings).toHaveBeenCalledWith({ notesSort: 'recent' });
  });

  it('does not add a second search inside the work card', async () => {
    useWorkspaceWith({
      'notes/reading.org': noteFile('Reading notes', '间隔重复比死记硬背省时间'),
    });
    renderNotes();
    await screen.findByRole('link', { name: 'Reading notes' });

    expect(screen.queryByLabelText('筛选文稿')).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('keeps the remaining filters on demand on a narrow surface', async () => {
    useWorkspaceWith({
      'notes/reading.org': noteFile('Reading notes', 'about it #reading'),
    });
    const user = userEvent.setup();
    renderNotes();
    await screen.findByRole('link', { name: 'Reading notes' });

    const toggle = screen.getByRole('button', { name: '筛选' });
    const controls = document.getElementById('notes-filter-controls');

    expect(controls).not.toBeNull();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'notes-filter-controls');
    expect(controls).toHaveClass('hidden', 'sm:block');

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(controls).toHaveClass('block');
    expect(within(controls as HTMLElement).getByRole('group', { name: '按标签筛选' })).toBeInTheDocument();
  });

  it('filters by tag, and asks for less with every chip', async () => {
    useWorkspaceWith({
      'notes/reading.org': noteFile('Reading notes', 'about it #reading'),
      'notes/plan.org': noteFile('Plan', 'ship it #work'),
      'notes/retro.org': noteFile('Retro', 'what went well #work #reading'),
    });
    const user = userEvent.setup();
    renderNotes();
    await screen.findByRole('link', { name: 'Reading notes' });

    const chips = await screen.findByRole('group', { name: '按标签筛选' });
    await user.click(within(chips).getByRole('button', { name: /#work/ }));

    expect(screen.getByRole('link', { name: 'Plan' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retro' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Reading notes' })).not.toBeInTheDocument();

    // A second tag is a person asking for less: both tags, not either.
    await user.click(within(chips).getByRole('button', { name: /#reading/ }));

    expect(screen.getByRole('link', { name: 'Retro' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Plan' })).not.toBeInTheDocument();
  });

  it('keeps the common tag filters compact and preserves a chosen hidden tag', async () => {
    useWorkspaceWith({
      'notes/one.org': noteFile('One', '#alpha #beta'),
      'notes/two.org': noteFile('Two', '#gamma #delta'),
      'notes/three.org': noteFile('Three', '#epsilon #zeta'),
    });
    const user = userEvent.setup();
    renderNotes();
    await screen.findByRole('link', { name: 'One' });

    const chips = await screen.findByRole('group', { name: '按标签筛选' });
    expect(within(chips).queryByRole('button', { name: /#zeta/ })).not.toBeInTheDocument();

    const more = within(chips).getByRole('button', { name: /更多筛选/ });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await user.click(more);

    const zeta = within(chips).getByRole('button', { name: /#zeta/ });
    await user.click(zeta);
    await user.click(within(chips).getByRole('button', { name: '收起筛选' }));

    /*
     * Collapsing removes the long tail, never the active constraint: the list
     * is still narrowed, so the tag doing the narrowing stays on screen.
     */
    expect(within(chips).getByRole('button', { name: /#zeta/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // With the only hidden tag now chosen, there is no lower-frequency
    // vocabulary left to disclose.
    expect(within(chips).queryByRole('button', { name: /更多筛选/ })).not.toBeInTheDocument();
  });

  it('narrows to one state, and lets the same chip clear it again', async () => {
    useWorkspaceWith({
      'notes/draft.org': '#+TITLE: Draft\n#+STATUS: draft\n\nbody\n',
      'notes/done.org': '#+TITLE: Done\n#+STATUS: published\n\nbody\n',
      'notes/plain.org': noteFile('Plain', 'no state here'),
    });
    const user = userEvent.setup();
    renderNotes();
    await screen.findByRole('link', { name: /Draft/ });

    /*
     * One state at a time: "show me the drafts" is a singular question, and a
     * document that declares nothing is its own bucket rather than a draft
     * (`ADR-0027`).
     */
    const chips = await screen.findByRole('group', { name: '按状态筛选' });
    await user.click(within(chips).getByRole('button', { name: /^草稿/ }));

    expect(screen.getByRole('link', { name: /Draft/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Done/ })).not.toBeInTheDocument();
    expect(screen.getByText('1 / 3 篇')).toBeInTheDocument();

    // Picking the chosen state again puts everything back.
    await user.click(within(chips).getByRole('button', { name: /^草稿/ }));

    expect(screen.getByRole('link', { name: /Done/ })).toBeInTheDocument();
  });

  it('says when nothing matches, and clears the filters', async () => {
    useWorkspaceWith({
      'notes/plan.org': noteFile('Plan', 'ship it #work'),
      'notes/reading.org': noteFile('Reading', 'read it #reading'),
    });
    const user = userEvent.setup();
    renderNotes();
    await screen.findByRole('link', { name: 'Plan' });

    const tags = await screen.findByRole('group', { name: '按标签筛选' });
    await user.click(within(tags).getByRole('button', { name: /#work/u }));
    await user.click(within(tags).getByRole('button', { name: /#reading/u }));

    expect(screen.getByText(/没有匹配的文稿/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '清空筛选' }));

    expect(screen.getByRole('link', { name: 'Plan' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reading' })).toBeInTheDocument();
  });

  it('reads a note as a document, attachments and all', async () => {
    const user = userEvent.setup();
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:note-image'),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });

    useWorkspaceWith({
      'notes/reading.org': noteFile(
        'Reading notes',
        [
          '[[file:journal/attachments/photo.png][photo.png]]',
          '',
          '间隔重复比死记硬背省时间 #reading',
          '- [ ] 整理成一段话',
        ].join('\n'),
      ),
      'journal/attachments/photo.png': new Blob([new Uint8Array([1, 2, 3])], {
        type: 'image/png',
      }),
    });
    renderNotes();
    await user.click(await screen.findByRole('link', { name: 'Reading notes' }));

    /*
     * The complete source starts with the folded title, so the caret initially
     * rests in the preamble and the body's first line is drawn (`ADR-0330`).
     * Putting the caret on the attachment's line reveals its source instead.
     */
    const editor = await screen.findByLabelText('文稿正文');
    expect(await screen.findByRole('img', { name: 'photo.png' })).toBeInTheDocument();

    // jsdom cannot measure a caret, so the move is made on the view itself.
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.line(3).from } });
    });
    await waitFor(() => expect(screen.queryByRole('img')).not.toBeInTheDocument());

    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.length } });
    });

    // What is in the note is drawn: an attachment is an image, not a link.
    expect(await screen.findByRole('img', { name: 'photo.png' })).toHaveAttribute(
      'src',
      'blob:note-image',
    );
    expect(screen.getByText(/间隔重复比死记硬背省时间/)).toBeInTheDocument();

    // And a checkbox can be ticked where it is drawn, which edits the file.
    await user.click(screen.getByRole('checkbox', { name: '切换任务状态' }));

    await waitFor(async () => {
      await expect(
        workspaceRef.current?.storage.readText('notes/reading.org'),
      ).resolves.toContain('- [X] 整理成一段话');
    });
  });

  it('reads a picture beside a bundled note, not only at the workspace root', async () => {
    const user = userEvent.setup();
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:bundle-image'),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });

    const id = '20260101-120000-1';
    useWorkspaceWith({
      [`notes/2026-01-01/${id}/${id}.org`]: noteFile(
        'Bundled note',
        '[[file:screenshot.png][screenshot.png]]\n\nText below the picture.',
      ),
      [`notes/2026-01-01/${id}/screenshot.png`]: new Blob([new Uint8Array([1, 2, 3])], {
        type: 'image/png',
      }),
    });
    renderNotes();
    await user.click(await screen.findByRole('link', { name: 'Bundled note' }));

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    const view = EditorView.findFromDOM(editor as HTMLElement)!;
    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.length } });
    });

    expect(await screen.findByRole('img', { name: 'screenshot.png' })).toHaveAttribute(
      'src',
      'blob:bundle-image',
    );
  });

  it('opens as a list, and remembers the layout the user picks', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/reading.org': noteFile('Reading notes', '正文'),
    });
    renderNotes();

    // The list is about finding a note by name: a title, nothing else.
    const row = await screen.findByRole('link', { name: 'Reading notes' });
    expect(row).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    /*
     * The notes index is navigation on the window stage, not content inside a
     * work card. Each entry is therefore its own compact raised surface.
     */
    expect(row).toHaveAttribute('data-note-surface', 'list');
    expect(row).toHaveClass(
      'rounded-card',
      'bg-bg-content/90',
      'shadow-card',
      'hover:shadow-card-hover',
      'duration-standard',
    );
    expect(row.closest('li')).not.toHaveClass('border-b');

    await openViewMenu();
    await user.click(screen.getByRole('menuitemradio', { name: '网格布局' }));

    // The choice belongs to the workspace, not to this visit.
    await waitFor(() => {
      expect(workspaceRef.current?.updateSettings).toHaveBeenCalledWith({ notesLayout: 'grid' });
    });
  });

  it('switches layout immediately while the setting is still being written', async () => {
    const storage = createMemoryStorage({
      'notes/alpha.org': noteFile('Alpha', 'first'),
      'notes/zeta.org': noteFile('Zeta', 'later'),
    });
    const list = vi.spyOn(storage, 'list');
    useWorkspaceStorage(storage);

    const pendingWrite = vi.fn(() => new Promise<void>(() => undefined));
    if (workspaceRef.current !== null) {
      workspaceRef.current = { ...workspaceRef.current, updateSettings: pendingWrite };
    }

    const user = userEvent.setup();
    renderNotes();

    expect(await screen.findByRole('link', { name: /^Alpha/ })).toHaveAttribute(
      'data-note-surface',
      'list',
    );
    const readsBeforeSwitch = list.mock.calls.length;

    await openViewMenu();
    await user.click(screen.getByRole('menuitemradio', { name: '网格布局' }));
    expect(await screen.findByRole('link', { name: /^Alpha/ })).toHaveAttribute(
      'data-note-surface',
      'card',
    );

    await openViewMenu();
    await user.click(screen.getByRole('menuitemradio', { name: '列表布局' }));
    expect(await screen.findByRole('link', { name: /^Alpha/ })).toHaveAttribute(
      'data-note-surface',
      'list',
    );

    expect(pendingWrite).toHaveBeenNthCalledWith(1, { notesLayout: 'grid' });
    expect(pendingWrite).toHaveBeenNthCalledWith(2, { notesLayout: 'list' });
    // Changing how the same data is drawn is not a reason to read it again.
    expect(list).toHaveBeenCalledTimes(readsBeforeSwitch);
  });

  it('shows the feed the workspace was left in, with covers and opening words', async () => {
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:orgdown-cover'),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });

    useWorkspaceWith(
      {
        'notes/reading.org': noteFile(
          'Reading notes',
          [
            '[[file:journal/attachments/cover.png][cover.png]]',
            '间隔重复比死记硬背省时间 #reading',
          ].join('\n'),
        ),
        'journal/attachments/cover.png': new Blob([new Uint8Array([1, 2, 3])], {
          type: 'image/png',
        }),
      },
      { notesLayout: 'grid' },
    );
    renderNotes();

    await openViewMenu();
    expect(screen.getByRole('menuitemradio', { name: '网格布局' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    const cover = await screen.findByRole('img', { name: 'Reading notes' });
    expect(cover).toHaveAttribute('src', 'blob:orgdown-cover');
    expect(screen.getByText(/间隔重复比死记硬背省时间/)).toBeInTheDocument();
    // Scoped to the feed entry: the filter row offers the same tag as a chip.
    const card = cover.closest('a') ?? document.body;
    expect(card).toHaveAttribute('data-note-surface', 'card');
    /*
     * A grid entry is one of the independent cards that replace the work card
     * on this route.
     */
    expect(card).toHaveClass(
      'rounded-card',
      'bg-bg-content/90',
      'shadow-card',
      'hover:shadow-card-hover',
      'duration-standard',
    );
    expect(card).not.toHaveClass('bg-panel-surface');
    expect(within(card).getByText('#reading')).toBeInTheDocument();
    expect(screen.getByText(/\d+ 字/)).toBeInTheDocument();
  });

  it('keeps a note without a picture as a text-first feed entry', async () => {
    useWorkspaceWith({ 'notes/plain.org': noteFile('Plain note', '只有文字') }, {
      notesLayout: 'grid',
    });
    renderNotes();

    const card = await screen.findByRole('link', { name: /Plain note/ });
    // No image to show, no placeholder block, and no hole where one would be.
    expect(card).toHaveTextContent('P');
    expect(card).toHaveClass('bg-bg-content/90', 'shadow-card');
    expect(card).not.toHaveClass('bg-panel-surface');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('starts empty and explains how to begin', async () => {
    useWorkspaceWith();
    renderNotes();

    expect(await screen.findByText(/还没有文稿/)).toBeInTheDocument();
  });

  it('keeps one accessible destination heading without a second title row', async () => {
    useWorkspaceWith({ 'notes/alpha.org': noteFile('Alpha', 'written') });
    renderNotes();

    /*
     * The permanent work tab names the destination in the window. The page
     * keeps one heading in the accessibility tree, but does not paint the same
     * name again inside the paper.
     */
    const identity = await screen.findByRole('heading', { level: 1, name: '文稿' });
    expect(identity).toHaveClass('sr-only');
    expect(identity).toHaveAttribute('data-page-identity');
    expect(identity.closest('header')).toBeNull();
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    expect(document.querySelector('[data-page-toolbar-content]')).toHaveClass(
      'flex-wrap',
    );
    expect(screen.getByRole('button', { name: '视图与排序' })).toBeInTheDocument();
  });

  it('asks a template for its blanks when a note starts from one', async () => {
    /*
     * `ADR-0195`: a template may ask. The questions come **before** the note
     * exists, so cancelling leaves the title in the box instead of creating the
     * empty note the user was trying to avoid — and an answer goes into the
     * body the note is created with, in the template's own order.
     */
    const user = userEvent.setup();
    const storage = useWorkspaceWith({
      '.orgdown/templates/会议.org': '* %^{主题}\n记录人：%^{记录人|我}\n',
    });
    renderNotes();

    const chooser = await screen.findByLabelText('新建文稿用的模板');
    await user.selectOptions(chooser, '.orgdown/templates/会议.org');
    await user.type(screen.getByLabelText('新文稿标题'), '周会{Enter}');

    // The second question has a default, and the field starts at it.
    expect(await screen.findByLabelText('记录人')).toHaveValue('我');
    expect(await createdNotePaths(storage)).toHaveLength(0);

    await user.type(screen.getByLabelText('主题'), '排期');
    await user.click(screen.getByRole('button', { name: '创建' }));

    await waitFor(async () => {
      const notes = [...(await readCreatedNotes(storage)).values()];
      expect(notes).toHaveLength(1);
      expect(notes[0]).toContain('* 排期');
      expect(notes[0]).toContain('记录人：我');
    });
  });

  it('creates nothing when the blanks are cancelled', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWith({
      '.orgdown/templates/会议.org': '* %^{主题}\n',
    });
    renderNotes();

    await user.selectOptions(
      await screen.findByLabelText('新建文稿用的模板'),
      '.orgdown/templates/会议.org',
    );
    await user.type(screen.getByLabelText('新文稿标题'), '周会{Enter}');
    await user.click(await screen.findByRole('button', { name: '取消' }));

    // Nothing was created, and the title is still there to press Enter on again.
    expect(await createdNotePaths(storage)).toHaveLength(0);
    expect(screen.getByLabelText('新文稿标题')).toHaveValue('周会');
  });

  it('creates a note from a title and opens it', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWith();
    renderNotes();

    const input = await screen.findByLabelText('新文稿标题');
    /*
     * A page field owns its quiet resting material and has no focus surface of
     * its own; the caret is the editing state.
     */
    expect(input.closest('[data-field]')).toHaveClass(
      'rounded-control',
      'border-border-subtle',
      'items-center',
      'bg-bg-content/60',
    );
    expect(input.closest('[data-field]')?.parentElement).not.toHaveClass('border-b');
    await user.click(input);
    await user.type(input, 'Reading notes{Enter}');

    // Navigating to the note is the confirmation that it exists.
    /*
     * The destination can remount once while its file is first read. Assert the
     * heading in a polling callback so a node captured just before that remount
     * cannot become detached between `findByRole` and `toBeInTheDocument`.
     */
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Reading notes' })).toBeInTheDocument(),
    );
    await waitFor(async () => {
      const paths = await createdNotePaths(storage);
      expect(paths).toHaveLength(1);
      await expect(storage.readText(paths[0] as string)).resolves.toContain(
        '#+TITLE: Reading notes',
      );
    });
    // A note the application makes opens as a draft (`ADR-0027`): "how far
    // along is this?" is a question every output raises, and the answer is one
    // line in the file the user owns.
    const created = await createdNotePaths(storage);
    await expect(storage.readText(created[0] as string)).resolves.toContain('#+STATUS: draft');
  });

  it('lists notes by title and opens one', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/apple.org': '#+TITLE: Apple\n\nfirst\n',
      'notes/zebra.org': '#+TITLE: Zebra\n',
    });
    renderNotes();

    const links = await screen.findAllByRole('link', { name: /^(Apple|Zebra)$/ });
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual(['Apple', 'Zebra']);
    // The row says what is in the note, not only what it is called (`ADR-0144`).
    expect(links[0]).toHaveTextContent('first');

    await user.click(screen.getByRole('link', { name: 'Apple' }));
    expect(await screen.findByRole('heading', { name: 'Apple' })).toBeInTheDocument();
  });

  it('uses #+TITLE instead of a stable bundle filename in the list and document', async () => {
    const user = userEvent.setup();
    const id = '20261102-143015-1';
    const path = `notes/2026-11-02/${id}/${id}.org`;
    useWorkspaceWith({
      [path]: '#+TITLE: 真实标题\n#+SUBTITLE: 从文件头读取\n\n正文\n',
    });
    renderNotes();

    const row = await screen.findByRole('link', { name: '真实标题' });
    expect(row).not.toHaveTextContent(id);

    await user.click(row);
    expect(
      await screen.findByRole('heading', { level: 1, name: '真实标题' }),
    ).toBeInTheDocument();
    expect(screen.getByText('从文件头读取')).toBeInTheDocument();
  });

  it('shows what is in a note, not just its name, in the list', async () => {
    useWorkspaceWith({
      'notes/reading.org': [
        '#+TITLE: 读完之后',
        '',
        '* 读完之后',
        '  见 [[orgdown://note/other][另一篇文稿]]，重点是 =间隔重复=。',
        '',
      ].join('\n'),
    });
    renderNotes();

    const row = await screen.findByRole('link', { name: '读完之后' });

    /*
     * The list is the layout `/notes` opens on, and a list of names answers
     * "which one" only for the notes somebody already remembers (`ADR-0144`).
     * Markup comes off, and the title is not repeated — the same rule the feed's
     * cards use, because it is literally the same function.
     */
    expect(row).toHaveTextContent('见 另一篇文稿，重点是 间隔重复。');
    expect(row.textContent).not.toContain('*');
    expect(row.textContent).not.toContain('[[orgdown://');
    // The line that repeats the note's own title is skipped: the row already
    // says it, one line above.
    expect(row.textContent?.match(/读完之后/g) ?? []).toHaveLength(1);
  });

  it('says what the workspace holds beside the ledger', async () => {
    /*
     * Written through the carrier rather than seeded into it: a modification
     * time exists only for a file something here wrote (`ADR-0020`), and the
     * row is meant to show it when the carrier can answer.
     */
    const storage = createMemoryStorage({}, () => Date.now());
    await storage.writeText(
      'notes/alpha.org',
      '#+TITLE: Alpha\n#+STATUS: draft\n\n#reading\nSome text.\n',
    );
    useWorkspaceStorage(storage);
    renderNotes();

    /*
     * The row is a line of a ledger (`ADR-0277`): the facts a reader scanning
     * for "which one" uses — how long it is, when it was touched, what it is
     * about — beside the title it already had.
     */
    const row = await screen.findByRole('link', { name: 'Alpha' });
    expect(row).toHaveTextContent(/\d+ 字/);
    expect(row).toHaveTextContent('刚刚');
    expect(row).toHaveTextContent('#reading');
    expect(row).toHaveTextContent('草稿');

    /*
     * The margin is context rather than content: it says what the list is a view
     * of — the folder, its subjects and how far along the documents are — and
     * holds no control the page needs to be workable.
     */
    const margin = screen.getByRole('complementary', { name: '工作区信息' });
    expect(within(margin).getByText('1 篇文稿文件')).toBeInTheDocument();
    expect(within(margin).getByRole('link', { name: /查看工作区位置/ })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(within(margin).getByText('主题')).toBeInTheDocument();
    expect(within(margin).getByText('#reading')).toBeInTheDocument();
    expect(within(margin).getByText('进度')).toBeInTheDocument();
  });
});

describe('NotePage', () => {
  it('keeps the document title and controls in one content block', async () => {
    useWorkspaceWith({ 'notes/draft.org': '#+TITLE: Draft\n\nbefore\n' });

    render(
      <CommandProvider>
        <MemoryRouter initialEntries={['/notes/draft']}>
          <Routes>
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
      </CommandProvider>,
    );

    /*
     * The note's name is content, not chrome. Its controls belong to the same
     * block rather than a separate command strip (`ADR-0301`).
     */
    const title = await screen.findByRole('heading', { level: 1, name: 'Draft' });
    expect(title.closest('[data-document-title]')).not.toBeNull();
    expect(title.closest('[data-document-head]')).not.toBeNull();
    expect(title.closest('header')).toBeNull();
    expect(document.querySelector('[data-page-toolbar]')).toBeNull();
    expect(title.closest('[data-document-title]')?.parentElement).toHaveClass(
      'min-w-[8rem]',
      'flex-1',
    );
    const commands = document.querySelector('[data-document-commands]');
    expect(commands).not.toBeNull();
    expect(commands).toContainElement(
      screen.getByRole('button', { name: '更多文稿操作' }),
    );
  });

  it('saves an edited body', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWith({ 'notes/draft.org': '#+TITLE: Draft\n\nbefore\n' });

    render(
      <CommandProvider>
        <MemoryRouter initialEntries={['/notes/draft']}>
          <Routes>
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
      </CommandProvider>,
    );

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('after');
    // Blur saves, and so does Cmd+Enter; the editor is the source of truth.
    await user.keyboard('{Control>}{Enter}{/Control}');

    await waitFor(async () => {
      await expect(storage.readText('notes/draft.org')).resolves.toContain('after');
    });
  });

  it('says so when the note does not exist, and offers to write it', async () => {
    /*
     * `F-OE-009` AC-OE-009.1 (`ADR-0153`): the address a name link promised may
     * be a note nobody has written yet, and the page it lands on is where that
     * becomes one — under the words the link was written with.
     */
    const user = userEvent.setup();
    const storage = useWorkspaceWith();

    render(
      <CommandProvider>
        <MemoryRouter initialEntries={['/notes/reading-notes?name=Reading%20notes']}>
          <Routes>
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
      </CommandProvider>,
    );

    expect(await screen.findByText('还没有这篇文稿：Reading notes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '新建这篇文稿' }));

    await waitFor(async () => {
      const notes = [...(await readCreatedNotes(storage)).values()];
      expect(notes).toHaveLength(1);
      expect(notes[0]).toContain('#+TITLE: Reading notes');
    });
  });

  it('names a note after its address when nobody wrote a name', async () => {
    // A hand-typed address has no words to borrow: the note is called what the
    // address says, and renaming it is the user's own act.
    const user = userEvent.setup();
    const storage = useWorkspaceWith();

    render(
      <CommandProvider>
        <MemoryRouter initialEntries={['/notes/weekly-review']}>
          <Routes>
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
      </CommandProvider>,
    );

    await screen.findByText('还没有这篇文稿。');
    await user.click(screen.getByRole('button', { name: '新建这篇文稿' }));

    await waitFor(async () => {
      const notes = [...(await readCreatedNotes(storage)).values()];
      expect(notes).toHaveLength(1);
      expect(notes[0]).toContain('#+TITLE: weekly review');
    });
  });

  it('undoes a saved edit with Cmd+Z', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWith({ 'notes/draft.org': '#+TITLE: Draft\n\nbefore\n' });
    renderNotes();
    await user.click(await screen.findByRole('link', { name: 'Draft' }));

    const editor = await screen.findByLabelText('文稿正文');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');
    await user.paste('after');
    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(async () => {
      await expect(storage.readText('notes/draft.org')).resolves.toContain('after');
    });

    /*
     * Dispatched on the body rather than typed into the editor: inside the
     * editor Cmd+Z belongs to the editor's own history, and this is the other
     * half — the file as it was written.
     */
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });

    await waitFor(() =>
      expect(
        EditorView.findFromDOM(editor as HTMLElement)?.state.doc.toString(),
      ).toBe('#+TITLE: Draft\n\nbefore\n'),
    );
    await expect(storage.readText('notes/draft.org')).resolves.toBe(
      '#+TITLE: Draft\n\nbefore\n',
    );
  });

  it('brings a deleted note back with Cmd+Z', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWith({ 'notes/draft.org': '#+TITLE: Draft\n\nbody\n' });
    renderNotes();

    await user.click(await screen.findByRole('link', { name: 'Draft' }));
    await user.click(await screen.findByRole('button', { name: '更多文稿操作' }));
    await user.click(screen.getByRole('menuitem', { name: '删除文稿' }));
    await user.click(await screen.findByRole('button', { name: '确认删除' }));
    await waitFor(async () => {
      await expect(storage.readText('notes/draft.org')).resolves.toBeNull();
    });

    // The list is where a delete lands the user, so it is where undo has to work.
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });

    await waitFor(async () => {
      await expect(storage.readText('notes/draft.org')).resolves.toBe('#+TITLE: Draft\n\nbody\n');
    });
    expect(await screen.findByRole('link', { name: 'Draft' })).toBeInTheDocument();
  });
});

describe('the notes a workspace keeps at hand', () => {
  /** Two notes, so a group is a group and not the whole list. */
  const storageWithTwo = (): Workspace['storage'] =>
    createMemoryStorage({
      'notes/alpha.org': noteFile('Alpha', 'first'),
      'notes/zeta.org': noteFile('Zeta', 'later'),
    });

  it('groups the pinned notes above the rest, with a way out of the group', async () => {
    useWorkspaceStorage(storageWithTwo());
    const user = userEvent.setup();
    const documents = renderNotes({ pinned: ['zeta'] });

    await screen.findByRole('link', { name: 'Alpha' });

    /*
     * A favourite is a fact about the workspace, not about the window: the note
     * is in the group whether or not it is open (`US-OE-005.8`, AC-OE-005.6).
     */
    const group = screen.getByRole('region', { name: '固定的文稿' });
    expect(within(group).getByRole('link', { name: 'Zeta' })).toHaveAttribute(
      'href',
      '/notes/zeta',
    );
    // Above everything else, which is what "pinned" means in a list.
    expect(
      group.compareDocumentPosition(screen.getByRole('link', { name: 'Alpha' })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await user.click(within(group).getByRole('button', { name: '取消固定：Zeta' }));
    expect(documents.togglePin).toHaveBeenCalledWith('zeta');
  });

  it('leaves a note that is not pinned in the plain list', async () => {
    useWorkspaceStorage(storageWithTwo());
    renderNotes({ pinned: ['zeta'] });

    await screen.findByRole('link', { name: 'Alpha' });

    // One row per note, and no control anywhere that the note did not earn.
    expect(screen.queryByRole('button', { name: '取消固定：Alpha' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^(Alpha|Zeta)$/ })).toHaveLength(2);
  });

  it('drops a pin whose note is not in the workspace', async () => {
    useWorkspaceStorage(storageWithTwo());
    renderNotes({ pinned: ['deleted-in-another-program'] });

    await screen.findByRole('link', { name: 'Alpha' });

    // A pin is a name, and a name can outlive the file: the group is what is
    // actually there, not a list of holes.
    expect(screen.queryByRole('region', { name: '固定的文稿' })).not.toBeInTheDocument();
  });

  it('draws the same group in the feed layout', async () => {
    useWorkspaceStorage(storageWithTwo(), { notesLayout: 'grid' });
    const user = userEvent.setup();
    const documents = renderNotes({ pinned: ['zeta'] });

    const group = await screen.findByRole('region', { name: '固定的文稿' });
    expect(within(group).getByRole('heading', { name: /固定/ })).toBeInTheDocument();

    await user.click(within(group).getByRole('button', { name: '取消固定：Zeta' }));
    expect(documents.togglePin).toHaveBeenCalledWith('zeta');
  });
});
