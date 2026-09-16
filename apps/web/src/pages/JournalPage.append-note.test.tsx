import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import JournalPage from './JournalPage';

/*
 * Asking a question and filing the answer (`F-IA-003`). The whole path runs
 * here: the bridge is stubbed, the workspace is a carrier this test can read
 * afterwards, and the answer has to end up as a section of the note the user
 * picked.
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

/** Answers the agent bridge with one canned response. */
const stubBridge = (body: unknown): void => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(body),
    })),
  );
};

/** Seeds one entry to ask about, and one note to file the answer into. */
const seed = (): StoragePort => {
  const at = new Date(2026, 0, 5, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const entry = createJournalEntry('和产品确认了排期', { id: 'entry-1', now: at.toISOString() });
  if (entry === null) {
    throw new Error('Fixture entry must not be empty.');
  }

  const storage = createMemoryStorage({
    [bucket.path]: appendJournalEntry('', entry, bucket),
    'notes/排期.org': '#+TITLE: 排期\n\n原来的内容\n',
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
});

describe('filing an answer into an existing note', () => {
  it('adds the answer as a section, and leaves the note alone otherwise', async () => {
    const storage = seed();
    stubBridge({ text: '排期是周一和产品确认的 [1]。', agent: 'codex' });
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: '搜索' }));
    await user.type(screen.getByLabelText('搜索工作区'), '排期');
    await waitFor(() => expect(screen.getByText('找到 1 条')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: '问一问' }));
    await screen.findByText('排期是周一和产品确认的 [1]。');

    await user.click(screen.getByRole('button', { name: '追加到笔记' }));
    // Scoped to the dialog: the entry behind it is a button with these words too.
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('button', { name: /排期/ }));

    /*
     * The answer arrives as a section — a heading, so the note's own outline and
     * its anchors see it — and the note keeps every byte it had.
     */
    await waitFor(async () => {
      const text = await storage.readText('notes/排期.org');
      expect(text).toContain('原来的内容');
      // The question names the section, and the sources come with it.
      expect(text).toContain('\n* 排期\n');
      expect(text).toContain('排期是周一和产品确认的 [1]。');
      expect(text).toContain('来源：');
    });
    expect(screen.getByRole('status')).toHaveTextContent('已把这条回答追加到《排期》');
  });
});
