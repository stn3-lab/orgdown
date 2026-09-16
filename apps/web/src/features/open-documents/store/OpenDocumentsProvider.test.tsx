import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Workspace } from '@/app/providers/workspace-context';
import { createMemoryStorage } from '@/shared/lib/storage';
import { OpenDocumentsProvider } from './OpenDocumentsProvider';
import { useOpenDocuments } from './open-documents-context';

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

/**
 * Points the provider at a workspace.
 *
 * @param settings - What the workspace file says.
 * @param status - How far the carrier has been resolved.
 */
const useWorkspaceWith = (
  settings: Partial<Workspace['settings']>,
  status: Workspace['status'],
): void => {
  workspaceRef.current = {
    storage: createMemoryStorage(),
    status,
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', ...settings },
    connectDirectory: async () => false,
    updateSettings: vi.fn(async () => undefined),
  };
};

/** What the window holds, and the two acts that change it. */
const Window = () => {
  const documents = useOpenDocuments();
  return (
    <div>
      <p>tabs: {documents?.tabs.join('、')}</p>
      <p>active: {documents?.active ?? 'none'}</p>
      <p>pinned: {documents?.pinned.join('、')}</p>
      <p>closed: {documents?.recentlyClosed.join('、')}</p>
      <button
        type="button"
        onClick={() => {
          documents?.remember('新的');
        }}
      >
        打开新的
      </button>
      <button
        type="button"
        onClick={() => {
          documents?.togglePin('甲');
        }}
      >
        固定甲
      </button>
      <button
        type="button"
        onClick={() => {
          documents?.close('甲');
        }}
      >
        关掉甲
      </button>
      <button
        type="button"
        onClick={() => {
          documents?.reopenClosed();
        }}
      >
        重开
      </button>
    </div>
  );
};

const renderWindow = () =>
  render(
    <OpenDocumentsProvider>
      <Window />
    </OpenDocumentsProvider>,
  );

describe('the window’s open notes, as the workspace remembers them', () => {
  it('takes the file’s list once the workspace is readable, without writing it back', async () => {
    /*
     * The carrier is resolved after the first paint (`ADR-0002`), so a provider
     * that seeded itself on mount seeded itself from the *defaults* — and then
     * recorded them, which is how a restarted window forgot the documents it had
     * been told to resume (`AC-OE-005.4`).
     */
    useWorkspaceWith({ openTabs: ['甲'], activeTab: '甲', pinnedNotes: ['乙'] }, 'resolving');
    const { rerender } = renderWindow();

    // Nothing is adopted while the workspace is unreadable: the defaults are not
    // a list of open notes.
    expect(screen.getByText(/^tabs:$/)).toBeInTheDocument();
    expect(screen.getByText(/^pinned:$/)).toBeInTheDocument();

    useWorkspaceWith({ openTabs: ['甲'], activeTab: '甲', pinnedNotes: ['乙'] }, 'indexeddb');
    rerender(
      <OpenDocumentsProvider>
        <Window />
      </OpenDocumentsProvider>,
    );

    expect(await screen.findByText('tabs: 甲')).toBeInTheDocument();
    expect(screen.getByText('active: 甲')).toBeInTheDocument();
    expect(screen.getByText('pinned: 乙')).toBeInTheDocument();
    // The list came from the file, so it is not news to the file.
    expect(workspaceRef.current?.updateSettings).not.toHaveBeenCalled();
  });

  it('records what the reader opens, and which one is in front', async () => {
    useWorkspaceWith({ openTabs: ['甲'], activeTab: '甲' }, 'memory');
    const user = userEvent.setup();
    renderWindow();
    await screen.findByText('tabs: 甲');

    await user.click(screen.getByRole('button', { name: '打开新的' }));

    await waitFor(() => {
      expect(workspaceRef.current?.updateSettings).toHaveBeenCalledWith({
        openTabs: ['甲', '新的'],
        activeTab: '新的',
      });
    });
  });

  it('records a pin, which outlives the tab', async () => {
    useWorkspaceWith({ openTabs: ['甲'], activeTab: '甲' }, 'memory');
    const user = userEvent.setup();
    renderWindow();
    await screen.findByText('tabs: 甲');

    await user.click(screen.getByRole('button', { name: '固定甲' }));

    await waitFor(() => {
      expect(workspaceRef.current?.updateSettings).toHaveBeenCalledWith({ pinnedNotes: ['甲'] });
    });
  });

  it('keeps a note opened while the workspace was still being read', async () => {
    /*
     * The file's list is the session that was, and a note clicked while the
     * carrier was still resolving is newer than it: the two are joined rather
     * than one of them winning, and the newer one is in front.
     */
    useWorkspaceWith({}, 'resolving');
    const user = userEvent.setup();
    const { rerender } = renderWindow();

    await user.click(screen.getByRole('button', { name: '打开新的' }));
    useWorkspaceWith({ openTabs: ['甲'], activeTab: '甲' }, 'memory');
    rerender(
      <OpenDocumentsProvider>
        <Window />
      </OpenDocumentsProvider>,
    );

    expect(await screen.findByText('tabs: 甲、新的')).toBeInTheDocument();
    expect(screen.getByText('active: 新的')).toBeInTheDocument();
    // And the note that was opened is written, because the file does not have it.
    await waitFor(() => {
      expect(workspaceRef.current?.updateSettings).toHaveBeenCalledWith({
        openTabs: ['甲', '新的'],
        activeTab: '新的',
      });
    });
  });

  it('remembers what was closed, and gives it back', async () => {
    /*
     * Both halves of `AC-OE-005.5`: the switcher offers what was just shut, and
     * one command gives it back. The list is the workspace's, like the tabs it
     * came from — and a note that is open again is not on it.
     */
    useWorkspaceWith({ openTabs: ['甲', '乙'], activeTab: '乙' }, 'memory');
    const user = userEvent.setup();
    renderWindow();
    await screen.findByText('tabs: 甲、乙');

    await user.click(screen.getByRole('button', { name: '关掉甲' }));
    expect(screen.getByText('closed: 甲')).toBeInTheDocument();
    expect(screen.getByText('tabs: 乙')).toBeInTheDocument();
    // Closing is what the file is told about; reopening puts the list back to
    // what the file already says (`[]`), which is not a change to write.
    expect(workspaceRef.current?.updateSettings).toHaveBeenCalledWith({
      recentlyClosed: ['甲'],
    });

    await user.click(screen.getByRole('button', { name: '重开' }));

    expect(screen.getByText('tabs: 乙、甲')).toBeInTheDocument();
    expect(screen.getByText(/^closed:$/)).toBeInTheDocument();
  });

  it('takes a note off the closed list when it is opened from somewhere else', async () => {
    useWorkspaceWith({ recentlyClosed: ['新的'] }, 'memory');
    const user = userEvent.setup();
    renderWindow();
    await screen.findByText('closed: 新的');

    // A link, the switcher, the notes list — every way in goes through `remember`.
    await user.click(screen.getByRole('button', { name: '打开新的' }));

    expect(screen.getByText(/^closed:$/)).toBeInTheDocument();
  });
});
