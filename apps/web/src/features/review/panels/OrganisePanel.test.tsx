import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { MyDayProvider } from '@/features/task-views/store/MyDayProvider';
import OrganisePanel from './OrganisePanel';

// "Used" is derived from the workspace, so these tests seed one of each shape — a
// record something points at, a record that carries work, and a record that is
// only a record — and then read what the review makes of them.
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

/** A local moment, so a fixture means the same thing tomorrow. */
const at = (offsetDays: number, hour = 9, minute = 15): Date => {
  const date = new Date(`${toLocalDay(new Date())}T00:00:00`);
  date.setDate(date.getDate() + offsetDays);
  date.setHours(hour, minute, 0, 0);
  return date;
};

/** Builds a bucket file holding one entry. */
const bucketTextFor = (when: Date, content: string, id: string): string => {
  const bucket = resolveJournalBucket(when, 'weekly');
  const draft = createJournalEntry(content, { id, now: when.toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return appendJournalEntry('', draft, bucket);
};

/**
 * Points the page at a workspace seeded with the given files.
 * @param files - Workspace files by path.
 * @returns The storage, for assertions.
 */
const useWorkspaceWith = (files: Record<string, string>) => {
  const storage = createMemoryStorage(files);
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: vi.fn(async () => undefined),
  };
  return storage;
};

const renderPage = () =>
  render(
    <CommandProvider>
      <MyDayProvider>
        <MemoryRouter initialEntries={['/review']}>
          <Routes>
            <Route path="/review" element={<OrganisePanel />} />
          <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </MyDayProvider>
    </CommandProvider>,
  );

/** A workspace with one of each shape: linked, carrying work, and bare. */
const useSeededWorkspace = () =>
  useWorkspaceWith({
    // Only a record: nothing points at it and it carries no work.
    'journal/2026/2026-09-14.org': bucketTextFor(at(0), '还没想明白的一件事', 'bare'),
    // Used by carrying work: the checkbox lives inside the entry.
    'journal/2026/2026-09-07.org': bucketTextFor(at(-7), '买燕麦奶\n- [ ] 去超市', 'worked'),
    // Used by being pointed at: a note links to it.
    'journal/2026/2026-08-31.org': bucketTextFor(at(-14), '读完了那一章', 'linked'),
    'notes/reading.org': [
      '#+TITLE: Reading notes',
      '',
      '关于 [[orgdown://journal/linked][读完了那一章]] 的一章。',
      '',
    ].join('\n'),
  });

/** Answers the agent bridge with a canned response, one per call. */
const stubBridge = (bodies: readonly unknown[]) => {
  let call = 0;
  const fetchMock = vi.fn(async () => {
    const body = bodies[Math.min(call, bodies.length - 1)];
    call += 1;
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('OrganisePanel on a workspace nobody has written in yet', () => {
  it('says there is nothing to review, and not that every record has a home', async () => {
    /*
     * `ADR-0181`: the first time somebody opened this page they were told both
     * "they are just recorded — promote one" and "every record has a home". With
     * zero records the second sentence is vacuous and the first explains a list
     * that is not there.
     */
    useWorkspaceWith({});
    renderPage();

    expect(
      await screen.findByText(/还没有记录。去随记写下第一条/u),
    ).toBeInTheDocument();
    expect(screen.queryByText(/每一条记录都有了去处/u)).toBeNull();
    expect(screen.queryByText(/它们只是被记下来了/u)).toBeNull();
  });
});

describe('OrganisePanel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('speaks the day a note asked to be reviewed, instead of spelling it', async () => {
    /*
     * §9: the ISO spelling is a file name, not a label. The date is still the
     * author's — only its spelling changes — so the row says "9月21日", not
     * "2026-09-21" (`spoken-dates-probe` found this the first time a dataset
     * carried a `#+REVIEW:` line).
     */
    const today = toLocalDay(at(0));
    useWorkspaceWith({
      'notes/due.org': [`#+REVIEW: ${today}`, '#+TITLE: 到期的一篇', '', '还有一句话。', ''].join('\n'),
    });
    renderPage();

    const label = await screen.findByText(/约的是 \d+月\d+日 · 今天/u);
    expect(label).toBeInTheDocument();
    expect(label.textContent).not.toContain(today);
  });

  it('collects the records nothing has come of, and says why', async () => {
    useSeededWorkspace();
    renderPage();

    expect(await screen.findByText(/本周（/)).toBeInTheDocument();

    // "Used" is derived, not stored: one record is pointed at by a note, one
    // carries a task, and only the third is still only a record.
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /还没用过/ })).toHaveTextContent('1 条'),
    );
    const bare = screen.getByText('还没想明白的一件事');
    expect(bare).toBeInTheDocument();
    const row = bare.closest('li');
    expect(row).toHaveClass('border-b', 'border-border-subtle');
    expect(row).not.toHaveClass('rounded-[var(--app-panel-radius)]');
    expect(row).not.toHaveClass('bg-panel-surface');
    expect(row?.closest('ul')).toHaveClass('border-y', 'border-border-toolbar');
    expect(screen.queryByText('读完了那一章')).not.toBeInTheDocument();
    expect(screen.queryByText(/去超市/)).not.toBeInTheDocument();
  });

  it('promotes a record into a task without leaving the review', async () => {
    const user = userEvent.setup();
    const storage = useSeededWorkspace();
    renderPage();

    const row = (await screen.findByText('还没想明白的一件事')).closest('li');
    await user.click(within(row as HTMLElement).getByRole('button', { name: '成待办' }));

    // The same write the timeline makes: a checkbox in the record itself.
    await waitFor(async () => {
      const text = (await storage.readText('journal/2026/2026-09-14.org')) ?? '';
      expect(text).toContain('- [ ] 还没想明白的一件事');
    });
    expect(await screen.findByRole('status')).toHaveTextContent('已提升为待办');
  });

  it('turns a record into a note through the row itself', async () => {
    const user = userEvent.setup();
    const storage = useSeededWorkspace();
    renderPage();

    const row = (await screen.findByText('还没想明白的一件事')).closest('li');
    await user.click(within(row as HTMLElement).getByRole('button', { name: '成文稿' }));

    await waitFor(async () => {
      const note = await storage.readText('notes/还没想明白的一件事.org');
      expect(note).toContain('#+TITLE: 还没想明白的一件事');
      expect(note).toContain('orgdown://journal/bare');
    });
  });

  it('lets a record wait without pretending it was processed', async () => {
    const user = userEvent.setup();
    const storage = useSeededWorkspace();
    renderPage();
    const path = resolveJournalBucket(at(0), 'weekly').path;
    const before = await storage.readText(path);

    const row = (await screen.findByText('还没想明白的一件事')).closest('li');
    await user.click(within(row as HTMLElement).getByRole('button', { name: '这次先放着' }));

    expect(screen.queryByText('还没想明白的一件事')).not.toBeInTheDocument();
    expect(screen.getAllByText(/这次先放着 1 条/u)).toHaveLength(2);
    expect(screen.getByText(/它们没有被标记为已处理/u)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '恢复' }));
    expect(await screen.findByText('还没想明白的一件事')).toBeInTheDocument();
    await expect(storage.readText(path)).resolves.toBe(before);
  });

  it('says so when every record has somewhere to go', async () => {
    useWorkspaceWith({
      'journal/2026/2026-09-14.org': bucketTextFor(at(0), '买燕麦奶\n- [ ] 去超市', 'worked'),
    });
    renderPage();

    expect(await screen.findByText(/每一条记录都有了去处/)).toBeInTheDocument();
  });
});

