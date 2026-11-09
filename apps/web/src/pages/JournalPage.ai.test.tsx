import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { CommandProvider } from '@/features/commands';
import JournalPage from './JournalPage';

/**
 * Answers the agent bridge with one canned response.
 * @param status - HTTP status to answer with.
 * @param body - JSON payload.
 * @returns The fetch mock.
 */
const stubBridge = (status: number, body: unknown) => {
  const fetchMock = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

/**
 * Answers the bridge with one response per call, in order.
 * @param bodies - Payloads to answer with; the last one repeats.
 * @returns The fetch mock.
 */
const stubBridgeSequence = (bodies: readonly unknown[]) => {
  let call = 0;
  const fetchMock = vi.fn(async () => {
    const body = bodies[Math.min(call, bodies.length - 1)];
    call += 1;
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify(body),
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

/** Stands in for the window chrome's one search entrance. */
const TitlebarSearchLink = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/?search=1')}>
      窗口搜索
    </button>
  );
};

const renderPage = () =>
  render(
    <WorkspaceProvider>
      <CommandProvider>
          <MemoryRouter>
            <JournalPage />
            <TitlebarSearchLink />
          </MemoryRouter>
      </CommandProvider>
    </WorkspaceProvider>,
  );

/**
 * Opens an entry's overflow menu.
 *
 * Commands live one deliberate step away, the way the card's footer is meant to
 * read; the test walks the same path a person does.
 *
 * @param user - User event handle.
 * @param index - Which entry, when the page holds several.
 */
const openEntryActions = async (user: UserEvent, index = 0): Promise<void> => {
  const triggers = await screen.findAllByRole('button', { name: '更多操作' });
  await user.click(triggers[index]);
};

/**
 * Captures an entry and waits for it to appear.
 * @param content - Entry text.
 * @returns The user event handle.
 */
const capture = async (content: string) => {
  const user = userEvent.setup();
  renderPage();
  const composer = await screen.findByLabelText('写点什么');
  await user.click(composer);
  await user.type(composer, content);
  await user.keyboard('{Enter}');
  await waitFor(() => expect(screen.getByText(content)).toBeInTheDocument());
  return user;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AI polish', () => {
  it('sends the entry to the local agent and writes the answer back', async () => {
    const fetchMock = stubBridge(200, { text: '润色后的内容', agent: 'codex' });
    const user = await capture('原始内容');

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'AI 润色' }));

    await waitFor(() => expect(screen.getByText('润色后的内容')).toBeInTheDocument());
    expect(screen.queryByText('原始内容')).not.toBeInTheDocument();

    // The prompt carries the entry, and goes to the bridge rather than a model.
    /*
     * The agent's call, found by its address: the shell also asks the bridge what
     * plugins are installed (`ADR-0134`), and "the first request the page made"
     * is not what this assertion is about.
     */
    const calls = fetchMock.mock.calls as unknown as [string, { body: string }][];
    const [url, init] = calls.find(([called]) => called === '/agents/run') ?? ['', { body: '{}' }];
    expect(url).toBe('/agents/run');
    expect(JSON.parse(init.body)).toMatchObject({ prompt: expect.stringContaining('原始内容') });
  });

  it('leaves an agent-made change as undoable as a typed one', async () => {
    stubBridge(200, { text: '润色后的内容' });
    const user = await capture('原始内容');

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'AI 润色' }));
    await waitFor(() => expect(screen.getByText('润色后的内容')).toBeInTheDocument());

    await user.keyboard('{Control>}z{/Control}');

    // An agent that surprises the user must not be harder to reverse than a typo.
    await waitFor(() => expect(screen.getByText('原始内容')).toBeInTheDocument());
  });

  it('explains what is missing instead of failing silently', async () => {
    stubBridge(503, { error: 'No local agent configured for "codex".', configured: [] });
    const user = await capture('原始内容');

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'AI 润色' }));

    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('No local agent configured');
    // And the entry is untouched.
    await waitFor(() => expect(screen.getByText('原始内容')).toBeInTheDocument());
  });
});

