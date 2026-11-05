import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { appendJournalEntry, createJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { ChatPanelProvider } from '../store/ChatPanelProvider';
import ChatHome from './ChatHome';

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

/** Points the home surface at a workspace holding the given files. */
const useWorkspaceWith = (files: Record<string, string> = {}): StoragePort => {
  const storage = createMemoryStorage(files);
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', chatPlacement: 'home' },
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

const renderHome = () =>
  render(
    <ChatPanelProvider>
      <MemoryRouter>
        <ChatHome />
      </MemoryRouter>
    </ChatPanelProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ChatHome', () => {
  it('puts the caret in the box, which is the promise the surface makes', async () => {
    useWorkspaceWith();
    renderHome();

    expect(await screen.findByLabelText('对工作区说话')).toHaveFocus();
  });

  it('shows what the box can do without explaining its command syntax', async () => {
    const user = userEvent.setup();
    useWorkspaceWith();
    renderHome();

    const box = await screen.findByLabelText('对工作区说话');
    expect(box).toHaveAttribute('placeholder', '问点什么…');
    await user.click(screen.getByRole('tab', { name: '写' }));
    expect(box).toHaveValue('写：');
    expect(box).toHaveAttribute('placeholder', '写一篇什么…');
    await user.click(screen.getByRole('tab', { name: '问' }));
    expect(box).toHaveValue('');
    expect(box).toHaveAttribute('placeholder', '问点什么…');
  });

  it('says what today holds, and offers the timeline', async () => {
    // Written the way the application writes, so the numbers come from real
    // entries rather than from a fixture that only looks like one.
    const at = new Date();
    const bucket = resolveJournalBucket(at, 'weekly');
    const first = createJournalEntry('买燕麦奶', { id: 'today-1', now: at.toISOString() });
    const second = createJournalEntry('- [ ] 写周报', { id: 'today-2', now: at.toISOString() });
    if (first === null || second === null) {
      throw new Error('Fixture entries must not be empty.');
    }
    useWorkspaceWith({
      [bucket.path]: appendJournalEntry(appendJournalEntry('', first, bucket), second, bucket),
    });
    renderHome();

    // Two numbers and a way out: a starting point, not a dashboard.
    expect(await screen.findByText(/今天 2 条记录 · 1 件待办/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '打开随记' })).toHaveAttribute('href', '/timeline');
  });

  it('writes what the user asked to keep, without leaving the surface', async () => {
    const user = userEvent.setup();
    const storage = useWorkspaceWith();
    renderHome();

    await user.type(await screen.findByLabelText('对工作区说话'), '记住：周三前交报告{Enter}');

    await waitFor(async () => {
      const buckets = await storage.list('journal');
      expect(buckets).toHaveLength(1);
      await expect(storage.readText(buckets[0] as string)).resolves.toContain('周三前交报告');
    });
    expect(await screen.findByRole('status')).toHaveTextContent('已记进随记');
  });

  it('searches the workspace to answer, and shows what it read', async () => {
    const user = userEvent.setup();
    const fetchMock = stubBridge('复盘要跟日程表一起做 [1]');
    useWorkspaceWith({
      'notes/plan.org': '#+TITLE: Plan\n\n复盘要跟日程表一起做\n',
    });
    renderHome();

    await user.type(await screen.findByLabelText('对工作区说话'), '复盘{Enter}');

    expect(await screen.findByText(/复盘要跟日程表一起做/)).toBeInTheDocument();
    // Nothing is attached on this surface, so the question retrieves — and the
    // material it found is what the prompt carries.
    const [, init] = fetchMock.mock.calls.at(-1) as unknown as [string, { body: string }];
    expect((JSON.parse(init.body) as { prompt: string }).prompt).toContain('复盘要跟日程表一起做');
  });
});
