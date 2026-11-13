import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router-dom';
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

/** Reads the prompt sent to the workspace-answer endpoint. */
const answerPromptOf = (
  fetchMock: ReturnType<typeof stubBridge>,
): string => {
  const calls = fetchMock.mock.calls as unknown as ReadonlyArray<
    readonly [string, { readonly body: string }]
  >;
  const call = calls.find(
    ([url]) => url === '/agents/run',
  );
  return (
    JSON.parse(call?.[1].body ?? '{}') as { readonly prompt?: string }
  ).prompt ?? '';
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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
    const prompt = answerPromptOf(fetchMock);
    expect(prompt).toContain('和产品确认了排期');
    expect(prompt).toContain('问题：排期');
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
    const prompt = answerPromptOf(fetchMock);
    expect(prompt).toContain('搜索：拖延');
    expect(prompt).toContain('和产品确认了排期');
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
