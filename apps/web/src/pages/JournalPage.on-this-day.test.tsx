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

/*
 * "On this day" reaches back a year, so the fixture has to hold an entry from
 * one: a test that only ever had today's entries would pass by never finding
 * anything.
 */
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

/** A bucket file holding one entry, dated in the given year on today's date. */
const aYearAgo = (content: string): Record<string, string> => {
  const today = toLocalDay(new Date());
  const [year, month, date] = today.split('-').map(Number);
  const lastYear = (year as number) - 1;
  const at = new Date(lastYear, (month as number) - 1, date as number, 9, 0);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry(content, { id: 'last-year', now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return { [`journal/${lastYear}/${bucket.id}.org`]: appendJournalEntry('', draft, bucket) };
};

/** Points the page at a workspace. */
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

describe('the review of this date in earlier years', () => {
  it('looks back a year, and cites what it found', async () => {
    const fetchMock = stubBridge({ text: '去年今天\n- 开始写日记 [1]', agent: 'codex' });
    useWorkspaceWith(aYearAgo('开始写日记'));
    renderPage();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '回顾' }));
    await user.click(screen.getByRole('menuitem', { name: '历史上的今天' }));

    // The answer names the comparison, and the prompt carries last year's words.
    expect(await screen.findByText('回顾：往年的今天')).toBeInTheDocument();
    const call = fetchMock.mock.calls[0] as unknown as
      | [string, { readonly body: string }]
      | undefined;
    const prompt = (JSON.parse(call?.[1].body ?? '{}') as { prompt: string }).prompt;
    expect(prompt).toContain('往年的今天');
    expect(prompt).toContain('开始写日记');
  });

  it('says so instead of asking, when there is nothing to compare with', async () => {
    // Nothing from earlier years: an agent asked about an empty list would
    // answer about nothing, at the cost of a request.
    const fetchMock = stubBridge({ text: '不该发生的回答', agent: 'codex' });
    useWorkspaceWith({});
    renderPage();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '回顾' }));
    await user.click(screen.getByRole('menuitem', { name: '历史上的今天' }));

    await waitFor(() => {
      expect(screen.getByText(/往年的今天还没有记录/)).toBeInTheDocument();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
