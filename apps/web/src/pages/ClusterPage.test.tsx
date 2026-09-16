import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { appendJournalEntry, createJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import ClusterPage from './ClusterPage';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must seed a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/** A workspace where one name is carried three ways. */
const seed = (): void => {
  const bucket = resolveJournalBucket(new Date(2026, 8, 7, 9), 'weekly');
  const draft = createJournalEntry('和客户对了一遍需求 #工作/项目A', {
    id: 'entry-1',
    now: new Date(2026, 8, 7, 9).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }

  workspaceRef.current = {
    storage: createMemoryStorage({
      [bucket.path]: appendJournalEntry('', draft, bucket),
      // Tagged, and nothing points at it.
      'notes/需求整理.org': '#+TITLE: 需求整理\n\n#工作/项目A 记下的要点\n',
      // Not tagged: it belongs because it points at the note with that name.
      'notes/会议记录.org':
        '#+TITLE: 会议记录\n\n见 [[orgdown://note/项目A][项目A]] 那一篇。\n',
      // The cluster's own note: flat, named by the last segment.
      'notes/项目A.org': '#+TITLE: 项目A\n\n这个项目的东西都指这里。\n',
      // Nothing to do with it.
      'notes/别的.org': '#+TITLE: 别的\n\n无关。\n',
    }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

const renderPage = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ClusterPage />
    </MemoryRouter>,
  );

afterEach(() => {
  workspaceRef.current = null;
});

describe('ClusterPage', () => {
  it('collects what the workspace says belongs to a name', async () => {
    seed();
    renderPage('/clusters?key=工作%2F项目A');

    // The name, and the two questions that found the members.
    expect(await screen.findByRole('heading', { level: 1, name: '工作/项目A' })).toBeInTheDocument();
    expect(screen.getByText(/tag:工作\/项目A/)).toBeInTheDocument();
    expect(screen.getByText(/link:项目A/)).toBeInTheDocument();

    const notes = await screen.findByRole('region', { name: '笔记' });
    expect(await within(notes).findByText('需求整理')).toBeInTheDocument();
    // A document that only links to the note is a member too, and says so.
    const linked = within(notes).getByText('会议记录').closest('a');
    expect(linked).not.toBeNull();
    expect(within(linked as HTMLElement).getByText('指到这篇笔记')).toBeInTheDocument();

    const entries = screen.getByRole('region', { name: '记录' });
    expect(within(entries).getByText(/和客户对了一遍需求/)).toBeInTheDocument();
  });

  it('leaves out what does not belong, and says which reading an empty one is', async () => {
    seed();
    renderPage('/clusters?key=没有这个名字');

    expect(await screen.findByText(/这个名字还没有任何记录/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '笔记' })).not.toBeInTheDocument();
    expect(screen.queryByText('别的')).not.toBeInTheDocument();
  });

  it('asks for a name when it was opened with none', async () => {
    seed();
    renderPage('/clusters');

    /*
     * Half of what `F-OE-013` asks for is finding one (`US-OE-013.4`), so a page
     * with no name says how names are written rather than showing nothing.
     */
    expect(await screen.findByText(/簇是一个名字/)).toBeInTheDocument();
  });
});
