import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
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

const seed = (): void => {
  const storage = createMemoryStorage({
    'notes/reading.org': [
      '#+TITLE: Reading',
      '',
      'A claim with a citation[fn:source].',
      '',
      '[fn:source] The source behind the claim.',
      '',
      'An inline note[fn:: Written where it is cited].',
      '',
    ].join('\n'),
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
};

const renderNote = (): void => {
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/notes/reading']}>
        <Routes>
          <Route path="/notes/:slug" element={<NotePage />} />
        </Routes>
      </MemoryRouter>
    </CommandProvider>,
  );
};

describe('footnotes in the reference view', () => {
  it('counts named and inline footnotes as document material', async () => {
    seed();
    renderNote();

    const margin = await screen.findByRole('complementary', { name: '文稿侧栏' });
    expect(margin.querySelector('[data-evidence-stream]')).not.toBeNull();

    expect(
      await within(margin).findByRole('button', { name: '脚注 source' }),
    ).toBeInTheDocument();
    expect(within(margin).getByRole('button', { name: '脚注' })).toBeInTheDocument();
  });
});
