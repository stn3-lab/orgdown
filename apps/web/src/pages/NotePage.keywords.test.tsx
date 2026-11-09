import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { EditorView } from '@codemirror/view';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import NotePage from './NotePage';

/*
 * A document declares its own task states (`ADR-0024`). Inline source editing
 * changes that declaration where it is read, without a second properties
 * dialog.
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

    await user.click(await screen.findByRole('button', { name: /^展开文档信息/ }));
    const editor = await screen.findByLabelText('文稿正文');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The note editor did not mount.');
    }
    expect(screen.queryByRole('textbox', { name: '文件头原文' })).not.toBeInTheDocument();

    // Add the two words the manual's examples use, in the order that gives them
    // meaning: "doing" second, "waiting" after it.
    act(() => {
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: [
            '#+TITLE: Report',
            '#+TODO: TODO DOING WAITING | DONE',
            '',
            '* TODO write it',
            '* NEXT ask somebody',
            '',
          ].join('\n'),
        },
      });
    });
    fireEvent.blur(editor);

    await waitFor(async () => {
      await expect(storage.readText('notes/report.org')).resolves.toContain(
        '#+TODO: TODO DOING WAITING | DONE',
      );
    });
    // Exactly one declaration, and the headings are untouched.
    const text = (await storage.readText('notes/report.org')) ?? '';
    expect(text.match(/#\+TODO:/g)).toHaveLength(1);
    expect(text).toContain('* NEXT ask somebody');
    expect(text).toContain('#+TODO: TODO DOING WAITING | DONE');
  });
});
