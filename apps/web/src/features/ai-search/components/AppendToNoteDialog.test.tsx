import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import AppendToNoteDialog from './AppendToNoteDialog';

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

/** Seeds three notes, two of which share a word. */
const seed = (): void => {
  workspaceRef.current = {
    storage: createMemoryStorage({
      'notes/interval-repetition.org': '#+TITLE: 间隔重复\n\n关于间隔重复\n',
      'notes/reading-notes.org': '#+TITLE: Reading notes\n\nabout it\n',
      'notes/reading-list.org': '#+TITLE: Reading list\n\nbooks\n',
    }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

const renderDialog = () => {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(<AppendToNoteDialog open onClose={onClose} onSelect={onSelect} />);
  return { onSelect, onClose };
};

describe('AppendToNoteDialog', () => {
  it('lists the notes, newest reading of the workspace', async () => {
    seed();
    renderDialog();

    // The list is read when the dialog opens, so a note made a minute ago is in
    // it.
    expect(await screen.findByRole('button', { name: /间隔重复/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reading notes/ })).toBeInTheDocument();
  });

  it('narrows by title and hands back what was picked', async () => {
    seed();
    const user = userEvent.setup();
    const { onSelect } = renderDialog();
    await screen.findByRole('button', { name: /Reading notes/ });

    await user.type(screen.getByLabelText('搜索文稿'), 'reading');

    expect(screen.queryByRole('button', { name: /间隔重复/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Reading notes/ }));

    expect(onSelect).toHaveBeenCalledWith('reading-notes', 'Reading notes');
  });

  it('finds a note when the keyboard put a space in the title', async () => {
    // `ADR-0179`, the same rule as the search box and the switcher.
    seed();
    const user = userEvent.setup();
    renderDialog();
    await screen.findByRole('button', { name: /间隔重复/ });

    await user.type(screen.getByLabelText('搜索文稿'), '间隔 重复');

    expect(screen.getByRole('button', { name: /间隔重复/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reading notes/ })).not.toBeInTheDocument();
  });

  it('says what to do when nothing matches', async () => {
    seed();
    const user = userEvent.setup();
    renderDialog();
    await screen.findByRole('button', { name: /间隔重复/ });

    await user.type(screen.getByLabelText('搜索文稿'), 'zzz');

    expect(within(screen.getByRole('dialog')).getByText(/没有匹配的文稿/)).toBeInTheDocument();
  });
});
