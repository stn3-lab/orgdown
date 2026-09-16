import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { appendJournalEntry, createJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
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

const renderWithChat = () =>
  render(
    <CommandProvider>
      <SettingsDialogProvider>
        <ChatPanelProvider>
          <MemoryRouter initialEntries={['/']}>
            <OpenTheDock />
            <Routes>
              <Route path="/" element={<JournalPage />} />
            </Routes>
            <ChatPanel />
          </MemoryRouter>
        </ChatPanelProvider>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

/** The chips the dock is showing. */
const context = () => screen.findByRole('group', { name: '对话可以读到的东西' });

/** The entry card for one id, so a query cannot land on the navigation rail. */
const cardOf = (id: string): HTMLElement => {
  const card = document.querySelector(`[data-entry-id="${id}"]`);
  if (card === null) {
    throw new Error(`No entry card for ${id}`);
  }
  return card as HTMLElement;
};

describe('what the timeline offers the chat', () => {
  it('attaches the results a search found', async () => {
    seed();
    const user = userEvent.setup();
    renderWithChat();

    await user.click(await screen.findByRole('button', { name: '搜索' }));
    await user.type(screen.getByLabelText('搜索工作区'), '燕麦奶');

    /*
     * The chips are the promise (`ADR-0026`): what the search found is what the
     * chat may read, and the user can see it before asking anything.
     */
    const chips = await context();
    expect(
      await within(chips).findByRole('button', { name: /移除上下文：检索结果：燕麦奶（\d+ 条）/ }),
    ).toBeInTheDocument();
  });

  it('attaches the entries the user selected, and only those', async () => {
    seed();
    const user = userEvent.setup();
    renderWithChat();

    await user.click(await screen.findByRole('button', { name: '选择记录' }));
    await screen.findByText('买了燕麦奶');
    await user.click(within(cardOf('entry-1')).getByRole('button', { name: /买了燕麦奶/ }));

    const chips = await context();
    expect(
      await within(chips).findByRole('button', { name: '移除上下文：选中的 1 条' }),
    ).toBeInTheDocument();
  });

  it('offers nothing while the page has nothing to offer', async () => {
    seed();
    renderWithChat();

    const chips = await context();
    // The route still names the place; no page material is attached.
    expect(within(chips).getByRole('button', { name: /当前页面：时间线/ })).toBeInTheDocument();
    expect(within(chips).queryByRole('button', { name: /检索结果/ })).not.toBeInTheDocument();
    expect(within(chips).queryByRole('button', { name: /选中的/ })).not.toBeInTheDocument();
  });

  it('offers the text selected while editing an entry', async () => {
    seed();
    const user = userEvent.setup();
    renderWithChat();

    // Clicking an entry opens its editor in place (`F-CI-001` AC3).
    await screen.findByText('买了燕麦奶');
    await user.click(within(cardOf('entry-1')).getByRole('button', { name: /买了燕麦奶/ }));
    const editor = await screen.findByLabelText('编辑条目');
    await user.click(editor);
    await user.keyboard('{Control>}a{/Control}');

    const chips = await context();
    expect(
      await within(chips).findByRole('button', { name: /移除上下文：选中的 \d+ 行/ }),
    ).toBeInTheDocument();
  });
});