describe('asking the workspace a question', () => {
  /** Opens the search and types a query. */
  const searchFor = async (user: UserEvent, query: string) => {
    await user.click(screen.getByRole('button', { name: '窗口搜索' }));
    await user.type(await screen.findByLabelText('搜索工作区'), query);
    /*
     * Wait for the result, not for the count line: the count renders before the
     * debounced search has run, so "找到 0 条" is on screen for a moment even
     * when something will be found.
     */
    await waitFor(() => expect(screen.getByText('找到 1 条')).toBeInTheDocument());
  };

  it('answers from the results, and lists what it was given', async () => {
    const fetchMock = stubBridge(200, {
      text: '排期是周一和产品确认的 [1]。',
      agent: 'codex',
    });
    const user = await capture('和产品确认了排期');

    await searchFor(user, '排期');
    await user.click(screen.getByRole('button', { name: '问一问' }));

    expect(await screen.findByText('排期是周一和产品确认的 [1]。')).toBeInTheDocument();
    // The sources are listed, numbered the way the answer cites them.
    expect(screen.getByText(/\[1\] 和产品确认了排期/)).toBeInTheDocument();

    // What the agent received is exactly what the card lists.
    const call = fetchMock.mock.calls[0] as unknown as
      | [string, { readonly body: string }]
      | undefined;
    const body = JSON.parse(call?.[1].body ?? '{}') as { prompt: string };
    expect(body.prompt).toContain('和产品确认了排期');
    expect(body.prompt).toContain('问题：排期');
  });

  it('looks for what the words could not find, when asked', async () => {
    const fetchMock = stubBridge(200, { text: '1. 讲的是同一件事\n', agent: 'codex' });
    const user = await capture('和产品确认了排期');

    /*
     * A query that shares no word with anything: the scan is honest about
     * finding nothing, and the question a scan cannot answer is still a good
     * one (`F-IA-003`).
     */
    await user.click(screen.getByRole('button', { name: '窗口搜索' }));
    await user.type(await screen.findByLabelText('搜索工作区'), '拖延');
    expect(await screen.findByText('没有找到匹配的记录。')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '让 agent 按意思找找看' }));

    expect(await screen.findByText('讲的是同一件事')).toBeInTheDocument();
    expect(screen.getByText(/按意思找到 1 条/)).toBeInTheDocument();
    expect(screen.getByText(/由 codex 判断/)).toBeInTheDocument();

    // The whole point: what was sent was the *index*, not a set of hits.
    const call = fetchMock.mock.calls[0] as unknown as
      | [string, { readonly body: string }]
      | undefined;
    const body = JSON.parse(call?.[1].body ?? '{}') as { prompt: string };
    expect(body.prompt).toContain('搜索：拖延');
    expect(body.prompt).toContain('和产品确认了排期');
    /*
     * And the agent's answer is a view: the entry it pointed at is still there,
     * unchanged — finding is not writing (`ADR-0036`).
     */
    expect(screen.getAllByText('和产品确认了排期').length).toBeGreaterThan(0);
  });

  it('searches while typing without spending a request', async () => {
    const fetchMock = stubBridge(200, { text: '不该出现', agent: 'codex' });
    const user = await capture('和产品确认了排期');

    await searchFor(user, '排期');

    // Typing is a search; asking is a decision.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('passes on why the agent could not answer', async () => {
    stubBridge(503, { error: 'No local agent configured for "codex".', configured: [] });
    const user = await capture('和产品确认了排期');

    await searchFor(user, '排期');
    await user.click(screen.getByRole('button', { name: '问一问' }));

    // The bridge's own explanation, shown by the notice every agent failure
    // uses — the answer card stays empty rather than guessing why.
    expect(await screen.findByRole('status')).toHaveTextContent('No local agent configured');
    expect(screen.queryByLabelText('问答')).not.toBeInTheDocument();
  });

  it('takes a follow-up in the same conversation, on the same material', async () => {
    const fetchMock = stubBridgeSequence([
      { text: '排期是周一和产品确认的 [1]。', agent: 'codex' },
      { text: '第二点是分批上线 [1]。', agent: 'codex' },
    ]);
    const user = await capture('和产品确认了排期');

    await searchFor(user, '排期');
    await user.click(screen.getByRole('button', { name: '问一问' }));
    await screen.findByText('排期是周一和产品确认的 [1]。');

    /*
     * Asking again is the same act with the same material, so the card keeps
     * the first answer and the second question does not have to repeat it.
     */
    await user.type(screen.getByLabelText('继续问'), '那第二点呢？{Enter}');
    await screen.findByText('第二点是分批上线 [1]。');

    expect(screen.getByText('排期是周一和产品确认的 [1]。')).toBeInTheDocument();

    const call = fetchMock.mock.calls[1] as unknown as
      | [string, { readonly body: string }]
      | undefined;
    const body = JSON.parse(call?.[1].body ?? '{}') as { prompt: string };
    expect(body.prompt).toContain('此前的对话：');
    expect(body.prompt).toContain('你：排期是周一和产品确认的 [1]。');
    expect(body.prompt).toContain('问题：那第二点呢？');
  });
});