describe('the agent proposes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('suggests which records look like one thing, and writes nothing itself', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-09-14.org': bucketTextFor(at(0), '还没想明白的一件事', 'bare'),
      'journal/2026/2026-09-07.org': bucketTextFor(at(-7), '另一件事', 'other'),
    });
    // The agent answers with the two ids it was sent; nothing is written yet.
    stubBridge([
      {
        text: JSON.stringify({
          groups: [{ ids: ['bare', 'other'], title: '同一件事', reason: '都在讲同一件事' }],
        }),
        agent: 'codex',
      },
    ]);
    renderPage();

    await screen.findByText('还没想明白的一件事');
    await user.click(screen.getByRole('button', { name: '让它提一提' }));

    const section = await screen.findByRole('region', { name: '像同一件事' });
    expect(within(section).getByText('同一件事')).toBeInTheDocument();
    expect(within(section).getByText('都在讲同一件事')).toBeInTheDocument();
    expect(within(section).getByText(/还没想明白的一件事/)).toBeInTheDocument();
    /*
     * The ledger is numbered and says where a proposal would go (`ADR-0284`):
     * a reader deciding on four of them needs to know which one they are
     * looking at, and what accepting it would create.
     */
    expect(within(section).getByText('01')).toBeInTheDocument();
    expect(within(section).getByText('会新建一篇文稿')).toBeInTheDocument();
  });

  it('drops a suggestion that names a record it never sent', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-09-14.org': bucketTextFor(at(0), '还没想明白的一件事', 'bare'),
      'journal/2026/2026-09-07.org': bucketTextFor(at(-7), '另一件事', 'other'),
    });
    stubBridge([
      {
        text: JSON.stringify({ groups: [{ ids: ['bare', 'invented'], title: 'T', reason: 'R' }] }),
        agent: 'codex',
      },
    ]);
    renderPage();

    await screen.findByText('还没想明白的一件事');
    await user.click(screen.getByRole('button', { name: '让它提一提' }));

    // A group the user cannot act on is not shown at all.
    const section = await screen.findByRole('region', { name: '像同一件事' });
    expect(within(section).getByText(/没看出哪几条该放一起/)).toBeInTheDocument();
    expect(within(section).queryByText('T')).not.toBeInTheDocument();
  });

  it('turns an accepted suggestion into a note, with the records it was given', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWith({
      'journal/2026/2026-09-14.org': bucketTextFor(at(0), '还没想明白的一件事', 'bare'),
      'journal/2026/2026-09-07.org': bucketTextFor(at(-7), '另一件事', 'other'),
    });
    stubBridge([
      {
        text: JSON.stringify({
          groups: [{ ids: ['bare', 'other'], title: '同一件事', reason: 'R' }],
        }),
        agent: 'codex',
      },
      {
        // The document arrives in a fenced block, which is what the prompt asks
        // for and what the dialog reads as a note to keep.
        text: '把这两条放在一起看。\n\n```org\n#+TITLE: 同一件事\n\n两件事放在一起看。\n```',
        agent: 'codex',
      },
    ]);
    renderPage();

    await screen.findByText('还没想明白的一件事');
    await user.click(screen.getByRole('button', { name: '让它提一提' }));
    const section = await screen.findByRole('region', { name: '像同一件事' });
    await user.click(within(section).getByRole('button', { name: '整理成文稿' }));

    // The dialog is the same one the timeline uses: ask, read, then keep.
    const dialog = await screen.findByRole('dialog', { name: '整理成文稿' });
    await user.click(within(dialog).getByRole('button', { name: '让 agent 整理' }));

    await within(dialog).findByText(/两件事放在一起看/);
    await user.click(await within(dialog).findByRole('button', { name: '存成文稿' }));

    // The note cites the records that were actually sent (`ADR-0027`), and the
    // records leave the review because something has come of them at last.
    await waitFor(async () => {
      const note = (await storage.readText('notes/同一件事.org')) ?? '';
      expect(note).toContain('两件事放在一起看');
      expect(note).toContain('orgdown://journal/bare');
    });
  });
});
