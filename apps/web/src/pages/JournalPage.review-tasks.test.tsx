import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import JournalPage from './JournalPage';

/** The bucket today's captures land in, for reading back what was written. */
const todayBucketPath = (): string => {
  const today = toLocalDay(new Date());
  const [year, month, date] = today.split('-').map(Number);
  const bucket = resolveJournalBucket(new Date(year as number, (month as number) - 1, date as number), 'weekly');
  return `journal/${year}/${bucket.id}.org`;
};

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

/** A bucket file holding one entry, dated today. */
const todayWith = (content: string): Record<string, string> => {
  const today = toLocalDay(new Date());
  const [year, month, date] = today.split('-').map(Number);
  const at = new Date(year as number, (month as number) - 1, date as number, 9, 0);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry(content, { id: 'this-week', now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return { [`journal/${year}/${bucket.id}.org`]: appendJournalEntry('', draft, bucket) };
};

/** Points the page at a workspace holding one entry from today. */
const useWorkspaceWith = (files: Record<string, string>): void => {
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

/** Answers the agent bridge with one canned response. */
const stubBridge = (body: unknown) => {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(body),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderPage = () =>
  render(
    <CommandProvider>
      <SettingsDialogProvider>
        <MemoryRouter initialEntries={['/timeline']}>
          <JournalPage />
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('turning a review into tasks', () => {
  it('writes the chosen lines into today’s record as tasks', async () => {
    /*
     * The task list derives its tasks from the files (`ADR-0002`), so "sync" is
     * the wrong word: a `- [ ]` line written here *is* a task, and this test
     * reads the file to prove it landed.
     */
    stubBridge({
      text: [
        '## 做了什么',
        '- 和产品确认了排期',
        '',
        '## 还没做完',
        '- 把排期写进模板 [1]（9月14日）',
        '',
        '## 值得接上的线头',
        '- 间隔重复的安排还没试一周',
      ].join('\n'),
      agent: 'codex',
    });
    // A review of nothing spends no request, so the week has to have something
    // in it — which is what the reader would have written.
    useWorkspaceWith(todayWith('和产品确认了排期 #项目'));
    renderPage();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '回顾' }));
    await user.click(screen.getByRole('menuitem', { name: '回顾本周' }));
    await screen.findByText('回顾：本周');

    await user.click(await screen.findByRole('button', { name: '变成待办' }));

    // The two sections about work are offered; what happened is not.
    expect(screen.queryByLabelText('把它变成待办：和产品确认了排期')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('把它变成待办：间隔重复的安排还没试一周'));
    await user.click(screen.getByRole('button', { name: /写进今天的记录（1 件）/u }));

    await waitFor(async () => {
      await expect(workspaceRef.current?.storage.readText(todayBucketPath())).resolves.toContain(
        '- [ ] 把排期写进模板',
      );
    });
    // The one that was unchecked was not written.
    const written = await workspaceRef.current?.storage.readText(todayBucketPath());
    expect(written).not.toContain('间隔重复的安排还没试一周');
  });

  it('offers nothing when the review left nothing to do', async () => {
    stubBridge({ text: '## 做了什么\n- 忙了一天\n\n## 还没做完\n- （无）', agent: 'codex' });
    useWorkspaceWith(todayWith('忙了一天'));
    renderPage();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '回顾' }));
    await user.click(screen.getByRole('menuitem', { name: '回顾本周' }));
    await screen.findByText('回顾：本周');

    expect(screen.queryByRole('button', { name: '变成待办' })).not.toBeInTheDocument();
  });
});
