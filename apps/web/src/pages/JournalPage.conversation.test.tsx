import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { appendJournalEntry, createJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { conversationPath } from '@/features/ai-assist/model/conversation-store';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import JournalPage from './JournalPage';

/**
 * Opens an entry's overflow menu.
 *
 * Commands live one deliberate step away, the way the card's footer is meant to
 * read; the test walks the same path a person does.
 *
 * @param user - User event handle.
 * @param index - Which entry, when the page holds several.
 */
const openEntryActions = async (user: UserEvent, index = 0): Promise<void> => {
  const triggers = await screen.findAllByRole('button', { name: '更多操作' });
  await user.click(triggers[index]);
};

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

/** Path of the seeded bucket. */
const BUCKET_PATH = resolveJournalBucket(new Date(2026, 0, 5), 'weekly').path;

/**
 * Seeds a workspace with one entry and, optionally, a stored conversation.
 * @param conversation - Turns to store under `.orgdown/ai/`.
 * @returns The seeded storage.
 */
const seed = (conversation?: readonly { role: 'user' | 'agent'; text: string }[]): StoragePort => {
  const bucket = resolveJournalBucket(new Date(2026, 0, 5), 'weekly');
  const draft = createJournalEntry('读完《人月神话》', {
    id: 'entry-1',
    now: new Date(2026, 0, 5, 9, 15).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }

  const files: Record<string, string> = {
    [BUCKET_PATH]: appendJournalEntry('', draft, bucket),
  };
  if (conversation !== undefined) {
    files[conversationPath('entry-1')] = JSON.stringify({
      version: 1,
      entryId: 'entry-1',
      turns: conversation,
    });
  }

  const storage = createMemoryStorage(files);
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

/** Answers the agent bridge with one canned answer. */
const stubBridge = (answer: string) => {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ text: answer, agent: 'codex' }),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderPage = () =>
  render(
    <CommandProvider>
      <SettingsDialogProvider>
        <MemoryRouter>
          <JournalPage />
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('journal conversation', () => {
  it('brings back what was said about the entry last time', async () => {
    seed([{ role: 'user', text: '上次说到哪了' }]);
    const user = userEvent.setup();
    renderPage();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '与 AI 对话' }));

    expect(await screen.findByText('上次说到哪了')).toBeInTheDocument();
  });

  it('keeps the answer, and later finds it in the workspace', async () => {
    const storage = seed();
    stubBridge('```\n更生动的一版\n```');
    const user = userEvent.setup();
    renderPage();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '与 AI 对话' }));
    await user.type(await screen.findByLabelText('对 AI 说点什么'), '写得生动一点');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('button', { name: '用这段替换条目' })).toBeInTheDocument();

    // ADR-0009: the transcript is a workspace file, so it is there without a
    // server, an account or a browser profile.
    await waitFor(async () => {
      await expect(storage.readText(conversationPath('entry-1'))).resolves.toContain('写得生动一点');
    });
  });

  it('replaces the entry with a version chosen from the answer', async () => {
    const storage = seed();
    stubBridge('```\n换一个说法\n```');
    const user = userEvent.setup();
    renderPage();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '与 AI 对话' }));
    await user.type(await screen.findByLabelText('对 AI 说点什么'), '换个说法');
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('button', { name: '用这段替换条目' }));

    // The entry itself changed, and the original is gone — the write went
    // through the same undoable path as a typed edit.
    await waitFor(() => {
      expect(screen.queryByText('读完《人月神话》')).not.toBeInTheDocument();
    });
    await expect(storage.readText(BUCKET_PATH)).resolves.toContain('换一个说法');
  });

  it('takes the conversation with the entry when the entry is deleted', async () => {
    const storage = seed([{ role: 'user', text: '会被一起删掉' }]);
    const user = userEvent.setup();
    renderPage();

    await openEntryActions(user);
    await user.click(screen.getByRole('menuitem', { name: '删除' }));
    await user.click(await screen.findByRole('button', { name: '确认删除' }));

    await waitFor(async () => {
      await expect(storage.readText(conversationPath('entry-1'))).resolves.toBeNull();
    });
  });
});
