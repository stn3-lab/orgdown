import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import InsightPage from './InsightPage';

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

/** Points the page at an empty workspace, which is enough for its shape. */
const useEmptyWorkspace = (): void => {
  workspaceRef.current = {
    storage: createMemoryStorage({}),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: vi.fn(async () => undefined),
  };
};

const renderPage = () =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/insight']}>
        <InsightPage />
      </MemoryRouter>
    </CommandProvider>,
  );

describe('InsightPage', () => {
  it('is one page named once, with the week it is counting in the header', () => {
    useEmptyWorkspace();
    renderPage();

    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent('光阴');
    expect(screen.getByText(/^本周 · .+ – .+$/u)).toBeInTheDocument();
  });

  it('puts the statistics above the calendar', async () => {
    /*
     * `ADR-0288`: the numbers are the answer and the calendar is the detail, so
     * the page opens with what the week held and scrolls into the grid.
     */
    useEmptyWorkspace();
    renderPage();

    const week = await screen.findByRole('group', { name: '本周' });
    const calendar = await screen.findByRole('region', { name: '日历' });
    expect(
      week.compareDocumentPosition(calendar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
