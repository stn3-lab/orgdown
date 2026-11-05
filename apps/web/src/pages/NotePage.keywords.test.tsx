import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import NotePage from './NotePage';

/*
 * A document declares its own task states (`ADR-0024`), and the line that says so
 * is one somebody should not have to type by hand (`F-TPM-001`). This walks the
 * whole way: the control, the dialog, and the file.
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

/** A note that declares its own states. */
const useNoteWith = (body: string) => {
  const storage = createMemoryStorage({
    'notes/report.org': `#+TITLE: Report\n\n${body}\n`,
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

const renderNote = () =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/notes/report']}>
        <Routes>
          <Route path="/notes/:slug" element={<NotePage />} />
        </Routes>
      </MemoryRouter>
    </CommandProvider>,
  );

describe('editing a document’s task keywords', () => {
  it('shows what the file declares, and writes a new set into it', async () => {
    const user = userEvent.setup();
    const storage = useNoteWith(
      ['#+TODO: TODO NEXT | DONE', '', '* TODO write it', '* NEXT ask somebody', ''].join('\n'),
    );
    renderNote();

    // The property menu says what the document uses, so the line is discoverable.
    await user.click(await screen.findByRole('button', { name: '文稿属性' }));
    const control = await screen.findByRole('menuitem', { name: '关键词 · TODO/NEXT / DONE' });
    await user.click(control);
    expect(await screen.findByLabelText('未完成关键词')).toHaveValue('TODO NEXT');

    // Add the two words the manual's examples use, in the order that gives them
    // meaning: "doing" second, "waiting" after it.
    await user.clear(screen.getByLabelText('未完成关键词'));
    await user.type(screen.getByLabelText('未完成关键词'), 'TODO DOING WAITING');
    await user.click(screen.getByRole('button', { name: '保存' }));

    await waitFor(async () => {
      await expect(storage.readText('notes/report.org')).resolves.toContain(
        '#+TODO: TODO DOING WAITING | DONE',
      );
    });
    // Exactly one declaration, and the headings are untouched.
    const text = (await storage.readText('notes/report.org')) ?? '';
    expect(text.match(/#\+TODO:/g)).toHaveLength(1);
    expect(text).toContain('* NEXT ask somebody');
    // And the menu now reads the new set, because the file is what it reads.
    await user.click(await screen.findByRole('button', { name: '文稿属性' }));
    expect(
      await screen.findByRole('menuitem', { name: '关键词 · TODO/DOING/WAITING / DONE' }),
    ).toBeInTheDocument();
  });
});
