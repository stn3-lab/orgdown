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

  it('reports the writing as one card that opens 回看', async () => {
    seed();
    renderSidebar();

    const card = await screen.findByRole('link', { name: '回看' });
    expect(card).toHaveAttribute('href', '/review/time');

    /*
     * Apple Journal's Insights card, content only (`ADR-0275`): this year's
     * records large, the days they were written on and every character ever
     * written small. The drawing stays Mist's — the rail's quiet panel, not a
     * filled accent and not a gradient.
     */
    expect(card).toHaveTextContent('条记录');
    expect(card).toHaveTextContent('今年');
    expect(card).toHaveTextContent('记录天数');
    expect(card).toHaveTextContent('累计字数');
    expect(card).toHaveClass('bg-rail-card');
    expect(card.className).not.toContain('linear-gradient');

    const value = (name: string): string =>
      card.querySelector(`[data-insight-value="${name}"]`)?.textContent ?? '';
    expect(value('entries')).toBe('2');
    expect(value('days')).toBe('1');
    expect(Number(value('characters'))).toBeGreaterThan(0);

    /* No chart: the card reports in figures, so there is no grid to read. */
    expect(card.querySelector('[data-activity-heatmap]')).toBeNull();

    /*
     * The 回看 card stands above the three destinations (`ADR-0273`), with a gap
     * under it: a report is read before a map is walked, and the gap keeps it
     * from reading as a fourth destination.
     */
    const nav = screen.getByRole('navigation', { name: '三个目的地' });
    expect(card.parentElement).toContainElement(nav);
    expect(card.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card).toHaveClass('mb-4');
  });

  it('marks the 回看 card while any reading of 回看 is open', async () => {
    seed();
    renderSidebar('/review/organise');

    const card = await screen.findByRole('link', { name: '回看' });
    expect(card).toHaveAttribute('aria-current', 'page');
  });

  it('omits the 回看 card while the workspace is empty', async () => {
    setWorkspaceFiles({});
    renderSidebar();

    await screen.findByRole('navigation', { name: '三个目的地' });
    expect(screen.queryByRole('link', { name: '回看' })).not.toBeInTheDocument();
  });

  it('starts with the first place, not with a brand block', async () => {
    setWorkspaceFiles({});
    renderSidebar();

    /*
     * The host says which application this is (`ADR-0270`): a name, a mark and
     * a subtitle at the top of the rail were three lines of chrome above the
     * first destination, and none of them was a place.
     */
    const rail = screen.getByRole('complementary', { name: '工作区' });
    expect(await within(rail).findByRole('navigation', { name: '三个目的地' })).toBeInTheDocument();
    expect(within(rail).queryByRole('img')).not.toBeInTheDocument();
    expect(within(rail).queryByText('本地 · 纯文本')).not.toBeInTheDocument();
    expect(within(rail).queryByText('OrgDown')).not.toBeInTheDocument();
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
     * gives it one, and its body — the 回看 card and the destinations — is the
     * only thing inside that scrolls (`ADR-0273`). A rail that instead grew
     * with the page pushed this row below the fold on a long timeline — the bug
     * this test exists to keep out. jsdom computes no layout, so the contract is
     * asserted on the classes that hold it.
     */
    expect(rail).toHaveClass('lg:h-full');
    expect(rail).not.toHaveClass('lg:sticky');
    expect(rail).not.toHaveClass('border-r');
    expect(rail).not.toHaveClass('bg-bg-sidebar');
    expect(rail.firstElementChild).toHaveClass('overflow-y-auto');
    expect(rail.firstElementChild).toContainElement(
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

});