describe('a review the address asked for', () => {
  it('opens the week’s review when the nudge sent the reader here', async () => {
    const fetchMock = stubBridge(200, { text: '做了什么\n- （无）', agent: 'codex' });

    /*
     * The nudge is drawn by the shell, so it can appear on any page: it leads
     * here with `?review=week` rather than reaching across pages to open a
     * panel, which is this page's own rule for what an address means
     * (`F-LR-003`, `ADR-0025`). The stand-in link is what the nudge renders.
     */
    render(
      <WorkspaceProvider>
        <CommandProvider>
            <MemoryRouter initialEntries={['/timeline']}>
              <Routes>
                <Route
                  path="/timeline"
                  element={
                    <>
                      <Link to="/timeline?review=week">开始回顾</Link>
                      <JournalPage />
                    </>
                  }
                />
              </Routes>
            </MemoryRouter>
        </CommandProvider>
      </WorkspaceProvider>,
    );

    // A review of nothing is nothing to spend a request on, so the period has
    // to have something in it — which is what the reader would have written.
    const user = userEvent.setup();
    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, '和产品确认了排期');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('和产品确认了排期')).toBeInTheDocument());

    await user.click(screen.getByRole('link', { name: '开始回顾' }));

    expect(await screen.findByText('回顾：本周')).toBeInTheDocument();
    const call = fetchMock.mock.calls[0] as unknown as
      | [string, { readonly body: string }]
      | undefined;
    const prompt = (JSON.parse(call?.[1].body ?? '{}') as { prompt: string }).prompt;
    expect(prompt).toContain('时间范围：本周');
  });
});

describe('reviewing a period', () => {
  it('reviews what the period contains, and only that', async () => {
    const fetchMock = stubBridge(200, {
      text: '做了什么\n- 和产品确认了排期 [1]（9月14日）',
      agent: 'codex',
    });
    const user = await capture('和产品确认了排期');

    await user.click(screen.getByRole('button', { name: '回顾' }));
    await user.click(screen.getByRole('menuitem', { name: '回顾本周' }));
    // The review names its range, and lists what it was given.
    expect(await screen.findByText('回顾：本周')).toBeInTheDocument();
    expect(screen.getByText(/做了什么/)).toBeInTheDocument();
    expect(screen.getByText(/\[1\] 和产品确认了排期/)).toBeInTheDocument();

    const call = fetchMock.mock.calls[0] as unknown as
      | [string, { readonly body: string }]
      | undefined;
    const prompt = (JSON.parse(call?.[1].body ?? '{}') as { prompt: string }).prompt;
    expect(prompt).toContain('时间范围：本周');
    expect(prompt).toContain('和产品确认了排期');
    expect(prompt).toContain('「做了什么」「还没做完」「值得接上的线头」');
  });

});
