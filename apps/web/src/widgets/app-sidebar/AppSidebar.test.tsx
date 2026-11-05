import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  formatClockStamp,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import { ChatPanelProvider } from '@/features/universal-chat/store/ChatPanelProvider';
import {
  OpenDocumentsContext,
  type OpenDocumentsHost,
} from '@/features/open-documents/store/open-documents-context';
import type { Workspace } from '@/app/providers/workspace-context';
import AppSidebar from './AppSidebar';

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

/** Points the rail at a workspace holding the given files. */
const setWorkspaceFiles = (files: Record<string, string>): void => {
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

/**
 * Seeds a workspace with two entries and one note.
 *
 * Today, not a fixed day: the rail's card counts a window that ends with the
 * reader's own day (`ADR-0274`), so an entry from another season is outside the
 * calendar and the card would rightly report nothing.
 */
const seed = (): void => {
  const at = new Date();
  at.setHours(9, 15, 0, 0);
  const bucket = resolveJournalBucket(at, 'weekly');
  const first = createJournalEntry('买燕麦奶', { id: 'entry-1', now: at.toISOString() });
  const later = new Date(at);
  later.setHours(10, 0, 0, 0);
  const second = createJournalEntry('- [ ] 写周报', {
    id: 'entry-2',
    now: later.toISOString(),
  });
  if (first === null || second === null) {
    throw new Error('Fixture entries must not be empty.');
  }

  setWorkspaceFiles({
    [bucket.path]: appendJournalEntry(appendJournalEntry('', first, bucket), second, bucket),
    'notes/reading.org': '#+TITLE: Reading notes\n\n关于间隔重复\n',
  });
};

const renderSidebar = (path = '/') =>
  render(
    <ChatPanelProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppSidebar />
      </MemoryRouter>
    </ChatPanelProvider>,
  );

describe('AppSidebar', () => {
  it('names three destinations and marks the current one', async () => {
    seed();
    renderSidebar('/notes');

    const nav = await screen.findByRole('navigation', { name: '三个目的地' });
    const timeline = within(nav).getByRole('link', { name: /随记/ });
    const notes = within(nav).getByRole('link', { name: /文稿/ });
    const tasks = within(nav).getByRole('link', { name: /待办/ });

    expect(timeline).toHaveAttribute('href', '/timeline');
    expect(notes).toHaveAttribute('href', '/notes');
    expect(tasks).toHaveAttribute('href', '/tasks');

    expect(timeline).not.toHaveAttribute('aria-current');
    expect(notes).toHaveAttribute('aria-current', 'page');
    expect(tasks).not.toHaveAttribute('aria-current');

    /*
     * The rail is a map, not a second index of the workspace: the page's own
     * filters and the searches saved for it stay on the page and in the
     * command palette (`ADR-0266`).
     */
    expect(within(nav).queryByRole('link', { name: /日历/ })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: /洞察/ })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: /回顾/ })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('group', { name: '待办清单' })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('group', { name: '视图' })).not.toBeInTheDocument();
  });

  it('keeps references and the canvas inside a note instead of the rail', async () => {
    seed();
    renderSidebar();

    expect(screen.queryByRole('link', { name: /工作台|引用|画布/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '收集' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '整理' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '产出' })).not.toBeInTheDocument();
  });

  it('reports the week as the prototype review card', async () => {
    seed();
    renderSidebar();

    const card = await screen.findByRole('link', { name: '回看' });
    expect(card).toHaveAttribute('href', '/insight');

    /*
     * The prototype's rail reports the week in one quiet card: one number, the
     * seven-day shape, and a short footer. It is not a dashboard and it is not
     * a fourth destination.
     */
    expect(card).toHaveTextContent('回看');
    expect(card).toHaveClass('bg-rail-card');
    expect(card.className).not.toContain('linear-gradient');

    expect(card.querySelector('[data-insight-value="week"]')).toHaveTextContent('2');
    expect(card.querySelectorAll('[data-activity-week] i')).toHaveLength(7);

    /* No heatmap: the seven ticks report a week, not a second statistics page. */
    expect(card.querySelector('[data-activity-heatmap]')).toBeNull();

    /*
     * The review card follows the three destinations, as it does in the
     * prototype, and keeps a gap so it does not read as a fourth destination.
     */
    const nav = screen.getByRole('navigation', { name: '三个目的地' });
    expect(card.parentElement).toContainElement(nav);
    expect(nav.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card).toHaveClass('mt-4');
  });

  it('marks the review card while 光阴 is open', async () => {
    seed();
    renderSidebar('/insight');

    const card = await screen.findByRole('link', { name: '回看' });
    expect(card).toHaveAttribute('aria-current', 'page');
  });

  it('omits the review card while the workspace is empty', async () => {
    setWorkspaceFiles({});
    renderSidebar();

    await screen.findByRole('navigation', { name: '三个目的地' });
    expect(screen.queryByRole('link', { name: '回看' })).not.toBeInTheDocument();
  });

  it('starts with the prototype workspace identity and does not add a creation row', async () => {
    setWorkspaceFiles({});
    renderSidebar();

    const rail = screen.getByRole('complementary', { name: '工作区' });
    expect(await within(rail).findByRole('navigation', { name: '三个目的地' })).toBeInTheDocument();
    expect(within(rail).getByText('OrgDown')).toBeInTheDocument();
    expect(within(rail).getByText('本地 · 纯文本')).toBeInTheDocument();
    expect(within(rail).queryByRole('link', { name: '新文稿' })).not.toBeInTheDocument();
  });

  it('draws each destination as one small mark beside its word', async () => {
    setWorkspaceFiles({});
    renderSidebar();

    /*
     * A 14px glyph beside a 13px word (`ADR-0273`). At the size of its label an
     * icon competes with it, and the rail is read by its words; the mark only
     * says which kind of place each word is.
     */
    const nav = await screen.findByRole('navigation', { name: '三个目的地' });
    for (const name of ['随记', '文稿', '待办']) {
      const row = within(nav).getByRole('link', { name });
      const mark = row.querySelector('svg');
      expect(mark).not.toBeNull();
      expect(mark?.getAttribute('width')).toBe('14');
      expect(mark).toHaveClass('shrink-0');
    }
  });

  it('keeps settings at the foot of the rail, and walks to them', async () => {
    setWorkspaceFiles({});
    renderSidebar();

    /*
     * Settings are about the workspace rather than about a page, so the rail
     * carries them on every page — and the row is the last thing in the rail
     * rather than one destination among the others. They are an address now,
     * not a sheet over whatever page happened to be open (`ADR-0266`).
     */
    const rail = screen.getByRole('complementary', { name: '工作区' });
    const settings = within(rail).getByRole('link', { name: '设置' });
    expect(settings).toHaveAttribute('href', '/settings');
    expect(rail.lastElementChild).toContainElement(settings);

    /*
     * The rail takes the window's height rather than the document's: the shell
     * gives it one, and its body — the 光阴 card and the destinations — is the
     * only thing inside that scrolls (`ADR-0273`). A rail that instead grew
     * with the page pushed this row below the fold on a long timeline — the bug
     * this test exists to keep out. jsdom computes no layout, so the contract is
     * asserted on the classes that hold it.
     */
    expect(rail).toHaveClass('h-full');
    expect(rail).not.toHaveClass('lg:sticky');
    expect(rail).not.toHaveClass('border-r');
    expect(rail).not.toHaveClass('bg-bg-sidebar');
    expect(rail).toHaveClass('w-[var(--app-rail-width)]');
    expect(rail).not.toHaveClass('app-sidebar-material');
    expect(rail).not.toHaveClass('rounded-[var(--app-content-radius)]');
    const body = rail.querySelector('[data-sidebar-body]');
    expect(body).toHaveClass('overflow-y-auto');
    expect(body).toContainElement(
      within(rail).getByRole('navigation', { name: '三个目的地' }),
    );
  });

  it('shows the clock that is running, and stops it from the rail', async () => {
    const user = userEvent.setup();
    const started = new Date(2026, 0, 5, 9, 15);
    const bucket = resolveJournalBucket(started, 'weekly');
    const draft = createJournalEntry(
      [
        '- [ ] write the report',
        '  :LOGBOOK:',
        `  CLOCK: ${formatClockStamp(started)}`,
        '  :END:',
      ].join('\n'),
      { id: 'entry-clock', now: started.toISOString() },
    );
    if (draft === null) {
      throw new Error('Fixture entry must not be empty.');
    }
    setWorkspaceFiles({ [bucket.path]: appendJournalEntry('', draft, bucket) });
    renderSidebar();

    /*
     * A clock belongs to the window rather than to a page (`F-TPM-007` AC1.5):
     * it is started on the task list and has to stay on screen while the user
     * goes back to writing, which is what the rail is for.
     */
    const taskName = await screen.findByText('write the report');
    const indicator = taskName.closest('[role="status"]') as HTMLElement | null;
    expect(indicator).not.toBeNull();
    if (indicator === null) {
      throw new Error('The running clock is not a status.');
    }
    expect(indicator).toHaveTextContent('write the report');
    expect(indicator).toHaveTextContent('计时中');

    await user.click(within(indicator).getByRole('button', { name: '停止计时：write the report' }));

    // Stopping writes the end into the file, the way Org writes one.
    await waitFor(async () =>
      expect(await workspaceRef.current?.storage.readText(bucket.path)).toContain('--['),
    );
    await waitFor(() => expect(screen.queryByText('write the report')).not.toBeInTheDocument());
  });

  it('gives the active task function its smart lists without moving the rail', async () => {
    seed();
    renderSidebar('/tasks?list=important');

    const destinations = await screen.findByRole('navigation', { name: '三个目的地' });
    const lists = await screen.findByRole('navigation', { name: '待办清单' });

    expect(within(destinations).getByRole('link', { name: '待办' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(lists).getByRole('link', { name: '我的一天' })).toHaveAttribute(
      'href',
      '/tasks',
    );
    expect(within(lists).getByRole('link', { name: '重要' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(lists).getByRole('link', { name: /全部/ })).toHaveAttribute(
      'href',
      '/tasks?list=all',
    );

    /*
     * The top-level function and the second-level list are two maps, not two
     * copies of one map. The parent keeps ink; only the child wears the pill.
     */
    expect(destinations.parentElement).toContainElement(lists);
    expect(within(destinations).getByRole('link', { name: '待办' })).toHaveClass('bg-bg-ui');
    expect(screen.getByText('清单')).toBeInTheDocument();
  });

  it('puts the workspace pinned documents under the active document function', async () => {
    seed();
    const host: OpenDocumentsHost = {
      tabs: ['reading'],
      active: 'reading',
      pinned: ['reading'],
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
    };

    render(
      <ChatPanelProvider>
        <MemoryRouter initialEntries={['/notes/reading']}>
          <OpenDocumentsContext.Provider value={host}>
            <AppSidebar />
          </OpenDocumentsContext.Provider>
        </MemoryRouter>
      </ChatPanelProvider>,
    );

    const links = await screen.findByRole('navigation', { name: '文稿快捷入口' });
    expect(within(links).getByRole('link', { name: '所有文稿' })).toHaveAttribute(
      'href',
      '/notes',
    );
    expect(within(links).getByRole('link', { name: 'reading' })).toHaveAttribute(
      'href',
      '/notes/reading',
    );
    expect(within(links).getByRole('link', { name: 'reading' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.queryByRole('link', { name: '新文稿' })).not.toBeInTheDocument();
    expect(screen.getByText('固定')).toBeInTheDocument();
  });

  it('turns the settings destination into the current settings margin', async () => {
    setWorkspaceFiles({});
    renderSidebar('/settings?section=settings-appearance');

    const sections = await screen.findByRole('navigation', { name: '设置分节' });
    expect(within(sections).getByRole('link', { name: '外观' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(sections).getByRole('link', { name: '工作区' })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(within(sections).getByRole('link', { name: '外观' })).toHaveAttribute(
      'href',
      '/settings?section=settings-appearance',
    );
  });

});
