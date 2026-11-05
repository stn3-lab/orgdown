import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { ChatPanelProvider } from '../store/ChatPanelProvider';
import { useDeclareChatContext } from '../model/declared-context';
import type { ChatContextItem } from '../model/context';
import ChatPanel from './ChatPanel';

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

/** Points the panel at a workspace holding the given files. */
const useWorkspaceWith = (files: Record<string, string> = {}): StoragePort => {
  const storage = createMemoryStorage(files);
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', chatPlacement: 'dock' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return storage;
};

/**
 * Answers the agent bridge with one canned response.
 * @param text - What the agent says.
 * @returns The fetch mock, so a test can read the prompt it was given.
 */
const stubBridge = (text: string) => {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ text, agent: 'codex' }),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

/**
 * Answers differently depending on what was asked.
 *
 * The bridge captures `fetch` when it is first created, so a test cannot stub a
 * second answer halfway through: the answer has to be a function of the prompt.
 *
 * @param answerFor - What to answer for a given prompt.
 * @returns The fetch mock, so a test can read the prompts it was given.
 */
const stubBridgeByPrompt = (answerFor: (prompt: string) => string) => {
  const fetchMock = vi.fn(async (_input: string, init?: { readonly body?: string }) => {
    const prompt = (JSON.parse(init?.body ?? '{}') as { readonly prompt?: string }).prompt ?? '';
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ text: answerFor(prompt), agent: 'codex' }),
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

/** The prompt the bridge was last asked to run. */
const promptOf = (fetchMock: ReturnType<typeof stubBridge>): string => {
  const [, init] = fetchMock.mock.calls.at(-1) as unknown as [string, { body: string }];
  return (JSON.parse(init.body) as { prompt: string }).prompt;
};

/** Reads the documents written as stable note bundles. */
const createdNoteTexts = async (storage: StoragePort): Promise<readonly string[]> => {
  const paths = (await storage.list('notes')).filter((path) =>
    /^notes\/\d{4}-\d{2}-\d{2}\/[^/]+\/[^/]+\.org$/u.test(path),
  );
  return Promise.all(paths.map(async (path) => (await storage.readText(path)) ?? ''));
};

const renderPanel = (path = '/') =>
  render(
    <ChatPanelProvider>
      <MemoryRouter initialEntries={[path]}>
        <ChatPanel />
      </MemoryRouter>
    </ChatPanelProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ChatPanel', () => {
  it('shares the window plane instead of becoming a divided second card', async () => {
    useWorkspaceWith();
    renderPanel();

    const dock = await screen.findByRole('complementary', { name: '对话' });
    expect(dock).toHaveAttribute('data-chat-dock');
    expect(dock).toHaveClass('lg:static', 'lg:bg-transparent');
    expect(dock).not.toHaveClass('border-l');

    const header = dock.querySelector('[data-chat-header]');
    const thread = dock.querySelector('[data-chat-thread]');
    const composer = dock.querySelector('[data-chat-composer]');
    expect(header).toBeInTheDocument();
    expect(thread).toBeInTheDocument();
    expect(composer).toBeInTheDocument();
    expect(header).not.toHaveClass('border-b');
    expect(thread).not.toHaveClass('border-l');
    expect(composer).not.toHaveClass('border-t');
  });

  describe('what a page offers to be read', () => {
    /** A page that declares material, the way the timeline and the task list do. */
    const Declaring = ({ items }: { readonly items: readonly ChatContextItem[] }) => {
      useDeclareChatContext(items);
      return null;
    };

    /** The dock, with or without a page declaring something above it. */
    const Host = ({ declared }: { readonly declared: boolean }) => (
      <ChatPanelProvider>
        <MemoryRouter>
          {declared && (
            <Declaring
              items={[
                {
                  id: 'search:复盘',
                  label: '检索结果：复盘（1 条）',
                  size: 12,
                  sources: [{ label: 'Entry', day: '2026-09-07', text: '复盘要跟日程表一起做' }],
                },
              ]}
            />
          )}
          <ChatPanel />
        </MemoryRouter>
      </ChatPanelProvider>
    );

    it('shows the declaration as a chip, and takes it away when the page goes', async () => {
      useWorkspaceWith();
      const view = render(<Host declared />);

      const chips = await screen.findByRole('group', { name: '对话可以读到的东西' });
      expect(
        await within(chips).findByRole('button', { name: '移除上下文：检索结果：复盘（1 条）' }),
      ).toBeInTheDocument();

      // Walking to another page must not leave yesterday's material attached.
      view.rerender(<Host declared={false} />);

      await waitFor(() => {
        expect(within(chips).queryByRole('button', { name: /检索结果/ })).not.toBeInTheDocument();
      });
    });
  });

  it('says what it can see, and lets the user take it back', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({ 'notes/reading.org': '#+TITLE: Reading notes\n\n间隔重复比死记省时间\n' });
    renderPanel('/notes/reading');

    // A chip is a promise about what will be sent (`ADR-0026`).
    const context = await screen.findByRole('group', { name: '对话可以读到的东西' });
    const noteChip = await within(context).findByRole('button', {
      name: '移除上下文：这篇文稿：Reading notes',
    });
    expect(noteChip).toHaveTextContent('10 字');

    await user.click(noteChip);

    expect(
      within(context).queryByRole('button', { name: /这篇文稿/ }),
    ).not.toBeInTheDocument();
    expect(within(context).getByRole('button', { name: /当前页面/ })).toBeInTheDocument();

    await user.click(within(context).getByRole('button', { name: '恢复' }));

    expect(within(context).getByRole('button', { name: /这篇文稿/ })).toBeInTheDocument();
  });

  it('writes what the user asked to keep straight into the timeline', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWith();
    renderPanel('/');

    const box = await screen.findByLabelText('对工作区说话');
    await user.type(box, '记住：买燕麦奶{Enter}');

    await waitFor(async () => {
      const buckets = await storage.list('journal');
      expect(buckets).toHaveLength(1);
      await expect(storage.readText(buckets[0] as string)).resolves.toContain('买燕麦奶');
    });
    expect(await screen.findByRole('status')).toHaveTextContent('已记进随记');
    expect(box).toHaveValue('');
  });

  it('shows the three things the box can do, and writes the chosen verb into it', async () => {
    const user = userEvent.setup();
    useWorkspaceWith();
    renderPanel('/');

    const tabs = await screen.findByRole('tablist', { name: '对话动作' });
    expect(within(tabs).getByRole('tab', { name: '问' })).toHaveAttribute('aria-selected', 'true');

    const box = screen.getByLabelText('对工作区说话');
    await user.click(within(tabs).getByRole('tab', { name: '写' }));

    // The prefix is what the send button reads, so the tab writes it rather
    // than holding a second opinion about intent (`ADR-0286`).
    expect(box).toHaveValue('写：');
    expect(box).toHaveAttribute('placeholder', '描述要写什么…');
    expect(within(tabs).getByRole('tab', { name: '写' })).toHaveAttribute('aria-selected', 'true');

    await user.type(box, '把复盘写成一篇文章');
    await user.click(within(tabs).getByRole('tab', { name: '问' }));

    expect(box).toHaveValue('把复盘写成一篇文章');
    expect(box).toHaveAttribute('placeholder', '问一个问题…');
  });

  it('does not take the Enter an input method commits for its own', async () => {
    const user = userEvent.setup();
    useWorkspaceWith();
    const fetchMock = stubBridge('回答');
    renderPanel('/');

    const box = await screen.findByLabelText('对工作区说话');
    await user.type(box, 'jiangechongfu');
    fireEvent.keyDown(box, { key: 'Enter', keyCode: 229 });

    // The candidate window owns that press (`ADR-0287`); the question is not
    // sent with the pinyin still in the field.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(box).toHaveValue('jiangechongfu');
  });

  it('does not pretend to keep nothing', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWith();
    renderPanel('/');

    await user.type(await screen.findByLabelText('对工作区说话'), '记住：{Enter}');

    expect(await screen.findByRole('status')).toHaveTextContent('内容为空');
    await expect(storage.list('journal')).resolves.toEqual([]);
  });

  it('answers from the document on screen when one is attached', async () => {
    const user = userEvent.setup();
    const fetchMock = stubBridge('间隔重复比死记硬背省时间 [1]');
    useWorkspaceWith({ 'notes/reading.org': '#+TITLE: Reading notes\n\n正文在这里\n' });
    renderPanel('/notes/reading');

    await user.type(await screen.findByLabelText('对工作区说话'), '这篇讲了什么？{Enter}');

    expect(await screen.findByText(/间隔重复/)).toBeInTheDocument();
    const prompt = promptOf(fetchMock);
    expect(prompt).toContain('这篇讲了什么？');
    expect(prompt).toContain('正文在这里');
  });

  it('writes an answer into the notes when the user asks, sources and all', async () => {
    const user = userEvent.setup();
    stubBridge('复盘要跟日程表一起做 [1]');
    const storage = useWorkspaceWith({
      'notes/plan.org': '#+TITLE: Plan\n\n复盘要跟日程表一起做\n',
    });
    renderPanel('/notes/reading');

    // The question is also the query the retrieval runs, so it asks for the
    // word that is actually in the workspace.
    await user.type(await screen.findByLabelText('对工作区说话'), '复盘{Enter}');
    await user.click(await screen.findByRole('button', { name: '存成文稿' }));

    /*
     * The note keeps the answer *and* the documents it was given (`F-IA-003`),
     * and it opens as a draft (`ADR-0027`): an answer that only existed on
     * screen would be gone the moment the panel closed.
     */
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('已存成文稿：');
    const saved = await createdNoteTexts(storage);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toContain('复盘要跟日程表一起做 [1]');
    expect(saved[0]).toContain('来源：');
    expect(saved[0]).toContain('orgdown://note/plan');
    expect(saved[0]).toContain('#+STATUS: draft');
  });

  it('adds an answer to a note the subject already lives in', async () => {
    const user = userEvent.setup();
    stubBridge('复盘要跟日程表一起做 [1]');
    const storage = useWorkspaceWith({
      'notes/plan.org': '#+TITLE: Plan\n\n先说结论：把复盘写进模板\n',
    });
    renderPanel('/');

    await user.type(await screen.findByLabelText('对工作区说话'), '复盘{Enter}');
    await user.click(await screen.findByRole('button', { name: '追加到文稿' }));
    await user.click(await screen.findByRole('button', { name: /^Plan/ }));

    /*
     * The section goes to the end of the note and nothing already written moves
     * (`F-IA-003`): the note is where the subject lives, and the answer belongs
     * to it.
     */
    await waitFor(async () => {
      const text = await storage.readText('notes/plan.org');
      expect(text).toContain('先说结论：把复盘写进模板');
      expect(text).toContain('复盘要跟日程表一起做 [1]');
    });
    expect(await screen.findByRole('status')).toHaveTextContent('已追加到：Plan');
  });

  it('changes the document on screen only when the user takes the change', async () => {
    const user = userEvent.setup();
    // The agent answers with a fenced document, which is what a pass proposes.
    stubBridge(['把标题写得具体些。', '', '```org', '#+TITLE: Reading notes', '', '* 间隔重复', '```'].join('\n'));
    const storage = useWorkspaceWith({
      'notes/reading.org': '#+TITLE: Reading notes\n\n* 间隔重复比死记省时间\n',
    });
    renderPanel('/notes/reading');

    await user.type(await screen.findByLabelText('对工作区说话'), '改：把标题写具体些{Enter}');

    /*
     * The change is offered, not applied (`ADR-0026`): the file still says what
     * it said, and the review shows each stretch with a checkbox.
     */
    const review = await screen.findByRole('region', { name: '改动' });
    await within(review).findByText('* 间隔重复');
    await expect(storage.readText('notes/reading.org')).resolves.toContain(
      '* 间隔重复比死记省时间',
    );

    await user.click(within(review).getByRole('button', { name: '应用选中的改动' }));

    await waitFor(async () => {
      const text = await storage.readText('notes/reading.org');
      expect(text).toContain('* 间隔重复');
      expect(text).not.toContain('比死记省时间');
    });
  });

  it('says what a change request needs when no document is open', async () => {
    const user = userEvent.setup();
    useWorkspaceWith();
    renderPanel('/');

    await user.type(await screen.findByLabelText('对工作区说话'), '改：标题短一点{Enter}');

    expect(await screen.findByRole('status')).toHaveTextContent('先打开一篇文稿');
  });

  it('drafts a new output from what the workspace holds', async () => {
    const user = userEvent.setup();
    stubBridge(
      ['用了第 1 条材料。', '', '```org', '* 这周做了什么', '- 把复盘写进模板', '```'].join('\n'),
    );
    const storage = useWorkspaceWith({
      'notes/plan.org': '#+TITLE: Plan\n\n复盘要跟日程表一起做\n',
    });
    renderPanel('/');

    // 「写：…」 is the one verb that makes something new out of the material, so
    // it writes a file — and the file opens as a draft (`ADR-0026`, `ADR-0027`).
    await user.type(await screen.findByLabelText('对工作区说话'), '写：把复盘写成一篇总结{Enter}');

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('已起草：');
    const written = await createdNoteTexts(storage);
    expect(written).toHaveLength(1);
    expect(written[0]).toContain('* 这周做了什么');
    expect(written[0]).toContain('#+STATUS: draft');
  });

  it('writes down where a draft came from', async () => {
    /*
     * The trail is the program's to write (`ADR-0027`), from the material it
     * actually sent — and this is the verb that turns material into an output, so
     * it is the one place where forgetting it would leave a document nobody can
     * trace. The note on screen is the material here, which is what the chips are
     * carrying for this page.
     */
    const user = userEvent.setup();
    stubBridge(['用了这篇文稿。', '', '```org', '* 间隔重复', '- 说法：比死记省时间', '```'].join('\n'));
    const storage = useWorkspaceWith({
      'notes/reading.org': '#+TITLE: Reading notes\n\n间隔重复比死记省时间\n',
    });
    renderPanel('/notes/reading');

    await user.type(
      await screen.findByLabelText('对工作区说话'),
      '写：把这篇文稿整理成一篇总结{Enter}',
    );

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('引用 1 份材料');

    const written = await createdNoteTexts(storage);
    expect(written).toHaveLength(1);
    expect(written[0]).toContain('* 间隔重复');
    expect(written[0]).toContain('来源：');
    expect(written[0]).toContain('- [[orgdown://note/reading][Reading notes]]');
  });

  it('brings up material that belongs with the page, and sends it only once kept', async () => {
    /*
     * "Bring the material up while writing" (`F-IA-005`): the workspace search
     * makes the shortlist, the agent says which of it belongs here, and the
     * result is offered rather than attached — a suggestion the user did not keep
     * must never be sent to anything (`ADR-0026`, `ADR-0038`).
     */
    const user = userEvent.setup();
    stubBridge(JSON.stringify({ related: [{ id: 'orgdown://note/plan', why: '都在讲同一个方法' }] }));
    useWorkspaceWith({
      'notes/reading.org': '#+TITLE: Reading notes\n\n间隔重复比死记省时间\n',
      'notes/plan.org': '#+TITLE: Plan\n\n间隔重复要安排复习时间\n',
    });
    renderPanel('/notes/reading');

    // The page's material has to be in the chips before there is anything to ask
    // about: the button is offered for what is actually on screen.
    const context = await screen.findByRole('group', { name: '对话可以读到的东西' });
    await within(context).findByRole('button', { name: '移除上下文：这篇文稿：Reading notes' });
    await user.click(await screen.findByRole('button', { name: '找相关材料' }));

    const panel = await screen.findByRole('region', { name: '相关材料' });
    expect(within(panel).getByText('Plan')).toBeInTheDocument();
    expect(within(panel).getByText('都在讲同一个方法')).toBeInTheDocument();
    // Offered, not attached: nothing has been added to what the chat may send.
    expect(screen.queryByRole('button', { name: /移除上下文：相关材料/ })).not.toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: '加进上下文' }));

    expect(
      screen.getByRole('button', { name: '移除上下文：相关材料（1 份）' }),
    ).toBeInTheDocument();
  });

  it('writes nothing when the agent explained instead of drafting', async () => {
    const user = userEvent.setup();
    stubBridge('材料里没有这周的内容，先记几条再试。');
    const storage = useWorkspaceWith();
    renderPanel('/');

    await user.type(await screen.findByLabelText('对工作区说话'), '写：写一篇周报{Enter}');

    expect(await screen.findByText(/材料里没有这周的内容/)).toBeInTheDocument();
    await expect(storage.list('notes')).resolves.toEqual([]);
  });

  it('searches the workspace when nothing is attached', async () => {
    const user = userEvent.setup();
    const fetchMock = stubBridge('你上周记过一条 [1]');
    useWorkspaceWith({
      'notes/plan.org': '#+TITLE: Plan\n\n先说结论：把复盘写进模板\n',
    });
    renderPanel('/');

    await user.type(await screen.findByLabelText('对工作区说话'), '复盘{Enter}');

    // Nothing on this page carries text, so the question retrieves: the prompt
    // is built from what the search found, and the answer lists it back.
    expect(await screen.findByText(/你上周记过一条/)).toBeInTheDocument();
    const prompt = promptOf(fetchMock);
    expect(prompt).toContain('复盘');
    expect(prompt).toContain('把复盘写进模板');
  });

  it('comes back to the conversation the workspace is holding', async () => {
    // Beside the workspace, not in it (`ADR-0009`): reopening the window
    // reopens the conversation, sources and all.
    useWorkspaceWith({
      '.orgdown/ai/chat.json': JSON.stringify({
        version: 1,
        turns: [
          {
            title: '问：上周的复盘在哪？',
            noteTitle: '上周的复盘在哪？',
            question: '上周的复盘在哪？',
            text: '在 9 月 7 日那条 [1]。',
            sources: [
              {
                reference: 'orgdown://journal/entry-1',
                label: '复盘要跟日程表一起做',
                day: '2026-09-07',
                text: '正文',
              },
            ],
          },
        ],
      }),
    });
    renderPanel('/');

    expect(await screen.findByText(/在 9 月 7 日那条/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '存成文稿' })).toBeInTheDocument();
  });

  it('keeps a second conversation instead of overwriting the first', async () => {
    /*
     * The promise a single transcript file could not keep (`F-IA-009`,
     * `ADR-0040`): starting another conversation must not cost the one before it.
     * Both are files; the panel shows the one the menu says it is showing.
     */
    const user = userEvent.setup();
    stubBridgeByPrompt((prompt) => (prompt.includes('第二问') ? '第二条回答 [1]' : '第一条回答 [1]'));
    const storage = useWorkspaceWith({
      'notes/plan.org': '#+TITLE: Plan\n\n复盘要跟日程表一起做\n',
    });
    renderPanel('/');

    await user.type(await screen.findByLabelText('对工作区说话'), '第一问{Enter}');
    await screen.findByText(/第一条回答/);

    // A new conversation, and a different question in it.
    await user.click(screen.getByRole('button', { name: /会话：/ }));
    await user.click(screen.getByRole('menuitem', { name: '新对话' }));
    await user.type(screen.getByLabelText('对工作区说话'), '第二问{Enter}');
    await screen.findByText(/第二条回答/);

    // The first answer is no longer on screen, and both conversations exist.
    expect(screen.queryByText(/第一条回答/)).not.toBeInTheDocument();
    const written = await storage.list('.orgdown/ai/chats');
    expect(written).toHaveLength(2);

    const bodies = await Promise.all(written.map((path) => storage.readText(path)));
    expect(bodies.filter((text) => (text ?? '').includes('第一问'))).toHaveLength(1);
    expect(bodies.filter((text) => (text ?? '').includes('第二问'))).toHaveLength(1);
    // Named after the question, because "新对话 / 新对话" is a list nobody can
    // choose from.
    expect(bodies.some((text) => (text ?? '').includes('"name": "第一问"'))).toBe(true);

    // And going back brings the first one back.
    await user.click(screen.getByRole('button', { name: /会话：/ }));
    await user.click(screen.getByRole('menuitem', { name: '第一问' }));

    expect(await screen.findByText(/第一条回答/)).toBeInTheDocument();
    expect(screen.queryByText(/第二条回答/)).not.toBeInTheDocument();
  });

  it('lets the user name a conversation, and remembers the name it was given', async () => {
    const user = userEvent.setup();
    stubBridge('回答 [1]');
    const storage = useWorkspaceWith({ 'notes/plan.org': '#+TITLE: Plan\n\n复盘\n' });
    renderPanel('/');

    await user.type(await screen.findByLabelText('对工作区说话'), '复盘{Enter}');
    await screen.findByText('回答 [1]');

    await user.click(screen.getByRole('button', { name: /会话：/ }));
    await user.click(screen.getByRole('menuitem', { name: '重命名…' }));
    const field = await screen.findByLabelText('会话名称');
    await user.clear(field);
    await user.type(field, '每周复盘{Enter}');

    // The name is in the file, so it survives the session that gave it.
    await waitFor(async () => {
      const written = await storage.list('.orgdown/ai/chats');
      expect(await storage.readText(written[0] as string)).toContain('"name": "每周复盘"');
    });
    expect(screen.getByRole('button', { name: '会话：每周复盘' })).toBeInTheDocument();
  });

  it('adopts the conversation this workspace had before', async () => {
    /*
     * The single file's contents are the user's words as much as anything else,
     * so upgrading must not look like they were never there: the old file is read
     * once, and the next exchange writes it under `chats/`.
     */
    const user = userEvent.setup();
    stubBridge('新的回答 [1]');
    const storage = useWorkspaceWith({
      'notes/plan.org': '#+TITLE: Plan\n\n复盘要跟日程表一起做\n',
      '.orgdown/ai/chat.json': JSON.stringify({
        version: 1,
        turns: [
          {
            title: '问：以前问过的',
            noteTitle: '以前问过的',
            question: '以前问过的',
            text: '以前的回答 [1]',
            sources: [],
          },
        ],
      }),
    });
    renderPanel('/');

    expect(await screen.findByText(/以前的回答/)).toBeInTheDocument();
    // The list says where the conversation came from, without the file having
    // been rewritten to say so.
    expect(screen.getByRole('button', { name: '会话：以前问过的' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('对工作区说话'), '接着问{Enter}');
    await screen.findByText(/新的回答/);

    await waitFor(async () => {
      const written = await storage.list('.orgdown/ai/chats');
      expect(written).toHaveLength(1);
      const text = await storage.readText(written[0] as string);
      expect(text).toContain('以前的回答');
      expect(text).toContain('接着问');
    });
  });

  it('writes the exchange down after asking', async () => {
    const user = userEvent.setup();
    stubBridge('复盘要跟日程表一起做 [1]');
    const storage = useWorkspaceWith({
      'notes/plan.org': '#+TITLE: Plan\n\n复盘要跟日程表一起做\n',
    });
    renderPanel('/');

    await user.type(await screen.findByLabelText('对工作区说话'), '复盘{Enter}');
    expect(await screen.findByText(/复盘要跟日程表一起做/)).toBeInTheDocument();

    // One file per conversation (`ADR-0040`), named by its id, holding the
    // question, the answer and the documents behind it.
    await waitFor(async () => {
      const written = (await storage.list('.orgdown/ai/chats')).at(0);
      expect(written).toBeDefined();
      const text = await storage.readText(written as string);
      expect(text).toContain('复盘要跟日程表一起做 [1]');
      expect(text).toContain('"question": "复盘"');
      expect(text).toContain('"name": "复盘"');
    });
  });

  it('turns a whole question into the terms the notes actually use', async () => {
    const user = userEvent.setup();
    const fetchMock = stubBridge('复盘要跟日程表一起做 [1]');
    useWorkspaceWith({
      'notes/plan.org': '#+TITLE: Plan\n\n先说结论：把复盘写进模板，跟日程表一起做\n',
    });
    renderPanel('/');

    /*
     * The bug this exists for: the search matches one phrase, so the old dock
     * fed it a sentence nobody wrote and found nothing. The question is reduced
     * to 「复盘」 and 「安排」-style terms first, and the question itself is only
     * the last resort.
     */
    await user.type(await screen.findByLabelText('对工作区说话'), '复盘怎么安排？{Enter}');

    expect(await screen.findByText(/复盘要跟日程表一起做/)).toBeInTheDocument();
    const prompt = promptOf(fetchMock);
    expect(prompt).toContain('把复盘写进模板');
    expect(prompt).toContain('复盘怎么安排？');
  });
});
