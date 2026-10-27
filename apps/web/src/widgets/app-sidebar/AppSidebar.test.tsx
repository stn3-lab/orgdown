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
import { MyDayProvider } from '@/features/task-views/store/MyDayProvider';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import { ChatPanelProvider } from '@/features/universal-chat/store/ChatPanelProvider';
import type { Workspace } from '@/app/providers/workspace-context';
import TasksPage from '@/pages/TasksPage';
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

/** Seeds a workspace with two entries, one note and one open task. */
const seed = (): void => {
  const at = new Date(2026, 0, 5, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const first = createJournalEntry('买燕麦奶', { id: 'entry-1', now: at.toISOString() });
  const second = createJournalEntry('- [ ] 写周报', {
    id: 'entry-2',
    now: new Date(2026, 0, 5, 10, 0).toISOString(),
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
    <SettingsDialogProvider>
      <ChatPanelProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppSidebar />
        </MemoryRouter>
      </ChatPanelProvider>
    </SettingsDialogProvider>,
  );

describe('AppSidebar', () => {
  it('puts the next action before workspace output totals', async () => {
    seed();
    renderSidebar();

    const next = await screen.findByRole('region', { name: '下一步' });
    expect(within(next).getByRole('link', { name: /记下此刻/ })).toHaveAttribute(
      'href',
      '/timeline?compose=1',
    );
    // One action, not a split control: the task destinations are rows below.
    expect(within(next).queryByRole('link', { name: '看今天' })).not.toBeInTheDocument();

    // The count remains live, but it follows the action instead of becoming the
    // rail's opening promise.
    const insights = await screen.findByRole('link', { name: /洞察/ });
    expect(insights).toHaveAccessibleName(/洞察\s*1/);
    expect(next.compareDocumentPosition(insights) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('counts each destination and marks the current one', async () => {
    seed();
    renderSidebar('/notes');

    // The first row is the quick record (`ADR-0025`): the place everything was
    // written down, whatever kind of thing it turned out to be.
    const timeline = await screen.findByRole('link', { name: /随记/ });
    const notes = screen.getByRole('link', { name: /文稿/ });
    const tasks = screen.getByRole('link', { name: /待办/ });

    expect(timeline).not.toHaveAttribute('aria-current');
    // The rail is a map: it says both where you can go and how much is there.
    expect(notes).toHaveAttribute('aria-current', 'page');
    expect(tasks).toBeInTheDocument();
  });

  it('keeps references and the canvas inside a note instead of the rail', async () => {
    seed();
    renderSidebar();

    expect(screen.queryByRole('link', { name: /工作台|引用|画布/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '收集' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '整理' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '产出' })).not.toBeInTheDocument();
  });

  it('offers the insights page, counted in days written', async () => {
    seed();
    renderSidebar('/insights');

    const stats = await screen.findByRole('link', { name: /洞察/ });

    // The seed writes two entries on one day, so the count is one.
    expect(stats).toHaveTextContent('1');
    expect(stats).toHaveAttribute('aria-current', 'page');
    // The compact insight row *is* the way there: a second row for the same
    // destination was a separate idea of the same place.
    expect(screen.getAllByRole('link', { name: /洞察/ })).toHaveLength(1);
  });

  it('keeps the task lists in the rail, each with a count and an address', async () => {
    seed();
    renderSidebar('/tasks?list=planned');

    /*
     * The lists are the rail's rows rather than a second column beside the
     * page: they answer "what am I looking at", which is what a rail answers.
     */
    const lists = await screen.findByRole('group', { name: '待办清单' });
    const row = (label: RegExp) => within(lists).getByRole('link', { name: label });

    // Each one is a place, so a link or a reload can land on it.
    expect(row(/^我的一天/)).toHaveAttribute('href', '/tasks');
    expect(row(/^计划/)).toHaveAttribute('href', '/tasks?list=planned');
    // The agenda's third question (`ADR-0146`), in the same rail as the other
    // lists rather than a corner of the plan.
    expect(row(/^等待 \/ 搁置/)).toHaveAttribute('href', '/tasks?list=waiting');
    expect(row(/^重要/)).toHaveAttribute('href', '/tasks?list=important');
    expect(row(/^全部/)).toHaveAttribute('href', '/tasks?list=all');

    /*
     * The count is the same number the page counts, and one entry holds a task.
     * It arrives with the task index rather than with the rail, so this waits:
     * the group is on screen before the files behind the number have been read.
     */
    await waitFor(() => {
      expect(row(/^全部/)).toHaveTextContent('1');
    });
    expect(row(/^计划/)).toHaveTextContent('0');

    // Position is stated once: by the list, not by the group above it.
    expect(row(/^计划/)).toHaveAttribute('aria-current', 'page');
    expect(row(/^我的一天/)).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: /^待办/ })).not.toHaveAttribute('aria-current');
  });

  it('shows the same today\u2019s list the task page is editing', async () => {
    const user = userEvent.setup();
    setWorkspaceFiles({ 'notes/plan.org': '#+TITLE: Plan\n\n* TODO Some day\n' });

    /*
     * One store, two readers. Reading the file twice would let the rail's count
     * and the page's sun button disagree the moment either one was used.
     */
    render(
      <MyDayProvider>
        <SettingsDialogProvider>
          <ChatPanelProvider>
            <MemoryRouter initialEntries={['/tasks?list=all']}>
              <AppSidebar />
              <TasksPage />
            </MemoryRouter>
          </ChatPanelProvider>
        </SettingsDialogProvider>
      </MyDayProvider>,
    );

    const lists = await screen.findByRole('group', { name: '待办清单' });
    const today = () => within(lists).getByRole('link', { name: /^我的一天/ });
    expect(today()).toHaveTextContent('0');

    await user.click(await screen.findByRole('button', { name: '加入我的一天：Some day' }));

    // An undated task is never a suggestion, so the count can only come from
    // the decision the user just made.
    expect(today()).toHaveTextContent('1');
    expect(screen.getByRole('region', { name: '下一步' })).toHaveTextContent('今天还有 1 件事');
    await expect(workspaceRef.current?.storage.readText('.orgdown/my-day.json')).resolves.toContain(
      'note:plan:',
    );
  });

  it('lists the saved views, opens one, and lets one go', async () => {
    /**
     * The settings writer the rail is expected to use.
     *
     * Installed here rather than in the shared helper: only this test cares
     * what was written, and the others are clearer without a spy in them.
     */
    const updateSettings = vi.fn(async () => undefined);
    // One note carries the tag one of the views asks for, so the two rows have
    // different numbers behind them and the assertion means something.
    setWorkspaceFiles({ 'notes/reading.org': '#+TITLE: Reading notes\n\n关于间隔重复 #读书\n' });
    workspaceRef.current = {
      ...(workspaceRef.current as Workspace),
      settings: {
        journalGranularity: 'weekly',
        savedQueries: [
          { name: '待整理', query: 'todo:open -tag:archive' },
          { name: '读书', query: 'tag:读书' },
        ],
      },
      updateSettings,
    };
    const user = userEvent.setup();
    renderSidebar();

    const views = await screen.findByRole('group', { name: '视图' });
    /*
     * The row carries how much is behind the view (`F-OE-014` US14.9), so its
     * accessible name ends with the number rather than being the name alone.
     */
    const saved = within(views).getByRole('link', { name: /待整理/ });

    // Opening a view is a search: the query travels in the address, which is
    // how the journal page opens its own search box.
    expect(saved).toHaveAttribute('href', '/?q=todo%3Aopen%20-tag%3Aarchive');
    /*
     * The number is the same engine opening the view would run: one note
     * carries `#读书`, and nothing in this workspace is an open task.
     */
    const reading = within(views).getByRole('link', { name: /读书/ });
    await waitFor(() => expect(reading).toHaveTextContent('1'));
    expect(within(views).getByRole('link', { name: /待整理/ })).toHaveTextContent('0');

    await user.click(within(views).getByRole('button', { name: '移除视图：待整理' }));

    // Removing by name: the list lives with the workspace, so an index would be
    // a fact about this render rather than about the file.
    expect(updateSettings).toHaveBeenCalledWith({ savedQueries: [{ name: '读书', query: 'tag:读书' }] });
  });

  it.each([
    {
      appearance: 'dark' as const,
      name: '当前为深色，切换到浅色',
      pressed: 'true',
      next: 'light' as const,
    },
    {
      appearance: 'light' as const,
      name: '当前为浅色，切换到深色',
      pressed: 'false',
      next: 'dark' as const,
    },
  ])(
    'toggles from the rail when the workspace is $appearance',
    async ({ appearance, name, pressed, next }) => {
      const user = userEvent.setup();
      const updateSettings = vi.fn(async () => undefined);
      setWorkspaceFiles({});
      workspaceRef.current = {
        ...(workspaceRef.current as Workspace),
        settings: { journalGranularity: 'weekly', appearance },
        updateSettings,
      };
      renderSidebar();

      expect(await screen.findByText('orgdown')).toBeInTheDocument();
      const toggle = screen.getByRole('button', { name });
      expect(toggle).toHaveAttribute('aria-pressed', pressed);

      await user.click(toggle);

      expect(updateSettings).toHaveBeenCalledWith({ appearance: next });
    },
  );

  it('keeps settings at the foot of the rail, and opens them from there', async () => {
    const user = userEvent.setup();
    setWorkspaceFiles({});
    renderSidebar();

    /*
     * Settings are about the workspace rather than about a page, so the rail
     * carries them on every page — and the row is the last thing in the rail
     * rather than one destination among the others.
     */
    const rail = screen.getByRole('complementary', { name: '工作区' });
    const trigger = within(rail).getByRole('button', { name: '设置' });
    expect(rail.lastElementChild).toContainElement(trigger);

    /*
     * The rail takes the window's height rather than the document's: the shell
     * gives it one, and the destinations are the only thing inside that scrolls.
     * A rail that instead grew with the page pushed this row below the fold on a
     * long timeline — the bug this test exists to keep out. jsdom computes no
     * layout, so the contract is asserted on the classes that hold it.
     */
    expect(rail).toHaveClass('lg:h-full');
    expect(rail).not.toHaveClass('lg:sticky');
    expect(rail).not.toHaveClass('border-r');
    expect(rail).not.toHaveClass('bg-bg-sidebar');
    expect(within(rail).getByRole('navigation')).toHaveClass('overflow-y-auto');

    await user.click(trigger);

    expect(await screen.findByRole('dialog', { name: '设置' })).toBeInTheDocument();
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

  it('offers the chat from the rail, and marks whether it is open', async () => {
    const user = userEvent.setup();
    setWorkspaceFiles({});
    renderSidebar();

    /*
     * The chat belongs to the window (`F-IA-009`): the row is the discoverable
     * door, and it says out loud whether the panel is already open.
     */
    const row = await screen.findByRole('button', { name: /对话/ });
    expect(row).toHaveAttribute('aria-pressed', 'false');

    await user.click(row);

    expect(row).toHaveAttribute('aria-pressed', 'true');
  });
});
