import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
 * The neighbours come from the user's own tags and links, so the fixture has to
 * hold the edge: an entry from this week and a note that shares its tag but is
 * not in the week at all.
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

const renderPage = (entry = '/timeline') =>
  render(
    <CommandProvider>
      <SettingsDialogProvider>
        <MemoryRouter initialEntries={[entry]}>
          <JournalPage />
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});


describe('a review of one settled task', () => {
  it('reviews the document it lives in, with what is connected to it', async () => {
    /*
     * `F-LR-003` US3.2: the note says "完成于 9月8日，8 天了——看看它留下了
     * 什么", and this is what that leads to. The material is the document the
     * task lives in; what the user's own tags connect to it comes along as
     * related material, which is the honest reading of "associated notes".
     */
    const fetchMock = stubBridge({ text: '这件事\n- 结论已经写下来了 [1]', agent: 'codex' });
    useWorkspaceWith({
      ...todayWith('* DONE 交报告 #项目\n  结论写在了回顾里。'),
      'notes/interval.org': '#+TITLE: 间隔重复\n\n比死记硬背省时间 #项目\n',
    });
    renderPage('/timeline?review=task&kind=journal&id=this-week');

    expect(await screen.findByText('回顾：这件事')).toBeInTheDocument();
    const call = fetchMock.mock.calls[0] as unknown as
      | [string, { readonly body: string }]
      | undefined;
    const prompt = (JSON.parse(call?.[1].body ?? '{}') as { prompt: string }).prompt;
    expect(prompt).toContain('交报告');
    // And the address is spent: a reload is not a second request.
    expect(prompt).toContain('相邻的记录（不在这个时间范围里）');
    expect(prompt).toContain('比死记硬背省时间');
  });
});

describe('a review with neighbours', () => {
  it('offers what sits next to the week, marked as not being in it', async () => {
    const fetchMock = stubBridge({ text: '做了什么\n- 读了点东西 [1]（9月15日）', agent: 'codex' });
    useWorkspaceWith({
      ...todayWith('开始整理间隔重复的笔记 #读书'),
      'notes/interval.org': '#+TITLE: 间隔重复\n\n比死记硬背省时间 #读书\n',
    });
    renderPage();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '回顾' }));
    await user.click(screen.getByRole('menuitem', { name: '回顾本周' }));

    expect(await screen.findByText('回顾：本周')).toBeInTheDocument();
    const call = fetchMock.mock.calls[0] as unknown as
      | [string, { readonly body: string }]
      | undefined;
    const prompt = (JSON.parse(call?.[1].body ?? '{}') as { prompt: string }).prompt;

    /*
     * The note does not contain anything the period does, and it is not in the
     * week — it is reached through the tag they share. It is offered under its
     * own heading so the agent cannot write it up as something that happened
     * this week.
     */
    expect(prompt).toContain('相邻的记录（不在这个时间范围里）');
    expect(prompt).toContain('比死记硬背省时间');
    // The source list says the same thing to the reader.
    expect(await screen.findByText('（相邻）')).toBeInTheDocument();
  });

  it('offers nothing when nothing is connected to the week', async () => {
    const fetchMock = stubBridge({ text: '做了什么\n- （无）', agent: 'codex' });
    useWorkspaceWith(todayWith('一句没有标签也没有链接的话'));
    renderPage();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '回顾' }));
    await user.click(screen.getByRole('menuitem', { name: '回顾本周' }));

    expect(await screen.findByText('回顾：本周')).toBeInTheDocument();
    const call = fetchMock.mock.calls[0] as unknown as
      | [string, { readonly body: string }]
      | undefined;
    const prompt = (JSON.parse(call?.[1].body ?? '{}') as { prompt: string }).prompt;
    expect(prompt).not.toContain('相邻的记录（不在这个时间范围里）');
    expect(screen.queryByText('（相邻）')).not.toBeInTheDocument();
  });
});
