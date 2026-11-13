import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { EditorView } from '@codemirror/view';
import { appendJournalEntry, createJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { ChatPanelProvider } from '@/features/universal-chat/store/ChatPanelProvider';
import { useChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import ChatPanel from '@/features/universal-chat/components/ChatPanel';
import { useEffect } from 'react';
import JournalPage from './JournalPage';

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

/** Seeds one entry and one note that both mention the same word. */
const seed = (): void => {
  const at = new Date(2026, 0, 5, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry('买了燕麦奶 #购物', { id: 'entry-1', now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }

  workspaceRef.current = {
    storage: createMemoryStorage({
      [bucket.path]: appendJournalEntry('', draft, bucket),
      'notes/reading.org': '#+TITLE: Reading notes\n\n燕麦奶要买无糖的\n',
    }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', chatPlacement: 'dock' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/** Opens the dock, the way the rail's row does. */
const OpenTheDock = () => {
  const chat = useChatPanel();
  useEffect(() => {
    chat.open();
  }, [chat]);
  return null;
};

const renderWithChat = ({ search = false }: { readonly search?: boolean } = {}) =>
  render(
    <CommandProvider>
        <ChatPanelProvider>
          <MemoryRouter initialEntries={[search ? '/?search=1' : '/']}>
            <OpenTheDock />
            <Routes>
              <Route path="/" element={<JournalPage />} />
            </Routes>
            <ChatPanel />
          </MemoryRouter>
        </ChatPanelProvider>
    </CommandProvider>,
  );

/** The chips the dock is showing. */
const context = () => screen.findByRole('group', { name: '对话可以读到的东西' });

describe('what the timeline offers the chat', () => {
  it('attaches the results a search found', async () => {
    seed();
    const user = userEvent.setup();
    renderWithChat({ search: true });

    const field = await screen.findByLabelText('搜索工作区');
    await user.type(field, '燕麦奶');

    /*
     * The chips are the promise (`ADR-0026`): what the search found is what the
     * chat may read, and the user can see it before asking anything.
     */
    const chips = await context();
    expect(
      await within(chips).findByRole('button', { name: /移除上下文：检索结果：燕麦奶（\d+ 条）/ }),
    ).toBeInTheDocument();
  });

  it('offers nothing while the page has nothing to offer', async () => {
    seed();
    renderWithChat();

    const chips = await context();
    // The route still names the place; no page material is attached.
    expect(within(chips).getByRole('button', { name: /当前页面：随记/ })).toBeInTheDocument();
    expect(within(chips).queryByRole('button', { name: /检索结果/ })).not.toBeInTheDocument();
    expect(within(chips).queryByRole('button', { name: /选中的/ })).not.toBeInTheDocument();
  });

  it('offers the text selected while editing an entry', async () => {
    seed();
    renderWithChat();

    /*
     * The stream is one editor, so a selection is reported by CodeMirror rather
     * than by whichever card happened to hold the DOM range.
     */
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The journal editor did not mount.');
    }
    await waitFor(() =>
      expect(view.state.doc.toString()).toContain('买了燕麦奶'),
    );
    await act(async () => {
      view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });

    const chips = await context();
    expect(
      await within(chips).findByRole('button', { name: /移除上下文：选中的 \d+ 行/ }),
    ).toBeInTheDocument();
  });
});
