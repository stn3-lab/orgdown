import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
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

/** Answers the agent bridge with one canned response. */
const stubBridge = (body: unknown): void => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(body),
    })),
  );
};

/** Seeds one note and installs it as the workspace. */
const seed = (body: string): StoragePort => {
  const storage = createMemoryStorage({
    'notes/plan.org': `#+TITLE: Plan\n\n${body}\n`,
  });
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return storage;
};

const renderApp = () =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/notes/plan']}>
        <Routes>
          <Route path="/notes/:slug" element={<NotePage />} />
        </Routes>
      </MemoryRouter>
    </CommandProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('editing a note with the agent', () => {
  it('shows what would change, and writes only what was accepted', async () => {
    const storage = seed('* 一级\n*** 三级标题\n- 列出的事项');
    /*
     * Two edits in one answer: the heading level the user asked for, and a
     * reworded list item they did not. Accepting the first and dropping the
     * second is the whole point of the mode (`US-IA-007-006`).
     */
    stubBridge({
      text: '说明放在块外。\n```org\n* 一级\n** 三级标题\n- 逐项列出的事项\n```',
      agent: 'codex',
    });
    const user = userEvent.setup();
    renderApp();

    await screen.findByLabelText('文稿正文');
    await user.click(screen.getByRole('button', { name: '更多文稿操作' }));
    await user.click(screen.getByRole('menuitem', { name: '让 agent 改一遍' }));
    await user.type(
      await screen.findByLabelText('修改要求'),
      '把所有三级标题提升为二级标题',
    );
    await user.click(screen.getByRole('button', { name: '开始' }));

    // The prose the agent wrote around the block is shown; the block itself is
    // the comparison.
    expect(await screen.findByText('说明放在块外。')).toBeInTheDocument();
    expect(await screen.findByText('由 codex 完成')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '采纳第 1 处改动' })).toBeChecked();
    const second = await screen.findByRole('checkbox', { name: '采纳第 2 处改动' });

    await user.click(second);
    await user.click(screen.getByRole('button', { name: '应用选中的改动' }));

    await waitFor(async () => {
      const text = await storage.readText('notes/plan.org');
      // The accepted change landed; the dropped one did not.
      expect(text).toContain('** 三级标题');
      expect(text).toContain('- 列出的事项');
      expect(text).not.toContain('- 逐项列出的事项');
    });
  });

  it('offers nothing to apply when the agent only explained itself', async () => {
    seed('* 一级');
    // No fenced block: the agent answered a question instead of rewriting.
    stubBridge({ text: '这条要求需要先确认目标读者是谁。', agent: 'codex' });
    const user = userEvent.setup();
    renderApp();

    await screen.findByLabelText('文稿正文');
    await user.click(screen.getByRole('button', { name: '更多文稿操作' }));
    await user.click(screen.getByRole('menuitem', { name: '让 agent 改一遍' }));
    await user.type(await screen.findByLabelText('修改要求'), '改得更专业');
    await user.click(screen.getByRole('button', { name: '开始' }));

    expect(await screen.findByText('这条要求需要先确认目标读者是谁。')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '应用选中的改动' })).not.toBeInTheDocument();
  });
});
