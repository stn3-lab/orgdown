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
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import JournalPage from './JournalPage';
import NotePage from './NotePage';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));
/** Captures what the export hands to the download helper. */
const downloadText = vi.hoisted(() => vi.fn());

vi.mock('@/shared/lib/dom/download-text', () => ({ downloadText }));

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

/** Seeds one journal entry and one note. */
const seed = (): void => {
  const at = new Date(2026, 0, 5, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry('买了燕麦奶 #购物', { id: 'entry-1', now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }

  workspaceRef.current = {
    storage: createMemoryStorage({
      [bucket.path]: appendJournalEntry('', draft, bucket),
      'notes/reading.org':
        '#+TITLE: Reading notes\n\n关于采购：燕麦奶要买无糖的\n\n间隔重复比临时抱佛脚更有效\n\n参见 orgdown://journal/entry-1\n',
    }),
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
      <SettingsDialogProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<JournalPage />} />
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

/**
 * Answers the agent bridge with one canned response.
 * @param body - JSON payload.
 * @returns The fetch mock.
 */
const stubBridge = (body: unknown) => {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(body),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

/** The prompt the agent was given. */
const sentPrompt = (fetchMock: ReturnType<typeof stubBridge>): string => {
  /*
   * The call to the *agent*, not the first call the page made: the shell also
   * asks the local bridge what plugins are installed (`ADR-0134`), and a test
   * that assumed it was first would be asserting the order of two unrelated
   * requests.
   */
  const calls = fetchMock.mock.calls as unknown as [string, { readonly body: string }][];
  const call = calls.find(([url]) => url === '/agents/run');
  return (JSON.parse(call?.[1].body ?? '{}') as { prompt: string }).prompt;
};

/** Opens the search surface and types a query. */
const search = async (query: string) => {
  const user = userEvent.setup();
  renderApp();
  await user.click(await screen.findByRole('button', { name: '搜索' }));
  await user.type(screen.getByLabelText('搜索工作区'), query);
  return user;
};

describe('suggesting what could come next', () => {
  it('names the filters while one is being typed, and takes the one Enter is on', async () => {
    seed();
    const user = await search('ta');

    /*
     * The query language is the feature (`F-OE-014`) and this is where it is
     * learnable: the box is the only place it is written (`F-IA-003` AC5).
     */
    const menu = await screen.findByRole('listbox', { name: '查询建议' });
    expect(within(menu).getByRole('option', { name: /tag:/ })).toBeInTheDocument();

    await user.keyboard('{Enter}');

    // Enter belongs to the menu while it is open: it takes the row rather than
    // asking the agent a question made of half a filter.
    expect(screen.getByLabelText('搜索工作区')).toHaveValue('tag:');
  });

  it('offers the workspace’s own tags, and the values a field accepts', async () => {
    seed();
    const user = await search('tag:');

    // The seeded entry is tagged #购物, and the vocabulary is what is offered —
    // the same list the empty box shows, reachable while typing.
    const menu = await screen.findByRole('listbox', { name: '查询建议' });
    expect(within(menu).getByRole('option', { name: /tag:购物/ })).toBeInTheDocument();

    await user.clear(screen.getByLabelText('搜索工作区'));
    await user.type(screen.getByLabelText('搜索工作区'), 'todo:');
    expect(
      await within(await screen.findByRole('listbox', { name: '查询建议' })).findByRole('option', {
        name: /todo:open/,
      }),
    ).toBeInTheDocument();
  });
});

describe('ordering the hits by relevance', () => {
  it('reorders them, and says why each one is there', async () => {
    seed();
    /*
     * The scan found the note first (notes lead the results) and the entry
     * second. The agent — the user's own — is asked which is really about the
     * query, and its answer decides the order.
     */
    const fetchMock = stubBridge({
      text: '2. 记的正是这件事\n1. 只是顺带提到',
      agent: 'codex',
    });
    const user = await search('燕麦奶');

    await screen.findByText(/文稿 1 篇/);
    await user.click(screen.getByRole('button', { name: '按相关度排' }));

    expect(await screen.findByText('按相关度排列 · 由 codex 判断')).toBeInTheDocument();
    // The reasons are shown in the order the ranking put them.
    expect(
      screen.getAllByText(/记的正是这件事|只是顺带提到/).map((row) => row.textContent),
    ).toEqual(['记的正是这件事', '只是顺带提到']);

    // Both kinds are still there: a ranking is a reordering, never a filter.
    // The tag is its own token in the rendered line, hence the button.
    expect(screen.getByRole('button', { name: '#购物' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Reading notes/ })).toBeInTheDocument();

    // The prompt carries what the scan found, numbered for the answer to cite.
    const prompt = sentPrompt(fetchMock);
    expect(prompt).toContain('搜索：燕麦奶');
    expect(prompt).toContain('1. Reading notes');
  });

  it('goes back to the scan’s own order when the ranking is cleared', async () => {
    seed();
    stubBridge({ text: '2. 更相关\n1. 也相关', agent: 'codex' });
    const user = await search('燕麦奶');

    await screen.findByText(/文稿 1 篇/);
    await user.click(screen.getByRole('button', { name: '按相关度排' }));
    await screen.findByText(/按相关度排列/);

    await user.click(screen.getByRole('button', { name: '取消排序' }));

    expect(screen.queryByText(/按相关度排列/)).not.toBeInTheDocument();
    // The day groups are back, and the note section with them.
    expect(screen.getByText(/文稿 1 篇/)).toBeInTheDocument();
  });

  it('keeps the scan’s order when the agent finds nothing relevant', async () => {
    seed();
    stubBridge({ text: '没有', agent: 'codex' });
    const user = await search('燕麦奶');

    await screen.findByText(/文稿 1 篇/);
    await user.click(screen.getByRole('button', { name: '按相关度排' }));

    // An honest "none of these", rather than an invented ranking: what the user
    // searched for stays in front of them.
    await waitFor(() => expect(screen.getByText(/文稿 1 篇/)).toBeInTheDocument());
    expect(screen.queryByText(/按相关度排列/)).not.toBeInTheDocument();
  });

  it('drops the ranking when the query changes', async () => {
    seed();
    stubBridge({ text: '2. 更相关\n1. 也相关', agent: 'codex' });
    const user = await search('燕麦奶');

    await screen.findByText(/文稿 1 篇/);
    await user.click(screen.getByRole('button', { name: '按相关度排' }));
    await screen.findByText(/按相关度排列/);

    await user.type(screen.getByLabelText('搜索工作区'), '间隔');

    // A ranking answers the question it was made for; showing it against a new
    // question would be an order nobody asked for.
    await waitFor(() => {
      expect(screen.queryByText(/按相关度排列/)).not.toBeInTheDocument();
    });
  });

  it('reaches a document that never spells the query', async () => {
    /*
     * The whole point of looking past the hits (`F-IA-003`): a note that says
     * the same thing in different words shares a tag, not a substring.
     */
    const at = new Date(2026, 0, 5, 9, 15);
    const bucket = resolveJournalBucket(at, 'weekly');
    const hit = createJournalEntry('买了燕麦奶 #购物', { id: 'entry-1', now: at.toISOString() });
    const neighbour = createJournalEntry('顺便记一下：这家店周末排队很长 #购物', {
      id: 'entry-2',
      now: new Date(2026, 0, 5, 10, 0).toISOString(),
    });
    if (hit === null || neighbour === null) {
      throw new Error('Fixture entries must not be empty.');
    }
    workspaceRef.current = {
      storage: createMemoryStorage({
        [bucket.path]: appendJournalEntry(appendJournalEntry('', hit, bucket), neighbour, bucket),
      }),
      status: 'memory',
      isSovereign: false,
      canConnectDirectory: false,
      settings: { journalGranularity: 'weekly' },
      connectDirectory: async () => false,
      updateSettings: async () => undefined,
    };

    const fetchMock = stubBridge({
      text: '2. 同一次购物，讲了那家店\n1. 直接说买了什么',
      agent: 'codex',
    });
    const user = await search('燕麦奶');

    await screen.findByText(/找到 1 条/);
    // Before the pass, only what spells the query is on screen.
    expect(screen.queryByText(/这家店周末排队很长/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '按相关度排' }));

    expect(await screen.findByText(/还看了 1 条与它们相邻的记录/)).toBeInTheDocument();
    expect(await screen.findByText('同一次购物，讲了那家店')).toBeInTheDocument();
    // It says why a document that never spelled the query is here.
    expect(screen.getByText(/没有出现「燕麦奶」，是相邻的记录/)).toBeInTheDocument();
    // And the prompt tells the agent such candidates exist.
    expect(sentPrompt(fetchMock)).toContain('并不包含');
  });
});

describe('workspace search', () => {
  it('says it searches the workspace, not just the journal', async () => {
    seed();
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: '搜索' }));
    // The label is a promise about scope; notes are inside it now.
    const field = await screen.findByLabelText('搜索工作区');
    expect(field).toHaveAttribute('placeholder', expect.stringContaining('文稿'));
    // And it is the one place the filter syntax is discovered at all.
    expect(field).toHaveAttribute('placeholder', expect.stringContaining('tag:'));
  });

  it('finds a note by its content and opens it', async () => {
    seed();
    const user = await search('间隔重复');

    const section = await screen.findByRole('region', { name: '文稿结果' });
    expect(section).toHaveTextContent('文稿 1 篇');
    expect(section).toHaveTextContent('间隔重复比临时抱佛脚更有效');

    await user.click(screen.getByRole('link', { name: /Reading notes/ }));

    expect(await screen.findByRole('heading', { name: 'Reading notes' })).toBeInTheDocument();
  });

  it('does not say nothing matched when a note did', async () => {
    seed();
    await search('间隔重复');

    await screen.findByRole('region', { name: '文稿结果' });
    expect(screen.queryByText('没有找到匹配的记录。')).not.toBeInTheDocument();
  });

  it('shows entries and notes side by side when both match', async () => {
    seed();
    await search('燕麦奶');

    // The capture mentions it, the note is about it: both belong in the answer.
    await waitFor(() => {
      expect(screen.getByRole('region', { name: '文稿结果' })).toBeInTheDocument();
    });
    expect(screen.getByText(/找到 1 条/)).toBeInTheDocument();
    // The tag renders as its own button, so the entry is matched by its text.
    expect(screen.getByText(/买了燕麦奶/)).toBeInTheDocument();
  });

  it('exports the notes it matched, not only the entries', async () => {
    seed();
    downloadText.mockClear();
    const user = await search('间隔重复');
    await screen.findByRole('region', { name: '文稿结果' });

    await user.click(screen.getByRole('button', { name: '导出' }));
    await user.click(screen.getByRole('menuitem', { name: 'Markdown（.md）' }));

    await waitFor(() => expect(downloadText).toHaveBeenCalledTimes(1));
    const [fileName, content] = downloadText.mock.calls[0] as unknown as [string, string];
    expect(fileName).toBe('orgdown-export.md');
    // What was on screen is what leaves: the note the search found has to be in
    // the file, or the export is quietly smaller than the view it came from.
    expect(content).toContain('搜索：间隔重复');
    expect(content).toContain('## Reading notes');
    expect(content).toContain('间隔重复比临时抱佛脚更有效');
  });
});

describe('reviewing a period', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps an older day out of a review of today', async () => {
    const user = userEvent.setup();
    const fetchMock = stubBridge({ text: '回顾', agent: 'codex' });
    seed();
    const storage = workspaceRef.current?.storage;

    /* One entry from yesterday, in its own bucket. */
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const bucket = resolveJournalBucket(yesterday, 'weekly');
    const draft = createJournalEntry('昨天做的事', {
      id: 'older-entry',
      now: yesterday.toISOString(),
    });
    await storage?.writeText(
      bucket.path,
      draft === null ? '' : appendJournalEntry('', draft, bucket),
    );
    renderApp();

    /* And one from today, captured through the interface. */
    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, '今天做的事{Enter}');
    await waitFor(() => expect(screen.getByText('今天做的事')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: '回顾' }));
    await user.click(screen.getByRole('menuitem', { name: '回顾今天' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const prompt = sentPrompt(fetchMock);
    expect(prompt).toContain('时间范围：今天');
    expect(prompt).toContain('今天做的事');
    // A range is the point of the action: yesterday is not in today.
    expect(prompt).not.toContain('昨天做的事');
  });
});

describe('saving an answer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('writes the answer, and what it was based on, only when asked to', async () => {
    const user = userEvent.setup();
    stubBridge({ text: '燕麦奶要买无糖的 [1]。', agent: 'codex' });
    seed();
    renderApp();

    const before = (await workspaceRef.current?.storage.list('notes')) ?? [];
    await user.click(screen.getByRole('button', { name: '搜索' }));
    await user.type(screen.getByLabelText('搜索工作区'), '燕麦奶');
    await waitFor(() => expect(screen.getByText('找到 1 条')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: '问一问' }));
    await screen.findByText('燕麦奶要买无糖的 [1]。');

    // Reading an answer writes nothing.
    await expect(workspaceRef.current?.storage.list('notes')).resolves.toHaveLength(before.length);

    await user.click(screen.getByRole('button', { name: '存成文稿' }));

    const notes = (await workspaceRef.current?.storage.list('notes')) ?? [];
    expect(notes).toHaveLength(before.length + 1);
    const created = notes.find((path) => !before.includes(path)) as string;
    const written = (await workspaceRef.current?.storage.readText(created)) ?? '';
    expect(written).toContain('燕麦奶要买无糖的 [1]。');
    // A reference, so what was found today is still connected tomorrow.
    expect(written).toMatch(/\[\[orgdown:\/\/journal\/[^\]]+\]\[买了燕麦奶/);
  });
});
